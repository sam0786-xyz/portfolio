import { checkFocusAuth, focusRpc, FocusSessionExpiredError } from "./focus-auth.js";

// Per-user cache: `${CACHE_PREFIX}${email}` -> { state, dirty }. The cloud copy
// (focus_user_state, via RPC) is the source of truth; the cache keeps the app
// usable offline and holds edits that haven't synced yet (dirty = true).
const CACHE_PREFIX = "sameer-focus-os-v2:";
// Pre-accounts builds kept one unscoped copy per browser. It is adopted once
// by the first account that signs in here with no cloud data, then removed.
const LEGACY_KEY = "sameer-focus-os-v1";

export const defaultFocusState = {
  settings: {
    focusMinutes: 50,
    shortBreakMinutes: 10,
    longBreakMinutes: 30,
    longBreakInterval: 3,
    dailyGoal: 4
  },
  tasks: [],
  sessions: [],
  activeTaskId: null,
  updatedAt: new Date().toISOString()
};

export function createId(prefix = "item") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function todayKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export { FocusSessionExpiredError };

function cacheKey(email) {
  return `${CACHE_PREFIX}${email}`;
}

function readCache(email) {
  try {
    const raw = JSON.parse(localStorage.getItem(cacheKey(email)) || "null");
    if (raw && raw.state) return { state: normalizeState(raw.state), dirty: Boolean(raw.dirty) };
  } catch {}
  return null;
}

function writeCache(email, state, dirty) {
  try {
    localStorage.setItem(cacheKey(email), JSON.stringify({ state, dirty }));
  } catch {}
}

function readLegacyState() {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    return raw ? normalizeState(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function hasData(state) {
  return Boolean(state && (state.tasks.length || state.sessions.length));
}

export function normalizeState(parsed) {
  const base = structuredClone(defaultFocusState);
  if (!parsed || typeof parsed !== "object") return base;
  return {
    ...base,
    ...parsed,
    settings: { ...base.settings, ...(parsed.settings || {}) },
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : []
  };
}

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
    if (error instanceof FocusSessionExpiredError) throw error;
    // Offline / server unreachable: keep working from the cache.
    return cached?.state ?? structuredClone(defaultFocusState);
  }

  // Edits made while offline (or before a failed sync) win, then get pushed.
  if (cached?.dirty) return saveFocusState(cached.state);

  // The legacy copy goes to the first account that signs in on this browser
  // after the upgrade (if that account has no cloud data), never to a later one.
  const legacy = readLegacyState();
  localStorage.removeItem(LEGACY_KEY);

  if (remote?.state) {
    const state = normalizeState(remote.state);
    writeCache(auth.email, state, false);
    return state;
  }

  // No cloud copy yet: upload whatever this browser already has.
  const seed = hasData(cached?.state) ? cached.state : hasData(legacy) ? legacy : null;
  if (!seed) return cached?.state ?? structuredClone(defaultFocusState);
  return saveFocusState(seed);
}

// Saves run one at a time so an older write can't land after a newer one.
let saveChain = Promise.resolve();

/**
 * Cache locally right away and sync to the cloud in the background. Resolves
 * with the stamped state without waiting for the network.
 */
export function saveFocusState(state) {
  const next = { ...state, updatedAt: new Date().toISOString() };
  const auth = checkFocusAuth();
  if (!auth) return Promise.resolve(next);

  writeCache(auth.email, next, true);
  saveChain = saveChain.then(async () => {
    try {
      await focusRpc("focus_save_state", { p_token: auth.token, p_state: next });
      // Only clear the flag if nothing newer was cached while this was in flight.
      const current = readCache(auth.email);
      if (current?.state?.updatedAt === next.updatedAt) writeCache(auth.email, next, false);
    } catch {
      // Stays dirty; pushed again on the next save or page load.
    }
  });
  return Promise.resolve(next);
}

/** Resolves once every queued save has been attempted. */
export function flushFocusSaves() {
  return saveChain;
}

export function calculateStreak(sessions) {
  const days = new Set(
    sessions
      .filter((session) => session.mode === "focus")
      .map((session) => todayKey(new Date(session.completedAt)))
  );
  let streak = 0;
  const cursor = new Date();
  while (days.has(todayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
