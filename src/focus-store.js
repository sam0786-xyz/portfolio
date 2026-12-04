import { checkFocusAuth, focusRpc, FocusSessionExpiredError } from "./focus-auth.js";
import {
  compactState,
  createDefaultState,
  hasData,
  mergeStates,
  normalizeState,
  stampChanges
} from "./focus-model.js";

export { FocusSessionExpiredError };
export { calculateStreak, createId, todayKey } from "./focus-model.js";

// Per-user cache: `${CACHE_PREFIX}${email}` ->
//   { state, dirty, rev, remoteUpdatedAt }
// The cloud copy (focus_user_state, via RPC) is the source of truth. The cache
// keeps the app usable offline and holds edits that haven't synced yet.
// remoteUpdatedAt is the cloud version those edits were based on; it is sent
// with each save so the server can detect another device's newer save.
const CACHE_PREFIX = "sameer-focus-os-v2:";
// Pre-accounts builds kept one unscoped copy per browser. It is adopted once
// by the first account that signs in here with no cloud data, then removed.
const LEGACY_KEY = "sameer-focus-os-v1";
const SYNC_DELAY_MS = 400;
const MAX_CONFLICT_RETRIES = 4;

const stateListeners = new Set();
const statusListeners = new Set();
let syncStatus = "idle";
// The state as last handed to (or received from) the app. Each save is
// diffed against it to stamp what changed. Kept as a private deep copy
// because the app mutates its own state object in place.
let baseline = null;
let profile = null;
let syncTimer = 0;
let syncChain = Promise.resolve();

/* ═══ Listeners ═══ */

/** Called with the merged state when another device's changes arrive. */
export function onFocusStateChange(fn) {
  stateListeners.add(fn);
  return () => stateListeners.delete(fn);
}

/** Called with "syncing" | "synced" | "offline" | "expired". */
export function onSyncStatusChange(fn) {
  statusListeners.add(fn);
  fn(syncStatus);
  return () => statusListeners.delete(fn);
}

export function getSyncStatus() {
  return syncStatus;
}

/** { name, needsRecoveryCode } from the last successful cloud load. */
export function getRemoteProfile() {
  return profile;
}

function setStatus(next) {
  if (next === syncStatus) return;
  syncStatus = next;
  statusListeners.forEach((fn) => fn(next));
}

function emitState(state) {
  stateListeners.forEach((fn) => fn(structuredClone(state)));
}

/* ═══ Cache ═══ */

function cacheKey(email) {
  return `${CACHE_PREFIX}${email}`;
}

function readCache(email) {
  try {
    const raw = JSON.parse(localStorage.getItem(cacheKey(email)) || "null");
    if (raw && raw.state) {
      return {
        state: normalizeState(raw.state),
        dirty: Boolean(raw.dirty),
        rev: raw.rev || 0,
        remoteUpdatedAt: raw.remoteUpdatedAt ?? null
      };
    }
  } catch {}
  return null;
}

function writeCache(email, entry) {
  try {
    localStorage.setItem(cacheKey(email), JSON.stringify(entry));
  } catch {}
}

export function clearFocusCache(email) {
  localStorage.removeItem(cacheKey(email));
}

function readLegacyState() {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    return raw ? normalizeState(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/**
 * Combine this browser's cache with the cloud copy. Unsynced local edits are
 * merged item by item; a fully synced cache simply takes the cloud copy (so a
 * long-idle device can't resurrect items deleted elsewhere).
 */
function combine(cached, remoteState) {
  const remote = normalizeState(remoteState);
  if (cached?.dirty) return mergeStates(cached.state, remote);
  const activeTaskId = cached?.state?.activeTaskId;
  return {
    ...remote,
    activeTaskId: remote.tasks.some((t) => t.id === activeTaskId && t.status !== "done") ? activeTaskId : null
  };
}

function adopt(state) {
  baseline = structuredClone(state);
  return structuredClone(state);
}

/* ═══ Load ═══ */

/**
 * Load the signed-in user's state. Throws FocusSessionExpiredError when the
 * login token is no longer valid so the caller can show the sign-in screen.
 */
export async function loadFocusState() {
  const auth = checkFocusAuth();
  if (!auth) throw new FocusSessionExpiredError("Not signed in");

  const cached = readCache(auth.email);
  let remote;
  try {
    remote = await focusRpc("focus_get_state", { p_token: auth.token });
  } catch (error) {
    if (error instanceof FocusSessionExpiredError) {
      setStatus("expired");
      throw error;
    }
    // Offline / server unreachable: keep working from the cache.
    setStatus(cached?.dirty ? "offline" : "idle");
    return adopt(cached?.state ?? createDefaultState());
  }

  profile = { name: remote?.name || auth.name, needsRecoveryCode: Boolean(remote?.needs_recovery_code) };
  const legacy = readLegacyState();
  localStorage.removeItem(LEGACY_KEY);

  let state;
  let dirty;
  if (remote?.state) {
    state = combine(cached, remote.state);
    dirty = Boolean(cached?.dirty);
  } else {
    // No cloud copy yet: upload whatever this browser already has.
    state = hasData(cached?.state) ? cached.state : hasData(legacy) ? legacy : cached?.state ?? createDefaultState();
    dirty = hasData(state);
  }

  const compacted = compactState(state);
  if (compacted !== state) dirty = true;
  writeCache(auth.email, { state: compacted, dirty, rev: (cached?.rev || 0) + 1, remoteUpdatedAt: remote?.updated_at ?? null });
  if (dirty) scheduleSync(0);
  else setStatus("synced");
  return adopt(compacted);
}

/**
 * Pull the cloud copy and merge in changes made on other devices. Used when
 * the tab regains focus, comes back online, or on a slow interval.
 */
export async function refreshFocusState() {
  const auth = checkFocusAuth();
  if (!auth) return null;
  let remote;
  try {
    remote = await focusRpc("focus_get_state", { p_token: auth.token });
  } catch (error) {
    setStatus(error instanceof FocusSessionExpiredError ? "expired" : "offline");
    return null;
  }
  profile = { name: remote?.name || auth.name, needsRecoveryCode: Boolean(remote?.needs_recovery_code) };
  const cached = readCache(auth.email);
  if (!cached || !remote?.state || remote.updated_at === cached.remoteUpdatedAt) {
    if (cached?.dirty) scheduleSync(0);
    return null;
  }
  const merged = compactState(combine(cached, remote.state));
  writeCache(auth.email, { state: merged, dirty: cached.dirty, rev: cached.rev + 1, remoteUpdatedAt: remote.updated_at });
  baseline = structuredClone(merged);
  emitState(merged);
  if (cached.dirty) scheduleSync(0);
  return merged;
}

/* ═══ Save + sync ═══ */

/**
 * Record a change: stamp what changed, cache it, and sync to the cloud in the
 * background. Returns the stamped state immediately.
 */
export function saveFocusState(state) {
  const auth = checkFocusAuth();
  const now = new Date().toISOString();
  const stamped = compactState({ ...stampChanges(baseline, state, now), updatedAt: now });
  if (!auth) return adopt(stamped);

  const cached = readCache(auth.email);
  writeCache(auth.email, {
    state: stamped,
    dirty: true,
    rev: (cached?.rev || 0) + 1,
    remoteUpdatedAt: cached?.remoteUpdatedAt ?? null
  });
  // Pending changes: don't keep showing "Saved" until they're uploaded.
  setStatus("syncing");
  scheduleSync();
  return adopt(stamped);
}

function scheduleSync(delay = SYNC_DELAY_MS) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncChain = syncChain.then(runSync, runSync);
  }, delay);
}

/** Push pending edits now and wait until every queued sync has finished. */
export function flushFocusSaves() {
  clearTimeout(syncTimer);
  syncChain = syncChain.then(runSync, runSync);
  return syncChain;
}

async function runSync() {
  const auth = checkFocusAuth();
  if (!auth) return;
  for (let attempt = 0; attempt <= MAX_CONFLICT_RETRIES; attempt++) {
    const entry = readCache(auth.email);
    if (!entry?.dirty) {
      setStatus("synced");
      return;
    }
    setStatus("syncing");
    let result;
    try {
      result = await focusRpc("focus_save_state", {
        p_token: auth.token,
        p_state: entry.state,
        p_base_updated_at: entry.remoteUpdatedAt
      });
    } catch (error) {
      // Stays dirty: retried on the next save, on reconnect, or on next load.
      setStatus(error instanceof FocusSessionExpiredError ? "expired" : "offline");
      return;
    }

    const latest = readCache(auth.email) || entry;
    if (result?.conflict) {
      // Another device saved first: merge its copy with ours and try again.
      const merged = compactState(mergeStates(latest.state, normalizeState(result.state)));
      writeCache(auth.email, { state: merged, dirty: true, rev: latest.rev + 1, remoteUpdatedAt: result.updated_at });
      baseline = structuredClone(merged);
      emitState(merged);
      continue;
    }
    // Saved. If more edits were cached while the request was in flight,
    // they are based on the version we just wrote, and go out next.
    const unchanged = latest.rev === entry.rev;
    writeCache(auth.email, { ...latest, dirty: !unchanged, remoteUpdatedAt: result.updated_at });
    if (unchanged) {
      setStatus("synced");
      return;
    }
  }
  // Still behind after several rounds (very busy edits on two devices):
  // back off and try again shortly.
  setStatus("syncing");
  scheduleSync(5000);
}

if (typeof window !== "undefined" && window.addEventListener) {
  window.addEventListener("online", () => scheduleSync(0));
}
