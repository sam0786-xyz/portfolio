import { supabaseFetch, hydrateSupabaseConfig } from "./supabase-client.js";
import { escapeHtml } from "./render.js";

// v2: accounts live in Supabase (supabase/focus-accounts.sql + focus-v2.sql)
// and the browser only keeps a login token.
const AUTH_KEY = "sameer-focus-auth-v2";
const LEGACY_AUTH_KEY = "sameer-focus-auth-v1";

const ERROR_MESSAGES = {
  FOCUS_NO_ACCOUNT: "No account found for this email. Create a profile first.",
  FOCUS_BAD_PASSWORD: "Wrong password. Try again.",
  FOCUS_NEEDS_PASSWORD: "This profile was made before passwords existed. Use \"Create a profile\" with the same email to set one; your account is kept.",
  FOCUS_EMAIL_TAKEN: "An account with this email already exists. Sign in instead.",
  FOCUS_BAD_EMAIL: "Enter a valid email address.",
  FOCUS_BAD_NAME: "Enter a display name (up to 80 characters).",
  FOCUS_WEAK_PASSWORD: "Use a password of at least 8 characters.",
  FOCUS_BAD_RECOVERY_CODE: "That email and recovery code don't match.",
  FOCUS_RATE_LIMITED: "Too many attempts. Wait 15 minutes and try again.",
  FOCUS_SESSION_EXPIRED: "Your session expired. Sign in again."
};

export class FocusSessionExpiredError extends Error {}

/**
 * The signed-in Focus OS user ({ name, email, token }) or null.
 */
export function checkFocusAuth() {
  try {
    const data = JSON.parse(localStorage.getItem(AUTH_KEY) || "null");
    if (data && data.email && data.name && data.token) return data;
  } catch {}
  return null;
}

function saveAuth(profile) {
  localStorage.setItem(AUTH_KEY, JSON.stringify(profile));
  localStorage.removeItem(LEGACY_AUTH_KEY);
}

export function clearFocusAuth() {
  localStorage.removeItem(AUTH_KEY);
}

/**
 * Call a Focus OS RPC. Always hydrates the Supabase config first.
 */
export async function focusRpc(fn, body) {
  const config = await hydrateSupabaseConfig();
  if (!config.url || !config.anonKey) {
    throw new Error("Focus OS cloud storage is not configured.");
  }
  try {
    return await supabaseFetch(`rpc/${fn}`, { method: "POST", body: JSON.stringify(body) });
  } catch (error) {
    if (error.detail === "FOCUS_SESSION_EXPIRED") throw new FocusSessionExpiredError(error.detail);
    throw error;
  }
}

export function describeFocusError(errorOrCode) {
  const code = typeof errorOrCode === "string" ? errorOrCode : errorOrCode?.detail;
  if (errorOrCode instanceof FocusSessionExpiredError) return ERROR_MESSAGES.FOCUS_SESSION_EXPIRED;
  if (code && ERROR_MESSAGES[code]) return ERROR_MESSAGES[code];
  if (errorOrCode?.status === 404) return "Focus OS accounts aren't set up on the server yet. Please try again later.";
  return "Couldn't reach the server. Check your connection and try again.";
}

/** Run an RPC that returns jsonb with either a result or { error }. */
async function call(fn, body) {
  try {
    const result = await focusRpc(fn, body);
    if (result?.error) return { error: describeFocusError(result.error), code: result.error };
    return { result };
  } catch (error) {
    return { error: describeFocusError(error), code: error instanceof FocusSessionExpiredError ? "FOCUS_SESSION_EXPIRED" : "" };
  }
}

async function authenticate(fn, body) {
  const { result, error } = await call(fn, body);
  if (error) return { error };
  if (!result?.token) return { error: describeFocusError(null) };
  const user = { name: result.name, email: result.email, token: result.token };
  saveAuth(user);
  return { user, recoveryCode: result.recovery_code || null, needsRecoveryCode: Boolean(result.needs_recovery_code) };
}

export function registerFocusUser(name, email, password) {
  return authenticate("focus_register", { p_name: name.trim(), p_email: email.trim().toLowerCase(), p_password: password });
}

export function loginFocusUser(email, password) {
  return authenticate("focus_login", { p_email: email.trim().toLowerCase(), p_password: password });
}

export function resetFocusPassword(email, recoveryCode, newPassword) {
  return authenticate("focus_reset_password", {
    p_email: email.trim().toLowerCase(),
    p_recovery_code: recoveryCode,
    p_new_password: newPassword
  });
}

export async function createRecoveryCode(password) {
  const auth = checkFocusAuth();
  const { result, error } = await call("focus_new_recovery_code", { p_token: auth?.token, p_password: password });
  return error ? { error } : { recoveryCode: result.recovery_code };
}

/** Changes the password; other devices are signed out, this one stays in. */
export async function changeFocusPassword(currentPassword, newPassword) {
  const auth = checkFocusAuth();
  const { result, error } = await call("focus_change_password", {
    p_token: auth?.token, p_current_password: currentPassword, p_new_password: newPassword
  });
  if (error) return { error };
  saveAuth({ ...auth, token: result.token });
  return { ok: true };
}

export async function deleteFocusAccount(password) {
  const auth = checkFocusAuth();
  const { error } = await call("focus_delete_account", { p_token: auth?.token, p_password: password });
  if (error) return { error };
  clearFocusAuth();
  return { ok: true, email: auth.email };
}

export async function signOutFocus() {
  const auth = checkFocusAuth();
  clearFocusAuth();
  if (auth?.token) {
    try { await focusRpc("focus_logout", { p_token: auth.token }); } catch {}
  }
}

/* ═══ UI ═══ */

const inputStyle = "width: 100%; padding: 1rem; background: rgba(255,255,255,0.05); border: 1px solid var(--glass-border); border-radius: 12px; color: #fff; font-family: inherit;";
const labelStyle = "display: block; margin-bottom: 0.5rem; color: var(--text-muted);";
const linkStyle = "padding: 0; background: none; border: none; color: var(--accent-1); text-decoration: underline;";
const statusStyle = "text-align: center; color: var(--accent-1); min-height: 1.5rem; margin: 1rem 0 0; font-size: 0.9rem;";

function field(label, name, type, extra = "") {
  return `<div><label style="${labelStyle}">${label}</label><input name="${name}" type="${type}" required ${extra} style="${inputStyle}"></div>`;
}

/**
 * Show a recovery code once, with copy/download, and require the user to
 * confirm they saved it before continuing.
 */
export function recoveryCodeHtml(code, email) {
  return `
    <div data-recovery-panel>
      <span class="eyebrow" style="display:block; margin-bottom: 0.75rem;">Save your recovery code</span>
      <p style="color: var(--text-muted); font-size: 0.9rem; margin-bottom: 1rem;">
        If you forget your password, this code is the only way back into your account. It is shown once. Keep it in a password manager or somewhere safe.
      </p>
      <code class="recovery-code" data-recovery-code>${escapeHtml(code)}</code>
      <div style="display:flex; gap: 0.5rem; justify-content:center; margin: 1rem 0;">
        <button type="button" class="v3-btn v3-btn-glass v3-btn-sm" data-copy-code>Copy</button>
        <button type="button" class="v3-btn v3-btn-glass v3-btn-sm" data-download-code>Download</button>
      </div>
      <label style="display:flex; gap: 0.5rem; align-items:center; color: var(--text-muted); font-size: 0.9rem; margin-bottom: 1rem;">
        <input type="checkbox" data-saved-check> I saved my recovery code
      </label>
      <button type="button" class="v3-btn v3-btn-primary" data-recovery-done disabled style="width:100%; padding: 1rem;">Continue</button>
    </div>
    <template data-recovery-meta data-code="${escapeHtml(code)}" data-email="${escapeHtml(email || "")}"></template>`;
}

export function bindRecoveryCode(root, onDone) {
  const meta = root.querySelector("[data-recovery-meta]");
  const code = meta.dataset.code;
  const email = meta.dataset.email;
  const done = root.querySelector("[data-recovery-done]");
  root.querySelector("[data-saved-check]").addEventListener("change", (e) => { done.disabled = !e.target.checked; });
  root.querySelector("[data-copy-code]").addEventListener("click", async (e) => {
    try { await navigator.clipboard.writeText(code); e.target.textContent = "Copied"; } catch { e.target.textContent = "Select and copy"; }
  });
  root.querySelector("[data-download-code]").addEventListener("click", () => {
    const text = `Focus OS recovery code\nAccount: ${email}\nCode: ${code}\n\nUse it on the Focus OS sign-in page under "Forgot password?".\nEach code works once; you'll get a new one after using it.\n`;
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "focus-os-recovery-code.txt" });
    a.click();
    URL.revokeObjectURL(url);
  });
  done.addEventListener("click", onDone);
}

/**
 * Render the Focus OS authentication gate UI.
 */
export function renderAuthGate(container, onSuccess, notice = "") {
  container.innerHTML = `
    <div class="v3-container v3-section reveal-up" style="min-height: 80vh; display: flex; align-items: center; justify-content: center;">
      <div style="background: var(--glass-bg); border: 1px solid var(--glass-border); padding: clamp(2rem, 6vw, 4rem); border-radius: 24px; max-width: 500px; width: 100%;">
        <span class="eyebrow" style="text-align: center; display: block; margin-bottom: 1rem;">Private Tool</span>
        <h1 style="text-align: center; margin-bottom: 1rem; font-size: 2.5rem;">Focus OS</h1>
        <p class="lede" style="text-align: center; margin-bottom: 3rem;">A productivity layer for deep work and session tracking.</p>

        <div data-card="login">
          <form data-login-form style="display: flex; flex-direction: column; gap: 1.5rem;">
            ${field("Email Address", "email", "email", 'placeholder="name@example.com" autocomplete="email"')}
            ${field("Password", "password", "password", 'autocomplete="current-password"')}
            <button class="v3-btn v3-btn-primary" type="submit" style="width: 100%; padding: 1rem;">Sign in</button>
          </form>
          <p data-status style="${statusStyle}"></p>
          <p style="text-align: center; margin-top: 1rem; font-size: 0.9rem;">
            <button type="button" class="v3-btn" data-show="reset" style="${linkStyle}">Forgot password?</button>
          </p>
          <p style="text-align: center; margin-top: 1rem; font-size: 0.9rem; color: var(--text-muted);">
            New here? <button type="button" class="v3-btn" data-show="register" style="${linkStyle}">Create a profile</button>
          </p>
        </div>

        <div data-card="register" hidden>
          <form data-register-form style="display: flex; flex-direction: column; gap: 1.5rem;">
            ${field("Display Name", "name", "text", 'placeholder="Your name" autocomplete="name" maxlength="80"')}
            ${field("Email Address", "email", "email", 'placeholder="name@example.com" autocomplete="email"')}
            ${field("Password", "password", "password", 'minlength="8" autocomplete="new-password" placeholder="At least 8 characters"')}
            <button class="v3-btn v3-btn-primary" type="submit" style="width: 100%; padding: 1rem;">Get Started</button>
          </form>
          <p data-status style="${statusStyle}"></p>
          <p style="text-align: center; margin-top: 2rem; font-size: 0.9rem; color: var(--text-muted);">
            Already have an account? <button type="button" class="v3-btn" data-show="login" style="${linkStyle}">Sign in</button>
          </p>
        </div>

        <div data-card="reset" hidden>
          <p style="color: var(--text-muted); font-size: 0.9rem; margin-bottom: 1.5rem;">Enter the recovery code you saved when you created your account.</p>
          <form data-reset-form style="display: flex; flex-direction: column; gap: 1.5rem;">
            ${field("Email Address", "email", "email", 'placeholder="name@example.com" autocomplete="email"')}
            ${field("Recovery code", "code", "text", 'placeholder="XXXXX-XXXXX-XXXXX-XXXXX" autocomplete="off" spellcheck="false"')}
            ${field("New password", "password", "password", 'minlength="8" autocomplete="new-password" placeholder="At least 8 characters"')}
            <button class="v3-btn v3-btn-primary" type="submit" style="width: 100%; padding: 1rem;">Reset password</button>
          </form>
          <p data-status style="${statusStyle}"></p>
          <p style="text-align: center; margin-top: 2rem; font-size: 0.9rem; color: var(--text-muted);">
            Lost your recovery code too? Without it the account can't be recovered; you can create a new profile with a different email.
            <br><button type="button" class="v3-btn" data-show="login" style="${linkStyle}; margin-top: 0.5rem;">Back to sign in</button>
          </p>
        </div>

        <div data-card="code" hidden></div>
      </div>
    </div>
  `;

  const cards = [...container.querySelectorAll("[data-card]")];
  const show = (name) => cards.forEach((card) => { card.hidden = card.dataset.card !== name; });
  container.querySelectorAll("[data-show]").forEach((btn) => btn.addEventListener("click", () => show(btn.dataset.show)));

  const setStatus = (form, text, color = "var(--accent-1)") => {
    const el = form.closest("[data-card]").querySelector("[data-status]");
    el.textContent = text;
    el.style.color = color;
  };
  if (notice) setStatus(container.querySelector("[data-login-form]"), notice);

  const showCode = (code, user) => {
    const card = container.querySelector('[data-card="code"]');
    card.innerHTML = recoveryCodeHtml(code, user.email);
    bindRecoveryCode(card, () => onSuccess(user));
    show("code");
  };

  const handle = (selector, run) => {
    const form = container.querySelector(selector);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      const submit = form.querySelector("[type=submit]");
      submit.disabled = true;
      setStatus(form, "Working...", "var(--text-muted)");
      try {
        await run(form, data);
      } finally {
        submit.disabled = false;
      }
    });
  };

  handle("[data-login-form]", async (form, data) => {
    const { user, error, needsRecoveryCode } = await loginFocusUser(data.email, data.password);
    if (error) return setStatus(form, error);
    setStatus(form, `Welcome back, ${user.name}!`, "var(--accent-green)");
    // Accounts made before recovery codes existed get one now, while the
    // password is at hand.
    if (needsRecoveryCode) {
      const { recoveryCode } = await createRecoveryCode(data.password);
      if (recoveryCode) return showCode(recoveryCode, user);
    }
    setTimeout(() => onSuccess(user), 500);
  });

  handle("[data-register-form]", async (form, data) => {
    if (!data.name.trim() || !data.email.trim()) return setStatus(form, "Please fill in all fields.");
    if (data.password.length < 8) return setStatus(form, ERROR_MESSAGES.FOCUS_WEAK_PASSWORD);
    const { user, error, recoveryCode } = await registerFocusUser(data.name, data.email, data.password);
    if (error) return setStatus(form, error);
    setStatus(form, `Welcome, ${user.name}!`, "var(--accent-green)");
    if (recoveryCode) return showCode(recoveryCode, user);
    setTimeout(() => onSuccess(user), 500);
  });

  handle("[data-reset-form]", async (form, data) => {
    if (data.password.length < 8) return setStatus(form, ERROR_MESSAGES.FOCUS_WEAK_PASSWORD);
    const { user, error, recoveryCode } = await resetFocusPassword(data.email, data.code, data.password);
    if (error) return setStatus(form, error);
    setStatus(form, "Password changed. Other devices were signed out.", "var(--accent-green)");
    if (recoveryCode) return showCode(recoveryCode, user);
    setTimeout(() => onSuccess(user), 500);
  });
}
