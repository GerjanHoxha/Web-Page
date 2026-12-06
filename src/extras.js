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
  heroes: ['Ragnar', 'Bjorn', 'Ivar the Boneless', 'Sigurd Snake-eye', 'Harald Bluetooth', 'Rollo'].map(name => ({ name, role: '', img: '', note: '' })),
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

export function renderExtrasShells() {
  return `<section class="section heroes-section" id="heroes">
      <div class="section-header"><h2>Heroes of the Kingdom</h2></div>
      <p class="section-note">The heroes Kingdom 500 leans on. Tap one for the council's build notes.</p>
      <div class="hero-card-grid" id="hero-card-grid"></div>
    </section>
    <section class="section two-col-section codes-join-section">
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
        <span class="hero-card-name">${esc(h.name)}</span>${h.role ? `<span class="hero-card-role">${esc(h.role)}</span>` : ''}
      </button>`;
    }).join('');
    grid.querySelectorAll('.hero-card').forEach(btn => btn.addEventListener('click', () => openHeroDialog(x.heroes[Number(btn.dataset.i)])));
  }
  renderCommunityLinks(x.discord);
}

function openHeroDialog(h) {
  document.querySelector('.hero-dialog')?.remove();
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
