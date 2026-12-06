// "Give Your Opinion": pick a leader, everyone else fades away, the leader moves to the
// centre and up to 12 notes from players appear around them. Anyone can post a note.
import { animate, stagger } from 'motion';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const NICK_KEY = 'k500_chat_nick';

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** officers: [{ name, role, photo }] (photo already safe/escaped or empty). */
export function renderOpinions(officers) {
  return `<section class="section opinion-section" id="opinions">
    <div class="section-header"><h2>Give Your Opinion</h2></div>
    <p class="section-note">Tap a leader to see what the kingdom says, then pin your own note.</p>
    <div class="opinion-stage" id="opinion-stage">
      <div class="opinion-picks">
        ${officers.map((o, i) => `<button type="button" class="opinion-pick" data-slot="${i}" aria-label="Opinions about ${esc(o.name)}">
          <span class="opinion-face">${o.photo ? `<img src="${o.photo}" alt="" loading="lazy" onerror="this.remove()">` : ''}<span class="opinion-initial" aria-hidden="true">${esc((o.name || '?').charAt(0))}</span></span>
          <span class="opinion-name">${esc(o.name)}</span><span class="opinion-role">${esc(o.role)}</span>
        </button>`).join('')}
      </div>
      <div class="opinion-notes" id="opinion-notes" aria-live="polite"></div>
      <div class="opinion-focus-ui" hidden>
        <button type="button" class="btn-outline-sm opinion-back">← All leaders</button>
        <form class="opinion-form" id="opinion-form">
          <label class="sr-only" for="opinion-nick">Your name</label>
          <input id="opinion-nick" maxlength="16" placeholder="Your name">
          <label class="sr-only" for="opinion-text">Your note</label>
          <input id="opinion-text" maxlength="140" placeholder="Your opinion…" required>
          <button class="btn-gold-sm" type="submit">Pin it</button>
        </form>
        <p class="opinion-status" id="opinion-status" role="status"></p>
      </div>
    </div>
  </section>`;
}

export function initOpinions() {
  const stage = document.getElementById('opinion-stage');
  if (!stage) return;
  const picks = [...stage.querySelectorAll('.opinion-pick')];
  const notesBox = stage.querySelector('#opinion-notes');
  const ui = stage.querySelector('.opinion-focus-ui');
  const form = stage.querySelector('#opinion-form');
  const status = stage.querySelector('#opinion-status');
  const nickIn = stage.querySelector('#opinion-nick');
  nickIn.value = localStorage.getItem(NICK_KEY) || '';
  let active = null, unwatch = null, lastIds = new Set();
  const still = reduced();
  const small = () => window.matchMedia('(max-width: 760px)').matches;

  function drawNotes(list) {
    const fresh = list.filter(n => !lastIds.has(n.id));
    lastIds = new Set(list.map(n => n.id));
    if (!list.length) {
      notesBox.innerHTML = '<div class="opinion-note empty" style="--a:0"><p>No notes yet. Be the first!</p></div>';
    } else {
      notesBox.innerHTML = list.map((n, i) => {
        const tilt = ((i * 37) % 9) - 4;
        return `<div class="opinion-note c${i % 4}" data-id="${esc(n.id)}" style="--i:${i};--n:${list.length};--tilt:${tilt}deg"><p>${esc(n.text)}</p><span>— ${esc(n.nick || 'Anonymous')}</span></div>`;
      }).join('');
    }
    placeNotes();
    if (still) return;
    const els = [...notesBox.querySelectorAll('.opinion-note')].filter(el => !el.dataset.id || fresh.some(f => f.id === el.dataset.id));
    if (els.length) animate(els, { opacity: [0, 1], scale: [0.3, 1] }, { delay: stagger(0.06), type: 'spring', bounce: 0.4, duration: 0.7 });
  }

  // Notes sit on an ellipse around the centred leader (a simple grid on phones).
  function placeNotes() {
    const notes = [...notesBox.querySelectorAll('.opinion-note')];
    if (small()) { notes.forEach(el => { el.style.left = ''; el.style.top = ''; }); return; }
    const n = Math.max(notes.length, 1);
    notes.forEach((el, i) => {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
      el.style.left = `${50 + Math.cos(a) * 37}%`;
      el.style.top = `${44 + Math.sin(a) * 33}%`;
    });
  }

  function centreOffset(btn) {
    const s = stage.getBoundingClientRect(), b = btn.getBoundingClientRect();
    const targetY = small() ? s.top + 90 : s.top + s.height * 0.44 - 20;
    return { x: s.left + s.width / 2 - (b.left + b.width / 2), y: targetY - (b.top + b.height / 2) };
  }

  async function focus(btn) {
    if (active) return;
    active = btn;
    const slot = btn.dataset.slot;
    stage.classList.add('focused');
    picks.forEach(p => p.classList.toggle('chosen', p === btn));
    const others = picks.filter(p => p !== btn);
    const { x, y } = centreOffset(btn);
    if (still) { others.forEach(p => { p.style.opacity = '0'; }); btn.style.transform = `translate(${x}px, ${y}px) scale(1.35)`; }
    else {
      animate(others, { opacity: 0, scale: 0.7, filter: 'blur(4px)' }, { duration: 0.45, delay: stagger(0.03) });
      await animate(btn, { x, y, scale: small() ? 1.15 : 1.35 }, { type: 'spring', bounce: 0.25, duration: 0.8 });
    }
    others.forEach(p => { p.style.visibility = 'hidden'; });
    ui.hidden = false;
    if (!still) animate(ui, { opacity: [0, 1], y: [16, 0] }, { duration: 0.4 });
    lastIds = new Set();
    notesBox.innerHTML = '';
    unwatch = await window.firebaseOpinions?.watch(slot, drawNotes);
    stage.querySelector('#opinion-text').focus({ preventScroll: true });
  }

  async function unfocus() {
    if (!active) return;
    const btn = active;
    unwatch?.(); unwatch = null;
    ui.hidden = true;
    status.textContent = '';
    const notes = [...notesBox.querySelectorAll('.opinion-note')];
    const others = picks.filter(p => p !== btn);
    others.forEach(p => { p.style.visibility = ''; });
    if (still) { notesBox.innerHTML = ''; others.forEach(p => { p.style.opacity = ''; }); btn.style.transform = ''; }
    else {
      if (notes.length) await animate(notes, { opacity: 0, scale: 0.4 }, { duration: 0.25 });
      notesBox.innerHTML = '';
      animate(btn, { x: 0, y: 0, scale: 1 }, { type: 'spring', bounce: 0.2, duration: 0.7 });
      await animate(others, { opacity: 1, scale: 1, filter: 'blur(0px)' }, { duration: 0.5, delay: stagger(0.03, { startDelay: 0.2 }) });
    }
    stage.classList.remove('focused');
    picks.forEach(p => p.classList.remove('chosen'));
    active = null;
    btn.focus({ preventScroll: true });
  }

  picks.forEach(btn => btn.addEventListener('click', () => (active === btn ? unfocus() : focus(btn))));
  stage.querySelector('.opinion-back').addEventListener('click', unfocus);
  stage.addEventListener('keydown', e => { if (e.key === 'Escape') unfocus(); });
  window.addEventListener('resize', placeNotes);

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!active) return;
    const textIn = stage.querySelector('#opinion-text');
    const text = textIn.value.trim();
    const nick = nickIn.value.trim() || 'Anonymous';
    if (!text) return;
    const btn = form.querySelector('button');
    btn.disabled = true;
    try {
      await window.firebaseOpinions.post(active.dataset.slot, { nick, text });
      try { localStorage.setItem(NICK_KEY, nick); } catch {}
      textIn.value = '';
      status.textContent = 'Pinned!';
      if (!window.firebaseOpinions.live) window.firebaseOpinions.watch(active.dataset.slot, drawNotes);
    } catch (err) {
      status.textContent = 'Could not post the note. Please try again.';
      console.error('[Kingdom 500] opinion post failed', err);
    } finally { btn.disabled = false; }
  });
}
