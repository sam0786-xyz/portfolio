import { supabaseFetch, hydrateSupabaseConfig } from "./supabase-client.js";

// v2: accounts live in Supabase (supabase/focus-accounts.sql) and the browser
// only keeps a login token. v1 stored the whole "account" in localStorage,
// so clearing site data deleted it.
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
 * Call a Focus OS RPC. Always hydrates the Supabase config first: the focus
 * page used to skip this, so on a fresh browser registration silently stayed
 * local-only.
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

function describeError(error) {
  if (error instanceof FocusSessionExpiredError) return ERROR_MESSAGES.FOCUS_SESSION_EXPIRED;
  if (error?.detail && ERROR_MESSAGES[error.detail]) return ERROR_MESSAGES[error.detail];
  if (error?.status === 404) return "Focus OS accounts aren't set up on the server yet. Please try again later.";
  return "Couldn't reach the server. Check your connection and try again.";
}

async function authenticate(fn, body) {
  try {
    const rows = await focusRpc(fn, body);
    const user = Array.isArray(rows) ? rows[0] : rows;
    if (!user?.token) return { error: describeError(null) };
    const auth = { name: user.name, email: user.email, token: user.token };
    saveAuth(auth);
    return { user: auth };
  } catch (error) {
    return { error: describeError(error) };
  }
}

export function registerFocusUser(name, email, password) {
  return authenticate("focus_register", {
    p_name: name.trim(),
    p_email: email.trim().toLowerCase(),
    p_password: password
  });
}

export function loginFocusUser(email, password) {
  return authenticate("focus_login", {
    p_email: email.trim().toLowerCase(),
    p_password: password
  });
}

export async function signOutFocus() {
  const auth = checkFocusAuth();
  clearFocusAuth();
  if (auth?.token) {
    try { await focusRpc("focus_logout", { p_token: auth.token }); } catch {}
  }
}

const inputStyle = "width: 100%; padding: 1rem; background: rgba(255,255,255,0.05); border: 1px solid var(--glass-border); border-radius: 12px; color: #fff; font-family: inherit;";
const labelStyle = "display: block; margin-bottom: 0.5rem; color: var(--text-muted);";

/**
 * Render the Focus OS authentication gate UI.
 */
export function renderAuthGate(container, onSuccess, notice = "") {
  container.innerHTML = `
    <div class="v3-container v3-section reveal-up" style="min-height: 80vh; display: flex; align-items: center; justify-content: center;">
      <div style="background: var(--glass-bg); border: 1px solid var(--glass-border); padding: 4rem; border-radius: 24px; max-width: 500px; width: 100%;">
        <span class="eyebrow" style="text-align: center; display: block; margin-bottom: 1rem;">Private Tool</span>
        <h1 style="text-align: center; margin-bottom: 1rem; font-size: 2.5rem;">Focus OS</h1>
        <p class="lede" style="text-align: center; margin-bottom: 3rem;">A productivity layer for deep work and session tracking.</p>

        <!-- Login Card -->
        <div id="auth-login-card">
          <form data-login-form style="display: flex; flex-direction: column; gap: 1.5rem;">
            <div>
              <label style="${labelStyle}">Email Address</label>
              <input name="email" type="email" required placeholder="name@example.com" autocomplete="email" style="${inputStyle}">
            </div>
            <div>
              <label style="${labelStyle}">Password</label>
              <input name="password" type="password" required autocomplete="current-password" style="${inputStyle}">
            </div>
            <button class="v3-btn v3-btn-primary" type="submit" style="width: 100%; padding: 1rem;">Sign in</button>
          </form>
          <p data-login-status style="text-align: center; color: var(--accent-1); min-height: 1.5rem; margin: 1rem 0 0; font-size: 0.9rem;"></p>
          <p style="text-align: center; margin-top: 2rem; font-size: 0.9rem; color: var(--text-muted);">
            New here? <button type="button" class="v3-btn" data-show-register style="padding: 0; background: none; border: none; color: var(--accent-1); text-decoration: underline;">Create a profile</button>
          </p>
        </div>

        <!-- Register Card -->
        <div id="auth-register-card" style="display: none;">
          <form data-register-form style="display: flex; flex-direction: column; gap: 1.5rem;">
            <div>
              <label style="${labelStyle}">Display Name</label>
              <input name="name" type="text" placeholder="Your name" autocomplete="name" required maxlength="80" style="${inputStyle}">
            </div>
            <div>
              <label style="${labelStyle}">Email Address</label>
              <input name="email" type="email" required placeholder="name@example.com" autocomplete="email" style="${inputStyle}">
            </div>
            <div>
              <label style="${labelStyle}">Password</label>
              <input name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters" style="${inputStyle}">
            </div>
            <button class="v3-btn v3-btn-primary" type="submit" style="width: 100%; padding: 1rem;">Get Started</button>
          </form>
          <p data-register-status style="text-align: center; color: var(--accent-1); min-height: 1.5rem; margin: 1rem 0 0; font-size: 0.9rem;"></p>
          <p style="text-align: center; margin-top: 2rem; font-size: 0.9rem; color: var(--text-muted);">
            Already have an account? <button type="button" class="v3-btn" data-show-login style="padding: 0; background: none; border: none; color: var(--accent-1); text-decoration: underline;">Sign in</button>
          </p>
        </div>

      </div>
    </div>
  `;

  const loginCard = container.querySelector("#auth-login-card");
  const registerCard = container.querySelector("#auth-register-card");
  const loginStatus = container.querySelector("[data-login-status]");
  const registerStatus = container.querySelector("[data-register-status]");

  if (notice) loginStatus.textContent = notice;

  container.querySelector("[data-show-register]").addEventListener("click", () => {
    loginCard.style.display = "none";
    registerCard.style.display = "block";
  });

  container.querySelector("[data-show-login]").addEventListener("click", () => {
    registerCard.style.display = "none";
    loginCard.style.display = "block";
  });

  const setStatus = (el, text, color) => {
    el.textContent = text;
    el.style.color = color;
  };

  container.querySelector("[data-login-form]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const submit = event.currentTarget.querySelector("[type=submit]");
    submit.disabled = true;
    setStatus(loginStatus, "Checking...", "var(--text-muted)");

    const { user, error } = await loginFocusUser(form.get("email").toString(), form.get("password").toString());
    submit.disabled = false;
    if (error) return setStatus(loginStatus, error, "var(--accent-1)");

    setStatus(loginStatus, `Welcome back, ${user.name}!`, "var(--accent-green)");
    setTimeout(() => onSuccess(user), 600);
  });

  container.querySelector("[data-register-form]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = form.get("name").toString().trim();
    const email = form.get("email").toString().trim();
    const password = form.get("password").toString();
    const submit = event.currentTarget.querySelector("[type=submit]");

    if (!name || !email) return setStatus(registerStatus, "Please fill in all fields.", "var(--accent-1)");
    if (password.length < 8) return setStatus(registerStatus, ERROR_MESSAGES.FOCUS_WEAK_PASSWORD, "var(--accent-1)");

    submit.disabled = true;
    setStatus(registerStatus, "Creating your profile...", "var(--text-muted)");

    const { user, error } = await registerFocusUser(name, email, password);
    submit.disabled = false;
    if (error) return setStatus(registerStatus, error, "var(--accent-1)");

    setStatus(registerStatus, `Welcome, ${user.name}! Redirecting...`, "var(--accent-green)");
    setTimeout(() => onSuccess(user), 800);
  });
}
