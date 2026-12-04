import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDays,
  calculateStreak,
  carryOverTasks,
  compactState,
  computeInsights,
  createDefaultState,
  dayTotals,
  heatmap,
  longestStreak,
  mergeStates,
  nextOccurrence,
  stampChanges,
  taskTime,
  todayKey,
  toggleTask,
  weekStart,
  weeklyReview
} from "../src/focus-model.js";

const T0 = "2026-12-01T10:00:00.000Z";
const T1 = "2026-12-01T11:00:00.000Z";
const T2 = "2026-12-01T12:00:00.000Z";
const at = (key, hour = 10) => { const d = new Date(`${key}T00:00:00`); d.setHours(hour); return d.toISOString(); };
const session = (id, key, minutes = 50, extra = {}) => ({ id, mode: "focus", durationMinutes: minutes, completedAt: at(key), ...extra });
const task = (id, extra = {}) => ({ id, title: id, date: "2026-12-01", priority: "Medium", status: "todo", estimatedSessions: 1, createdAt: T0, ...extra });

test("stampChanges marks new/edited items, deletions and settings changes", () => {
  const prev = { ...createDefaultState(), tasks: [task("a", { updatedAt: T0 }), task("b", { updatedAt: T0 })] };
  const next = structuredClone(prev);
  next.tasks[0].title = "edited";
  next.tasks = next.tasks.filter((t) => t.id !== "b");
  next.tasks.push(task("c"));
  next.settings.focusMinutes = 25;
  const out = stampChanges(prev, next, T1);
  assert.equal(out.tasks.find((t) => t.id === "a").updatedAt, T1);
  assert.equal(out.tasks.find((t) => t.id === "c").updatedAt, T1);
  assert.equal(out.deleted.b, T1);
  assert.equal(out.settingsUpdatedAt, T1);

  const untouched = stampChanges(out, structuredClone(out), T2);
  assert.equal(untouched.tasks.find((t) => t.id === "a").updatedAt, T1, "unchanged items keep their stamp");
  assert.equal(untouched.settingsUpdatedAt, T1);
});

test("mergeStates: newer edit wins per item, deletions propagate, both sides' additions survive", () => {
  const base = { ...createDefaultState(), tasks: [task("shared", { updatedAt: T0 }), task("doomed", { updatedAt: T0 })] };
  const laptop = stampChanges(base, { ...structuredClone(base), tasks: [task("shared", { title: "laptop edit" }), task("doomed"), task("laptop-new")] }, T1);
  const phoneDraft = structuredClone(base);
  phoneDraft.tasks = phoneDraft.tasks.filter((t) => t.id !== "doomed");
  phoneDraft.tasks.push(task("phone-new"));
  phoneDraft.sessions.push(session("s-phone", "2026-12-01"));
  const phone = stampChanges(base, phoneDraft, T2);

  const merged = mergeStates(laptop, phone, new Date(T2));
  const ids = merged.tasks.map((t) => t.id).sort();
  assert.deepEqual(ids, ["laptop-new", "phone-new", "shared"]);
  assert.equal(merged.tasks.find((t) => t.id === "shared").title, "laptop edit");
  assert.equal(merged.sessions.length, 1);
  assert.deepEqual(mergeStates(phone, laptop, new Date(T2)).tasks.map((t) => t.id).sort(), ids, "merge is symmetric");
});

test("mergeStates: an edit made after a deletion keeps the item; newer settings win", () => {
  const a = { ...createDefaultState(), tasks: [task("x", { title: "revived", updatedAt: T2 })], settings: { ...createDefaultState().settings, focusMinutes: 30 }, settingsUpdatedAt: T0 };
  const b = { ...createDefaultState(), deleted: { x: T1 }, settings: { ...createDefaultState().settings, focusMinutes: 45 }, settingsUpdatedAt: T1 };
  const merged = mergeStates(a, b, new Date(T2));
  assert.equal(merged.tasks[0]?.title, "revived");
  assert.equal(merged.settings.focusMinutes, 45);
});

test("mergeStates drops deletion markers older than 90 days", () => {
  const merged = mergeStates({ ...createDefaultState(), deleted: { old: "2026-01-01T00:00:00.000Z", fresh: T1 } }, createDefaultState(), new Date(T2));
  assert.deepEqual(Object.keys(merged.deleted), ["fresh"]);
});

test("compactState archives sessions older than a year without losing totals", () => {
  const today = "2026-12-04";
  const old = [session("o1", "2025-01-10", 50, { taskId: "t" }), session("o2", "2025-01-10", 25), { ...session("o3", "2025-02-01"), mode: "short" }];
  const recent = [session("r1", "2026-12-03", 50, { taskId: "t" })];
  const state = { ...createDefaultState(), tasks: [task("t")], sessions: [...recent, ...old] };
  const before = computeInsights(state, new Date(`${today}T12:00:00`));
  const compacted = compactState(state, today);

  assert.deepEqual(compacted.sessions.map((s) => s.id), ["r1"]);
  assert.equal(compacted.archive.before, addDays(today, -365));
  assert.deepEqual(compacted.archive.days["2025-01-10"], { sessions: 2, minutes: 75 });
  assert.deepEqual(taskTime(compacted, "t"), { sessions: 2, minutes: 100 });
  const after = computeInsights(compacted, new Date(`${today}T12:00:00`));
  assert.equal(after.totalSessions, before.totalSessions);
  assert.equal(after.totalHours, before.totalHours);
  assert.equal(after.peakHourLabel, before.peakHourLabel);
  assert.equal(compactState(compacted, today), compacted, "no-op when nothing is old enough");

  // Merging with a device that still has the archived sessions doesn't double count.
  const merged = mergeStates(state, compacted);
  assert.equal(computeInsights(merged, new Date(`${today}T12:00:00`)).totalSessions, before.totalSessions);
});

test("repeating tasks schedule their next occurrence after today", () => {
  assert.equal(nextOccurrence("2026-12-04", "daily"), "2026-12-05");
  assert.equal(nextOccurrence("2026-12-04", "weekdays"), "2026-12-07", "Friday -> Monday");
  assert.equal(nextOccurrence("2026-12-04", "weekly"), "2026-12-11");
  assert.equal(nextOccurrence("2026-12-04", "none"), null);

  const now = new Date("2026-12-04T09:00:00");
  let state = { ...createDefaultState(), tasks: [task("d", { repeat: "daily", date: "2026-12-01" })], activeTaskId: "d" };
  state = toggleTask(state, "d", now);
  const next = state.tasks.find((t) => t.id !== "d");
  assert.equal(next.date, "2026-12-05", "overdue daily task done today -> tomorrow");
  assert.equal(next.seriesId, "d");
  assert.equal(next.status, "todo");
  assert.equal(state.activeTaskId, null);
  assert.ok(state.tasks.find((t) => t.id === "d").completedAt);

  // Toggling off and on again doesn't create a duplicate.
  state = toggleTask(toggleTask(state, "d", now), "d", now);
  assert.equal(state.tasks.length, 2);
  assert.equal(toggleTask(state, "d", now).tasks.find((t) => t.id === "d").completedAt, undefined);
});

test("carryOverTasks moves only unfinished overdue tasks", () => {
  const state = { ...createDefaultState(), tasks: [task("late"), task("done-late", { status: "done" }), task("future", { date: "2026-12-09" })] };
  const { state: out, count } = carryOverTasks(state, "2026-12-04");
  assert.equal(count, 1);
  assert.equal(out.tasks.find((t) => t.id === "late").date, "2026-12-04");
  assert.equal(out.tasks.find((t) => t.id === "done-late").date, "2026-12-01");
});

test("streaks, weekly review and heatmap", () => {
  const now = new Date("2026-12-04T18:00:00"); // a Friday
  const state = {
    ...createDefaultState(),
    tasks: [task("w", { status: "done", completedAt: at("2026-12-02") }), task("lw", { status: "done", completedAt: at("2026-11-25") })],
    sessions: [
      session("a", "2026-12-04"), session("b", "2026-12-03"), session("c", "2026-12-02"), session("c2", "2026-12-02"),
      session("d", "2026-11-25"), session("e", "2026-11-20"), session("f", "2026-11-21"), session("g", "2026-11-22"), session("h", "2026-11-23")
    ]
  };
  assert.equal(calculateStreak(state, now), 3);
  assert.equal(calculateStreak(state.sessions, now), 3, "array form still works");
  assert.equal(longestStreak(state), 4);
  assert.equal(weekStart("2026-12-04"), "2026-11-30");

  const { thisWeek, lastWeek } = weeklyReview(state, now);
  assert.deepEqual([thisWeek.sessions, thisWeek.minutes, thisWeek.activeDays, thisWeek.tasksDone, thisWeek.bestDay], [4, 200, 3, 1, "Wednesday"]);
  assert.deepEqual([lastWeek.sessions, lastWeek.activeDays, lastWeek.tasksDone], [2, 2, 1]);

  const grid = heatmap(state, now);
  assert.equal(grid.length, 53);
  assert.ok(grid.every((col) => col.length === 7));
  const cells = grid.flat();
  assert.equal(cells.find((c) => c.key === "2026-12-02").level, 3, "100 of a 200-minute goal = half way");
  assert.equal(cells.find((c) => c.key === "2026-12-03").level, 2, "50 of 200 minutes");
  assert.equal(cells.find((c) => c.key === "2026-12-05").future, true);
  assert.equal(dayTotals(state).get(todayKey(now)).sessions, 1);
});

test("estimate accuracy compares actual sessions with estimates", () => {
  const state = {
    ...createDefaultState(),
    tasks: [task("t1", { status: "done", estimatedSessions: 2 }), task("t2", { status: "done", estimatedSessions: 1 }), task("t3", { estimatedSessions: 5 })],
    sessions: [session("1", "2026-12-01", 50, { taskId: "t1" }), session("2", "2026-12-01", 50, { taskId: "t1" }), session("3", "2026-12-01", 50, { taskId: "t1" }),
      session("4", "2026-12-01", 50, { taskId: "t2" }), session("5", "2026-12-01", 50, { taskId: "t2" }), session("6", "2026-12-01", 50, { taskId: "t2" })]
  };
  const { accuracy } = computeInsights(state, new Date("2026-12-04T12:00:00"));
  assert.equal(accuracy.count, 2);
  assert.equal(accuracy.ratio, 2);
});
