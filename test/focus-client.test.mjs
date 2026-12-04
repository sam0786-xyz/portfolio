// End-to-end client tests for Focus OS sign-in and sync, against an in-memory
// fake of the Supabase RPCs that follows supabase/focus-v2.sql's contract.
import { test } from "node:test";
import assert from "node:assert/strict";

/* ═══ Fake browser ═══ */
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear()
};
globalThis.window = globalThis;

/* ═══ Fake server ═══ */
const db = { users: new Map(), tokens: new Map(), state: new Map(), clock: 0 };
let online = true;
let serial = 0;
const ok = (body) => new Response(JSON.stringify(body), { status: 200 });
const raise = (message) => new Response(JSON.stringify({ message }), { status: 400 });
const stamp = () => new Date(Date.UTC(2026, 11, 4, 0, 0, 0, ++db.clock)).toISOString().replace("Z", "123+00:00");
const issue = (email) => { const t = `tok${++serial}`; db.tokens.set(t, email); return t; };

globalThis.fetch = async (url, options = {}) => {
  if (url === "/api/public-config") return ok({ supabaseUrl: "https://example.supabase.co", supabaseAnonKey: "anon" });
  if (!online) throw new TypeError("Failed to fetch");
  const fn = url.split("/rpc/")[1];
  const b = JSON.parse(options.body);
  const who = () => db.tokens.get(b.p_token);
  switch (fn) {
    case "focus_register": {
      if (db.users.has(b.p_email)) return ok({ error: "FOCUS_EMAIL_TAKEN" });
      db.users.set(b.p_email, { name: b.p_name, password: b.p_password, code: "CODE-1" });
      return ok({ name: b.p_name, email: b.p_email, token: issue(b.p_email), recovery_code: "CODE-1" });
    }
    case "focus_login": {
      const u = db.users.get(b.p_email);
      if (!u) return ok({ error: "FOCUS_NO_ACCOUNT" });
      if (u.password !== b.p_password) return ok({ error: "FOCUS_BAD_PASSWORD" });
      return ok({ name: u.name, email: b.p_email, token: issue(b.p_email), needs_recovery_code: !u.code });
    }
    case "focus_reset_password": {
      const u = db.users.get(b.p_email);
      if (!u || u.code !== b.p_recovery_code) return ok({ error: "FOCUS_BAD_RECOVERY_CODE" });
      u.password = b.p_new_password;
      u.code = "CODE-2";
      for (const [t, e] of db.tokens) if (e === b.p_email) db.tokens.delete(t);
      return ok({ name: u.name, email: b.p_email, token: issue(b.p_email), recovery_code: u.code });
    }
    case "focus_get_state": {
      const e = who();
      if (!e) return raise("FOCUS_SESSION_EXPIRED");
      const row = db.state.get(e);
      return ok({ state: row?.state ?? null, updated_at: row?.updated_at ?? null, name: db.users.get(e)?.name, needs_recovery_code: false });
    }
    case "focus_save_state": {
      const e = who();
      if (!e) return raise("FOCUS_SESSION_EXPIRED");
      const row = db.state.get(e);
      if (row && row.updated_at !== b.p_base_updated_at) return ok({ conflict: true, state: row.state, updated_at: row.updated_at });
      const updated_at = stamp();
      db.state.set(e, { state: structuredClone(b.p_state), updated_at });
      return ok({ updated_at });
    }
    case "focus_logout":
      db.tokens.delete(b.p_token);
      return new Response(null, { status: 204 });
  }
  throw new Error(`unexpected ${url}`);
};

const auth = await import("../src/focus-auth.js");
const fs = await import("../src/focus-store.js");
// A second browser: its own copy of the sync module (and, via asOtherDevice, its own storage).
const phoneFs = await import("../src/focus-store.js?device=phone");

const statuses = [];
fs.onSyncStatusChange((s) => statuses.push(s));
const remoteChanges = [];
fs.onFocusStateChange((s) => remoteChanges.push(s));

const task = (id, title = id) => ({ id, title, date: "2026-12-04", priority: "Medium", status: "todo", estimatedSessions: 1, createdAt: new Date().toISOString() });

// Simulate another device: its own cache, sharing the server.
async function asOtherDevice(run) {
  const saved = new Map(store);
  store.clear();
  try {
    return await run();
  } finally {
    store.clear();
    for (const [k, v] of saved) store.set(k, v);
  }
}

test("account survives losing all browser data; legacy data is adopted", async () => {
  localStorage.setItem("sameer-focus-os-v1", JSON.stringify({ tasks: [task("legacy")], sessions: [] }));
  const reg = await auth.registerFocusUser("Asha", "Asha@Example.com", "password1");
  assert.equal(reg.user.email, "asha@example.com");
  assert.equal(reg.recoveryCode, "CODE-1");

  let state = await fs.loadFocusState();
  await fs.flushFocusSaves();
  assert.deepEqual(state.tasks.map((t) => t.id), ["legacy"]);
  assert.equal(db.state.get("asha@example.com").state.tasks[0].id, "legacy");
  assert.equal(localStorage.getItem("sameer-focus-os-v1"), null);

  state.tasks.unshift(task("t1", "deep work"));
  state.sessions.unshift({ id: "s1", mode: "focus", durationMinutes: 50, completedAt: new Date().toISOString() });
  state = fs.saveFocusState(state);
  await fs.flushFocusSaves();
  assert.equal(fs.getSyncStatus(), "synced");

  localStorage.clear();
  assert.equal(auth.checkFocusAuth(), null);
  assert.match((await auth.loginFocusUser("asha@example.com", "nope")).error, /Wrong password/);
  assert.match((await auth.loginFocusUser("ghost@example.com", "x")).error, /No account/);
  assert.match((await auth.registerFocusUser("A", "asha@example.com", "password1")).error, /already exists/);
  assert.ok((await auth.loginFocusUser("asha@example.com", "password1")).user);
  state = await fs.loadFocusState();
  assert.deepEqual(state.tasks.map((t) => t.id).sort(), ["legacy", "t1"]);
  assert.equal(state.sessions.length, 1);
});

test("offline edits stay queued and upload when back online", async () => {
  let state = await fs.loadFocusState();
  online = false;
  state.tasks.unshift(task("offline"));
  state = fs.saveFocusState(state);
  await fs.flushFocusSaves();
  assert.equal(fs.getSyncStatus(), "offline");
  assert.equal(db.state.get("asha@example.com").state.tasks.length, 2);

  state = await fs.loadFocusState(); // reload while offline: served from cache
  assert.equal(state.tasks.length, 3);
  online = true;
  await fs.loadFocusState();
  await fs.flushFocusSaves();
  assert.equal(db.state.get("asha@example.com").state.tasks.length, 3);
  assert.equal(fs.getSyncStatus(), "synced");
});

test("two devices editing at once are merged, not overwritten", async () => {
  let laptop = await fs.loadFocusState();

  // The phone (another browser) signs in, deletes a task and adds one.
  await asOtherDevice(async () => {
    await auth.loginFocusUser("asha@example.com", "password1");
    let phone = await phoneFs.loadFocusState();
    phone.tasks = phone.tasks.filter((t) => t.id !== "legacy");
    phone.tasks.unshift(task("from-phone"));
    phone = phoneFs.saveFocusState(phone);
    await phoneFs.flushFocusSaves();
  });

  // The laptop, still holding the old version, adds a task and edits another.
  laptop.tasks.unshift(task("from-laptop"));
  laptop.tasks = laptop.tasks.map((t) => (t.id === "t1" ? { ...t, title: "renamed on laptop" } : t));
  laptop = fs.saveFocusState(laptop);
  remoteChanges.length = 0;
  await fs.flushFocusSaves();

  const saved = db.state.get("asha@example.com").state;
  assert.deepEqual(saved.tasks.map((t) => t.id).sort(), ["from-laptop", "from-phone", "offline", "t1"]);
  assert.equal(saved.tasks.find((t) => t.id === "t1").title, "renamed on laptop");
  assert.ok(saved.deleted.legacy, "the phone's deletion is kept");
  assert.equal(remoteChanges.length, 1, "the UI is told about the merged state");
  assert.equal(fs.getSyncStatus(), "synced");
});

test("refresh picks up another device's changes", async () => {
  await fs.loadFocusState();
  await asOtherDevice(async () => {
    await auth.loginFocusUser("asha@example.com", "password1");
    const phone = await phoneFs.loadFocusState();
    phone.tasks.unshift(task("later-from-phone"));
    phoneFs.saveFocusState(phone);
    await phoneFs.flushFocusSaves();
  });
  const merged = await fs.refreshFocusState();
  assert.ok(merged.tasks.some((t) => t.id === "later-from-phone"));
  assert.equal(await fs.refreshFocusState(), null, "nothing new the second time");
});

test("password reset with recovery code signs out other devices", async () => {
  const oldToken = auth.checkFocusAuth().token;
  assert.match((await auth.resetFocusPassword("asha@example.com", "WRONG", "newpass11")).error, /don't match/);
  const reset = await auth.resetFocusPassword("asha@example.com", "CODE-1", "newpass11");
  assert.equal(reset.recoveryCode, "CODE-2");
  assert.notEqual(auth.checkFocusAuth().token, oldToken);

  // A device still holding the old token is told it's signed out.
  const current = auth.checkFocusAuth();
  localStorage.setItem("sameer-focus-auth-v2", JSON.stringify({ ...current, token: oldToken }));
  await assert.rejects(fs.loadFocusState(), fs.FocusSessionExpiredError);
  assert.equal(fs.getSyncStatus(), "expired");
  localStorage.setItem("sameer-focus-auth-v2", JSON.stringify(current));
  assert.ok((await fs.loadFocusState()).tasks.length > 0, "data is intact after a reset");
});

test("a second account on the same browser sees none of the first one's data", async () => {
  await auth.signOutFocus();
  await auth.registerFocusUser("Ben", "ben@example.com", "password2");
  const state = await fs.loadFocusState();
  assert.equal(state.tasks.length, 0);
});
