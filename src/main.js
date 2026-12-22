import { bootLoader, dismissLoader } from "./loader.js";
import { bootInteractions } from "./animations.js";
import { getSiteContent, initSiteContent } from "./content-store.js";
import { bootTheme } from "./theme.js";
import { mountShell } from "./render.js";
import { markupHash, renderHomeMarkup } from "./home-view.js";
import { mountGithubRepos } from "./github-repos.js";

const root = document.querySelector("#home-root");

// The motion bundle (GSAP, Lenis, and the 3D field as a lazy chunk) is
// fetched in parallel with the content. If it fails, the page stays a
// complete, readable document.
const motionModule = root
  ? import("./vendor/motion/home.js").catch((error) => {
      console.warn("Motion unavailable:", error.message);
      return null;
    })
  : Promise.resolve(null);
let motion = null;

async function startMotion() {
  const mod = await motionModule;
  if (mod && root) motion = mod.bootHomeMotion(root);
}

// The server already rendered the page with live content: start the motion
// right away instead of waiting for a second content fetch.
const ssrReady = Boolean(root?.dataset.ssrHash);
if (ssrReady) {
  bootInteractions(document);
  startMotion();
}

bootLoader();
await initSiteContent();
bootTheme();

if (root) {
  const markup = renderHomeMarkup(getSiteContent());
  // Only swap the DOM when the content differs from what the server sent
  // (a CMS edit since page load, or a local preview), so nothing re-animates.
  const changed = markupHash(markup) !== root.dataset.ssrHash;
  mountShell("home");
  if (changed) {
    await motionModule;
    motion?.destroy();
    motion = null;
    root.innerHTML = markup;
    root.dataset.ssrHash = markupHash(markup);
  }
  if (changed || !ssrReady) startMotion();
}
bootInteractions(document);
dismissLoader();

// Progressive enhancement: fills the GitHub section if the API responds,
// otherwise the section stays hidden. Never blocks first render.
mountGithubRepos(document);
