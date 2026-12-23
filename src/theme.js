/**
 * Theme control.
 *
 * Public pages (home, writing, certificates) use the light "Spec sheet"
 * theme; the apps (Focus OS, CMS, Studio) stay dark. Each page declares its
 * theme on <html data-theme>, and this keeps that choice instead of forcing
 * one, falling back to dark for any page that does not say.
 */

export function bootTheme() {
  const root = document.documentElement;
  if (root.dataset.theme !== "light") root.dataset.theme = "dark";
}
