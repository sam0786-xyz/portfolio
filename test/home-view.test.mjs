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

test("an empty CMS headline falls back to the default, and *stars* become italics", () => {
  assert.match(renderHomeMarkup(content({ profile: { headline: "" } })), /cite/);
  const html = renderHomeMarkup(content({ profile: { headline: "Ship *carefully*." } }));
  assert.match(html, /<em><span class="wm"><span class="w" style="--i:1">carefully<\/span><\/span><\/em>/);
});

test("every project keeps equal weight and links to live product and code", () => {
  const data = content();
  const html = renderHomeMarkup(data);
  assert.equal((html.match(/class="work-item"/g) || []).length, data.projects.length);
  for (const project of data.projects.filter((p) => p.repo && p.repo !== "#")) {
    assert.ok(html.includes(`href="${project.repo}"`), project.title);
  }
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
