// Runs the Focus OS migrations against an in-process Postgres (PGlite) set up
// like Supabase: anon/authenticated roles with Supabase's default grants.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const sql = (name) => readFileSync(new URL(`../supabase/${name}`, import.meta.url), "utf8");

const LEGACY_TABLES = {
  "uuid focus_users (migrations.sql)": `
    create table focus_users (id uuid default gen_random_uuid() primary key, name text not null,
      email text not null unique, created_at timestamptz default now());
    create policy "Anyone can insert focus users" on focus_users for insert with check (true);
    insert into focus_users (name, email) values ('Old Timer', 'old@example.com');`,
  "bigserial focus_users with unique_code (oldest)": `
    create table focus_users (id bigserial primary key, name text not null, email text not null,
      unique_code text not null unique, created_at timestamptz default now());
    create policy "Allow anonymous insert" on focus_users for insert with check (true);
    insert into focus_users (name, email, unique_code) values ('Old Timer', 'old@example.com', 'abc');`
};

async function makeDb(legacyDdl, { withOldTables = true } = {}) {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create schema extensions;
    create role anon; create role authenticated;
    grant usage on schema public, extensions to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on sequences to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    ${legacyDdl}
    alter table focus_users enable row level security;
    create or replace function public.focus_user_lookup(p_email text) returns table (name text, email text)
      language sql security definer as $$ select name, email from focus_users where email = p_email $$;
    ${withOldTables ? `
    create table focus_tasks (id text primary key, title text);
    create table focus_sessions (id text primary key);
    create table focus_settings (id text primary key);
    insert into focus_settings values ('default');` : ""}
  `);
  await db.exec(sql("focus-accounts.sql"));
  await db.exec(sql("focus-v2.sql"));
  await db.exec(sql("focus-v2.sql")); // re-runnable
  await db.exec("set role anon");
  const call = async (fn, ...args) => {
    const params = args.map((_, i) => `$${i + 1}`).join(", ");
    return (await db.query(`select ${fn}(${params}) as r`, args)).rows[0].r;
  };
  const setIp = (ip) => db.exec(`set request.headers = '${JSON.stringify({ "cf-connecting-ip": ip })}'`);
  return { db, call, setIp };
}

async function rejects(promise, code) {
  await assert.rejects(promise, (e) => String(e.message).includes(code));
}

for (const [label, ddl] of Object.entries(LEGACY_TABLES)) {
  test(`accounts, recovery and sync on ${label}`, async () => {
    const { db, call, setIp } = await makeDb(ddl);
    await setIp("10.0.0.1");

    // Tables are invisible to anon; helpers are not callable.
    for (const t of ["focus_users", "focus_user_state", "focus_auth_tokens", "focus_auth_attempts"]) {
      assert.equal((await db.query(`select * from ${t}`)).rows.length, 0, t);
    }
    for (const fn of ["focus_issue_token('a@b.co')", "focus_client_ip()", "focus_new_code()", "focus_check_password('a','b')"]) {
      await rejects(db.query(`select ${fn}`), "permission denied");
    }
    await rejects(db.query("select focus_user_lookup('old@example.com')"), "does not exist");

    // Register returns a token and a recovery code.
    const reg = await call("focus_register", "Asha", " Asha@Example.com ", "password1");
    assert.equal(reg.email, "asha@example.com");
    assert.match(reg.recovery_code, /^[A-Z2-9]{5}(-[A-Z2-9]{5}){3}$/);
    assert.equal((await call("focus_register", "A", "asha@example.com", "password9")).error, "FOCUS_EMAIL_TAKEN");
    assert.equal((await call("focus_register", "A", "b@example.com", "short")).error, "FOCUS_WEAK_PASSWORD");
    assert.equal((await call("focus_register", "A", "nope", "password1")).error, "FOCUS_BAD_EMAIL");

    // Login outcomes.
    assert.equal((await call("focus_login", "nobody@example.com", "x")).error, "FOCUS_NO_ACCOUNT");
    assert.equal((await call("focus_login", "old@example.com", "x")).error, "FOCUS_NEEDS_PASSWORD");
    const login = await call("focus_login", "ASHA@example.com", "password1");
    assert.ok(login.token);
    assert.equal(login.needs_recovery_code, false);

    // Legacy profile can be claimed by setting a password.
    const claim = await call("focus_register", "Old Timer", "old@example.com", "password3");
    assert.ok(claim.token && claim.recovery_code);

    // State: optimistic concurrency.
    const empty = await call("focus_get_state", login.token);
    assert.equal(empty.state, null);
    assert.equal(empty.name, "Asha");
    const first = await call("focus_save_state", login.token, JSON.stringify({ tasks: [{ id: "t1" }] }), null);
    assert.ok(first.updated_at && !first.conflict);
    const stale = await call("focus_save_state", reg.token, JSON.stringify({ tasks: [] }), null);
    assert.equal(stale.conflict, true);
    assert.equal(stale.state.tasks[0].id, "t1");
    const second = await call("focus_save_state", reg.token, JSON.stringify({ tasks: [{ id: "t1" }, { id: "t2" }] }), stale.updated_at);
    assert.ok(!second.conflict);
    const got = await call("focus_get_state", login.token);
    assert.equal(got.state.tasks.length, 2);
    assert.equal((await call("focus_get_state", claim.token)).state, null, "users are isolated");
    await rejects(call("focus_save_state", login.token, "[]", got.updated_at), "FOCUS_BAD_STATE");
    await rejects(call("focus_get_state", "bogus"), "FOCUS_SESSION_EXPIRED");

    // Recovery: wrong code fails; right code (any case/spacing) resets, rotates, signs out everywhere.
    assert.equal((await call("focus_reset_password", "asha@example.com", "AAAAA-AAAAA-AAAAA-AAAAA", "newpass11")).error, "FOCUS_BAD_RECOVERY_CODE");
    const reset = await call("focus_reset_password", "asha@example.com", reg.recovery_code.toLowerCase().replaceAll("-", " "), "newpass11");
    assert.ok(reset.token);
    assert.notEqual(reset.recovery_code, reg.recovery_code);
    await rejects(call("focus_get_state", login.token), "FOCUS_SESSION_EXPIRED");
    assert.equal((await call("focus_reset_password", "asha@example.com", reg.recovery_code, "x12345678")).error, "FOCUS_BAD_RECOVERY_CODE", "codes are single-use");
    assert.equal((await call("focus_login", "asha@example.com", "password1")).error, "FOCUS_BAD_PASSWORD");
    assert.equal((await call("focus_get_state", reset.token)).state.tasks.length, 2, "data survives a reset");

    // New recovery code + change password need the current password.
    assert.equal((await call("focus_new_recovery_code", reset.token, "wrong")).error, "FOCUS_BAD_PASSWORD");
    const code2 = await call("focus_new_recovery_code", reset.token, "newpass11");
    assert.ok(code2.recovery_code);
    assert.equal((await call("focus_change_password", reset.token, "wrong", "another11")).error, "FOCUS_BAD_PASSWORD");
    const changed = await call("focus_change_password", reset.token, "newpass11", "another11");
    await rejects(call("focus_get_state", reset.token), "FOCUS_SESSION_EXPIRED");
    assert.ok((await call("focus_login", "asha@example.com", "another11")).token);

    // Delete account removes everything; email can be registered again.
    assert.equal((await call("focus_delete_account", changed.token, "wrong")).error, "FOCUS_BAD_PASSWORD");
    assert.equal((await call("focus_delete_account", changed.token, "another11")).deleted, true);
    assert.equal((await call("focus_login", "asha@example.com", "another11")).error, "FOCUS_NO_ACCOUNT");
    await db.exec("reset role");
    const leftovers = await db.query(`select
      (select count(*) from focus_user_state where email = 'asha@example.com') +
      (select count(*) from focus_auth_tokens where email = 'asha@example.com') as n`);
    assert.equal(Number(leftovers.rows[0].n), 0);

    // Cleanup: empty old tables dropped, non-empty one kept.
    const tables = (await db.query("select to_regclass('public.focus_tasks') a, to_regclass('public.focus_sessions') b, to_regclass('public.focus_settings') c")).rows[0];
    assert.equal(tables.a, null);
    assert.equal(tables.b, null);
    assert.ok(tables.c, "focus_settings had a row, so it is kept");
  });
}

test("login throttling per email+IP, per email and per IP", async () => {
  const { call, setIp } = await makeDb(LEGACY_TABLES["uuid focus_users (migrations.sql)"], { withOldTables: false });
  await setIp("1.1.1.1");
  await call("focus_register", "V", "victim@example.com", "rightpass1");

  for (let i = 0; i < 8; i++) {
    assert.equal((await call("focus_login", "victim@example.com", "guess" + i)).error, "FOCUS_BAD_PASSWORD");
  }
  // Locked for this IP, even with the right password...
  assert.equal((await call("focus_login", "victim@example.com", "rightpass1")).error, "FOCUS_RATE_LIMITED");
  // ...but the real owner on another IP still gets in.
  await setIp("2.2.2.2");
  assert.ok((await call("focus_login", "victim@example.com", "rightpass1")).token);

  // Spraying many emails from one IP trips the per-IP cap.
  await setIp("3.3.3.3");
  for (let i = 0; i < 30; i++) await call("focus_login", `user${i}@example.com`, "x");
  assert.equal((await call("focus_login", "someone@example.com", "x")).error, "FOCUS_RATE_LIMITED");

  // Recovery-code guessing is throttled too.
  await setIp("4.4.4.4");
  for (let i = 0; i < 8; i++) await call("focus_reset_password", "victim@example.com", "WRONG", "newpass11");
  assert.equal((await call("focus_reset_password", "victim@example.com", "WRONG", "newpass11")).error, "FOCUS_RATE_LIMITED");

  // Registration is capped per IP.
  await setIp("5.5.5.5");
  for (let i = 0; i < 10; i++) assert.ok((await call("focus_register", "R", `r${i}@example.com`, "password1")).token);
  assert.equal((await call("focus_register", "R", "r10@example.com", "password1")).error, "FOCUS_RATE_LIMITED");
});
