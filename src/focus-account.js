import {
  bindRecoveryCode,
  changeFocusPassword,
  checkFocusAuth,
  createRecoveryCode,
  deleteFocusAccount,
  recoveryCodeHtml
} from "./focus-auth.js";
import { clearFocusCache, flushFocusSaves, getRemoteProfile } from "./focus-store.js";
import { mergeStates, normalizeState } from "./focus-model.js";
import { escapeHtml } from "./render.js";

const EXPORT_FORMAT = "focus-os-export";

/**
 * Account dialog: recovery code, password, export/import, delete.
 * `getState()` returns the current state; `onImport(state)` receives the
 * merged state after an import; `onDeleted()` runs after account deletion.
 */
export function openAccountDialog({ getState, onImport, onDeleted, section = "" }) {
  const auth = checkFocusAuth();
  if (!auth) return;
  document.querySelector("dialog.focus-dialog")?.remove();
  const needsCode = getRemoteProfile()?.needsRecoveryCode;

  const dialog = document.createElement("dialog");
  dialog.className = "focus-dialog";
  dialog.innerHTML = `
    <div class="focus-dialog-head">
      <div>
        <span class="eyebrow">Account</span>
        <h3 style="margin: 0;">${escapeHtml(auth.name)}</h3>
        <span class="mono-text" style="font-size: 0.8rem; color: var(--text-dark);">${escapeHtml(auth.email)}</span>
      </div>
      <button type="button" class="v3-btn v3-btn-glass v3-btn-sm" data-close aria-label="Close">✕</button>
    </div>

    <section class="focus-dialog-section" data-section="recovery">
      <h4>Recovery code ${needsCode ? `<span class="focus-badge">Not set up</span>` : ""}</h4>
      <p>Lets you reset a forgotten password. Creating a new one replaces the old code.</p>
      <form data-recovery-form class="focus-dialog-form">
        <input class="v3-input" name="password" type="password" required placeholder="Current password" autocomplete="current-password">
        <button class="v3-btn v3-btn-glass v3-btn-sm" type="submit">${needsCode ? "Create" : "Create new"} code</button>
      </form>
      <div data-recovery-output></div>
      <p data-status class="focus-dialog-status"></p>
    </section>

    <section class="focus-dialog-section" data-section="password">
      <h4>Change password</h4>
      <p>Your other devices will be signed out.</p>
      <form data-password-form class="focus-dialog-form">
        <input class="v3-input" name="current" type="password" required placeholder="Current password" autocomplete="current-password">
        <input class="v3-input" name="next" type="password" required minlength="8" placeholder="New password (8+ characters)" autocomplete="new-password">
        <button class="v3-btn v3-btn-glass v3-btn-sm" type="submit">Change password</button>
      </form>
      <p data-status class="focus-dialog-status"></p>
    </section>

    <section class="focus-dialog-section" data-section="data">
      <h4>Your data</h4>
      <p>Download everything as a JSON file, or import a file you exported earlier. Importing merges; it never deletes anything you have.</p>
      <div class="focus-dialog-form">
        <button class="v3-btn v3-btn-glass v3-btn-sm" type="button" data-export>Export JSON</button>
        <label class="v3-btn v3-btn-glass v3-btn-sm" style="cursor:pointer;">Import JSON<input type="file" accept="application/json,.json" data-import hidden></label>
      </div>
      <p data-status class="focus-dialog-status"></p>
    </section>

    <section class="focus-dialog-section is-danger" data-section="delete">
      <h4>Delete account</h4>
      <p>Permanently deletes your account, tasks and history from the cloud. Export first if you want a copy.</p>
      <form data-delete-form class="focus-dialog-form">
        <input class="v3-input" name="password" type="password" required placeholder="Current password" autocomplete="current-password">
        <input class="v3-input" name="confirm" required placeholder='Type "DELETE" to confirm' autocomplete="off">
        <button class="v3-btn v3-btn-sm focus-danger-btn" type="submit">Delete my account</button>
      </form>
      <p data-status class="focus-dialog-status"></p>
    </section>
  `;
  document.body.appendChild(dialog);
  dialog.showModal();
  dialog.addEventListener("close", () => dialog.remove());
  dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
  if (section) dialog.querySelector(`[data-section="${section}"]`)?.scrollIntoView({ block: "nearest" });

  const status = (el, text, ok = false) => {
    const node = el.closest(".focus-dialog-section").querySelector("[data-status]");
    node.textContent = text;
    node.style.color = ok ? "var(--accent-green)" : "var(--accent-1)";
  };
  const submitting = (form, run) => form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = form.querySelector("[type=submit]");
    button.disabled = true;
    try { await run(Object.fromEntries(new FormData(form))); } finally { button.disabled = false; }
  });

  const recoveryForm = dialog.querySelector("[data-recovery-form]");
  submitting(recoveryForm, async ({ password }) => {
    const { recoveryCode, error } = await createRecoveryCode(password);
    if (error) return status(recoveryForm, error);
    const profile = getRemoteProfile();
    if (profile) profile.needsRecoveryCode = false;
    recoveryForm.hidden = true;
    const output = dialog.querySelector("[data-recovery-output]");
    output.innerHTML = recoveryCodeHtml(recoveryCode, auth.email);
    bindRecoveryCode(output, () => {
      output.innerHTML = "";
      recoveryForm.hidden = false;
      recoveryForm.reset();
      status(recoveryForm, "Recovery code saved. The old code no longer works.", true);
      document.querySelector("[data-recovery-banner]")?.remove();
    });
  });

  const passwordForm = dialog.querySelector("[data-password-form]");
  submitting(passwordForm, async ({ current, next }) => {
    if (next.length < 8) return status(passwordForm, "Use a password of at least 8 characters.");
    const { error } = await changeFocusPassword(current, next);
    if (error) return status(passwordForm, error);
    passwordForm.reset();
    status(passwordForm, "Password changed. Other devices were signed out.", true);
  });

  dialog.querySelector("[data-export]").addEventListener("click", (event) => {
    const payload = { format: EXPORT_FORMAT, version: 2, exportedAt: new Date().toISOString(), account: { name: auth.name, email: auth.email }, state: getState() };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `focus-os-${new Date().toISOString().slice(0, 10)}.json` });
    a.click();
    URL.revokeObjectURL(url);
    status(event.target, "Export downloaded.", true);
  });

  const importInput = dialog.querySelector("[data-import]");
  importInput.addEventListener("change", async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      // Accept our export format, or a bare state object.
      const incoming = parsed?.format === EXPORT_FORMAT ? parsed.state : parsed;
      if (!incoming || !Array.isArray(incoming.tasks) || !Array.isArray(incoming.sessions)) throw new Error("bad file");
      const before = getState();
      const merged = mergeStates(before, normalizeState(incoming));
      // Keep the current settings; an import brings in tasks and history.
      merged.settings = before.settings;
      merged.settingsUpdatedAt = before.settingsUpdatedAt;
      onImport(merged);
      const added = merged.tasks.length - before.tasks.length;
      const addedSessions = merged.sessions.length - before.sessions.length;
      status(importInput, `Imported: ${added} new tasks, ${addedSessions} new sessions.`, true);
    } catch {
      status(importInput, "That file isn't a Focus OS export.");
    } finally {
      importInput.value = "";
    }
  });

  const deleteForm = dialog.querySelector("[data-delete-form]");
  submitting(deleteForm, async ({ password, confirm }) => {
    if (confirm.trim() !== "DELETE") return status(deleteForm, 'Type "DELETE" to confirm.');
    await flushFocusSaves();
    const { error, email } = await deleteFocusAccount(password);
    if (error) return status(deleteForm, error);
    clearFocusCache(email);
    dialog.close();
    onDeleted(email);
  });
}
