import { getSiteContent } from "./content-store.js";

export const pages = [
  { label: "Home", href: "/", id: "home" },
  { label: "Focus OS", href: "/focus/", id: "focus" },
  { label: "Certificates", href: "/certificates/", id: "certificates" },
  { label: "Blog", href: "/blog/", id: "blog" },
  { label: "LinkedIn", href: "/linkedin/", id: "linkedin" }
];

export function icon(name) {
  const icons = {
    download: "M12 3v10m0 0 4-4m-4 4-4-4M5 17v3h14v-3",
    cms: "M4 6h16M4 12h16M4 18h10",
    focus: "M12 8v4l3 2M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0",
    arrow: "M5 12h14m-6-6 6 6-6 6",
    spark: "M12 2l1.9 6.1L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9L12 2z",
    check: "M20 6L9 17l-5-5",
    tag: "M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82zM7 7h.01",
    mail: "M4 4h16v16H4zM4 7l8 6 8-6",
    phone: "M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.34 1.9.63 2.8a2 2 0 0 1-.45 2.11L8 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.29 1.84.5 2.8.63A2 2 0 0 1 22 16.92z",
    linkedin: "M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6zM2 9h4v12H2zM4 4a2 2 0 1 0 0.01 0",
    github: "M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-6.5.08-1.6-.5-3.13-1.6-4.3.15-1.3.15-2.6-.1-3.7 0 0-1.3-.4-4.3 1.6a14.7 14.7 0 0 0-8 0C3 .1 1.7.5 1.7.5c-.25 1.1-.25 2.4-.1 3.7A6.3 6.3 0 0 0 0 8.5C0 13 3 15 6 15a4.8 4.8 0 0 0-1 3.5V22",
    link: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"
  };
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name] || icons.spark}"></path></svg>`;
}

const skillLogos = {
  "generative ai": "https://cdn.simpleicons.org/googlegemini/52c7b8",
  "rag": "https://cdn.simpleicons.org/readthedocs/52c7b8",
  "langchain": "https://cdn.simpleicons.org/langchain/52c7b8",
  "gemini llms": "https://cdn.simpleicons.org/googlegemini/52c7b8",
  "scikit-learn": "https://cdn.simpleicons.org/scikitlearn/52c7b8",
  "tensorflow": "https://cdn.simpleicons.org/tensorflow/52c7b8",
  "python": "https://cdn.simpleicons.org/python/52c7b8",
  "c++": "https://cdn.simpleicons.org/cplusplus/52c7b8",
  "java": "https://cdn.simpleicons.org/openjdk/52c7b8",
  "sql": "https://cdn.simpleicons.org/postgresql/52c7b8",
  "fastapi": "https://cdn.simpleicons.org/fastapi/52c7b8",
  "jwt authentication": "https://cdn.simpleicons.org/jsonwebtokens/52c7b8",
  "gcp": "https://cdn.simpleicons.org/googlecloud/52c7b8",
  "qdrant": "https://cdn.simpleicons.org/qdrant/52c7b8",
  "elevenlabs": "https://cdn.simpleicons.org/elevenlabs/52c7b8",
  "next.js": "https://cdn.simpleicons.org/nextdotjs/52c7b8",
  "typescript": "https://cdn.simpleicons.org/typescript/52c7b8",
  "tailwind css": "https://cdn.simpleicons.org/tailwindcss/52c7b8",
  "framer motion": "https://cdn.simpleicons.org/framer/52c7b8",
  "supabase": "https://cdn.simpleicons.org/supabase/52c7b8",
  "resend": "https://cdn.simpleicons.org/resend/52c7b8",
  "gmail api": "https://cdn.simpleicons.org/gmail/52c7b8",
  "gemini 2.5 flash": "https://cdn.simpleicons.org/googlegemini/52c7b8",
  "gemini": "https://cdn.simpleicons.org/googlegemini/52c7b8",
  "pydub": "https://cdn.simpleicons.org/python/52c7b8",
  "cloud firestore": "https://cdn.simpleicons.org/firebase/52c7b8",
  "astral uv": "https://cdn.simpleicons.org/python/52c7b8",
  "apple shortcuts": "https://cdn.simpleicons.org/apple/52c7b8",
  "javascript": "https://cdn.simpleicons.org/javascript/52c7b8",
  "langgraph": "https://cdn.simpleicons.org/langgraph/52c7b8",
  "ai agents": "https://cdn.simpleicons.org/langgraph/52c7b8",
  "tool calling": "https://cdn.simpleicons.org/langgraph/52c7b8",
  "litellm": "https://cdn.simpleicons.org/python/52c7b8",
  "llm evaluation": "https://cdn.simpleicons.org/googlegemini/52c7b8",
  "pytorch": "https://cdn.simpleicons.org/pytorch/52c7b8",
  "opencv": "https://cdn.simpleicons.org/opencv/52c7b8",
  "pydantic": "https://cdn.simpleicons.org/pydantic/52c7b8",
  "jwt": "https://cdn.simpleicons.org/jsonwebtokens/52c7b8",
  "react": "https://cdn.simpleicons.org/react/52c7b8",
  "postgresql": "https://cdn.simpleicons.org/postgresql/52c7b8",
  "pgvector": "https://cdn.simpleicons.org/postgresql/52c7b8",
  "redis": "https://cdn.simpleicons.org/redis/52c7b8",
  "firestore": "https://cdn.simpleicons.org/firebase/52c7b8",
  "cloud run": "https://cdn.simpleicons.org/googlecloud/52c7b8",
  "pub/sub": "https://cdn.simpleicons.org/googlepubsub/52c7b8",
  "docker": "https://cdn.simpleicons.org/docker/52c7b8",
  "github actions": "https://cdn.simpleicons.org/githubactions/52c7b8",
  "prometheus": "https://cdn.simpleicons.org/prometheus/52c7b8",
  "sentry": "https://cdn.simpleicons.org/sentry/52c7b8",
  "nextauth.js": "https://cdn.simpleicons.org/nextdotjs/52c7b8",
  "pytest": "https://cdn.simpleicons.org/pytest/52c7b8"
};

export function skillIcon(name) {
  const key = (typeof name === "string" && name) ? name.toLowerCase() : "";
  const url = skillLogos[key];
  // Unknown skills previously fell back to the Gemini logo, mislabeling every
  // unmapped tag. Show a neutral spark glyph instead so the icon never lies.
  if (!url) {
    return `<svg class="skill-svg skill-svg-generic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l1.9 6.1L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9L12 2z" fill="currentColor"/></svg>`;
  }
  return `<img class="skill-svg" src="${url}" alt="" loading="lazy">`;
}

/**
 * Return a small inline logo for a project tech tag.
 */
export function techTagLogo(tag) {
  const key = (typeof tag === "string" && tag) ? tag.toLowerCase() : "";
  const url = skillLogos[key];
  if (!url) return "";
  return `<img class="tech-tag-logo" src="${url}" alt="" loading="lazy">`;
}

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function formatDate(value) {
  return new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }).format(new Date(value));
}

/* ── Site chrome ──
   One header and one footer, rendered by the server for the home page (so it
   is crawlable and needs no JavaScript) and by mountShell everywhere else. */
export const navItems = [
  { label: "Work", href: "/#work", id: "work" },
  { label: "Experience", href: "/#experience", id: "experience" },
  { label: "Writing", href: "/blog/", id: "blog" },
  { label: "Certificates", href: "/certificates/", id: "certificates" },
  { label: "Focus OS", href: "/focus/", id: "focus" }
];

function navLinks(active, className) {
  return navItems
    .map((item) => `<a class="${className}" href="${item.href}"${item.id === active ? ' aria-current="page"' : ""}>${escapeHtml(item.label)}</a>`)
    .join("");
}

export function renderSiteHeader(active = "home", profile = {}) {
  const resume = profile.resumeUrl || "/assets/mohammad-sameer-resume.pdf";
  return `
      <div class="nav-bar">
        <a class="nav-brand" href="/" aria-label="${escapeHtml(profile.name || "Mohammad Sameer")}, home">
          <span class="nav-mark" aria-hidden="true">MS</span>
          <span class="nav-name">${escapeHtml(profile.name || "Mohammad Sameer")}</span>
        </a>
        <nav class="nav-links" aria-label="Primary">${navLinks(active, "nav-link")}</nav>
        <div class="nav-actions">
          ${profile.availability ? `<span class="nav-status"><span class="status-dot" aria-hidden="true"></span>${escapeHtml(profile.availability)}</span>` : ""}
          <a class="v3-btn v3-btn-primary v3-btn-sm" href="${escapeHtml(resume)}" download>Résumé</a>
          <details class="nav-menu">
            <summary aria-label="Menu"><span></span><span></span></summary>
            <nav class="nav-sheet" aria-label="Primary">${navLinks(active, "nav-sheet-link")}</nav>
          </details>
        </div>
      </div>`;
}

export function renderSiteFooter(profile = {}) {
  const year = new Date().getFullYear();
  const phoneHref = profile.phone ? profile.phone.replace(/[^+\d]/g, "") : "";
  const socials = (profile.socials || []).filter((link) => link?.href && !/^mailto:/i.test(link.href));
  const external = (href) => (href.startsWith("http") ? ' target="_blank" rel="noreferrer"' : "");
  return `
      <div class="v3-container site-footer-inner">
        <section class="footer-cta" id="contact" aria-labelledby="contact-title">
          <p class="kicker">${profile.availability ? `<span class="status-dot" aria-hidden="true"></span>${escapeHtml(profile.availability)}` : "Contact"}</p>
          <h2 id="contact-title" class="footer-title" data-reveal>Have a hard AI problem? <em>Let’s talk.</em></h2>
          ${profile.email ? `
          <div class="footer-email-row" data-reveal style="--i:1">
            <a class="footer-email" href="mailto:${escapeHtml(profile.email)}">${escapeHtml(profile.email)}</a>
            <button class="copy-btn" type="button" data-copy="${escapeHtml(profile.email)}">Copy</button>
          </div>` : ""}
          <div class="footer-actions" data-reveal style="--i:2">
            ${profile.phone ? `<a class="v3-btn v3-btn-glass" href="tel:${escapeHtml(phoneHref)}">Call ${escapeHtml(profile.phone)}</a>` : ""}
            <a class="v3-btn v3-btn-glass" href="${escapeHtml(profile.resumeUrl || "/assets/mohammad-sameer-resume.pdf")}" download>Download résumé</a>
          </div>
        </section>
        <div class="footer-grid">
          <div class="footer-brand">
            <strong>${escapeHtml(profile.name || "Mohammad Sameer")}</strong>
            <p>${escapeHtml([profile.role, profile.company && `at ${profile.company}`].filter(Boolean).join(" "))}${profile.location ? ` · ${escapeHtml(profile.location)}` : ""}</p>
          </div>
          <nav class="footer-col" aria-label="Pages">
            <span class="footer-label">Pages</span>
            <a href="/">Home</a>
            ${navItems.map((item) => `<a href="${item.href}">${escapeHtml(item.label)}</a>`).join("")}
            <a href="/linkedin/">LinkedIn posts</a>
          </nav>
          <div class="footer-col">
            <span class="footer-label">Elsewhere</span>
            ${socials.map((link) => `<a href="${escapeHtml(link.href)}"${external(link.href)}>${escapeHtml(link.label)}</a>`).join("")}
          </div>
        </div>
        <div class="footer-bottom">
          <span>© ${year} ${escapeHtml(profile.name || "Mohammad Sameer")}</span>
          <span class="footer-credits">Motion by <a href="https://gsap.com" target="_blank" rel="noreferrer">GSAP</a>, <a href="https://lenis.darkroom.engineering" target="_blank" rel="noreferrer">Lenis</a> and <a href="https://threejs.org" target="_blank" rel="noreferrer">Three.js</a></span>
          <a href="#top" class="back-to-top">Back to top ↑</a>
        </div>
      </div>`;
}

export function mountShell(active = "home") {
  const { profile } = getSiteContent();
  const header = document.querySelector("[data-site-header]");
  const footer = document.querySelector("[data-site-footer]");
  if (header) header.innerHTML = renderSiteHeader(active, profile);
  if (footer) footer.innerHTML = renderSiteFooter(profile);
  if (!document.getElementById("top")) document.body.id = document.body.id || "top";

  // Close the mobile menu after choosing a link (same-page anchors don't reload).
  header?.querySelectorAll(".nav-sheet-link").forEach((link) => {
    link.addEventListener("click", () => link.closest("details")?.removeAttribute("open"));
  });

  footer?.querySelectorAll("[data-copy]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
        button.textContent = "Copied";
      } catch {
        button.textContent = "Press ⌘C";
      }
      window.setTimeout(() => { button.textContent = "Copy"; }, 1800);
    });
  });
}

export function renderPills(items) {
  return items.map((item) => `<span class="v3-tag">${escapeHtml(item)}</span>`).join("");
}

export function renderContactLinks() {
  const { profile } = getSiteContent();
  return profile.socials
    .map(
      (link) => `
        <a class="v3-btn v3-btn-glass" href="${link.href}" ${link.href.startsWith("http") ? 'target="_blank" rel="noreferrer"' : ""}>
          <span>${link.label}</span>
          <span aria-hidden="true" style="margin-left: 0.5rem; font-family: var(--font-mono); color: var(--accent-1);">-&gt;</span>
        </a>
      `
    )
    .join("");
}

export function renderCertificateCard(certificate) {
  const hasLink = Boolean(certificate.verificationUrl);
  return `
    <a href="${hasLink ? certificate.verificationUrl : "#"}" class="v3-minimal-row reveal-up" ${hasLink ? 'target="_blank" rel="noreferrer"' : 'aria-disabled="true"'}>
      <div>
        <h3 class="v3-row-title">${escapeHtml(certificate.title)}</h3>
        <span class="v3-row-meta">${escapeHtml(certificate.issuer)} · ${formatDate(certificate.issuedAt)}</span>
      </div>
      <div class="v3-tags">
        ${(certificate.skills || []).map(t => `<span class="v3-tag">${escapeHtml(t)}</span>`).join("")}
      </div>
    </a>
  `;
}

export function renderCertificates(featuredOnly = false) {
  const { certificates } = getSiteContent();
  const list = featuredOnly ? certificates.filter((certificate) => certificate.featured) : certificates;
  return list.map(renderCertificateCard).join("");
}

export function renderBlogCard(post) {
  const dateStr = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(post.date));
  return `
    <a href="/blog/${post.slug}/" class="v3-minimal-row reveal-up">
      <div>
        <h3 class="v3-row-title">${escapeHtml(post.title)}</h3>
        <span class="v3-row-meta">${dateStr} · ${post.readingTime}</span>
      </div>
      <div class="v3-tags">
        ${(post.tags || []).map(t => `<span class="v3-tag">${escapeHtml(t)}</span>`).join("")}
      </div>
    </a>
  `;
}

export function renderBlogCards() {
  const { blogPosts } = getSiteContent();
  return blogPosts.filter(p => p.published !== false).map(renderBlogCard).join("");
}

export function sanitizeLinkedInEmbed(embedHtml) {
  if (!embedHtml) return "";
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(embedHtml, "text/html");
    const iframe = doc.querySelector("iframe");
    if (!iframe) return "";

    if (doc.body.children.length !== 1 || doc.body.firstElementChild !== iframe) {
      return "";
    }

    const src = iframe.getAttribute("src") || "";
    const isTrustedLinkedIn = /^https:\/\/(www\.)?linkedin\.com\/embed\/feed\/update\/urn:li:(share|ugcPost|activity):\d+\/?(?:\?.*)?$/.test(src);
    if (!isTrustedLinkedIn) return "";

    const width = iframe.getAttribute("width") || "504";
    const height = iframe.getAttribute("height") || "1000";
    const frameborder = iframe.getAttribute("frameborder") || "0";
    const allowfullscreen = iframe.hasAttribute("allowfullscreen") ? "allowfullscreen" : "";
    const title = iframe.getAttribute("title") || "Embedded post";

    return `<iframe src="${escapeHtml(src)}" width="${escapeHtml(width)}" height="${escapeHtml(height)}" frameborder="${escapeHtml(frameborder)}" ${allowfullscreen ? "allowfullscreen" : ""} title="${escapeHtml(title)}"></iframe>`;
  } catch (e) {
    return "";
  }
}

export function renderLinkedInCard(post, options = {}) {
  if (post.embedHtml) {
    return `
      <div class="reveal-up" style="display: flex; justify-content: center; margin-bottom: var(--space-4);">
        ${post.embedHtml}
      </div>
    `;
  }

  const dateStr = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(post.publishedAt));
  return `
    <a href="${post.url}" class="v3-minimal-row reveal-up" target="_blank" rel="noreferrer">
      <div>
        <h3 class="v3-row-title">${escapeHtml(post.title)}</h3>
        <span class="v3-row-meta">LinkedIn · ${dateStr}</span>
      </div>
      <div class="v3-tags">
        ${(post.tags || []).map(t => `<span class="v3-tag">${escapeHtml(t)}</span>`).join("")}
      </div>
    </a>
  `;
}

export function renderLinkedInCards(featuredOnly = false, options = {}) {
  const { linkedinPosts } = getSiteContent();
  const posts = featuredOnly ? linkedinPosts.filter((post) => post.featured) : linkedinPosts;
  if (!posts.length) {
    return `<article class="empty-state" data-animate="fade-up"><h3>No LinkedIn posts yet</h3><p>Add public LinkedIn post links.</p></article>`;
  }
  return posts.map((post) => renderLinkedInCard(post, options)).join("");
}

export function getPostFromLocation() {
  const { blogPosts } = getSiteContent();
  if (!blogPosts.length) {
    return {
      slug: "empty",
      title: "No posts yet",
      excerpt: "Add a published blog post.",
      date: new Date().toISOString().slice(0, 10),
      tags: ["Draft"],
      cover: "/assets/neural-console.png",
      readingTime: "1 min read",
      body: "<p>Add a post to publish writing here.</p>"
    };
  }
  const parts = window.location.pathname.split("/").filter(Boolean);
  const slug = parts.at(-1) || blogPosts[0].slug;
  return blogPosts.find((post) => post.slug === slug) || blogPosts[0];
}
