// Focus OS data model: pure functions only (no DOM, no network), so they can
// be unit-tested in Node. The sync engine (focus-store.js) and the UI
// (focus.js) build on these.

export const DEFAULT_SETTINGS = Object.freeze({
  focusMinutes: 50,
  shortBreakMinutes: 10,
  longBreakMinutes: 30,
  longBreakInterval: 3,
  dailyGoal: 4,
  sound: true,
  notifications: true
});

export const REPEAT_LABELS = { none: "Does not repeat", daily: "Daily", weekdays: "Weekdays", weekly: "Weekly" };

// Sessions older than this are rolled up into daily totals (state.archive).
export const ARCHIVE_AFTER_DAYS = 365;
// Deletion markers are kept this long so other devices learn about deletions.
export const TOMBSTONE_DAYS = 90;

export function createDefaultState() {
  return {
    settings: { ...DEFAULT_SETTINGS },
    settingsUpdatedAt: "",
    tasks: [],
    sessions: [],
    deleted: {},
    archive: null,
    activeTaskId: null,
    updatedAt: new Date().toISOString()
  };
}

export function normalizeState(parsed) {
  const base = createDefaultState();
  if (!parsed || typeof parsed !== "object") return base;
  return {
    ...base,
    ...parsed,
    settings: { ...base.settings, ...(parsed.settings || {}) },
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    deleted: parsed.deleted && typeof parsed.deleted === "object" ? parsed.deleted : {},
    archive: parsed.archive && typeof parsed.archive === "object" ? parsed.archive : null
  };
}

export function hasData(state) {
  return Boolean(state && (state.tasks?.length || state.sessions?.length || state.archive));
}

/* ═══ Dates ═══ */

export function createId(prefix = "item") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function todayKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key, days) {
  const date = parseKey(key);
  date.setDate(date.getDate() + days);
  return todayKey(date);
}

/** Monday of the week containing `key`. */
export function weekStart(key) {
  const date = parseKey(key);
  const offset = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - offset);
  return todayKey(date);
}

/* ═══ Change tracking ═══ */

const withoutStamp = ({ updatedAt, ...rest }) => JSON.stringify(rest);

/**
 * Compare `next` with the last known state `prev` and stamp what changed:
 * updatedAt on new or edited tasks/sessions, a deletion marker for removed
 * ones, and settingsUpdatedAt when settings change. This is what lets two
 * devices' copies be merged item by item instead of one overwriting the other.
 */
export function stampChanges(prev, next, now = new Date().toISOString()) {
  const result = { ...next, deleted: { ...(next.deleted || {}) } };
  const stampList = (prevList, nextList) => {
    const before = new Map((prevList || []).map((item) => [item.id, withoutStamp(item)]));
    const after = nextList.map((item) =>
      before.get(item.id) === withoutStamp(item) ? item : { ...item, updatedAt: now }
    );
    const kept = new Set(nextList.map((item) => item.id));
    for (const id of before.keys()) if (!kept.has(id)) result.deleted[id] = now;
    return after;
  };
  result.tasks = stampList(prev?.tasks, next.tasks || []);
  result.sessions = stampList(prev?.sessions, next.sessions || []);
  if (prev && JSON.stringify(prev.settings) !== JSON.stringify(next.settings)) {
    result.settingsUpdatedAt = now;
  }
  return result;
}

/**
 * Merge two copies of a user's state (e.g. this device and the cloud).
 * Per item, the newer edit wins; deletions win over older edits; settings
 * follow the newer settings change; activeTaskId stays device-local.
 */
export function mergeStates(local, remote, now = new Date()) {
  const a = normalizeState(local);
  const b = normalizeState(remote);

  const deleted = { ...b.deleted };
  for (const [id, at] of Object.entries(a.deleted)) {
    if (!deleted[id] || at > deleted[id]) deleted[id] = at;
  }
  const tombstoneCutoff = new Date(now.getTime() - TOMBSTONE_DAYS * 86400000).toISOString();
  for (const [id, at] of Object.entries(deleted)) if (at < tombstoneCutoff) delete deleted[id];

  const archive = pickArchive(a.archive, b.archive);
  const before = archive?.before || "";

  const mergeList = (left, right) => {
    const byId = new Map();
    for (const item of [...right, ...left]) {
      const existing = byId.get(item.id);
      if (!existing || (item.updatedAt || "") > (existing.updatedAt || "")) byId.set(item.id, item);
    }
    return [...byId.values()].filter((item) => !deleted[item.id] || (item.updatedAt || "") > deleted[item.id]);
  };

  const tasks = mergeList(a.tasks, b.tasks)
    .sort((x, y) => (y.createdAt || y.updatedAt || "").localeCompare(x.createdAt || x.updatedAt || ""));
  const sessions = mergeList(a.sessions, b.sessions)
    .filter((s) => !before || todayKey(new Date(s.completedAt)) >= before)
    .sort((x, y) => (y.completedAt || "").localeCompare(x.completedAt || ""));

  const localSettingsNewer = (a.settingsUpdatedAt || "") > (b.settingsUpdatedAt || "");
  return {
    ...b,
    settings: localSettingsNewer ? a.settings : b.settings,
    settingsUpdatedAt: localSettingsNewer ? a.settingsUpdatedAt : b.settingsUpdatedAt,
    tasks,
    sessions,
    deleted,
    archive,
    activeTaskId: tasks.some((t) => t.id === a.activeTaskId && t.status !== "done") ? a.activeTaskId : null,
    updatedAt: a.updatedAt > b.updatedAt ? a.updatedAt : b.updatedAt
  };
}

function pickArchive(x, y) {
  if (!x) return y || null;
  if (!y) return x;
  return (x.before || "") >= (y.before || "") ? x : y;
}

/* ═══ Archiving ═══ */

function emptyArchive() {
  return { before: "", days: {}, hours: Array(24).fill(0), weekdays: Array(7).fill(0), tasks: {} };
}

/**
 * Roll focus sessions older than ARCHIVE_AFTER_DAYS into daily, hourly,
 * weekday and per-task totals, so the saved document stays small no matter
 * how long someone uses Focus OS. Break sessions that old are dropped.
 * Archive boundaries only move forward, which keeps merging safe.
 */
export function compactState(state, today = todayKey()) {
  const cutoff = addDays(today, -ARCHIVE_AFTER_DAYS);
  const old = state.sessions.filter((s) => todayKey(new Date(s.completedAt)) < cutoff);
  if (!old.length) return state;

  const archive = structuredClone(state.archive || emptyArchive());
  for (const s of old) {
    if (s.mode !== "focus") continue;
    const at = new Date(s.completedAt);
    const key = todayKey(at);
    const minutes = s.durationMinutes || 0;
    const day = (archive.days[key] ||= { sessions: 0, minutes: 0 });
    day.sessions += 1;
    day.minutes += minutes;
    archive.hours[at.getHours()] += 1;
    archive.weekdays[at.getDay()] += 1;
    if (s.taskId) {
      const task = (archive.tasks[s.taskId] ||= { sessions: 0, minutes: 0 });
      task.sessions += 1;
      task.minutes += minutes;
    }
  }
  archive.before = cutoff > (archive.before || "") ? cutoff : archive.before;
  const oldIds = new Set(old.map((s) => s.id));
  return { ...state, archive, sessions: state.sessions.filter((s) => !oldIds.has(s.id)) };
}

/* ═══ Tasks ═══ */

export function nextOccurrence(key, repeat) {
  if (repeat === "daily") return addDays(key, 1);
  if (repeat === "weekly") return addDays(key, 7);
  if (repeat === "weekdays") {
    let next = addDays(key, 1);
    while ([0, 6].includes(parseKey(next).getDay())) next = addDays(next, 1);
    return next;
  }
  return null;
}

/**
 * Toggle a task done/undone. Completing a repeating task schedules its next
 * occurrence (after today, so finishing an overdue daily task doesn't create
 * another overdue one).
 */
export function toggleTask(state, id, now = new Date()) {
  const task = state.tasks.find((t) => t.id === id);
  if (!task) return state;
  const done = task.status !== "done";
  let tasks = state.tasks.map((t) => t.id !== id ? t : done
    ? { ...t, status: "done", completedAt: now.toISOString() }
    : (({ completedAt, ...rest }) => ({ ...rest, status: "todo" }))(t));

  if (done && task.repeat && task.repeat !== "none") {
    const today = todayKey(now);
    let next = nextOccurrence(task.date, task.repeat);
    while (next && next <= today) next = nextOccurrence(next, task.repeat);
    const seriesId = task.seriesId || task.id;
    const exists = tasks.some((t) => (t.seriesId || t.id) === seriesId && t.date === next);
    if (next && !exists) {
      const { completedAt, updatedAt, ...template } = task;
      tasks = [{ ...template, id: createId("task"), seriesId, date: next, status: "todo", createdAt: now.toISOString() }, ...tasks];
    }
  }
  return {
    ...state,
    tasks,
    activeTaskId: done && state.activeTaskId === id ? null : state.activeTaskId
  };
}

/** Move every unfinished task dated before today to today. */
export function carryOverTasks(state, today = todayKey()) {
  let count = 0;
  const tasks = state.tasks.map((t) => {
    if (t.status === "done" || t.date >= today) return t;
    count += 1;
    return { ...t, date: today };
  });
  return { state: { ...state, tasks }, count };
}

/* ═══ Insights ═══ */

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function focusSessions(state) {
  return state.sessions.filter((s) => s.mode === "focus");
}

/** Map of day key -> { sessions, minutes }, including archived history. */
export function dayTotals(state) {
  const totals = new Map(Object.entries(state.archive?.days || {}).map(([k, v]) => [k, { ...v }]));
  for (const s of focusSessions(state)) {
    const key = todayKey(new Date(s.completedAt));
    const day = totals.get(key) || { sessions: 0, minutes: 0 };
    day.sessions += 1;
    day.minutes += s.durationMinutes || 0;
    totals.set(key, day);
  }
  return totals;
}

export function calculateStreak(sessionsOrState, today = new Date()) {
  const days = Array.isArray(sessionsOrState)
    ? new Set(sessionsOrState.filter((s) => s.mode === "focus").map((s) => todayKey(new Date(s.completedAt))))
    : new Set(dayTotals(sessionsOrState).keys());
  let streak = 0;
  let key = todayKey(today);
  while (days.has(key)) {
    streak += 1;
    key = addDays(key, -1);
  }
  return streak;
}

export function longestStreak(state) {
  const keys = [...dayTotals(state).keys()].sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const key of keys) {
    run = prev && addDays(prev, 1) === key ? run + 1 : 1;
    best = Math.max(best, run);
    prev = key;
  }
  return best;
}

export function taskTime(state, taskId) {
  const archived = state.archive?.tasks?.[taskId] || { sessions: 0, minutes: 0 };
  return focusSessions(state)
    .filter((s) => s.taskId === taskId)
    .reduce((acc, s) => ({ sessions: acc.sessions + 1, minutes: acc.minutes + (s.durationMinutes || 0) }), { ...archived });
}

export function formatMinutes(minutes) {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function formatHour(h) {
  if (h === 0) return "12 AM";
  if (h === 12) return "12 PM";
  return h < 12 ? `${h} AM` : `${h - 12} PM`;
}

/** Actual vs estimated sessions over finished tasks that logged any time. */
export function estimateAccuracy(state) {
  const rows = state.tasks
    .filter((t) => t.status === "done")
    .map((t) => ({ estimated: Math.max(1, t.estimatedSessions || 1), actual: taskTime(state, t.id).sessions }))
    .filter((r) => r.actual > 0);
  if (!rows.length) return { count: 0, ratio: null };
  const actual = rows.reduce((s, r) => s + r.actual, 0);
  const estimated = rows.reduce((s, r) => s + r.estimated, 0);
  return { count: rows.length, ratio: actual / estimated };
}

export function computeInsights(state, now = new Date()) {
  const sessions = focusSessions(state);
  const archive = state.archive || emptyArchive();
  const totals = dayTotals(state);

  const hourCounts = [...archive.hours];
  const weekdayCounts = [...archive.weekdays];
  for (const s of sessions) {
    const at = new Date(s.completedAt);
    hourCounts[at.getHours()] += 1;
    weekdayCounts[at.getDay()] += 1;
  }
  let totalSessions = 0;
  let totalMinutes = 0;
  for (const day of totals.values()) {
    totalSessions += day.sessions;
    totalMinutes += day.minutes;
  }
  const activeDays = totals.size;

  const doneTasks = state.tasks.filter((t) => t.status === "done").length;
  const last7 = [];
  for (let i = 6; i >= 0; i--) {
    const key = addDays(todayKey(now), -i);
    last7.push({ day: parseKey(key).toLocaleDateString("en", { weekday: "short" }), count: totals.get(key)?.sessions || 0 });
  }

  return {
    totalSessions,
    totalHours: (totalMinutes / 60).toFixed(1),
    activeDays,
    avgPerDay: activeDays ? (totalSessions / activeDays).toFixed(1) : "0",
    peakHourLabel: totalSessions ? formatHour(hourCounts.indexOf(Math.max(...hourCounts))) : "—",
    peakDayLabel: totalSessions ? DAY_NAMES[weekdayCounts.indexOf(Math.max(...weekdayCounts))] : "—",
    completionRate: state.tasks.length ? Math.round((doneTasks / state.tasks.length) * 100) : 0,
    streak: calculateStreak(state, now),
    longestStreak: longestStreak(state),
    last7,
    maxLast7: Math.max(1, ...last7.map((d) => d.count)),
    accuracy: estimateAccuracy(state)
  };
}

function summarizeRange(state, totals, from, to) {
  let sessions = 0;
  let minutes = 0;
  let activeDays = 0;
  let best = null;
  for (let key = from; key <= to; key = addDays(key, 1)) {
    const day = totals.get(key);
    if (!day) continue;
    sessions += day.sessions;
    minutes += day.minutes;
    activeDays += 1;
    if (!best || day.minutes > best.minutes) best = { key, minutes: day.minutes };
  }
  const tasksDone = state.tasks.filter((t) => {
    if (t.status !== "done" || !t.completedAt) return false;
    const key = todayKey(new Date(t.completedAt));
    return key >= from && key <= to;
  }).length;
  return {
    from, to, sessions, minutes, activeDays, tasksDone,
    bestDay: best ? DAY_NAMES[parseKey(best.key).getDay()] : null
  };
}

/** This week (Monday to today) against the whole of last week. */
export function weeklyReview(state, now = new Date()) {
  const totals = dayTotals(state);
  const today = todayKey(now);
  const thisStart = weekStart(today);
  const lastStart = addDays(thisStart, -7);
  const thisWeek = summarizeRange(state, totals, thisStart, today);
  const lastWeek = summarizeRange(state, totals, lastStart, addDays(thisStart, -1));
  const goalMinutes = (state.settings.dailyGoal || 4) * (state.settings.focusMinutes || 50) * 7;
  return { thisWeek, lastWeek, goalMinutes };
}

/**
 * GitHub-style grid: `weeks` columns (Sunday-first) ending this week.
 * Levels 0-4 are relative to the daily goal (sessions x focus length).
 */
export function heatmap(state, now = new Date(), weeks = 53) {
  const totals = dayTotals(state);
  const today = todayKey(now);
  const goal = Math.max(1, (state.settings.dailyGoal || 4) * (state.settings.focusMinutes || 50));
  const firstSunday = addDays(today, -parseKey(today).getDay() - (weeks - 1) * 7);
  const columns = [];
  for (let w = 0; w < weeks; w++) {
    const column = [];
    for (let d = 0; d < 7; d++) {
      const key = addDays(firstSunday, w * 7 + d);
      const minutes = totals.get(key)?.minutes || 0;
      const ratio = minutes / goal;
      const level = minutes === 0 ? 0 : ratio < 0.25 ? 1 : ratio < 0.5 ? 2 : ratio < 1 ? 3 : 4;
      column.push({ key, minutes, sessions: totals.get(key)?.sessions || 0, level, future: key > today });
    }
    columns.push(column);
  }
  return columns;
}
