import test from "node:test";
import assert from "node:assert/strict";
import { markupHash, periodProgress, renderHomeMarkup } from "../src/home-view.js";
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

test("an empty CMS headline falls back to the default, and *stars* are highlighted", () => {
  assert.match(renderHomeMarkup(content({ profile: { headline: "" } })), />cite<\/span>/);
  const html = renderHomeMarkup(content({ profile: { headline: "Ship *carefully*." } }));
  assert.match(html, /<em><span class="wm"><span class="w" style="--i:1">carefully<\/span><\/span><\/em>/);
});

test("every project is shown, with its screenshot and links to live product and code", () => {
  const data = content();
  const html = renderHomeMarkup(data);
  assert.equal((html.match(/<article class="card/g) || []).length, data.projects.length);
  assert.equal((html.match(/class="card is-feature"/g) || []).length, 1);
  for (const project of data.projects) {
    if (project.image) assert.ok(html.includes(`src="${project.image}"`), project.title);
    if (project.repo && project.repo !== "#") assert.ok(html.includes(`href="${project.repo}"`), project.title);
  }
});

test("a GitHub URL in the live-site slot is labelled as code", () => {
  const html = renderHomeMarkup(content({ projects: [{ title: "Tool", href: "https://github.com/me/tool", repo: "", tags: [] }] }));
  assert.match(html, /href="https:\/\/github\.com\/me\/tool"[^>]*>Code/);
  assert.ok(!html.includes("Live site"));
});

test("experience points lead with their first sentence, decimals intact", () => {
  const data = content({
    experience: [{ role: "r", company: "c", period: "p", highlights: ["Cut latency from 3.6 s to 2.0 s. Then shipped it."], tags: [] }]
  });
  const html = renderHomeMarkup(data);
  assert.match(html, /<span class="exp-lead">Cut latency from <strong>3.6<\/strong> s to <strong>2.0<\/strong> s\.<\/span> Then shipped it\./);
});

test("the degree progress bar follows the study period by month", () => {
  // Aug 2023 to May 2027 is 45 months; July 2025 is 23 months in.
  assert.equal(periodProgress("Aug 2023 – May 2027", new Date(2025, 6, 15)), 23 / 45);
  assert.equal(periodProgress("Aug 2023 – May 2027", new Date(2030, 0, 1)), 1);
  assert.equal(periodProgress("Present"), null);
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
