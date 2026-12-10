// Accessibility for Kingdom 500 Chat: text size, display options, screen reader labels and focus.
// Pinch zoom stays off (it stretched the app on iPhone), so text grows through the phone's own
// text size setting and the Text size option in Me instead.

const KEY = 'k5chat.display';
const SIZES = [[1, 'Default'], [1.15, 'Large'], [1.3, 'Larger'], [1.5, 'Extra large'], [1.75, 'Huge'], [2, 'Maximum (200%)']];
const root = document.documentElement;

export const display = (() => {
  try { return { scale: 1, bold: false, contrast: false, motion: false, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { return { scale: 1, bold: false, contrast: false, motion: false }; }
})();

// iPhone: Safari ignores the phone's text size for normal web text, but the system body font follows it.
// Measure it once and scale the whole app the same way (17px is the iPhone's default body size).
let iosScale = 1;
function measureIos() {
  if (!CSS.supports('font', '-apple-system-body')) return;
  const p = document.createElement('span');
  p.style.cssText = 'font:-apple-system-body;position:absolute;visibility:hidden';
  p.textContent = 'x';
  document.body.appendChild(p);
  const px = parseFloat(getComputedStyle(p).fontSize);
  p.remove();
  if (px > 0) iosScale = Math.min(3, Math.max(0.8, px / 17));
}

export function applyDisplay() {
  root.style.setProperty('--ts', String(Math.min(2, Math.max(1, Number(display.scale) || 1)) * iosScale));
  root.classList.toggle('a11y-bold', Boolean(display.bold));
  root.classList.toggle('a11y-contrast', Boolean(display.contrast));
  root.classList.toggle('a11y-motion', Boolean(display.motion));
  root.classList.toggle('big-text', (Number(display.scale) || 1) * iosScale >= 1.45);
}
function saveDisplay() { localStorage.setItem(KEY, JSON.stringify(display)); applyDisplay(); }

export function displayPanelHtml() {
  const cur = Number(display.scale) || 1;
  return `<section class="panel form" aria-labelledby="disp-h">
    <h3 id="disp-h">Display &amp; accessibility</h3>
    <label><span>Text size</span><select name="tscale">${SIZES.map(([v, l]) => `<option value="${v}" ${Math.abs(v - cur) < 0.01 ? 'selected' : ''}>${l}${v > 1 ? ` (${Math.round(v * 100)}%)` : ''}</option>`).join('')}</select>
      <small>Also follows your phone's text size setting.</small></label>
    <p class="ts-preview" aria-hidden="true">Shield up! Rally at 20:00 ⚔️</p>
    <label class="check"><input type="checkbox" name="tbold" ${display.bold ? 'checked' : ''}> Bold text</label>
    <label class="check"><input type="checkbox" name="tcontrast" ${display.contrast ? 'checked' : ''}> Higher contrast</label>
    <label class="check"><input type="checkbox" name="tmotion" ${display.motion ? 'checked' : ''}> Reduce motion</label>
  </section>`;
}
export function wireDisplay(v) {
  const sel = v.querySelector('[name=tscale]');
  if (!sel) return;
  sel.onchange = () => { display.scale = Number(sel.value); saveDisplay(); };
  v.querySelector('[name=tbold]').onchange = e => { display.bold = e.target.checked; saveDisplay(); };
  v.querySelector('[name=tcontrast]').onchange = e => { display.contrast = e.target.checked; saveDisplay(); };
  v.querySelector('[name=tmotion]').onchange = e => { display.motion = e.target.checked; saveDisplay(); };
}

// ---------- screen reader announcements ----------
let live = null;
export function announce(text) {
  if (!live) {
    live = document.createElement('div');
    live.className = 'sr'; live.setAttribute('aria-live', 'polite'); live.setAttribute('aria-atomic', 'true');
    document.body.appendChild(live);
  }
  live.textContent = '';
  setTimeout(() => { live.textContent = String(text).slice(0, 300); }, 60);
}

// ---------- labels the screens get after every render ----------
// Toggle buttons: the gold "on" look is also told to screen readers as pressed.
const TOGGLES = '.home-tabs button, .gal-tabs button, .bank-tabs button, .rsvp button, .chip, .rx, .rx-pick button, .poll-opt, .rally-join, .bnote-back, .bpaid';
// Emoji used as pictures next to a written name: hidden from screen readers so the name is read once.
const DECOR = '.av, .ti, .ico, .ch-ico, .room-ico, .head-circ, .rail-ch .circ, .swipe-ico, .live, .typing i, .q-curve, .chev';
function enhance(scope) {
  scope.querySelectorAll(TOGGLES).forEach(b => { if (b.getAttribute('role') !== 'tab') b.setAttribute('aria-pressed', String(b.classList.contains('on'))); });
  scope.querySelectorAll(DECOR).forEach(el => el.setAttribute('aria-hidden', 'true'));
  scope.querySelectorAll('.side-item, .rail-ch').forEach(a => { if (a.tagName === 'A') a.classList.contains('on') ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  // Small marks that only had a color or an emoji: give them words.
  scope.querySelectorAll('.lock:not([role]), .lk:not([role])').forEach(el => { el.setAttribute('role', 'img'); el.setAttribute('aria-label', el.title || 'Private'); });
  scope.querySelectorAll('.badge:not([role]), .rank:not([role]), .pinned:not([role]), .muted-ico:not([role])').forEach(el => { el.setAttribute('role', 'img'); el.setAttribute('aria-label', el.title || el.textContent.trim()); });
  scope.querySelectorAll('.dot:not([role])').forEach(el => { el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'New messages'); });
  scope.querySelectorAll('.online-pill .on-dot').forEach(el => { el.setAttribute('aria-hidden', 'true'); el.setAttribute('role', 'presentation'); });
  scope.querySelectorAll('.on-dot:not([role])').forEach(el => {
    const c = el.classList;
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', c.contains('dnd') ? 'Do not disturb' : c.contains('idle') ? 'Idle' : c.contains('on') || el.closest('.ch-head, .online-pill') ? 'Online' : 'Offline');
  });
  scope.querySelectorAll('.pill:not([aria-label])').forEach(el => el.setAttribute('aria-label', `, ${el.textContent.trim()}`));
  scope.querySelectorAll('.ch-head > b:not([role])').forEach(el => { el.setAttribute('role', 'heading'); el.setAttribute('aria-level', '1'); });
  scope.querySelectorAll('#app > .center:not([role])').forEach(el => el.setAttribute('role', 'main'));
  scope.querySelectorAll('.msg-row:not([role])').forEach(el => el.setAttribute('role', 'article'));
  scope.querySelectorAll('.t-side:not([aria-hidden])').forEach(el => el.setAttribute('aria-hidden', 'true'));
}
let queued = false;
function schedule() {
  if (queued) return;
  queued = true;
  queueMicrotask(() => { queued = false; enhance(document.body); });
}

// ---------- dialogs (sheets) and the channel circles: focus goes in, stays in, and comes back ----------
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const opener = new WeakMap();
function trapIn(box) {
  if (!box || box.dataset.a11y) return;
  box.dataset.a11y = '1';
  opener.set(box, document.activeElement);
  const h = box.querySelector('h2, h3');
  if (h && box.getAttribute('role') === 'dialog') { h.id ||= `dlg-${Math.random().toString(36).slice(2, 8)}`; box.setAttribute('aria-labelledby', h.id); }
  else if (box.getAttribute('role') === 'dialog' && !box.hasAttribute('aria-label')) box.setAttribute('aria-label', box.querySelector('.rx-pick') ? 'Message options' : 'Options');
  if (!box.contains(document.activeElement)) {
    const first = box.querySelector('[autofocus]') || box.querySelector(FOCUSABLE);
    box.setAttribute('tabindex', '-1');
    (first || box).focus({ preventScroll: true });
  }
}
function restoreFrom(box) {
  const back = opener.get(box);
  if (back && back.isConnected && document.activeElement === document.body) back.focus({ preventScroll: true });
}
document.addEventListener('keydown', e => {
  const box = document.querySelector('.sheet-wrap .sheet, .rail-wrap .rail, .viewer');
  if (!box) return;
  if (e.key === 'Escape' && box.classList.contains('rail')) { box.parentElement.remove(); return; }
  if (e.key !== 'Tab') return;
  const items = [...box.querySelectorAll(FOCUSABLE)].filter(el => el.offsetParent !== null || el === document.activeElement);
  if (!items.length) { e.preventDefault(); return; }
  const first = items[0], last = items[items.length - 1];
  if (e.shiftKey && (document.activeElement === first || !box.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (document.activeElement === last || !box.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
});

export function startA11y() {
  measureIos();
  applyDisplay();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { measureIos(); applyDisplay(); } });
  const mo = new MutationObserver(list => {
    schedule();
    for (const m of list) {
      m.addedNodes.forEach(n => {
        if (n.nodeType !== 1) return;
        if (n.matches('.sheet-wrap, .rail-wrap')) setTimeout(() => trapIn(n.querySelector('.sheet, .rail')), 30);
        if (n.matches('.viewer')) { n.setAttribute('role', 'dialog'); n.setAttribute('aria-modal', 'true'); n.setAttribute('aria-label', 'Photo'); setTimeout(() => trapIn(n), 30); }
      });
      m.removedNodes.forEach(n => {
        if (n.nodeType !== 1) return;
        const box = n.matches('.viewer') ? n : n.querySelector?.('.sheet, .rail');
        if (box) setTimeout(() => restoreFrom(box), 0);
      });
    }
  });
  mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  schedule();
}
