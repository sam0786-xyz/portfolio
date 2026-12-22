import test from "node:test";
import assert from "node:assert/strict";
import { markupHash, renderHomeMarkup } from "../src/home-view.js";
import { defaultContent, renderHomeDocument } from "../src/ssr.mjs";

function content(overrides = {}) {
  const base = defaultContent();
  return { ...base, ...overrides, profile: { ...base.profile, ...(overrides.profile || {}) } };
}

test("experience highlights stored with literal \\n are split into separate points", () => {
  const data = content({
    experience: [{ role: "AI Engineer", company: "PrudentBit", period: "Oct 2026 - Present", highlights: ["First point.\\nSecond point.\nThird point."], tags: [] }]
  });
  const points = renderHomeMarkup(data).match(/<ul class="exp-points">([\s\S]*?)<\/ul>/)[1];
  assert.equal((points.match(/<li /g) || []).length, 3);
  assert.ok(!points.includes("\\n"));
});

test("figures are bolded without breaking HTML entities", () => {
  const data = content({
    experience: [{ role: "r", company: "c", period: "p", highlights: ["Led a 4-person team's rollout: 93% accuracy, 40/40 attacks."], tags: [] }]
  });
  const html = renderHomeMarkup(data);
  assert.match(html, /<strong>93%<\/strong>/);
  assert.match(html, /<strong>40\/40<\/strong>/);
  assert.match(html, /team&#039;s/);
});

test("an empty CMS headline falls back to the default, one line per row", () => {
  assert.match(renderHomeMarkup(content({ profile: { headline: "" } })), /Cited answers out\./);
  const html = renderHomeMarkup(content({ profile: { headline: "Ship carefully.\\nMeasure everything." } }));
  const lines = html.match(/<span class="hero-line" data-hero-line>[^<]*<\/span>/g) || [];
  assert.deepEqual(lines.map((line) => line.replace(/<[^>]+>/g, "")), ["Ship carefully.", "Measure everything."]);
});

test("every project is shown, with its screenshot and links to live product and code", () => {
  const data = content();
  const html = renderHomeMarkup(data);
  assert.equal((html.match(/<article class="project/g) || []).length, data.projects.length);
  for (const project of data.projects) {
    if (project.image) assert.ok(html.includes(`src="${project.image}"`), project.title);
    if (project.repo && project.repo !== "#") assert.ok(html.includes(`href="${project.repo}"`), project.title);
  }
});

test("a GitHub URL in the live-site slot is labelled as code", () => {
  const data = content({ projects: [{ title: "Tool", href: "https://github.com/me/tool", repo: "", tags: [] }] });
  const html = renderHomeMarkup(data);
  assert.match(html, /href="https:\/\/github\.com\/me\/tool"[^>]*>Code/);
  assert.ok(!html.includes("Live site"));
});

test("story figures render as final values, so no-JS and reduced motion read correctly", () => {
  const html = renderHomeMarkup(content());
  assert.match(html, /data-count-to="97\.4"[^>]*>97\.4%</);
  assert.match(html, /data-count-to="1000"[^>]*data-grouped>1,000\+</);
  assert.equal((html.match(/data-story-step=/g) || []).length, 4);
  assert.match(html, /Figures are from internal and CPU benchmarks/);
});

test("the server marks its markup with a hash the browser can compare", () => {
  const data = content();
  const template = '<header data-site-header><!--SSR-HEADER--></header><main id="home-root"><!--SSR-HOME--></main><footer data-site-footer><!--SSR-FOOTER--></footer><script type="application/ld+json">{}</script>';
  const html = renderHomeDocument(template, data);
  const hash = html.match(/data-ssr-hash="([^"]+)"/)[1];
  assert.equal(hash, markupHash(renderHomeMarkup(data)));
  assert.match(html, /class="nav-bar"/);
  assert.match(html, /id="contact"/);
});
