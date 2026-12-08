// Home page sections inspired by the official site's layout: features,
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

// The kingdom's gift code list. Codes saved in Council Hall before the list editor existed
// (extras.codesV missing) are shown first, then any of these not already listed.
export const defaultCodes = [
    { code: 'HALLOWEENVR2026', reward: '' },
    { code: 'VR3YEARS', reward: 'Limited uses' },
    { code: 'JOHNNYS26GIFTS', reward: 'Limited uses' },
    { code: 'VR3THANKS', reward: '' },
    { code: 'VR2026', reward: '' },
    { code: 'VRXMAS2025', reward: '' },
    { code: 'VRXHTTYD', reward: '' },
    { code: 'K7WAITFORU', reward: '' },
    { code: 'VRKVK7', reward: '' },
    { code: 'VRUPDATE2508', reward: '' },
    { code: 'VRTDJUN25', reward: '' },
    { code: 'VRTDMAY25', reward: '' },
    { code: 'VRHAPPY2ND', reward: '' },
    { code: 'JOHNNYSGIFT', reward: '' },
    { code: 'VR2TH?NKS', reward: '' },
    { code: 'VRTDAPR25', reward: '' },
    { code: 'VRKINGDOM500', reward: '' },
    { code: 'VRCWZRG2', reward: '' },
    { code: 'VRFINALRAID', reward: '' },
    { code: 'VRTDMAR25', reward: '' },
    { code: 'VRVDAY25', reward: '' },
    { code: 'VRTDFEB25', reward: '' },
    { code: 'VRKINGDOM450', reward: '' },
    { code: 'VRTDJAN25', reward: '' },
    { code: 'VR2025', reward: '' },
    { code: 'VRXMAS24', reward: '' },
    { code: 'VRXMAS2024', reward: '' },
    { code: 'VRNAVALDOMINION', reward: '' },
    { code: 'VRYEARENDTHX', reward: '' },
    { code: 'VRUPDATE1218', reward: '' },
    { code: 'VRKINGDOM400', reward: '' },
    { code: 'VRTDOCT24', reward: '' },
    { code: 'VRKINGDOM350', reward: '' },
    { code: 'VRKINGDOM300', reward: '' },
    { code: 'VRKINGDOM250', reward: '' },
    { code: 'VRKINGDOM200', reward: '' },
    { code: 'VRKINGDOM150', reward: '' },
    { code: 'AWAKENFIRSTO', reward: '' },
    { code: 'VRKINGDOM100', reward: '' },
    { code: 'VRKINGDOM50', reward: '' },
    { code: 'VR777', reward: '' }
];

export const defaultExtras = {
  codes: defaultCodes,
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
  const saved = list(x.codes).filter(c => c && c.code);
  let codes = saved;
  if (x.codesV !== 2) {
    const have = new Set(saved.map(c => String(c.code).toUpperCase()));
    codes = [...saved, ...defaultCodes.filter(c => !have.has(c.code.toUpperCase()))];
  }
  return {
    codes,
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
  return `    <section class="section two-col-section codes-join-section">
      <div class="codes-col">
        <div class="section-header align-left codes-head"><h2>Gift Codes</h2><button class="btn-gold-sm codes-all-btn" id="codes-all-btn" type="button">View all codes</button></div>
        <div class="codes-box wood-panel">
          <ul class="code-list code-rotator" id="code-list" aria-live="polite"></ul>
          <div class="code-dots" id="code-count" aria-hidden="true"></div>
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

// One code at a time, changing every 3 seconds; "View all codes" opens a window with the full list.
let rotateTimer = null;
const ROTATE_MS = 3000;

function codeItem(c) {
  const note = c.reward ? `<span class="code-reward">${esc(c.reward)}</span>` : '';
  return `<li><code class="gift-code">${esc(c.code)}</code>${note}<button class="btn-outline-sm copy-code" type="button" data-code="${esc(c.code)}">Copy</button></li>`;
}

async function copyCode(btn) {
  try { await navigator.clipboard.writeText(btn.dataset.code); btn.textContent = 'Copied'; } catch { btn.textContent = btn.dataset.code; }
  setTimeout(() => { if (btn.isConnected) btn.textContent = 'Copy'; }, 1600);
}

function openAllCodes(codes) {
  document.querySelector('.codes-modal')?.remove();
  const box = document.createElement('div');
  box.className = 'codes-modal';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'All gift codes');
  box.innerHTML = `<div class="codes-modal-card wood-panel">
      <button class="modal-close-btn" type="button" aria-label="Close">&times;</button>
      <h3>All Gift Codes <small>(${codes.length})</small></h3>
      <p class="redeem-how">In game: avatar (top left) → Settings → Redeem Gift.</p>
      <ul class="code-list codes-modal-list">${codes.map(codeItem).join('')}</ul>
    </div>`;
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey); document.getElementById('codes-all-btn')?.focus(); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  box.addEventListener('click', e => {
    if (e.target === box || e.target.closest('.modal-close-btn')) close();
    const b = e.target.closest('.copy-code'); if (b) copyCode(b);
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(box);
  box.querySelector('.modal-close-btn').focus();
}

export function fillExtras() {
  const x = readExtras();
  const codeList = document.getElementById('code-list');
  clearInterval(rotateTimer);
  if (codeList) {
    const codes = x.codes;
    const count = document.getElementById('code-count');
    const allBtn = document.getElementById('codes-all-btn');
    if (allBtn) { allBtn.hidden = !codes.length; allBtn.onclick = () => openAllCodes(codes); }
    codeList.onclick = e => { const b = e.target.closest('.copy-code'); if (b) copyCode(b); };
    if (!codes.length) {
      codeList.innerHTML = '<li class="code-empty">No active codes right now. Check back after the next event.</li>';
      if (count) count.textContent = '';
    } else {
      let i = 0, paused = false;
      const show = () => {
        codeList.innerHTML = codeItem(codes[i]);
        if (count) count.textContent = `${i + 1} / ${codes.length}`;
      };
      show();
      codeList.onmouseenter = () => { paused = true; };
      codeList.onmouseleave = () => { paused = false; };
      if (codes.length > 1 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        rotateTimer = setInterval(() => {
          if (!codeList.isConnected) { clearInterval(rotateTimer); return; }
          if (paused || document.hidden) return;
          i = (i + 1) % codes.length;
          show();
        }, ROTATE_MS);
      }
    }
  }
  renderCommunityLinks(x.discord);
}

export function renderCommunityLinks(discord = readExtras().discord) {
  const el = document.getElementById('footer-social');
  if (!el) return;
  const ours = safeUrl(discord) ? `<a class="social-link ours" href="${safeUrl(discord)}" target="_blank" rel="noopener noreferrer">Kingdom 500 Discord</a>` : '';
  el.innerHTML = `${ours}${officialLinks.map(l => `<a class="social-link" href="${l.url}" target="_blank" rel="noopener noreferrer">${l.label}</a>`).join('')}`;
}
