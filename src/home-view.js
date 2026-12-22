/**
 * Home view ("Cinematic 3D" design).
 *
 * Rendered on the server for the first paint and again in the browser when
 * the live CMS content differs, so this file is plain string work (no
 * window/document). Motion hooks are data attributes picked up by
 * motion/home.js (bundled to src/vendor/motion/). Without JavaScript,
 * or with reduced motion, the page reads top to bottom with nothing hidden.
 */
import { escapeHtml } from "./render.js";

const DEFAULT_HEADLINE = "Documents in.\nCited answers out.";

/* The pinned story. Every figure comes from the CV (internal and CPU
   benchmarks at PrudentBit); the section caption says so on the page. */
const STORY = [
  {
    title: "Read any document",
    text: "Indra OCR and Docling turn scanned contracts, IDs and invoices into clean text, in English, Hindi and Arabic.",
    metrics: [
      { value: "88.5%", from: "59.2", to: "88.5", decimals: 1, suffix: "%", label: "OCR word recall", note: "up from 59.2%" },
      { value: "~1 s", label: "per page", note: "down from 16–30 s" }
    ]
  },
  {
    title: "Mask personal data first",
    text: "GLiNER, Flair and custom rules find names, numbers and addresses. An encrypted vault keeps them out of every LLM request.",
    metrics: [
      { value: "85%", to: "85", suffix: "%", label: "faster PII detection at p95", note: "2.54 s → 385 ms" },
      { value: "40/40", label: "security checks passed", note: "address detection 69% → 100%" }
    ]
  },
  {
    title: "Find the right passages",
    text: "Hybrid BGE-M3 search on pgvector, structure-aware chunking and reranking send the model only what it needs.",
    metrics: [
      { value: "97.4%", from: "0", to: "97.4", decimals: 1, suffix: "%", label: "query-routing accuracy" },
      { value: "65%", to: "65", suffix: "%", label: "less text sent to the LLM" }
    ]
  },
  {
    title: "Answer, with sources",
    text: "A LangGraph agent drafts the answer and checks it against its sources before the user sees it.",
    metrics: [
      { value: "93%", to: "93", suffix: "%", label: "of ~200 benchmark questions correct" },
      { value: "2.0 s", label: "median time to first word", note: "down from 3.6 s" },
      { value: "1,000+", to: "1000", suffix: "+", grouped: true, label: "automated tests per release" }
    ]
  }
];

/* ── Text helpers ── */
function lines(text) {
  return String(text || "").split(/\\n|\n/).map((line) => line.trim()).filter(Boolean);
}

/** Highlights sometimes arrive as one string with literal "\n" separators. */
function highlightLines(list) {
  return (Array.isArray(list) ? list : [list]).flatMap((item) => lines(item)).map((line) => line.replace(/^[-•]\s*/, ""));
}

/** Bold the numbers that carry the proof (93%, 40/40, 5,000+, 2.54 s). */
function boldFigures(escaped) {
  // The lookbehind keeps entity digits (&#039;) and digits inside words intact.
  return escaped.replace(/(?<![&#\w])(\d+(?:[.,]\d+)*(?:%|\/\d+|\+)?)/g, "<strong>$1</strong>");
}

const external = (href) => (/^https?:/.test(href) ? ' target="_blank" rel="noreferrer"' : "");
const cleanHref = (href) => (href && href !== "#" ? href : "");
const host = (href) => {
  try { return new URL(href).host.replace(/^www\./, ""); } catch { return ""; }
};

function sectionHead(id, kicker, title, note = "") {
  return `
        <header class="section-head">
          <p class="kicker" data-reveal>${escapeHtml(kicker)}</p>
          <h2 id="${id}" data-split>${escapeHtml(title)}</h2>
          ${note ? `<p class="section-note" data-reveal>${escapeHtml(note)}</p>` : ""}
        </header>`;
}

/* ── Hero ── */
function renderHero(profile) {
  const headline = lines(profile.headline || DEFAULT_HEADLINE);
  return `
    <section class="hero" aria-labelledby="hero-title">
      <div class="v3-container hero-inner">
        <p class="hero-chip" data-hero>
          ${profile.availability ? `<span class="status-dot" aria-hidden="true"></span><span>${escapeHtml(profile.availability)}</span><span class="chip-sep" aria-hidden="true"></span>` : ""}
          <span>${escapeHtml(profile.location || "India")}</span>
        </p>
        <h1 id="hero-title" class="hero-title">
          ${headline.map((line) => `<span class="hero-line" data-hero-line>${escapeHtml(line)}</span>`).join(" ")}
        </h1>
        <p class="hero-who" data-hero><strong>${escapeHtml(profile.name || "Mohammad Sameer")}</strong> · ${escapeHtml([profile.role, profile.company && `at ${profile.company}`].filter(Boolean).join(" "))}</p>
        <p class="hero-lede" data-hero>${escapeHtml(profile.summary || "")}</p>
        <div class="hero-ctas" data-hero>
          ${profile.email ? `<a class="v3-btn v3-btn-primary" href="mailto:${escapeHtml(profile.email)}" data-magnetic>Email me</a>` : ""}
          <a class="v3-btn v3-btn-glass" href="${escapeHtml(profile.resumeUrl || "/assets/mohammad-sameer-resume.pdf")}" download data-magnetic>Download CV</a>
        </div>
      </div>
      <a class="scroll-cue" href="#how" data-hero>
        <span class="scroll-cue-line" aria-hidden="true"></span>
        <span>Scroll to see how it works</span>
      </a>
    </section>`;
}

/* ── Pinned story: how the document assistant works ── */
function metricMarkup(metric) {
  const attrs = metric.to
    ? ` data-count-to="${metric.to}" data-count-from="${metric.from || 0}" data-decimals="${metric.decimals || 0}" data-suffix="${escapeHtml(metric.suffix || "")}"${metric.grouped ? " data-grouped" : ""}`
    : "";
  return `
                <div class="metric">
                  <dt class="metric-value"${attrs}>${escapeHtml(metric.value)}</dt>
                  <dd><span class="metric-label">${escapeHtml(metric.label)}</span>${metric.note ? `<span class="metric-note">${escapeHtml(metric.note)}</span>` : ""}</dd>
                </div>`;
}

function renderStory() {
  return `
    <section class="story" id="how" aria-labelledby="story-title">
      <div class="story-pin">
        <div class="v3-container story-inner">
          <header class="story-head">
            <p class="kicker">How the ImmuneFiles-PII assistant works</p>
            <h2 id="story-title" class="sr-only">How the document assistant I build at PrudentBit works</h2>
            <ol class="story-ticks" aria-hidden="true">${STORY.map((_, i) => `<li data-tick="${i}"><span></span></li>`).join("")}</ol>
          </header>
          <ol class="story-steps">
            ${STORY.map((step, i) => `
            <li class="story-step" data-story-step="${i}">
              <p class="story-num">0${i + 1} <span>/ 0${STORY.length}</span></p>
              <h3 class="story-title">${escapeHtml(step.title)}</h3>
              <p class="story-text">${escapeHtml(step.text)}</p>
              <dl class="metrics">${step.metrics.map(metricMarkup).join("")}
              </dl>
            </li>`).join("")}
          </ol>
          <p class="story-caption">The document assistant I build at PrudentBit. Figures are from internal and CPU benchmarks.</p>
        </div>
      </div>
    </section>`;
}

/* ── Selected work ── */
function renderWork(projects) {
  if (!projects?.length) return "";
  return `
    <section class="section work" id="work" aria-labelledby="work-title">
      <div class="v3-container">
        ${sectionHead("work-title", "Selected work", "Things I designed, built and shipped.")}
        <div class="work-list">
          ${projects.map((project, i) => {
            // A GitHub link in the main URL slot is a code link, not a live site.
            const linkIsRepo = /^https?:\/\/(www\.)?github\.com\//i.test(project.href || "") && !cleanHref(project.repo);
            const href = linkIsRepo ? "" : cleanHref(project.href);
            const repo = linkIsRepo ? cleanHref(project.href) : cleanHref(project.repo);
            const [name, ...rest] = String(project.title || "").split(":");
            const subtitle = rest.join(":").trim();
            const meta = [project.type, project.status].filter(Boolean).join(" · ");
            const shotUrl = host(href) || host(repo);
            const shot = project.image
              ? `<img src="${escapeHtml(project.image)}" alt="Screenshot of ${escapeHtml(name.trim())}" loading="lazy" decoding="async" width="1440" height="900" data-parallax-img>`
              : `<div class="shot-cover" aria-hidden="true"><span>${escapeHtml(name.trim())}</span><small>${repo ? "Code on GitHub" : "Private build"}</small></div>`;
            return `
          <article class="project${i % 2 ? " is-flipped" : ""}">
            <figure class="project-shot" data-shot>
              <div class="shot-bar" aria-hidden="true"><i></i><i></i><i></i><span>${escapeHtml(shotUrl || "github.com")}</span></div>
              <div class="shot-frame">${shot}</div>
            </figure>
            <div class="project-copy">
              <p class="project-meta" data-reveal><span>${String(i + 1).padStart(2, "0")}</span>${meta ? ` ${escapeHtml(meta)}` : ""}</p>
              <h3 class="project-title" data-reveal>${escapeHtml(name.trim())}${subtitle ? `<span>${escapeHtml(subtitle)}</span>` : ""}</h3>
              <p class="project-summary" data-reveal>${escapeHtml(project.summary || "")}</p>
              ${project.tags?.length ? `<p class="stack" data-reveal>${project.tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join("")}</p>` : ""}
              <p class="project-links" data-reveal>
                ${href ? `<a class="arrow-link" href="${escapeHtml(href)}"${external(href)}>${/^https?:/.test(href) ? "Live site" : "Read"} <span aria-hidden="true">↗</span></a>` : ""}
                ${repo ? `<a class="arrow-link" href="${escapeHtml(repo)}" target="_blank" rel="noreferrer">Code <span aria-hidden="true">↗</span></a>` : ""}
              </p>
            </div>
          </article>`;
          }).join("")}
        </div>
      </div>
    </section>`;
}

/* ── Experience ── */
function renderExperience(experience) {
  if (!experience?.length) return "";
  return `
    <section class="section" id="experience" aria-labelledby="experience-title">
      <div class="v3-container">
        ${sectionHead("experience-title", "Experience", "Where I've done it.")}
        <ol class="exp-list">
          ${experience.map((job) => `
          <li class="exp-item">
            <div class="exp-meta" data-reveal>
              <p class="exp-period">${escapeHtml(job.period || "")}</p>
              <h3>${escapeHtml(job.role || "")}</h3>
              <p class="exp-company">${escapeHtml(job.company || "")}${job.location ? ` · ${escapeHtml(job.location)}` : ""}</p>
            </div>
            <div class="exp-detail">
              <ul class="exp-points">
                ${highlightLines(job.highlights).map((line) => `<li data-reveal>${boldFigures(escapeHtml(line))}</li>`).join("")}
              </ul>
              ${job.tags?.length ? `<p class="stack" data-reveal>${job.tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join("")}</p>` : ""}
            </div>
          </li>`).join("")}
        </ol>
      </div>
    </section>`;
}

/* ── Skills, as a moving band plus the full grouped list ── */
function renderSkills(skills) {
  if (!skills?.length) return "";
  const band = skills.flatMap((group) => group.items || []).slice(0, 24);
  return `
    <section class="section" id="skills" aria-labelledby="skills-title">
      <div class="skills-band" aria-hidden="true">
        <div class="skills-track" data-marquee>${[...band, ...band].map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>
      </div>
      <div class="v3-container">
        ${sectionHead("skills-title", "Toolkit", "What I build with.")}
        <div class="skills-grid">
          ${skills.map((group) => `
          <div class="skill-col" data-reveal>
            <h3>${escapeHtml(group.group || group.category || "Skills")}</h3>
            <ul>${(group.items || []).map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
          </div>`).join("")}
        </div>
      </div>
    </section>`;
}

/* ── Education, certifications, leadership ── */
function renderBackground(education, responsibilities, certificates) {
  if (!education?.length && !responsibilities?.length && !certificates?.length) return "";
  const year = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value || "") : String(date.getFullYear());
  };
  const entry = (title, meta, period, extra = []) => `
              <li class="bg-item" data-reveal>
                <h4>${escapeHtml(title)}</h4>
                ${period ? `<p class="bg-period">${escapeHtml(period)}</p>` : ""}
                ${meta ? `<p class="bg-meta">${escapeHtml(meta)}</p>` : ""}
                ${extra.map((line) => `<p class="bg-meta">${escapeHtml(line)}</p>`).join("")}
              </li>`;
  return `
    <section class="section" id="background" aria-labelledby="background-title">
      <div class="v3-container">
        ${sectionHead("background-title", "Background", "Education, community and credentials.")}
        <div class="bg-grid">
          ${education?.length ? `
          <div class="bg-col">
            <h3 class="col-label">Education</h3>
            <ul>${education.map((e) => entry(e.degree, [e.school, e.location, e.grade].filter(Boolean).join(" · "), e.period)).join("")}</ul>
          </div>` : ""}
          ${responsibilities?.length ? `
          <div class="bg-col">
            <h3 class="col-label">Leadership & community</h3>
            <ul>${responsibilities.map((r) => entry(r.title, "", r.period, lines(r.summary).map((l) => l.replace(/^[-•]\s*/, "")))).join("")}</ul>
          </div>` : ""}
          ${certificates?.length ? `
          <div class="bg-col">
            <h3 class="col-label">Certifications</h3>
            <ul>${certificates.map((c) => entry(c.title, c.issuer, year(c.issuedAt))).join("")}</ul>
            <a class="arrow-link" href="/certificates/">All certificates <span aria-hidden="true">→</span></a>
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
      <div class="v3-container">
        ${sectionHead("mini-title", "Always building", "Smaller builds from the AI engineering journey.")}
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
      <div class="v3-container">
        <header class="section-head">
          <p class="kicker" data-reveal>Open source</p>
          <h2 id="github-title" data-split>Recently on GitHub.</h2>
          <p class="section-note" data-reveal>Pulled live, latest push first. <a class="arrow-link" href="${escapeHtml(profileUrl)}" target="_blank" rel="noreferrer">All repositories <span aria-hidden="true">↗</span></a></p>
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
      <div class="v3-container answers">
        ${sectionHead("answers-title", "Quick answers", "For recruiters in a hurry.")}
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
    <canvas class="field" data-field aria-hidden="true"></canvas>
    ${renderHero(profile)}
    ${renderStory()}
    <div class="after-field">
      ${renderWork(content.projects)}
      ${renderExperience(content.experience)}
      ${renderSkills(content.skills)}
      ${renderBackground(content.education, content.responsibilities, content.certificates)}
      ${renderMiniProjects(content.miniProjects)}
      ${renderGithub(profile)}
      ${renderAnswers(profile, content.skills)}
    </div>
  `;
}
