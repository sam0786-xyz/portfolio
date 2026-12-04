-- ════════════════════════════════════════════════════════════════════
-- Focus OS v2: login throttling, recovery codes, account management,
-- conflict-aware sync, and cleanup of the pre-accounts schema.
-- Run in the Supabase SQL editor AFTER focus-accounts.sql. Safe to re-run.
-- Run it right before deploying the matching client: the old client's
-- sign-in keeps working, but its saves are rejected (they stay queued in the
-- browser and sync once the new client loads).
-- ════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto with schema extensions;

-- 1. Schema -----------------------------------------------------------------
alter table public.focus_users add column if not exists recovery_hash text;

create table if not exists public.focus_auth_attempts (
  id bigint generated always as identity primary key,
  kind text not null,
  email text not null,
  ip text not null,
  succeeded boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists focus_auth_attempts_email_idx on public.focus_auth_attempts (email, created_at);
create index if not exists focus_auth_attempts_ip_idx on public.focus_auth_attempts (ip, created_at);
alter table public.focus_auth_attempts enable row level security;

-- 2. Internal helpers (never callable by clients) ---------------------------

-- Caller IP as seen by Supabase's gateway. cf-connecting-ip is set by
-- Cloudflare and can't be forged by the client; x-forwarded-for is a fallback.
create or replace function public.focus_client_ip()
returns text
language plpgsql
stable
as $$
declare
  v_headers json;
begin
  begin
    v_headers := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    v_headers := null;
  end;
  return coalesce(
    nullif(trim(v_headers->>'cf-connecting-ip'), ''),
    nullif(trim(v_headers->>'x-real-ip'), ''),
    nullif(trim(split_part(coalesce(v_headers->>'x-forwarded-for', ''), ',', 1)), ''),
    'unknown'
  );
end;
$$;

create or replace function public.focus_record_attempt(p_kind text, p_email text, p_ok boolean)
returns void
language sql
security definer
set search_path = public
as $$
  delete from focus_auth_attempts where created_at < now() - interval '1 day';
  insert into focus_auth_attempts (kind, email, ip, succeeded)
  values (p_kind, p_email, focus_client_ip(), p_ok);
$$;

-- True when this email/IP has failed too often recently. Limits are per
-- (email, IP) so a stranger can't lock someone out from elsewhere, plus a
-- higher per-email cap against distributed guessing and a per-IP cap
-- against spraying many emails.
create or replace function public.focus_is_throttled(p_kind text, p_email text)
returns boolean
language sql
security definer
set search_path = public
as $$
  with recent as (
    select email, ip from focus_auth_attempts
    where kind = p_kind and not succeeded and created_at > now() - interval '15 minutes'
  )
  select
    (select count(*) from recent where email = p_email and ip = focus_client_ip()) >= 8
    or (select count(*) from recent where email = p_email) >= 40
    or (select count(*) from recent where ip = focus_client_ip()) >= 30;
$$;

-- 20 characters from a 32-letter alphabet (100 bits), shown as XXXXX-XXXXX-XXXXX-XXXXX.
create or replace function public.focus_new_code()
returns text
language plpgsql
set search_path = public, extensions
as $$
declare
  v_alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := gen_random_bytes(20);
  v_code text := '';
begin
  for i in 0..19 loop
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
    if i in (4, 9, 14) then v_code := v_code || '-'; end if;
  end loop;
  return v_code;
end;
$$;

create or replace function public.focus_normalize_code(p_code text)
returns text
language sql
immutable
as $$
  select regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g');
$$;

create or replace function public.focus_password_ok(p_password text)
returns boolean
language sql
immutable
as $$
  select char_length(coalesce(p_password, '')) between 8 and 200;
$$;

revoke all on function public.focus_client_ip() from public, anon, authenticated;
revoke all on function public.focus_record_attempt(text, text, boolean) from public, anon, authenticated;
revoke all on function public.focus_is_throttled(text, text) from public, anon, authenticated;
revoke all on function public.focus_new_code() from public, anon, authenticated;
revoke all on function public.focus_normalize_code(text) from public, anon, authenticated;
revoke all on function public.focus_password_ok(text) from public, anon, authenticated;

-- 3. Client API ---------------------------------------------------------------
-- Auth functions return jsonb: either the result or {"error": "FOCUS_..."}.
-- Returning (instead of raising) keeps the failed-attempt record from being
-- rolled back, which is what makes the throttle work.

drop function if exists public.focus_register(text, text, text);
create function public.focus_register(p_name text, p_email text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_name text := trim(coalesce(p_name, ''));
  v_user focus_users%rowtype;
  v_code text := focus_new_code();
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    return jsonb_build_object('error', 'FOCUS_BAD_EMAIL');
  end if;
  if char_length(v_name) not between 1 and 80 then
    return jsonb_build_object('error', 'FOCUS_BAD_NAME');
  end if;
  if not focus_password_ok(p_password) then
    return jsonb_build_object('error', 'FOCUS_WEAK_PASSWORD');
  end if;
  if (select count(*) from focus_auth_attempts
      where kind = 'register' and ip = focus_client_ip() and created_at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('error', 'FOCUS_RATE_LIMITED');
  end if;

  select * into v_user from focus_users fu
  where lower(fu.email) = v_email
  order by fu.created_at
  limit 1;

  if found and v_user.password_hash is not null then
    return jsonb_build_object('error', 'FOCUS_EMAIL_TAKEN');
  elsif found then
    -- Profile created before passwords existed: claim it by setting one.
    update focus_users fu
    set password_hash = crypt(p_password, gen_salt('bf', 10)),
        recovery_hash = crypt(focus_normalize_code(v_code), gen_salt('bf', 10)),
        name = v_name
    where fu.id = v_user.id;
  else
    insert into focus_users (name, email, password_hash, recovery_hash, created_at)
    values (v_name, v_email, crypt(p_password, gen_salt('bf', 10)),
            crypt(focus_normalize_code(v_code), gen_salt('bf', 10)), now());
  end if;

  perform focus_record_attempt('register', v_email, true);
  return jsonb_build_object('name', v_name, 'email', v_email,
    'token', focus_issue_token(v_email), 'recovery_code', v_code);
end;
$$;

drop function if exists public.focus_login(text, text);
create function public.focus_login(p_email text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user focus_users%rowtype;
begin
  if focus_is_throttled('login', v_email) then
    return jsonb_build_object('error', 'FOCUS_RATE_LIMITED');
  end if;

  select * into v_user from focus_users fu
  where lower(fu.email) = v_email
  order by fu.created_at
  limit 1;

  if not found then
    perform focus_record_attempt('login', v_email, false);
    return jsonb_build_object('error', 'FOCUS_NO_ACCOUNT');
  end if;
  if v_user.password_hash is null then
    return jsonb_build_object('error', 'FOCUS_NEEDS_PASSWORD');
  end if;
  if v_user.password_hash <> crypt(coalesce(p_password, ''), v_user.password_hash) then
    perform focus_record_attempt('login', v_email, false);
    return jsonb_build_object('error', 'FOCUS_BAD_PASSWORD');
  end if;

  perform focus_record_attempt('login', v_email, true);
  return jsonb_build_object('name', v_user.name, 'email', v_email,
    'token', focus_issue_token(v_email),
    'needs_recovery_code', v_user.recovery_hash is null);
end;
$$;

-- Forgot password: email + recovery code -> new password. Signs out every
-- device and rotates the recovery code (the old one is single-use).
create or replace function public.focus_reset_password(p_email text, p_recovery_code text, p_new_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user focus_users%rowtype;
  v_code text := focus_new_code();
begin
  if not focus_password_ok(p_new_password) then
    return jsonb_build_object('error', 'FOCUS_WEAK_PASSWORD');
  end if;
  if focus_is_throttled('reset', v_email) then
    return jsonb_build_object('error', 'FOCUS_RATE_LIMITED');
  end if;

  select * into v_user from focus_users fu
  where lower(fu.email) = v_email
  order by fu.created_at
  limit 1;

  if not found or v_user.recovery_hash is null
     or v_user.recovery_hash <> crypt(focus_normalize_code(p_recovery_code), v_user.recovery_hash) then
    perform focus_record_attempt('reset', v_email, false);
    return jsonb_build_object('error', 'FOCUS_BAD_RECOVERY_CODE');
  end if;

  update focus_users fu
  set password_hash = crypt(p_new_password, gen_salt('bf', 10)),
      recovery_hash = crypt(focus_normalize_code(v_code), gen_salt('bf', 10))
  where fu.id = v_user.id;
  delete from focus_auth_tokens t where t.email = v_email;
  perform focus_record_attempt('reset', v_email, true);

  return jsonb_build_object('name', v_user.name, 'email', v_email,
    'token', focus_issue_token(v_email), 'recovery_code', v_code);
end;
$$;

-- Re-checks the password of a signed-in user (throttled like login).
create or replace function public.focus_check_password(p_email text, p_password text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
begin
  if focus_is_throttled('reauth', p_email) then return 'FOCUS_RATE_LIMITED'; end if;
  select fu.password_hash into v_hash from focus_users fu
  where lower(fu.email) = p_email order by fu.created_at limit 1;
  if v_hash is null or v_hash <> crypt(coalesce(p_password, ''), v_hash) then
    perform focus_record_attempt('reauth', p_email, false);
    return 'FOCUS_BAD_PASSWORD';
  end if;
  return null;
end;
$$;
revoke all on function public.focus_check_password(text, text) from public, anon, authenticated;

create or replace function public.focus_new_recovery_code(p_token text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_email text := focus_token_email(p_token);
  v_error text := focus_check_password(v_email, p_password);
  v_code text := focus_new_code();
begin
  if v_error is not null then return jsonb_build_object('error', v_error); end if;
  update focus_users fu
  set recovery_hash = crypt(focus_normalize_code(v_code), gen_salt('bf', 10))
  where lower(fu.email) = v_email;
  return jsonb_build_object('recovery_code', v_code);
end;
$$;

-- Changes the password and signs out every other device.
create or replace function public.focus_change_password(p_token text, p_current_password text, p_new_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_email text := focus_token_email(p_token);
  v_error text;
begin
  if not focus_password_ok(p_new_password) then
    return jsonb_build_object('error', 'FOCUS_WEAK_PASSWORD');
  end if;
  v_error := focus_check_password(v_email, p_current_password);
  if v_error is not null then return jsonb_build_object('error', v_error); end if;

  update focus_users fu
  set password_hash = crypt(p_new_password, gen_salt('bf', 10))
  where lower(fu.email) = v_email;
  delete from focus_auth_tokens t where t.email = v_email;
  return jsonb_build_object('token', focus_issue_token(v_email));
end;
$$;

create or replace function public.focus_delete_account(p_token text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_email text := focus_token_email(p_token);
  v_error text := focus_check_password(v_email, p_password);
begin
  if v_error is not null then return jsonb_build_object('error', v_error); end if;
  delete from focus_user_state s where s.email = v_email;
  delete from focus_auth_tokens t where t.email = v_email;
  delete from focus_auth_attempts a where a.email = v_email;
  delete from focus_users fu where lower(fu.email) = v_email;
  return jsonb_build_object('deleted', true);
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
  v_user focus_users%rowtype;
  v_result jsonb;
begin
  select * into v_user from focus_users fu
  where lower(fu.email) = v_email order by fu.created_at limit 1;
  select jsonb_build_object('state', s.state, 'updated_at', s.updated_at)
  into v_result
  from focus_user_state s
  where s.email = v_email;
  return coalesce(v_result, jsonb_build_object('state', null, 'updated_at', null))
    || jsonb_build_object('name', v_user.name, 'needs_recovery_code', v_user.recovery_hash is null);
end;
$$;

-- Optimistic concurrency: the client says which version it edited
-- (p_base_updated_at). If another device saved since, nothing is written and
-- the current copy is returned so the client can merge and retry.
drop function if exists public.focus_save_state(text, jsonb);
create or replace function public.focus_save_state(p_token text, p_state jsonb, p_base_updated_at timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_email text := focus_token_email(p_token);
  v_row focus_user_state%rowtype;
  v_now timestamptz := clock_timestamp();
begin
  if jsonb_typeof(p_state) <> 'object' or pg_column_size(p_state) > 2 * 1024 * 1024 then
    raise exception 'FOCUS_BAD_STATE';
  end if;

  select * into v_row from focus_user_state s where s.email = v_email for update;
  if found and v_row.updated_at is distinct from p_base_updated_at then
    return jsonb_build_object('conflict', true, 'state', v_row.state, 'updated_at', v_row.updated_at);
  end if;

  insert into focus_user_state (email, state, updated_at)
  values (v_email, p_state, v_now)
  on conflict (email) do update set state = excluded.state, updated_at = excluded.updated_at;
  return jsonb_build_object('updated_at', v_now);
end;
$$;

revoke all on function public.focus_register(text, text, text) from public;
revoke all on function public.focus_login(text, text) from public;
revoke all on function public.focus_reset_password(text, text, text) from public;
revoke all on function public.focus_new_recovery_code(text, text) from public;
revoke all on function public.focus_change_password(text, text, text) from public;
revoke all on function public.focus_delete_account(text, text) from public;
revoke all on function public.focus_get_state(text) from public;
revoke all on function public.focus_save_state(text, jsonb, timestamptz) from public;
grant execute on function public.focus_register(text, text, text) to anon, authenticated;
grant execute on function public.focus_login(text, text) to anon, authenticated;
grant execute on function public.focus_reset_password(text, text, text) to anon, authenticated;
grant execute on function public.focus_new_recovery_code(text, text) to anon, authenticated;
grant execute on function public.focus_change_password(text, text, text) to anon, authenticated;
grant execute on function public.focus_delete_account(text, text) to anon, authenticated;
grant execute on function public.focus_get_state(text) to anon, authenticated;
grant execute on function public.focus_save_state(text, jsonb, timestamptz) to anon, authenticated;

-- 4. Cleanup of the pre-accounts schema ---------------------------------------
-- The email-only lookup is no longer used by any client.
drop function if exists public.focus_user_lookup(text);

-- The old shared tables (no user column, never readable by the site) are
-- dropped only if they are empty, so no data can be lost by running this.
do $$
declare
  t text;
  n bigint;
begin
  foreach t in array array['focus_tasks', 'focus_sessions', 'focus_settings'] loop
    if to_regclass('public.' || t) is not null then
      execute format('select count(*) from public.%I', t) into n;
      if n = 0 then
        execute format('drop table public.%I', t);
      else
        raise notice 'Kept public.% (% rows). Export it, then drop it by hand.', t, n;
      end if;
    end if;
  end loop;
end $$;
