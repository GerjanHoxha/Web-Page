/**
 * KINGDOM 500 - SPA ROUTER & MAIN ENTRY POINT
 * Single Page Application — content swaps in #page-content WITHOUT page reload.
 */

import { initSiteFx, initHero, enterPage, countUp, popIn, popStars } from './battle-fx.js';
import { AudioEngine } from './audio.js';
import { I18nEngine } from './i18n.js';
import { AdminEngine } from './admin.js';
import { renderNews, afterNews } from './news.js';
import { leaders, councilPhotos, defaultStats } from './data.js';

const PLAYER_STORAGE_KEY = 'k500_players';
const CHAT_STORAGE_KEY = 'k500_chat';
const CHAT_CHANNEL_NAME = 'k500_live_chat_channel';

let audioEngine, i18nEngine, adminEngine;
let players = loadPlayers();
let currentPage = 'home';
let savedChatNick = localStorage.getItem('k500_chat_nick') || '';
let liveChatChannel = null;

window.addEventListener('firebase-data-updated', (event) => {
  const section = event?.detail?.section;
  if (section === 'rosterJoins' && window._currentPage === 'roster') renderTable();
  if (section === 'warriors') {
    const next = Array.isArray(window.firebaseData?.state?.warriors) ? window.firebaseData.state.warriors : loadPlayers();
    players = next;
    if (window._currentPage === 'roster') renderTable();
  }
  if (section === 'councilOfficers' && window._currentPage === 'leadership') navigate('leadership');
  if (section === 'stats' && (window._currentPage === 'stats' || window._currentPage === 'home')) navigate(window._currentPage, { replace: true });
  if (section === 'activityFeed' && window._currentPage === 'home') renderActivityFeed();
});

document.addEventListener('DOMContentLoaded', () => {
  initSiteFx();
  audioEngine = new AudioEngine();
  audioEngine.initSoundtrack();
  i18nEngine = new I18nEngine();
  adminEngine = new AdminEngine(audioEngine, { get players() { return players; }, formatNumber, savePlayers });
  window.adminEngine = adminEngine;

  document.getElementById('logo-home')?.addEventListener('click', () => navigate('home'));
  document.querySelectorAll('.nav-link').forEach(a => {
    a.addEventListener('click', e => { e.preventDefault(); navigate(a.dataset.page); });
  });

  setupLiveChat();
  const onUrlChange = () => {
    const page = pageFromHash();
    if (page !== currentPage) navigate(page, { replace: true });
  };
  window.addEventListener('hashchange', onUrlChange);
  window.addEventListener('popstate', onUrlChange);
  navigate(pageFromHash(), { replace: true });
});

const PAGES = ['home', 'why', 'stats', 'leadership', 'roster', 'news', 'apply'];

function pageFromHash() {
  const page = location.hash.replace('#', '');
  return PAGES.includes(page) ? page : 'home';
}

function navigate(page, { replace = false } = {}) {
  if (!PAGES.includes(page)) page = 'home';
  const changed = page !== currentPage;
  currentPage = page;
  window._currentPage = page;
  // Keep the URL in step so refresh and the browser Back button land on the same page.
  if (location.hash !== '#' + page) {
    if (replace) history.replaceState(null, '', '#' + page);
    else history.pushState(null, '', '#' + page);
  }

  document.querySelectorAll('.nav-link').forEach(a => {
    a.classList.toggle('active', a.dataset.page === page || (page === 'home' && a.dataset.page === 'home'));
  });

  const content = document.getElementById('page-content');
  if (!content) return;

  switch (page) {
    case 'home': content.innerHTML = renderHome(); afterHome(); break;
    case 'why': content.innerHTML = renderWhy(); break;
    case 'stats': content.innerHTML = renderStats(); afterStats(); break;
    case 'leadership': content.innerHTML = renderLeadership(); afterLeadership(); break;
    case 'roster': content.innerHTML = renderRoster(); afterRoster(); break;
    case 'news': content.innerHTML = renderNews(); afterNews(); break;
    case 'apply': content.innerHTML = renderApply(); afterApply(); break;
  }
  enterPage(content, page);
  if (changed) window.scrollTo(0, 0);
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function safeImg(url) {
  return typeof url === 'string' && /^(https:\/\/|data:image\/)/.test(url.trim()) ? esc(url.trim()) : '';
}

function backBtn() { return `<button class="back-link" type="button" onclick="window.navigateSPA('home')">← Back to Kingdom Hub</button>`; }
window.navigateSPA = navigate;

function formatNumber(val) {
  if (typeof val === 'number') {
    if (val >= 1_000_000_000) return (val / 1_000_000_000).toFixed(2) + 'B';
    if (val >= 1_000_000) return (val / 1_000_000).toFixed(1) + 'M';
    if (val >= 1_000) return (val / 1_000).toFixed(0) + 'K';
    return val.toLocaleString();
  }
  return val;
}

function loadPlayers() {
  const firebasePlayers = Array.isArray(window.firebaseData?.state?.warriors) ? window.firebaseData.state.warriors : null;
  if (firebasePlayers) return firebasePlayers;
  try {
    const saved = JSON.parse(localStorage.getItem(PLAYER_STORAGE_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch { return []; }
}

function savePlayers() {
  try { localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify(players)); } catch {}
  if (window.firebaseData?.writeSection) window.firebaseData.writeSection('warriors', players).catch(() => {});
}

function shieldWall() {
  const paints = [['#7A1E14', '#E9D9B4'], ['#1F3A5A', '#C9A24E'], ['#E9D9B4', '#7A1E14'], ['#2F4A2A', '#E9D9B4']];
  return Array.from({ length: 13 }, (_, i) => {
    const [field, cross] = paints[i % paints.length];
    return `<div class="shield"><svg viewBox="0 0 130 130" style="animation-delay:-${(i * 0.37).toFixed(2)}s"><circle cx="65" cy="65" r="60" fill="${field}" stroke="#3A2618" stroke-width="6"/><path d="M65 5v120M5 65h120" stroke="${cross}" stroke-width="16"/><circle cx="65" cy="65" r="60" fill="none" stroke="#8A8378" stroke-width="3"/><circle cx="65" cy="65" r="15" fill="#A9A093" stroke="#3A2618" stroke-width="3"/><circle cx="60" cy="60" r="4" fill="#E6E0D4"/></svg></div>`;
  }).join('');
}

function renderHome() {
  const s = readStats();
  return `
  <header class="hero" id="hero-section">
    <div class="hero-scene" aria-hidden="true">
      <div class="hero-sun"></div>
      <svg class="hero-mountains far" viewBox="0 0 1280 260" preserveAspectRatio="none"><path d="M0 260 L0 140 L120 60 L210 130 L330 30 L450 150 L560 80 L700 170 L820 50 L960 140 L1060 70 L1180 150 L1280 90 L1280 260Z" fill="#2A1712" opacity=".85"/></svg>
      <svg class="hero-mountains near" viewBox="0 0 1280 180" preserveAspectRatio="none"><path d="M0 180 L0 110 L90 70 L180 120 L300 60 L420 130 L520 90 L640 140 L760 80 L880 130 L1000 70 L1120 125 L1280 80 L1280 180Z" fill="#1E110C"/></svg>
      <div class="hero-sea"><i></i><i></i><i></i></div>
      <div class="hero-ship"><svg viewBox="0 0 300 150"><path d="M150 10v95" stroke="#2A1A12" stroke-width="6"/><path d="M95 20h110v70H95z" fill="#E9D9B4"/><path d="M95 20h110v14H95zM95 48h110v14H95zM95 76h110v14H95z" fill="#8E1F16"/><path d="M20 98 Q10 70 30 60 Q40 75 36 96 L264 96 Q260 75 270 60 Q290 70 280 98 Q250 130 150 130 Q50 130 20 98Z" fill="#1A0F0A"/><path d="M60 112l-14 26M90 116l-10 26M120 118l-6 26M180 118l6 26M210 116l10 26M240 112l14 26" stroke="#1A0F0A" stroke-width="4"/><circle cx="80" cy="104" r="7" fill="#C9A24E"/><circle cx="110" cy="106" r="7" fill="#7A1E14"/><circle cx="140" cy="106" r="7" fill="#C9A24E"/><circle cx="170" cy="106" r="7" fill="#7A1E14"/><circle cx="200" cy="106" r="7" fill="#C9A24E"/><circle cx="230" cy="104" r="7" fill="#7A1E14"/></svg></div>
      <div class="hero-fog"></div>
      <canvas class="hero-embers"></canvas>
      <div class="hero-sky-fx"></div>
      <div class="hero-flash"></div>
      <div class="torch torch-left"><div class="torch-glow"></div><div class="torch-flame"></div><div class="torch-pole"></div></div>
      <div class="torch torch-right"><div class="torch-glow"></div><div class="torch-flame"></div><div class="torch-pole"></div></div>
      <div class="war-banner war-banner-left"><span>ᚲᛁᚾᚷ</span></div>
      <div class="war-banner war-banner-right"><span>ᚠᛁᚠ</span></div>
    </div>
    <div class="hero-center">
      <button class="hero-emblem" type="button" aria-label="Strike the war crest">
        <svg class="rune-ring" viewBox="0 0 170 170" aria-hidden="true"><defs><path id="rune-ring-path" d="M85 85m-70 0a70 70 0 1 1 140 0a70 70 0 1 1 -140 0"/></defs><circle cx="85" cy="85" r="80" fill="none" stroke="#C9A24E" stroke-width="2" stroke-dasharray="4 6"/><text font-family="Noto Sans Runic" font-size="15" fill="#F2C46B" letter-spacing="6"><textPath href="#rune-ring-path">ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ ᚠᚢᚦᚨᚱᚲᚷ</textPath></text></svg>
        <svg class="axes" viewBox="0 0 110 110" aria-hidden="true"><path d="M20 95L85 20M90 95L25 20" stroke="#6B4426" stroke-width="7" stroke-linecap="round"/><path d="M78 10c16 2 24 16 20 30l-18-8-8-6z" fill="#D8D2C4" stroke="#2A1A12" stroke-width="2"/><path d="M32 10c-16 2-24 16-20 30l18-8 8-6z" fill="#D8D2C4" stroke="#2A1A12" stroke-width="2"/><circle cx="55" cy="58" r="12" fill="#7A1E14" stroke="#C9A24E" stroke-width="3"/></svg>
      </button>
      <p class="hero-subtitle">LOOKING FOR A NEW HOME, WARRIOR?</p>
      <h1>Kingdom 500</h1>
      <p class="hero-motto">ONE FAMILY · ONE KINGDOM · ONE GOAL</p>
      <p class="hero-desc">Your next chapter begins in Kingdom 500. Nobody fights alone.</p>
      <div class="hero-btn-group">
        <button class="btn-primary-lg" type="button" onclick="navigateSPA('apply')">Join the Raid</button>
        <button class="btn-secondary-lg" type="button" onclick="navigateSPA('why')">Why 500</button>
      </div>
    </div>
    <div class="shield-wall" aria-hidden="true">${shieldWall()}</div>
  </header>
  <section class="stat-strip" aria-label="Kingdom stats">
    ${statCards(s)}
  </section>
  <main class="main-content">
    <section class="section portal-section">
      <div class="section-header"><h2>The Great Halls</h2></div>
      <div class="portal-grid">
        <button class="portal-card" type="button" onclick="navigateSPA('stats')"><span class="portal-icon" aria-hidden="true">ᛏ</span><h3>Hall of Might</h3><p>Kingdom might, the current KvK and our KvK victories.</p><span class="portal-btn">Enter</span></button>
        <button class="portal-card" type="button" onclick="navigateSPA('leadership')"><span class="portal-icon" aria-hidden="true">ᛟ</span><h3>The Jarl Council</h3><p>The council and war captains who lead Kingdom 500.</p><span class="portal-btn">Enter</span></button>
        <button class="portal-card" type="button" onclick="navigateSPA('roster')"><span class="portal-icon" aria-hidden="true">ᛉ</span><h3>Warrior Saga</h3><p>The roll of every active warrior, ranked by might.</p><span class="portal-btn">Enter</span></button>
        <button class="portal-card" type="button" onclick="navigateSPA('apply')"><span class="portal-icon" aria-hidden="true">ᚱ</span><h3>Join the Raid</h3><p>Register your warrior and sail with the next migration.</p><span class="portal-btn">Apply</span></button>
      </div>
    </section>
    <section class="section two-col-section" id="chat">
      <div class="chat-col"><div class="section-header align-left"><h2>Mead Hall Chat</h2></div><div class="chat-box"><div class="chat-messages" id="chat-messages" aria-live="polite"></div><form class="chat-input-form" id="chat-form"><label class="sr-only" for="chat-nick">Warrior name</label><input type="text" id="chat-nick" placeholder="Your warrior name" maxlength="16"><label class="sr-only" for="chat-text">Message</label><input type="text" id="chat-text" placeholder="Speak, warrior…" maxlength="200" required><button class="btn-gold-sm" type="submit">Send</button></form></div></div>
      <div class="activity-feed-col"><div class="section-header align-left"><h2>War Horn</h2></div><div class="activity-feed" id="activity-feed" aria-live="polite"></div></div>
    </section>
  </main>`;
}

function afterHome() {
  initHero();
  initChat();
  renderActivityFeed();
  animateStats(document.querySelector('.stat-strip'));
}

function renderActivityFeed() {
  const feed = document.getElementById('activity-feed');
  if (!feed) return;
  let items = window.firebaseData?.read?.('activityFeed');
  if (!items) { try { items = JSON.parse(localStorage.getItem('k500_activity_feed') || '[]'); } catch { items = []; } }
  items = Array.isArray(items) ? items : Object.values(items || {});
  if (!items.length) {
    feed.innerHTML = '<p class="empty-note">No activity yet</p>';
    return;
  }
  feed.innerHTML = items.map(item => `
    <div class="feed-item">
      <div class="feed-icon">${esc(item.icon || '⚔️')}</div>
      <div class="feed-content">
        <h4>${esc(item.title || 'War Activity')}</h4>
        <p>${esc(item.text)}</p>
        <span class="feed-time">${esc(item.time || 'Just now')}</span>
      </div>
    </div>`).join('');
}

function renderWhy() { return `<main class="main-content subpage-content"><div class="subpage-header">${backBtn()}<h1>WHY 500? FAMILY MATTERS MOST</h1><p class="section-subtitle">Built on trust, active coordination, and commitment to every warrior in our realm.</p></div><section class="section"><div class="cards-grid"><div class="card glass-card"><div class="card-icon">🛡️</div><h3>One Family First</h3><p class="card-text">Nobody fights alone. Every player is supported by dedicated allies and leadership.</p></div><div class="card glass-card"><div class="card-icon">⚡</div><h3>24/7 Global Presence</h3><p class="card-text">Chat, strategy, rallies, and defense runs happen around the clock.</p></div><div class="card glass-card"><div class="card-icon">👑</div><h3>One Unified Goal</h3><p class="card-text">We plan campaigns together and share battlefield intelligence.</p></div><div class="card glass-card"><div class="card-icon">📜</div><h3>Zero Drama & Fair Loot</h3><p class="card-text">Transparent decisions keep the kingdom strong.</p></div></div></section></main>`; }

function readStats() {
  let s = window.firebaseData?.read?.('stats');
  if (!s) { try { s = JSON.parse(localStorage.getItem('k500_custom_stats') || 'null'); } catch {} }
  return { ...defaultStats, ...(s || {}) };
}

// Kingdom might always reads in millions: 100M, 3250M.
function formatMillions(n) {
  return Math.round((Number(n) || 0) / 1_000_000) + 'M';
}

function starRow(count) {
  const n = Math.max(0, Math.min(Number(count) || 0, 12));
  return `<div class="stat-stars" aria-hidden="true">${'<span class="star">★</span>'.repeat(n)}</div>`;
}

function statCards(s) {
  return `<div class="stat-card"><div class="stat-val" data-target="${Number(s.power) || 0}" data-format="millions">0</div><div class="stat-label">Kingdom Might</div></div>
    <div class="stat-card"><div class="stat-val" data-target="${Number(s.currentKvk) || 0}" data-format="kvk">0</div><div class="stat-label">Current KvK</div></div>
    <div class="stat-card"><div class="stat-val" data-target="${Number(s.kvkWon) || 0}">0</div>${starRow(s.kvkWon)}<div class="stat-label">KvK Won</div></div>`;
}

function animateStats(root) {
  if (!root) return;
  root.querySelectorAll('.stat-val').forEach(el => {
    const fmt = el.dataset.format === 'millions' ? formatMillions : el.dataset.format === 'kvk' ? n => 'KvK ' + n : String;
    countUp(el, Number(el.dataset.target) || 0, fmt);
  });
  if (root.querySelector('.star')) popStars(root.querySelectorAll('.star'));
}

function renderStats() {
  return `<main class="main-content subpage-content"><div class="subpage-header">${backBtn()}<h1>KINGDOM STATS & POWER</h1><p class="section-subtitle">Kingdom might, the current KvK and the KvKs we have won.</p></div><section class="section"><div class="stats-grid">${statCards(readStats())}</div></section></main>`;
}
function afterStats() { animateStats(document.querySelector('.stats-grid')); }

// The council photos are stored in 4K. On the page a card is at most ~600px wide,
// so Unsplash photos are fetched at 1200px (sharp on retina screens, far lighter).
function displayPhoto(url) {
  if (!url || !url.startsWith('https://images.unsplash.com/')) return url;
  return url.replace(/([?&])w=\d+/, '$1w=1200');
}

function renderLeadership() {
  let raw = window.firebaseData?.read('councilOfficers');
  if (!Array.isArray(raw)) { try { raw = JSON.parse(localStorage.getItem('k500_officers') || '[]'); } catch { raw = []; } }
  const officers = Array.isArray(raw) && raw.length ? raw : leaders;
  const cards = Array.from({ length: 8 }, (_, i) => officers[i] || { name: 'Open Slot', role: 'Awaiting assignment', alliance: 'xHTx', desc: 'This council position is empty.' }).map((o, i) => {
    const photo = displayPhoto(safeImg(o.photo) || councilPhotos[i]);
    const ally = esc(o.alliance || 'xHTx');
    return `<div class="leader-card"><div class="leader-portrait">${photo ? `<img src="${photo}" alt="${esc(o.name || 'Council officer')}" class="officer-photo-img" loading="lazy" onerror="this.parentNode.classList.add('no-photo');this.remove()">` : ''}<div class="leader-avatar">${esc(o.avatar || '👑')}</div></div><div class="leader-role">${esc(o.role || 'Council Member')}</div><h3 class="leader-name">${esc(o.name || 'Open Slot')}</h3><span class="badge-tag badge-${ally.replace(/[^\w-]/g, '')}">${ally}</span><p class="card-text" style="margin-top:10px">${esc(o.desc || 'Council position pending update.')}</p></div>`;
  }).join('');
  return `<main class="main-content subpage-content"><div class="subpage-header">${backBtn()}<h1>KINGDOM COUNCIL & OFFICERS</h1><p class="section-subtitle">Meet the council members leading Kingdom 500.</p></div><section class="section"><div class="leadership-grid-8">${cards}</div></section></main>`;
}
function afterLeadership() {}

function renderRoster() { return `<main class="main-content subpage-content"><div class="subpage-header">${backBtn()}<h1>WARRIOR ROSTER & LEADERBOARD</h1></div><section class="section"><div class="roster-controls glass-card"><div class="search-box"><input type="text" id="roster-search" placeholder="Search warrior name or rank..."></div><div class="filter-group"><select id="sort-filter"><option value="power">Sort by Might</option><option value="kills">Sort by Kills</option><option value="name">Sort by Name (A-Z)</option></select></div></div><div class="form-container glass-card roster-join" style="margin-bottom:24px"><h3>Join the Kingdom Roster</h3><p class="section-subtitle">Part of Kingdom 500? Add your name with the kingdom code.</p><form id="join-form"><div class="form-row"><div class="form-group"><label>In-Game Name *</label><input type="text" id="join-name" required maxlength="24"></div><div class="form-group"><label>Rank *</label><select id="join-rank" required><option value="">Choose rank…</option><option>R1</option><option>R2</option><option>R3</option><option>R4</option><option>R5</option></select></div></div><div class="form-row"><div class="form-group"><label>Might</label><input type="text" id="join-might" maxlength="12" placeholder="e.g. 52M"></div><div class="form-group"><label>Kingdom Code *</label><input type="password" id="join-code" required maxlength="20" autocomplete="off"></div></div><button class="btn-primary-block" type="submit">⚔️ Add Me to the Roster</button></form><div id="join-status-msg" class="status-msg" style="display:none;"></div></div><div class="table-container glass-card"><table class="roster-table"><thead><tr><th>#</th><th>Player</th><th>Rank</th><th>Might</th><th>Status</th></tr></thead><tbody id="roster-tbody"></tbody></table></div></section></main>`; }
function afterRoster() { document.getElementById('join-form')?.addEventListener('submit', handleJoinSubmit); renderTable(); document.getElementById('roster-search')?.addEventListener('input', renderTable); document.getElementById('sort-filter')?.addEventListener('change', renderTable); }

const RANKS = ['R1', 'R2', 'R3', 'R4', 'R5'];
// Alliance rank (R1-R5). Older entries stored a position number in "rank", which is not shown.
function rankOf(p) { return RANKS.includes(p.rank) ? p.rank : ''; }

function renderTable() {
  const tbody = document.getElementById('roster-tbody');
  if (!tbody) return;
  const search = (document.getElementById('roster-search')?.value || '').toLowerCase();
  const sort = document.getElementById('sort-filter')?.value || 'power';
  let list = [...players, ...(window.firebaseRoster?.joins || [])];
  if (search) list = list.filter(p => ((p.name || '').toLowerCase().includes(search) || rankOf(p).toLowerCase().includes(search) || String(p.id || '').includes(search)));
  list.sort((a, b) => sort === 'name' ? (a.name || '').localeCompare(b.name || '') : (sort === 'kills' ? (b.kills || 0) - (a.kills || 0) : (b.power || 0) - (a.power || 0)));
  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted)">${search ? 'No warriors match your search.' : 'No warriors registered yet.'}</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map((p, i) => `<tr><td style="font-weight:700;color:var(--gold)">#${i + 1}</td><td><strong>${esc(p.name || 'Unknown')}</strong></td><td>${esc(rankOf(p) || '-')}</td><td style="color:var(--gold-light);font-weight:600">${esc(formatNumber(Number(p.power) || 0))}</td><td><span class="status-indicator"><span class="status-dot"></span> ${esc(p.status || 'Ready')}</span></td></tr>`).join('');
}

function parseMight(text, fallback = 0) {
  const m = text ? text.match(/(\d+(?:\.\d+)?)\s*([kmb])?/i) : null;
  if (!m) return fallback;
  const unit = (m[2] || '').toUpperCase();
  return parseFloat(m[1]) * (unit === 'B' ? 1e9 : unit === 'M' ? 1e6 : unit === 'K' ? 1e3 : 1);
}

function handleJoinSubmit(e) {
  e.preventDefault();
  const name = document.getElementById('join-name')?.value.trim();
  const rank = document.getElementById('join-rank')?.value;
  const code = document.getElementById('join-code')?.value.trim();
  const power = parseMight(document.getElementById('join-might')?.value.trim());
  const msg = document.getElementById('join-status-msg');
  const button = document.querySelector('#join-form button[type="submit"]');
  const show = text => { if (msg) { msg.style.display = 'block'; msg.textContent = text; } };
  if (!name || !RANKS.includes(rank) || !code) { show('❌ Please fill in your name, rank and the kingdom code.'); return; }
  if (!window.firebaseRoster) { show('❌ The roster is unavailable right now. Please try again later.'); return; }
  if (button) button.disabled = true;
  // The code is checked by the database rules, so it never appears in the page source.
  window.firebaseRoster.join({ name, rank, power }, code).then(() => {
    show(`✅ Welcome to the roster, ${name}!`);
    document.getElementById('join-code').value = '';
  }).catch(error => {
    console.error('[Kingdom 500 Roster]', error);
    show(error?.code === 'k500/unavailable'
      ? '❌ The roster is unavailable right now. Please try again later.'
      : '❌ Wrong kingdom code.');
  }).finally(() => { if (button) button.disabled = false; });
}

function renderApply() { return `<main class="main-content subpage-content"><div class="subpage-header">${backBtn()}<h1>APPLY FOR MIGRATION</h1></div><section class="section"><div class="form-container glass-card"><form id="roll-form"><div class="form-row"><div class="form-group"><label>In-Game Name *</label><input type="text" id="reg-name" required maxlength="24"></div><div class="form-group"><label>Player ID</label><input type="text" id="reg-id" maxlength="16"></div></div><div class="form-row"><div class="form-group"><label>Current Kingdom *</label><input type="text" id="reg-kingdom" maxlength="40" required></div><div class="form-group"><label>Estimated Might</label><input type="text" id="reg-might" maxlength="12" placeholder="e.g. 52M"></div></div><div class="form-group"><label>Notes</label><input type="text" id="reg-notes" maxlength="100"></div><button class="btn-primary-block" type="submit">🛡️ Apply for Migration</button></form><div id="roll-status-msg" class="status-msg" style="display:none;"></div></div></section></main>`; }
function afterApply() { document.getElementById('roll-form')?.addEventListener('submit', handleRollSubmit); }

function handleRollSubmit(e) {
  e.preventDefault();
  const name = document.getElementById('reg-name')?.value.trim();
  const id = document.getElementById('reg-id')?.value.trim();
  const kingdom = document.getElementById('reg-kingdom')?.value.trim();
  const might = document.getElementById('reg-might')?.value.trim();
  const notes = document.getElementById('reg-notes')?.value.trim();
  const msg = document.getElementById('roll-status-msg');
  if (!name || !kingdom) { if (msg) { msg.style.display='block'; msg.textContent='❌ Please fill in all required fields.'; } return; }
  let power = 45_000_000;
  const m = might ? might.match(/(\d+(?:\.\d+)?)\s*([mMbBkK])?/i) : null;
  if (m) { let v = parseFloat(m[1]); const u=(m[2]||'').toUpperCase(); if(u==='M')v*=1e6; else if(u==='B')v*=1e9; else if(u==='K')v*=1e3; power=v; }
  const entry={name,id:id||`ID-${Math.floor(Math.random()*900000+100000)}`,currentKingdom:kingdom,power,notes,registeredAt:new Date().toLocaleString([], {dateStyle:'short',timeStyle:'short'})};
  // Applications go to Firebase for the council to review in the admin Duty Log.
  // They are not added to the public roster; an admin adds approved warriors.
  const button = document.querySelector('#roll-form button[type="submit"]');
  if (button) button.disabled = true;
  const show = text => { if (msg) { msg.style.display = 'block'; msg.textContent = text; } };
  const submit = window.firebaseApplications?.submit(entry) ?? Promise.reject(new Error('Firebase is unavailable.'));
  submit.then(() => {
    show(`✅ Hail Warrior ${name}! Your migration request has been sent to the council.`);
    document.getElementById('roll-form')?.reset();
    setTimeout(() => { if (msg) msg.style.display = 'none'; }, 6000);
  }).catch(error => {
    console.error('[Kingdom 500 Apply]', error);
    show('❌ Could not send your request right now. Please try again in a minute.');
  }).finally(() => { if (button) button.disabled = false; });
}


// Chat goes through Firebase (chat/messages) so every visitor sees it. If Firebase can't be
// reached it falls back to this browser only, shared live between its open tabs.
let chatMessages = [];
let chatOnline = false;
try { chatMessages = JSON.parse(localStorage.getItem(CHAT_STORAGE_KEY) || '[]'); } catch {}
if (!Array.isArray(chatMessages)) chatMessages = [];

function storeChat() {
  if (chatMessages.length > 50) chatMessages = chatMessages.slice(-50);
  try { localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chatMessages)); } catch {}
}

function chatTime(ts) {
  return typeof ts === 'number' ? new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
}

// Called once at startup; listeners must not pile up every time the home page is shown.
function setupLiveChat() {
  window.firebaseChat?.subscribe(list => {
    chatOnline = true;
    chatMessages = list.map(m => ({ nick: m.nick, text: m.text, time: chatTime(m.ts) || 'now' }));
    renderChatMessages();
  }).catch(error => console.error('[Kingdom 500 Chat]', error));

  if ('BroadcastChannel' in window) {
    liveChatChannel = new BroadcastChannel(CHAT_CHANNEL_NAME);
    liveChatChannel.onmessage = event => {
      if (chatOnline) return;
      const incoming = event.data?.type === 'chat' ? event.data.message : null;
      if (!incoming) return;
      const exists = chatMessages.some(m => m.time === incoming.time && m.nick === incoming.nick && m.text === incoming.text);
      if (!exists) { chatMessages.push(incoming); storeChat(); renderChatMessages(); }
    };
  }
  window.addEventListener('storage', event => {
    if (chatOnline || event.key !== CHAT_STORAGE_KEY || !event.newValue) return;
    try {
      const next = JSON.parse(event.newValue);
      if (Array.isArray(next)) { chatMessages = next; renderChatMessages(); }
    } catch {}
  });
}

function initChat() {
  const nickInput = document.getElementById('chat-nick');
  if (nickInput && savedChatNick) nickInput.value = savedChatNick;
  renderChatMessages();
  document.getElementById('chat-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const nick = document.getElementById('chat-nick')?.value.trim();
    const textInput = document.getElementById('chat-text');
    const text = textInput?.value.trim();
    if (!nick) { nickInput?.focus(); return; }
    if (!text) return;
    savedChatNick = nick;
    try { localStorage.setItem('k500_chat_nick', nick); } catch {}
    textInput.value = '';
    if (chatOnline) {
      try { await window.firebaseChat.send({ nick, text }); return; }
      catch (error) { console.error('[Kingdom 500 Chat] send failed', error); textInput.value = text; return; }
    }
    const message = { nick, text, time: now() };
    chatMessages.push(message);
    storeChat();
    liveChatChannel?.postMessage({ type: 'chat', message });
    renderChatMessages();
  });
}

function renderChatMessages() {
  const el = document.getElementById('chat-messages');
  if (!el) return;
  el.innerHTML = chatMessages.length
    ? chatMessages.map(m => `<div class="chat-msg"><div class="chat-msg-header"><span class="chat-msg-user">${esc(m.nick)}</span><span>${esc(m.time)}</span></div><div class="chat-msg-text">${esc(m.text)}</div></div>`).join('')
    : '<p class="empty-note">No messages yet. Say hello!</p>';
  el.scrollTop = el.scrollHeight;
  if (chatMessages.length > lastChatCount && lastChatCount > 0) popIn(el.lastElementChild);
  lastChatCount = chatMessages.length;
}
let lastChatCount = 0;

function now() { return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
