-- ════════════════════════════════════════════════════════════════════
-- Focus OS accounts + per-user cloud storage
-- Run this in the Supabase SQL editor AFTER migrations.sql and
-- security-hardening.sql. Safe to re-run.
--
-- Why this exists:
--   * Accounts only lived in the browser. If the page hadn't loaded the
--     Supabase config yet, registration never reached the database, so
--     clearing site data meant "No account found".
--   * focus_tasks / focus_sessions / focus_settings are shared tables (no
--     user column) behind RLS with no anon policies: every read returned []
--     and every write was rejected, so nothing was ever stored remotely.
--
-- New model: email + password accounts, one JSON state document per user,
-- reachable only through the SECURITY DEFINER functions below. The anon key
-- cannot read or write the underlying tables.
-- ════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto with schema extensions;

-- 1. Accounts ---------------------------------------------------------------
alter table public.focus_users add column if not exists password_hash text;

-- The oldest version of this table required a unique_code we no longer use.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'focus_users' and column_name = 'unique_code'
  ) then
    execute 'alter table public.focus_users alter column unique_code drop not null';
  end if;
end $$;

-- One account per email (case-insensitive). Skipped with a notice if old
-- duplicate rows exist; the functions still pick the oldest row.
do $$
begin
  create unique index if not exists focus_users_email_lower_key on public.focus_users (lower(email));
exception when unique_violation then
  raise notice 'focus_users has duplicate emails; unique index not created';
end $$;

-- Registration now goes through focus_register(), never a direct insert.
drop policy if exists "Anyone can insert focus users" on public.focus_users;
drop policy if exists "Allow anonymous insert" on public.focus_users;
drop policy if exists "Allow anonymous read" on public.focus_users;
drop policy if exists "Anyone can read focus users" on public.focus_users;
alter table public.focus_users enable row level security;

-- 2. Login tokens (only a SHA-256 of each token is stored) ------------------
create table if not exists public.focus_auth_tokens (
  token_hash text primary key,
  email text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists focus_auth_tokens_email_idx on public.focus_auth_tokens (email);
alter table public.focus_auth_tokens enable row level security;

-- 3. Per-user state ---------------------------------------------------------
create table if not exists public.focus_user_state (
  email text primary key,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.focus_user_state enable row level security;

-- No policies on focus_auth_tokens / focus_user_state: anon has no direct
-- access; only the functions below (which run as the table owner) do.

-- 4. Internal helpers (not callable by clients) -----------------------------
create or replace function public.focus_issue_token(p_email text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token text := encode(gen_random_bytes(32), 'hex');
begin
  delete from focus_auth_tokens where expires_at < now();
  insert into focus_auth_tokens (token_hash, email, expires_at)
  values (encode(digest(v_token, 'sha256'), 'hex'), p_email, now() + interval '180 days');
  return v_token;
end;
$$;

create or replace function public.focus_token_email(p_token text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_email text;
begin
  select t.email into v_email
  from focus_auth_tokens t
  where t.token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
    and t.expires_at > now();
  if v_email is null then
    raise exception 'FOCUS_SESSION_EXPIRED';
  end if;
  return v_email;
end;
$$;

revoke all on function public.focus_issue_token(text) from public, anon, authenticated;
revoke all on function public.focus_token_email(text) from public, anon, authenticated;

-- 5. Client API -------------------------------------------------------------
create or replace function public.focus_register(p_name text, p_email text, p_password text)
returns table (name text, email text, token text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_name text := trim(coalesce(p_name, ''));
  v_user focus_users%rowtype;
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    raise exception 'FOCUS_BAD_EMAIL';
  end if;
  if char_length(v_name) not between 1 and 80 then
    raise exception 'FOCUS_BAD_NAME';
  end if;
  if char_length(coalesce(p_password, '')) not between 8 and 200 then
    raise exception 'FOCUS_WEAK_PASSWORD';
  end if;

  select * into v_user from focus_users fu
  where lower(fu.email) = v_email
  order by fu.created_at
  limit 1;

  if found and v_user.password_hash is not null then
    raise exception 'FOCUS_EMAIL_TAKEN';
  elsif found then
    -- Profile created before passwords existed: claim it by setting one.
    update focus_users fu
    set password_hash = crypt(p_password, gen_salt('bf', 10)), name = v_name
    where fu.id = v_user.id;
  else
    insert into focus_users (name, email, password_hash, created_at)
    values (v_name, v_email, crypt(p_password, gen_salt('bf', 10)), now());
  end if;

  return query select v_name, v_email, focus_issue_token(v_email);
end;
$$;

create or replace function public.focus_login(p_email text, p_password text)
returns table (name text, email text, token text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user focus_users%rowtype;
begin
  select * into v_user from focus_users fu
  where lower(fu.email) = v_email
  order by fu.created_at
  limit 1;

  if not found then
    raise exception 'FOCUS_NO_ACCOUNT';
  end if;
  if v_user.password_hash is null then
    raise exception 'FOCUS_NEEDS_PASSWORD';
  end if;
  if v_user.password_hash <> crypt(coalesce(p_password, ''), v_user.password_hash) then
    raise exception 'FOCUS_BAD_PASSWORD';
  end if;

  return query select v_user.name, v_email, focus_issue_token(v_email);
end;
$$;

create or replace function public.focus_get_state(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_email text := focus_token_email(p_token);
  v_result jsonb;
begin
  select jsonb_build_object('state', s.state, 'updated_at', s.updated_at)
  into v_result
  from focus_user_state s
  where s.email = v_email;
  return coalesce(v_result, jsonb_build_object('state', null, 'updated_at', null));
end;
$$;

create or replace function public.focus_save_state(p_token text, p_state jsonb)
returns timestamptz
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_email text := focus_token_email(p_token);
  v_now timestamptz := now();
begin
  if jsonb_typeof(p_state) <> 'object' or pg_column_size(p_state) > 2 * 1024 * 1024 then
    raise exception 'FOCUS_BAD_STATE';
  end if;
  insert into focus_user_state (email, state, updated_at)
  values (v_email, p_state, v_now)
  on conflict (email) do update set state = excluded.state, updated_at = excluded.updated_at;
  return v_now;
end;
$$;

create or replace function public.focus_logout(p_token text)
returns void
language sql
security definer
set search_path = public, extensions
as $$
  delete from focus_auth_tokens
  where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
$$;

revoke all on function public.focus_register(text, text, text) from public;
revoke all on function public.focus_login(text, text) from public;
revoke all on function public.focus_get_state(text) from public;
revoke all on function public.focus_save_state(text, jsonb) from public;
revoke all on function public.focus_logout(text) from public;
grant execute on function public.focus_register(text, text, text) to anon, authenticated;
grant execute on function public.focus_login(text, text) to anon, authenticated;
grant execute on function public.focus_get_state(text) to anon, authenticated;
grant execute on function public.focus_save_state(text, jsonb) to anon, authenticated;
grant execute on function public.focus_logout(text) to anon, authenticated;
