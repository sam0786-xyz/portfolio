/**
 * Motion for the whole site, with no animation library.
 *
 * Everything is opt-in through data attributes, safe to call more than once
 * (bootInteractions runs again whenever a section re-renders), and switched
 * off for people who ask their system for reduced motion. The page is fully
 * readable before this file runs: hidden starting states only apply while
 * <html> carries the "motion" class.
 *
 *   [data-reveal]     fades and rises into view (stagger with style="--i:n")
 *   .hero-in / .w     the hero entrance, timed with --d / --i
 *   [data-scrub]      words light up as the paragraph scrolls past
 *   [data-count]      numbers count up the first time they are seen
 *   [data-progress]   sets --progress (0..1) while the element scrolls past
 *   [data-trace]      plays the hero answer trace while it is on screen
 *   [data-magnetic]   buttons lean towards a fine pointer
 *   [data-spotlight]  sets --mx/--my so a card's glow follows the pointer
 */

const html = document.documentElement;
const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");

function motionAllowed() {
  // __motionOff: the page waited too long for this script and already showed
  // everything statically; animating now would hide content again.
  return !reduceQuery.matches && "IntersectionObserver" in window && !window.__motionOff;
}

/* ── Reveal on scroll ── */
let revealObserver;
function observeReveals(root) {
  const items = root.querySelectorAll("[data-reveal]:not(.is-in), .reveal-up:not(.is-visible)");
  if (!motionAllowed()) {
    items.forEach((item) => item.classList.add("is-in", "is-visible"));
    return;
  }
  revealObserver ||= new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-in", "is-visible");
      revealObserver.unobserve(entry.target);
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.01 });
  items.forEach((item) => revealObserver.observe(item));
}

/* ── Count up ── */
function parseCount(text) {
  const match = String(text).match(/^(\D*)(\d[\d,]*(?:\.\d+)?)(.*)$/);
  if (!match) return null;
  const [, prefix, number, suffix] = match;
  return { prefix, target: Number(number.replace(/,/g, "")), suffix, decimals: (number.split(".")[1] || "").length, grouped: number.includes(",") };
}

function runCount(element) {
  const parsed = parseCount(element.textContent.trim());
  if (!parsed || !parsed.target) return;
  const { prefix, target, suffix, decimals, grouped } = parsed;
  const format = (value) => {
    const fixed = value.toFixed(decimals);
    return grouped ? Number(fixed).toLocaleString("en-IN") : fixed;
  };
  const duration = 1400;
  const start = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 4);
    element.textContent = `${prefix}${format(target * eased)}${suffix}`;
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

let countObserver;
function observeCounts(root) {
  if (!motionAllowed()) return;
  countObserver ||= new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      countObserver.unobserve(entry.target);
      runCount(entry.target);
    });
  }, { threshold: 0.6 });
  root.querySelectorAll("[data-count]:not([data-counted])").forEach((element) => {
    element.dataset.counted = "";
    countObserver.observe(element);
  });
}

/* ── Scroll-linked work: scrubbed words, progress rails, header state ── */
const scrubbed = new Set();
const progressed = new Set();
let ticking = false;

function viewportProgress(element, startAt = 0.85, endAt = 0.35) {
  // 0 when the element's top reaches startAt of the viewport, 1 when its
  // bottom reaches endAt.
  const box = element.getBoundingClientRect();
  const vh = window.innerHeight;
  const start = vh * startAt;
  const end = vh * endAt;
  const total = box.height + (start - end);
  return Math.min(1, Math.max(0, (start - box.top) / total));
}

function updateScroll() {
  ticking = false;
  scrubbed.forEach((element) => {
    if (!element.isConnected) return scrubbed.delete(element);
    const words = element._words || (element._words = Array.from(element.querySelectorAll(".w")));
    const lit = Math.round(viewportProgress(element, 0.9, 0.55) * words.length);
    words.forEach((word, i) => word.classList.toggle("is-lit", i < lit));
  });
  progressed.forEach((element) => {
    if (!element.isConnected) return progressed.delete(element);
    element.style.setProperty("--progress", viewportProgress(element, 0.6, 0.6).toFixed(4));
  });
  updateHeader();
}

function requestScrollUpdate() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(updateScroll);
}

let lastY = window.scrollY;
function updateHeader() {
  const header = document.querySelector(".site-header");
  if (!header) return;
  const y = window.scrollY;
  header.classList.toggle("is-scrolled", y > 8);
  const menuOpen = header.querySelector("details[open]");
  if (!menuOpen && motionAllowed()) header.classList.toggle("is-hidden", y > 320 && y > lastY + 2);
  if (y < lastY - 2 || y < 320) header.classList.remove("is-hidden");
  lastY = y;
}

let scrollBound = false;
function bindScroll(root) {
  if (motionAllowed()) {
    root.querySelectorAll("[data-scrub]").forEach((element) => scrubbed.add(element));
    root.querySelectorAll("[data-progress]").forEach((element) => progressed.add(element));
  }
  if (!scrollBound) {
    scrollBound = true;
    window.addEventListener("scroll", requestScrollUpdate, { passive: true });
    window.addEventListener("resize", requestScrollUpdate, { passive: true });
  }
  requestScrollUpdate();
}

/* ── Hero answer trace ── */
function setupTrace(trace) {
  if (trace.dataset.bound) return;
  trace.dataset.bound = "";
  const steps = Array.from(trace.querySelectorAll("[data-step]"));
  if (!motionAllowed() || !steps.length) return; // final state is the default

  let index = -1;
  let timer = 0;
  let visible = false;
  const schedule = (ms) => { timer = window.setTimeout(advance, ms); };

  function reset() {
    index = -1;
    trace.classList.remove("is-masked");
    steps.forEach((step) => step.classList.remove("is-active", "is-done"));
  }

  function advance() {
    if (!visible || document.hidden) return;
    if (index >= steps.length) { // finished and held: start over
      reset();
      schedule(700);
      return;
    }
    if (index >= 0) {
      steps[index].classList.remove("is-active");
      steps[index].classList.add("is-done");
    }
    index += 1;
    if (index >= steps.length) {
      schedule(4200); // hold the finished trace before replaying
      return;
    }
    steps[index].classList.add("is-active");
    if (index === 0) window.setTimeout(() => trace.classList.add("is-masked"), 450);
    schedule(index === steps.length - 1 ? 600 : 1150);
  }

  trace.classList.add("is-playing");
  reset();
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    window.clearTimeout(timer);
    if (visible) schedule(index < 0 ? 900 : 600);
  }, { threshold: 0.35 }).observe(trace);
  document.addEventListener("visibilitychange", () => {
    window.clearTimeout(timer);
    if (!document.hidden && visible) schedule(600);
  });
}

/* ── Magnetic buttons (fine pointers only) ── */
export function setupMagneticButtons(root = document) {
  if (!finePointer.matches || !motionAllowed()) return;
  root.querySelectorAll("[data-magnetic]:not([data-magnet-bound])").forEach((button) => {
    button.dataset.magnetBound = "";
    button.addEventListener("pointermove", (event) => {
      const rect = button.getBoundingClientRect();
      const x = (event.clientX - rect.left - rect.width / 2) * 0.18;
      const y = (event.clientY - rect.top - rect.height / 2) * 0.28;
      button.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    });
    button.addEventListener("pointerleave", () => { button.style.translate = ""; });
  });
}

/* ── Spotlight: a soft light follows a fine pointer across cards ── */
function setupSpotlight(root = document) {
  if (!finePointer.matches || !motionAllowed()) return;
  root.querySelectorAll("[data-spotlight]:not([data-spot-bound])").forEach((card) => {
    card.dataset.spotBound = "";
    card.addEventListener("pointermove", (event) => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${event.clientX - rect.left}px`);
      card.style.setProperty("--my", `${event.clientY - rect.top}px`);
    });
  });
}

/* Legacy pages still call these names. */
export function setupScrollAnimations(root = document) {
  observeReveals(root);
}

export function setupSignalHover() {}

export function setupNeuralCanvas() {
  return () => {};
}

export function bootInteractions(root = document) {
  if (motionAllowed()) html.classList.add("motion");
  window.__motionBooted = true;
  observeReveals(root);
  observeCounts(root);
  bindScroll(root);
  root.querySelectorAll("[data-trace]").forEach(setupTrace);
  setupMagneticButtons(root);
  setupSpotlight(root);
  // Let the hero entrance play once fonts are ready (or soon after, if not).
  const ready = () => html.classList.add("is-ready");
  if (document.fonts?.ready) Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 600))]).then(ready);
  else ready();
}
