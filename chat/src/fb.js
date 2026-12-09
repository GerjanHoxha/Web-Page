// Firebase for the chat app: same project and accounts as the website, loaded from gstatic.
import { firebaseConfig } from '../../src/firebase-config.js';

const SDK = 'https://www.gstatic.com/firebasejs/11.10.0';
export const fb = {};
let app = null;

function loadRecaptcha(key) {
  return new Promise((resolve, reject) => {
    if (window.grecaptcha?.enterprise?.execute) { resolve(); return; }
    const s = document.createElement('script');
    s.src = `https://www.google.com/recaptcha/enterprise.js?render=${encodeURIComponent(key)}`;
    s.async = true;
    s.onload = () => (window.grecaptcha?.enterprise ? resolve() : reject(new Error('reCAPTCHA did not start')));
    s.onerror = () => reject(new Error('reCAPTCHA is blocked'));
    setTimeout(() => reject(new Error('reCAPTCHA took too long')), 8000);
    document.head.appendChild(s);
  });
}

// Local testing only: http://localhost:5174/?emu=1 uses the Firebase emulators instead of the real project.
const EMULATOR = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('emu');

async function startAppCheck() {
  const key = firebaseConfig.recaptchaSiteKey;
  if (!key || EMULATOR) return;
  try {
    if (['localhost', '127.0.0.1'].includes(location.hostname)) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    else await loadRecaptcha(key);
    const ac = await import(/* @vite-ignore */ `${SDK}/firebase-app-check.js`);
    ac.initializeAppCheck(app, { provider: new ac.ReCaptchaEnterpriseProvider(key), isTokenAutoRefreshEnabled: true });
  } catch (error) {
    console.warn('[K500 chat] App Check is off for this visit:', error?.message || error);
  }
}

export const ready = (async () => {
  const [appMod, authMod, dbMod] = await Promise.all([
    import(/* @vite-ignore */ `${SDK}/firebase-app.js`),
    import(/* @vite-ignore */ `${SDK}/firebase-auth.js`),
    import(/* @vite-ignore */ `${SDK}/firebase-database.js`)
  ]);
  app = appMod.initializeApp(firebaseConfig);
  await startAppCheck();
  Object.assign(fb, authMod, dbMod, { app, auth: authMod.getAuth(app), db: dbMod.getDatabase(app) });
  if (EMULATOR) {
    authMod.connectAuthEmulator(fb.auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    dbMod.connectDatabaseEmulator(fb.db, '127.0.0.1', 9000);
  }
  return fb;
})();

export const ref = path => fb.ref(fb.db, path);

// Calls the Worker's /api/chat/* with the player's Firebase ID token.
// A Blob is sent as it is (photos); anything else as JSON.
export async function api(path, body) {
  const user = fb.auth?.currentUser;
  if (!user) throw new Error('Sign in first.');
  const token = await user.getIdToken();
  const raw = body instanceof Blob;
  const res = await fetch(`/api/chat/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': raw ? (body.type || 'application/octet-stream') : 'application/json', Authorization: `Bearer ${token}` },
    body: raw ? body : JSON.stringify(body || {})
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status });
  return data;
}

let configCache = null;
export async function serverConfig() {
  if (configCache) return configCache;
  try {
    const res = await fetch('/api/chat/config');
    configCache = res.ok ? await res.json() : {};
  } catch { configCache = {}; }
  return configCache;
}

export async function messaging() {
  const mod = await import(/* @vite-ignore */ `${SDK}/firebase-messaging.js`);
  if (!(await mod.isSupported())) return null;
  return { ...mod, messaging: mod.getMessaging(app) };
}

export const AUTH_ERRORS = {
  'auth/invalid-email': 'That email address is not valid.',
  'auth/missing-password': 'Type your password.',
  'auth/weak-password': 'Use at least 6 characters for the password.',
  'auth/email-already-in-use': 'There is already an account with this email. Sign in instead.',
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/wrong-password': 'Wrong email or password.',
  'auth/user-not-found': 'Wrong email or password.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/operation-not-allowed': 'Email sign-in is switched off in Firebase.'
};
export const authError = e => AUTH_ERRORS[e?.code] || e?.message || 'Something went wrong.';
