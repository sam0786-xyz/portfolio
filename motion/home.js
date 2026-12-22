/**
 * Home page motion, built on GSAP (ScrollTrigger, SplitText) and Lenis.
 * Bundled to src/vendor/motion/ by `npm run build:motion`; the 3D scene
 * becomes its own chunk, fetched only where WebGL works.
 *
 * What it adds on top of the server-rendered page:
 *   - smooth scrolling (Lenis, driven by GSAP's ticker)
 *   - the 3D point field, loaded only where WebGL is available
 *   - the pinned story: four steps, the field morphing between them
 *   - headings that rise line by line, screenshots that unmask and drift
 *   - a skills band whose speed follows the scroll
 *
 * With "reduce motion" on, none of the scroll-driven movement runs: the
 * story is a plain list and the field is a single still frame.
 */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger, SplitText);

const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");

function webglAvailable() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

function pointCount() {
  const small = window.innerWidth < 700;
  const modest = (navigator.hardwareConcurrency || 8) <= 4;
  return small || modest ? 6000 : 12000;
}

const smooth = (edge0, edge1, x) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/* ── Smooth scrolling ── */
let lenis = null;
function startLenis() {
  if (lenis) return lenis;
  lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  document.documentElement.classList.add("has-lenis");

  // Same-page anchors (#how, /#work) glide instead of jumping.
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href*='#']");
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey) return;
    const url = new URL(link.href, location.href);
    if (url.pathname !== location.pathname || !url.hash) return;
    const target = document.querySelector(decodeURIComponent(url.hash));
    if (!target) return;
    event.preventDefault();
    // Lenis already honours the page's scroll-padding (header height + 16 px);
    // sections carry their own top padding, so land a little into it.
    lenis.scrollTo(target, { offset: url.hash === "#top" ? 0 : 60, duration: 1.4 });
    history.pushState(null, "", url.hash);
  });
  return lenis;
}

/* ── Count a metric from its "before" value to its result ── */
function countUp(element) {
  const to = Number(element.dataset.countTo);
  const from = Number(element.dataset.countFrom || 0);
  const decimals = Number(element.dataset.decimals || 0);
  const suffix = element.dataset.suffix || "";
  const grouped = element.hasAttribute("data-grouped");
  const proxy = { value: from };
  gsap.killTweensOf(proxy);
  return gsap.to(proxy, {
    value: to,
    duration: 1.3,
    ease: "power3.out",
    onUpdate() {
      const fixed = proxy.value.toFixed(decimals);
      element.textContent = `${grouped ? Number(fixed).toLocaleString("en-IN") : fixed}${suffix}`;
    }
  });
}

export function bootHomeMotion(root = document) {
  const reduced = reduceQuery.matches;
  const motionOff = reduced || window.__motionOff;
  const ctx = gsap.context(() => {});
  let field = null;
  let fieldValue = { hero: 0, story: 0 };
  let disposed = false;
  const cleanups = [];
  const listen = (target, type, handler, options) => {
    target.addEventListener(type, handler, options);
    cleanups.push(() => target.removeEventListener(type, handler, options));
  };

  const setField = () => field?.setProgress(fieldValue.hero < 1 ? fieldValue.hero : 1 + fieldValue.story);

  if (!motionOff) startLenis();

  /* 3D field: loaded after first paint, never blocks the page. */
  const canvas = root.querySelector("[data-field]");
  if (canvas && webglAvailable()) {
    import("./scene.js")
      .then(({ createPointField }) => {
        if (disposed) return;
        field = createPointField(canvas, { count: pointCount(), animate: !reduced });
        canvas.classList.add("is-live");
        setField();
        if (!reduced) field.start();
        if (!reduced && finePointer.matches) {
          listen(window, "pointermove", (event) => {
            field?.setPointer((event.clientX / window.innerWidth) * 2 - 1, -((event.clientY / window.innerHeight) * 2 - 1));
          }, { passive: true });
        }
        listen(document, "visibilitychange", () => {
          if (!field || reduced) return;
          if (document.hidden) field.stop();
          else if (!canvas.classList.contains("is-covered")) field.start();
        });
      })
      .catch((error) => console.warn("3D field unavailable:", error.message));
  }

  /* The field fades out once the content below covers the screen. Created
     after the story pin, so its positions include the pinned distance. */
  const coverField = () => {
    const after = root.querySelector(".after-field");
    if (!after || !canvas) return;
    ScrollTrigger.create({
      trigger: after,
      start: "top bottom",
      end: "top 55%",
      scrub: true,
      onUpdate: (self) => { canvas.style.opacity = String(1 - self.progress); },
      onLeave: () => { canvas.classList.add("is-covered"); field?.stop(); },
      onEnterBack: () => { canvas.classList.remove("is-covered"); if (!reduced) field?.start(); }
    });
  };

  ctx.add(() => {
    if (motionOff) {
      coverField();
      return;
    }

    /* Hero: content drifts up and fades; the field leaves the nebula. */
    const hero = root.querySelector(".hero");
    if (hero) {
      gsap.to(hero.querySelector(".hero-inner"), {
        yPercent: -18,
        opacity: 0,
        ease: "none",
        scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true }
      });
      ScrollTrigger.create({
        trigger: hero,
        start: "top top",
        end: "bottom top",
        scrub: true,
        onUpdate: (self) => { fieldValue.hero = self.progress; setField(); }
      });
    }

    /* Story: pinned while four steps pass and the field morphs. */
    const story = root.querySelector(".story");
    if (story) {
      const steps = Array.from(story.querySelectorAll("[data-story-step]"));
      const ticks = Array.from(story.querySelectorAll("[data-tick]"));
      const titles = steps.map((step) => SplitText.create(step.querySelector(".story-title"), { type: "words", mask: "words" }));
      story.classList.add("is-pinned");
      let active = -1;

      const activate = (index) => {
        if (index === active) return;
        const previous = active;
        active = index;
        steps.forEach((step, i) => step.classList.toggle("is-active", i === index));
        if (index < 0) return;
        gsap.fromTo(titles[index].words, { yPercent: 110 }, { yPercent: 0, duration: 0.9, ease: "expo.out", stagger: 0.04, overwrite: true });
        steps[index].querySelectorAll("[data-count-to]").forEach(countUp);
        if (previous >= 0) gsap.to(titles[previous].words, { yPercent: -110, duration: 0.5, ease: "power2.in", overwrite: true });
      };

      ScrollTrigger.create({
        trigger: story,
        start: "top top",
        end: () => `+=${window.innerHeight * steps.length}`,
        pin: story.querySelector(".story-pin"),
        anticipatePin: 1,
        onUpdate: (self) => {
          const s = self.progress * steps.length;
          activate(Math.min(steps.length - 1, Math.floor(s)));
          ticks.forEach((tick, i) => tick.style.setProperty("--fill", String(Math.min(1, Math.max(0, s - i)))));
          // Hold each shape, morph near the step boundaries.
          let value = 0;
          for (let k = 1; k < steps.length; k += 1) value += smooth(k - 0.3, k + 0.3, s);
          fieldValue.story = value;
          setField();
        },
        onLeaveBack: () => activate(0)
      });
      activate(0);
    }

    /* Section headings rise line by line. */
    root.querySelectorAll("[data-split]").forEach((heading) => {
      SplitText.create(heading, {
        type: "lines, words",
        mask: "lines",
        autoSplit: true,
        onSplit: (self) => gsap.from(self.lines, {
          yPercent: 110,
          duration: 1.1,
          ease: "expo.out",
          stagger: 0.08,
          scrollTrigger: { trigger: heading, start: "top 88%", once: true }
        })
      });
    });

    /* Screenshots unmask, then drift slower than the page (parallax). The image
       is 112% tall, so a -9% drift never shows an edge. */
    root.querySelectorAll("[data-shot]").forEach((shot) => {
      gsap.fromTo(shot,
        { clipPath: "inset(14% 10% 14% 10% round 22px)", scale: 0.94 },
        { clipPath: "inset(0% 0% 0% 0% round 18px)", scale: 1, ease: "none", scrollTrigger: { trigger: shot, start: "top 95%", end: "top 45%", scrub: true } });
      const img = shot.querySelector("[data-parallax-img]");
      if (img) {
        gsap.fromTo(img, { yPercent: 0 }, { yPercent: -9, ease: "none", scrollTrigger: { trigger: shot, start: "top bottom", end: "bottom top", scrub: true } });
      }
    });

    /* Skills band: steady drift that speeds up with the scroll. */
    const track = root.querySelector("[data-marquee]");
    if (track) {
      const loop = gsap.to(track, { xPercent: -50, duration: 48, ease: "none", repeat: -1 });
      let boost = 0;
      ScrollTrigger.create({
        trigger: track,
        start: "top bottom",
        end: "bottom top",
        onUpdate: (self) => { boost = Math.min(5, Math.abs(self.getVelocity()) / 350); }
      });
      const tick = () => {
        boost *= 0.92;
        loop.timeScale(1 + boost);
      };
      gsap.ticker.add(tick);
      cleanups.push(() => gsap.ticker.remove(tick));
    }

    coverField();
  });

  // Fonts change line breaks: measure again once they are in.
  document.fonts?.ready.then(() => ScrollTrigger.refresh());

  return {
    destroy() {
      disposed = true;
      cleanups.splice(0).forEach((undo) => undo());
      ctx.revert();
      field?.dispose();
      field = null;
    }
  };
}
