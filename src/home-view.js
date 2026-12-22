/**
 * Home view (v4, "Field notes" redesign).
 *
 * Rendered on the server for the first paint and again in the browser after
 * the live CMS content loads, so everything here must be plain string work
 * (no window/document). Motion hooks are data attributes that
 * src/animations.js picks up; without JavaScript the page reads complete.
 */
import { escapeHtml } from "./render.js";

const DEFAULT_HEADLINE = "I build LLM systems that *cite their sources* and keep private data *private.*";
const DEFAULT_STATEMENT =
  "Most AI demos break the first time a real user touches them. I work on the parts that keep them standing: retrieval that cites its sources, guardrails that keep personal data away from the model, and monitoring that shows when quality slips.";

/* ── Text helpers ── */

/** Escape, then turn *phrase* into <em>phrase</em>. */
function emphasis(text) {
  return escapeHtml(text).replace(/\*(.+?)\*/g, "<em>$1</em>");
}

/** Wrap each word in masked spans for the staggered hero entrance. */
function maskedWords(text) {
  let index = 0;
  return emphasis(text)
    .split(/(<em>|<\/em>|\s+)/)
    .filter((part) => part !== "")
    .map((part) => {
      if (part === "<em>" || part === "</em>" || /^\s+$/.test(part)) return part;
      return `<span class="wm"><span class="w" style="--i:${index++}">${part}</span></span>`;
    })
    .join("");
}

/** Wrap each word for the scroll-scrubbed statement. */
function scrubWords(text) {
  return escapeHtml(text)
    .split(/(\s+)/)
    .map((part) => (/^\s+$/.test(part) || !part ? part : `<span class="w">${part}</span>`))
    .join("");
}

/** Highlights sometimes arrive as one string with literal "\n" separators. */
function highlightLines(list) {
  return (Array.isArray(list) ? list : [list])
    .flatMap((item) => String(item || "").split(/\\n|\n/))
    .map((line) => line.replace(/^\s*[-•]\s*/, "").trim())
    .filter(Boolean);
}

/** Bold the numbers that carry the proof (93%, 40/40, 5,000+, 4-person). */
function boldFigures(escaped) {
  // The lookbehind keeps entity digits (&#039;) and digits inside words intact.
  return escaped.replace(/(?<![&#\w])(\d+(?:[.,]\d+)*(?:%|\/\d+|\+)?)/g, "<strong>$1</strong>");
}

function summaryLines(text) {
  return String(text || "")
    .split(/\\n|\n+/)
    .map((line) => line.replace(/^\s*[-•]\s*/, "").trim())
    .filter(Boolean);
}

const external = (href) => (/^https?:/.test(href) ? ' target="_blank" rel="noreferrer"' : "");
const cleanHref = (href) => (href && href !== "#" ? href : "");

function sectionHead(id, title, note = "") {
  return `
        <header class="section-head">
          <h2 id="${id}" data-reveal>${escapeHtml(title)}</h2>
          ${note ? `<p class="section-note" data-reveal style="--i:1">${escapeHtml(note)}</p>` : ""}
        </header>`;
}

/* ── Hero ── */
function renderHero(profile) {
  const phoneHref = profile.phone ? profile.phone.replace(/[^+\d]/g, "") : "";
  const facts = [
    ["Now", [profile.role, profile.company && `at ${profile.company}`].filter(Boolean).join(" ")],
    ["Focus", "Agents, cited RAG, PII protection, LLM observability"],
    ["Open to", "AI/ML, GenAI and backend roles"],
    ["Education", profile.education]
  ].filter(([, value]) => value);

  return `
    <section class="hero" aria-labelledby="hero-title">
      <div class="v3-container hero-grid">
        <div class="hero-copy">
          <p class="kicker hero-in" style="--d:0">
            ${profile.availability ? `<span class="status-dot" aria-hidden="true"></span><span>${escapeHtml(profile.availability)}</span><span class="kicker-sep" aria-hidden="true">/</span>` : ""}
            <span>${escapeHtml(profile.location || "India")}</span>
          </p>
          <h1 id="hero-title" class="hero-title">
            <span class="hero-name hero-in" style="--d:1">${escapeHtml(profile.name || "Mohammad Sameer")}<span class="sr-only">: </span></span>
            <span class="hero-line">${maskedWords(profile.headline || DEFAULT_HEADLINE)}</span>
          </h1>
          <p class="hero-lede hero-in" style="--d:6">${escapeHtml(profile.summary || "")}</p>
          <div class="hero-ctas hero-in" style="--d:7">
            ${profile.email ? `<a class="v3-btn v3-btn-primary" href="mailto:${escapeHtml(profile.email)}" data-magnetic>Email me</a>` : ""}
            <a class="v3-btn v3-btn-glass" href="${escapeHtml(profile.resumeUrl || "/assets/mohammad-sameer-resume.pdf")}" download data-magnetic>Download résumé</a>
            ${profile.phone ? `<a class="text-link" href="tel:${escapeHtml(phoneHref)}">or call ${escapeHtml(profile.phone)}</a>` : ""}
          </div>
        </div>
        ${renderTrace()}
      </div>
      <div class="v3-container">
        <dl class="hero-facts hero-in" style="--d:8">
          ${facts.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}
        </dl>
      </div>
    </section>`;
}

/* The one moment on the page that should feel special: a step-by-step
   picture of how the document assistant he built answers a question. It is
   labelled as an illustration, and every figure in it comes from the résumé. */
function renderTrace() {
  const steps = [
    ["Redact", "Names, phone numbers and IDs are masked before the model sees them."],
    ["Plan", "A LangGraph agent breaks the question into steps."],
    ["Use tools", "Search, maths, charts and Excel, only when a step needs them."],
    ["Verify", "Every sentence is checked against the source it came from."],
    ["Answer", "Returned with a citation for each claim."]
  ];
  return `
        <figure class="trace hero-in" style="--d:4" data-trace>
          <div class="trace-head">
            <span class="trace-dots" aria-hidden="true"><i></i><i></i><i></i></span>
            <span>immunefiles-pii · answer trace</span>
          </div>
          <div class="trace-query">
            <span class="trace-label">Question</span>
            <p>Summarise the lease signed by <span class="pii" data-mask="[NAME]">Jane Doe</span>, phone <span class="pii" data-mask="[PHONE]">98100 00000</span>.</p>
          </div>
          <ol class="trace-steps">
            ${steps.map(([title, text], i) => `
            <li class="trace-step" data-step>
              <span class="trace-n">0${i + 1}</span>
              <span class="trace-text"><strong>${title}</strong><span>${text}</span></span>
              <span class="trace-state" aria-hidden="true"></span>
            </li>`).join("")}
          </ol>
          <div class="trace-result" data-step>
            <span><b>93%</b> answer accuracy</span>
            <span><b>100%</b> of answers cited</span>
            <span><b>40/40</b> red-team attacks blocked</span>
          </div>
          <figcaption>An illustration of the ImmuneFiles-PII document assistant I build at PrudentBit.</figcaption>
        </figure>`;
}

/* ── Proof strip ── */
function resolveMetricValue(value, { projectCount, certCount }) {
  if (value === "auto:projects") return `${projectCount}`;
  if (value === "auto:certs") return `${certCount}`;
  return value;
}

function renderProof(profile, projects, certificates) {
  const counts = { projectCount: projects?.length || 0, certCount: certificates?.length || 0 };
  const metrics = Array.isArray(profile.metrics) && profile.metrics.length
    ? profile.metrics
    : [
        { value: "auto:projects", label: "Shipped projects" },
        { value: "800+", label: "Students impacted" },
        { value: "40/40", label: "Red-team attacks blocked" }
      ];
  return `
    <section class="proof" aria-label="Highlights">
      <div class="v3-container">
        <ul class="proof-list">
          ${metrics.map((metric, i) => `
          <li data-reveal style="--i:${i}">
            <span class="proof-value" data-count>${escapeHtml(resolveMetricValue(metric.value, counts))}</span>
            <span class="proof-label">${escapeHtml(metric.label)}</span>
          </li>`).join("")}
        </ul>
      </div>
    </section>`;
}

/* ── Statement: words light up as you scroll ── */
function renderStatement(profile) {
  return `
    <section class="statement" aria-label="What I work on">
      <div class="v3-container">
        <p class="statement-text" data-scrub>${scrubWords(profile.statement || DEFAULT_STATEMENT)}</p>
      </div>
    </section>`;
}

/* ── Selected work (every project equal weight, in CMS order) ── */
function renderWork(projects) {
  if (!projects?.length) return "";
  return `
    <section class="section" id="work" aria-labelledby="work-title">
      <div class="v3-container section-grid">
        ${sectionHead("work-title", "Selected work", "Products I designed, built and shipped. Each one links to the live product or its code.")}
        <ol class="work-list">
          ${projects.map((project, i) => {
            const href = cleanHref(project.href);
            const repo = cleanHref(project.repo);
            const primary = href || repo;
            const [name, ...rest] = String(project.title || "").split(":");
            const subtitle = rest.join(":").trim();
            const meta = [project.type, project.status].filter(Boolean).join(" · ");
            return `
          <li class="work-item" data-reveal>
            <span class="work-num" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
            <div class="work-body">
              ${meta ? `<p class="work-meta">${escapeHtml(meta)}</p>` : ""}
              <h3 class="work-title">
                ${primary ? `<a href="${escapeHtml(primary)}"${external(primary)}>${escapeHtml(name.trim())}</a>` : escapeHtml(name.trim())}
                ${subtitle ? `<span class="work-sub">${escapeHtml(subtitle)}</span>` : ""}
              </h3>
              <p class="work-summary">${escapeHtml(project.summary || "")}</p>
              ${project.tags?.length ? `<p class="work-stack">${project.tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join("")}</p>` : ""}
            </div>
            <div class="work-links">
              ${href ? `<a class="arrow-link" href="${escapeHtml(href)}"${external(href)}>${/^https?:/.test(href) ? "Live" : "Read"} <span aria-hidden="true">↗</span></a>` : ""}
              ${repo ? `<a class="arrow-link" href="${escapeHtml(repo)}" target="_blank" rel="noreferrer">Code <span aria-hidden="true">↗</span></a>` : ""}
            </div>
          </li>`;
          }).join("")}
        </ol>
      </div>
    </section>`;
}

/* ── Experience ── */
function renderExperience(experience) {
  if (!experience?.length) return "";
  return `
    <section class="section" id="experience" aria-labelledby="experience-title">
      <div class="v3-container section-grid">
        ${sectionHead("experience-title", "Experience")}
        <div class="exp-wrap" data-progress>
        <span class="exp-rail" aria-hidden="true"><span></span></span>
        <ol class="exp-list">
          ${experience.map((job) => `
          <li class="exp-item">
            <div class="exp-meta" data-reveal>
              <p class="exp-period">${escapeHtml(job.period || "")}</p>
              <h3>${escapeHtml(job.role || "")}</h3>
              <p class="exp-company">${escapeHtml(job.company || "")}</p>
            </div>
            <div class="exp-detail">
              <ul class="exp-points">
                ${highlightLines(job.highlights).map((line, i) => `<li data-reveal style="--i:${i}">${boldFigures(escapeHtml(line))}</li>`).join("")}
              </ul>
              ${job.tags?.length ? `<p class="work-stack" data-reveal>${job.tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join("")}</p>` : ""}
            </div>
          </li>`).join("")}
        </ol>
        </div>
      </div>
    </section>`;
}

/* ── Capabilities ── */
function renderSkills(skills) {
  if (!skills?.length) return "";
  return `
    <section class="section" id="skills" aria-labelledby="skills-title">
      <div class="v3-container section-grid">
        ${sectionHead("skills-title", "Capabilities")}
        <div class="skills-grid">
          ${skills.map((group, i) => `
          <div class="skill-col" data-reveal style="--i:${i}">
            <h3>${escapeHtml(group.group || group.category || "Skills")}</h3>
            <ul>${(group.items || []).map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
          </div>`).join("")}
        </div>
      </div>
    </section>`;
}

/* ── Background: education, leadership, certifications ── */
function renderBackground(education, responsibilities, certificates) {
  if (!education?.length && !responsibilities?.length && !certificates?.length) return "";
  const year = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value || "") : String(date.getFullYear());
  };
  const entry = (title, meta, period, lines = []) => `
            <li class="bg-item" data-reveal>
              <div class="bg-head"><h4>${escapeHtml(title)}</h4>${period ? `<span>${escapeHtml(period)}</span>` : ""}</div>
              ${meta ? `<p class="bg-meta">${escapeHtml(meta)}</p>` : ""}
              ${lines.length ? `<ul class="bg-lines">${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>` : ""}
            </li>`;
  return `
    <section class="section" id="background" aria-labelledby="background-title">
      <div class="v3-container section-grid">
        ${sectionHead("background-title", "Background")}
        <div class="bg-grid">
          <div class="bg-stack">
          ${education?.length ? `
          <div class="bg-col">
            <h3 class="bg-label">Education</h3>
            <ul>${education.map((e) => entry(e.degree, [e.school, e.location, e.grade].filter(Boolean).join(" · "), e.period)).join("")}</ul>
          </div>` : ""}
          ${certificates?.length ? `
          <div class="bg-col">
            <h3 class="bg-label">Certifications</h3>
            <ul>${certificates.map((c) => entry(c.title, c.issuer, year(c.issuedAt))).join("")}</ul>
            <a class="arrow-link" href="/certificates/">All certificates <span aria-hidden="true">→</span></a>
          </div>` : ""}
          </div>
          ${responsibilities?.length ? `
          <div class="bg-col">
            <h3 class="bg-label">Leadership & community</h3>
            <ul>${responsibilities.map((r) => entry(r.title, "", r.period, summaryLines(r.summary))).join("")}</ul>
          </div>` : ""}
        </div>
      </div>
    </section>`;
}

/* ── Mini projects (hidden until the CMS has at least one) ── */
function renderMiniProjects(miniProjects) {
  if (!miniProjects?.length) return "";
  const sorted = [...miniProjects].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  const month = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }).format(date);
  };
  return `
    <section class="section" id="building" aria-labelledby="mini-title">
      <div class="v3-container section-grid">
        ${sectionHead("mini-title", "Always building", "Smaller builds from the ongoing AI engineering journey.")}
        <ul class="row-list">
          ${sorted.map((mini) => {
            const href = cleanHref(mini.href);
            const inner = `
              <span class="row-name">${escapeHtml(mini.title)}</span>
              <span class="row-desc">${escapeHtml(mini.summary || "")}</span>
              <span class="row-meta">${escapeHtml(month(mini.date))}</span>`;
            return `<li data-reveal>${href ? `<a class="row" href="${escapeHtml(href)}"${external(href)}>${inner}<span class="row-arrow" aria-hidden="true">↗</span></a>` : `<div class="row">${inner}</div>`}</li>`;
          }).join("")}
        </ul>
      </div>
    </section>`;
}

/* ── GitHub (filled in the browser; stays hidden until it has data) ── */
function renderGithub(profile) {
  const githubSocial = (profile?.socials || []).find((link) => /github\.com/i.test(link.href || ""));
  const profileUrl = githubSocial?.href || "https://github.com/sam0786-xyz";
  return `
    <section class="section" id="github" data-github-section hidden aria-labelledby="github-title">
      <div class="v3-container section-grid">
        <header class="section-head">
          <h2 id="github-title" data-reveal>Recently on GitHub</h2>
          <p class="section-note" data-reveal style="--i:1">Pulled live from GitHub, latest push first.</p>
          <a class="arrow-link" href="${escapeHtml(profileUrl)}" target="_blank" rel="noreferrer">All repositories <span aria-hidden="true">↗</span></a>
        </header>
        <ul class="row-list" data-github-grid></ul>
      </div>
    </section>`;
}

/* Clear, on-page answers help recruiters and answer engines quote the
   portfolio accurately. The same facts feed the FAQPage schema. */
export function portfolioAnswers(profile, skills) {
  const skillsSummary = (skills || [])
    .flatMap((group) => (Array.isArray(group.items) ? group.items : []))
    .slice(0, 8)
    .join(", ");
  const name = profile.name || "Mohammad Sameer";
  return [
    {
      question: `What does ${name} build?`,
      answer: profile.summary || "Production-oriented AI and machine learning applications."
    },
    {
      question: `What are ${name}'s strongest technical areas?`,
      answer: skillsSummary || "Generative AI, RAG, FastAPI, cloud backends, and product delivery."
    },
    {
      question: "What opportunities is he considering?",
      answer: "AI/ML, Generative AI, and backend engineering opportunities."
    },
    {
      question: "Where is he based and when is he available?",
      answer: `${profile.location || "India"}${profile.availability ? ` · ${profile.availability}` : ""}`
    }
  ];
}

function renderAnswers(profile, skills) {
  return `
    <section class="section" id="answers" aria-labelledby="answers-title">
      <div class="v3-container section-grid">
        ${sectionHead("answers-title", "Quick answers")}
        <div class="faq">
          ${portfolioAnswers(profile, skills).map((item, i) => `
          <details class="faq-item" data-reveal${i === 0 ? " open" : ""}>
            <summary><span>${escapeHtml(item.question)}</span><span class="faq-icon" aria-hidden="true"></span></summary>
            <p>${escapeHtml(item.answer)}</p>
          </details>`).join("")}
        </div>
      </div>
    </section>`;
}

/** Small stable hash so the browser can tell whether the server-rendered
    markup already matches the content it fetched (and skip a re-render). */
export function markupHash(markup) {
  let hash = 5381;
  for (let i = 0; i < markup.length; i += 1) hash = ((hash << 5) + hash + markup.charCodeAt(i)) | 0;
  return (hash >>> 0).toString(36);
}

export function renderHomeMarkup(content) {
  const profile = content.profile || {};
  return `
    ${renderHero(profile)}
    ${renderProof(profile, content.projects, content.certificates)}
    ${renderStatement(profile)}
    ${renderWork(content.projects)}
    ${renderExperience(content.experience)}
    ${renderSkills(content.skills)}
    ${renderBackground(content.education, content.responsibilities, content.certificates)}
    ${renderMiniProjects(content.miniProjects)}
    ${renderGithub(profile)}
    ${renderAnswers(profile, content.skills)}
  `;
}
