// Warrior Saga (Home → Warrior Saga): a wall where every Kingdom 500 player can pin a card with
// their name, rank (R1-R5), one profile photo and a comment. Cards can be searched and sorted. Players sign in with the same account as the
// Valhalla Guide (My Speedups), give the kingdom code once, and can edit or remove their own card.
// The admin removes cards in Council Hall.

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PHOTO_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const PHOTO_SIZE = 480;          // square, in pixels
const PHOTO_MAX_CHARS = 120000;  // the database rules allow up to 150000
const codeKey = uid => `k500_kp_code_${uid}`;
const RANKS = ['R1', 'R2', 'R3', 'R4', 'R5'];
const rankOf = p => (RANKS.includes(p?.rank) ? p.rank : '');

const S = { list: null, player: null, form: 'in', photo: '', busy: false, msg: '', err: false, draft: null };
let unwatchList = null;
let unwatchPlayer = null;

const fkp = () => window.firebaseKingdomPlayers;
const fp = () => window.firebasePlayer;
const mine = () => (S.player && S.list ? S.list.find(p => p.uid === S.player.uid) : null);
const codeKnown = () => { try { return !!S.player && localStorage.getItem(codeKey(S.player.uid)) === '1'; } catch { return false; } };

function errorText(error, sentCode) {
  const code = error?.code || '';
  const text = ({
    'auth/invalid-email': 'That email address is not valid.',
    'auth/missing-password': 'Type a password.',
    'auth/weak-password': 'Use a password of at least 6 characters.',
    'auth/email-already-in-use': 'There is already an account with this email. Sign in instead.',
    'auth/invalid-credential': 'Wrong email or password.',
    'auth/wrong-password': 'Wrong email or password.',
    'auth/user-not-found': 'Wrong email or password.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
    'auth/network-request-failed': 'Could not reach the server. Check your connection.',
    'auth/operation-not-allowed': 'Player accounts are not switched on yet.',
    'k500/unavailable': 'Could not reach the server. Check your connection.'
  })[code];
  if (text) return text;
  if (code === 'PERMISSION_DENIED' || String(error?.message || '').includes('ermission')) {
    return sentCode
      ? 'The kingdom code is wrong (or Kingdom Players is not switched on yet on the server).'
      : 'Please type the kingdom code again.';
  }
  return 'Something went wrong. Try again.';
}

/** Square-crops the picture from the centre and shrinks it to a small JPEG data URL. */
export function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const out = Math.min(PHOTO_SIZE, side);
      const c = document.createElement('canvas');
      c.width = c.height = out;
      const g = c.getContext('2d');
      g.fillStyle = '#1c130d';
      g.fillRect(0, 0, out, out);
      g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, out, out);
      URL.revokeObjectURL(url);
      let q = 0.82, data = c.toDataURL('image/jpeg', q);
      while (data.length > PHOTO_MAX_CHARS && q > 0.4) { q -= 0.1; data = c.toDataURL('image/jpeg', q); }
      if (data.length > PHOTO_MAX_CHARS) { reject(new Error('too big')); return; }
      resolve(data);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('not an image')); };
    img.src = url;
  });
}

export function renderKingdomPlayers(backBtn = '') {
  return `<main class="main-content subpage-content kp-page">
    <div class="subpage-header">
      ${backBtn}
      <h1>WARRIOR SAGA</h1>
      <p class="section-subtitle">Every warrior of Kingdom 500: a name, a rank, a face and a word for the kingdom.</p>
    </div>
    <section class="section kp-form-section"><div class="form-container glass-card kp-panel" id="kp-panel"></div></section>
    <section class="section kp-wall-section">
      <div class="section-header"><h2>The Warriors of 500</h2></div>
      <p class="section-note" id="kp-count"></p>
      <div class="roster-controls glass-card">
        <div class="search-box"><input type="text" id="roster-search" placeholder="Search warrior name or rank..." aria-label="Search warrior name or rank"></div>
        <div class="filter-group"><select id="sort-filter" aria-label="Sort warriors"><option value="rank">Sort by Rank (R5 first)</option><option value="name">Sort by Name (A-Z)</option><option value="new">Sort by Newest</option></select></div>
      </div>
      <div class="kp-grid" id="kp-grid"></div>
    </section>
  </main>`;
}

export function initKingdomPlayers() {
  stopKingdomPlayers();
  S.list = null; S.msg = ''; S.err = false; S.photo = ''; S.draft = null;
  drawGrid();
  drawPanel();
  const panel = document.getElementById('kp-panel');
  panel?.addEventListener('click', onClick);
  panel?.addEventListener('submit', onSubmit);
  panel?.addEventListener('change', onChange);
  panel?.addEventListener('input', keepDraft);
  document.getElementById('roster-search')?.addEventListener('input', drawGrid);
  document.getElementById('sort-filter')?.addEventListener('change', drawGrid);

  const start = async () => {
    if (!document.getElementById('kp-grid')) return;
    unwatchPlayer = fp()?.watch(player => {
      const was = S.player?.uid;
      S.player = player;
      if (was !== player?.uid) { S.photo = ''; S.draft = null; drawPanel(); }
    });
    const stop = await fkp()?.watch(list => {
      S.list = list || [];
      drawGrid();
      if (!S.draft) drawPanel();
    });
    // The page may have been left while the listener was starting.
    if (document.getElementById('kp-grid')) unwatchList = stop || null; else stop?.();
  };
  if (fkp()) start(); else window.addEventListener('load', start, { once: true });
}

export function stopKingdomPlayers() {
  unwatchList?.(); unwatchList = null;
  unwatchPlayer?.(); unwatchPlayer = null;
}

function drawGrid() {
  const grid = document.getElementById('kp-grid');
  const count = document.getElementById('kp-count');
  if (!grid) return;
  if (S.list === null) { grid.innerHTML = '<p class="kp-empty">Loading the warriors…</p>'; if (count) count.textContent = ''; return; }
  if (count) count.textContent = S.list.length ? `${S.list.length} warrior${S.list.length === 1 ? '' : 's'} have pinned their card.` : '';
  if (!S.list.length) { grid.innerHTML = '<p class="kp-empty">No cards yet. Be the first warrior on the wall!</p>'; return; }
  const search = (document.getElementById('roster-search')?.value || '').trim().toLowerCase();
  const sort = document.getElementById('sort-filter')?.value || 'rank';
  let list = search ? S.list.filter(p => String(p.name || '').toLowerCase().includes(search) || rankOf(p).toLowerCase().includes(search)) : [...S.list];
  const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''));
  if (sort === 'name') list.sort(byName);
  else if (sort === 'new') list.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  else list.sort((a, b) => (rankOf(b) || 'R0').localeCompare(rankOf(a) || 'R0') || byName(a, b));
  if (!list.length) { grid.innerHTML = '<p class="kp-empty">No warriors match your search.</p>'; return; }
  grid.innerHTML = list.map(p => {
    const photo = PHOTO_RE.test(p.photo || '') ? p.photo : '';
    const me = S.player && p.uid === S.player.uid;
    return `<article class="kp-card leader-card${me ? ' kp-me' : ''}">
      <div class="leader-portrait kp-portrait">${photo ? `<img src="${photo}" alt="${esc(p.name)}" class="officer-photo-img" loading="lazy">` : `<span class="kp-initial" aria-hidden="true">${esc((p.name || '?').charAt(0).toUpperCase())}</span>`}</div>
      ${rankOf(p) ? `<div class="leader-role">Rank ${rankOf(p)}</div>` : ''}
      <h3 class="leader-name">${esc(p.name)}</h3>
      ${me ? '<span class="badge-tag">Your card</span>' : ''}
      <p class="kp-comment">${esc(p.comment)}</p>
    </article>`;
  }).join('');
}

function msgHtml() {
  return `<p class="kp-msg${S.err ? ' err' : ''}" role="status"${S.msg ? '' : ' hidden'}>${esc(S.msg)}</p>`;
}

function drawPanel() {
  const panel = document.getElementById('kp-panel');
  if (!panel) return;
  if (!S.player) {
    const up = S.form === 'up';
    panel.innerHTML = `<h3>Pin your card on the wall</h3>
      <p class="kp-lead">Sign in with your Kingdom 500 player account (the same one as My Speedups in the Valhalla Guide). No account yet? Make one here, it is free.</p>
      <div class="kp-tabs" role="tablist">
        <button type="button" role="tab" aria-selected="${!up}" class="${up ? '' : 'on'}" data-kp="in">Sign in</button>
        <button type="button" role="tab" aria-selected="${up}" class="${up ? 'on' : ''}" data-kp="up">Create account</button>
      </div>
      <form data-kpform="auth" novalidate>
        ${up ? '<div class="form-group"><label for="kp-acc-name">Name in game</label><input id="kp-acc-name" name="name" autocomplete="nickname" maxlength="24" required></div>' : ''}
        <div class="form-row">
          <div class="form-group"><label for="kp-email">Email</label><input id="kp-email" name="email" type="email" autocomplete="email" required></div>
          <div class="form-group"><label for="kp-pass">Password</label><input id="kp-pass" name="password" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" minlength="6" required></div>
        </div>
        <button class="btn-primary-block" type="submit">${up ? 'Create account' : 'Sign in'}</button>
      </form>
      ${msgHtml()}`;
    return;
  }
  const card = mine();
  const d = S.draft || { name: card?.name || S.player.name || '', rank: rankOf(card), comment: card?.comment || '' };
  const photo = S.photo || (PHOTO_RE.test(card?.photo || '') ? card.photo : '');
  const needCode = !codeKnown();
  panel.innerHTML = `<h3>${card ? 'Edit your card' : 'Pin your card on the wall'}</h3>
    <p class="kp-lead">Signed in as <b>${esc(S.player.name)}</b>. ${card ? 'Change anything and save again.' : 'One card per player. You can change it any time.'}</p>
    <form data-kpform="card" novalidate>
      <div class="kp-form-grid">
        <div class="kp-photo-pick">
          <div class="kp-photo-preview">${photo ? `<img src="${photo}" alt="Your photo">` : '<span aria-hidden="true">📷</span>'}</div>
          <label class="btn-outline-sm kp-photo-btn" for="kp-photo">${photo ? 'Change photo' : 'Choose photo'}</label>
          <input id="kp-photo" name="photo" type="file" accept="image/*" class="sr-only">
        </div>
        <div class="kp-fields">
          <div class="form-row">
            <div class="form-group"><label for="kp-name">Name in game *</label><input id="kp-name" name="name" maxlength="24" required value="${esc(d.name)}"></div>
            <div class="form-group kp-rank"><label for="kp-rank">Rank *</label><select id="kp-rank" name="rank" required><option value="">Choose rank…</option>${RANKS.map(r => `<option${r === d.rank ? ' selected' : ''}>${r}</option>`).join('')}</select></div>
          </div>
          <div class="form-group"><label for="kp-comment">Your comment *</label><textarea id="kp-comment" name="comment" maxlength="300" rows="3" required placeholder="A word for the kingdom…">${esc(d.comment)}</textarea></div>
          ${needCode ? '<div class="form-group"><label for="kp-code">Kingdom code *</label><input id="kp-code" name="code" type="password" maxlength="20" autocomplete="off" required><small class="kp-hint">Ask your alliance leaders for it. Only asked once.</small></div>' : ''}
        </div>
      </div>
      <div class="kp-actions">
        <button class="btn-primary-block" type="submit">${card ? '💾 Save my card' : '⚔️ Pin my card'}</button>
        ${card ? '<button class="btn-outline-sm" type="button" data-kp="remove">Remove my card</button>' : ''}
        <button class="lnk-btn" type="button" data-kp="out">Sign out</button>
      </div>
    </form>
    ${msgHtml()}`;
}

function keepDraft() {
  const f = document.querySelector('#kp-panel form[data-kpform="card"]');
  if (f) S.draft = { name: f.elements.name.value, rank: f.elements.rank.value, comment: f.elements.comment.value };
}

function setMsg(msg, err = false) {
  S.msg = msg; S.err = err;
  const el = document.querySelector('#kp-panel .kp-msg');
  if (el) { el.textContent = msg; el.className = 'kp-msg' + (err ? ' err' : ''); el.hidden = !msg; }
}

async function onChange(e) {
  if (e.target.id !== 'kp-photo') return;
  const file = e.target.files?.[0];
  if (!file) return;
  keepDraft();
  try {
    S.photo = await shrinkPhoto(file);
    S.msg = ''; S.err = false;
  } catch {
    S.msg = 'That file could not be used as a photo. Try a JPG or PNG.'; S.err = true;
  }
  drawPanel();
}

async function onClick(e) {
  const b = e.target.closest('[data-kp]');
  if (!b || S.busy) return;
  const k = b.dataset.kp;
  if (k === 'in' || k === 'up') { S.form = k; S.msg = ''; S.err = false; drawPanel(); return; }
  if (k === 'out') {
    try { await fp().signOut(); } catch {}
    S.photo = ''; S.draft = null; S.msg = 'Signed out.'; S.err = false; drawPanel();
    return;
  }
  if (k === 'remove') {
    const ask = 'Remove your card from the Warrior Saga?';
    const ok = window.adminEngine?._confirm ? await window.adminEngine._confirm(ask, 'Yes, remove') : window.confirm(ask);
    if (!ok) return;
    S.busy = true; b.disabled = true;
    try { await fkp().removeMine(); S.photo = ''; S.draft = null; S.msg = 'Your card was removed.'; S.err = false; }
    catch (error) { S.msg = errorText(error, false); S.err = true; }
    S.busy = false;
    drawPanel();
  }
}

async function onSubmit(e) {
  e.preventDefault();
  if (S.busy) return;
  const form = e.target;
  const v = n => form.elements[n]?.value.trim() || '';
  const btn = form.querySelector('button[type="submit"]');
  const label = btn?.textContent;
  const busy = on => { S.busy = on; if (btn?.isConnected) { btn.disabled = on; btn.textContent = on ? 'Please wait…' : label; } };

  if (form.dataset.kpform === 'auth') {
    const up = S.form === 'up';
    if (up && !v('name')) { setMsg('Type your name in game.', true); return; }
    busy(true); setMsg('');
    try {
      if (up) await fp().signUp(v('name'), v('email'), form.elements.password.value);
      else await fp().signIn(v('email'), form.elements.password.value);
      S.msg = ''; S.err = false;
    } catch (error) { setMsg(errorText(error), true); }
    busy(false);
    return;
  }

  const name = v('name'), rank = v('rank'), comment = v('comment'), code = v('code');
  const card = mine();
  const photo = S.photo || (PHOTO_RE.test(card?.photo || '') ? card.photo : '');
  if (!name) { setMsg('Type your name in game.', true); return; }
  if (!RANKS.includes(rank)) { setMsg('Choose your rank (R1 to R5).', true); return; }
  if (!photo) { setMsg('Choose a profile photo.', true); return; }
  if (!comment) { setMsg('Write a short comment.', true); return; }
  const needCode = !codeKnown();
  if (needCode && !code) { setMsg('Type the kingdom code.', true); return; }
  keepDraft();
  busy(true); setMsg('');
  try {
    await fkp().save({ name, rank, comment, photo }, needCode ? code : '');
    try { localStorage.setItem(codeKey(S.player.uid), '1'); } catch {}
    S.photo = ''; S.draft = null;
    S.msg = card ? 'Your card is saved.' : 'Your card is on the wall!'; S.err = false;
    busy(false);
    drawPanel();
    document.querySelector('.kp-me')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch (error) {
    busy(false);
    if (!needCode) { try { localStorage.removeItem(codeKey(S.player.uid)); } catch {} }
    S.msg = errorText(error, needCode); S.err = true;
    drawPanel();
  }
}
