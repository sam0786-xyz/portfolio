/**
 * Home view ("Spec sheet" design).
 *
 * The page sells one product, the engineer: a plain-language pitch, a spec
 * sheet, measured results, the work itself with real screenshots, then the
 * background as cards rather than paragraphs.
 *
 * Rendered on the server for the first paint and again in the browser when
 * the live CMS content differs, so everything here is plain string work (no
 * window/document). Motion hooks are data attributes that src/animations.js
 * picks up; without JavaScript the page reads complete.
 */
import { escapeHtml } from "./render.js";

const DEFAULT_HEADLINE = "I build AI systems that *cite their sources* and keep personal data *private*.";

/* ── Text helpers ── */

/** Escape, then turn *phrase* into a highlighted <em>. */
function emphasis(text) {
  return escapeHtml(text).replace(/\*(.+?)\*/g, "<em>$1</em>");
}

/** Wrap each word in a mask so the hero headline can rise in word by word. */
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

/** How full a benchmark bar is: a percentage, a ratio, or full. */
function metricFill(value) {
  const text = String(value || "");
  const ratio = text.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (ratio) return Math.min(1, Number(ratio[1]) / Number(ratio[2]));
  const percent = text.match(/^(\d+(?:\.\d+)?)%$/);
  if (percent) return Math.min(1, Number(percent[1]) / 100);
  return 1;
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

/** Split a paragraph after its first sentence ("2.0 s" and "e.g." stay whole). */
function leadAndRest(text) {
  const match = String(text).match(/^(.+?[.!?])\s+(?=[A-Z])(.*)$/s);
  return match ? [match[1], match[2]] : [String(text), ""];
}

function summaryLines(text) {
  return String(text || "")
    .split(/\\n|\n+/)
    .map((line) => line.replace(/^\s*[-•]\s*/, "").trim())
    .filter(Boolean);
}

const external = (href) => (/^https?:/.test(href) ? ' target="_blank" rel="noreferrer"' : "");
const cleanHref = (href) => (href && href !== "#" ? href : "");
const hostOf = (href) => {
  try { return new URL(href).host.replace(/^www\./, ""); } catch { return ""; }
};
const isGithub = (href) => /^https?:\/\/(www\.)?github\.com\//i.test(href || "");

function sectionHead(id, title, note = "") {
  return `
        <header class="section-head" data-reveal>
          <h2 id="${id}" data-reveal>${escapeHtml(title)}</h2>
          ${note ? `<p class="section-note" data-reveal style="--i:1">${escapeHtml(note)}</p>` : ""}
        </header>`;
}

/* ── Hero: the pitch and the spec sheet ── */
function specRows(profile, experience, skills) {
  const current = experience?.[0];
  const stack = (current?.tags || []).slice(0, 4).join(" · ");
  const cloudGroup = (skills || []).find((group) => /cloud/i.test(group.group || group.category || ""));
  const cloud = (cloudGroup?.items || []).slice(0, 2).map((item) => item.replace(/\s*\(.*\)$/, "")).join(" · ");
  return [
    ["Role", [profile.role, profile.company].filter(Boolean).join(", ")],
    ["Builds", "Document assistants, RAG, voice agents"],
    ["Stack", stack],
    ["Cloud", cloud],
    ["Based in", profile.location],
    ["Education", profile.semester || profile.education]
  ].filter(([, value]) => value);
}

function renderHero(profile, experience, skills) {
  const phoneHref = profile.phone ? profile.phone.replace(/[^+\d]/g, "") : "";
  return `
    <section class="hero" aria-labelledby="hero-title">
      <div class="v3-container hero-grid">
        <div class="hero-copy">
          <p class="hero-status hero-in" style="--d:0">
            ${profile.availability ? `<span class="status-dot" aria-hidden="true"></span><span>${escapeHtml(profile.availability)}</span>` : ""}
          </p>
          <h1 id="hero-title" class="hero-title">
            <span class="hero-name hero-in" style="--d:1">${escapeHtml(profile.name || "Mohammad Sameer")}<span class="sr-only">: </span></span>
            <span class="hero-line">${maskedWords(profile.headline || DEFAULT_HEADLINE)}</span>
          </h1>
          <p class="hero-lede hero-in" style="--d:5">${escapeHtml(profile.summary || "")}</p>
          <div class="hero-ctas hero-in" style="--d:6">
            ${profile.email ? `<a class="v3-btn v3-btn-primary" href="mailto:${escapeHtml(profile.email)}" data-magnetic>Email me <span aria-hidden="true">→</span></a>` : ""}
            <a class="v3-btn v3-btn-glass" href="${escapeHtml(profile.resumeUrl || "/assets/mohammad-sameer-resume.pdf")}" download data-magnetic>Download résumé</a>
            ${profile.phone ? `<a class="text-link" href="tel:${escapeHtml(phoneHref)}">or call ${escapeHtml(profile.phone)}</a>` : ""}
          </div>
        </div>
        <aside class="spec hero-in" style="--d:4" aria-label="Spec sheet" data-spotlight>
          <p class="spec-head"><span>Spec sheet</span><span>${escapeHtml(profile.name || "Mohammad Sameer")}</span></p>
          <dl class="spec-rows">
            ${specRows(profile, experience, skills).map(([label, value], i) => `<div style="--r:${i}"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}
            ${profile.availability ? `<div class="spec-available" style="--r:6"><dt>Availability</dt><dd><span class="status-dot" aria-hidden="true"></span>${escapeHtml(profile.availability)}</dd></div>` : ""}
          </dl>
        </aside>
      </div>
    </section>`;
}

/* ── Benchmarks: measured results, with where they were measured ── */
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
        { value: "40/40", label: "Security checks passed" }
      ];
  return `
    <section class="proof" aria-labelledby="proof-title">
      <div class="v3-container">
        <div class="proof-head" data-reveal>
          <h2 id="proof-title" class="proof-title" data-reveal>Benchmarks</h2>
          <p class="proof-note" data-reveal>Measured on the document assistant I build at PrudentBit (internal and CPU benchmarks).</p>
        </div>
        <ul class="proof-list">
          ${metrics.map((metric, i) => `
          <li data-reveal style="--i:${i}">
            <span class="proof-value" data-count>${escapeHtml(resolveMetricValue(metric.value, counts))}</span>
            <span class="proof-label">${escapeHtml(metric.label)}</span>
            <span class="proof-bar" aria-hidden="true" style="--fill:${metricFill(resolveMetricValue(metric.value, counts)).toFixed(3)}"><span></span></span>
          </li>`).join("")}
        </ul>
      </div>
    </section>`;
}

/* ── Selected work: screenshots first, the first project featured ── */
function renderWork(projects) {
  if (!projects?.length) return "";
  return `
    <section class="section" id="work" aria-labelledby="work-title">
      <div class="v3-container">
        ${sectionHead("work-title", "Selected work", "Products I designed, built and shipped. Each links to the live product or its code.")}
        <div class="work-grid">
          ${projects.map((project, i) => {
            // A GitHub link in the live-site slot is a code link.
            const linkIsRepo = isGithub(project.href) && !cleanHref(project.repo);
            const href = linkIsRepo ? "" : cleanHref(project.href);
            const repo = linkIsRepo ? cleanHref(project.href) : cleanHref(project.repo);
            const [name, ...rest] = String(project.title || "").split(":");
            const title = name.trim();
            const subtitle = rest.join(":").trim();
            const meta = [project.type, project.status].filter(Boolean).join(" · ");
            const feature = i === 0;
            // One sentence per card keeps the page scannable; the full story is a click away.
            const summary = leadAndRest(project.summary || "")[0];
            const shot = project.image
              ? `<img src="${escapeHtml(project.image)}" alt="Screenshot of ${escapeHtml(title)}" loading="${i < 2 ? "eager" : "lazy"}" decoding="async" width="1440" height="900">`
              : `<div class="shot-cover" aria-hidden="true"><span>${escapeHtml(title)}</span><small>${repo ? "Code on GitHub" : "Private build"}</small></div>`;
            return `
          <article class="card${feature ? " is-feature" : ""}" data-reveal data-spotlight style="--i:${feature ? 0 : (i - 1) % 2}">
            <figure class="card-shot">
              <span class="card-host" aria-hidden="true">${href ? '<i class="live-dot"></i>' : ""}${escapeHtml(hostOf(href) || hostOf(repo) || "private")}</span>
              ${shot}
            </figure>
            <div class="card-body">
              ${meta ? `<p class="card-meta">${escapeHtml(meta)}</p>` : ""}
              <h3 class="card-title">${escapeHtml(title)}</h3>
              ${subtitle ? `<p class="card-sub">${escapeHtml(subtitle)}</p>` : ""}
              <p class="card-summary">${escapeHtml(summary)}</p>
              ${project.tags?.length ? `<p class="chips">${project.tags.slice(0, feature ? 8 : 5).map((tag) => `<span>${escapeHtml(tag)}</span>`).join("")}</p>` : ""}
              <p class="card-links">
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

/* ── Experience: each point leads with its first sentence ── */
function renderExperience(experience) {
  if (!experience?.length) return "";
  return `
    <section class="section" id="experience" aria-labelledby="experience-title">
      <div class="v3-container">
        ${sectionHead("experience-title", "Experience")}
        <ol class="exp-list">
          ${experience.map((job) => `
          <li class="exp-item">
            <div class="exp-meta" data-reveal>
              <p class="exp-period">${escapeHtml(job.period || "")}</p>
              <h3>${escapeHtml(job.role || "")}</h3>
              <p class="exp-company">${escapeHtml(job.company || "")}${job.location ? `<span>${escapeHtml(job.location)}</span>` : ""}</p>
            </div>
            <div class="exp-detail">
              <ul class="exp-points">
                ${highlightLines(job.highlights).map((line, i) => {
                  const [lead, rest] = leadAndRest(line);
                  return `<li data-reveal style="--i:${i}"><span class="exp-lead">${boldFigures(escapeHtml(lead))}</span>${rest ? ` ${boldFigures(escapeHtml(rest))}` : ""}</li>`;
                }).join("")}
              </ul>
              ${job.tags?.length ? `<p class="chips" data-reveal>${job.tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join("")}</p>` : ""}
            </div>
          </li>`).join("")}
        </ol>
      </div>
    </section>`;
}

/* ── Background: education, leadership, certifications as cards ── */
const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

function parseMonth(text) {
  const match = String(text || "").match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{4})/);
  if (!match || !(match[1].toLowerCase() in MONTHS)) return null;
  return Number(match[2]) * 12 + MONTHS[match[1].toLowerCase()];
}

/** How far through a "Aug 2023 – May 2027" period today is, by month. */
export function periodProgress(period, now = new Date()) {
  const [from, to] = String(period || "").split(/\s+[–—-]\s+/);
  const start = parseMonth(from);
  const end = parseMonth(to);
  if (start === null || end === null || end <= start) return null;
  const current = now.getFullYear() * 12 + now.getMonth();
  return Math.min(1, Math.max(0, (current - start) / (end - start)));
}

function monogram(text) {
  return String(text || "")
    .split(/[\s&,.]+/)
    .filter((word) => /^[A-Za-z]/.test(word))
    .map((word) => (/^[A-Z]{2,4}$/.test(word) ? word : word[0].toUpperCase()))
    .join("")
    .slice(0, 3);
}

function renderEducation(education) {
  if (!education?.length) return "";
  const [main, ...rest] = education;
  const progress = periodProgress(main.period);
  const grade = String(main.grade || "").match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+)/);
  const [from = "", to = ""] = String(main.period || "").split(/\s+[–—-]\s+/);
  return `
          <article class="bg-card edu-card" data-reveal data-spotlight>
            <p class="bg-kind">Education</p>
            <div class="edu-main">
              <div>
                <h3>${escapeHtml(main.school || "")}</h3>
                <p class="edu-degree">${escapeHtml(main.degree || "")}</p>
                ${main.location ? `<p class="bg-muted">${escapeHtml(main.location)}</p>` : ""}
              </div>
              ${grade ? `<p class="edu-grade"><span data-count>${escapeHtml(grade[1])}</span><small>/ ${escapeHtml(grade[2])} CGPA</small></p>` : ""}
            </div>
            ${main.period ? `
            <div class="edu-timeline"${progress === null ? "" : ` style="--done:${progress.toFixed(2)}"`}>
              <span class="edu-bar" aria-hidden="true"><span></span></span>
              <p class="edu-dates"><span>${escapeHtml(from)}</span><span>${escapeHtml(to)}</span></p>
            </div>` : ""}
            ${rest.map((e) => `
            <div class="edu-more">
              <h4>${escapeHtml(e.degree || "")}</h4>
              <p class="bg-muted">${escapeHtml([e.school, e.location].filter(Boolean).join(" · "))}${e.period ? ` · ${escapeHtml(e.period)}` : ""}</p>
            </div>`).join("")}
          </article>`;
}

function renderLeadership(responsibilities) {
  if (!responsibilities?.length) return "";
  return `
          <div class="lead-grid">
            ${responsibilities.map((r, i) => {
              const [role, ...org] = String(r.title || "").split(/,\s+|\s+of\s+|\s+under\s+/);
              const where = org.join(", ");
              return `
            <article class="bg-card lead-card" data-reveal data-spotlight style="--i:${i % 2}">
              <p class="bg-kind">${escapeHtml(r.period || "Leadership")}</p>
              <h3>${escapeHtml(role)}</h3>
              ${where ? `<p class="lead-org">${escapeHtml(where)}</p>` : ""}
              ${summaryLines(r.summary).map((line) => `<p class="bg-muted">${boldFigures(escapeHtml(line))}</p>`).join("")}
            </article>`;
            }).join("")}
          </div>`;
}

function renderCertificates(certificates) {
  if (!certificates?.length) return "";
  const year = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value || "") : String(date.getFullYear());
  };
  return `
          <div class="cert-row">
            ${certificates.map((c, i) => `
            <article class="bg-card cert-card" data-reveal data-spotlight style="--i:${i}">
              <span class="cert-mark" aria-hidden="true">${escapeHtml(monogram(c.issuer || c.title))}</span>
              <div>
                <h3>${escapeHtml(c.title || "")}</h3>
                <p class="bg-muted">${escapeHtml([c.issuer, year(c.issuedAt)].filter(Boolean).join(" · "))}</p>
                ${cleanHref(c.verificationUrl) ? `<a class="arrow-link" href="${escapeHtml(c.verificationUrl)}" target="_blank" rel="noreferrer">Verify <span aria-hidden="true">↗</span></a>` : ""}
              </div>
            </article>`).join("")}
            <a class="bg-card cert-all" href="/certificates/" data-reveal style="--i:${certificates.length}">All certificates <span aria-hidden="true">→</span></a>
          </div>`;
}

function renderBackground(education, responsibilities, certificates) {
  if (!education?.length && !responsibilities?.length && !certificates?.length) return "";
  return `
    <section class="section" id="background" aria-labelledby="background-title">
      <div class="v3-container">
        ${sectionHead("background-title", "Background", "Where I studied, the communities I help run, and what I'm certified in.")}
        <div class="bg-layout">
          ${renderEducation(education)}
          ${renderLeadership(responsibilities)}
        </div>
        ${renderCertificates(certificates)}
      </div>
    </section>`;
}

/* ── Toolkit ── */
function renderSkills(skills) {
  if (!skills?.length) return "";
  const band = skills.flatMap((group) => group.items || []).map((item) => item.replace(/\s*\(.*\)$/, ""));
  return `
    <section class="section" id="skills" aria-labelledby="skills-title">
      <div class="skills-band" aria-hidden="true">
        <div class="skills-track">${[...band, ...band].map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>
      </div>
      <div class="v3-container">
        ${sectionHead("skills-title", "Toolkit")}
        <div class="skills-grid">
          ${skills.map((group, i) => `
          <div class="skill-group" data-reveal style="--i:${i % 3}">
            <h3>${escapeHtml(group.group || group.category || "Skills")}</h3>
            <p class="chips">${(group.items || []).map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</p>
          </div>`).join("")}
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
      <div class="v3-container">
        <header class="section-head">
          <h2 id="github-title" data-reveal>Recently on GitHub</h2>
          <p class="section-note" data-reveal style="--i:1">Pulled live, latest push first. <a class="arrow-link" href="${escapeHtml(profileUrl)}" target="_blank" rel="noreferrer">All repositories <span aria-hidden="true">↗</span></a></p>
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
        ${sectionHead("answers-title", "Quick answers", "For recruiters skimming before a call.")}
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
    ${renderHero(profile, content.experience, content.skills)}
    ${renderProof(profile, content.projects, content.certificates)}
    ${renderWork(content.projects)}
    ${renderExperience(content.experience)}
    ${renderBackground(content.education, content.responsibilities, content.certificates)}
    ${renderSkills(content.skills)}
    ${renderMiniProjects(content.miniProjects)}
    ${renderGithub(profile)}
    ${renderAnswers(profile, content.skills)}
  `;
}
