// Kingdom 500 Chat: the kingdom's own app for chat, events, voice rooms and notifications.
import './chat.css';
import { fb, ready, ref, api, serverConfig, authError } from './fb.js';
import { langName, guessLang, langOptions } from './langs.js';
import * as voice from './voice.js';
import * as push from './push.js';
import { startA11y, announce, displayPanelHtml, wireDisplay } from './a11y.js';
import { RULES, RULES_VERSION } from './rules.js';

// ---------- helpers ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = document.getElementById('app');
startA11y();

// iPhone: keep the app pinned to the screen. Safari can still pinch-zoom an installed app and slide
// the whole page up under the camera when the keyboard opens or a swipe drags it, so:
// no pinch (gesture* is Safari's pinch event), and the app always fills exactly the visible area.
['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
if (window.visualViewport) {
  const vv = window.visualViewport;
  // Is a text box focused (so a keyboard may be up)?
  const typingNow = () => {
    const a = document.activeElement;
    return !!a && (a.tagName === 'TEXTAREA' || a.isContentEditable
      || (a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|range|file|color|image)$/i.test(a.type)));
  };
  const fit = () => {
    // Compare with the page itself, not window.innerHeight: on iPhone (above all the installed app)
    // innerHeight can shrink along with the keyboard, which made the old check miss it, so the
    // keyboard sat on top of the input. html is pinned to the screen, so its height is the full screen.
    const full = document.documentElement.getBoundingClientRect().height || window.innerHeight;
    const kb = typingNow() && vv.height < full - 1;
    document.documentElement.classList.toggle('kb-up', kb);
    app.style.height = kb ? `${Math.round(vv.height)}px` : '';
    // Safari slides the visible area down to the input instead of moving the page: follow it,
    // never further than the keyboard's height (so it can't run away into an endless scroll).
    const top = kb ? Math.max(0, Math.min(vv.offsetTop, full - vv.height)) : 0;
    app.style.transform = top > 0 ? `translateY(${Math.round(top)}px)` : '';
    if (!kb && (window.scrollY || window.scrollX)) window.scrollTo(0, 0);
  };
  const refit = () => { fit(); pinChat(); };
  vv.addEventListener('resize', refit);
  vv.addEventListener('scroll', fit);
  // While the keyboard is up, a drag outside the message list must not slide the whole screen around
  // (iPhone does that, and it looked like an endless empty scroll). Lists and the text box still scroll.
  document.addEventListener('touchmove', e => {
    if (document.documentElement.classList.contains('kb-up') && e.cancelable && !e.target.closest?.('.scroll, textarea, .sheet, .suggest, .gif-pick')) e.preventDefault();
  }, { passive: false });
  // The keyboard animates in and out; some iPhones send no resize at the end, so check again as it settles.
  ['focusin', 'focusout'].forEach(t => document.addEventListener(t, () => { refit(); [100, 300, 600].forEach(ms => setTimeout(refit, ms)); }));
}
// When the keyboard opens over the chat, bring the last message back above the input.
function pinChat() {
  const box = document.getElementById('msgs');
  if (box && box._stick) box.scrollTop = box.scrollHeight;
}
const REACTS = { like: '👍', love: '❤️', haha: '😂', fire: '🔥', axe: '🪓', wow: '😮', sad: '😢' };
const DEFAULT_CHANNELS = {
  announce: { name: 'Announcements', icon: '📢', desc: 'News from the king and council', order: 0, locked: true },
  general: { name: 'General', icon: '💬', desc: 'Talk about anything', order: 1 },
  war: { name: 'War Room', icon: '⚔️', desc: 'KvK, rallies and battle plans', order: 2 },
  officers: { name: 'Officers', icon: '🛡️', desc: 'King, moderators and officers only', order: 3, private: true },
  reports: { name: 'Battle Reports', icon: '📸', desc: 'Share your battle report screenshots', order: 4, gallery: true }
};
const DEFAULT_ROOMS = { war: { name: 'War Room' }, hall: { name: 'Mead Hall' }, council: { name: 'Council', mods: true } };
const rooms = () => S.cfg.rooms || DEFAULT_ROOMS;
const ROOM_ICONS = { war: '⚔️', hall: '🍺', council: '🛡️' };
const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
// A player's own picture when they set one (Me → Change picture), otherwise their first letter on a colored circle.
const PIC_ID = /^[A-Za-z0-9_-]{22}$/;
const picOf = uid => { const p = uid && S.members[uid]?.pic; return p && PIC_ID.test(p) ? p : ''; };
const avatar = (name, uid, cls = '') => {
  const pic = picOf(uid);
  return pic ? `<span class="av pic ${cls}" style="--h:${hue(uid || name)}"><img src="/api/chat/photo/${pic}" alt="" loading="lazy" decoding="async"></span>`
    : `<span class="av ${cls}" style="--h:${hue(uid || name)}">${esc((name || '?').trim().charAt(0).toUpperCase())}</span>`;
};
const fmtTime = ts => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const fmtDay = ts => {
  const d = new Date(ts), t = new Date();
  const y = new Date(); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
};
const fmtWhen = ts => new Date(ts).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const fmtIn = ms => {
  if (ms <= 0) return 'now';
  const m = Math.round(ms / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (d >= 1) return `in ${d}d ${h % 24}h`;
  if (h >= 1) return `in ${h}h ${m % 60}m`;
  return `in ${m} min`;
};

let toastTimer;
function toast(text, bad) {
  let t = $('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = text; t.classList.toggle('bad', Boolean(bad)); t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

function sheet(html, { onOpen } = {}) {
  closeSheet();
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) closeSheet(); });
  document.body.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('open'));
  onOpen?.(wrap.firstElementChild);
  return wrap.firstElementChild;
}
function closeSheet() { $$('.sheet-wrap').forEach(w => w.remove()); }
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

// ---------- state ----------
const S = {
  user: null, me: null, cfg: {},
  channels: {}, members: {}, roles: {}, bans: {}, mutes: {}, online: {}, voice: {}, events: {}, rsvp: {},
  latest: {}, lastSeen: JSON.parse(localStorage.getItem('k5chat.seen') || '{}'),
  route: { tab: 'c' }, ch: null, msgs: [], reacts: {}, pins: {}, tr: {}, orig: new Set(),
  reply: null, mentionPick: {}, unsubs: [], chUnsubs: [], wantScroll: null, autoTr: localStorage.getItem('k5chat.autoTr') !== 'off',
  typing: {}, typingSeen: {}, ranks: {}, roomAccess: {}, chmute: {}, left: {}, votes: {}, friends: {}, dmIndex: {}, homeTab: 'msgs', welcome: {}, status: {}, help: {}, gview: true,
  bank: {}, bankTab: 'res', bankMonth: '', bankQ: '', farms: {}, myFarms: {}, kicks: {}
};
// Direct messages live under k5chat/dm/<uidA_uidB>; in the app a DM is the "channel" dm:<other uid>.
const isDM = id => typeof id === 'string' && id.startsWith('dm:');
const dmOther = id => id.slice(3);
const pairOf = other => [S.user.uid, other].sort().join('_');
const P = (id, kind) => (isDM(id) ? `k5chat/dm/${pairOf(dmOther(id))}/${kind}` : `k5chat/${kind}/${id}`);
const chan = id => (readable(id) ? S.channels[id] : null) || (isDM(id) && S.members[dmOther(id)] ? { name: S.members[dmOther(id)].name, icon: '@', dm: true, other: dmOther(id) } : null);
const canRally = () => isMod() || ['R4', 'R5'].includes(rankOf(S.user?.uid));
const dmUnread = () => Object.entries(S.dmIndex).filter(([o, d]) => d.from !== S.user.uid && (d.ts || 0) > (S.lastSeen[`dm:${o}`] || 0) && S.ch !== `dm:${o}`).length;
const friendRequests = () => Object.values(S.friends).filter(v => v === 'got').length;
const pad2 = n => String(n).padStart(2, '0');
function countdown(at) {
  const ms = at - Date.now();
  if (ms <= 0) return ms > -3600000 ? 'happening now' : 'ended';
  const t = Math.floor(ms / 1000), d = Math.floor(t / 86400), h = Math.floor(t % 86400 / 3600), m = Math.floor(t % 3600 / 60), sec = t % 60;
  return `${d ? `${d}d ` : ''}${pad2(h)}:${pad2(m)}:${pad2(sec)}`;
}
const RANKS = ['R5', 'R4', 'R3', 'R2', 'R1'];
const rankOf = uid => S.ranks[uid] || '';
// Everyone, or only chosen ranks and players (the king and moderators always can).
const allowedIn = (access, uid = S.user?.uid) => !access || access.who !== 'some' || isMod(uid) || Boolean(access.allow?.[uid]) || Boolean(rankOf(uid) && access.ranks?.[rankOf(uid)]);
const accessText = a => {
  if (!a || a.who !== 'some') return 'Everyone';
  const r = RANKS.filter(x => a.ranks?.[x]);
  const n = Object.keys(a.allow || {}).filter(uid => S.members[uid]).length;
  return [r.length ? r.join(', ') : '', n ? `${n} player${n > 1 ? 's' : ''}` : ''].filter(Boolean).join(' + ') || 'Only the king and moderators';
};
const GIF_TEXT = '🎞️ GIF';
const PHOTO_TEXT = '📷 Photo';
const myRole = () => S.roles[S.user?.uid] || '';
const isMod = (uid = S.user?.uid) => ['mod', 'king'].includes(S.roles[uid]);
const isKing = () => myRole() === 'king';
// The owner: the website's admin account. It can hand the King role to any player and always take it back;
// nobody else can ban, mute, remove or change the owner (the database rules enforce the same).
const isOwner = (uid = S.user?.uid) => Boolean(uid) && S.owner === uid;
const shielded = uid => isOwner(uid) && !isOwner();
// Officers: players the king marks as officers. They see private channels (Officers), but have no moderator powers.
const isOfficer = (uid = S.user?.uid) => S.roles[uid] === 'officer';
const inner = (uid = S.user?.uid) => isMod(uid) || isOfficer(uid);
// The Council voice room: the king, moderators and R4/R5 players (not officers, unless they are R4/R5).
const inCouncil = (uid = S.user?.uid) => isMod(uid) || ['R4', 'R5'].includes(rankOf(uid));
const roleName = uid => ({ king: 'King', mod: 'Moderator', officer: 'Officer' })[S.roles[uid]] || 'Member';
const mutedUntil = (uid = S.user?.uid) => { const u = S.mutes[uid]?.until || 0; return u > Date.now() ? u : 0; };
const canRead = ch => ch && (!ch.private || inner());
// Removed from a channel by the king or an R4/R5: the player no longer sees it or posts in it, until they are added back.
const kickedFrom = (id, uid = S.user?.uid) => Boolean(S.kicks?.[id]?.[uid]);
const readable = id => canRead(S.channels[id]) && !kickedFrom(id);
// Who can remove players from channels: the king, R4 and R5. Nobody removes themselves or the king;
// only the king removes moderators and R5 players, and an R4 cannot remove another R4.
const canKickAny = () => isKing() || ['R4', 'R5'].includes(rankOf(S.user?.uid));
const canKick = uid => {
  const me = S.user?.uid;
  if (!canKickAny() || !uid || uid === me || S.roles[uid] === 'king' || shielded(uid)) return false;
  if (isKing()) return true;
  return S.roles[uid] !== 'mod' && rankOf(uid) !== 'R5' && (rankOf(me) === 'R5' || rankOf(uid) !== 'R4');
};
const allChannels = () => Object.entries(S.channels).filter(([id]) => readable(id)).sort((a, b) => (a[1].order ?? 9) - (b[1].order ?? 9));
// Channels the player has not left (left ones can be joined again from the 🧭 circle).
const sortedChannels = () => allChannels().filter(([id]) => !S.left[id] || S.ch === id);
const badge = uid => (S.roles[uid] === 'king' ? '<span class="badge king" title="King">👑</span>' : S.roles[uid] === 'mod' ? '<span class="badge mod" title="Moderator">🛡️</span>' : S.roles[uid] === 'officer' ? '<span class="badge officer" title="Officer">🎖️</span>' : '')
  + (S.ranks[uid] ? `<span class="rank r${S.ranks[uid].slice(1)}" title="Rank ${S.ranks[uid]}">${S.ranks[uid]}</span>` : '');
const isOnline = uid => !S.online[uid]?.off && (S.online[uid]?.ts || 0) > Date.now() - 10 * 60 * 1000;
// "Last seen" for offline players: the time of their last heartbeat, or of when they closed the app.
const lastSeenTs = uid => S.online[uid]?.ts || 0;
const agoText = ts => {
  const m = Math.max(0, Math.floor((Date.now() + (S.clockSkew || 0) - ts) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} h ago`;
  if (m < 30 * 24 * 60) { const d = Math.floor(m / 1440); return d === 1 ? 'yesterday' : `${d} days ago`; }
  return `on ${new Date(ts).toLocaleDateString([], { day: 'numeric', month: 'short' })}`;
};
const lastSeenText = uid => lastSeenTs(uid) ? `Last seen ${agoText(lastSeenTs(uid))}` : 'Offline';
// Status (Discord style): online / idle / do not disturb, plus an optional "what I'm doing" line. Resets at midnight.
const endOfDay = () => { const d = new Date(); d.setHours(24, 0, 0, 0); return d.getTime(); };
const stOf = uid => { const st = S.status[uid]; return st && st.until > Date.now() ? st : null; };
const presence = uid => !isOnline(uid) ? '' : ({ idle: 'idle', dnd: 'dnd' })[stOf(uid)?.s] || 'on';
const dot = uid => `<span class="on-dot ${presence(uid)}"></span>`;
const PRESENCE = { online: ['🟢', 'Online', 'Shows you are around'], idle: ['🌙', 'Idle', 'Shows you are away for a bit'], dnd: ['⛔', 'Do Not Disturb', 'No notifications, except rally alerts'] };
const presenceText = uid => { const p = presence(uid); return p ? PRESENCE[p === 'on' ? 'online' : p][1] : lastSeenText(uid); };
const STATUS_PRESETS = ['⚔️ Ready for rally', '🛡️ Shielded', '🌾 Gathering', '🔨 Building', '💤 Sleeping'];
const statusLine = uid => stOf(uid)?.text ? `<span class="st-text">${esc(stOf(uid).text)}</span>` : '';
// Name color follows the rank, like Discord role colors.
const nameCls = uid => S.roles[uid] === 'king' ? 'nc-king' : S.ranks[uid] ? `nc-r${S.ranks[uid].slice(1)}` : '';

// ---------- boot ----------
let installPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; refreshInstall(); });
window.addEventListener('appinstalled', () => { installPrompt = null; refreshInstall(); });
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('/sw.js').catch(err => console.warn('Service worker not registered:', err));
  navigator.serviceWorker.addEventListener('message', e => { if (e.data?.type === 'open' && e.data.url) location.hash = e.data.url.split('#')[1] || ''; });
}

loading('Opening the gates…');
ready.then(() => {
  serverConfig().then(cfg => { S.cfg = cfg; if (S.me) { update(); setTimeout(askPushOnce, 1500); } });
  fb.onAuthStateChanged(fb.auth, user => {
    if (user && user.isAnonymous) { fb.signOut(fb.auth); return; }
    if (S.signingUp) return; // the sign-up form continues once the name is saved
    S.user = user;
    stopAll();
    if (!user) { const n = S.authNote; S.authNote = null; n ? authScreen(...n) : authScreen(); }
    else enter();
  });
}).catch(error => {
  console.error(error);
  app.innerHTML = `<div class="center"><div class="card"><h1 class="brand">Kingdom 500</h1><p>Could not connect. Check your internet, or turn off an ad blocker for this site, then reload.</p><button class="btn" onclick="location.reload()">Try again</button></div></div>`;
});

function loading(text) {
  app.innerHTML = `<div class="center"><div class="loader"><div class="shield-spin">${shieldSvg()}</div><p>${esc(text)}</p></div></div>`;
}
function shieldSvg() {
  return '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="#7A1E14" stroke="#C9A24E" stroke-width="3"/><path d="M24 3v42M3 24h42" stroke="#E9D9B4" stroke-width="5"/><circle cx="24" cy="24" r="6" fill="#C9A24E" stroke="#3A2618" stroke-width="2"/></svg>';
}

// ---------- sign in / sign up ----------
function authScreen(mode = 'in', note = '') {
  const up = mode === 'up';
  app.innerHTML = `<div class="center auth">
    <form class="card auth-card" novalidate>
      <div class="auth-logo">${shieldSvg()}</div>
      <h1 class="brand">Kingdom 500</h1>
      <p class="sub">The kingdom's chat, events and voice rooms</p>
      <div class="seg" role="tablist">
        <button type="button" role="tab" class="${up ? '' : 'on'}" data-mode="in" aria-selected="${!up}">Sign in</button>
        <button type="button" role="tab" class="${up ? 'on' : ''}" data-mode="up" aria-selected="${up}">Create account</button>
      </div>
      ${up ? `<label><span>Your in-game name</span><input name="name" maxlength="24" autocomplete="nickname" required></label>` : ''}
      <label><span>Email</span><input name="email" type="email" autocomplete="email" required></label>
      <label><span>Password</span><input name="pw" type="password" minlength="6" autocomplete="${up ? 'new-password' : 'current-password'}" required></label>
      ${up ? `<label><span>Your language</span><select name="lang">${langOptions(guessLang())}</select><small>Messages from other players are translated into this language.</small></label>` : ''}
      <p class="msg ${note ? '' : 'hidden'}" role="alert">${esc(note)}</p>
      <button class="btn big" type="submit">${up ? 'Create account' : 'Sign in'}</button>
      ${up ? '' : '<button class="link" type="button" data-forgot>Forgot password?</button>'}
      <p class="fine">Chat accounts are separate from the Kingdom 500 website. You can use the same email with its own password.</p>
    </form></div>`;
  const form = $('form', app);
  const say = (t, ok) => { const m = $('.msg', form); m.textContent = t; m.classList.remove('hidden'); m.classList.toggle('ok', Boolean(ok)); };
  $$('[data-mode]', form).forEach(b => b.onclick = () => authScreen(b.dataset.mode));
  $('[data-forgot]', form)?.addEventListener('click', async () => {
    const email = form.email.value.trim();
    if (!email) { say('Type your email first, then tap "Forgot password?".'); return; }
    try {
      await fb.sendPasswordResetEmail(fb.auth, chatEmail(email));
      await fb.sendPasswordResetEmail(fb.auth, email).catch(() => {}); // players who joined before chat accounts were separate
      say('If that email has a chat account, a reset link is on its way.', true);
    }
    catch (e) { say(authError(e)); }
  });
  form.onsubmit = async e => {
    e.preventDefault();
    const btn = $('button[type=submit]', form);
    const email = form.email.value.trim(), pw = form.pw.value;
    if (up && !form.name.value.trim()) { say('Type your in-game name.'); return; }
    btn.disabled = true; btn.textContent = 'Please wait…';
    try {
      if (up) {
        localStorage.setItem('k5chat.signupLang', form.lang.value);
        S.signingUp = true;
        const cred = await fb.createUserWithEmailAndPassword(fb.auth, chatEmail(email), pw);
        await fb.updateProfile(cred.user, { displayName: form.name.value.trim().slice(0, 24) }).catch(() => {});
        S.signingUp = false;
        S.user = cred.user; stopAll(); enter();
      } else {
        // Chat account first; then an older account from before chat accounts were separate (enter() lets it in only if it already joined the chat).
        try { await fb.signInWithEmailAndPassword(fb.auth, chatEmail(email), pw); }
        catch (err) {
          if (!/invalid-credential|user-not-found|wrong-password|invalid-login/.test(err.code || '')) throw err;
          await fb.signInWithEmailAndPassword(fb.auth, email, pw);
        }
      }
    } catch (err) {
      S.signingUp = false;
      say(authError(err));
      btn.disabled = false; btn.textContent = up ? 'Create account' : 'Sign in';
    }
  };
}

// ---------- joining the kingdom ----------
async function enter() {
  loading('Checking your shield…');
  const uid = S.user.uid;
  try {
    const [ban, member, role] = await Promise.all([
      fb.get(ref(`k5chat/bans/${uid}`)), fb.get(ref(`k5chat/members/${uid}`)), fb.get(ref(`k5chat/roles/${uid}`))
    ]);
    if (ban.exists()) return bannedScreen(ban.val());
    // Website accounts can't use the chat: only chat accounts, players who already joined, and the king.
    if (!isChatEmail(S.user.email) && !member.exists() && !role.exists() && !(await claimCrown(uid))) {
      S.authNote = ['up', 'That is a website account. The chat has its own accounts: create one here (you can use the same email).'];
      return fb.signOut(fb.auth);
    }
    if (!role.exists()) await claimCrown(uid);
    if (!member.exists()) return joinScreen();
    S.me = { uid, ...member.val() };
    if (!(await agreedToRules(uid))) return rulesScreen();
    startApp();
  } catch (error) {
    console.error(error);
    app.innerHTML = `<div class="center"><div class="card"><h1 class="brand">Kingdom 500</h1><p>Could not load your account: ${esc(error.message)}</p><button class="btn" data-retry>Try again</button> <button class="btn ghost" data-out>Sign out</button></div></div>`;
    $('[data-retry]').onclick = enter; $('[data-out]').onclick = () => fb.signOut(fb.auth);
  }
}

// The website's admin account is the king: only it can read the Apply requests.
async function claimCrown(uid) {
  try {
    await fb.get(fb.query(ref('applications'), fb.limitToFirst(1)));
    await fb.set(ref(`k5chat/roles/${uid}`), 'king');
    return true;
  } catch { return false; /* not the king */ }
}

// Chat accounts live at name+k5chat@domain, so the same email can have a separate website account.
const CHAT_TAG = '+k5chat';
const chatEmail = e => { const i = e.lastIndexOf('@'); return i > 0 && !isChatEmail(e) ? `${e.slice(0, i)}${CHAT_TAG}${e.slice(i)}` : e; };
const isChatEmail = e => (e || '').toLowerCase().includes(`${CHAT_TAG}@`);
const plainEmail = e => (e || '').replace(/\+k5chat@/i, '@');

function joinScreen(note = '') {
  const name = S.user.displayName || plainEmail(S.user.email).split('@')[0];
  const lang = localStorage.getItem('k5chat.signupLang') || guessLang();
  app.innerHTML = `<div class="center auth"><form class="card auth-card" novalidate>
    <div class="auth-logo">${shieldSvg()}</div>
    <h1 class="brand">Join the kingdom</h1>
    <p class="sub">Welcome, ${esc(name)}! One last step.</p>
    <label><span>Your in-game name</span><input name="name" maxlength="24" value="${esc(name.slice(0, 24))}" required></label>
    <label><span>Your language</span><select name="lang">${langOptions(lang)}</select><small>You'll read every message in this language.</small></label>
    <label><span>Kingdom code</span><input name="code" inputmode="numeric" autocomplete="off" placeholder="Ask your king or an R4"><small>Ask your king or an R4 for it.</small></label>
    <p class="msg ${note ? '' : 'hidden'}" role="alert">${esc(note)}</p>
    <button class="btn big" type="submit">Enter Kingdom 500</button>
    <button class="link" type="button" data-out>Use another account</button>
  </form></div>`;
  const form = $('form', app);
  $('[data-out]', form).onclick = () => fb.signOut(fb.auth);
  form.onsubmit = async e => {
    e.preventDefault();
    const btn = $('button[type=submit]', form);
    const n = form.name.value.trim().slice(0, 24), code = form.code.value.trim();
    if (!n) return joinScreen('Type your in-game name.');
    if (await usedByFarm(n)) return joinScreen(`"${n}" is already linked as someone's farm. Every account needs its own name.`);
    btn.disabled = true; btn.textContent = 'Joining…';
    const uid = S.user.uid;
    try {
      if (code) {
        try { await fb.set(ref(`rosterJoinKeys/${uid}`), code); }
        catch { return joinScreen('That kingdom code is wrong.'); }
      }
      await fb.set(ref(`k5chat/members/${uid}`), { name: n, lang: form.lang.value, ts: Date.now(), notify: 'all' });
      if (n !== S.user.displayName) fb.updateProfile(S.user, { displayName: n }).catch(() => {});
      localStorage.removeItem('k5chat.signupLang');
      enter();
    } catch (error) {
      joinScreen(/permission/i.test(error.message) ? 'Enter the kingdom code to join.' : error.message);
    }
  };
}

// ---------- kingdom rules ----------
// Shown after signing in until the player ticks "I agree"; again whenever RULES_VERSION goes up.
// Saved in the database (k5chat/agreed/<uid>) so it follows the player to every device.
const RULES_KEY = 'k5chat.rulesOk';
async function agreedToRules(uid) {
  if (Number(localStorage.getItem(`${RULES_KEY}.${uid}`)) >= RULES_VERSION) return true;
  try {
    const snap = await fb.get(ref(`k5chat/agreed/${uid}`));
    const v = Number(snap.val()?.v ?? snap.val()) || 0;
    if (v >= RULES_VERSION) { localStorage.setItem(`${RULES_KEY}.${uid}`, String(v)); return true; }
  } catch { /* database rules not published yet: ask on this device */ }
  return false;
}
const rulesListHtml = () => `<ol class="rules-list">${RULES.map(([icon, title, text]) => `<li><span class="rule-ico" aria-hidden="true">${icon}</span><div><b>${esc(title)}</b><p>${esc(text)}</p></div></li>`).join('')}</ol>`;

function rulesScreen() {
  app.innerHTML = `<div class="center auth rules-gate"><form class="card auth-card rules-card" novalidate>
    <div class="auth-logo">${shieldSvg()}</div>
    <h1 class="brand">Kingdom rules</h1>
    <p class="sub">${RULES_VERSION > 1 && localStorage.getItem(`${RULES_KEY}.${S.user.uid}`) ? 'The rules were updated. ' : ''}Please read them before you enter Kingdom 500.</p>
    <div class="rules-scroll" tabindex="0" aria-label="Kingdom rules">${rulesListHtml()}</div>
    <label class="check rules-agree"><input type="checkbox" name="ok" required> <span>I have read and agree with the kingdom rules</span></label>
    <p class="msg hidden" role="alert"></p>
    <button class="btn big" type="submit" disabled>Enter Kingdom 500</button>
    <button class="link" type="button" data-out>Sign out</button>
  </form></div>`;
  const form = $('form', app), btn = $('button[type=submit]', form);
  form.ok.onchange = () => { btn.disabled = !form.ok.checked; };
  $('[data-out]', form).onclick = () => fb.signOut(fb.auth);
  form.onsubmit = async e => {
    e.preventDefault();
    if (!form.ok.checked) return;
    const uid = S.user.uid;
    btn.disabled = true; btn.textContent = 'Entering…';
    try { await fb.set(ref(`k5chat/agreed/${uid}`), { v: RULES_VERSION, ts: fb.serverTimestamp() }); }
    catch (err) { console.warn('Could not save rules agreement:', err.message); }
    localStorage.setItem(`${RULES_KEY}.${uid}`, String(RULES_VERSION));
    startApp();
  };
}

// Read them again any time from Me.
function rulesSheet() {
  sheet(`<div class="welcome"><span class="welcome-logo">${shieldSvg()}</span><h2>Kingdom rules</h2></div>
    <div class="welcome-text rules-scroll">${rulesListHtml()}</div>
    <p class="fine">✅ You agreed to these rules.</p>
    <div class="row"><button class="btn" data-close>Close</button></div>`);
}

function bannedScreen(ban) {
  app.innerHTML = `<div class="center"><div class="card"><h1 class="brand">Banned</h1>
    <p>You were removed from the Kingdom 500 chat${ban?.reason ? `: ${esc(ban.reason)}` : ''}.</p>
    <p class="fine">Talk to the king in the game if you think this is a mistake.</p>
    <button class="btn ghost" data-out>Sign out</button></div></div>`;
  $('[data-out]').onclick = () => fb.signOut(fb.auth);
}

// ---------- live data ----------
function stopAll() {
  S.unsubs.forEach(f => f()); S.unsubs = [];
  S.chUnsubs.forEach(f => f()); S.chUnsubs = [];
  S.rate = undefined;
  if (voice.call.room) voice.leave();
}

function listen(path, key, after) {
  const off = fb.onValue(ref(path), snap => { S[key] = snap.val() || {}; after?.(); }, err => console.warn(`[listen ${path}]`, err.message));
  S.unsubs.push(off);
}

let renderQueued = false;
function update() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    if (S.route.tab === 'c' && !S.ch && sortedChannels().length) { route(); return; }
    renderSide(); renderTabs(); renderCallbar(); renderView(false); renderRail();
  });
}

function startApp() {
  const uid = S.user.uid;
  shell();
  // The Me page shows King-role buttons, so redraw it when my role or the owner changes.
  const meKey = () => `${myRole()}|${isOwner()}|${Object.keys(S.roles).find(u => S.roles[u] === 'king') || ''}`;
  let lastMeKey = '';
  const roleChanged = () => { const k = meKey(); if (k !== lastMeKey) { lastMeKey = k; if (S.route.tab === 'me' && S.me) meView(true); } };
  listen('k5chat/roles', 'roles', () => { S.rolesIn = true; seedChannels(); watchLatest(); syncBank(); claimOwner(); roleChanged(); update(); });
  S.unsubs.push(fb.onValue(ref('k5chat/owner'), snap => { S.owner = snap.val() || ''; claimOwner(); roleChanged(); update(); }, () => {}));
  S.unsubs.push(() => { S.owner = undefined; S.ownerTried = false; });
  listen('k5chat/channels', 'channels', () => { seedChannels(); watchLatest(); update(); });
  listen('k5chat/members', 'members', () => {
    const m = S.members[uid];
    if (!m && S.me) { S.me = null; stopAll(); enter(); return; }
    if (m) S.me = { uid, ...m };
    update();
  });
  listen('k5chat/bans', 'bans', () => { if (S.bans[uid]) { stopAll(); bannedScreen(S.bans[uid]); } else update(); });
  listen('k5chat/mutes', 'mutes', update);
  listen('k5chat/online', 'online', update);
  listen('k5chat/voice', 'voice', update);
  listen('k5chat/ranks', 'ranks', () => { S.ranksIn = true; syncBank(); update(); });
  S.unsubs.push(() => { bankOff?.(); bankOff = null; S.bank = {}; S.farms = {}; S.ranksIn = S.rolesIn = false; });
  listen(`k5chat/farms/${uid}`, 'myFarms', () => { if (S.route.tab === 'me') meView(true); });
  listen('k5chat/roomAccess', 'roomAccess', update);
  listen('k5chat/kicks', 'kicks', () => {
    // Removed from the channel that is open right now: leave it. Added back: start watching it again.
    if (S.ch && !isDM(S.ch) && kickedFrom(S.ch)) { toast(`You were removed from ${S.channels[S.ch]?.name || 'this channel'}.`, true); location.replace('#/c'); }
    watchLatest(); update();
  });
  listen(`k5chat/chmute/${uid}`, 'chmute', update);
  listen(`k5chat/left/${uid}`, 'left', update);
  listen(`k5chat/friends/${uid}`, 'friends', () => { refreshFriendUi(); update(); });
  listen(`k5chat/dmIndex/${uid}`, 'dmIndex', update);
  listen('k5chat/status', 'status', update);
  listen(`k5chat/rate/${uid}`, 'rate');
  S.unsubs.push(fb.onValue(ref('.info/serverTimeOffset'), snap => { S.clockSkew = Number(snap.val()) || 0; }));
  listen('k5chat/welcome', 'welcome', () => { update(); setTimeout(showWelcomeOnce, 400); });
  // Live countdowns (events, rallies) tick every second without re-rendering.
  const ticker = setInterval(() => $$('[data-count]').forEach(el => { const at = Number(el.dataset.count); el.textContent = el.dataset.rally ? (at - Date.now() > 0 ? `in ${countdown(at)}` : 'NOW!') : countdown(at); }), 1000);
  S.unsubs.push(() => clearInterval(ticker));
  listen('k5chat/events', 'events', update);
  listen('k5chat/rsvp', 'rsvp', update);

  // Online dot: refreshed while the app is open, removed when it closes.
  const me = ref(`k5chat/online/${uid}`);
  const offConn = fb.onValue(ref('.info/connected'), snap => {
    if (snap.val() !== true) return;
    // On close, keep the time (marked off) so others see "Last seen …". Falls back to removing it if the rules are older.
    fb.onDisconnect(me).set({ ts: fb.serverTimestamp(), off: true })
      .catch(() => fb.onDisconnect(me).remove())
      .then(() => fb.set(me, { ts: fb.serverTimestamp() })).catch(() => {});
  });
  const beat = setInterval(() => fb.set(me, { ts: fb.serverTimestamp() }).catch(() => {}), 4 * 60 * 1000);
  S.unsubs.push(offConn, () => clearInterval(beat), () => goOffline(uid));
  S.unsubs.push(voice.onChange(update));
  const tick = setInterval(() => { if (S.route.tab === 'events') renderView(false); }, 30000);
  S.unsubs.push(() => clearInterval(tick));

  push.refresh(uid);
  setTimeout(askPushOnce, 1500);
  if (!startApp.wired) { window.addEventListener('hashchange', () => S.me && route()); startApp.wired = true; }
  route();
}

// Leaves the "last seen" time behind when signing out (or just removes the dot if the rules are older).
function goOffline(uid) {
  const me = ref(`k5chat/online/${uid}`);
  return fb.set(me, { ts: fb.serverTimestamp(), off: true }).catch(() => fb.remove(me)).catch(() => {});
}

// Asks once per device to turn on notifications (the browser needs a tap before it may show its own prompt).
function askPushOnce() {
  if (!S.me || localStorage.getItem('k5chat.askedPush') || push.isOn() || push.blocked() || !S.cfg.push) return;
  if ($('.sheet-wrap')) { setTimeout(askPushOnce, 4000); return; }
  const iosBrowser = push.isIOS() && !push.isStandalone();
  if (!push.supported() && !iosBrowser) return;
  localStorage.setItem('k5chat.askedPush', '1');
  const s = sheet(iosBrowser
    ? `<h2>🔔 Get notifications</h2><p class="fine left">On iPhone, notifications work once the app is on your Home Screen: tap <b>Share</b> ⬆️, then <b>Add to Home Screen</b>, and open K500 Chat from the new icon.</p>
       <div class="row"><button class="btn" data-close>OK</button></div>`
    : `<h2>🔔 Turn on notifications?</h2><p class="fine left">Get a notification on this ${wide() ? 'computer' : 'phone'} for new messages, mentions and kingdom events, even when the app is closed.</p>
       <div class="row"><button class="btn ghost" data-close>Not now</button><button class="btn" data-yes>Turn on</button></div>`);
  $('[data-yes]', s)?.addEventListener('click', async e => {
    e.currentTarget.disabled = true;
    try {
      await push.enable(S.user.uid);
      if ((S.me.notify || 'all') !== 'off') await fb.update(ref(`k5chat/members/${S.user.uid}`), { notify: 'all' }).catch(() => {});
      closeSheet(); toast('Notifications are on!');
    } catch (err) { closeSheet(); toast(err.message, true); }
  });
}

let seeding = false;
async function seedChannels() {
  if (isKing() && Object.keys(S.channels).length && !S.channels.reports && !localStorage.getItem('k5chat.seedReports')) {
    localStorage.setItem('k5chat.seedReports', '1');
    const order = Math.max(0, ...Object.values(S.channels).map(c => c.order || 0)) + 1;
    fb.set(ref('k5chat/channels/reports'), { ...DEFAULT_CHANNELS.reports, order }).catch(e => console.warn(e));
  }
  // Officers can now see the Officers channel too: refresh its old description once.
  if (isKing() && S.channels.officers?.desc === 'King and moderators only') fb.set(ref('k5chat/channels/officers/desc'), DEFAULT_CHANNELS.officers.desc).catch(e => console.warn(e));
  if (seeding || !isKing() || Object.keys(S.channels).length) return;
  seeding = true;
  try { await fb.update(ref('k5chat/channels'), DEFAULT_CHANNELS); } catch (e) { console.warn(e); }
}

const latestWatch = {};
function watchLatest() {
  for (const [id, ch] of Object.entries(S.channels)) {
    if (latestWatch[id] || !readable(id)) continue;
    latestWatch[id] = fb.onValue(fb.query(ref(`k5chat/msgs/${id}`), fb.orderByChild('ts'), fb.limitToLast(1)), snap => {
      S.latest[id] = 0; snap.forEach(c => { S.latest[id] = c.val().ts; });
      update();
    }, () => { delete latestWatch[id]; });
    S.unsubs.push(() => { latestWatch[id]?.(); delete latestWatch[id]; });
  }
}
const unread = id => (S.latest[id] || 0) > (S.lastSeen[id] || 0) && S.ch !== id;
function markSeen(id) {
  if (!S.latest[id]) return;
  S.lastSeen[id] = Math.max(S.latest[id], S.lastSeen[id] || 0);
  localStorage.setItem('k5chat.seen', JSON.stringify(S.lastSeen));
}

// ---------- routing ----------
function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const tab = ['c', 'events', 'voice', 'members', 'me', 'dm', 'bank'].includes(parts[0]) ? parts[0] : 'c';
  S.route = { tab, a: parts[1] ? decodeURIComponent(parts[1]) : '', b: parts[2] ? decodeURIComponent(parts[2]) : '' };
  if (tab === 'c' && S.route.a) openChannel(S.route.a, S.route.b);
  else if (S.ch) closeChannel();
  if (tab === 'c' && !S.route.a) {
    const last = localStorage.getItem('k5chat.lastCh');
    const readable = sortedChannels().map(([id]) => id);
    const first = readable.includes(last) ? last : readable.includes('general') ? 'general' : readable[0];
    if (first) { location.replace(`#/c/${first}`); return; }
  }
  closeSheet(); closeRail();
  renderSide(); renderTabs(); renderView(true); renderCallbar();
}
const wide = () => window.matchMedia('(min-width: 900px)').matches;
window.matchMedia('(min-width: 900px)').addEventListener('change', () => S.me && route());

// ---------- shell ----------
function shell() {
  app.innerHTML = `<div class="shell">
    <aside class="side" aria-label="Channels"></aside>
    <main class="main"><div class="callbar" hidden></div><div class="view" id="view"></div></main>
    <nav class="tabs" aria-label="Sections"></nav>
  </div>`;
  wireSwipe($('.main'));
  wireTabSwipe($('.main'));
}

function renderSide() {
  const side = $('.side');
  if (!side) return;
  side.innerHTML = `<div class="side-brand"><span class="side-logo">${shieldSvg()}</span><div><b>Kingdom 500</b><small>Viking Rise</small></div></div>
    <div class="side-scroll">
      ${S.welcome?.text || isKing() ? '<button class="side-item ch link-like" data-rules><span class="ico">📜</span><span class="nm">Welcome & rules</span></button>' : ''}
      <a class="side-item ch ${S.route.tab === 'dm' || isDM(S.ch) ? 'on' : ''}" href="#/dm"><span class="ico">🏠</span><span class="nm">Friends & messages</span>${dmUnread() + friendRequests() ? `<span class="count">${dmUnread() + friendRequests()}</span>` : ''}</a>
      <div class="side-h">Channels ${isKing() ? '<button class="mini" data-newch title="New channel" aria-label="New channel">＋</button>' : ''}</div>
      ${channelListHtml()}
      ${allChannels().some(([id]) => S.left[id]) ? '<button class="side-item ch link-like" data-browse><span class="ico">🧭</span><span class="nm">Rejoin a channel</span></button>' : ''}
      <div class="side-h">Voice rooms</div>
      ${Object.entries(rooms()).filter(([, r]) => !r.mods || inCouncil()).map(([id, r]) => {
        const people = Object.values(S.voice[id] || {});
        return `<a class="side-item ${voice.call.room === id ? 'on' : ''}" href="#/voice"><span class="ico">${ROOM_ICONS[id] || '🔊'}</span><span>${esc(r.name)}</span>${people.length ? `<span class="count">${people.length}</span>` : ''}</a>`;
      }).join('')}
      <div class="side-h">Kingdom</div>
      <a class="side-item ${S.route.tab === 'events' ? 'on' : ''}" href="#/events"><span class="ico">📅</span><span>Events</span>${upcomingCount() ? `<span class="count">${upcomingCount()}</span>` : ''}</a>
      <a class="side-item ${S.route.tab === 'members' ? 'on' : ''}" href="#/members"><span class="ico">👥</span><span>Members</span><span class="count dim">${onlineCount()}</span></a>
      ${canBank() ? `<a class="side-item ${S.route.tab === 'bank' ? 'on' : ''}" href="#/bank"><span class="ico">🏦</span><span>Tribe bank</span><span class="lock" title="R4, R5 and the king only">🔒</span></a>` : ''}
    </div>
    <a class="side-me ${S.route.tab === 'me' ? 'on' : ''}" href="#/me"><span class="av-wrap">${avatar(S.me?.name, S.user?.uid)}${dot(S.user?.uid)}</span><div><b>${esc(S.me?.name)} ${badge(S.user?.uid)}</b><small>${stOf(S.user?.uid)?.text ? esc(stOf(S.user.uid).text) : `${presenceText(S.user?.uid)} · Settings`}</small></div></a>`;
  $('[data-newch]', side)?.addEventListener('click', channelForm);
  $('[data-browse]', side)?.addEventListener('click', browseLeft);
  $('[data-rules]', side)?.addEventListener('click', welcomeSheet);
}

function channelListHtml() {
  return sortedChannels().map(([id, c]) => `<a class="side-item ch ${S.ch === id ? 'on' : ''} ${unread(id) ? 'unread' : ''}" href="#/c/${id}">
    <span class="ico">${esc(c.icon || '#')}</span><span class="nm">${esc(c.name)}</span>${c.private ? '<span class="lock" title="Private">🔒</span>' : ''}${unread(id) ? '<span class="dot" aria-label="New messages"></span>' : ''}</a>`).join('') || '<p class="empty-side">No channels yet.</p>';
}
const upcomingCount = () => Object.values(S.events).filter(e => e.at > Date.now() - 3600000).length;
const onlineCount = () => Object.keys(S.members).filter(isOnline).length;

function renderTabs() {
  const nav = $('.tabs');
  if (!nav) return;
  const anyUnread = sortedChannels().some(([id]) => unread(id));
  const t = S.route.tab;
  const inVoice = Object.values(S.voice).reduce((n, r) => n + Object.keys(r || {}).length, 0);
  nav.innerHTML = [
    ['c', '💬', 'Chat', anyUnread || dmUnread() || friendRequests() ? '<span class="dot"></span>' : '', anyUnread || dmUnread() || friendRequests() ? ', new messages' : ''],
    ['events', '📅', 'Events', upcomingCount() ? `<span class="pill">${upcomingCount()}</span>` : '', upcomingCount() ? `, ${upcomingCount()} coming up` : ''],
    ['voice', '🎙️', 'Voice', inVoice ? `<span class="pill green">${inVoice}</span>` : '', inVoice ? `, ${inVoice} in a call` : ''],
    ['members', '👥', 'Members', ''],
    ...(canBank() ? [['bank', '🏦', 'Bank', '']] : []),
    ['me', '⚙️', 'Me', '']
  ].map(([id, ico, label, extra, sr = '']) => `<a href="#/${id}" class="${t === id || (id === 'c' && t === 'dm') ? 'on' : ''}" ${t === id || (id === 'c' && t === 'dm') ? 'aria-current="page"' : ''}><span class="ti" aria-hidden="true">${ico}${extra}</span><span>${label}${sr ? `<span class="sr">${sr}</span>` : ''}</span></a>`).join('');
}

function renderCallbar() {
  const bar = $('.callbar');
  if (!bar) return;
  const room = voice.call.room;
  if (!room || S.route.tab === 'voice') { bar.hidden = true; return; }
  bar.hidden = false;
  bar.innerHTML = `<a href="#/voice" class="cb-room"><span class="live"></span>${esc(rooms()[room]?.name || room)} · ${voice.call.reconnecting ? 'Reconnecting…' : `${Object.keys(S.voice[room] || {}).length} in call`}</a>
    ${voice.call.listener ? '<span class="cb-btn" title="Listening">🎧</span>' : `<button class="cb-btn" data-mute>${voice.call.muted ? '🔇' : '🎙️'}</button>`}<button class="cb-btn leave" data-leave>Leave</button>`;
  $('[data-mute]', bar)?.addEventListener('click', () => voice.toggleMute());
  $('[data-leave]', bar).onclick = () => voice.leave();
}

function renderView(full) {
  const view = $('#view');
  if (!view) return;
  const t = S.route.tab;
  view.dataset.tab = t;
  if (t === 'c') return S.ch ? chatView(full) : channelsView();
  if (t === 'events') return eventsView();
  if (t === 'voice') return voiceView();
  if (t === 'members') return membersView();
  if (t === 'me') return meView(full);
  if (t === 'dm') return homeView();
  if (t === 'bank') {
    if (canBank()) return bankView();
    if (S.ranksIn && S.rolesIn) return location.replace('#/c');
    view.innerHTML = '<p class="loader">Loading…</p>';
  }
}

// ---------- channels list (phones) ----------
function channelsView() {
  $('#view').innerHTML = `<header class="top"><h1>Chat</h1>${isKing() ? '<button class="btn sm ghost" data-newch>＋ Channel</button>' : ''}</header>
    <div class="scroll pad"><div class="ch-list">${sortedChannels().map(([id, c]) => `<a class="ch-card ${unread(id) ? 'unread' : ''}" href="#/c/${id}">
      <span class="ch-ico">${esc(c.icon || '#')}</span><span class="ch-txt"><b>${esc(c.name)} ${c.private ? '🔒' : ''}</b><small>${esc(c.desc || '')}</small></span>${unread(id) ? '<span class="dot"></span>' : ''}</a>`).join('') || '<p class="empty">No channels yet. The king opens the app once to set them up.</p>'}</div>
    ${installHintHtml()}</div>`;
  $('[data-newch]')?.addEventListener('click', channelForm);
  wireInstall();
}

function channelForm() {
  const s = sheet(`<h2>New channel</h2><form class="form">
    <label><span>Name</span><input name="name" maxlength="24" required></label>
    <label><span>Icon (one emoji)</span><input name="icon" maxlength="8" value="💬"></label>
    <label><span>Description</span><input name="desc" maxlength="120"></label>
    <label class="check"><input type="checkbox" name="locked"> Only moderators can post (like Announcements)</label>
    <label class="check"><input type="checkbox" name="private"> Private: only the king, moderators and officers can see it</label>
    <label class="check"><input type="checkbox" name="gallery"> Photo gallery (like Battle Reports)</label>
    <div class="row"><button class="btn ghost" type="button" data-close>Cancel</button><button class="btn">Create</button></div></form>`);
  $('form', s).onsubmit = async e => {
    e.preventDefault();
    const f = e.target, name = f.name.value.trim();
    const id = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || `ch-${Date.now().toString(36)}`;
    if (S.channels[id]) { toast('A channel with that name exists.', true); return; }
    const order = Math.max(0, ...Object.values(S.channels).map(c => c.order || 0)) + 1;
    try {
      await fb.set(ref(`k5chat/channels/${id}`), { name, icon: f.icon.value.trim() || '#', desc: f.desc.value.trim(), order, locked: f.locked.checked, private: f.private.checked, ...(f.gallery.checked ? { gallery: true } : {}) });
      closeSheet(); location.hash = `#/c/${id}`;
    } catch (err) { toast(err.message, true); }
  };
}

// ---------- chat ----------
function openChannel(id, focusId) {
  if (S.ch === id) { if (focusId) { S.wantScroll = focusId; renderMsgs(); } return; }
  // Private channels (Officers) are not opened for players who cannot read them, even from a link.
  if (S.channels[id] && !readable(id)) { if (kickedFrom(id)) toast(`You were removed from ${S.channels[id].name}.`, true); location.replace('#/c'); return; }
  closeChannel();
  S.ch = id; S.msgs = []; S.reacts = {}; S.pins = {}; S.reply = null; S.loaded = false; S.typing = {}; S.typingSeen = {};
  if (S.channels[id]) localStorage.setItem('k5chat.lastCh', id);
  S.votes = {}; S.help = {}; S.gview = true;
  S.wantScroll = focusId || 'bottom';
  const q = fb.query(ref(P(id, 'msgs')), fb.orderByChild('ts'), fb.limitToLast(100));
  let reactOff = null, votesOff = null;
  const off = fb.onValue(q, snap => {
    const list = [];
    snap.forEach(c => { list.push({ id: c.key, ...c.val() }); });
    S.msgs = list; S.loaded = true;
    const first = list[0]?.id;
    if (first && reactOff?.first !== first) {
      reactOff?.();
      reactOff = fb.onValue(fb.query(ref(P(id, 'reacts')), fb.orderByKey(), fb.startAt(first)), s => { S.reacts = s.val() || {}; renderMsgs(); }, () => {});
      reactOff.first = first;
      if (!isDM(id)) { votesOff?.(); votesOff = fb.onValue(fb.query(ref(`k5chat/votes/${id}`), fb.orderByKey(), fb.startAt(first)), s => { S.votes = s.val() || {}; renderMsgs(); }, () => {}); }
    }
    if (list.length) { S.latest[id] = Math.max(S.latest[id] || 0, list[list.length - 1].ts); markSeen(id); }
    renderMsgs(); renderSide(); renderTabs();
  }, err => { S.loaded = true; if (!kickedFrom(id)) toast(err.message, true); });
  const offPins = isDM(id) ? () => {} : fb.onValue(ref(`k5chat/pins/${id}`), s => { S.pins = s.val() || {}; renderChatHead(); renderMsgs(); }, () => {});
  const offHelp = isDM(id) ? () => {} : fb.onValue(ref(`k5chat/help/${id}`), s => { S.help = s.val() || {}; renderMsgs(); }, () => {});
  // Who is typing: remember when each person's typing mark last changed on this device, so clocks don't matter.
  const offTyping = fb.onValue(ref(P(id, 'typing')), s => {
    const next = s.val() || {}, now = Date.now();
    for (const [uid, t] of Object.entries(next)) if (S.typing[uid]?.ts !== t?.ts) S.typingSeen[uid] = now;
    S.typing = next; renderChatHead();
  }, () => {});
  const typingTick = setInterval(() => { if (typingNames().length || $('.chat-top .typing')) renderChatHead(); }, 2000);
  S.chUnsubs.push(off, offPins, offHelp, () => reactOff?.(), () => votesOff?.(), offTyping, () => clearInterval(typingTick), () => typingStop(id));
}
function closeChannel() { S.chUnsubs.forEach(f => f()); S.chUnsubs = []; S.ch = null; }

// ---------- typing ----------
const typingNames = () => Object.entries(S.typing)
  .filter(([uid]) => uid !== S.user?.uid && Date.now() - (S.typingSeen[uid] || 0) < 7000)
  .map(([uid, t]) => S.members[uid]?.name || t.name);
let typingAt = 0, typingIdle = null, typingCh = null;
function typingPing() {
  const ch = S.ch;
  if (!ch || !canPost()) return;
  clearTimeout(typingIdle);
  typingIdle = setTimeout(() => typingStop(ch), 5000);
  if (Date.now() - typingAt < 3000 && typingCh === ch) return;
  typingAt = Date.now(); typingCh = ch;
  const r = ref(`${P(ch, 'typing')}/${S.user.uid}`);
  fb.set(r, { name: S.me.name, ts: fb.serverTimestamp() }).then(() => fb.onDisconnect(r).remove()).catch(() => {});
}
function typingStop(ch = typingCh) {
  clearTimeout(typingIdle);
  if (!ch || typingCh !== ch || !typingAt) return;
  typingAt = 0; typingCh = null;
  fb.remove(ref(`${P(ch, 'typing')}/${S.user.uid}`)).catch(() => {});
}
function typingHtml() {
  const names = typingNames();
  if (!names.length) return '';
  const who = names.length === 1 ? `<b>${esc(names[0])}</b> is typing` : names.length === 2 ? `<b>${esc(names[0])}</b> and <b>${esc(names[1])}</b> are typing` : `${names.length} people are typing`;
  return `<span class="typing"><i></i><i></i><i></i> ${who}</span>`;
}
const channelOnline = id => {
  const ch = S.channels[id];
  return Object.keys(S.members).filter(uid => isOnline(uid) && (!ch?.private || inner(uid)) && !kickedFrom(id, uid)).length;
};

// ---------- channel circles (swipe from the left on phones) ----------
function railHtml() {
  return (S.welcome?.text || isKing() ? '<button class="rail-ch add" data-rules title="Welcome & rules"><span class="circ">📜</span><span class="lbl">Rules</span></button>' : '')
    + sortedChannels().map(([id, c]) => `<a class="rail-ch ${S.ch === id ? 'on' : ''} ${unread(id) ? 'unread' : ''}" href="#/c/${id}" title="${esc(c.name)}">
      <span class="circ">${esc(c.icon || '#')}${c.private ? '<span class="lk">🔒</span>' : ''}</span><span class="lbl">${esc(c.name)}</span></a>`).join('')
    + (allChannels().some(([id]) => S.left[id]) ? '<button class="rail-ch add" data-browse title="Channels you left"><span class="circ">🧭</span><span class="lbl">Rejoin</span></button>' : '')
    + (isKing() ? '<button class="rail-ch add" data-newch title="New channel"><span class="circ">＋</span><span class="lbl">New</span></button>' : '');
}
function openRail() {
  if (wide() || $('.rail-wrap')) return;
  const wrap = document.createElement('div');
  wrap.className = 'rail-wrap';
  wrap.innerHTML = `<nav class="rail" aria-label="Channels">${railTop()}<div class="rail-sep"></div>${railHtml()}</nav>`;
  wrap.addEventListener('click', e => {
    if (e.target === wrap) return closeRail();
    if (e.target.closest('[data-newch]')) { closeRail(); channelForm(); return; }
    if (e.target.closest('[data-browse]')) { closeRail(); browseLeft(); return; }
    if (e.target.closest('[data-rules]')) { closeRail(); welcomeSheet(); return; }
    if (e.target.closest('a.rail-ch')) setTimeout(closeRail, 0);
  });
  let sx = null;
  wrap.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
  wrap.addEventListener('touchend', e => { if (sx !== null && sx - e.changedTouches[0].clientX > 50) closeRail(); sx = null; }, { passive: true });
  document.body.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('open'));
}
function browseLeft() {
  const list = allChannels().filter(([id]) => S.left[id]);
  const s = sheet(`<h2>🧭 Channels you left</h2><div class="acts">${list.map(([id, c]) => `<button class="act" data-join="${id}">${esc(c.icon || '#')} ${esc(c.name)}<small>Tap to join again</small></button>`).join('')}<button class="act" data-close>Close</button></div>`);
  $$('[data-join]', s).forEach(b => b.onclick = async () => {
    try { await fb.remove(ref(`k5chat/left/${S.user.uid}/${b.dataset.join}`)); closeSheet(); location.hash = `#/c/${b.dataset.join}`; } catch (e) { toast(e.message, true); }
  });
}
function closeRail() { $$('.rail-wrap').forEach(w => w.remove()); }
function renderRail() { const r = $('.rail-wrap .rail'); if (r) r.innerHTML = `${railTop()}<div class="rail-sep"></div>${railHtml()}`; }
// Discord's "home" button: friends and direct messages.
function railTop() {
  const n = dmUnread() + friendRequests();
  return `<a class="rail-ch home ${S.route.tab === 'dm' || isDM(S.ch) ? 'on' : ''} ${n ? 'unread' : ''}" href="#/dm" title="Friends & messages"><span class="circ">${shieldSvg()}${n ? `<span class="rail-badge">${n}</span>` : ''}</span><span class="lbl">Friends</span></a>`;
}

// Swipe right anywhere in a chat (not on a sideways-scrolling bit) to open the circles.
function wireSwipe(el) {
  let start = null;
  el.addEventListener('touchstart', e => {
    if (wide() || S.route.tab !== 'c' || e.touches.length !== 1 || e.target.closest('textarea, input, .gif-grid')) { start = null; return; }
    start = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
  }, { passive: true });
  el.addEventListener('touchend', e => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x, dy = e.changedTouches[0].clientY - start.y;
    if (dx > 60 && Math.abs(dy) < dx * 0.6 && Date.now() - start.t < 800) openRail();
    start = null;
  }, { passive: true });
}

// Phones: swipe sideways anywhere to move to the next bottom tab, in tab-bar order.
// The page follows the finger, like turning pages: drag it left to reach the tab on the right,
// drag it right to reach the tab on the left. Sideways scrollers, sliders, text boxes and
// swipe-to-reply on a message keep their own swipe; dragging right in a chat still opens the circles.
function tabOrder() { return ['c', 'events', 'voice', 'members', ...(canBank() ? ['bank'] : []), 'me']; }
function scrollsSideways(el, stop) {
  for (; el && el !== stop; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
  }
  return false;
}
function wireTabSwipe(main) {
  let s = null;
  const view = () => $('#view');
  const reset = (animate) => {
    const v = view();
    if (!v) return;
    v.style.transition = animate ? 'transform .18s ease-out' : '';
    v.style.transform = '';
    if (animate) setTimeout(() => { v.style.transition = ''; v.style.willChange = ''; }, 200); else v.style.willChange = '';
  };
  main.addEventListener('touchstart', e => {
    s = null;
    if (wide() || e.touches.length !== 1 || $('.sheet-wrap, .rail-wrap')) return;
    const x = e.touches[0].clientX;
    if (x < 18 || x > window.innerWidth - 18) return; // leave the screen edges to the browser's own back swipe
    const field = e.target.closest('textarea, input, select, [contenteditable]');
    // A text box only keeps the swipe while you are typing in it (to move the cursor); sliders always keep it.
    if ((field && (field === document.activeElement || field.type === 'range')) || e.target.closest('.gif-grid, .callbar') || scrollsSideways(e.target, main)) return;
    const order = tabOrder();
    const i = order.indexOf(S.route.tab === 'dm' ? 'c' : S.route.tab);
    if (i < 0) return;
    s = { x, y: e.touches[0].clientY, t: Date.now(), i, order, dx: 0, on: false, lx: x, lt: Date.now(), vx: 0 };
  }, { passive: true });
  main.addEventListener('touchmove', e => {
    if (!s) return;
    if (e.defaultPrevented && !s.on) { s = null; return; } // swipe-to-reply took this one
    const x = e.touches[0].clientX, dx = x - s.x, dy = e.touches[0].clientY - s.y;
    if (!s.on) {
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      const next = s.i + (dx < 0 ? 1 : -1);
      if (Math.abs(dx) < Math.abs(dy) * 1.3 || !e.cancelable || Date.now() - s.t > 600 || next < 0 || next >= s.order.length) { s = null; return; }
      s.on = true; s.toward = dx < 0 ? -1 : 1; s.next = next; s.from = s.x + s.toward * 12;
      const v = view(); v.style.transition = 'none'; v.style.willChange = 'transform';
    }
    e.preventDefault();
    const now = Date.now();
    s.vx = (x - s.lx) / Math.max(1, now - s.lt); s.lx = x; s.lt = now;
    // Only towards the tab that exists; a gentle stop when dragged back past the start.
    let d = x - s.from;
    if (Math.sign(d) !== s.toward) d /= 4;
    s.dx = d;
    view().style.transform = `translateX(${d}px)`;
  }, { passive: false });
  const end = () => {
    if (!s?.on) { s = null; return; }
    const { dx, vx, next, order, toward } = s;
    s = null;
    const w = main.clientWidth;
    const go = Math.sign(dx) === toward && (Math.abs(dx) > w * 0.22 || (Math.abs(dx) > 30 && Math.sign(vx) === toward && Math.abs(vx) > 0.35));
    if (!go) return reset(true);
    const tab = order[next];
    const last = localStorage.getItem('k5chat.lastCh');
    // Straight to the last channel, so the chat isn't drawn twice on the way.
    history.pushState(null, '', tab === 'c' && last && sortedChannels().some(([id]) => id === last) ? `#/c/${last}` : `#/${tab}`);
    route();
    const v = view();
    if (!v) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return reset(false);
    // The new page slides in from the side it was reached from, straight from where the finger let go.
    v.style.transition = 'none';
    v.style.transform = `translateX(${dx - toward * w}px)`;
    v.getBoundingClientRect();
    v.style.transition = 'transform .2s cubic-bezier(.2,.8,.3,1)';
    v.style.transform = '';
    setTimeout(() => { v.style.transition = ''; v.style.willChange = ''; }, 220);
  };
  main.addEventListener('touchend', end, { passive: true });
  main.addEventListener('touchcancel', () => { if (s?.on) reset(true); s = null; }, { passive: true });
}

function chatView(full) {
  const ch = chan(S.ch);
  if (!ch) {
    if (Object.keys(S.channels).length) $('#view').innerHTML = `<header class="top"><a class="back" href="#/c" aria-label="Back to channels">‹</a><h1>Channel not found</h1></header>`;
    return;
  }
  if (!full && $('#msgs')) { renderChatHead(); renderNote(); renderComposerState(); renderMsgs(); return; }
  $('#view').innerHTML = `<header class="top chat-top"></header><div class="note-slot"></div>
    <div class="msgs scroll" id="msgs" role="region" aria-label="Messages" tabindex="0"></div>
    <div class="composer-wrap"></div>`;
  renderChatHead(); renderNote(); renderComposer(); renderMsgs();
}

// Pinned note (channel rules) at the top of a channel. Tap to read it all.
function renderNote() {
  const slot = $('.note-slot');
  if (!slot) return;
  const note = isDM(S.ch) ? '' : (S.channels[S.ch]?.note || '').trim();
  const gal = !isDM(S.ch) && Boolean(S.channels[S.ch]?.gallery);
  const key = `${S.ch}:${note}:${gal}:${S.gview}`;
  if (slot.dataset.key === key) return;
  slot.dataset.key = key;
  slot.innerHTML = (note ? `<button class="note-bar" data-note><span>📌</span><span class="nt">${esc(note.split('\n')[0])}</span><span class="chev">›</span></button>` : '')
    + (gal ? `<div class="gal-tabs"><button class="${S.gview ? 'on' : ''}" data-gv="1">🖼️ Gallery</button><button class="${S.gview ? '' : 'on'}" data-gv="0">💬 Chat</button></div>` : '');
  $('[data-note]', slot)?.addEventListener('click', () => noteSheet(S.ch));
  $$('[data-gv]', slot).forEach(b => b.onclick = () => { S.gview = b.dataset.gv === '1'; S.wantScroll = 'bottom'; renderNote(); renderMsgs(); });
}
function noteSheet(id) {
  const ch = S.channels[id];
  if (!ch?.note) return;
  const s = sheet(`<h2>📌 ${esc(ch.icon || '#')} ${esc(ch.name)}</h2><div class="welcome-text">${formatText(ch.note).replace(/\n/g, '<br>')}</div>
    <div class="row">${isKing() ? '<button class="btn ghost" data-edit>✏️ Edit</button>' : ''}<button class="btn" data-close>Got it</button></div>`);
  $('[data-edit]', s)?.addEventListener('click', () => noteForm(id));
}
function noteForm(id) {
  const ch = S.channels[id];
  const s = sheet(`<h2>📌 Pinned note for ${esc(ch.name)}</h2><form class="form">
    <label><span>Rules or info for this channel</span><textarea name="note" rows="7" maxlength="1500" placeholder="e.g. Only rally calls here. Keep it short.">${esc(ch.note || '')}</textarea></label>
    <p class="fine left">Shows as a bar at the top of the channel. Leave it empty to remove it.</p>
    <div class="row"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn">Save</button></div></form>`);
  $('form', s).onsubmit = async e => {
    e.preventDefault();
    const note = e.target.note.value.trim().slice(0, 1500);
    try { await fb.set(ref(`k5chat/channels/${id}/note`), note || null); closeSheet(); toast(note ? 'Pinned note saved.' : 'Pinned note removed.'); } catch (err) { toast(err.message, true); }
  };
}

// Welcome message and server rules: every player sees it once, and again each time the king changes it.
function showWelcomeOnce() {
  const w = S.welcome;
  if (!w?.text || !S.me || localStorage.getItem('k5chat.welcomeSeen') === String(w.ts)) return;
  if ($('.sheet-wrap')) { setTimeout(showWelcomeOnce, 4000); return; }
  welcomeSheet();
}
function welcomeSheet() {
  const w = S.welcome || {};
  if (w.ts) localStorage.setItem('k5chat.welcomeSeen', String(w.ts));
  const s = sheet(`<div class="welcome"><span class="welcome-logo">${shieldSvg()}</span><h2>${esc(w.title || 'Welcome to Kingdom 500!')}</h2>
    ${w.text ? `<div class="welcome-text">${formatText(w.text).replace(/\n/g, '<br>')}</div>${w.by ? `<p class="fine">From ${esc(w.by)} · ${fmtWhen(w.ts)}</p>` : ''}` : '<p class="fine">No welcome message yet. Write one for new players.</p>'}</div>
    <div class="row">${isKing() ? `<button class="btn ghost" data-edit>✏️ ${w.text ? 'Edit' : 'Write it'}</button>` : ''}<button class="btn" data-close>${w.text ? 'Got it!' : 'Close'}</button></div>`);
  $('[data-edit]', s)?.addEventListener('click', welcomeForm);
}
function welcomeForm() {
  const w = S.welcome || {};
  const s = sheet(`<h2>📜 Welcome & rules</h2><form class="form">
    <label><span>Title</span><input name="title" maxlength="60" value="${esc(w.title || 'Welcome to Kingdom 500!')}"></label>
    <label><span>Message and rules</span><textarea name="text" rows="10" maxlength="3000" required placeholder="Write a hello and your rules, one per line.">${esc(w.text || '')}</textarea></label>
    <p class="fine left">Every player sees this once when they open the app, and again each time you change it. They can read it any time from 📜.</p>
    <div class="row"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn">Save</button></div></form>`);
  $('form', s).onsubmit = async e => {
    e.preventDefault();
    const text = e.target.text.value.trim().slice(0, 3000);
    if (!text) return;
    try {
      await fb.set(ref('k5chat/welcome'), { title: e.target.title.value.trim().slice(0, 60) || 'Welcome!', text, ts: fb.serverTimestamp(), by: S.me.name.slice(0, 24) });
      closeSheet(); toast('Saved. Every player will see it next time they open the app.');
    } catch (err) { toast(err.message, true); }
  };
}

// Status: Online / Idle / Do Not Disturb and a "what I'm doing" line. Lasts until midnight.
function statusSheet() {
  const cur = stOf(S.user.uid);
  const st = { s: cur?.s || 'online', text: cur?.text || '' };
  const s = sheet(`<h2>Set your status</h2>
    <div class="acts st-pres">${Object.entries(PRESENCE).map(([k, [e, l, d]]) => `<button class="act ${st.s === k ? 'on' : ''}" data-s="${k}">${e} ${l}<small>${d}</small></button>`).join('')}</div>
    <h3 class="sec">What are you up to?</h3>
    <div class="chips st-chips">${STATUS_PRESETS.map(p => `<button class="chip ${st.text === p ? 'on' : ''}" data-t="${esc(p)}">${esc(p)}</button>`).join('')}</div>
    <input class="search" maxlength="40" placeholder="Or type your own" value="${esc(st.text)}" data-own>
    <p class="fine left">Your status clears itself at midnight.</p>
    <div class="row"><button class="btn ghost" data-clear>Clear</button><button class="btn" data-save>Save</button></div>`);
  const own = $('[data-own]', s);
  $$('[data-s]', s).forEach(b => b.onclick = () => { st.s = b.dataset.s; $$('[data-s]', s).forEach(x => x.classList.toggle('on', x === b)); });
  $$('[data-t]', s).forEach(b => b.onclick = () => {
    st.text = st.text === b.dataset.t ? '' : b.dataset.t; own.value = st.text;
    $$('[data-t]', s).forEach(x => x.classList.toggle('on', x.dataset.t === st.text));
  });
  own.oninput = () => { st.text = own.value; $$('[data-t]', s).forEach(x => x.classList.toggle('on', x.dataset.t === st.text)); };
  const save = async val => {
    try {
      await fb.set(ref(`k5chat/status/${S.user.uid}`), val);
      closeSheet(); if (S.route.tab === 'me') meView(true);
      toast(val ? 'Status set until midnight.' : 'Status cleared.');
    } catch (e) { toast(e.message, true); }
  };
  $('[data-clear]', s).onclick = () => save(null);
  $('[data-save]', s).onclick = () => {
    const text = st.text.trim().slice(0, 40);
    save(st.s === 'online' && !text ? null : { s: st.s, ...(text ? { text } : {}), until: endOfDay() });
  };
}

function renderChatHead() {
  const head = $('.chat-top'), ch = chan(S.ch);
  if (!head || !ch) return;
  if (ch.dm) {
    const o = ch.other, typing = typingHtml();
    head.innerHTML = `<button class="rail-btn" data-rail aria-label="Channels">☰${sortedChannels().some(([id]) => unread(id)) || dmUnread() ? '<span class="dot"></span>' : ''}</button>
      ${avatar(ch.name, o)}<div class="ch-head"><b>${esc(ch.name)} ${badge(o)}</b><small>${typing || (isOnline(o) ? `<span class="on-dot ${presence(o)}"></span> ${presenceText(o)}${stOf(o)?.text ? ` · ${esc(stOf(o).text)}` : ''}` : esc(lastSeenText(o)))}</small></div>
      <a class="gear" href="#/dm" aria-label="All messages">🏠</a>`;
    $('[data-rail]', head)?.addEventListener('click', openRail);
    return;
  }
  const pins = Object.keys(S.pins).length;
  const otherUnread = sortedChannels().some(([id]) => unread(id));
  const typing = typingHtml();
  head.innerHTML = `<button class="rail-btn" data-rail aria-label="Channels">☰${otherUnread ? '<span class="dot"></span>' : ''}</button>
    <span class="head-circ">${esc(ch.icon || '#')}</span>
    <div class="ch-head"><b>${esc(ch.name)}${S.chmute[S.ch] ? ' <span class="muted-ico" title="Muted">🔕</span>' : ''}</b><small>${typing || `<button class="online-pill" data-online><span class="on-dot"></span>${channelOnline(S.ch)} online</button>${ch.desc ? `<span class="desc">${esc(ch.desc)}</span>` : ''}`}</small></div>
    ${pins ? `<button class="btn sm ghost" data-pins>📌 ${pins}</button>` : ''}
    <button class="gear" data-chmenu aria-label="Channel settings">⚙️</button>`;
  $('[data-pins]', head)?.addEventListener('click', showPins);
  $('[data-rail]', head)?.addEventListener('click', openRail);
  $('[data-online]', head)?.addEventListener('click', () => onlineSheet(S.ch));
  $('[data-chmenu]', head)?.addEventListener('click', () => channelSettings(S.ch));
}

function onlineSheet(chId) {
  const ch = S.channels[chId];
  const list = Object.entries(S.members).filter(([uid]) => isOnline(uid) && (!ch?.private || inner(uid)) && !kickedFrom(chId, uid)).sort((a, b) => a[1].name.localeCompare(b[1].name));
  sheet(`<h2>🟢 Online now · ${list.length}</h2><ul class="members">${list.map(([uid, m]) => `<li><div class="mrow">${avatar(m.name, uid)}<span class="mn"><b>${esc(m.name)} ${badge(uid)}</b></span></div></li>`).join('') || '<p class="fine">Nobody else is online right now.</p>'}</ul>
    <div class="row"><button class="btn ghost" data-close>Close</button></div>`);
}

// Discord-style channel settings: everyone gets Mute and Leave; the king also gets who-can-chat and delete.
function channelSettings(id) {
  const ch = S.channels[id];
  if (!ch) return;
  const muted = Boolean(S.chmute[id]);
  const s = sheet(`<h2>${esc(ch.icon || '#')} ${esc(ch.name)}</h2><div class="acts">
      <button class="act" data-a="mute">${muted ? '🔔 Unmute chat' : '🔕 Mute chat'}<small>${muted ? 'Get notifications from this chat again.' : 'No notifications from this chat, unless someone mentions you.'}</small></button>
      ${id !== 'announce' ? '<button class="act" data-a="leave">🚪 Leave chat<small>Hide it from your list. You can come back any time from 🧭.</small></button>' : ''}
      ${canKickAny() ? `<button class="act" data-a="kick">🚫 Remove players<small>${removedCount(id) ? `${removedCount(id)} removed · tap to add someone back` : 'Take a player out of this channel'}</small></button>` : ''}
      ${isKing() ? `<button class="act" data-a="who">👥 Who can chat here<small>${esc(accessText(ch))}</small></button>` : ''}
      ${isKing() ? `<button class="act" data-a="gal">🖼️ Photo gallery: ${ch.gallery ? 'on' : 'off'}<small>${ch.gallery ? 'Show this channel as normal chat' : 'Show all photos here as a gallery, like Battle Reports'}</small></button>` : ''}
      ${isKing() ? `<button class="act" data-a="note">📌 Pinned note<small>${ch.note ? 'Edit the rules or info at the top of this channel' : 'Add rules or info at the top of this channel'}</small></button>` : ''}
      ${isKing() && id !== 'general' ? '<button class="act danger" data-a="del">🗑️ Delete this channel</button>' : ''}
      <button class="act" data-close>Close</button></div>`);
  $$('[data-a]', s).forEach(b => b.onclick = async () => {
    const a = b.dataset.a, uid = S.user.uid;
    try {
      if (a === 'mute') { await fb.set(ref(`k5chat/chmute/${uid}/${id}`), muted ? null : true); closeSheet(); toast(muted ? 'Chat unmuted.' : 'Chat muted.'); }
      if (a === 'leave') {
        await fb.set(ref(`k5chat/left/${uid}/${id}`), true); closeSheet(); toast(`You left ${ch.name}.`);
        const next = allChannels().find(([cid]) => cid !== id && !S.left[cid])?.[0];
        location.hash = next ? `#/c/${next}` : '#/c';
      }
      if (a === 'note') noteForm(id);
      if (a === 'kick') kickSheet(id);
      if (a === 'gal') { await fb.set(ref(`k5chat/channels/${id}/gallery`), ch.gallery ? null : true); closeSheet(); }
      if (a === 'who') accessEditor(`Who can chat in ${ch.name}?`, ch, async acc => {
        await fb.update(ref(`k5chat/channels/${id}`), { who: acc.who, ranks: acc.ranks, allow: acc.allow });
      });
      if (a === 'del') {
        if (!confirmInline(b, 'delete the channel and all its messages')) return;
        await fb.update(ref('k5chat'), { [`channels/${id}`]: null, [`msgs/${id}`]: null, [`pins/${id}`]: null, [`reacts/${id}`]: null });
        fb.remove(ref(`k5chat/kicks/${id}`)).catch(() => {});
        closeSheet(); location.hash = '#/c';
      }
    } catch (e) { toast(e.message, true); }
  });
}

const removedCount = id => Object.keys(S.kicks?.[id] || {}).filter(uid => S.members[uid]).length;
async function kickUser(id, uid) {
  const m = S.members[uid], ch = S.channels[id];
  if (!m || !ch) return;
  await fb.set(ref(`k5chat/kicks/${id}/${uid}`), { by: S.user.uid, byName: S.me.name, name: String(m.name).slice(0, 24), ts: fb.serverTimestamp() });
  toast(`${m.name} was removed from ${ch.name}.`);
}
async function unkickUser(id, uid) {
  await fb.remove(ref(`k5chat/kicks/${id}/${uid}`));
  toast(`${S.members[uid]?.name || 'The player'} can see ${S.channels[id]?.name || 'the channel'} again.`);
}

// Remove players from one channel (king, R4, R5), and add them back.
function kickSheet(id) {
  const ch = S.channels[id];
  if (!ch) return;
  const st = { q: '' };
  const s = sheet(`<h2>🚫 Remove players from ${esc(ch.icon || '#')} ${esc(ch.name)}</h2><div class="kick"></div>`);
  const draw = () => {
    const kicked = Object.entries(S.kicks?.[id] || {}).filter(([uid]) => S.members[uid]);
    const people = Object.entries(S.members).filter(([uid, m]) => canKick(uid) && !kickedFrom(id, uid) && (!ch.private || inner(uid)) && (!st.q || m.name.toLowerCase().includes(st.q)))
      .sort((a, b) => a[1].name.localeCompare(b[1].name));
    const row = (uid, m, sub, btn) => `<li><div class="mrow"><span class="av-wrap">${avatar(m.name, uid)}</span><span class="mn"><b><span class="${nameCls(uid)}">${esc(m.name)}</span> ${badge(uid)}</b><small>${sub}</small></span>${btn}</div></li>`;
    $('.kick', s).innerHTML = `<p class="fine left">A removed player can no longer see this channel or write in it, until they are added back.</p>
      ${kicked.length ? `<h3 class="sec">Removed · ${kicked.length}</h3><ul class="members">${kicked.map(([uid, k]) => row(uid, S.members[uid], `Removed by ${esc(k.byName || '?')}`, canKick(uid) ? `<button class="btn sm" data-back="${uid}">Add back</button>` : '')).join('')}</ul>` : ''}
      <h3 class="sec">Players in this channel</h3>
      <input class="search" type="search" placeholder="Search players" value="${esc(st.q)}" data-q>
      <ul class="members">${people.map(([uid, m]) => row(uid, m, roleName(uid) + (S.ranks[uid] ? ` · ${S.ranks[uid]}` : ''), `<button class="btn sm ghost danger" data-out="${uid}">Remove</button>`)).join('') || '<p class="fine">No players you can remove here.</p>'}</ul>
      <div class="row"><button class="btn ghost" data-close>Done</button></div>`;
    const q = $('[data-q]', s);
    q.oninput = () => { st.q = q.value.toLowerCase(); const pos = q.value.length; draw(); const n = $('[data-q]', s); n.focus(); n.setSelectionRange(pos, pos); };
    $$('[data-out]', s).forEach(b => b.onclick = async () => {
      if (!confirmInline(b, 'remove')) return;
      try { await kickUser(id, b.dataset.out); draw(); } catch (e) { toast(e.message, true); }
    });
    $$('[data-back]', s).forEach(b => b.onclick = async () => {
      try { await unkickUser(id, b.dataset.back); draw(); } catch (e) { toast(e.message, true); }
    });
  };
  draw();
}

// Pick "everyone" or "only these ranks / players". Used for channels and voice rooms.
function accessEditor(title, current, save) {
  const st = { who: current?.who === 'some' ? 'some' : 'all', ranks: { ...(current?.ranks || {}) }, allow: { ...(current?.allow || {}) }, q: '' };
  const s = sheet(`<h2>${esc(title)}</h2><div class="acc"></div>`);
  const draw = () => {
    const people = Object.entries(S.members).filter(([uid, m]) => !isMod(uid) && (!st.q || m.name.toLowerCase().includes(st.q))).sort((a, b) => a[1].name.localeCompare(b[1].name));
    $('.acc', s).innerHTML = `<div class="seg"><button class="${st.who === 'all' ? 'on' : ''}" data-who="all">Everyone</button><button class="${st.who === 'some' ? 'on' : ''}" data-who="some">Only who I choose</button></div>
      ${st.who === 'some' ? `<p class="fine left">The king and moderators can always. Pick ranks, players, or both:</p>
        <div class="chips">${RANKS.map(r => `<button class="chip ${st.ranks[r] ? 'on' : ''}" data-rank="${r}">${r}</button>`).join('')}</div>
        <input class="search" type="search" placeholder="Search players" value="${esc(st.q)}" data-q>
        <ul class="picks">${people.map(([uid, m]) => `<li><label class="check"><input type="checkbox" data-uid="${uid}" ${st.allow[uid] ? 'checked' : ''}> ${avatar(m.name, uid, 'xs')} ${esc(m.name)} ${badge(uid)}</label></li>`).join('') || '<p class="fine">No players found.</p>'}</ul>` : '<p class="fine left">Every player can chat or speak here.</p>'}
      <div class="row"><button class="btn ghost" data-close>Cancel</button><button class="btn" data-save>Save</button></div>`;
    $$('[data-who]', s).forEach(b => b.onclick = () => { st.who = b.dataset.who; draw(); });
    $$('[data-rank]', s).forEach(b => b.onclick = () => { st.ranks[b.dataset.rank] ? delete st.ranks[b.dataset.rank] : (st.ranks[b.dataset.rank] = true); draw(); });
    $$('[data-uid]', s).forEach(c => c.onchange = () => { c.checked ? (st.allow[c.dataset.uid] = true) : delete st.allow[c.dataset.uid]; });
    const q = $('[data-q]', s);
    if (q) q.oninput = () => { st.q = q.value.toLowerCase(); const pos = q.value.length; draw(); const n = $('[data-q]', s); n.focus(); n.setSelectionRange(pos, pos); };
    $('[data-save]', s).onclick = async () => {
      const some = st.who === 'some';
      try {
        await save({ who: st.who, ranks: some && Object.keys(st.ranks).length ? st.ranks : null, allow: some && Object.keys(st.allow).length ? st.allow : null });
        closeSheet(); toast('Saved.');
      } catch (e) { toast(e.message, true); }
    };
  };
  draw();
}

// Two-tap confirm inside a sheet (no browser pop-ups).
function confirmInline(btn, text) {
  if (btn.dataset.confirming) return true;
  btn.dataset.confirming = '1';
  btn.textContent = `Tap again to ${text}`;
  return false;
}

function showPins() {
  const list = Object.entries(S.pins).sort((a, b) => b[1].ts - a[1].ts);
  const s = sheet(`<h2>📌 Pinned</h2><div class="pins">${list.map(([id, p]) => `<button class="pin" data-go="${id}"><b>${esc(p.name)}</b><span>${esc(p.text)}</span><small>pinned by ${esc(p.by)}</small></button>`).join('')}</div><button class="btn ghost" data-close>Close</button>`);
  $$('[data-go]', s).forEach(b => b.onclick = () => { closeSheet(); S.wantScroll = b.dataset.go; renderMsgs(); });
}

let reCache = { src: null, re: null };
const MENTION_RE = () => {
  if (reCache.src === S.members) return reCache.re;
  reCache = { src: S.members, re: buildMentionRe() };
  return reCache.re;
};
const buildMentionRe = () => {
  const names = Object.values(S.members).map(m => m.name).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!names.length) return null;
  return new RegExp(`@(${names.map(n => esc(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}|everyone)(?![\\p{L}\\p{N}_])`, 'giu');
};

// Mention names are escaped in the text, so match them against the escaped member names.
const uidByName = n => Object.entries(S.members).find(([, m]) => esc(m.name || '').toLowerCase() === n.toLowerCase())?.[0] || '';
// A player's avatar or name in the chat: tap it to open their profile.
const profBtn = (m, inner, cls = '', hidden = false) => S.members[m.uid]
  ? `<button type="button" class="prof-btn ${cls}" data-prof="${m.uid}"${hidden ? ' tabindex="-1" aria-hidden="true"' : ` aria-label="Open the profile of ${esc(S.members[m.uid].name)}"`}>${inner}</button>`
  : inner;

function formatText(text) {
  let h = esc(text);
  h = h.replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
  const re = MENTION_RE();
  if (re) {
    const mine = esc(S.me?.name || '').toLowerCase();
    h = h.replace(re, (all, n) => {
      const cls = `mention ${n.toLowerCase() === mine || n.toLowerCase() === 'everyone' ? 'me' : ''}`;
      const uid = n.toLowerCase() === 'everyone' ? '' : uidByName(n);
      return uid ? `<button type="button" class="${cls} prof-btn" data-prof="${uid}" aria-label="Open the profile of ${n}">@${n}</button>` : `<span class="${cls}">@${n}</span>`;
    });
  }
  h = h.replace(/(^|[\s(>])@(R[1-5])(?![\p{L}\p{N}_])/gu, (all, pre, r) => `${pre}<span class="mention role nc-r${r[1]} ${rankOf(S.user?.uid) === r ? 'me' : ''}">@${r}</span>`);
  return h;
}

function msgText(m) {
  const t = S.tr[`${S.me.lang}:${m.id}`];
  if (typeof t === 'string' && t && !S.orig.has(m.id)) return { html: formatText(t), lang: S.me.lang, note: `🌐 Translated from ${langName(m.lang)} · <button class="link sm" data-orig="${m.id}">Show original</button>` };
  if (typeof t === 'string' && t && S.orig.has(m.id)) return { html: formatText(m.text), lang: m.lang, note: `<button class="link sm" data-orig="${m.id}">Show translation</button>` };
  if (t === undefined && needsTr(m)) return { html: formatText(m.text), note: '<span class="tr-wait">🌐 Translating…</span>' };
  return { html: formatText(m.text), note: '' };
}
const needsTr = m => S.autoTr && S.cfg.translate && m.lang && S.me && m.lang !== S.me.lang && !(m.gif && m.text === GIF_TEXT) && !(m.img && m.text === PHOTO_TEXT);
const GIF_OK = /^https:\/\/(media[0-9]?\.giphy\.com|i\.giphy\.com)\/[A-Za-z0-9_/.-]+\.(gif|webp)$/;
function photoHtml(m) {
  const p = m.img;
  if (!p || !/^[A-Za-z0-9_-]{22}$/.test(p.id)) return '';
  const w = Math.min(280, Number(p.w) || 280), h = Math.round(w * (Number(p.h) || 1) / (Number(p.w) || 1));
  return `<button class="photo-btn" data-photo="${p.id}" aria-label="Open photo, sent by ${esc(S.members[m.uid]?.name || m.name || 'a player')}"><img class="photo" src="/api/chat/photo/${p.id}" width="${w}" height="${h}" style="aspect-ratio:${Number(p.w)}/${Number(p.h)}" alt="${esc(`Photo from ${S.members[m.uid]?.name || m.name || 'a player'}`)}" loading="lazy" decoding="async"></button>`;
}
function gifHtml(m) {
  const g = m.gif;
  if (!g || !GIF_OK.test(g.url)) return '';
  const w = Math.min(260, g.w), h = Math.round(w * g.h / g.w);
  return `<img class="gif" src="${esc(g.url)}" width="${w}" height="${h}" style="aspect-ratio:${Number(g.w)}/${Number(g.h)}" alt="${esc(g.title ? `GIF: ${g.title}` : 'GIF')}" loading="lazy" decoding="async">`;
}

function renderMsgs() {
  const box = $('#msgs');
  if (!box) return;
  const cur = isDM(S.ch) ? null : chan(S.ch);
  if (cur?.gallery && S.gview) return renderGallery(box);
  box.classList.remove('gallery');
  const ann = Boolean(cur?.locked);
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
  let html = '', prev = null;
  for (const m of S.msgs) {
    const day = fmtDay(m.ts);
    if (!prev || fmtDay(prev.ts) !== day) html += `<div class="day"><span>${day}</span></div>`;
    const grouped = !ann && prev && prev.uid === m.uid && m.ts - prev.ts < 5 * 60000 && !m.reply && fmtDay(prev.ts) === day;
    const mentioned = m.mentions?.[S.user.uid] || m.everyone || (rankOf(S.user.uid) && m.ranks?.[rankOf(S.user.uid)]);
    const t = msgText(m);
    const reacts = Object.entries(S.reacts[m.id] || {}).filter(([k, v]) => REACTS[k] && v && Object.keys(v).length && !(m.rally && k === 'axe'));
    const rxHtml = reacts.length ? `<div class="reacts">${reacts.map(([k, v]) => `<button class="rx ${v[S.user.uid] ? 'on' : ''}" data-rx="${k}" data-mid="${m.id}" aria-label="${k} reaction, ${Object.keys(v).length}${v[S.user.uid] ? ', including you' : ''}">${REACTS[k]} ${Object.keys(v).length}</button>`).join('')}</div>` : '';
    const actsHtml = `<span class="hover-acts">${canPost() ? `<button class="more" data-reply="${m.id}" aria-label="Reply" title="Reply">↩️</button>` : ''}<button class="more" data-more="${m.id}" aria-label="Message options" title="More">⋯</button></span>`;
    // Announcements: a big, serious card instead of a chat line.
    if (ann && !m.poll && !m.rally && !m.game) {
      const plain = (m.gif && m.text === GIF_TEXT) || (m.img && m.text === PHOTO_TEXT);
      html += `<div class="msg-row ann" data-id="${m.id}"><div class="ann-card">
        <div class="ann-label"><span>📢 ANNOUNCEMENT</span>${S.pins[m.id] ? '<span>📌 Pinned</span>' : ''}</div>
        ${m.reply ? quoteHtml(m.reply) : ''}
        ${plain ? '' : `<div class="ann-text"${t.lang ? ` lang="${esc(t.lang)}"` : ''}>${t.html}</div>${t.note ? `<div class="tr-note">${t.note}</div>` : ''}`}
        ${m.gif ? gifHtml(m) : ''}${m.img ? photoHtml(m) : ''}
        <div class="ann-foot">${profBtn(m, `${avatar(m.name, m.uid, 'xs')}<b class="${nameCls(m.uid)}" style="--h:${hue(m.uid)}">${esc(S.members[m.uid]?.name || m.name)}</b>`)}${badge(m.uid)}<time>${fmtDay(m.ts)} · ${fmtTime(m.ts)}</time></div>
        ${rxHtml}</div>${actsHtml}</div>`;
      prev = m;
      continue;
    }
    html += `<div class="msg-row ${grouped ? 'grouped' : ''} ${mentioned ? 'mentioned' : ''} ${m.uid === S.user.uid ? 'mine' : ''}" data-id="${m.id}">
      ${grouped ? `<span class="t-side">${fmtTime(m.ts)}</span><span class="sr">${esc(S.members[m.uid]?.name || m.name)}, ${fmtTime(m.ts)}:</span>` : profBtn(m, avatar(m.name, m.uid), 'av-btn', true)}
      <div class="bubble">
        ${grouped ? '' : `<div class="who">${profBtn(m, `<b class="${nameCls(m.uid)}" style="--h:${hue(m.uid)}">${esc(S.members[m.uid]?.name || m.name)}</b>`)}${badge(m.uid)}<time>${fmtTime(m.ts)}</time>${S.pins[m.id] ? '<span class="pinned" title="Pinned">📌</span>' : ''}</div>`}
        ${m.reply ? quoteHtml(m.reply) : ''}
        ${m.gif ? gifHtml(m) : ''}${m.img ? photoHtml(m) : ''}${m.poll ? pollHtml(m) : ''}${m.rally ? rallyHtml(m) : ''}${m.game ? gameHtml(m) : ''}${m.help ? helpHtml(m) : ''}
        ${(m.gif && m.text === GIF_TEXT) || (m.img && m.text === PHOTO_TEXT) || m.poll || m.rally || m.game || m.help ? '' : `<div class="text"${t.lang ? ` lang="${esc(t.lang)}"` : ''}>${t.html}</div>${t.note ? `<div class="tr-note">${t.note}</div>` : ''}`}
        ${rxHtml}
      </div>
      ${actsHtml}
      <span class="swipe-ico" aria-hidden="true">↩️</span>
    </div>`;
    prev = m;
  }
  if (!html) html = S.loaded ? `<div class="empty-chat">${isDM(S.ch) ? '👋' : esc(chan(S.ch)?.icon || '💬')}<p>${isDM(S.ch) ? `This is the start of your chat with ${esc(chan(S.ch)?.name || '')}.` : 'No messages yet. Say hello!'}</p></div>` : '<div class="empty-chat"><p>Loading…</p></div>';
  box.innerHTML = html;
  // Screen readers: say new messages from other players out loud (the list itself is not a live region,
  // because it is redrawn on every change).
  const last = S.msgs[S.msgs.length - 1];
  if (last && S.loaded && box.dataset.last && box.dataset.last !== last.id && last.uid !== S.user.uid && !document.hidden) {
    const lt = msgText(last).html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    announce(`${S.members[last.uid]?.name || last.name}: ${last.poll ? 'poll' : last.rally ? 'rally' : lt || (last.img ? 'photo' : last.gif ? 'GIF' : 'message')}`);
  }
  if (S.loaded) box.dataset.last = last?.id || '';
  if (S.wantScroll && S.wantScroll !== 'bottom' && S.loaded) {
    const el = box.querySelector(`[data-id="${CSS.escape(S.wantScroll)}"]`);
    if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); }
    S.wantScroll = null;
  } else if (S.wantScroll === 'bottom' || nearBottom) {
    box.scrollTop = box.scrollHeight;
    if (S.loaded) S.wantScroll = null;
  }
  if (!box.dataset.wired) wireMsgs(box);
  queueTranslations();
}

function wireMsgs(box) {
  box.dataset.wired = '1';
  // Keep the newest message in sight when the list gets shorter: the phone keyboard opening,
  // the composer growing, a reply bar showing. If the player was reading the bottom, stay there.
  box._stick = true;
  box.addEventListener('scroll', () => { box._stick = box.scrollHeight - box.scrollTop - box.clientHeight < 40; }, { passive: true });
  if (window.ResizeObserver) {
    let h = box.clientHeight;
    new ResizeObserver(() => {
      if (box.clientHeight !== h && box._stick) box.scrollTop = box.scrollHeight;
      h = box.clientHeight;
    }).observe(box);
  }
  box.addEventListener('click', e => {
    const prof = e.target.closest('[data-prof]');
    if (prof) return memberSheet(prof.dataset.prof);
    const rx = e.target.closest('[data-rx]');
    if (rx) return toggleReact(rx.dataset.mid, rx.dataset.rx);
    const orig = e.target.closest('[data-orig]');
    if (orig) { const id = orig.dataset.orig; S.orig.has(id) ? S.orig.delete(id) : S.orig.add(id); renderMsgs(); return; }
    const go = e.target.closest('[data-go]');
    if (go) { S.wantScroll = go.dataset.go; renderMsgs(); return; }
    const vote = e.target.closest('[data-vote]');
    if (vote) return castVote(vote.dataset.mid, vote.dataset.vote);
    const join = e.target.closest('[data-rallyjoin]');
    if (join) return toggleReact(join.dataset.rallyjoin, 'axe');
    const ph = e.target.closest('[data-photo]');
    if (ph) return openPhoto(ph.dataset.photo);
    const more = e.target.closest('[data-more]');
    if (more) return msgMenu(more.dataset.more);
    const rp = e.target.closest('[data-reply]');
    if (rp) return startReply(rp.dataset.reply);
    const hb = e.target.closest('[data-hclaim], [data-hedit], [data-hdone]');
    if (hb) {
      if (hb.dataset.hedit) return helpForm(hb.dataset.hedit);
      return helpAction(hb.dataset.hclaim ? 'claim' : 'done', hb.dataset.hclaim || hb.dataset.hdone);
    }
  });
  // Discord on phones: hold a message for the menu, swipe it left to reply.
  let t = null;
  box.addEventListener('touchstart', e => {
    const row = e.target.closest('.msg-row');
    if (!row || e.touches.length !== 1 || e.target.closest('a, [data-prof], .poll, .rally, .help-acts') || box.classList.contains('gallery')) { t = null; return; }
    t = { row, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, mode: null };
    t.timer = setTimeout(() => {
      if (!t || t.mode) return;
      t.mode = 'hold'; navigator.vibrate?.(15);
      row.classList.add('held'); setTimeout(() => row.classList.remove('held'), 350);
      msgMenu(row.dataset.id);
    }, 450);
  }, { passive: true });
  box.addEventListener('touchmove', e => {
    if (!t) return;
    const dx = e.touches[0].clientX - t.x, dy = e.touches[0].clientY - t.y;
    if (!t.mode) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      clearTimeout(t.timer);
      t.mode = dx < 0 && Math.abs(dx) > Math.abs(dy) * 1.5 && canPost() ? 'swipe' : 'scroll';
    }
    if (t.mode === 'swipe') {
      e.preventDefault();
      t.dx = Math.max(-90, Math.min(0, dx));
      t.row.style.transform = `translateX(${t.dx}px)`;
      t.row.classList.toggle('swipe-ready', t.dx <= -60);
    }
  }, { passive: false });
  const end = () => {
    if (!t) return;
    clearTimeout(t.timer);
    if (t.mode === 'swipe') {
      const { row, dx } = t;
      row.classList.add('snap'); row.style.transform = ''; row.classList.remove('swipe-ready');
      setTimeout(() => row.classList.remove('snap'), 200);
      if (dx <= -60) { navigator.vibrate?.(10); startReply(row.dataset.id); }
    }
    t = null;
  };
  box.addEventListener('touchend', end, { passive: true });
  box.addEventListener('touchcancel', end, { passive: true });
  box.addEventListener('contextmenu', e => {
    const row = e.target.closest('.msg-row, .gal-item');
    if (!row || e.target.closest('a')) return;
    e.preventDefault();
    if (!$('.sheet-wrap')) msgMenu(row.dataset.id);
  });
}

// Gallery channels (Battle Reports): every screenshot in a grid, newest first.
function renderGallery(box) {
  const pics = S.msgs.filter(m => m.img && /^[A-Za-z0-9_-]{22}$/.test(m.img.id)).reverse();
  box.classList.add('gallery');
  box.innerHTML = pics.length ? `<div class="gal-grid">${pics.map(m => `<button class="gal-item" data-photo="${m.img.id}" data-id="${m.id}">
      <img src="/api/chat/photo/${m.img.id}" alt="Battle report" loading="lazy" decoding="async">
      <span class="gal-cap"><b class="${nameCls(m.uid)}">${esc(S.members[m.uid]?.name || m.name)}</b>${m.text !== PHOTO_TEXT ? ` ${esc(m.text.slice(0, 60))}` : ''}<small>${fmtDay(m.ts)} · ${fmtTime(m.ts)}</small></span></button>`).join('')}</div>`
    : `<div class="empty-chat">📸<p>${S.loaded ? 'No battle reports yet. Tap ＋ and send a screenshot.' : 'Loading…'}</p></div>`;
  if (!box.dataset.wired) wireMsgs(box);
}

// Help requests: "Need 5M food". Teammates tap "I can help"; the asker can edit the text or mark it done.
function helpHtml(m) {
  const h = S.help[m.id], need = h?.need || m.text.replace(/^🆘\s*/u, '');
  const claims = Object.entries(h?.claims || {}), mine = m.uid === S.user.uid, iHelp = Boolean(h?.claims?.[S.user.uid]);
  const owner = mine || isMod();
  return `<div class="help-card ${h?.done ? 'done' : ''}"><div class="help-h">${h?.done ? '✅ Done, thanks!' : '🆘 Help request'}</div>
    <div class="help-need">${formatText(need)}</div>
    ${claims.length ? `<div class="help-who">🙋 ${claims.map(([u, n]) => `<b class="${nameCls(u)}">${esc(S.members[u]?.name || n)}</b>`).join(', ')} ${claims.length === 1 ? 'is' : 'are'} helping</div>` : ''}
    ${h ? `<div class="help-acts">${!h.done && !mine ? `<button class="btn sm ${iHelp ? 'ghost' : ''}" data-hclaim="${m.id}">${iHelp ? '✓ You are helping' : '🙋 I can help'}</button>` : ''}
      ${owner && !h.done ? `<button class="btn sm ghost" data-hedit="${m.id}">✏️ Edit</button>` : ''}
      ${owner ? `<button class="btn sm ghost" data-hdone="${m.id}">${h.done ? '↩️ Reopen' : '✅ Done'}</button>` : ''}</div>` : ''}
  </div>`;
}
function helpForm(mid) {
  const h = mid ? S.help[mid] : null;
  const s = sheet(`<h2>🆘 ${mid ? 'Edit help request' : 'Ask for help'}</h2><form class="form">
    <label><span>What do you need?</span><textarea name="need" rows="4" maxlength="300" required placeholder="e.g. Need 5M food for my Hall upgrade. Send to X:123 Y:456">${esc(h?.need || '')}</textarea></label>
    <p class="fine left">Write anything. You can change it later with ✏️ Edit.</p>
    <div class="row"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn">${mid ? 'Save' : 'Ask for help'}</button></div></form>`);
  $('form', s).onsubmit = async e => {
    e.preventDefault();
    const need = e.target.need.value.trim().slice(0, 300);
    if (!need) return;
    closeSheet();
    if (!mid) return sendMessage(`🆘 ${need}`, null, null, { help: need });
    try { await fb.set(ref(`k5chat/help/${S.ch}/${mid}/need`), need); toast('Help request updated.'); } catch (err) { toast(err.message, true); }
  };
}
async function helpAction(kind, mid) {
  const h = S.help[mid];
  if (!h) return;
  const base = `k5chat/help/${S.ch}/${mid}`;
  try {
    if (kind === 'claim') await fb.set(ref(`${base}/claims/${S.user.uid}`), h.claims?.[S.user.uid] ? null : S.me.name.slice(0, 24));
    if (kind === 'done') await fb.set(ref(`${base}/done`), h.done ? null : true);
  } catch (e) { toast(e.message, true); }
}

function startReply(id) {
  const m = S.msgs.find(x => x.id === id);
  if (!m || !canPost()) return;
  S.reply = { id, uid: m.uid, name: (S.members[m.uid]?.name || m.name).slice(0, 24), text: (m.text || '…').slice(0, 140) };
  closeSheet(); renderComposerState(); $('#inp')?.focus();
}
function quoteHtml(r) {
  return `<button class="quote" data-go="${esc(r.id)}"><span class="q-curve"></span>${avatar(r.name, r.uid || r.name, 'xs')}<b class="${r.uid ? nameCls(r.uid) : ''}" style="--h:${hue(r.uid || r.name)}">${esc(r.name)}</b><span class="q-t">${esc(r.text)}</span></button>`;
}

async function toggleReact(id, key) {
  const r = ref(`${P(S.ch, 'reacts')}/${id}/${key}/${S.user.uid}`);
  const on = S.reacts[id]?.[key]?.[S.user.uid];
  try { on ? await fb.remove(r) : await fb.set(r, true); } catch (e) { toast(e.message, true); }
}

function msgMenu(id) {
  const m = S.msgs.find(x => x.id === id);
  if (!m) return;
  const mine = m.uid === S.user.uid, mod = isMod();
  const targetIsMod = ['mod', 'king'].includes(S.roles[m.uid]);
  const canModerate = mod && !mine && S.roles[m.uid] !== 'king' && !shielded(m.uid) && (isKing() || !targetIsMod);
  const s = sheet(`<div class="rx-pick">${Object.entries(REACTS).map(([k, e]) => `<button data-rx="${k}" class="${S.reacts[id]?.[k]?.[S.user.uid] ? 'on' : ''}" aria-label="${k}">${e}</button>`).join('')}</div>
    <div class="sheet-quote"><b class="${nameCls(m.uid)}">${esc(m.name)}</b> ${esc(m.text.slice(0, 140))}</div>
    <div class="acts">
      ${canPost() ? '<button class="act" data-a="reply">↩️ Reply</button>' : ''}
      <button class="act" data-a="copy">📋 Copy text</button>
      ${mod && !isDM(S.ch) ? `<button class="act" data-a="pin">${S.pins[id] ? '📌 Unpin' : '📌 Pin'}</button>` : ''}
      ${mine || (mod && !isDM(S.ch)) ? `<button class="act danger" data-a="del">🗑️ Delete message${!mine ? `<small>Delete ${esc(m.name)}'s message for everyone</small>` : ''}</button>` : ''}
      ${!isDM(S.ch) && canKick(m.uid) && !kickedFrom(S.ch, m.uid) ? `<button class="act danger" data-a="kick">🚫 Remove ${esc(m.name)} from this channel<small>They will no longer see it or write in it</small></button>` : ''}
      ${canModerate && !isDM(S.ch) ? `<button class="act" data-a="mute1">🔇 Mute ${esc(m.name)} for 1 hour</button><button class="act" data-a="mute24">🔇 Mute for 24 hours</button><button class="act danger" data-a="ban">⛔ Ban ${esc(m.name)}</button>` : ''}
    </div>`);
  $$('[data-rx]', s).forEach(b => b.onclick = () => { toggleReact(id, b.dataset.rx); closeSheet(); });
  $$('[data-a]', s).forEach(b => b.onclick = async () => {
    const a = b.dataset.a;
    try {
      if (a === 'reply') { startReply(id); return; }
      if (a === 'copy') { await navigator.clipboard.writeText(m.text); toast('Copied'); closeSheet(); return; }
      if (a === 'pin') {
        await fb.set(ref(`k5chat/pins/${S.ch}/${id}`), S.pins[id] ? null : { name: m.name, text: m.text, ts: Date.now(), by: S.me.name });
        closeSheet(); return;
      }
      if (a === 'del') {
        if (!confirmInline(b, 'delete')) return;
        if (isDM(S.ch)) await fb.remove(ref(`${P(S.ch, 'msgs')}/${id}`));
        else await fb.update(ref('k5chat'), { [`msgs/${S.ch}/${id}`]: null, ...(S.pins[id] && mod ? { [`pins/${S.ch}/${id}`]: null } : {}) });
        closeSheet(); return;
      }
      if (a === 'kick') { if (!confirmInline(b, `remove ${m.name}`)) return; await kickUser(S.ch, m.uid); closeSheet(); return; }
      if (a === 'mute1' || a === 'mute24') { await muteUser(m.uid, a === 'mute1' ? 1 : 24); closeSheet(); return; }
      if (a === 'ban') { if (!confirmInline(b, `ban ${m.name}`)) return; await banUser(m.uid, m.name); closeSheet(); }
    } catch (e) { toast(e.message, true); }
  });
}

const canPost = () => { const ch = chan(S.ch); return ch && (!ch.locked || isMod()) && allowedIn(ch) && !mutedUntil(); };

function renderComposer() {
  const wrap = $('.composer-wrap');
  if (!wrap) return;
  wrap.innerHTML = `<div class="reply-bar" hidden></div><div class="suggest" hidden></div>
    <form class="composer" autocomplete="off"><button type="button" class="gif-btn plus" data-plus aria-label="Photo, GIF, poll or rally">＋</button><input type="file" accept="image/*" data-file hidden><textarea id="inp" rows="1" maxlength="1000" placeholder="Message" enterkeyhint="send" autocapitalize="sentences" autocorrect="on" spellcheck="true"></textarea><button class="send" aria-label="Send">➤</button></form>
    <div class="locked-note" hidden></div>`;
  const form = $('.composer', wrap), inp = $('#inp', wrap);
  const grow = () => { inp.style.height = 'auto'; inp.style.height = Math.min(inp.scrollHeight, 140) + 'px'; };
  inp.addEventListener('input', () => { grow(); suggestMentions(inp); inp.value.trim() ? typingPing() : typingStop(); });
  inp.addEventListener('blur', () => typingStop());
  // The keyboard slides up over ~300ms and phones report its size in steps, so pin again as it settles.
  // On a phone the tab bar also hides while typing, so the keyboard leaves more room for the chat.
  inp.addEventListener('focus', () => { $('.shell')?.classList.add('kb-open'); pinChat(); [120, 320, 600].forEach(t => setTimeout(pinChat, t)); });
  inp.addEventListener('blur', () => $('.shell')?.classList.remove('kb-open'));
  // Tapping Send keeps the keyboard up instead of closing and reopening it.
  $('.send', wrap)?.addEventListener('mousedown', e => { if (document.activeElement === inp) e.preventDefault(); });
  const file = $('[data-file]', wrap);
  $('[data-plus]', wrap)?.addEventListener('click', () => plusMenu(file));
  file?.addEventListener('change', () => { const f = file.files?.[0]; file.value = ''; if (f) photoSheet(f); });
  inp.addEventListener('paste', e => {
    const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/'));
    if (f && S.cfg.photos) { e.preventDefault(); photoSheet(f); }
  });
  inp.addEventListener('keydown', e => {
    const sug = $('.suggest:not([hidden]) button.on', wrap);
    if (sug && (e.key === 'Enter' || e.key === 'Tab')) { e.preventDefault(); sug.click(); return; }
    if (e.key === 'Enter' && !e.shiftKey && wide()) { e.preventDefault(); form.requestSubmit(); }
  });
  form.onsubmit = async e => {
    e.preventDefault();
    const text = inp.value.trim();
    if (!text) return;
    if (coolWait()) { showCooldown(); return; }
    inp.value = ''; grow(); $('.suggest', wrap).hidden = true; typingStop();
    if (/^\/(roll|dice)$/i.test(text)) { await playGame('dice'); inp.focus(); return; }
    if (/^\/(flip|coin)$/i.test(text)) { await playGame('coin'); inp.focus(); return; }
    await sendMessage(text);
    inp.focus();
  };
  renderComposerState();
}

function renderComposerState() {
  const wrap = $('.composer-wrap');
  if (!wrap) return;
  const ch = chan(S.ch), form = $('.composer', wrap), note = $('.locked-note', wrap), bar = $('.reply-bar', wrap);
  const mu = mutedUntil();
  const blocked = ch?.locked && !isMod() ? `📢 Only the king and moderators can post in ${esc(ch.name)}.`
    : ch && !allowedIn(ch) ? `🔒 Only chosen players can chat in ${esc(ch.name)} (${esc(accessText(ch))}).`
    : mu ? `🔇 You are muted until ${fmtTime(mu)}.` : '';
  form.hidden = Boolean(blocked); note.hidden = !blocked; note.innerHTML = blocked;
  const inp = $('#inp', wrap);
  if (inp) inp.placeholder = `Message ${ch ? ch.name : ''}`;
  if (S.reply && !blocked) {
    bar.hidden = false;
    bar.innerHTML = `<span>Replying to <b class="${S.reply.uid ? nameCls(S.reply.uid) : ''}">${esc(S.reply.name)}</b> <i>${esc(S.reply.text.slice(0, 80))}</i></span><button class="mini" aria-label="Cancel reply">✕</button>`;
    $('button', bar).onclick = () => { S.reply = null; renderComposerState(); };
  } else bar.hidden = true;
}

function suggestMentions(inp) {
  const box = $('.suggest');
  const before = inp.value.slice(0, inp.selectionStart);
  const m = before.match(/@([\p{L}\p{N}_ .-]{0,24})$/u);
  if (!m) { box.hidden = true; return; }
  const q = m[1].toLowerCase();
  const list = Object.entries(S.members).filter(([uid, mm]) => uid !== S.user.uid && mm.name.toLowerCase().startsWith(q)).slice(0, 6);
  if (canRally() && !isDM(S.ch) && q.startsWith('r')) RANKS.filter(r => r.toLowerCase().startsWith(q)).reverse().forEach(r => list.unshift([`rank:${r}`, { name: r }]));
  if (isMod() && !isDM(S.ch) && 'everyone'.startsWith(q)) list.unshift(['everyone', { name: 'everyone' }]);
  if (!list.length) { box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = list.map(([uid, mm], i) => `<button type="button" class="${i ? '' : 'on'}" data-uid="${uid}">${uid === 'everyone' ? '📣' : uid.startsWith('rank:') ? '🏷️' : avatar(mm.name, uid, 'xs')} <span class="${uid.startsWith('rank:') ? `nc-r${mm.name[1]}` : nameCls(uid)}">${esc(mm.name)}</span>${uid === 'everyone' ? ' <small>notifies all</small>' : uid.startsWith('rank:') ? ` <small>notifies every ${mm.name}</small>` : ''}</button>`).join('');
  $$('button', box).forEach(b => b.onmousedown = b.onclick = e => {
    e.preventDefault();
    const name = b.dataset.uid === 'everyone' ? 'everyone' : b.dataset.uid.startsWith('rank:') ? b.dataset.uid.slice(5) : S.members[b.dataset.uid].name;
    const start = before.length - m[0].length;
    inp.value = `${inp.value.slice(0, start)}@${name} ${inp.value.slice(inp.selectionStart)}`;
    const pos = start + name.length + 2;
    inp.setSelectionRange(pos, pos); inp.focus(); box.hidden = true;
  });
}

// ---------- spam limit ----------
// The database rules allow at most RATE_N messages in any RATE_MS per player (channels and DMs together).
// Each message also stamps one of five slots in k5chat/rate/<uid>; the slot it reuses must be RATE_MS old.
const RATE_N = 5, RATE_MS = 5000;
const nextSlot = () => (S.rate?.i == null ? '0' : String((Number(S.rate.i) + 1) % RATE_N));
// Milliseconds until the next message is allowed (0 = send now).
function coolWait() {
  const last = Number(S.rate?.[nextSlot()]) || 0;
  return Math.max(0, last + RATE_MS - (Date.now() + (S.clockSkew || 0)));
}
let coolTimer;
function showCooldown() {
  const wrap = $('.composer-wrap');
  if (!wrap) { toast(`Slow down a little: you can send again in ${Math.ceil(coolWait() / 1000)}s.`, true); return; }
  let note = $('.cool-note', wrap);
  if (!note) { note = document.createElement('div'); note.className = 'cool-note'; note.setAttribute('role', 'status'); wrap.prepend(note); }
  const send = $('.composer .send', wrap);
  clearInterval(coolTimer);
  const tick = () => {
    const left = coolWait();
    if (!left || !note.isConnected) {
      clearInterval(coolTimer); note.remove();
      if (send) send.disabled = false;
      return;
    }
    note.innerHTML = `🐢 <b>Easy, warrior!</b> Max ${RATE_N} messages in ${RATE_MS / 1000} seconds. You can send again in <b>${Math.ceil(left / 1000)}s</b>.`;
    if (send) send.disabled = true;
  };
  tick(); coolTimer = setInterval(tick, 250);
}

async function sendMessage(text, gif, img, extra = {}) {
  if (S.rate === undefined) S.rate = (await fb.get(ref(`k5chat/rate/${S.user.uid}`)).catch(() => null))?.val() || {};
  if (coolWait()) { showCooldown(); return false; }
  const dm = isDM(S.ch);
  const mentions = {};
  let everyone = false;
  const lower = text.toLowerCase();
  for (const [uid, m] of Object.entries(S.members)) {
    const n = `@${m.name.toLowerCase()}`;
    const at = lower.indexOf(n);
    if (at >= 0 && !/[\p{L}\p{N}_]/u.test(lower.charAt(at + n.length)) && uid !== S.user.uid) mentions[uid] = true;
  }
  if (isMod() && !dm && /@everyone\b/i.test(text)) everyone = true;
  const ranks = {};
  if (!dm && canRally()) for (const r of RANKS) if (new RegExp(`@${r}(?![\\p{L}\\p{N}_])`, 'u').test(text)) ranks[r] = true;
  if (S.reply && S.msgs.find(x => x.id === S.reply.id)?.uid !== S.user.uid) {
    const ru = S.msgs.find(x => x.id === S.reply.id)?.uid;
    if (ru) mentions[ru] = true;
  }
  const msg = { uid: S.user.uid, name: S.me.name, text: text.slice(0, 1000), ts: fb.serverTimestamp(), lang: S.me.lang };
  if (S.reply) msg.reply = S.reply;
  if (Object.keys(mentions).length && !dm) msg.mentions = mentions;
  if (extra.poll && !dm) msg.poll = extra.poll;
  if (extra.rally && !dm) msg.rally = extra.rally;
  if (everyone) msg.everyone = true;
  if (Object.keys(ranks).length) msg.ranks = ranks;
  if (extra.game) msg.game = extra.game;
  if (extra.help && !dm) msg.help = true;
  if (gif) msg.gif = { url: gif.url, w: gif.w, h: gif.h };
  if (img) msg.img = { id: img.id, w: img.w, h: img.h };
  S.reply = null; renderComposerState();
  S.wantScroll = 'bottom';
  try {
    const ch = S.ch;
    const r = fb.push(ref(P(ch, 'msgs')));
    // Message, help request and spam-limit stamp go in one write, so the rules can check them together.
    const slot = nextSlot(), me = S.user.uid;
    const up = { [`${P(ch, 'msgs').slice('k5chat/'.length)}/${r.key}`]: msg, [`rate/${me}/i`]: slot, [`rate/${me}/${slot}`]: fb.serverTimestamp(), [`rate/${me}/m`]: r.key };
    if (msg.help) up[`help/${ch}/${r.key}`] = { uid: me, need: extra.help.slice(0, 300) };
    await fb.update(ref('k5chat'), up);
    if (dm) {
      const o = dmOther(ch), me = S.user.uid, last = msg.text.slice(0, 80);
      fb.update(ref('k5chat/dmIndex'), { [`${me}/${o}`]: { ts: fb.serverTimestamp(), last, from: me }, [`${o}/${me}`]: { ts: fb.serverTimestamp(), last, from: me } }).catch(e => console.warn(e));
      api('notify', { dm: o, id: r.key }).catch(() => {});
    } else api('notify', { ch, id: r.key }).catch(() => {});
  } catch (e) {
    if (/permission/i.test(e.message) && coolWait()) showCooldown();
    else toast(/permission/i.test(e.message) ? 'You cannot post here right now.' : e.message, true);
    return false;
  }
  return true;
}

// ---------- photos ----------
// Shrinks a photo on the device (longest side 1600px, about 100-300 KB) before it is uploaded.
async function compressPhoto(file) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That file is not a photo.')); i.src = URL.createObjectURL(file); });
  }
  const sw = src.width, sh = src.height;
  if (!sw || !sh) throw new Error('That file is not a photo.');
  for (const [max, q] of [[1600, 0.8], [1280, 0.72], [1024, 0.65], [800, 0.6]]) {
    const scale = Math.min(1, max / Math.max(sw, sh));
    const w = Math.round(sw * scale), h = Math.round(sh * scale);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.drawImage(src, 0, 0, w, h);
    let blob = await new Promise(r => c.toBlob(r, 'image/webp', q));
    if (!blob || blob.type !== 'image/webp') blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= 650 * 1024) return { blob, w, h };
  }
  throw new Error('That photo is too big.');
}

// Profile picture: cut to a centered square, 256 x 256, and stored like a chat photo.
async function squarePic(file) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That file is not a photo.')); i.src = URL.createObjectURL(file); });
  }
  const sw = src.width, sh = src.height, side = Math.min(sw, sh), size = Math.min(256, side);
  if (!side) throw new Error('That file is not a photo.');
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, size, size);
  g.drawImage(src, (sw - side) / 2, (sh - side) / 2, side, side, 0, 0, size, size);
  let blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.85));
  if (!blob || blob.type !== 'image/webp') blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
  if (!blob) throw new Error('That photo could not be read.');
  return blob;
}

async function setProfilePic(file) {
  if (!file.type.startsWith('image/')) { toast('Pick a photo.', true); return; }
  toast('Uploading picture…');
  try {
    const { id } = await api('photo', await squarePic(file));
    await fb.set(ref(`k5chat/members/${S.user.uid}/pic`), id);
    toast('Profile picture saved.');
    if (S.route.tab === 'me') meView(true);
  } catch (e) { toast(e.message, true); }
}

async function photoSheet(file) {
  if (!canPost()) return;
  if (!file.type.startsWith('image/')) { toast('Only photos can be sent.', true); return; }
  const url = URL.createObjectURL(file);
  const s = sheet(`<h2>Send photo</h2><img class="photo-prev" src="${url}" alt="">
    <form class="form photo-form"><input name="cap" maxlength="500" placeholder="Add a caption (optional)" enterkeyhint="send">
    <div class="row"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn" data-send>Send</button></div></form>`);
  $('form', s).onsubmit = async e => {
    e.preventDefault();
    if (coolWait()) { toast(`Slow down a little: you can send again in ${Math.ceil(coolWait() / 1000)}s.`, true); return; }
    const btn = $('[data-send]', s); btn.disabled = true; btn.textContent = 'Sending…';
    try {
      const { blob, w, h } = await compressPhoto(file);
      const { id } = await api('photo', blob);
      const cap = e.target.cap.value.trim();
      closeSheet();
      await sendMessage(cap || PHOTO_TEXT, null, { id, w, h });
    } catch (err) { btn.disabled = false; btn.textContent = 'Send'; toast(err.message, true); }
    finally { URL.revokeObjectURL(url); }
  };
}

function openPhoto(id) {
  const wrap = document.createElement('div');
  wrap.className = 'viewer';
  wrap.innerHTML = `<img src="/api/chat/photo/${id}" alt="Photo"><button class="viewer-x" aria-label="Close">✕</button>`;
  wrap.onclick = () => wrap.remove();
  document.body.appendChild(wrap);
}

// ---------- ➕ menu, polls, rally alerts ----------
function plusMenu(file) {
  const dm = isDM(S.ch);
  const s = sheet(`<div class="acts">
    ${S.cfg.photos ? '<button class="act" data-p="photo">📷 Photo<small>Send a picture from your phone</small></button>' : ''}
    ${S.cfg.gifs ? '<button class="act" data-p="gif">🎞️ GIF<small>Search GIPHY</small></button>' : ''}
    ${!dm ? '<button class="act" data-p="poll">📊 Poll<small>Ask a question, everyone votes</small></button>' : ''}
    ${!dm ? '<button class="act" data-p="help">🆘 Ask for help<small>e.g. Need 5M food. Teammates tap “I can help”</small></button>' : ''}
    <button class="act" data-p="dice">🎲 Roll a dice<small>Or type /roll</small></button>
    <button class="act" data-p="coin">🪙 Flip a coin<small>Or type /flip</small></button>
    ${!dm && canRally() ? '<button class="act rally-act" data-p="rally">⚔️ Rally alert<small>Urgent ping to every player, even muted ones</small></button>' : ''}
    <button class="act" data-close>Cancel</button></div>`);
  $$('[data-p]', s).forEach(b => b.onclick = () => {
    const what = b.dataset.p; closeSheet();
    if (what === 'photo') file.click();
    if (what === 'gif') gifPicker();
    if (what === 'poll') pollForm();
    if (what === 'rally') rallyForm();
    if (what === 'dice' || what === 'coin') playGame(what);
    if (what === 'help') helpForm();
  });
}

// Dice roll and coin flip: the result is picked once, on the roller's phone, and saved in the message.
const DIE = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
function playGame(k) {
  if (!canPost()) return;
  const n = crypto.getRandomValues(new Uint32Array(1))[0];
  const game = k === 'dice' ? { k, v: (n % 6) + 1 } : { k, v: n % 2 ? 'heads' : 'tails' };
  const text = k === 'dice' ? `🎲 rolled a ${game.v}` : `🪙 flipped ${game.v === 'heads' ? 'Heads' : 'Tails'}`;
  return sendMessage(text, null, null, { game });
}
function gameHtml(m) {
  const g = m.game, fresh = Date.now() - m.ts < 2500 ? 'fresh' : '';
  if (g.k === 'dice' && g.v >= 1 && g.v <= 6) return `<div class="game ${fresh}"><span class="die">${DIE[g.v - 1]}</span><span><small>🎲 Dice roll</small><b>${g.v}</b></span></div>`;
  if (g.k === 'coin') return `<div class="game coin ${fresh}"><span class="coin-face ${g.v}">${g.v === 'heads' ? '👑' : '🪓'}</span><span><small>🪙 Coin flip</small><b>${g.v === 'heads' ? 'Heads' : 'Tails'}</b></span></div>`;
  return '';
}

function pollForm() {
  let n = 2;
  const s = sheet(`<h2>📊 New poll</h2><form class="form poll-form">
    <label><span>Question</span><input name="q" maxlength="200" required placeholder="e.g. Which time for KvK rally?"></label>
    <div class="opts"></div><button type="button" class="link" data-more>＋ Add option</button>
    <div class="row"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn">Send poll</button></div></form>`);
  const opts = $('.opts', s);
  const add = () => { opts.insertAdjacentHTML('beforeend', `<input name="o${opts.children.length}" maxlength="80" placeholder="Option ${opts.children.length + 1}" ${opts.children.length < 2 ? 'required' : ''}>`); $('[data-more]', s).hidden = opts.children.length >= 6; };
  add(); add();
  $('[data-more]', s).onclick = () => { add(); n++; opts.lastElementChild.focus(); };
  $('form', s).onsubmit = async e => {
    e.preventDefault();
    const q = e.target.q.value.trim();
    const list = $$('input', opts).map(i => i.value.trim()).filter(Boolean).slice(0, 6);
    if (!q || list.length < 2) { toast('Write a question and at least 2 options.', true); return; }
    const o = {}; list.forEach((v, i) => { o[`o${i}`] = v; });
    closeSheet();
    await sendMessage(`📊 ${q}`, null, null, { poll: { q, o } });
  };
}

function pollHtml(m) {
  const votes = S.votes[m.id] || {};
  const total = Object.keys(votes).length, mine = votes[S.user.uid];
  const opts = Object.entries(m.poll.o || {}).sort((a, b) => a[0].localeCompare(b[0]));
  return `<div class="poll"><div class="poll-q">📊 ${esc(m.poll.q)}</div>
    ${opts.map(([k, label]) => {
      const c = Object.values(votes).filter(v => v === k).length, pct = total ? Math.round(c * 100 / total) : 0;
      return `<button class="poll-opt ${mine === k ? 'on' : ''}" data-vote="${k}" data-mid="${m.id}"><span class="poll-bar" style="width:${pct}%"></span><span class="poll-l">${mine === k ? '✅ ' : ''}${esc(label)}</span><span class="poll-n">${c} · ${pct}%</span></button>`;
    }).join('')}
    <div class="poll-foot">${total} vote${total === 1 ? '' : 's'} · tap to vote${mine ? ', tap again to undo' : ''}</div></div>`;
}
async function castVote(mid, k) {
  const r = ref(`k5chat/votes/${S.ch}/${mid}/${S.user.uid}`);
  try { await fb.set(r, S.votes[mid]?.[S.user.uid] === k ? null : k); } catch (e) { toast(e.message, true); }
}

function rallyForm() {
  let mins = 0;
  const s = sheet(`<h2>⚔️ Rally alert</h2><p class="fine left">Every player gets an urgent notification, even if they muted this chat.</p>
    <form class="form"><label><span>Target</span><input name="what" maxlength="150" required placeholder="e.g. Enemy city at X:512 Y:330"></label>
    <span class="fine left">When does the rally start?</span>
    <div class="chips">${[0, 5, 10, 15, 30].map(v => `<button type="button" class="chip ${v === 0 ? 'on' : ''}" data-m="${v}">${v ? `${v} min` : 'Now'}</button>`).join('')}</div>
    <div class="row"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn rally-btn">⚔️ Send rally</button></div></form>`);
  $$('[data-m]', s).forEach(b => b.onclick = () => { mins = Number(b.dataset.m); $$('[data-m]', s).forEach(x => x.classList.toggle('on', x === b)); });
  $('form', s).onsubmit = async e => {
    e.preventDefault();
    const what = e.target.what.value.trim();
    if (!what) return;
    closeSheet();
    await sendMessage(`⚔️ ${what}`, null, null, { rally: { at: Date.now() + mins * 60000 } });
  };
}

function rallyHtml(m) {
  const at = m.rally.at || m.ts, joined = Object.keys(S.reacts[m.id]?.axe || {}), me = joined.includes(S.user.uid);
  const soon = at - Date.now() > 0;
  return `<div class="rally"><div class="rally-h">⚔️ RALLY <span class="rally-t" data-count="${at}" data-rally="1">${soon ? `in ${countdown(at)}` : 'NOW!'}</span></div>
    <div class="rally-what">${formatText(m.text.replace(/^⚔️\s*/, ''))}</div>
    <button class="rally-join ${me ? 'on' : ''}" data-rallyjoin="${m.id}">${me ? '✅ You are in' : '🪓 I\'m joining'} · ${joined.length}</button></div>`;
}

// ---------- friends & direct messages (Discord's home) ----------
const friendState = uid => S.friends[uid] || '';
const friendBusy = new Set(); // requests on their way, so a double tap can't send two
async function addFriend(uid) {
  const me = S.user.uid, st = friendState(uid), who = S.members[uid]?.name || 'this player';
  if (uid === me || friendBusy.has(uid)) return;
  if (st === 'yes') { toast(`You and ${who} are already friends.`); return; }
  if (st === 'sent') { toast(`You already sent ${who} a friend request.`); return; }
  if (st === 'got') return acceptFriend(uid);
  friendBusy.add(uid); refreshFriendUi();
  try {
    await fb.update(ref('k5chat/friends'), { [`${me}/${uid}`]: 'sent', [`${uid}/${me}`]: 'got' });
    toast(`Friend request sent to ${who}.`);
  } catch (e) {
    // The database only refuses a new request when the other player already has one on record (they sent you one, or you are already friends).
    toast(`Couldn't send the request: ${who} already has a friend request or friendship with you on record. Ask them to check Friends.`, true);
  } finally { friendBusy.delete(uid); refreshFriendUi(); }
}
// The friend button on a profile, matching where the two players stand right now.
const friendBtn = uid => friendBusy.has(uid) ? '<button class="act" disabled>⏳ Sending…</button>'
  : friendState(uid) === 'yes' ? '<button class="act" data-f="drop">👥 Friends ✓<small>Tap to remove friend</small></button>'
  : friendState(uid) === 'sent' ? '<button class="act" data-f="drop">⏳ Friend request sent<small>Tap to cancel it</small></button>'
  : friendState(uid) === 'got' ? '<button class="act" data-f="acc">✅ Accept friend request</button>'
  : '<button class="act" data-f="add">➕ Add friend</button>';
// Friends changed (here or on the other player's phone): an open profile updates its button too, so it never offers a request that is already made.
function refreshFriendUi() {
  const box = $('.sheet [data-fbox]');
  if (box) box.innerHTML = friendBtn(box.dataset.fbox);
  if (S.route.tab === 'dm') update();
}
async function acceptFriend(uid) {
  const me = S.user.uid;
  try { await fb.update(ref('k5chat/friends'), { [`${me}/${uid}`]: 'yes', [`${uid}/${me}`]: 'yes' }); toast(`You and ${S.members[uid]?.name || 'player'} are friends now!`); } catch (e) { toast(e.message, true); }
}
async function dropFriend(uid) {
  const me = S.user.uid;
  try { await fb.update(ref('k5chat/friends'), { [`${me}/${uid}`]: null, [`${uid}/${me}`]: null }); } catch (e) { toast(e.message, true); }
}

function homeView() {
  const t = S.homeTab, me = S.user.uid;
  const people = (filter) => Object.entries(S.members).filter(([uid]) => uid !== me && filter(uid));
  const row = (uid, m, right, sub) => `<li><div class="mrow"><a class="mrow-main" href="#/c/dm:${uid}"><span class="av-wrap">${avatar(m.name, uid)}${dot(uid)}</span><span class="mn"><b>${esc(m.name)} ${badge(uid)}</b><small>${sub}</small></span></a>${right}</div></li>`;
  // Friend requests (received and sent) are shown as cards: player on top, status pill, buttons along the bottom.
  const reqCard = (uid, m, kind) => `<li class="req-card ${kind}"><a class="req-who" href="#/c/dm:${uid}"><span class="av-wrap">${avatar(m.name, uid)}${dot(uid)}</span>
      <span class="mn"><b>${esc(m.name)} ${badge(uid)}</b><small>${isOnline(uid) ? 'Online' : lastSeenText(uid)}</small></span>
      <span class="req-pill">${kind === 'got' ? '📨 Wants to be friends' : '⏳ Waiting'}</span></a>
    <div class="req-acts">${kind === 'got'
      ? `<button class="btn sm" data-acc="${uid}">✓ Accept</button><button class="btn sm ghost danger" data-drop="${uid}">✕ Decline</button>`
      : `<a class="btn sm ghost" href="#/c/dm:${uid}">💬 Message</a><button class="btn sm ghost danger" data-drop="${uid}">✕ Cancel request</button>`}</div></li>`;
  let body = '';
  if (t === 'msgs') {
    const list = Object.entries(S.dmIndex).filter(([o]) => S.members[o]).sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0));
    body = list.length ? `<ul class="members dms">${list.map(([o, d]) => {
      const un = d.from !== me && (d.ts || 0) > (S.lastSeen[`dm:${o}`] || 0);
      return row(o, S.members[o], `${un ? '<span class="dot"></span>' : ''}<time class="dm-t">${fmtTime(d.ts || Date.now())}</time>`, `${d.from === me ? 'You: ' : ''}${esc(d.last || '')}`);
    }).join('')}</ul>` : `<div class="empty">💬<p>No messages yet. Open a friend or any player and say hi!</p></div>`;
  } else if (t === 'friends') {
    const got = people(u => friendState(u) === 'got'), sent = people(u => friendState(u) === 'sent');
    const yes = people(u => friendState(u) === 'yes').sort((a, b) => Number(isOnline(b[0])) - Number(isOnline(a[0])) || a[1].name.localeCompare(b[1].name));
    body = `${got.length ? `<h3 class="sec">Friend requests — ${got.length}</h3><ul class="req-list">${got.map(([uid, m]) => reqCard(uid, m, 'got')).join('')}</ul>` : ''}
      <h3 class="sec">Friends — ${yes.length}${yes.length ? ` · ${yes.filter(([u]) => isOnline(u)).length} online` : ''}</h3>
      ${yes.length ? `<ul class="members">${yes.map(([uid, m]) => row(uid, m, `<a class="round-sm" href="#/c/dm:${uid}" aria-label="Message">💬</a>`, isOnline(uid) ? 'Online' : lastSeenText(uid))).join('')}</ul>` : '<p class="fine left">No friends yet. Add some from the "Add friend" tab.</p>'}
      ${sent.length ? `<h3 class="sec">Sent requests — ${sent.length}</h3><ul class="req-list">${sent.map(([uid, m]) => reqCard(uid, m, 'sent')).join('')}</ul>` : ''}`;
  } else {
    const q = (S.friendQ || '').toLowerCase();
    const list = people(u => !friendState(u) || friendState(u) === 'got').filter(([, m]) => !q || m.name.toLowerCase().includes(q)).sort((a, b) => a[1].name.localeCompare(b[1].name));
    body = `<input id="fq" class="search" type="search" placeholder="Search players by name" value="${esc(S.friendQ || '')}">
      <ul class="members">${list.map(([uid, m]) => row(uid, m, `<button class="btn sm" data-add="${uid}" ${friendBusy.has(uid) ? 'disabled' : ''}>${friendBusy.has(uid) ? 'Sending…' : friendState(uid) === 'got' ? 'Accept' : 'Add friend'}</button>`, isOnline(uid) ? 'Online' : lastSeenText(uid))).join('') || '<p class="fine left">No players found.</p>'}</ul>`;
  }
  const hadFocus = document.activeElement?.id === 'fq';
  $('#view').innerHTML = `<header class="top"><button class="rail-btn" data-rail aria-label="Channels">☰</button><h1>Friends & messages</h1></header>
    <div class="home-tabs"><button class="${t === 'msgs' ? 'on' : ''}" data-ht="msgs">💬 Messages${dmUnread() ? ` <span class="pill-in">${dmUnread()}</span>` : ''}</button><button class="${t === 'friends' ? 'on' : ''}" data-ht="friends">👥 Friends${friendRequests() ? ` <span class="pill-in">${friendRequests()}</span>` : ''}</button><button class="${t === 'add' ? 'on' : ''}" data-ht="add">➕ Add</button></div>
    <div class="scroll pad">${body}</div>`;
  const v = $('#view');
  $('[data-rail]', v)?.addEventListener('click', openRail);
  $$('[data-ht]', v).forEach(b => b.onclick = () => { S.homeTab = b.dataset.ht; homeView(); });
  $$('[data-acc]', v).forEach(b => b.onclick = () => acceptFriend(b.dataset.acc));
  $$('[data-drop]', v).forEach(b => b.onclick = () => dropFriend(b.dataset.drop));
  $$('[data-add]', v).forEach(b => b.onclick = () => addFriend(b.dataset.add));
  const fq = $('#fq', v);
  if (fq) { fq.oninput = () => { S.friendQ = fq.value; homeView(); }; if (hadFocus) { const n = $('#fq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }
}

// ---------- GIFs ----------
function gifPicker() {
  const s = sheet(`<div class="gif-top"><input type="search" placeholder="Search GIFs" enterkeyhint="search" aria-label="Search GIFs"><button class="mini" data-close aria-label="Close">✕</button></div>
    <div class="gif-grid" aria-live="polite"><p class="gif-note">Loading…</p></div>
    <div class="giphy">Powered by GIPHY</div>`);
  s.classList.add('gif-sheet');
  const inp = $('input', s), grid = $('.gif-grid', s);
  let seq = 0, timer = null;
  const load = async q => {
    const my = ++seq;
    grid.innerHTML = '<p class="gif-note">Loading…</p>';
    try {
      const { gifs } = await api('gifs', { q });
      if (my !== seq) return;
      grid.innerHTML = gifs.length ? gifs.map((g, i) => `<button class="gif-pick" data-i="${i}" style="aspect-ratio:${g.w}/${g.h}"><img src="${esc(g.preview)}" alt="${esc(g.title || 'GIF')}" loading="lazy"></button>`).join('') : '<p class="gif-note">No GIFs found.</p>';
      $$('.gif-pick', grid).forEach(b => b.onclick = () => { closeSheet(); sendMessage(GIF_TEXT, gifs[Number(b.dataset.i)]); });
    } catch (e) { if (my === seq) grid.innerHTML = `<p class="gif-note">${esc(e.message)}</p>`; }
  };
  inp.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => load(inp.value.trim()), 400); });
  load('');
}

// Translations are fetched in small batches and kept for the session.
let trTimer = null;
const trPending = new Set();
function queueTranslations() {
  if (!S.autoTr || !S.cfg.translate) return;
  for (const m of S.msgs) {
    const k = `${S.me.lang}:${m.id}`;
    if (needsTr(m) && !(k in S.tr) && !trPending.has(k)) trPending.add(k);
  }
  if (!trPending.size || trTimer) return;
  trTimer = setTimeout(runTranslations, 250);
}
async function runTranslations() {
  trTimer = null;
  const lang = S.me.lang, ch = S.ch;
  const keys = [...trPending].filter(k => k.startsWith(`${lang}:`)).slice(-20);
  keys.forEach(k => trPending.delete(k));
  if (!keys.length) return;
  const ids = keys.map(k => k.slice(lang.length + 1));
  try {
    const { tr } = await api('translate', isDM(ch) ? { dm: dmOther(ch), ids, lang } : { ch, ids, lang });
    for (const id of ids) S.tr[`${lang}:${id}`] = tr?.[id] ?? null;
  } catch (e) {
    console.warn('[translate]', e.message);
    for (const id of ids) S.tr[`${lang}:${id}`] = null;
  }
  if (S.ch === ch) renderMsgs();
  if (trPending.size) trTimer = setTimeout(runTranslations, 300);
}

// ---------- moderation ----------
async function muteUser(uid, hours) {
  await fb.set(ref(`k5chat/mutes/${uid}`), { by: S.user.uid, until: Date.now() + hours * 3600000 });
  toast(`Muted for ${hours} hour${hours > 1 ? 's' : ''}.`);
}
async function banUser(uid, name) {
  await fb.set(ref(`k5chat/bans/${uid}`), { by: S.user.uid, ts: fb.serverTimestamp(), name: String(name || '').slice(0, 24) });
  toast(`${name} was banned.`);
}

// ---------- events ----------
function eventsView() {
  const now = Date.now();
  const all = Object.entries(S.events).sort((a, b) => a[1].at - b[1].at);
  const upcoming = all.filter(([, e]) => e.at > now - 3600000);
  const past = all.filter(([, e]) => e.at <= now - 3600000).reverse().slice(0, 10);
  const focus = S.route.a;
  $('#view').innerHTML = `<header class="top"><h1>Events</h1>${isMod() ? '<button class="btn sm" data-newev>＋ New event</button>' : ''}</header>
    <div class="scroll pad">
      ${upcoming.length ? upcoming.map(([id, e]) => eventCard(id, e, focus === id)).join('') : `<div class="empty">📅<p>No events planned yet.${isMod() ? ' Tap "New event" to plan one.' : ''}</p></div>`}
      ${past.length ? `<details class="past"><summary>Past events (${past.length})</summary>${past.map(([id, e]) => eventCard(id, e, false, true)).join('')}</details>` : ''}
    </div>`;
  $('[data-newev]')?.addEventListener('click', () => eventForm());
  $$('[data-rsvp]').forEach(b => b.onclick = async () => {
    const [id, v] = b.dataset.rsvp.split(':');
    const cur = S.rsvp[id]?.[S.user.uid];
    try { await fb.set(ref(`k5chat/rsvp/${id}/${S.user.uid}`), cur === v ? null : v); } catch (e) { toast(e.message, true); }
  });
  $$('[data-who]').forEach(b => b.onclick = () => whoIsComing(b.dataset.who));
  $$('[data-evedit]').forEach(b => b.onclick = () => eventForm(b.dataset.evedit));
  if (focus) $(`[data-ev="${CSS.escape(focus)}"]`)?.scrollIntoView({ block: 'center' });
}

function eventCard(id, e, focus, past) {
  const answers = S.rsvp[id] || {};
  const n = v => Object.values(answers).filter(x => x === v).length;
  const mine = answers[S.user.uid];
  const dt = new Date(e.at);
  const live = e.at <= Date.now() && e.at > Date.now() - 3600000;
  return `<article class="ev ${focus ? 'flash' : ''} ${past ? 'past' : ''}" data-ev="${id}">
    <div class="ev-date"><b>${dt.getDate()}</b><span>${dt.toLocaleDateString([], { month: 'short' })}</span></div>
    <div class="ev-body">
      <h3>${esc(e.title)}</h3>
      <p class="ev-when">🕒 ${fmtWhen(e.at)} <span class="ev-in ${live ? 'live' : ''}">${live ? 'happening now' : past ? '' : `⏳ <span data-count="${e.at}">${countdown(e.at)}</span>`}</span></p>
      ${e.desc ? `<p class="ev-desc">${formatText(e.desc)}</p>` : ''}
      <p class="ev-by">Posted by ${esc(e.byName)}</p>
      ${past ? '' : `<div class="rsvp">
        <button data-rsvp="${id}:yes" class="${mine === 'yes' ? 'on yes' : ''}">✅ Going · ${n('yes')}</button>
        <button data-rsvp="${id}:maybe" class="${mine === 'maybe' ? 'on maybe' : ''}">🤔 Maybe · ${n('maybe')}</button>
        <button data-rsvp="${id}:no" class="${mine === 'no' ? 'on no' : ''}">❌ Can't · ${n('no')}</button>
      </div>`}
      <div class="ev-foot"><button class="link sm" data-who="${id}">See who's coming</button>${isMod() ? `<button class="link sm" data-evedit="${id}">Edit</button>` : ''}</div>
    </div></article>`;
}

function whoIsComing(id) {
  const answers = S.rsvp[id] || {};
  const group = v => Object.entries(answers).filter(([, x]) => x === v).map(([uid]) => `<li>${avatar(S.members[uid]?.name, uid, 'xs')} ${esc(S.members[uid]?.name || 'Unknown')}</li>`).join('') || '<li class="dim">Nobody yet</li>';
  sheet(`<h2>${esc(S.events[id]?.title)}</h2><div class="who-grid"><div><h4>✅ Going</h4><ul>${group('yes')}</ul></div><div><h4>🤔 Maybe</h4><ul>${group('maybe')}</ul></div><div><h4>❌ Can't</h4><ul>${group('no')}</ul></div></div><button class="btn ghost" data-close>Close</button>`);
}

function eventForm(id) {
  const e = id ? S.events[id] : null;
  const local = ts => { const d = new Date(ts - new Date(ts).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
  const def = e ? local(e.at) : local(Math.ceil((Date.now() + 3600000) / 1800000) * 1800000);
  const s = sheet(`<h2>${e ? 'Edit event' : 'New event'}</h2><form class="form">
    <label><span>What</span><input name="title" maxlength="80" required placeholder="e.g. KvK rally, Ruins, Alliance war" value="${esc(e?.title || '')}"></label>
    <label><span>When (your time: ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone || '')})</span><input name="at" type="datetime-local" required value="${def}"></label>
    <label><span>Details</span><textarea name="desc" maxlength="600" rows="4" placeholder="Where to meet, what to bring, who leads…">${esc(e?.desc || '')}</textarea></label>
    <p class="fine">Everyone sees the time in their own time zone. Players get a reminder 15 minutes before.</p>
    <div class="row">${e ? '<button class="btn ghost danger" type="button" data-evdel>Delete</button>' : '<button class="btn ghost" type="button" data-close>Cancel</button>'}<button class="btn">${e ? 'Save' : 'Post event'}</button></div></form>`);
  $('[data-evdel]', s)?.addEventListener('click', async ev => {
    if (!confirmInline(ev.currentTarget, 'delete the event')) return;
    try { await fb.update(ref('k5chat'), { [`events/${id}`]: null, [`rsvp/${id}`]: null }); closeSheet(); } catch (err) { toast(err.message, true); }
  });
  $('form', s).onsubmit = async ev => {
    ev.preventDefault();
    const f = ev.target, at = new Date(f.at.value).getTime();
    if (!at) { toast('Pick a date and time.', true); return; }
    const data = { title: f.title.value.trim(), desc: f.desc.value.trim(), at, by: e?.by || S.user.uid, byName: e?.byName || S.me.name, ts: Date.now() };
    try {
      if (id) await fb.set(ref(`k5chat/events/${id}`), data);
      else {
        const r = fb.push(ref('k5chat/events'));
        await fb.set(r, data);
        api('notify', { event: r.key }).catch(() => {});
      }
      closeSheet(); toast(id ? 'Event saved.' : 'Event posted. Everyone gets a notification.');
    } catch (err) { toast(err.message, true); }
  };
}

// ---------- tribe bank (R4, R5 and the king only) ----------
// Notes on what left the tribe bank (resources, crystal loans) and who paid into it each month.
// Only R4, R5 and the king can see or write it; the database rules enforce the same (k5chat/bank).
const canBank = (uid = S.user?.uid) => S.roles[uid] === 'king' || ['R4', 'R5'].includes(rankOf(uid));
// Farm accounts: a player's other accounts in the game, linked in Me. Only the player and the bank (R4, R5, king) see them.
const farmList = () => Object.entries(S.farms).filter(([uid]) => S.members[uid]).flatMap(([uid, fs]) => Object.entries(fs || {}).map(([fid, f]) => ({ uid, fid, name: f.name })));
const farmOwner = name => { const f = farmList().find(x => x.name.toLowerCase() === String(name).toLowerCase()); return f ? S.members[f.uid].name : ''; };
// One name, one account: no two players or farms may share a name (letter case ignored).
const BAD_NAME = /[.#$[\]/]/;
const usedByPlayer = (name, exceptUid = S.user?.uid) => Object.entries(S.members).some(([uid, m]) => uid !== exceptUid && m.name.toLowerCase() === name.toLowerCase());
async function usedByFarm(name) {
  if (BAD_NAME.test(name)) return false;
  try { return (await fb.get(ref(`k5chat/farmNames/${name.toLowerCase()}`))).exists(); } catch { return false; }
}
const monthKey = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
const monthName = key => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString([], { month: 'long', year: 'numeric' }); };
const shiftMonth = (key, n) => { const [y, m] = key.split('-').map(Number); return monthKey(new Date(y, m - 1 + n, 1)); };
const BANK_KINDS = {
  res: { tab: '🌾 Resources', verb: 'donated from tribe bank to', add: '＋ Resource note', empty: 'No resource donations written down yet.' },
  cry: { tab: '💎 Crystals', verb: 'loaned crystals from tribe bank to', add: '＋ Crystal loan', empty: 'No crystal loans written down yet.' }
};
let bankOff = null;
function syncBank() {
  if (canBank() && !bankOff) {
    const offs = [
      fb.onValue(ref('k5chat/bank'), snap => { S.bank = snap.val() || {}; update(); }, err => console.warn('[bank]', err.message)),
      fb.onValue(ref('k5chat/farms'), snap => { S.farms = snap.val() || {}; update(); }, err => console.warn('[farms]', err.message))
    ];
    bankOff = () => offs.forEach(f => f());
  } else if (!canBank() && bankOff) {
    bankOff(); bankOff = null; S.bank = {}; S.farms = {};
    if (S.route.tab === 'bank' && S.ranksIn && S.rolesIn) location.replace('#/c');
  }
}

function bankView() {
  const t = S.bankTab;
  const hadFocus = document.activeElement?.id === 'bq';
  let body = '';
  if (t === 'month') body = bankMonthHtml();
  else {
    const q = S.bankQ.trim().toLowerCase();
    const notes = Object.entries(S.bank[t] || {}).filter(([, n]) => !q || n.to.toLowerCase().includes(q) || n.byName.toLowerCase().includes(q) || (n.what || '').toLowerCase().includes(q))
      .sort((a, b) => b[1].ts - a[1].ts);
    const out = t === 'cry' ? Object.values(S.bank.cry || {}).filter(n => !n.back).reduce((sum, n) => sum + (n.amt || 0), 0) : 0;
    body = `${t === 'cry' ? `<div class="bank-sum"><span>💎 Still out on loan</span><b>${out.toLocaleString()}</b></div>` : ''}
      <div class="bank-bar"><input id="bq" class="search" type="search" placeholder="Search by player" value="${esc(S.bankQ)}"><button class="btn sm" data-banknew>${BANK_KINDS[t].add}</button></div>
      ${notes.length ? notes.map(([id, n], i) => `${i === 0 || monthKey(new Date(notes[i - 1][1].ts)) !== monthKey(new Date(n.ts)) ? `<h3 class="sec">${monthName(monthKey(new Date(n.ts)))}</h3>` : ''}${bankNoteHtml(t, id, n)}`).join('')
        : `<div class="empty">${t === 'cry' ? '💎' : '🌾'}<p>${q ? 'No notes match.' : BANK_KINDS[t].empty}</p></div>`}`;
  }
  const n = monthKey();
  const missing = bankAccounts(n).filter(a => !a.by).length;
  $('#view').innerHTML = `<header class="top"><h1>Tribe bank <small>🔒 R4, R5 and the king</small></h1></header>
    <div class="home-tabs bank-tabs"><button class="${t === 'res' ? 'on' : ''}" data-bt="res">${BANK_KINDS.res.tab}</button><button class="${t === 'cry' ? 'on' : ''}" data-bt="cry">${BANK_KINDS.cry.tab}</button><button class="${t === 'month' ? 'on' : ''}" data-bt="month">🗓️ Monthly${missing ? ` <span class="pill-in">${missing}</span>` : ''}</button></div>
    <div class="scroll pad bank">${body}</div>`;
  const v = $('#view');
  $$('[data-bt]', v).forEach(b => b.onclick = () => { S.bankTab = b.dataset.bt; bankView(); });
  $('[data-banknew]', v)?.addEventListener('click', () => bankForm(t));
  $$('[data-bankedit]', v).forEach(b => b.onclick = () => bankForm(t, b.dataset.bankedit));
  $$('[data-back]', v).forEach(b => b.onclick = async () => {
    const id = b.dataset.back;
    try { await fb.set(ref(`k5chat/bank/cry/${id}/back`), S.bank.cry?.[id]?.back ? null : true); } catch (e) { toast(e.message, true); }
  });
  $$('[data-mon]', v).forEach(b => b.onclick = () => { S.bankMonth = shiftMonth(S.bankMonth || monthKey(), Number(b.dataset.mon)); bankView(); });
  $$('[data-paid]', v).forEach(b => b.onclick = async () => {
    const a = bankAccounts(S.bankMonth || monthKey()).find(x => x.key === b.dataset.paid);
    if (!a) return;
    try { await fb.set(ref(`k5chat/bank/${a.path}`), a.by ? null : S.me.name); } catch (e) { toast(e.message, true); }
  });
  const bq = $('#bq', v);
  if (bq) { bq.oninput = () => { S.bankQ = bq.value; bankView(); }; if (hadFocus) { const x = $('#bq'); x.focus(); x.setSelectionRange(x.value.length, x.value.length); } }
}

function bankNoteHtml(kind, id, n) {
  const mine = n.by === S.user.uid;
  return `<article class="bnote ${kind === 'cry' && n.back ? 'done' : ''}">
    <p class="bnote-line"><span class="${nameCls(n.by)}">${esc(n.byName)}</span> ${BANK_KINDS[kind].verb} <b class="bnote-to">${esc(n.to)}</b>${farmOwner(n.to) && !S.members[n.toUid] ? ` <span class="farm-tag">🌾 farm of ${esc(farmOwner(n.to))}</span>` : ''}</p>
    ${kind === 'cry' ? `<p class="bnote-amt">💎 ${Number(n.amt).toLocaleString()} crystals</p>` : ''}
    ${n.what ? `<p class="bnote-what">${esc(n.what)}</p>` : ''}
    <div class="bnote-foot"><time>${fmtWhen(n.ts)}</time>
      ${kind === 'cry' ? `<button class="bnote-back ${n.back ? 'on' : ''}" data-back="${id}" aria-pressed="${Boolean(n.back)}">${n.back ? '✅ Paid back' : '⏳ Not paid back'}</button>` : ''}
      ${mine || isKing() ? `<button class="link sm" data-bankedit="${id}">Edit</button>` : ''}</div>
  </article>`;
}

function bankForm(kind, id) {
  const n = id ? S.bank[kind]?.[id] : null;
  const cry = kind === 'cry';
  const names = Object.values(S.members).map(m => m.name).sort((a, b) => a.localeCompare(b));
  const s = sheet(`<h2>${n ? 'Edit note' : cry ? '💎 New crystal loan' : '🌾 New resource donation'}</h2><form class="form">
    <p class="bnote-line preview"><span class="${nameCls(n?.by || S.user.uid)}">${esc(n?.byName || S.me.name)}</span> ${BANK_KINDS[kind].verb} <b class="bnote-to" data-prev>${esc(n?.to || '…')}</b></p>
    <label><span>Player</span><input name="to" list="bank-names" maxlength="30" required autocomplete="off" placeholder="Player's in-game name" value="${esc(n?.to || '')}"></label>
    <datalist id="bank-names">${names.map(x => `<option value="${esc(x)}">`).join('')}${farmList().map(f => `<option value="${esc(f.name)}" label="🌾 Farm of ${esc(S.members[f.uid].name)}">`).join('')}</datalist>
    ${cry ? `<label><span>Crystals</span><input name="amt" type="number" inputmode="numeric" min="1" max="1000000000" step="1" required placeholder="e.g. 5000" value="${n?.amt || ''}"></label>
      <label><span>Note (optional)</span><textarea name="what" maxlength="300" rows="2" placeholder="e.g. Pays back after KvK">${esc(n?.what || '')}</textarea></label>`
    : `<label><span>What was given</span><textarea name="what" maxlength="300" rows="3" required placeholder="e.g. 2M food, 1M wood, 500K stone">${esc(n?.what || '')}</textarea></label>`}
    <div class="row">${n ? '<button class="btn ghost danger" type="button" data-del>Delete</button>' : '<button class="btn ghost" type="button" data-close>Cancel</button>'}<button class="btn">${n ? 'Save' : 'Add note'}</button></div></form>`);
  const f = $('form', s);
  f.to.oninput = () => { $('[data-prev]', s).textContent = f.to.value.trim() || '…'; };
  $('[data-del]', s)?.addEventListener('click', async ev => {
    if (!confirmInline(ev.currentTarget, 'delete the note')) return;
    try { await fb.remove(ref(`k5chat/bank/${kind}/${id}`)); closeSheet(); toast('Note deleted.'); } catch (err) { toast(err.message, true); }
  });
  f.onsubmit = async ev => {
    ev.preventDefault();
    const to = f.to.value.trim(), what = f.what.value.trim();
    if (!to) { toast('Write the player\'s name.', true); return; }
    const toUid = Object.entries(S.members).find(([, m]) => m.name.toLowerCase() === to.toLowerCase())?.[0] || null;
    const data = { by: n?.by || S.user.uid, byName: n?.byName || S.me.name, to, toUid, what: what || null, ts: n?.ts || fb.serverTimestamp() };
    if (cry) { data.amt = Math.round(Number(f.amt.value)); data.back = n?.back || null; if (!(data.amt > 0)) { toast('Write how many crystals.', true); return; } }
    try {
      if (id) await fb.set(ref(`k5chat/bank/${kind}/${id}`), data);
      else await fb.set(fb.push(ref(`k5chat/bank/${kind}`)), data);
      closeSheet(); toast(id ? 'Note saved.' : 'Note added.');
    } catch (err) { toast(err.message, true); }
  };
}

// Every player and their linked farms for one month, with who marked them as donated (by).
function bankAccounts(m) {
  const paid = S.bank.paid?.[m] || {}, fpaid = S.bank.fpaid?.[m] || {};
  return Object.entries(S.members).sort((a, b) => a[1].name.localeCompare(b[1].name)).flatMap(([uid, mm]) => [
    { key: uid, uid, name: mm.name, by: paid[uid] || '', path: `paid/${m}/${uid}` },
    ...Object.entries(S.farms[uid] || {}).sort((a, b) => a[1].name.localeCompare(b[1].name))
      .map(([fid, f]) => ({ key: `${uid}/${fid}`, uid, fid, name: f.name, owner: mm.name, by: fpaid[uid]?.[fid] || '', path: `fpaid/${m}/${uid}/${fid}` }))
  ]);
}

function bankMonthHtml() {
  const m = S.bankMonth || monthKey();
  const all = bankAccounts(m);
  const yes = all.filter(a => a.by), no = all.filter(a => !a.by);
  const row = a => `<li class="${a.fid ? 'farm-row' : ''}"><div class="mrow">${a.fid ? '<span class="av farm-av">🌾</span>' : `<span class="av-wrap">${avatar(a.name, a.uid)}</span>`}
    <span class="mn"><b>${a.fid ? esc(a.name) : `<span class="${nameCls(a.uid)}">${esc(a.name)}</span> ${badge(a.uid)}`}</b><small>${a.fid ? `Farm of ${esc(a.owner)} · ` : ''}${a.by ? `Marked by ${esc(a.by)}` : 'Not donated yet'}</small></span>
    <button class="bpaid ${a.by ? 'on' : ''}" data-paid="${esc(a.key)}" aria-pressed="${Boolean(a.by)}">${a.by ? '✅ Donated' : 'Mark donated'}</button></div></li>`;
  return `<div class="bank-month"><button class="mini" data-mon="-1" aria-label="Previous month">‹</button><b>${monthName(m)}</b><button class="mini" data-mon="1" aria-label="Next month" ${m >= monthKey() ? 'disabled' : ''}>›</button></div>
    <div class="bank-sum two"><span>✅ Donated <b>${yes.length}</b></span><span>❌ Not yet <b>${no.length}</b></span></div>
    <h3 class="sec">Not donated yet — ${no.length}</h3>
    ${no.length ? `<ul class="members">${no.map(row).join('')}</ul>` : '<p class="fine left">Everyone has donated this month. 🎉</p>'}
    <h3 class="sec">Donated — ${yes.length}</h3>
    ${yes.length ? `<ul class="members">${yes.map(row).join('')}</ul>` : '<p class="fine left">Nobody marked yet. Tap "Mark donated" next to a player.</p>'}
    <p class="fine left">🌾 Farms are the extra game accounts players link in Me → Farm accounts.</p>`;
}

// ---------- voice ----------
function voiceView() {
  const roomList = Object.entries(rooms()).filter(([, r]) => !r.mods || inCouncil());
  const cur = voice.call.room;
  const aidToUid = {};
  for (const [uid, p] of Object.entries(S.voice[cur] || {})) aidToUid[p.aid] = uid;
  $('#view').innerHTML = `<header class="top"><h1>Voice rooms</h1></header>
    <div class="scroll pad">
      ${!S.cfg.voice ? '<div class="note">🎙️ Voice rooms are almost ready. The king still needs to add the Agora key on the server.</div>' : ''}
      ${voice.call.error ? `<div class="note bad">${esc(voice.call.error)}</div>` : ''}
      ${cur ? `<section class="incall">
        <h2><span class="live"></span> ${esc(rooms()[cur]?.name)}</h2>
        ${voice.call.reconnecting ? '<div class="note">📶 Reconnecting to the room…</div>' : ''}
        <div class="people">${Object.entries(S.voice[cur] || {}).map(([uid, p]) => `<div class="person ${voice.call.speaking.has(p.aid) ? 'speaking' : ''}">${avatar(p.name, uid, 'lg')}<span>${esc(p.name)}<span class="sr">${p.muted ? ', muted' : voice.call.speaking.has(p.aid) ? ', speaking' : ''}</span></span>${p.muted ? '<i class="mic-off" aria-hidden="true">🔇</i>' : ''}${voice.call.speaking.has(p.aid) ? '<i class="spk" aria-hidden="true">🔊</i>' : ''}</div>`).join('')}</div>
        <div class="call-ctl">${voice.call.listener ? '' : `<button class="round ${voice.call.muted ? 'off' : ''}" data-mute aria-label="${voice.call.muted ? 'Unmute' : 'Mute'}">${voice.call.muted ? '🔇' : '🎙️'}</button>`}<button class="round leave" data-leave aria-label="Leave">📞</button></div>
        <p class="fine">${voice.call.listener ? '🎧 You are listening. The king chose who can speak in this room.' : voice.call.muted ? 'You are muted.' : 'Your microphone is on.'}</p>
        <p class="fine">${/iPad|iPhone|iPod/.test(navigator.userAgent) ? '📱 You can switch to the game. If your iPhone pauses the call there, it reconnects by itself when you come back here.' : '📱 You can switch to the game and keep talking. Leave the room here or from your notifications.'}</p>
      </section>` : ''}
      <div class="rooms">${roomList.map(([id, r]) => {
        const people = Object.entries(S.voice[id] || {});
        return `<article class="room ${cur === id ? 'on' : ''}">
          <div class="room-head"><span class="room-ico">${ROOM_ICONS[id] || '🔊'}</span><div><h2>${esc(r.name)}${r.mods ? ' <span class="lock" title="Private">🔒</span>' : ''}</h2><small>${people.length ? `${people.length} in the room` : 'Empty'} · 🎙️ ${esc(r.mods ? 'King, moderators, R4 and R5' : accessText(S.roomAccess[id]))}${!r.mods && !allowedIn(S.roomAccess[id]) ? ' (you can listen)' : ''}</small></div>
          ${isKing() && !r.mods ? `<button class="gear sm" data-roomset="${id}" aria-label="Who can speak">⚙️</button>` : ''}
          ${cur === id ? '<span class="tag">You are here</span>' : `<button class="btn sm" data-join="${id}" ${!S.cfg.voice || voice.call.joining ? 'disabled' : ''}>${voice.call.joining ? 'Joining…' : 'Join'}</button>`}</div>
          ${people.length ? `<div class="room-people">${people.map(([uid, p]) => `<span>${avatar(p.name, uid, 'xs')} ${esc(p.name)}${p.muted ? ' 🔇' : ''}</span>`).join('')}</div>` : ''}
        </article>`;
      }).join('')}</div>
    </div>`;
  $$('[data-join]').forEach(b => b.onclick = () => voice.join(b.dataset.join, { uid: S.user.uid, name: S.me.name, roomName: rooms()[b.dataset.join]?.name }));
  $$('[data-roomset]').forEach(b => b.onclick = () => {
    const id = b.dataset.roomset;
    accessEditor(`Who can speak in ${rooms()[id]?.name || id}?`, S.roomAccess[id], acc => fb.set(ref(`k5chat/roomAccess/${id}`), acc.who === 'all' ? null : acc));
  });
  $('[data-mute]')?.addEventListener('click', () => voice.toggleMute());
  $('[data-leave]')?.addEventListener('click', () => voice.leave());
}

// ---------- members ----------
function membersView() {
  const q = (S.memberQ || '').toLowerCase();
  const list = Object.entries(S.members).filter(([, m]) => !q || m.name.toLowerCase().includes(q));
  const group = uid => S.roles[uid] === 'king' ? 'King' : S.roles[uid] === 'mod' ? 'Moderators' : S.roles[uid] === 'officer' ? 'Officers' : S.ranks[uid] || 'Members';
  const ORDER = ['King', 'Moderators', 'Officers', ...RANKS, 'Members'];
  list.sort((a, b) => ORDER.indexOf(group(a[0])) - ORDER.indexOf(group(b[0])) || Number(isOnline(b[0])) - Number(isOnline(a[0])) || (isOnline(a[0]) ? 0 : lastSeenTs(b[0]) - lastSeenTs(a[0])) || a[1].name.localeCompare(b[1].name));
  const banned = Object.entries(S.bans);
  const hadFocus = document.activeElement?.id === 'mq';
  $('#view').innerHTML = `<header class="top"><h1>Members <small>${Object.keys(S.members).length} · ${onlineCount()} online</small></h1></header>
    <div class="scroll pad">
      <input id="mq" class="search" type="search" placeholder="Search players" value="${esc(S.memberQ || '')}">
      <ul class="members">${list.map(([uid, m], i) => `${i === 0 || group(list[i - 1][0]) !== group(uid) ? `<li class="grp">${esc(group(uid))} — ${list.filter(([u]) => group(u) === group(uid)).length}</li>` : ''}<li><button data-mem="${uid}">${avatar(m.name, uid)}${dot(uid)}
        <span class="mn"><b><span class="${nameCls(uid)}">${esc(m.name)}</span> ${badge(uid)}</b><small>${stOf(uid)?.text && isOnline(uid) ? statusLine(uid) : isOnline(uid) ? `${roleName(uid)} · ${langName(m.lang)}` : `${roleName(uid)} · ${lastSeenText(uid)}`}${mutedUntil(uid) ? ' · 🔇 muted' : ''}</small></span></button></li>`).join('')}</ul>
      ${isMod() && banned.length ? `<h3 class="sec">Banned</h3><ul class="members">${banned.map(([uid, b]) => `<li><button data-unban="${uid}">${avatar(b.name || '?', uid)}<span class="mn"><b>${esc(b.name || uid.slice(0, 6))}</b><small>Tap to unban</small></span></button></li>`).join('')}</ul>` : ''}
    </div>`;
  const mq = $('#mq');
  mq.oninput = () => { S.memberQ = mq.value; membersView(); };
  if (hadFocus) { mq.focus(); mq.setSelectionRange(mq.value.length, mq.value.length); }
  $$('[data-mem]').forEach(b => b.onclick = () => memberSheet(b.dataset.mem));
  $$('[data-unban]').forEach(b => b.onclick = async () => {
    try { await fb.remove(ref(`k5chat/bans/${b.dataset.unban}`)); toast('Unbanned.'); } catch (e) { toast(e.message, true); }
  });
}

function memberSheet(uid) {
  const m = S.members[uid];
  if (!m) { toast('This player is no longer in the chat.'); return; }
  const me = uid === S.user.uid, role = S.roles[uid];
  const canMod = isMod() && !me && role !== 'king' && !shielded(uid) && (isKing() || role !== 'mod');
  const canRole = isKing() && !me && !shielded(uid);
  const s = sheet(`<div class="prof">${avatar(m.name, uid, 'lg')}<div><h2 class="${nameCls(uid)}">${esc(m.name)} ${badge(uid)}</h2><p>${roleName(uid)}${S.ranks[uid] ? ` · ${S.ranks[uid]}` : ''} · ${langName(m.lang)} · <span class="pres">${dot(uid)} ${presenceText(uid)}</span></p>${stOf(uid)?.text ? `<p class="st-big">${esc(stOf(uid).text)}</p>` : ''}</div></div>
    <div class="acts">
      ${!me ? `<a class="act" href="#/c/dm:${uid}">💬 Send a message</a>
        <div class="fbox" data-fbox="${uid}">${friendBtn(uid)}</div>` : ''}
      ${isKing() ? `<div class="rank-pick"><span>Rank</span>${RANKS.map(r => `<button class="chip ${S.ranks[uid] === r ? 'on' : ''}" data-rank="${r}">${r}</button>`).join('')}<button class="chip ${!S.ranks[uid] ? 'on' : ''}" data-rank="">None</button></div>` : ''}
      ${canRole ? (role === 'mod' ? '<button class="act" data-a="unmod">Remove moderator</button>' : '<button class="act" data-a="mod">🛡️ Make moderator</button>') : ''}
      ${canRole && role !== 'mod' ? (role === 'officer' ? '<button class="act" data-a="unmod">Remove officer<small>Can no longer see the Officers channel</small></button>' : '<button class="act" data-a="officer">🎖️ Make officer<small>Can see and chat in the Officers channel</small></button>') : ''}
      ${canMod ? (mutedUntil(uid) ? '<button class="act" data-a="unmute">🔊 Unmute</button>' : '<button class="act" data-a="mute1">🔇 Mute for 1 hour</button><button class="act" data-a="mute24">🔇 Mute for 24 hours</button>') : ''}
      ${canMod ? '<button class="act danger" data-a="ban">⛔ Ban from the chat</button>' : ''}
      ${isKing() && !me && !S.bans[uid] ? '<button class="act crown" data-a="crown">👑 Make King<small>Give them the King role. You become a moderator.</small></button>' : ''}
      <button class="act" data-close>Close</button>
    </div>`);
  $('[data-fbox]', s)?.addEventListener('click', async e => {
    const f = e.target.closest('[data-f]')?.dataset.f;
    if (!f) return;
    if (f === 'add') await addFriend(uid);
    if (f === 'acc') await acceptFriend(uid);
    if (f === 'drop') await dropFriend(uid);
  });
  $('a.act', s)?.addEventListener('click', () => closeSheet());
  $$('[data-rank]', s).forEach(b => b.onclick = async () => {
    try { await fb.set(ref(`k5chat/ranks/${uid}`), b.dataset.rank || null); closeSheet(); toast(b.dataset.rank ? `${m.name} is now ${b.dataset.rank}.` : 'Rank removed.'); } catch (e) { toast(e.message, true); }
  });
  $$('[data-a]', s).forEach(b => b.onclick = async () => {
    const a = b.dataset.a;
    if (a === 'crown') { closeSheet(); crownSheet(uid); return; }
    try {
      if (a === 'mod') await fb.set(ref(`k5chat/roles/${uid}`), 'mod');
      if (a === 'officer') { await fb.set(ref(`k5chat/roles/${uid}`), 'officer'); toast(`${m.name} is now an officer.`); }
      if (a === 'unmod') await fb.remove(ref(`k5chat/roles/${uid}`));
      if (a === 'mute1') await muteUser(uid, 1);
      if (a === 'mute24') await muteUser(uid, 24);
      if (a === 'unmute') await fb.remove(ref(`k5chat/mutes/${uid}`));
      if (a === 'ban') { if (!confirmInline(b, `ban ${m.name}`)) return; await banUser(uid, m.name); }
      closeSheet();
    } catch (e) { toast(e.message, true); }
  });
}

// ---------- me / settings ----------
function farmForm() {
  const s = sheet(`<h2>🌾 Link farm account</h2><form class="form">
    <label><span>Farm's in-game name</span><input name="name" maxlength="24" required autocomplete="off" placeholder="The farm's name in the game"></label>
    <p class="fine left">Only you and the tribe bank (R4, R5 and the king) see your farms.</p>
    <div class="row"><button class="btn ghost" type="button" data-close>Cancel</button><button class="btn">Link farm</button></div></form>`);
  const f = $('form', s);
  f.name.focus();
  f.onsubmit = async ev => {
    ev.preventDefault();
    const name = f.name.value.trim().slice(0, 24);
    if (!name) return;
    if (Object.values(S.myFarms).some(x => x.name.toLowerCase() === name.toLowerCase())) { toast('That farm is already linked.', true); return; }
    if (BAD_NAME.test(name)) { toast('A name can\'t have . # $ [ ] or /', true); return; }
    if (name.toLowerCase() === S.me.name.toLowerCase() || usedByPlayer(name)) { toast(`"${name}" is already a player's name. Every account needs its own name.`, true); return; }
    const fid = fb.push(ref(`k5chat/farms/${S.user.uid}`)).key;
    try {
      await fb.update(ref('k5chat'), { [`farmNames/${name.toLowerCase()}`]: S.user.uid, [`farms/${S.user.uid}/${fid}`]: { name, ts: fb.serverTimestamp() } });
      closeSheet(); toast(`${name} linked.`);
    } catch { toast(`"${name}" is already used by another account. Every account needs its own name.`, true); }
  };
}

// The website's admin account marks itself as the owner once (the rules let only that account write it).
function claimOwner() {
  if (S.owner === undefined || S.owner === S.user.uid || !isKing() || S.ownerTried) return;
  S.ownerTried = true;
  fb.set(ref('k5chat/owner'), S.user.uid).catch(() => { /* not the owner */ });
}

// Hand the King role to another player. One database update: they become King, you become a moderator.
function crownSheet(uid) {
  const m = S.members[uid];
  if (!m || !isKing() || uid === S.user.uid) return;
  const s = sheet(`<h2>👑 Make ${esc(m.name)} King?</h2>
    <p class="fine left"><b>${esc(m.name)} gets every King power:</b> ranks, moderators and officers, channel settings, the welcome message, events, the tribe bank and Reset chat history.</p>
    <p class="fine left"><b>You become a moderator</b> and lose those King powers.${isOwner() ? ' As the owner you can take the King role back at any time from Me, and the new King cannot ban, mute or remove you.' : ''}</p>
    <label><span>Type <b>KING</b> to confirm</span><input data-crownword autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="crown-hint"></label>
    <p class="fine left" id="crown-hint">Capital letters, exactly KING.</p>
    <div class="row"><button class="btn ghost" data-close>Cancel</button><button class="btn" data-crowngo disabled>Make ${esc(m.name)} King</button></div>`);
  const word = $('[data-crownword]', s), go = $('[data-crowngo]', s);
  word.focus();
  word.oninput = () => { go.disabled = word.value.trim() !== 'KING'; };
  go.onclick = async () => {
    if (word.value.trim() !== 'KING' || !isKing()) return;
    go.disabled = true; go.textContent = 'Passing the crown…';
    try {
      await fb.update(ref('k5chat/roles'), { [uid]: 'king', [S.user.uid]: 'mod' });
      closeSheet(); toast(`👑 ${m.name} is now the King.`);
    } catch (e) {
      go.disabled = false; go.textContent = `Make ${m.name} King`;
      toast(/permission/i.test(e.message) ? 'Not allowed. Publish the new database rules in Firebase first.' : e.message, true);
    }
  };
}

// Owner only: become King again. Whoever is King now becomes a moderator.
async function takeCrownBack(btn) {
  if (!isOwner() || isKing()) return;
  if (!confirmInline(btn, 'become King again')) return;
  const kings = Object.keys(S.roles).filter(u => S.roles[u] === 'king');
  try {
    await fb.update(ref('k5chat/roles'), { ...Object.fromEntries(kings.map(u => [u, 'mod'])), [S.user.uid]: 'king' });
    toast('👑 You are the King again.');
  } catch (e) { toast(/permission/i.test(e.message) ? 'Not allowed. Publish the new database rules in Firebase first.' : e.message, true); }
}

// King only: wipe all chat history (the database rules allow this to the King alone).
// Bank notes, farms, players, channels, ranks, roles, officers, kicks, events and settings are kept.
const RESET_PATHS = ['msgs', 'reacts', 'votes', 'pins', 'typing', 'help', 'dm', 'dmIndex', 'tr', 'trdm'];
function resetSheet() {
  if (!isKing()) return;
  const s = sheet(`<h2>🧹 Reset chat history</h2>
    <p class="fine left"><b>This deletes, for everyone, and cannot be undone:</b> all messages in every channel and private chat, polls and votes, reactions, pinned messages, help requests, Battle Report posts and who-is-typing.</p>
    <p class="fine left"><b>Kept:</b> channels and their settings, players and accounts, ranks, moderators and officers, removed-from-channel lists, events, farm accounts and all tribe bank notes.</p>
    <label><span>Type <b>RESET</b> to confirm</span><input data-resetword autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="reset-hint"></label>
    <p class="fine left" id="reset-hint">Capital letters, exactly RESET.</p>
    <div class="row"><button class="btn ghost" data-close>Cancel</button><button class="btn wipe" data-resetgo disabled>Delete all chat history</button></div>`);
  const word = $('[data-resetword]', s), go = $('[data-resetgo]', s);
  word.focus();
  word.oninput = () => { go.disabled = word.value.trim() !== 'RESET'; };
  go.onclick = async () => {
    if (word.value.trim() !== 'RESET' || !isKing()) return;
    go.disabled = true; go.textContent = 'Deleting…';
    try {
      await fb.update(ref('k5chat'), Object.fromEntries(RESET_PATHS.map(k => [k, null])));
      S.latest = {}; S.lastSeen = {}; localStorage.setItem('k5chat.seen', '{}');
      closeSheet(); toast('Chat history deleted. Fresh start!'); update();
    } catch (e) {
      go.disabled = false; go.textContent = 'Delete all chat history';
      toast(/permission/i.test(e.message) ? 'Not allowed. Publish the new database rules in Firebase first.' : e.message, true);
    }
  };
}

function meView(full) {
  if (!full && $('#view [data-me]')) return;
  const pushOn = push.isOn();
  $('#view').innerHTML = `<header class="top" data-me><h1>Me</h1></header>
    <div class="scroll pad">
      <section class="panel prof">${S.cfg.photos ? `<button class="av-wrap lg av-edit" data-pic aria-label="Change profile picture">${avatar(S.me.name, S.user.uid, 'lg')}${dot(S.user.uid)}<span class="av-cam" aria-hidden="true">📷</span></button>` : `<span class="av-wrap lg">${avatar(S.me.name, S.user.uid, 'lg')}${dot(S.user.uid)}</span>`}<div><h2 class="${nameCls(S.user.uid)}">${esc(S.me.name)} ${badge(S.user.uid)}</h2><p>${esc(plainEmail(S.user.email))}</p>${S.cfg.photos ? `<div class="pic-acts"><button class="pic-link" data-pic>${S.me.pic ? 'Change picture' : 'Add a profile picture'}</button>${S.me.pic ? '<button class="pic-link dim" data-picdel>Remove</button>' : ''}</div><input type="file" accept="image/*" data-picfile hidden>` : ''}</div></section>
      <section class="panel"><button class="status-btn" data-status><span>${PRESENCE[stOf(S.user.uid)?.s || 'online'][0]}</span><span class="mn"><b>${stOf(S.user.uid)?.text ? esc(stOf(S.user.uid).text) : PRESENCE[stOf(S.user.uid)?.s || 'online'][1]}</b><small>Tap to set your status${stOf(S.user.uid) ? ' · resets at midnight' : ''}</small></span><span class="chev">›</span></button></section>
      <section class="panel form">
        <h3>Profile</h3>
        <label><span>In-game name</span><input name="name" maxlength="24" value="${esc(S.me.name)}"></label>
        <label><span>My language</span><select name="lang">${langOptions(S.me.lang)}</select></label>
        <label class="check"><input type="checkbox" name="autotr" ${S.autoTr ? 'checked' : ''}> Translate messages into my language</label>
        <button class="btn" data-save>Save</button>
      </section>
      <section class="panel form">
        <h3>🌾 Farm accounts</h3>
        <p class="fine left">Have more accounts in the game? Link them so the tribe bank can keep track of their donations. Only you and the tribe bank (R4, R5 and the king) see them.</p>
        ${Object.keys(S.myFarms).length ? `<ul class="farm-list">${Object.entries(S.myFarms).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([fid, f]) => `<li><span>🌾 ${esc(f.name)}</span><button class="mini" data-farmdel="${fid}" aria-label="Unlink ${esc(f.name)}">✕</button></li>`).join('')}</ul>` : ''}
        <button class="btn ghost" data-farmadd>＋ Link farm account</button>
      </section>
      <section class="panel form">
        <h3>Notifications</h3>
        <p class="fine">${pushOn ? '✅ On for this device.' : push.isIOS() && !push.isStandalone() ? 'On iPhone, first add the app to your Home Screen (see below), then turn notifications on from the app.' : push.blocked() ? '⛔ Notifications are blocked for this app. Allow them in your phone or browser settings for this site, then come back.' : 'Get a notification on this phone or computer for new messages and events. Turn it on once on each device you use.'}</p>
        <button class="btn ${pushOn ? 'ghost' : ''}" data-push>${pushOn ? 'Turn off on this device' : '🔔 Turn on notifications'}</button>
        ${pushOn ? '<button class="btn ghost" data-pushtest>Send me a test notification</button>' : ''}
        <label><span>Notify me about</span><select name="notify">
          <option value="all" ${S.me.notify !== 'off' ? 'selected' : ''}>Every message (mute single chats with ⚙️)</option>
          <option value="off" ${S.me.notify === 'off' ? 'selected' : ''}>Nothing</option></select></label>
      </section>
      <section class="panel"><button class="status-btn" data-krules><span>📜</span><span class="mn"><b>Kingdom rules</b><small>The rules every player agreed to</small></span><span class="chev">›</span></button></section>
      ${displayPanelHtml()}
      ${installHintHtml(true)}
      ${isOwner() && !isKing() ? `<section class="panel form">
        <h3>👑 King role</h3>
        <p class="fine left">${(() => { const k = Object.keys(S.roles).find(u => S.roles[u] === 'king'); return k && S.members[k] ? `${esc(S.members[k].name)} is the King now.` : 'Nobody is the King right now.'; })()} You own the app, so you can take the King role back. The current King becomes a moderator.</p>
        <button class="btn ghost" data-crownback>👑 Become King again</button>
      </section>` : ''}
      ${isKing() ? `<section class="panel form">
        <h3>👑 Give the King role</h3>
        <p class="fine left">Open <a href="#/members">Members</a>, tap the player and choose <b>👑 Make King</b>. You become a moderator.</p>
      </section>
      <section class="panel form">
        <h3>👑 Reset chat history</h3>
        <p class="fine left">Start clean before sharing the app: removes every message in all channels and private chats. Players, channels, ranks and the tribe bank stay.</p>
        <button class="btn ghost danger" data-reset>🧹 Reset chat history…</button>
      </section>` : ''}
      <section class="panel form">
        <h3>❤️ Support Kingdom 500</h3>
        <p class="fine left">The app and website are free. If you want to help pay for hosting, you can leave a tip on PayPal. It gives no in-game perks.</p>
        <a class="btn" href="#" target="_blank" rel="noopener noreferrer" style="display:block;text-align:center;text-decoration:none">❤️ Support on PayPal</a>
      </section>
      <section class="panel">
        <button class="btn ghost danger" data-out>Sign out</button>
      </section>
    </div>`;
  const v = $('#view');
  $('[data-status]', v).onclick = statusSheet;
  $('[data-krules]', v).onclick = rulesSheet;
  $('[data-reset]', v)?.addEventListener('click', resetSheet);
  $('[data-crownback]', v)?.addEventListener('click', e => takeCrownBack(e.currentTarget));
  wireDisplay(v);
  $('[data-farmadd]', v).onclick = farmForm;
  $$('[data-farmdel]', v).forEach(b => b.onclick = async () => {
    if (!confirmInline(b, 'unlink')) return;
    const f = S.myFarms[b.dataset.farmdel];
    try { await fb.update(ref('k5chat'), { [`farms/${S.user.uid}/${b.dataset.farmdel}`]: null, ...(f && !BAD_NAME.test(f.name) ? { [`farmNames/${f.name.toLowerCase()}`]: null } : {}) }); toast('Farm unlinked.'); } catch (e) { toast(e.message, true); }
  });
  const picFile = $('[data-picfile]', v);
  $$('[data-pic]', v).forEach(b => b.onclick = () => picFile?.click());
  picFile?.addEventListener('change', () => { const f = picFile.files?.[0]; picFile.value = ''; if (f) setProfilePic(f); });
  const picDel = $('[data-picdel]', v);
  if (picDel) picDel.onclick = async () => {
    try { await fb.set(ref(`k5chat/members/${S.user.uid}/pic`), null); toast('Picture removed.'); meView(true); } catch (e) { toast(e.message, true); }
  };
  $('[data-save]', v).onclick = async () => {
    const name = $('[name=name]', v).value.trim().slice(0, 24);
    if (!name) { toast('Type a name.', true); return; }
    if (name.toLowerCase() !== S.me.name.toLowerCase() && (usedByPlayer(name) || await usedByFarm(name))) { toast(`"${name}" is already used by another account. Every account needs its own name.`, true); return; }
    S.autoTr = $('[name=autotr]', v).checked;
    localStorage.setItem('k5chat.autoTr', S.autoTr ? 'on' : 'off');
    try {
      await fb.update(ref(`k5chat/members/${S.user.uid}`), { name, lang: $('[name=lang]', v).value });
      if (name !== S.user.displayName) fb.updateProfile(S.user, { displayName: name }).catch(() => {});
      toast('Saved.');
    } catch (e) { toast(e.message, true); }
  };
  $('[name=notify]', v).onchange = async e => {
    try { await fb.update(ref(`k5chat/members/${S.user.uid}`), { notify: e.target.value }); toast('Saved.'); } catch (err) { toast(err.message, true); }
  };
  $('[data-push]', v).onclick = async e => {
    const b = e.currentTarget; b.disabled = true;
    try {
      if (push.isOn()) { await push.disable(S.user.uid); toast('Notifications off for this device.'); }
      else { await push.enable(S.user.uid); toast('Notifications are on!'); }
    } catch (err) { toast(err.message, true); }
    meView(true);
  };
  $('[data-pushtest]', v)?.addEventListener('click', async e => {
    const b = e.currentTarget; b.disabled = true;
    try {
      const r = await api('push-test', {});
      if (!r.devices) toast('This device is not registered. Turn notifications off and on again.', true);
      else if (r.ok) toast(`Sent to ${r.ok} device${r.ok > 1 ? 's' : ''}. It should pop up in a few seconds.`);
      else toast(`Not sent. ${r.errors[0] || ''}`, true);
    } catch (err) { toast(err.message, true); }
    b.disabled = false;
  });
  $('[data-out]', v).onclick = async () => {
    const uid = S.user.uid;
    await voice.leave();
    await push.disable(uid).catch(() => {});
    await goOffline(uid);
    S.me = null;
    await fb.signOut(fb.auth);
    location.hash = '';
  };
  wireInstall();
}

// ---------- install ----------
function installHintHtml(always) {
  if (push.isStandalone()) return '';
  if (!always && localStorage.getItem('k5chat.installHidden')) return '';
  const ios = push.isIOS();
  return `<section class="panel install" data-install>
    <h3>📲 Install the app</h3>
    ${installPrompt ? '<p class="fine">Add Kingdom 500 Chat to your home screen. It opens like a normal app.</p><button class="btn" data-install-go>Install</button>'
      : ios ? '<ol class="steps"><li>Tap <b>Share</b> <span aria-hidden="true">⬆</span> in Safari.</li><li>Tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>. Open the app from your home screen.</li></ol>'
      : '<p class="fine">In your browser menu (⋮), tap <b>Install app</b> or <b>Add to Home screen</b>.</p>'}
    ${always ? '' : '<button class="link sm" data-install-hide>Hide</button>'}
  </section>`;
}
function wireInstall() {
  $('[data-install-go]')?.addEventListener('click', async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null; refreshInstall();
  });
  $('[data-install-hide]')?.addEventListener('click', () => { localStorage.setItem('k5chat.installHidden', '1'); $('[data-install]')?.remove(); });
}
function refreshInstall() { if (S.route.tab === 'me' || (S.route.tab === 'c' && !S.ch)) renderView(true); }
