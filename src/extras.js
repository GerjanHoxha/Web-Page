import { heroCodex, troopInfo, TROOPS, TIERS } from './heroes-data.js';

// Home page sections inspired by the official site's layout: features, heroes,
// gift codes, download/join and the community links. Text is our own.

export const storeLinks = [
  { label: 'App Store', sub: 'iPhone & iPad', url: 'https://apps.apple.com/app/id6443577184' },
  { label: 'Google Play', sub: 'Android', url: 'https://play.google.com/store/apps/details?id=com.igg.android.vikingriseglobal' },
  { label: 'PC', sub: 'Official client', url: 'https://vr.igg.com/pc/' },
  { label: 'Steam', sub: 'PC', url: 'https://store.steampowered.com/app/2819520/' }
];

export const officialLinks = [
  { label: 'YouTube', url: 'https://www.youtube.com/@viking_rise' },
  { label: 'TikTok', url: 'https://www.tiktok.com/@vikingrise' },
  { label: 'Facebook', url: 'https://www.facebook.com/107783438393730/' },
  { label: 'Instagram', url: 'https://www.instagram.com/vikingrise/' },
  { label: 'Official Discord', url: 'https://discord.gg/sqXqTBSv3w' },
  { label: 'Official Site', url: 'https://vikingrise.igg.com/' }
];

export const defaultExtras = {
  codes: [{ code: 'VR777', reward: 'Gift code shared on the official site' }],
  heroes: ['Ragnar', 'Ivana', 'Laird', 'Artur', 'Bjorn', 'Rollo'].map(name => ({ name, role: '', img: '', note: '' })),
  discord: '',
  contact: ''
};

const features = [
  { rune: 'ᚱ', title: 'Raid by Sea', text: 'Longships carry our armies. Naval battles decide who holds the coast.' },
  { rune: 'ᛞ', title: 'Tame the Dragon', text: 'Raise an ancient dragon and bring it to the front line.' },
  { rune: 'ᛟ', title: 'Build Your Hold', text: 'Shape your territory, grow your city and arm your clan.' },
  { rune: 'ᛏ', title: 'War in Real Time', text: 'March, rally and reinforce live, side by side with the kingdom.' },
  { rune: 'ᛉ', title: 'Heroes of the North', text: 'Lead with legends of the sagas and build them your way.' },
  { rune: 'ᛗ', title: 'Kingdom vs Kingdom', text: 'Every KvK is fought together. Kingdom 500 plays as one family.' }
];

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function safeUrl(url, allowData = false) {
  const v = typeof url === 'string' ? url.trim() : '';
  return /^https:\/\//.test(v) || (allowData && /^data:image\//.test(v)) ? esc(v) : '';
}

export function readExtras() {
  let x = window.firebaseData?.read?.('extras');
  if (!x) { try { x = JSON.parse(localStorage.getItem('k500_extras') || 'null'); } catch { x = null; } }
  x = x && typeof x === 'object' ? x : {};
  const list = v => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);
  const codes = list(x.codes).filter(c => c && c.code);
  const heroes = list(x.heroes).filter(h => h && h.name);
  return {
    codes: x.codes ? codes : defaultExtras.codes,
    heroes: heroes.length ? heroes : defaultExtras.heroes,
    discord: typeof x.discord === 'string' ? x.discord : '',
    contact: typeof x.contact === 'string' ? x.contact : ''
  };
}

export function renderFeatures() {
  return `<section class="section feature-section">
      <div class="section-header"><h2>Why Viking Rise</h2></div>
      <div class="feature-grid">${features.map(f => `<div class="feature-tile"><span class="feature-rune" aria-hidden="true">${f.rune}</span><h3>${f.title}</h3><p>${f.text}</p></div>`).join('')}</div>
    </section>`;
}

export function renderHeroesSection() {
  const chip = (group, v, label = v) => `<button type="button" class="codex-chip${v === '' ? ' on' : ''}" data-group="${group}" data-v="${v}">${label}</button>`;
  return `<section class="section heroes-section" id="heroes">
      <div class="section-header"><h2>Council Picks</h2></div>
      <p class="section-note">The heroes Kingdom 500 leans on right now. Tap one for the council's build notes.</p>
      <div class="hero-card-grid" id="hero-card-grid"></div>
    </section>
    <section class="section codex-section" id="hero-codex">
      <div class="section-header"><h2>Hero Codex</h2></div>
      <p class="section-note">Every commander, sorted by troop type. Tiers are community ratings; tap a hero for details.</p>
      <div class="codex-filters">
        <label class="sr-only" for="codex-search">Search heroes</label>
        <input id="codex-search" type="search" placeholder="Search a hero…" maxlength="30">
        <div class="codex-chips" role="group" aria-label="Troop type">${chip('t', '', 'All')}${TROOPS.map(t => chip('t', t)).join('')}</div>
        <div class="codex-chips" role="group" aria-label="Tier">${chip('tier', '', 'Any tier')}${TIERS.map(t => chip('tier', t, t + ' tier')).join('')}</div>
        <div class="codex-chips" role="group" aria-label="Rarity">${chip('r', '', 'Any rarity')}${['Legendary', 'Epic', 'Rare'].map(r => chip('r', r)).join('')}</div>
      </div>
      <p class="codex-count" id="codex-count" aria-live="polite"></p>
      <div class="codex-grid" id="codex-grid"></div>
    </section>`;
}

const findCodex = name => heroCodex.find(c => c.name.toLowerCase() === String(name || '').trim().toLowerCase());

function fillCodex() {
  const grid = document.getElementById('codex-grid');
  if (!grid) return;
  const state = { t: '', tier: '', r: '', q: '' };
  const tierRank = { S: 0, A: 1, B: 2, C: 3, '': 4 };
  const draw = () => {
    const list = heroCodex
      .filter(h => (!state.t || h.t === state.t) && (!state.tier || h.tier === state.tier) && (!state.r || h.r === state.r) && (!state.q || h.name.toLowerCase().includes(state.q)))
      .sort((a, b) => tierRank[a.tier] - tierRank[b.tier] || TROOPS.indexOf(a.t) - TROOPS.indexOf(b.t) || a.name.localeCompare(b.name));
    document.getElementById('codex-count').textContent = `${list.length} hero${list.length === 1 ? '' : 'es'}`;
    grid.innerHTML = list.length ? list.map(h => `<button type="button" class="codex-card r-${h.r.toLowerCase()}" data-name="${esc(h.name)}">
        <span class="codex-mono" aria-hidden="true">${esc(h.name.charAt(0))}</span>
        <span class="codex-info"><span class="codex-name">${esc(h.name)}</span><span class="codex-meta">${h.t} · ${h.r}</span></span>
        ${h.tier ? `<span class="codex-tier tier-${h.tier}">${h.tier}</span>` : ''}
      </button>`).join('') : '<p class="codex-empty">No heroes match these filters.</p>';
    grid.querySelectorAll('.codex-card').forEach(btn => btn.addEventListener('click', () => {
      const pick = readExtras().heroes.find(p => p.name.toLowerCase() === btn.dataset.name.toLowerCase());
      openHeroDialog({ ...(pick || {}), name: btn.dataset.name });
    }));
  };
  document.querySelectorAll('.codex-chip').forEach(btn => btn.addEventListener('click', () => {
    document.querySelectorAll(`.codex-chip[data-group="${btn.dataset.group}"]`).forEach(b => b.classList.toggle('on', b === btn));
    state[btn.dataset.group] = btn.dataset.v;
    draw();
  }));
  document.getElementById('codex-search')?.addEventListener('input', e => { state.q = e.target.value.trim().toLowerCase(); draw(); });
  draw();
}

export function renderExtrasShells() {
  return `    <section class="section two-col-section codes-join-section">
      <div class="codes-col">
        <div class="section-header align-left"><h2>Gift Codes</h2></div>
        <div class="codes-box wood-panel">
          <ul class="code-list" id="code-list"></ul>
          <p class="redeem-how"><strong>How to redeem:</strong> in game, tap your avatar (top left), then Settings, then Redeem Gift, and enter the code.</p>
        </div>
      </div>
      <div class="join-col">
        <div class="section-header align-left"><h2>Download &amp; Join</h2></div>
        <div class="join-box wood-panel">
          <div class="store-row">${storeLinks.map(s => `<a class="store-btn" href="${s.url}" target="_blank" rel="noopener noreferrer"><span>${s.sub}</span>${s.label}</a>`).join('')}</div>
          <ol class="join-steps">
            <li>Install Viking Rise and build up your city.</li>
            <li>Send us a migration application with your might and player ID.</li>
            <li>When the migration window opens, use a migration scroll to move to Kingdom 500.</li>
          </ol>
          <button class="btn-gold-sm" type="button" onclick="navigateSPA('apply')">Apply to Migrate</button>
        </div>
      </div>
    </section>`;
}

export function fillExtras() {
  const x = readExtras();
  const codeList = document.getElementById('code-list');
  if (codeList) {
    codeList.innerHTML = x.codes.length
      ? x.codes.map(c => `<li><code class="gift-code">${esc(c.code)}</code><span class="code-reward">${esc(c.reward)}</span><button class="btn-outline-sm copy-code" type="button" data-code="${esc(c.code)}">Copy</button></li>`).join('')
      : '<li class="code-empty">No active codes right now. Check back after the next event.</li>';
    codeList.querySelectorAll('.copy-code').forEach(btn => btn.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(btn.dataset.code); btn.textContent = 'Copied'; } catch { btn.textContent = btn.dataset.code; }
      setTimeout(() => { btn.textContent = 'Copy'; }, 1600);
    }));
  }
  const grid = document.getElementById('hero-card-grid');
  if (grid) {
    grid.innerHTML = x.heroes.map((h, i) => {
      const img = safeUrl(h.img, true);
      return `<button type="button" class="hero-card" data-i="${i}">
        <span class="hero-card-art">${img ? `<img src="${img}" alt="" loading="lazy">` : `<span class="hero-monogram" aria-hidden="true">${esc(h.name.charAt(0))}</span>`}</span>
        <span class="hero-card-name">${esc(h.name)}</span>${(h.role || findCodex(h.name)?.t) ? `<span class="hero-card-role">${esc(h.role || findCodex(h.name).t)}</span>` : ''}
      </button>`;
    }).join('');
    grid.querySelectorAll('.hero-card').forEach(btn => btn.addEventListener('click', () => openHeroDialog(x.heroes[Number(btn.dataset.i)])));
  }
  if (!document.getElementById('codex-grid')?.dataset.ready) {
    const cg = document.getElementById('codex-grid');
    if (cg) { cg.dataset.ready = '1'; fillCodex(); }
  }
  renderCommunityLinks(x.discord);
}

function openHeroDialog(h) {
  document.querySelector('.hero-dialog')?.remove();
  const c = findCodex(h.name);
  const img = safeUrl(h.img, true);
  const dlg = document.createElement('div');
  dlg.className = 'hero-dialog lightbox';
  dlg.setAttribute('role', 'dialog');
  dlg.setAttribute('aria-modal', 'true');
  dlg.setAttribute('aria-label', h.name);
  dlg.innerHTML = `<div class="hero-dialog-card wood-panel">
      <button class="hero-dialog-close" type="button" aria-label="Close">✕</button>
      ${img ? `<img src="${img}" alt="">` : `<span class="hero-monogram big" aria-hidden="true">${esc(h.name.charAt(0))}</span>`}
      <h3>${esc(h.name)}</h3>${h.role ? `<p class="hero-card-role">${esc(h.role)}</p>` : ''}
      ${c ? `<div class="hero-badges"><span>${c.t}</span><span class="r-${c.r.toLowerCase()}">${c.r}</span>${c.tier ? `<span class="tier-${c.tier}">${c.tier} tier</span>` : ''}</div>
      ${c.use ? `<p class="hero-use">${esc(c.use)}</p>` : ''}
      <p class="hero-troop">${esc(troopInfo[c.t] || '')}</p>
      <p class="hero-get"><strong>How to get:</strong> ${esc(c.get)}</p>` : ''}
      <h4 class="hero-note-title">Council notes</h4>
      <p class="hero-note">${h.note ? esc(h.note) : 'The council has not written a build for this hero yet.'}</p>
    </div>`;
  const close = () => { dlg.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.hero-dialog-close')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(dlg);
  dlg.querySelector('.hero-dialog-close').focus();
}

export function renderCommunityLinks(discord = readExtras().discord) {
  const el = document.getElementById('footer-social');
  if (!el) return;
  const ours = safeUrl(discord) ? `<a class="social-link ours" href="${safeUrl(discord)}" target="_blank" rel="noopener noreferrer">Kingdom 500 Discord</a>` : '';
  el.innerHTML = `${ours}${officialLinks.map(l => `<a class="social-link" href="${l.url}" target="_blank" rel="noopener noreferrer">${l.label}</a>`).join('')}`;
}
