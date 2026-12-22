/**
 * The home page "embedding space": one cloud of points that morphs between
 * five shapes as the visitor scrolls.
 *
 *   0 space     a slowly turning nebula (the hero)
 *   1 document  a page of text lines
 *   2 masked    the same page, personal data collapsed into amber bars
 *   3 search    the page dissolves into clusters; two light up (retrieved)
 *   4 answer    a short answer with bright citation markers
 *
 * All morphing happens in the vertex shader, so the CPU only updates a few
 * uniforms per frame. Bundled to src/vendor/scene.js by `npm run build:motion`.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer
} from "three";

/* ── Deterministic randomness so the shapes are the same on every visit ── */
function rng(seed = 7) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rand) {
  return Math.sqrt(-2 * Math.log(rand() + 1e-9)) * Math.cos(2 * Math.PI * rand());
}

/* A page of text: title, lines of "words", and some spans flagged as PII. */
function pageLayout(rand) {
  const lines = [];
  const width = 2.3;
  const top = 1.45;
  lines.push({ y: top, x0: -width / 2, x1: -width / 2 + 1.3, thick: 0.05 }); // title
  for (let i = 0; i < 15; i += 1) {
    const y = top - 0.32 - i * 0.17;
    const end = i % 5 === 4 ? -width / 2 + width * (0.35 + rand() * 0.3) : width / 2;
    lines.push({ y, x0: -width / 2, x1: end, thick: 0.018 });
  }
  // PII spans: [line index, start fraction, length fraction]
  const pii = [[2, 0.18, 0.22], [3, 0.55, 0.3], [6, 0.05, 0.28], [8, 0.42, 0.2], [11, 0.62, 0.26], [13, 0.1, 0.18]];
  return { lines, pii, width };
}

function tilt(x, y, z, ry, rx) {
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const y1 = y * cx - z1 * sx;
  const z2 = y * sx + z1 * cx;
  return [x1, y1, z2];
}

function buildAttributes(count) {
  const rand = rng(42);
  const pos = [0, 1, 2, 3, 4].map(() => new Float32Array(count * 3));
  const seed = new Float32Array(count);
  const pii = new Float32Array(count);
  const hit = new Float32Array(count);
  const cite = new Float32Array(count);
  const { lines, pii: piiSpans } = pageLayout(rand);

  // Clusters for the search state; two of them are "retrieved".
  const clusters = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2 + rand() * 0.4;
    const r = 1.1 + rand() * 0.9;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.75, z: (rand() - 0.5) * 1.6, s: 0.16 + rand() * 0.14, hit: i === 2 || i === 6 };
  });

  // Answer card: 7 lines with citation markers at the end of some lines.
  const answerLines = Array.from({ length: 7 }, (_, i) => ({ y: 0.75 - i * 0.24, x1: i === 6 ? 0.2 : 1.1 - (i % 3) * 0.18 }));
  const citeAt = [0, 2, 4, 6];

  for (let i = 0; i < count; i += 1) {
    const r = rand();
    seed[i] = r;

    /* 0 · nebula: a tilted spiral disc plus a sparse halo */
    let sx, sy, sz;
    if (rand() < 0.72) {
      const arm = Math.floor(rand() * 3);
      const radius = Math.pow(rand(), 0.7) * 5.2 + 0.25;
      const angle = radius * 0.85 + arm * ((Math.PI * 2) / 3) + gaussian(rand) * 0.28;
      sx = Math.cos(angle) * radius;
      sz = Math.sin(angle) * radius;
      sy = gaussian(rand) * 0.18 * (1.2 - radius / 6);
      [sx, sy, sz] = tilt(sx, sy, sz, 0, 0.42);
    } else {
      const u = rand() * 2 - 1, t = rand() * Math.PI * 2, rr = 2 + rand() * 5;
      sx = Math.sqrt(1 - u * u) * Math.cos(t) * rr;
      sy = u * rr * 0.6;
      sz = Math.sqrt(1 - u * u) * Math.sin(t) * rr;
    }
    pos[0].set([sx, sy, sz], i * 3);

    /* 1 · document page, 2 · masked page */
    let dx, dy, dz = 0, mx, my;
    const role = rand();
    if (role < 0.08) {
      // page outline
      const edge = rand() * 4;
      const w = 2.7, h = 3.6;
      if (edge < 1) { dx = -w / 2 + edge * w; dy = h / 2; }
      else if (edge < 2) { dx = w / 2; dy = h / 2 - (edge - 1) * h; }
      else if (edge < 3) { dx = w / 2 - (edge - 2) * w; dy = -h / 2; }
      else { dx = -w / 2; dy = -h / 2 + (edge - 3) * h; }
      dy += 0.05; mx = dx; my = dy;
    } else {
      const li = Math.floor(rand() * lines.length);
      const line = lines[li];
      // leave gaps between "words"
      let x = line.x0 + rand() * (line.x1 - line.x0);
      const wordPhase = (x * 7.3 + li * 1.7) % 1;
      if (wordPhase < 0.12) x += 0.05;
      dx = x;
      dy = line.y + gaussian(rand) * line.thick * 0.5;
      mx = dx; my = dy;
      const span = piiSpans.find(([l]) => l === li);
      if (span) {
        const start = line.x0 + span[1] * (line.x1 - line.x0);
        const end = start + span[2] * (line.x1 - line.x0);
        if (x >= start && x <= end) {
          pii[i] = 1;
          mx = start + rand() * (end - start);
          my = line.y + (rand() - 0.5) * 0.1; // a solid redaction bar
        }
      }
    }
    dz = gaussian(rand) * 0.02;
    const d = tilt(dx, dy, dz, -0.32, 0.1);
    const m = tilt(mx, my, dz, -0.32, 0.1);
    pos[1].set(d, i * 3);
    pos[2].set(m, i * 3);

    /* 3 · search clusters (some points stay as faint dust) */
    if (rand() < 0.86) {
      const c = clusters[Math.floor(rand() * clusters.length)];
      pos[3].set([c.x + gaussian(rand) * c.s, c.y + gaussian(rand) * c.s, c.z + gaussian(rand) * c.s], i * 3);
      hit[i] = c.hit ? 1 : 0;
    } else {
      pos[3].set([(rand() - 0.5) * 6, (rand() - 0.5) * 4, (rand() - 0.5) * 3], i * 3);
    }

    /* 4 · answer card with citations */
    if (rand() < 0.08) {
      const k = citeAt[Math.floor(rand() * citeAt.length)];
      const line = answerLines[k];
      const a = rand() * Math.PI * 2, rr = Math.sqrt(rand()) * 0.07;
      pos[4].set([line.x1 + 0.2 + Math.cos(a) * rr, line.y + Math.sin(a) * rr, 0.05], i * 3);
      cite[i] = 1;
    } else {
      const line = answerLines[Math.floor(rand() * answerLines.length)];
      const x = -1.25 + rand() * (line.x1 + 1.25);
      const p = tilt(x, line.y + gaussian(rand) * 0.012, gaussian(rand) * 0.02, -0.18, 0.06);
      pos[4].set(p, i * 3);
    }
  }
  return { pos, seed, pii, hit, cite };
}

const vertexShader = /* glsl */ `
  attribute vec3 aPos0; attribute vec3 aPos1; attribute vec3 aPos2; attribute vec3 aPos3; attribute vec3 aPos4;
  attribute float aSeed; attribute float aPii; attribute float aHit; attribute float aCite;
  uniform float uProgress; uniform float uTime; uniform float uPixelRatio; uniform float uSize;
  uniform vec2 uPointer; uniform float uPointerOn; uniform vec2 uOffset; uniform float uScale;
  varying vec3 vColor; varying float vAlpha;

  vec3 stateAt(float s) {
    if (s < 0.5) {
      float a = uTime * 0.035;
      return vec3(aPos0.x * cos(a) - aPos0.z * sin(a), aPos0.y, aPos0.x * sin(a) + aPos0.z * cos(a));
    }
    if (s < 1.5) return aPos1;
    if (s < 2.5) return aPos2;
    if (s < 3.5) return aPos3;
    return aPos4;
  }

  void main() {
    float p = clamp(uProgress, 0.0, 4.0);
    float seg = min(floor(p), 3.0);
    float t = p - seg;
    float stagger = 0.45;
    float tt = clamp((t - aSeed * stagger) / (1.0 - stagger), 0.0, 1.0);
    tt = tt * tt * (3.0 - 2.0 * tt);
    vec3 pos = mix(stateAt(seg), stateAt(seg + 1.0), tt);

    // Shapes after the hero sit to one side of the text column.
    float framed = smoothstep(0.0, 1.0, p);
    pos.xy = pos.xy * mix(1.0, uScale, framed) + uOffset * framed;
    pos += 0.02 * vec3(sin(uTime * 0.7 + aSeed * 40.0), cos(uTime * 0.6 + aSeed * 31.0), 0.0);

    // How much each named state is showing, for colour.
    float w2 = seg == 1.0 ? tt : (seg == 2.0 ? 1.0 - tt : 0.0);
    float w3 = seg == 2.0 ? tt : (seg == 3.0 ? 1.0 - tt : 0.0);
    float w4 = seg == 3.0 ? tt : 0.0;

    vec3 mist = vec3(0.86, 0.89, 0.92);
    vec3 amber = vec3(1.0, 0.70, 0.38);
    vec3 mint = vec3(0.49, 0.95, 0.82);
    vColor = mist;
    vColor = mix(vColor, amber, aPii * w2);
    vColor = mix(vColor, mint, aHit * w3);
    vColor = mix(vColor, mint, aCite * w4);
    float lit = max(aPii * w2, max(aHit * w3, aCite * w4));

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;

    // Points step aside from the pointer.
    vec2 ndc = gl_Position.xy / gl_Position.w;
    vec2 diff = ndc - uPointer;
    float dist = length(diff * vec2(1.0, 0.6));
    float push = uPointerOn * smoothstep(0.28, 0.0, dist) * 0.05;
    gl_Position.xy += normalize(diff + 1e-5) * push * gl_Position.w;

    float size = uSize * (0.6 + aSeed * 0.9) * (1.0 + lit * 0.8);
    gl_PointSize = size * uPixelRatio * (6.5 / -mv.z);
    float depthFade = smoothstep(14.0, 3.0, -mv.z);
    vAlpha = (0.32 + 0.5 * aSeed) * depthFade * (1.0 - 0.35 * (1.0 - framed) * step(0.75, aSeed)) + lit * 0.35;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor; varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    float alpha = smoothstep(0.5, 0.0, d) * vAlpha;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

export function supportsWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(window.WebGLRenderingContext && (canvas.getContext("webgl2") || canvas.getContext("webgl")));
  } catch {
    return false;
  }
}

export function createPointField(canvas, { count = 12000, animate = true } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "high-performance" });
  const scene = new Scene();
  const camera = new PerspectiveCamera(45, 1, 0.1, 60);
  camera.position.set(0, 0, 7);

  const { pos, seed, pii, hit, cite } = buildAttributes(count);
  const geometry = new BufferGeometry();
  pos.forEach((array, i) => geometry.setAttribute(`aPos${i}`, new BufferAttribute(array, 3)));
  geometry.setAttribute("position", new BufferAttribute(pos[0], 3)); // required, also gives bounds
  geometry.setAttribute("aSeed", new BufferAttribute(seed, 1));
  geometry.setAttribute("aPii", new BufferAttribute(pii, 1));
  geometry.setAttribute("aHit", new BufferAttribute(hit, 1));
  geometry.setAttribute("aCite", new BufferAttribute(cite, 1));

  const uniforms = {
    uProgress: { value: 0 },
    uTime: { value: 0 },
    uPixelRatio: { value: 1 },
    uSize: { value: 2.6 },
    uPointer: { value: new Vector2(10, 10) },
    uPointerOn: { value: 0 },
    uOffset: { value: new Vector2(0, 0) },
    uScale: { value: 1 }
  };
  const material = new ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: AdditiveBlending });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let running = false;
  let frame = 0;
  let last = performance.now();

  function layout() {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, width < 700 ? 1.5 : 1.75);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    uniforms.uPixelRatio.value = ratio;
    // Wide screens: shapes sit right of the story text. Phones: above it.
    const wide = width / height > 1.1;
    uniforms.uOffset.value.set(wide ? 1.75 : 0, wide ? 0 : 0.95);
    uniforms.uScale.value = wide ? 0.95 : 0.5;
    if (!running) render();
  }

  function render() {
    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;
    points.rotation.y = pointer.x * 0.18;
    points.rotation.x = -pointer.y * 0.1;
    renderer.render(scene, camera);
  }

  function tick(now) {
    if (!running) return;
    uniforms.uTime.value += Math.min(0.05, (now - last) / 1000);
    last = now;
    render();
    frame = requestAnimationFrame(tick);
  }

  layout();
  window.addEventListener("resize", layout);

  return {
    setProgress(value) {
      uniforms.uProgress.value = value;
      if (!running) render();
    },
    setPointer(x, y, on = true) {
      // x, y in -1..1 (normalised device coordinates)
      pointer.tx = x; pointer.ty = y;
      uniforms.uPointer.value.set(x, y);
      uniforms.uPointerOn.value = on ? 1 : 0;
    },
    start() {
      if (running || !animate) return;
      running = true;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    },
    stop() {
      running = false;
      cancelAnimationFrame(frame);
    },
    render,
    dispose() {
      this.stop();
      window.removeEventListener("resize", layout);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    }
  };
}
