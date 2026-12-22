import { bootLoader, dismissLoader } from "./loader.js";
import { bootInteractions } from "./animations.js";
import { getSiteContent, initSiteContent } from "./content-store.js";
import { bootTheme } from "./theme.js";
import { mountShell } from "./render.js";
import { markupHash, renderHomeMarkup } from "./home-view.js";
import { mountGithubRepos } from "./github-repos.js";

const root = document.querySelector("#home-root");

// The server already rendered the page with live content: start the motion
// right away instead of waiting for a second content fetch.
if (root?.dataset.ssrHash) bootInteractions(document);

bootLoader();
await initSiteContent();
bootTheme();

if (root) {
  const markup = renderHomeMarkup(getSiteContent());
  // Only swap the DOM when the content differs from what the server sent
  // (a CMS edit since page load, or a local preview), so nothing re-animates.
  if (markupHash(markup) !== root.dataset.ssrHash) {
    mountShell("home");
    root.innerHTML = markup;
    root.dataset.ssrHash = markupHash(markup);
  } else {
    mountShell("home");
  }
}
bootInteractions(document);
dismissLoader();

// Progressive enhancement: fills the GitHub section if the API responds,
// otherwise the section stays hidden. Never blocks first render.
mountGithubRepos(document);
