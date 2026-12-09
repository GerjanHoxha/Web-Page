// Google / Firebase helpers for the Worker, using only Web Crypto (no Node libraries).
// - verifyIdToken: checks a Firebase Auth ID token sent by the chat app.
// - accessToken: signs in as the Firebase service account (secret FIREBASE_SERVICE_ACCOUNT)
//   to read and write the Realtime Database and to send push notifications through FCM.

const enc = new TextEncoder();

export const b64url = bytes => {
  let s = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const b64urlDecode = str => {
  const s = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

export function serviceAccount(env) {
  if (!env.FIREBASE_SERVICE_ACCOUNT) return null;
  if (!serviceAccount.cache) {
    try { serviceAccount.cache = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT); }
    catch { return null; }
  }
  return serviceAccount.cache;
}

export const projectId = env => env.FIREBASE_PROJECT_ID || serviceAccount(env)?.project_id;

// ---- Firebase ID tokens ----
const JWK_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let jwks = { keys: null, exp: 0 };

async function signingKeys() {
  if (jwks.keys && jwks.exp > Date.now()) return jwks.keys;
  const res = await fetch(JWK_URL);
  if (!res.ok) throw new Error('Could not load Google keys');
  const body = await res.json();
  const maxAge = Number((res.headers.get('cache-control') || '').match(/max-age=(\d+)/)?.[1] || 3600);
  jwks = { keys: body.keys, exp: Date.now() + maxAge * 1000 };
  return jwks.keys;
}

// Returns { uid, name, provider } for a valid, non-anonymous Firebase user, or throws.
export async function verifyIdToken(token, env) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new HttpError(401, 'Sign in first.');
  const header = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[0])));
  const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[1])));
  const pid = projectId(env);
  const nowS = Math.floor(Date.now() / 1000);
  if (header.alg !== 'RS256') throw new HttpError(401, 'Bad token.');
  if (payload.aud !== pid || payload.iss !== `https://securetoken.google.com/${pid}`) throw new HttpError(401, 'Bad token.');
  if (!payload.sub || payload.exp < nowS - 30 || payload.iat > nowS + 300) throw new HttpError(401, 'Your sign-in expired. Reopen the app.');
  const jwk = (await signingKeys()).find(k => k.kid === header.kid);
  if (!jwk) throw new HttpError(401, 'Bad token.');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlDecode(parts[2]), enc.encode(`${parts[0]}.${parts[1]}`));
  if (!ok) throw new HttpError(401, 'Bad token.');
  const provider = payload.firebase?.sign_in_provider;
  if (provider === 'anonymous') throw new HttpError(401, 'Sign in with your Kingdom 500 account.');
  return { uid: payload.sub, name: payload.name || '', provider };
}

// ---- Service account access token ----
const SCOPES = [
  'https://www.googleapis.com/auth/firebase.database',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/firebase.messaging'
].join(' ');
let cachedToken = { value: null, exp: 0 };

function pemToBytes(pem) {
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function accessToken(env) {
  if (cachedToken.value && cachedToken.exp > Date.now() + 60000) return cachedToken.value;
  const sa = serviceAccount(env);
  if (!sa?.private_key || !sa?.client_email) throw new HttpError(503, 'The server is not set up yet (FIREBASE_SERVICE_ACCOUNT).');
  const nowS = Math.floor(Date.now() / 1000);
  const head = b64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = b64url(enc.encode(JSON.stringify({
    iss: sa.client_email, scope: SCOPES, aud: 'https://oauth2.googleapis.com/token', iat: nowS, exp: nowS + 3600
  })));
  const key = await crypto.subtle.importKey('pkcs8', pemToBytes(sa.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(`${head}.${claims}`));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claims}.${b64url(sig)}` })
  });
  if (!res.ok) throw new HttpError(503, 'The server could not sign in to Firebase.');
  const body = await res.json();
  cachedToken = { value: body.access_token, exp: Date.now() + (body.expires_in || 3600) * 1000 };
  return cachedToken.value;
}

// ---- Realtime Database over REST (as the service account, so rules don't apply) ----
export function database(env) {
  const base = (env.FIREBASE_DB_URL || '').replace(/\/$/, '');
  const call = async (method, path, { query = {}, body } = {}) => {
    const token = await accessToken(env);
    const params = new URLSearchParams({ access_token: token });
    for (const [k, v] of Object.entries(query)) params.set(k, JSON.stringify(v));
    const res = await fetch(`${base}/${path}.json?${params}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!res.ok) throw new HttpError(502, `Database ${method} failed (${res.status}).`);
    return res.json();
  };
  return {
    get: (path, query) => call('GET', path, { query }),
    patch: (path, body) => call('PATCH', path, { body }),
    put: (path, body) => call('PUT', path, { body }),
    remove: path => call('DELETE', path)
  };
}

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
