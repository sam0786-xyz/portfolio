import { bootLoader, dismissLoader } from "./loader.js";
import { bootInteractions } from "./animations.js";
import { initSiteContent } from "./content-store.js";
import {
  FocusSessionExpiredError,
  flushFocusSaves,
  getRemoteProfile,
  loadFocusState,
  onFocusStateChange,
  onSyncStatusChange,
  refreshFocusState,
  saveFocusState
} from "./focus-store.js";
import {
  REPEAT_LABELS,
  carryOverTasks,
  computeInsights,
  createId,
  dayTotals,
  formatMinutes,
  heatmap,
  parseKey,
  taskTime,
  todayKey,
  toggleTask,
  weeklyReview
} from "./focus-model.js";
import { escapeHtml, mountShell } from "./render.js";
import { bootTheme } from "./theme.js";
import { checkFocusAuth, clearFocusAuth, renderAuthGate, signOutFocus } from "./focus-auth.js";
import { openAccountDialog } from "./focus-account.js";

/* ═══ State ═══ */

let state;
let timer = {
  mode: "focus",
  running: false,
  remaining: 50 * 60,
  total: 50 * 60,
  intervalId: 0,
  focusCycle: 0,
  startedAt: 0,       // Date.now() anchor for background-safe timing
  remainingAtStart: 0  // remaining when timer was started
};
let calendarDate = new Date();
let fullscreenActive = false;
let escKeyRegistered = false;
let breakCountdownId = null;
let breakToastEl = null;
let syncState = "idle";
let installPrompt = null;
let audioCtx = null;

const BASE_TITLE = document.title;
const TIMER_PREFIX = "sameer-focus-timer-v1:";
const modeLabels = { focus: "Focus", short: "Short break", long: "Long break" };
const SYNC_LABELS = {
  idle: "",
  syncing: "Saving…",
  synced: "Saved",
  offline: "Offline · saved on this device",
  expired: "Signed out"
};
const SYNC_HINTS = {
  syncing: "Uploading your latest changes",
  synced: "Everything is saved to your account",
  offline: "Can't reach the server. Changes are kept on this device and upload when you're back online.",
  expired: "Your session ended. Sign in again to keep syncing."
};

/* ═══ Harsh motivation ═══ */

const harshQuotes = [
  [
    "Your competition is studying right now. What's your excuse?",
    "Nobody is coming to save you. Get to work.",
    "You didn't open this to stare at the screen. Focus.",
    "That phone can wait. Your future can't.",
    "Every second you waste, someone else gets ahead."
  ],
  [
    "Average people quit here. Prove you're not average.",
    "You scrolled for hours yesterday. Earn this session.",
    "Discipline beats motivation. Keep going.",
    "Your degree won't earn itself. Stay locked in.",
    "Comfort is the enemy of progress. Push through."
  ],
  [
    "Halfway done. The difference between ordinary and exceptional is right now.",
    "Pain is temporary. Regret is permanent. Don't stop.",
    "You'll thank yourself tonight. Keep the momentum.",
    "The hard part is staying consistent. Don't break the chain.",
    "This is where most people give up. You're not most people."
  ],
  [
    "Almost there. Finish what you started — no excuses.",
    "You're in the final stretch. Champions close strong.",
    "Don't you dare quit this close to the end.",
    "The last 25% separates winners from everyone else.",
    "Lock in. You're about to prove something to yourself."
  ]
];

function getMotivation(progress) {
  const phase = Math.min(3, Math.floor(progress * 4));
  const pool = harshQuotes[phase];
  return pool[Math.floor(Math.random() * pool.length)];
}

/* ═══ Timer core (background-safe via Date.now anchor) ═══ */

function minutesForMode(mode) {
  if (mode === "short") return state.settings.shortBreakMinutes;
  if (mode === "long") return state.settings.longBreakMinutes;
  return state.settings.focusMinutes;
}

function resetTimer(mode = timer.mode) {
  stopTimer();
  timer.mode = mode;
  timer.total = minutesForMode(mode) * 60;
  timer.remaining = timer.total;
  saveTimer();
  renderTimer();
}

function tick() {
  const elapsed = Math.floor((Date.now() - timer.startedAt) / 1000);
  timer.remaining = Math.max(0, timer.remainingAtStart - elapsed);
  renderTimer();
  if (fullscreenActive) updateFullscreen();
  if (timer.remaining === 0) completeSession(new Date(timer.startedAt + timer.remainingAtStart * 1000));
}

/**
 * Shared interval core — uses a Date.now() anchor so background tabs can't
 * drift. With `resume`, keeps the saved anchor (timer restored after reload).
 */
function startTimerCore({ resume = false } = {}) {
  if (timer.running && !resume) return;
  if (!resume) {
    timer.startedAt = Date.now();
    timer.remainingAtStart = timer.remaining;
  }
  timer.running = true;
  window.clearInterval(timer.intervalId);
  timer.intervalId = window.setInterval(tick, 1000);
  document.querySelector("[data-timer-card]")?.classList.add("is-running");
  saveTimer();
  renderTimer();
}

function startTimer() {
  unlockAudio();
  requestNotificationPermission();
  startTimerCore();
  if (timer.mode === "focus") enterFullscreen();
}

function stopTimer() {
  if (timer.running) {
    // Freeze the remaining time at the moment of pausing.
    timer.remaining = Math.max(0, timer.remainingAtStart - Math.floor((Date.now() - timer.startedAt) / 1000));
  }
  timer.running = false;
  window.clearInterval(timer.intervalId);
  document.querySelector("[data-timer-card]")?.classList.remove("is-running");
  saveTimer();
}

function toggleTimer() {
  if (timer.running) {
    stopTimer();
    renderTimer();
  } else if (fullscreenActive) {
    startTimerCore();
  } else {
    startTimer();
  }
  const fsPause = document.querySelector("[data-fs-pause]");
  if (fsPause) fsPause.textContent = timer.running ? "Pause" : "Resume";
}

async function completeSession(endedAt = new Date(), { autoBreak = true } = {}) {
  const finishedMode = timer.mode;
  stopTimer();
  const duration = Math.round(timer.total / 60);
  state.sessions.unshift({
    id: createId("session"),
    mode: finishedMode,
    durationMinutes: duration,
    completedAt: endedAt.toISOString(),
    taskId: finishedMode === "focus" ? state.activeTaskId || null : null
  });
  if (autoBreak) notifySessionEnd(finishedMode);

  if (finishedMode === "focus") {
    timer.focusCycle += 1;
    const nextMode = timer.focusCycle % state.settings.longBreakInterval === 0 ? "long" : "short";
    await persist();
    exitFullscreen();
    resetTimer(nextMode);
    renderFocus();
    if (autoBreak) autoStartBreak();
  } else {
    await persist();
    resetTimer("focus");
    renderFocus();
  }
}

/* ═══ Timer persistence (survives refresh / closed tab) ═══ */

function timerKey() {
  const auth = checkFocusAuth();
  return auth ? `${TIMER_PREFIX}${auth.email}` : null;
}

function saveTimer() {
  const key = timerKey();
  if (!key) return;
  const { intervalId, ...saved } = timer;
  try { localStorage.setItem(key, JSON.stringify(saved)); } catch {}
}

/**
 * Restore the timer saved on this device. Returns "resume" if it was running
 * and is still going, { finishedAt } if it ran out while the page was closed.
 */
function restoreTimer() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(timerKey()) || "null"); } catch {}
  timer.focusCycle = saved?.focusCycle || 0;
  if (!saved || !modeLabels[saved.mode] || !saved.total) {
    timer.mode = "focus";
    timer.total = timer.remaining = state.settings.focusMinutes * 60;
    return null;
  }
  timer.mode = saved.mode;
  timer.total = saved.total;
  if (saved.running) {
    const endAt = saved.startedAt + saved.remainingAtStart * 1000;
    timer.startedAt = saved.startedAt;
    timer.remainingAtStart = saved.remainingAtStart;
    if (Date.now() < endAt) {
      timer.remaining = Math.ceil((endAt - Date.now()) / 1000);
      return "resume";
    }
    timer.remaining = 0;
    return { finishedAt: new Date(endAt) };
  }
  timer.remaining = Math.min(Math.max(0, saved.remaining ?? saved.total), saved.total);
  return null;
}

/* ═══ Sound, notifications, title ═══ */

function unlockAudio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  audioCtx?.resume?.().catch(() => {});
}

function chime() {
  if (!state.settings.sound || !audioCtx) return;
  const t = audioCtx.currentTime;
  [[880, 0], [1318.5, 0.18], [1760, 0.36]].forEach(([freq, delay]) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t + delay);
    gain.gain.exponentialRampToValueAtTime(0.2, t + delay + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.7);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t + delay);
    osc.stop(t + delay + 0.75);
  });
}

function requestNotificationPermission() {
  if (state.settings.notifications && "Notification" in window && Notification.permission === "default") {
    Notification.requestPermission().catch(() => {});
  }
}

function notifySessionEnd(mode) {
  chime();
  if (!state.settings.notifications || !document.hidden) return;
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const title = mode === "focus" ? "Focus session complete" : "Break's over";
  const options = {
    body: mode === "focus" ? "Nice work. Your break starts now." : "Ready for the next focus session?",
    icon: "/focus/icons/icon-192.png",
    tag: "focus-os-session"
  };
  const fallback = () => { try { new Notification(title, options); } catch {} };
  if (navigator.serviceWorker?.controller) {
    navigator.serviceWorker.ready.then((reg) => reg.showNotification(title, options)).catch(fallback);
  } else {
    fallback();
  }
}

function updateTitle() {
  document.title = timer.running ? `${formatTime(timer.remaining)} · ${modeLabels[timer.mode]} — Focus OS` : BASE_TITLE;
}

function showToast(text, ms = 4500) {
  const el = document.createElement("div");
  el.className = "break-countdown-toast";
  el.setAttribute("role", "status");
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

function cleanupBreakCountdown() {
  if (breakCountdownId) { clearInterval(breakCountdownId); breakCountdownId = null; }
  if (breakToastEl) { breakToastEl.remove(); breakToastEl = null; }
}

function autoStartBreak() {
  cleanupBreakCountdown();
  let countdown = 3;
  breakToastEl = document.createElement("div");
  breakToastEl.className = "break-countdown-toast";
  breakToastEl.textContent = `Break starts in ${countdown}...`;
  document.body.appendChild(breakToastEl);

  breakCountdownId = setInterval(() => {
    countdown--;
    if (countdown <= 0) {
      cleanupBreakCountdown();
      startTimer();
    } else {
      if (breakToastEl) breakToastEl.textContent = `Break starts in ${countdown}...`;
    }
  }, 1000);
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

/* ═══ Fullscreen deep-work overlay ═══ */

function enterFullscreen() {
  if (fullscreenActive) return;
  fullscreenActive = true;
  document.documentElement.requestFullscreen?.().catch(() => {});

  const activeTask = state.tasks.find(t => t.id === state.activeTaskId && t.status !== "done");
  const pendingTasks = [...state.tasks.filter(t => t.status !== "done")]
    .sort((a, b) => (b.id === state.activeTaskId) - (a.id === state.activeTaskId));
  const currentSession = (timer.focusCycle % state.settings.longBreakInterval) + 1;

  const overlay = document.createElement("div");
  overlay.id = "focus-fullscreen";
  overlay.innerHTML = `
    <canvas class="fs-particles" data-fs-particles></canvas>
    <div class="fs-edge-pulse"></div>
    <button class="fs-exit" type="button" title="Exit (Esc)">✕</button>

    <div class="fs-main">
      <div class="fs-timer-area">
        <div class="fs-session-counter">
          Session <strong>${currentSession}</strong> of <strong>${state.settings.longBreakInterval}</strong>
          <span>until long break</span>
        </div>
        ${activeTask ? `<div class="fs-active-task">→ ${escapeHtml(activeTask.title)}</div>` : ""}
        <div class="fs-orb" data-fs-orb>
          <div class="fs-orb-inner">
            <span class="fs-mode" data-fs-mode>${modeLabels[timer.mode]}</span>
            <strong class="fs-time" data-fs-time>${formatTime(timer.remaining)}</strong>
          </div>
        </div>
        <div class="fs-signal">
          <div class="fs-signal-bar" data-fs-signal></div>
        </div>
        <p class="fs-motivation" data-fs-motivation>${getMotivation(0)}</p>
        <div class="fs-breathing"><div class="fs-breath-ring"></div><span>Breathe</span></div>
        <div class="fs-actions">
          <button class="primary-link" type="button" data-fs-pause>Pause</button>
          <button class="secondary-link" type="button" data-fs-stop>End session</button>
        </div>
      </div>
      <aside class="fs-tasks">
        <h3>Pending Tasks</h3>
        <div class="fs-task-list">
          ${pendingTasks.length
            ? pendingTasks.map(t => `
              <div class="fs-task-item ${t.id === state.activeTaskId ? "is-active" : ""}">
                <button class="task-circle" data-fs-toggle="${t.id}"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>
                <span>${escapeHtml(t.title)}</span>
              </div>`).join("")
            : `<p class="fs-empty">All tasks done! Pure focus mode.</p>`}
        </div>
      </aside>
    </div>
  `;

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add("is-visible"));

  // Start particle canvas
  startFsParticles(overlay.querySelector("[data-fs-particles]"));

  // Events
  overlay.querySelector(".fs-exit").addEventListener("click", exitFullscreen);
  overlay.querySelector("[data-fs-pause]").addEventListener("click", () => {
    if (timer.running) {
      stopTimer();
      overlay.querySelector("[data-fs-pause]").textContent = "Resume";
    } else {
      startTimerCore();
      overlay.querySelector("[data-fs-pause]").textContent = "Pause";
    }
  });
  overlay.querySelector("[data-fs-stop]").addEventListener("click", () => {
    stopTimer(); exitFullscreen(); renderTimer();
  });
  overlay.querySelectorAll("[data-fs-toggle]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.fsToggle;
      if (state.tasks.find(t => t.id === id)?.status === "done") return;
      state = toggleTask(state, id);
      btn.closest(".fs-task-item").classList.add("is-done");
      btn.innerHTML = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="none" stroke="var(--accent-green)" stroke-width="2"/><path d="M9 12l2 2 4-4" fill="none" stroke="var(--accent-green)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
      await persist();
    });
  });

  // Escape key — guarded to prevent double-registration
  if (!escKeyRegistered) {
    document.addEventListener("keydown", handleEscKey);
    escKeyRegistered = true;
  }

  startMotivationRotation();
}

/* Fullscreen floating particles for intensity */
let fsParticleRaf = null;
function startFsParticles(canvas) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const particles = [];
  let w, h;

  function resize() { w = canvas.width = canvas.offsetWidth; h = canvas.height = canvas.offsetHeight; }
  resize();

  for (let i = 0; i < 40; i++) {
    particles.push({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3,
      r: Math.random() * 2 + 0.5, phase: Math.random() * Math.PI * 2
    });
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    for (const p of particles) {
      p.phase += 0.02;
      const alpha = 0.15 + Math.sin(p.phase) * 0.1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(82,199,184,${alpha})`;
      ctx.fill();
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0) p.x = w; if (p.x > w) p.x = 0;
      if (p.y < 0) p.y = h; if (p.y > h) p.y = 0;
    }
    // Draw edges between nearby particles
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 120) {
          ctx.strokeStyle = `rgba(82,199,184,${(1 - dist / 120) * 0.08})`;
          ctx.lineWidth = 0.5;
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.stroke();
        }
      }
    }
    fsParticleRaf = requestAnimationFrame(draw);
  }
  draw();
}

let motivationInterval = null;
function startMotivationRotation() {
  clearInterval(motivationInterval);
  motivationInterval = setInterval(() => {
    const el = document.querySelector("[data-fs-motivation]");
    if (!el) { clearInterval(motivationInterval); return; }
    const progress = 1 - timer.remaining / timer.total;
    el.style.opacity = "0";
    setTimeout(() => { el.textContent = getMotivation(progress); el.style.opacity = "1"; }, 300);
  }, 20000);
}

function handleEscKey(e) { if (e.key === "Escape") exitFullscreen(); }

function updateFullscreen() {
  const timeEl = document.querySelector("[data-fs-time]");
  const signalEl = document.querySelector("[data-fs-signal]");
  const orbEl = document.querySelector("[data-fs-orb]");
  if (!timeEl) return;
  timeEl.textContent = formatTime(timer.remaining);
  const progress = 1 - timer.remaining / timer.total;
  if (signalEl) signalEl.style.width = `${Math.round(progress * 100)}%`;
  if (orbEl) orbEl.style.setProperty("--timer-progress", `${progress * 360}deg`);
}

function exitFullscreen() {
  fullscreenActive = false;
  cleanupBreakCountdown();
  clearInterval(motivationInterval);
  if (fsParticleRaf) { cancelAnimationFrame(fsParticleRaf); fsParticleRaf = null; }
  if (escKeyRegistered) { document.removeEventListener("keydown", handleEscKey); escKeyRegistered = false; }
  document.exitFullscreen?.().catch(() => {});
  const overlay = document.getElementById("focus-fullscreen");
  if (overlay) { overlay.classList.remove("is-visible"); setTimeout(() => overlay.remove(), 400); }
}

/* ═══ Main render ═══ */

const GEAR_ICON = `<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;

function renderFocus() {
  const currentCycle = (timer.focusCycle % state.settings.longBreakInterval) + 1;
  const circumference = 2 * Math.PI * 96; // ring radius = 96
  const needsRecovery = getRemoteProfile()?.needsRecoveryCode;

  document.querySelector("#focus-root").innerHTML = `
    <section class="focus-head v3-container">
      <div class="reveal-up">
        <span class="eyebrow">Focus OS / Private Workbench</span>
        <div class="focus-head-row">
          <h1 class="focus-title">Today's flow</h1>
          <span class="mono-text">
            ${new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric" }).format(new Date())}
            · ${escapeHtml(checkFocusAuth()?.name || "")}
          </span>
        </div>
        <div class="focus-actions">
          <span class="sync-pill" data-sync-pill aria-live="polite"></span>
          <button type="button" class="v3-btn v3-btn-glass v3-btn-sm" data-install ${installPrompt ? "" : "hidden"}>Install app</button>
          <button type="button" class="v3-btn v3-btn-glass v3-btn-sm" data-shortcuts title="Keyboard shortcuts (?)">Shortcuts</button>
          <button type="button" class="v3-btn v3-btn-glass v3-btn-sm" data-account>Account</button>
          <button type="button" class="v3-btn v3-btn-glass v3-btn-sm" data-sign-out>Sign out</button>
        </div>
        ${needsRecovery ? `
        <div class="focus-banner" data-recovery-banner>
          <span>Set up a recovery code so a forgotten password can't lock you out.</span>
          <button type="button" class="v3-btn v3-btn-primary v3-btn-sm" data-setup-recovery>Set up</button>
        </div>` : ""}
        <div class="focus-today-strip" data-today-strip>${todayStripHtml()}</div>
      </div>
    </section>

    <section class="v3-section v3-container section-glow section-glow-teal" style="padding-top: 0;">
      <div class="focus-layout">
        <!-- Timer Card -->
        <article class="v3-card v3-card-static" data-timer-card>
          <button style="position: absolute; top: var(--space-2); right: var(--space-2); background: none; border: none; color: var(--text-dark); cursor: pointer;" type="button" data-gear-toggle title="Settings" aria-label="Timer settings">${GEAR_ICON}</button>

          <div data-settings-dropdown style="position: absolute; top: 3rem; right: var(--space-2); background: var(--bg-surface-0); padding: var(--space-3); border-radius: var(--radius-lg); border: 1px solid var(--glass-border); z-index: 10; width: 240px;">
            <form data-settings-form style="display: flex; flex-direction: column; gap: var(--space-2);">
              ${numberField("focusMinutes", "Focus (min)", state.settings.focusMinutes)}
              ${numberField("shortBreakMinutes", "Short break", state.settings.shortBreakMinutes)}
              ${numberField("longBreakMinutes", "Long break", state.settings.longBreakMinutes)}
              ${numberField("longBreakInterval", "Long break every", state.settings.longBreakInterval)}
              ${numberField("dailyGoal", "Daily goal (sessions)", state.settings.dailyGoal || 4)}
              ${checkField("sound", "Chime when a session ends", state.settings.sound)}
              ${checkField("notifications", "Notify me when the tab is hidden", state.settings.notifications)}
              <button class="v3-btn v3-btn-primary v3-btn-sm" type="submit" style="margin-top: var(--space-1);">Save</button>
            </form>
          </div>

          <div style="display: flex; gap: 4px; justify-content: center; margin-bottom: var(--space-4);">
            ${Object.keys(modeLabels).map(mode => `<button type="button" class="v3-btn v3-btn-sm ${timer.mode === mode ? "v3-btn-primary" : "v3-btn-glass"}" data-mode="${mode}">${modeLabels[mode]}</button>`).join("")}
          </div>

          <div class="focus-active-task" data-active-task></div>

          <!-- SVG Ring Timer -->
          <div class="v3-timer-ring" data-timer-orb>
            <svg viewBox="0 0 200 200">
              <circle class="ring-bg" cx="100" cy="100" r="96"/>
              <circle class="ring-progress" cx="100" cy="100" r="96"
                stroke-dasharray="${circumference}"
                stroke-dashoffset="${circumference}" data-ring-progress/>
            </svg>
            <div class="v3-timer-core">
              <span class="mono-text" style="color: var(--accent-1); font-size: 0.75rem; text-transform: uppercase;" data-timer-mode>${modeLabels[timer.mode]}</span>
              <strong style="font-family: var(--font-display); font-size: 3.5rem; font-weight: 200; line-height: 1;" data-time>${formatTime(timer.remaining)}</strong>
              <span class="mono-text" style="font-size: 0.75rem; color: var(--text-dark);" data-timer-sub>${timer.running ? "Running" : "Ready"} · ${currentCycle}/${state.settings.longBreakInterval}</span>
            </div>
          </div>

          <div style="display: flex; gap: var(--space-2); justify-content: center; margin-top: var(--space-4); flex-wrap: wrap;">
            <button class="v3-btn v3-btn-primary" type="button" data-start>${timer.running ? "Running" : "Start"}</button>
            <button class="v3-btn v3-btn-glass" type="button" data-pause>Pause</button>
            <button class="v3-btn v3-btn-glass" type="button" data-reset>Reset</button>
            <button class="v3-btn v3-btn-glass" type="button" data-complete>Complete</button>
          </div>
        </article>

        <!-- Task Panel -->
        <article style="display: flex; flex-direction: column; gap: var(--space-4);">
          <div>
            <span class="eyebrow">Task queue</span>
            <h3>Pick a task, link it, focus.</h3>
          </div>
          <form data-task-form style="display: flex; flex-direction: column; gap: var(--space-2);">
            <input class="v3-input" name="title" required placeholder="Task title (press N)" maxlength="200">
            <div class="focus-task-fields">
              <input class="v3-input" name="date" type="date" value="${todayKey()}" style="color-scheme: dark;" aria-label="Date">
              <select class="v3-input" name="priority" aria-label="Priority"><option>High</option><option selected>Medium</option><option>Low</option></select>
              <input class="v3-input" name="estimatedSessions" type="number" min="1" max="12" value="1" title="Estimated sessions" aria-label="Estimated sessions">
              <select class="v3-input" name="repeat" aria-label="Repeat">${Object.entries(REPEAT_LABELS).map(([value, label]) => `<option value="${value}">${label}</option>`).join("")}</select>
            </div>
            <button class="v3-btn v3-btn-glass" type="submit">Add task</button>
          </form>
          <div data-task-list></div>
        </article>
      </div>
    </section>

    <!-- Weekly review -->
    <section class="v3-section v3-container reveal-up">
      <span class="eyebrow">Week in review</span>
      <h2 style="margin-bottom: var(--space-4);">This week vs last.</h2>
      <div data-weekly></div>
    </section>

    <!-- Calendar -->
    <section class="v3-section v3-container section-glow section-glow-purple reveal-up">
      <span class="eyebrow">Plan ahead</span>
      <h2 style="margin-bottom: var(--space-4);">Month view.</h2>
      <div class="v3-card v3-card-static">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-3);">
          <button class="v3-btn v3-btn-glass v3-btn-sm" type="button" data-calendar-prev>← Prev</button>
          <h3 data-calendar-title style="margin: 0;"></h3>
          <button class="v3-btn v3-btn-glass v3-btn-sm" type="button" data-calendar-next>Next →</button>
        </div>
        <div class="calendar-grid" data-calendar></div>
      </div>
    </section>

    <!-- Heatmap -->
    <section class="v3-section v3-container reveal-up">
      <span class="eyebrow">Consistency</span>
      <h2 style="margin-bottom: var(--space-4);">Your year in focus.</h2>
      <div class="v3-card v3-card-static" data-heatmap></div>
    </section>

    <!-- Dashboard -->
    <section class="v3-section v3-container reveal-up">
      <span class="eyebrow">Productivity DNA</span>
      <h2 style="margin-bottom: var(--space-4);">Your hidden habits.</h2>
      <div class="v3-grid v3-grid-3" data-dashboard></div>
    </section>
  `;
  renderTimer(); renderTasks(); renderCalendar(); renderWeekly(); renderHeatmap(); renderDashboard(); renderSyncPill(); setupEvents();
  bootInteractions(document.querySelector("#focus-root"));
}

/** Re-render everything that depends on data, without touching forms or the timer. */
function renderData() {
  renderTasks();
  renderCalendar();
  renderWeekly();
  renderHeatmap();
  renderDashboard();
  const strip = document.querySelector("[data-today-strip]");
  if (strip) strip.innerHTML = todayStripHtml();
}

function numberField(n, l, v) { return `<label class="v3-label" style="display:flex;flex-direction:column;gap:4px;">${l}<input class="v3-input" name="${n}" type="number" min="1" max="180" value="${escapeHtml(v)}"></label>`; }
function checkField(n, l, on) { return `<label class="v3-label" style="display:flex;gap:8px;align-items:center;text-transform:none;letter-spacing:0;"><input type="checkbox" name="${n}" ${on ? "checked" : ""}>${l}</label>`; }

function todayStripHtml() {
  const goal = state.settings.dailyGoal || 4;
  const today = dayTotals(state).get(todayKey()) || { sessions: 0, minutes: 0 };
  const insights = computeInsights(state);
  const openTasks = state.tasks.filter(t => t.status !== "done").length;
  const dots = Array.from({ length: goal }, (_, i) => `<span class="session-dot ${i < today.sessions ? "is-filled" : ""}"></span>`).join("");
  const overflow = today.sessions > goal ? `<span class="session-dot-extra">+${today.sessions - goal}</span>` : "";
  return `
    <div class="session-dots" title="Focus sessions today vs daily goal">${dots}${overflow}</div>
    <span class="focus-pill"><strong>${today.sessions}/${goal}</strong> sessions today</span>
    <div class="focus-pills">
      <span class="focus-pill">🔥 <strong>${insights.streak}</strong> day streak</span>
      <span class="focus-pill"><strong>${today.minutes}</strong> min today</span>
      <span class="focus-pill"><strong>${openTasks}</strong> open tasks</span>
      <span class="focus-pill"><strong>${insights.totalSessions}</strong> all-time</span>
    </div>`;
}

function renderSyncPill() {
  const el = document.querySelector("[data-sync-pill]");
  if (!el) return;
  el.dataset.state = syncState;
  el.textContent = SYNC_LABELS[syncState] || "";
  el.title = SYNC_HINTS[syncState] || "";
}

function renderActiveTask() {
  const el = document.querySelector("[data-active-task]");
  if (!el) return;
  const task = state.tasks.find(t => t.id === state.activeTaskId && t.status !== "done");
  el.innerHTML = task
    ? `→ <strong>${escapeHtml(task.title)}</strong> · ${taskTime(state, task.id).sessions}/${Math.max(1, task.estimatedSessions || 1)} sessions`
    : `<span class="focus-active-empty">No task linked — hit “Focus” on a task to track it</span>`;
}

function renderTimer() {
  const timeNode = document.querySelector("[data-time]");
  const ringEl = document.querySelector("[data-ring-progress]");
  updateTitle();
  if (!timeNode) return;
  const progress = 1 - timer.remaining / timer.total;
  const circumference = 2 * Math.PI * 96;
  timeNode.textContent = formatTime(timer.remaining);
  document.querySelector("[data-timer-mode]").textContent = modeLabels[timer.mode];
  const sub = document.querySelector("[data-timer-sub]");
  if (sub) sub.textContent = `${timer.running ? "Running" : timer.remaining < timer.total ? "Paused" : "Ready"} · ${(timer.focusCycle % state.settings.longBreakInterval) + 1}/${state.settings.longBreakInterval}`;
  if (ringEl) {
    ringEl.style.strokeDashoffset = `${circumference * (1 - progress)}`;
  }
  document.querySelectorAll("[data-mode]").forEach(b => {
    b.classList.remove("v3-btn-primary", "v3-btn-glass");
    b.classList.add(b.dataset.mode === timer.mode ? "v3-btn-primary" : "v3-btn-glass");
  });
  document.querySelector("[data-start]").textContent = timer.running ? "Running" : timer.remaining < timer.total ? "Resume" : "Start";
  document.querySelector("[data-timer-card]")?.classList.toggle("is-running", timer.running);
}

function taskRow(task) {
  const done = task.status === "done";
  const est = Math.max(1, task.estimatedSessions || 1);
  const spent = taskTime(state, task.id);
  const logged = spent.sessions;
  const isActive = !done && state.activeTaskId === task.id;
  const progressDots = Array.from({ length: est }, (_, i) => `<i class="${i < logged ? "is-filled" : ""}"></i>`).join("");
  const overflow = logged > est ? `<span class="task-progress-extra">+${logged - est}</span>` : "";
  const repeat = task.repeat && task.repeat !== "none" ? ` · <span title="Repeats">↻ ${escapeHtml(REPEAT_LABELS[task.repeat] || "")}</span>` : "";
  return `
    <div class="v3-minimal-row focus-task-row ${isActive ? "is-active" : ""}">
      <div class="focus-task-main">
        <button class="task-circle" type="button" data-toggle-task="${task.id}" aria-label="${done ? "Mark not done" : "Mark done"}" style="color: ${done ? "var(--accent-green)" : "var(--text-dark)"};">
          ${done
            ? `<svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 12l2 2 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
            : `<svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/></svg>`}
        </button>
        <div>
          <h4 class="v3-row-title" style="${done ? "text-decoration: line-through; opacity: 0.4;" : ""}">${escapeHtml(task.title)}</h4>
          <span class="v3-row-meta"><span class="priority-dot p-${escapeHtml((task.priority || "medium").toLowerCase())}"></span>${escapeHtml(task.date)} · ${logged}/${est} sessions${spent.minutes ? ` · ${formatMinutes(spent.minutes)}` : ""}${repeat}</span>
        </div>
      </div>
      <div class="focus-task-side">
        <span class="task-progress" title="${logged} of ${est} estimated sessions logged">${progressDots}${overflow}</span>
        ${done ? "" : `<button class="v3-btn v3-btn-sm ${isActive ? "v3-btn-primary" : "v3-btn-glass"}" type="button" data-focus-task="${task.id}">${isActive ? "Focusing" : "Focus"}</button>`}
        <button class="v3-btn v3-btn-glass v3-btn-sm v3-btn-icon" type="button" data-delete-task="${task.id}" title="Delete task" aria-label="Delete task">✕</button>
      </div>
    </div>`;
}

function renderTasks() {
  const list = document.querySelector("[data-task-list]");
  if (!list) return;
  const today = todayKey();
  const open = state.tasks.filter(t => t.status !== "done");
  const priorityRank = { High: 0, Medium: 1, Low: 2 };
  const byPriorityThenDate = (a, b) =>
    (priorityRank[a.priority] ?? 1) - (priorityRank[b.priority] ?? 1) || a.date.localeCompare(b.date);
  const overdue = open.filter(t => t.date < today).sort(byPriorityThenDate);
  const groups = [
    ["Overdue", overdue, "is-overdue", overdue.length ? `<button type="button" class="task-group-action" data-carry-over>Move all to today</button>` : ""],
    ["Today", open.filter(t => t.date === today).sort(byPriorityThenDate), "", ""],
    ["Upcoming", open.filter(t => t.date > today).sort((a, b) => a.date.localeCompare(b.date) || byPriorityThenDate(a, b)), "", ""],
    ["Done", state.tasks.filter(t => t.status === "done")
      .sort((a, b) => (b.completedAt || "").localeCompare(a.completedAt || "")).slice(0, 6), "is-done-group", ""]
  ];
  const html = groups
    .filter(([, tasks]) => tasks.length)
    .map(([label, tasks, cls, action]) => `
      <div class="task-group-label ${cls}">${label} · ${tasks.length}${action}</div>
      <div class="v3-minimal-list">${tasks.map(taskRow).join("")}</div>`)
    .join("");
  list.innerHTML = html || `<div style="padding: var(--space-4); color: var(--text-dark); text-align: center;">No tasks yet. Plan a session to begin.</div>`;
  renderActiveTask();
}

function renderCalendar() {
  const title = document.querySelector("[data-calendar-title]");
  const grid = document.querySelector("[data-calendar]");
  if (!title || !grid) return;
  const totals = dayTotals(state);
  const year = calendarDate.getFullYear(), month = calendarDate.getMonth();
  const first = new Date(year, month, 1);
  const start = new Date(first); start.setDate(first.getDate() - first.getDay());
  title.textContent = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(calendarDate);
  const days = [];
  for (let i = 0; i < 42; i++) {
    const day = new Date(start); day.setDate(start.getDate() + i);
    const key = todayKey(day);
    const tasks = state.tasks.filter(t => t.date === key);
    const sessions = totals.get(key)?.sessions || 0;
    days.push(`<div class="calendar-day ${day.getMonth() !== month ? "is-muted" : ""} ${key === todayKey() ? "is-today" : ""}">
      <strong>${day.getDate()}</strong>
      ${tasks.slice(0, 3).map(t => `<span class="calendar-task ${t.status === "done" ? "is-done" : ""}">${escapeHtml(t.title)}</span>`).join("")}
      ${sessions ? `<small>${sessions} focus</small>` : ""}
    </div>`);
  }
  grid.innerHTML = `<span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>${days.join("")}`;
}

function persist() {
  state = saveFocusState(state);
  renderData();
}

/* ═══ Events ═══ */

function setupEvents() {
  document.querySelector("[data-sign-out]").addEventListener("click", async () => {
    stopTimer();
    await flushFocusSaves();
    await signOutFocus();
    window.location.reload();
  });
  document.querySelector("[data-account]").addEventListener("click", () => openAccount());
  document.querySelector("[data-setup-recovery]")?.addEventListener("click", () => openAccount("recovery"));
  document.querySelector("[data-shortcuts]").addEventListener("click", openShortcuts);
  document.querySelector("[data-install]").addEventListener("click", async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => {});
    installPrompt = null;
    document.querySelector("[data-install]").hidden = true;
  });

  document.querySelector("[data-start]").addEventListener("click", () => { if (!timer.running) startTimer(); });
  document.querySelector("[data-pause]").addEventListener("click", () => { stopTimer(); renderTimer(); });
  document.querySelector("[data-reset]").addEventListener("click", () => resetTimer(timer.mode));
  document.querySelector("[data-complete]").addEventListener("click", () => completeSession());
  document.querySelectorAll("[data-mode]").forEach(b => b.addEventListener("click", () => resetTimer(b.dataset.mode)));

  document.querySelector("[data-settings-form]").addEventListener("submit", e => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const clamp = (v, min, max) => Math.max(min, Math.min(max, Math.round(v) || min));
    state.settings = {
      focusMinutes: clamp(Number(f.get("focusMinutes")), 1, 180),
      shortBreakMinutes: clamp(Number(f.get("shortBreakMinutes")), 1, 180),
      longBreakMinutes: clamp(Number(f.get("longBreakMinutes")), 1, 180),
      longBreakInterval: clamp(Number(f.get("longBreakInterval")), 1, 10),
      dailyGoal: clamp(Number(f.get("dailyGoal")), 1, 12),
      sound: f.get("sound") === "on",
      notifications: f.get("notifications") === "on"
    };
    if (state.settings.sound) unlockAudio();
    requestNotificationPermission();
    persist(); resetTimer(timer.mode);
    document.querySelector("[data-settings-dropdown]")?.classList.remove("is-open");
  });

  document.querySelector("[data-task-form]").addEventListener("submit", e => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const title = f.get("title").toString().trim();
    if (!title) return;
    state.tasks.unshift({
      id: createId("task"),
      title,
      date: f.get("date").toString() || todayKey(),
      priority: f.get("priority").toString(),
      estimatedSessions: Math.max(1, Math.min(12, Number(f.get("estimatedSessions") || 1))),
      repeat: f.get("repeat")?.toString() || "none",
      status: "todo",
      createdAt: new Date().toISOString()
    });
    e.currentTarget.reset(); e.currentTarget.querySelector('[name="date"]').value = todayKey();
    persist();
  });

  document.querySelector("[data-task-list]").addEventListener("click", e => {
    const tid = e.target.closest("[data-toggle-task]")?.dataset.toggleTask;
    const did = e.target.closest("[data-delete-task]")?.dataset.deleteTask;
    const fid = e.target.closest("[data-focus-task]")?.dataset.focusTask;
    if (e.target.closest("[data-carry-over]")) {
      const { state: next, count } = carryOverTasks(state);
      state = next;
      persist();
      showToast(`Moved ${count} task${count === 1 ? "" : "s"} to today.`);
      return;
    }
    if (tid) {
      state = toggleTask(state, tid);
      persist();
    }
    if (did) {
      if (state.activeTaskId === did) state.activeTaskId = null;
      state.tasks = state.tasks.filter(t => t.id !== did);
      persist();
    }
    if (fid) {
      state.activeTaskId = state.activeTaskId === fid ? null : fid;
      persist();
    }
  });

  document.querySelector("[data-calendar-prev]").addEventListener("click", () => { calendarDate.setMonth(calendarDate.getMonth() - 1); renderCalendar(); });
  document.querySelector("[data-calendar-next]").addEventListener("click", () => { calendarDate.setMonth(calendarDate.getMonth() + 1); renderCalendar(); });

  document.querySelector("[data-gear-toggle]").addEventListener("click", () => {
    document.querySelector("[data-settings-dropdown]").classList.toggle("is-open");
  });
}

function openAccount(section = "") {
  openAccountDialog({
    section,
    getState: () => structuredClone(state),
    onImport: (merged) => {
      state = saveFocusState(merged);
      renderData();
    },
    onDeleted: (email) => {
      stopTimer();
      localStorage.removeItem(`${TIMER_PREFIX}${email}`);
      window.location.reload();
    }
  });
}

/* ═══ Keyboard shortcuts ═══ */

const SHORTCUTS = [
  ["Space", "Start / pause the timer"],
  ["R", "Reset the timer (when paused)"],
  ["1 / 2 / 3", "Focus / short break / long break (when paused)"],
  ["F", "Toggle fullscreen focus mode"],
  ["N", "New task"],
  ["?", "Show this list"],
  ["Esc", "Leave fullscreen / close dialogs"]
];

function openShortcuts() {
  document.querySelector("dialog.focus-dialog")?.remove();
  const dialog = document.createElement("dialog");
  dialog.className = "focus-dialog";
  dialog.innerHTML = `
    <div class="focus-dialog-head">
      <h3 style="margin:0;">Keyboard shortcuts</h3>
      <button type="button" class="v3-btn v3-btn-glass v3-btn-sm" data-close aria-label="Close">✕</button>
    </div>
    <dl class="shortcut-list">
      ${SHORTCUTS.map(([key, label]) => `<dt><kbd>${key}</kbd></dt><dd>${label}</dd>`).join("")}
    </dl>`;
  document.body.appendChild(dialog);
  dialog.showModal();
  dialog.addEventListener("close", () => dialog.remove());
  dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
}

function handleShortcut(e) {
  if (!state || !document.querySelector("[data-timer-card]")) return;
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
  if (document.querySelector("dialog[open]")) return;
  const target = e.target;
  if (target.closest?.("input, textarea, select, [contenteditable='true']")) return;
  // Let Space/Enter activate a focused button as usual.
  if (e.key === " " && target.closest?.("button, a, label")) return;

  const idle = !timer.running;
  switch (e.key) {
    case " ":
      e.preventDefault();
      toggleTimer();
      break;
    case "r": case "R":
      if (idle) resetTimer(timer.mode);
      break;
    case "1": if (idle) resetTimer("focus"); break;
    case "2": if (idle) resetTimer("short"); break;
    case "3": if (idle) resetTimer("long"); break;
    case "f": case "F":
      if (fullscreenActive) exitFullscreen(); else enterFullscreen();
      break;
    case "n": case "N": {
      e.preventDefault();
      if (fullscreenActive) exitFullscreen();
      const input = document.querySelector('[data-task-form] [name="title"]');
      input?.scrollIntoView({ block: "center", behavior: "smooth" });
      input?.focus({ preventScroll: true });
      break;
    }
    case "?":
      openShortcuts();
      break;
  }
}

/* ═══ Weekly review, heatmap, dashboard ═══ */

function delta(current, previous) {
  if (!previous) return current ? `<span class="delta is-up">new</span>` : `<span class="delta">—</span>`;
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return `<span class="delta">±0%</span>`;
  return `<span class="delta ${pct > 0 ? "is-up" : "is-down"}">${pct > 0 ? "▲" : "▼"} ${Math.abs(pct)}%</span>`;
}

function renderWeekly() {
  const el = document.querySelector("[data-weekly]");
  if (!el) return;
  const { thisWeek, lastWeek, goalMinutes } = weeklyReview(state);
  const goalPct = Math.min(100, Math.round((thisWeek.minutes / goalMinutes) * 100));
  const stat = (label, value, current, previous, previousLabel) => `
    <div class="v3-card v3-card-static weekly-stat">
      <span class="mono-text weekly-label">${label}</span>
      <span class="v3-stat-value" style="font-size: 1.5rem;">${value}</span>
      <span class="mono-text weekly-sub">${delta(current, previous)} vs ${previousLabel} last week</span>
    </div>`;
  el.innerHTML = `
    <div class="v3-grid weekly-grid">
      ${stat("Focus time", formatMinutes(thisWeek.minutes), thisWeek.minutes, lastWeek.minutes, formatMinutes(lastWeek.minutes))}
      ${stat("Sessions", thisWeek.sessions, thisWeek.sessions, lastWeek.sessions, lastWeek.sessions)}
      ${stat("Tasks done", thisWeek.tasksDone, thisWeek.tasksDone, lastWeek.tasksDone, lastWeek.tasksDone)}
      ${stat("Active days", `${thisWeek.activeDays}/7`, thisWeek.activeDays, lastWeek.activeDays, lastWeek.activeDays)}
    </div>
    <div class="v3-card v3-card-static" style="margin-top: var(--space-3); padding: var(--space-3);">
      <div style="display:flex; justify-content:space-between; gap: var(--space-2); flex-wrap: wrap;">
        <span class="mono-text" style="font-size: 0.8rem;">Weekly goal · ${formatMinutes(thisWeek.minutes)} of ${formatMinutes(goalMinutes)}</span>
        <span class="mono-text" style="font-size: 0.8rem; color: var(--text-dark);">
          ${thisWeek.bestDay ? `Best day so far: ${thisWeek.bestDay}` : "No focus logged yet this week"}${lastWeek.bestDay ? ` · Last week's best: ${lastWeek.bestDay}` : ""}
        </span>
      </div>
      <div class="weekly-goal-bar"><span style="width: ${goalPct}%"></span></div>
    </div>`;
}

function renderHeatmap() {
  const el = document.querySelector("[data-heatmap]");
  if (!el) return;
  const columns = heatmap(state);
  // Label a column when its month starts; skip a label that would collide
  // with the next one (e.g. a partial first month at the left edge).
  let lastMonth = -1;
  const labels = columns.map((col) => {
    const month = parseKey(col[0].key).getMonth();
    const label = month !== lastMonth ? parseKey(col[0].key).toLocaleDateString("en", { month: "short" }) : "";
    lastMonth = month;
    return label;
  });
  const months = labels.map((label, i) => {
    const collides = label && labels.slice(i + 1, i + 3).some(Boolean);
    return `<span>${collides ? "" : label}</span>`;
  }).join("");
  const cells = columns.map((col) => `<div class="heatmap-col">${col.map((cell) => cell.future
    ? `<i class="heatmap-cell is-future"></i>`
    : `<i class="heatmap-cell l${cell.level}" title="${parseKey(cell.key).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric", year: "numeric" })}: ${cell.sessions} session${cell.sessions === 1 ? "" : "s"}${cell.minutes ? `, ${formatMinutes(cell.minutes)}` : ""}"></i>`).join("")}</div>`).join("");
  const days = [...dayTotals(state).keys()].filter((k) => k >= columns[0][0].key).length;
  el.innerHTML = `
    <div class="heatmap-scroll">
      <div class="heatmap">
        <div class="heatmap-months">${months}</div>
        <div class="heatmap-grid">${cells}</div>
      </div>
    </div>
    <div class="heatmap-legend">
      <span class="mono-text">${days} active day${days === 1 ? "" : "s"} in the last year</span>
      <span class="heatmap-scale">Less <i class="heatmap-cell l0"></i><i class="heatmap-cell l1"></i><i class="heatmap-cell l2"></i><i class="heatmap-cell l3"></i><i class="heatmap-cell l4"></i> Goal met</span>
    </div>`;
  // Show the most recent weeks first on narrow screens.
  const scroller = el.querySelector(".heatmap-scroll");
  scroller.scrollLeft = scroller.scrollWidth;
}

function renderDashboard() {
  const el = document.querySelector("[data-dashboard]");
  if (!el) return;
  const d = computeInsights(state);

  const statCard = (icon, value, label, sub) => `
    <div class="v3-card v3-card-static" style="padding: var(--space-3);">
      <span style="font-size: 1.2rem; display: block; margin-bottom: 6px;">${icon}</span>
      <span class="v3-stat-value" style="font-size: 1.4rem;">${value}</span>
      <strong style="display: block; font-size: 0.9rem; margin-top: 4px;">${label}</strong>
      <span class="mono-text" style="font-size: 0.75rem; color: var(--text-dark);">${sub}</span>
    </div>`;

  const activityBars = d.last7.map(day => {
    const height = Math.max(4, (day.count / d.maxLast7) * 48);
    return `<div style="flex:1; text-align:center;">
      <div class="v3-activity-bar" style="height:${height}px; margin: 0 auto; width: 100%;"></div>
      <span class="v3-activity-label">${day.day}</span>
    </div>`;
  }).join("");

  const { ratio, count } = d.accuracy;
  const accuracyValue = ratio === null ? "—" : `${ratio.toFixed(1)}×`;
  const accuracySub = ratio === null
    ? "Finish a tracked task to see this"
    : Math.abs(ratio - 1) < 0.1 ? `Spot on across ${count} tasks`
    : ratio > 1 ? `Tasks take ${Math.round((ratio - 1) * 100)}% more sessions than planned`
    : `Tasks take ${Math.round((1 - ratio) * 100)}% fewer sessions than planned`;

  el.innerHTML = `
    ${statCard("🕐", d.peakHourLabel, "Peak focus hour", "Most productive time")}
    ${statCard("📅", d.peakDayLabel, "Strongest day", "Best day for deep work")}
    ${statCard("⚡", d.totalHours + "h", "Total focus time", `${d.totalSessions} sessions · ${d.activeDays} days · ${d.avgPerDay}/day`)}
    ${statCard("✅", d.completionRate + "%", "Task completion", d.completionRate >= 80 ? "Machine-level" : d.completionRate >= 50 ? "Room to improve" : "Start finishing")}
    ${statCard("🔥", d.streak + " days", "Current streak", `Best ever: ${d.longestStreak} day${d.longestStreak === 1 ? "" : "s"}`)}
    ${statCard("🎯", accuracyValue, "Actual vs estimate", accuracySub)}
    <div class="v3-card v3-card-static" style="grid-column: 1 / -1; padding: var(--space-3);">
      <span class="eyebrow" style="margin-bottom: var(--space-2);">Last 7 days</span>
      <div class="v3-activity-bars">${activityBars}</div>
    </div>
  `;
}

/* ═══ Boot ═══ */

bootLoader();
await initSiteContent();
mountShell("focus");
bootTheme();

const focusRoot = document.querySelector("#focus-root");

async function startWorkspace() {
  try {
    state = await loadFocusState();
  } catch (error) {
    if (!(error instanceof FocusSessionExpiredError)) throw error;
    clearFocusAuth();
    showAuthGate("Your session expired. Please sign in again.");
    return;
  }
  const restored = restoreTimer();
  renderFocus();
  if (restored === "resume") {
    startTimerCore({ resume: true });
  } else if (restored?.finishedAt) {
    const mode = timer.mode;
    await completeSession(restored.finishedAt, { autoBreak: false });
    showToast(mode === "focus"
      ? "Your focus session finished while this page was closed. It's been logged."
      : "Your break ended while this page was closed.");
  }
}

function showAuthGate(notice = "") {
  stopTimer();
  exitFullscreen();
  state = undefined;
  renderAuthGate(focusRoot, startWorkspace, notice);
  bootInteractions(focusRoot);
}

onSyncStatusChange((status) => {
  syncState = status;
  renderSyncPill();
  if (status === "expired" && state) {
    clearFocusAuth();
    showAuthGate("You were signed out (maybe the password was changed on another device). Sign in again; changes on this device are kept.");
  }
});

onFocusStateChange((next) => {
  if (!state) return;
  const settingsChanged = JSON.stringify(next.settings) !== JSON.stringify(state.settings);
  state = next;
  renderData();
  if (settingsChanged && !timer.running && timer.remaining === timer.total) resetTimer(timer.mode);
});

document.addEventListener("keydown", handleShortcut);
document.addEventListener("visibilitychange", () => {
  if (document.hidden || !state) return;
  if (timer.running) tick();
  refreshFocusState();
});
setInterval(() => { if (!document.hidden && state) refreshFocusState(); }, 2 * 60 * 1000);

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  const button = document.querySelector("[data-install]");
  if (button) button.hidden = false;
});
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/focus/sw.js", { scope: "/focus/" }).catch(() => {});
}

if (checkFocusAuth()) {
  await startWorkspace();
} else {
  showAuthGate();
}
dismissLoader();
