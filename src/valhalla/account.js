// Player account for the Valhalla Guide: sign in with email and password and the
// calculators (speedups, troops, building and research plans) are saved to the account,
// so they follow the player to any phone or computer. Without an account they stay in this browser.

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const A = { player: null, form: 'in', busy: false, msg: '', err: false, status: '', savedAt: 0 };
let hooks = null;   // { get(): state, set(state), redraw() }
let timer = null;
let loadedFor = null;

const fp = () => window.firebasePlayer;
const time = ts => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function errorText(error) {
  const code = error?.code || '';
  return ({
    'auth/invalid-email': 'That email address is not valid.',
    'auth/missing-password': 'Type a password.',
    'auth/weak-password': 'Use a password of at least 6 characters.',
    'auth/email-already-in-use': 'There is already an account with this email. Sign in instead.',
    'auth/invalid-credential': 'Wrong email or password.',
    'auth/wrong-password': 'Wrong email or password.',
    'auth/user-not-found': 'Wrong email or password.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
    'auth/network-request-failed': 'Could not reach the sign-in service. Check your connection.',
    'auth/operation-not-allowed': 'Player accounts are not switched on yet.',
    'k500/unavailable': 'Could not reach the sign-in service. Check your connection.',
    'PERMISSION_DENIED': 'Your account works, but saving is not switched on yet on the server.'
  })[code] || (String(error?.message || '').includes('ermission') ? 'Your account works, but saving is not switched on yet on the server.' : 'Something went wrong. Try again.');
}

export function initAccount(h) {
  hooks = h;
  const start = () => fp().watch(onPlayer);
  if (fp()) start();
  else window.addEventListener('load', () => fp() && start(), { once: true });
}

async function onPlayer(player) {
  const was = A.player?.uid;
  A.player = player;
  if (!player) { loadedFor = null; A.status = ''; if (was) hooks.redraw(); return; }
  if (loadedFor === player.uid) { hooks.redraw(); return; }
  loadedFor = player.uid;
  A.status = 'Loading your saved data…';
  hooks.redraw();
  try {
    const cloud = await fp().load();
    let data = null;
    try { data = cloud?.data ? JSON.parse(cloud.data) : null; } catch {}
    if (data && typeof data === 'object') {
      const view = hooks.get().view;
      hooks.set({ ...data, view });
      A.savedAt = cloud.ts || Date.now();
      A.status = '';
    } else {
      await push();   // first sign-in: keep what is already in this browser
    }
  } catch (error) {
    A.status = '';
    A.msg = errorText(error); A.err = true;
  }
  hooks.redraw();
}

async function push() {
  if (!A.player) return;
  try {
    const { view, ...rest } = hooks.get();
    await fp().save(JSON.stringify(rest));
    A.savedAt = Date.now(); A.status = '';
    if (A.err && A.msg.includes('saving')) { A.msg = ''; A.err = false; }
  } catch (error) {
    A.status = ''; A.msg = errorText(error); A.err = true;
  }
  paintStatus();
}

// Called after every change to the calculators.
export function queueSave() {
  if (!A.player) return;
  clearTimeout(timer);
  A.status = 'Saving…';
  paintStatus();
  timer = setTimeout(push, 1200);
}

function statusText() {
  if (!A.player) return '';
  if (A.status) return A.status;
  if (A.err && A.msg) return '';
  return A.savedAt ? `Saved to your account at ${time(A.savedAt)}` : 'Signed in';
}
function paintStatus() {
  document.querySelectorAll('[data-acctstatus]').forEach(el => { el.textContent = statusText(); });
  document.querySelectorAll('[data-acctmsg]').forEach(el => { el.textContent = A.msg; el.className = 'va-msg' + (A.err ? ' err' : ''); el.hidden = !A.msg; });
}

// Small pill in the top bar.
export function accountPill() {
  return A.player
    ? `<button type="button" class="vg-pill va-pill on" data-go="speedups" title="${esc(statusText())}">👤 ${esc(A.player.name)}</button>`
    : `<button type="button" class="vg-pill va-pill" data-go="speedups">👤 Sign in</button>`;
}

export function accountBox() {
  const msg = `<p class="va-msg${A.err ? ' err' : ''}" data-acctmsg role="status"${A.msg ? '' : ' hidden'}>${esc(A.msg)}</p>`;
  if (A.player) {
    return `<div class="va va-in"><div><span class="va-k">Signed in</span><b>${esc(A.player.name)}</b><small>${esc(A.player.email)}</small></div>
      <p class="va-status" data-acctstatus>${esc(statusText())}</p>${msg}
      <button type="button" class="vg-pill red" data-acct="out">Sign out</button></div>`;
  }
  const up = A.form === 'up';
  return `<form class="va" data-acctform="1" novalidate>
    <div class="va-tabs" role="tablist"><button type="button" role="tab" aria-selected="${!up}" class="${up ? '' : 'on'}" data-acct="in">Sign in</button><button type="button" role="tab" aria-selected="${up}" class="${up ? 'on' : ''}" data-acct="up">Create account</button></div>
    <p class="va-lead">${up ? 'Make a free account so your speedups and plans are saved and follow you to any phone or computer.' : 'Sign in to load your saved speedups and plans. Without an account they stay only in this browser.'}</p>
    <div class="va-fields">
      ${up ? '<label><span>Name in game</span><input name="name" autocomplete="nickname" maxlength="24" required></label>' : ''}
      <label><span>Email</span><input name="email" type="email" autocomplete="email" required></label>
      <label><span>Password</span><input name="password" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" minlength="6" required></label>
      <button type="submit" class="vt-buffs">${up ? 'Create account' : 'Sign in'}</button>
    </div>
    ${up ? '' : '<button type="button" class="va-forgot" data-acct="reset">Forgot password?</button>'}
    ${msg}
  </form>`;
}

export async function accountClick(d) {
  if (!d.acct) return false;
  if (d.acct === 'in' || d.acct === 'up') { A.form = d.acct; A.msg = ''; A.err = false; hooks.redraw(); return true; }
  if (d.acct === 'out') { try { await fp().signOut(); } catch {} A.msg = 'Signed out. Your numbers stay in this browser.'; A.err = false; hooks.redraw(); return true; }
  if (d.acct === 'reset') {
    const email = document.querySelector('.va input[name="email"]')?.value.trim();
    if (!email) { A.msg = 'Type your email first, then tap “Forgot password?”.'; A.err = true; paintStatus(); return true; }
    try { await fp().resetPassword(email); A.msg = 'If that email has an account, a reset link is on its way.'; A.err = false; }
    catch (error) { A.msg = errorText(error); A.err = true; }
    paintStatus();
    return true;
  }
  return false;
}

export async function accountSubmit(form) {
  if (A.busy || !fp()) return;
  const v = n => form.elements[n]?.value.trim() || '';
  const pw = form.elements.password?.value || '';
  if (A.form === 'up' && !v('name')) { A.msg = 'Type your name in game.'; A.err = true; paintStatus(); return; }
  const btn = form.querySelector('button[type="submit"]');
  const label = btn?.textContent;
  A.busy = true; A.msg = ''; A.err = false; paintStatus();
  if (btn) { btn.disabled = true; btn.textContent = 'Please wait…'; }
  try {
    if (A.form === 'up') await fp().signUp(v('name'), v('email'), pw);
    else await fp().signIn(v('email'), pw);
  } catch (error) {
    A.msg = errorText(error); A.err = true;
  }
  A.busy = false;
  if (btn?.isConnected) { btn.disabled = false; btn.textContent = label; }
  paintStatus();
}
