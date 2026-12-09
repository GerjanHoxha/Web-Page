// Kingdom 500 Chat app: server side, under /api/chat/*.
//   GET  /api/chat/config        what's switched on (voice, push, translation) + public keys
//   POST /api/chat/voice-token   Agora token for a voice room (members only)
//   POST /api/chat/notify        push notifications for a new message or event
//   POST /api/chat/translate     translate messages into the reader's language (cached)
//   POST /api/chat/gifs          GIF search through GIPHY (cached for an hour)
// plus `scheduled` (cron, every minute): event reminders and the push queue.
//
// Secrets (Cloudflare → Worker → Settings → Variables and Secrets):
//   FIREBASE_SERVICE_ACCOUNT  the whole JSON key file of the Firebase service account
//   AGORA_APP_ID              Agora project App ID
//   AGORA_APP_CERTIFICATE     Agora project App Certificate (primary)
//   FCM_VAPID_KEY             Firebase Cloud Messaging web push key pair (public key)
//   DEEPL_KEY (optional)      DeepL API key; without it the free Cloudflare AI translator is used.
//   GIPHY_KEY (optional)      GIPHY API key for the GIF button.

import { verifyIdToken, database, accessToken, projectId, serviceAccount, HttpError } from './google.js';
import { buildRtcToken, agoraUid } from './agora.js';

export const VOICE_ROOMS = {
  war: { name: 'War Room', mods: false },
  hall: { name: 'Mead Hall', mods: false },
  council: { name: 'Council', mods: true }
};
export const LANGS = ['en', 'de', 'fr', 'es', 'it', 'pt', 'nl', 'pl', 'ro', 'sq', 'el', 'tr', 'ru', 'uk', 'sr', 'hr', 'ar', 'fa', 'hi', 'id', 'vi', 'th', 'zh', 'ja', 'ko'];

const SEND_NOW_LIMIT = 30;   // Workers Free allows 50 outgoing requests per call; the rest go to the queue.

export async function chatApi(request, env, ctx) {
  const url = new URL(request.url);
  const route = url.pathname.replace(/^\/api\/chat\/?/, '');
  try {
    if (route === 'config' && request.method === 'GET') return config(env);
    if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed.');
    if (!sameOrigin(request)) throw new HttpError(403, 'Forbidden.');
    const user = await verifyIdToken((request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''), env);
    const body = await request.json().catch(() => ({}));
    if (route === 'voice-token') return json(await voiceToken(env, user, body));
    if (route === 'notify') return json(await notify(env, user, body, ctx));
    if (route === 'translate') return json(await translate(env, user, body));
    if (route === 'gifs') return json(await gifs(env, body, ctx));
    throw new HttpError(404, 'Not found.');
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    if (status === 500) console.error('[chat api]', error);
    return json({ error: status === 500 ? 'Something went wrong.' : error.message }, status);
  }
}

function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  return !origin || origin === new URL(request.url).origin;
}

// Trim pasted keys: a stray space or line break from copy-paste breaks them.
const key = (env, name) => (typeof env[name] === 'string' ? env[name].trim() : '') || '';

function config(env) {
  return json({
    voice: Boolean(key(env, 'AGORA_APP_ID')),
    voiceSecure: Boolean(key(env, 'AGORA_APP_CERTIFICATE')),
    push: Boolean(env.FCM_VAPID_KEY && serviceAccount(env)),
    translate: Boolean(serviceAccount(env) && (env.AI || env.DEEPL_KEY)),
    server: Boolean(serviceAccount(env)),
    vapidKey: key(env, 'FCM_VAPID_KEY') || null,
    gifs: Boolean(key(env, 'GIPHY_KEY')),
    rooms: VOICE_ROOMS
  }, 200, { 'Cache-Control': 'public, max-age=60' });
}

// ---- GIFs ----
// Only GIPHY media links are kept (the database rules check the same pattern).
const GIF_URL = /^https:\/\/(media[0-9]?\.giphy\.com|i\.giphy\.com)\/[A-Za-z0-9_/.-]+\.(gif|webp)$/;
const cleanGif = u => (typeof u === 'string' ? u.split('?')[0] : '');

async function gifs(env, { q }, ctx) {
  const apiKey = key(env, 'GIPHY_KEY');
  if (!apiKey) throw new HttpError(503, 'GIFs are not set up yet.');
  const query = String(q || '').trim().toLowerCase().slice(0, 50);
  const cacheKey = new Request(`https://k500-gif-cache.invalid/${query ? `s/${encodeURIComponent(query)}` : 'trending'}`);
  const cache = globalThis.caches?.default;
  const hit = cache && await cache.match(cacheKey);
  if (hit) return hit.json();
  const api = new URL(`https://api.giphy.com/v1/gifs/${query ? 'search' : 'trending'}`);
  api.search = new URLSearchParams({ api_key: apiKey, limit: '24', rating: 'pg-13', bundle: 'messaging_non_clips', ...(query ? { q: query } : {}) });
  const res = await fetch(api);
  if (!res.ok) throw new HttpError(res.status === 429 ? 429 : 502, res.status === 429 ? 'Too many GIF searches right now, try again in a bit.' : 'GIF search failed.');
  const data = await res.json();
  const list = [];
  for (const g of data.data || []) {
    const full = g.images?.fixed_width, small = g.images?.fixed_width_small || full;
    const url = cleanGif(full?.webp) || cleanGif(full?.url);
    const preview = cleanGif(small?.webp) || cleanGif(small?.url) || url;
    const w = Number(full?.width), h = Number(full?.height);
    if (GIF_URL.test(url) && w > 0 && h > 0 && w <= 2000 && h <= 2000) list.push({ id: g.id, url, preview, w, h, title: String(g.title || '').slice(0, 80) });
  }
  const out = { gifs: list };
  if (cache) ctx?.waitUntil?.(cache.put(cacheKey, new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' } })));
  return out;
}

// ---- who is this? ----
async function memberInfo(db, uid, env) {
  const [member, role, ban] = await Promise.all([
    db.get(`k5chat/members/${uid}`), db.get(`k5chat/roles/${uid}`), db.get(`k5chat/bans/${uid}`)
  ]);
  if (!member || ban) throw new HttpError(403, 'Only kingdom members can do that.');
  return { ...member, uid, isMod: role === 'mod' || role === 'king' };
}

const canRead = (channel, me) => channel && (!channel.private || me.isMod);

// ---- voice ----
async function voiceToken(env, user, { room }) {
  const appId = key(env, 'AGORA_APP_ID'), appCertificate = key(env, 'AGORA_APP_CERTIFICATE');
  if (!appId) throw new HttpError(503, 'Voice is not set up yet.');
  const spec = VOICE_ROOMS[room];
  if (!spec) throw new HttpError(400, 'Unknown voice room.');
  const me = await memberInfo(database(env), user.uid, env);
  if (spec.mods && !me.isMod) throw new HttpError(403, 'This room is for the council only.');
  const uid = agoraUid(user.uid);
  const channel = `k500-${room}`;
  const token = appCertificate
    ? await buildRtcToken({ appId, appCertificate, channel, uid, expire: 4 * 3600 })
    : null;
  return { appId, channel, uid, token };
}

// ---- notifications ----
async function notify(env, user, body, ctx) {
  if (!env.FCM_VAPID_KEY) return { sent: 0, reason: 'push off' };
  const db = database(env);
  if (body.event) return notifyEvent(env, db, user, String(body.event));
  const ch = String(body.ch || ''), id = String(body.id || '');
  if (!/^[\w-]{1,40}$/.test(ch) || !/^[\w-]{1,40}$/.test(id)) throw new HttpError(400, 'Bad request.');

  const [msg, channel, done] = await Promise.all([
    db.get(`k5chat/msgs/${ch}/${id}`), db.get(`k5chat/channels/${ch}`), db.get(`k5chat/notified/${id}`)
  ]);
  if (!msg || msg.uid !== user.uid) throw new HttpError(404, 'Message not found.');
  if (done || Date.now() - (msg.ts || 0) > 5 * 60 * 1000) return { sent: 0 };
  await db.put(`k5chat/notified/${id}`, Date.now());

  const [members, roles, bans, pushes] = await Promise.all([
    db.get('k5chat/members'), db.get('k5chat/roles'), db.get('k5chat/bans'), db.get('k5chat/push')
  ]);
  const isMod = uid => roles?.[uid] === 'mod' || roles?.[uid] === 'king';
  const targets = [];
  for (const [uid, m] of Object.entries(members || {})) {
    if (uid === msg.uid || bans?.[uid] || !pushes?.[uid]) continue;
    if (channel?.private && !isMod(uid)) continue;
    const pref = m.notify || 'mentions';
    if (pref === 'off') continue;
    const wanted = pref === 'all' || channel?.locked || msg.everyone || msg.mentions?.[uid];
    if (wanted) targets.push(uid);
  }
  const title = channel?.locked ? `📢 ${msg.name}` : `${msg.name} · #${channel?.name || ch}`;
  const text = msg.text.length > 140 ? msg.text.slice(0, 137) + '…' : msg.text;
  return send(env, db, targets, pushes, { title, body: text, url: `/#/c/${ch}/${id}`, tag: `c-${ch}` });
}

async function notifyEvent(env, db, user, eventId) {
  const [ev, done] = await Promise.all([db.get(`k5chat/events/${eventId}`), db.get(`k5chat/notified/${eventId}`)]);
  if (!ev || ev.by !== user.uid) throw new HttpError(404, 'Event not found.');
  if (done) return { sent: 0 };
  await db.put(`k5chat/notified/${eventId}`, Date.now());
  const [members, bans, pushes] = await Promise.all([db.get('k5chat/members'), db.get('k5chat/bans'), db.get('k5chat/push')]);
  const targets = Object.entries(members || {})
    .filter(([uid, m]) => uid !== user.uid && !bans?.[uid] && pushes?.[uid] && m.notify !== 'off')
    .map(([uid]) => uid);
  return send(env, db, targets, pushes, { title: `📅 New event: ${ev.title}`, body: 'Tap to see when it starts and say if you are coming.', url: `/#/events/${eventId}`, tag: `ev-${eventId}` });
}

async function send(env, db, uids, pushes, payload) {
  const list = [];
  for (const uid of uids) for (const [key, p] of Object.entries(pushes[uid] || {})) if (p?.token) list.push({ uid, key, token: p.token });
  if (!list.length) return { sent: 0 };
  const now = list.slice(0, SEND_NOW_LIMIT), later = list.slice(SEND_NOW_LIMIT);
  if (later.length) await db.patch('k5chat/queue', { [`${Date.now()}-${Math.floor(Math.random() * 1e6)}`]: { payload, list: later } });
  await deliver(env, db, now, payload);
  return { sent: now.length, queued: later.length };
}

async function deliver(env, db, list, payload) {
  const token = await accessToken(env);
  const pid = projectId(env);
  const dead = {};
  await Promise.all(list.map(async t => {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${pid}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: {
        token: t.token,
        data: { title: payload.title, body: payload.body, url: payload.url, tag: payload.tag },
        webpush: { headers: { Urgency: 'high', TTL: '86400' } }
      } })
    }).catch(() => null);
    if (!res) return;
    if (res.status === 404 || res.status === 400) {
      const text = await res.text();
      if (/UNREGISTERED|registration-token-not-registered|INVALID_ARGUMENT/.test(text)) dead[`${t.uid}/${t.key}`] = null;
    }
  }));
  if (Object.keys(dead).length) await db.patch('k5chat/push', dead);
}

// ---- translation ----
async function translate(env, user, { ch, ids, lang }) {
  if (!LANGS.includes(lang)) throw new HttpError(400, 'Unknown language.');
  if (!/^[\w-]{1,40}$/.test(String(ch || '')) || !Array.isArray(ids)) throw new HttpError(400, 'Bad request.');
  ids = [...new Set(ids.map(String).filter(id => /^[\w-]{1,40}$/.test(id)))].sort().slice(0, 20);
  if (!ids.length) return { tr: {} };
  const db = database(env);
  const range = { orderBy: '$key', startAt: ids[0], endAt: ids[ids.length - 1] };
  const [me, channel, msgs, cache] = await Promise.all([
    memberInfo(db, user.uid, env), db.get(`k5chat/channels/${ch}`), db.get(`k5chat/msgs/${ch}`, range), db.get(`k5chat/tr/${ch}`, range)
  ]);
  if (!canRead(channel, me)) throw new HttpError(403, 'You cannot read this channel.');
  const out = {}, save = {};
  for (const id of ids) {
    const m = msgs?.[id];
    if (!m?.text) continue;
    if (!m.lang || m.lang === lang) { out[id] = null; continue; }
    const hit = cache?.[id]?.[lang];
    if (typeof hit === 'string') { out[id] = hit; continue; }
    try {
      const text = await translateText(env, m.text, m.lang, lang);
      if (text) { out[id] = text; save[`${id}/${lang}`] = text.slice(0, 2000); }
    } catch (error) { console.warn('[translate]', error?.message || error); }
  }
  if (Object.keys(save).length) await db.patch(`k5chat/tr/${ch}`, save);
  return { tr: out };
}

const DEEPL = { en: 'EN-GB', pt: 'PT-PT', zh: 'ZH' };
async function translateText(env, text, from, to) {
  if (env.DEEPL_KEY) {
    const host = env.DEEPL_KEY.endsWith(':fx') ? 'api-free.deepl.com' : 'api.deepl.com';
    const res = await fetch(`https://${host}/v2/translate`, {
      method: 'POST',
      headers: { Authorization: `DeepL-Auth-Key ${env.DEEPL_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: [text], target_lang: DEEPL[to] || to.toUpperCase() })
    });
    if (res.ok) return (await res.json()).translations?.[0]?.text || '';
    // Unsupported language or quota used up: fall through to Cloudflare AI.
  }
  if (!env.AI) return '';
  const r = await env.AI.run('@cf/meta/m2m100-1.2b', { text, source_lang: from, target_lang: to });
  return r?.translated_text || '';
}

// ---- cron: event reminders + push queue ----
export async function chatCron(env) {
  if (!serviceAccount(env) || !env.FCM_VAPID_KEY) return;
  const db = database(env);
  const now = Date.now();
  const soon = await db.get('k5chat/events', { orderBy: 'at', startAt: now, endAt: now + 15 * 60 * 1000 });
  const due = Object.entries(soon || {});
  if (due.length) {
    const [members, bans, pushes, reminded, rsvp] = await Promise.all([
      db.get('k5chat/members'), db.get('k5chat/bans'), db.get('k5chat/push'), db.get('k5chat/reminded'), db.get('k5chat/rsvp')
    ]);
    for (const [id, ev] of due) {
      if (reminded?.[id]) continue;
      await db.put(`k5chat/reminded/${id}`, now);
      const answers = rsvp?.[id] || {};
      const coming = Object.keys(answers).filter(uid => answers[uid] !== 'no');
      const pool = coming.length ? coming : Object.keys(members || {}).filter(uid => answers[uid] !== 'no');
      const targets = pool.filter(uid => members?.[uid] && !bans?.[uid] && pushes?.[uid] && members[uid].notify !== 'off');
      const mins = Math.max(1, Math.round((ev.at - now) / 60000));
      await send(env, db, targets, pushes, { title: `⏰ ${ev.title}`, body: `Starts in ${mins} min. Get ready!`, url: `/#/events/${id}`, tag: `ev-${id}` });
    }
  }
  const queue = await db.get('k5chat/queue', { orderBy: '$key', limitToFirst: 1 });
  for (const [key, job] of Object.entries(queue || {})) {
    const list = job.list || [];
    const batch = list.slice(0, SEND_NOW_LIMIT), rest = list.slice(SEND_NOW_LIMIT);
    if (rest.length) await db.put(`k5chat/queue/${key}/list`, rest); else await db.remove(`k5chat/queue/${key}`);
    await deliver(env, db, batch, job.payload);
  }
}

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', ...headers } });
}
