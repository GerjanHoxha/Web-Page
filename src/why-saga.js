// "Why 500" saga showcase: a cinematic slider in the spirit of a game feature
// reel, built from our own storm scene, SVG emblems and Motion transitions.
import { animate, stagger } from 'motion';
import { startStorm } from './storm.js';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const emblems = {
  shield: `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" fill="#5a2a18" stroke="#f2c46b" stroke-width="5"/><circle cx="60" cy="60" r="40" fill="none" stroke="#8a6234" stroke-width="3"/><path d="M60 8v104M8 60h104" stroke="#f2c46b" stroke-width="6"/><circle cx="60" cy="60" r="12" fill="#f2c46b"/></svg>`,
  bolt: `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" fill="#13202b" stroke="#f2c46b" stroke-width="5"/><path d="M66 14 34 66h22l-8 40 38-56H62z" fill="#f2c46b" stroke="#fff0c4" stroke-width="2" stroke-linejoin="round"/></svg>`,
  crown: `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" fill="#2b1a10" stroke="#f2c46b" stroke-width="5"/><path d="M26 80 30 40l18 18 12-26 12 26 18-18 4 40z" fill="#f2c46b" stroke="#fff0c4" stroke-width="2" stroke-linejoin="round"/><rect x="26" y="82" width="68" height="10" rx="2" fill="#c9952f"/></svg>`,
  scroll: `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" fill="#2a2414" stroke="#f2c46b" stroke-width="5"/><rect x="36" y="30" width="48" height="60" rx="4" fill="#e4d3ae"/><rect x="30" y="26" width="60" height="10" rx="5" fill="#c9952f"/><rect x="30" y="84" width="60" height="10" rx="5" fill="#c9952f"/><path d="M44 48h32M44 58h32M44 68h22" stroke="#5a3b22" stroke-width="3"/></svg>`,
  axes: `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" fill="#3a1410" stroke="#f2c46b" stroke-width="5"/><path d="M34 92 86 30M86 92 34 30" stroke="#c9b48a" stroke-width="6" stroke-linecap="round"/><path d="M78 24c14 2 18 14 14 22l-12-6zM42 24c-14 2-18 14-14 22l12-6z" fill="#f2c46b"/></svg>`
};

const slides = [
  { icon: 'shield', tone: 'ember', title: 'One Family First', text: 'Nobody fights alone. Every warrior is backed by dedicated allies and a council that answers.' },
  { icon: 'bolt', tone: 'storm', title: 'Awake Around the Clock', text: 'Chat, strategy, rallies and defence runs happen day and night, across every time zone.' },
  { icon: 'crown', tone: 'gold', title: 'One Unified Goal', text: 'We plan every campaign together and share battlefield intelligence before the horns sound.' },
  { icon: 'scroll', tone: 'mist', title: 'Zero Drama, Fair Loot', text: 'Open decisions and fair rewards keep the shield wall standing.' },
  { icon: 'axes', tone: 'blood', title: 'Proven in KvK', text: 'Five KvK victories and counting. Kingdom 500 marches as one.' }
];

export function renderWhySaga() {
  return `<section class="saga" id="saga" aria-roledescription="carousel" aria-label="Why Kingdom 500">
    <canvas class="saga-storm" aria-hidden="true"></canvas>
    <div class="saga-glow" aria-hidden="true"></div>
    <div class="saga-stage">
      ${slides.map((s, i) => `<article class="saga-slide tone-${s.tone}${i === 0 ? ' active' : ''}" role="group" aria-roledescription="slide" aria-label="${i + 1} of ${slides.length}" ${i ? 'hidden' : ''}>
        <div class="saga-emblem">${emblems[s.icon]}</div>
        <div class="saga-copy">
          <span class="saga-num" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>
          <h2 class="saga-title">${s.title.split(' ').map(w => `<span class="w">${[...w].map(c => `<span class="c">${c}</span>`).join('')}</span>`).join(' ')}</h2>
          <p class="saga-text">${s.text}</p>
        </div>
      </article>`).join('')}
    </div>
    <button class="saga-arrow prev" type="button" aria-label="Previous">‹</button>
    <button class="saga-arrow next" type="button" aria-label="Next">›</button>
    <div class="saga-tabs" role="tablist">
      ${slides.map((s, i) => `<button class="saga-tab${i === 0 ? ' active' : ''}" type="button" role="tab" aria-selected="${i === 0}" data-i="${i}"><span class="saga-tab-label">${s.title}</span><span class="saga-bar"><span class="saga-fill"></span></span></button>`).join('')}
    </div>
  </section>`;
}

export function initWhySaga() {
  const root = document.getElementById('saga');
  if (!root) return;
  const still = reduced();
  const storm = startStorm(root.querySelector('.saga-storm'), { horizon: 0.62 });
  if (still) storm?.still?.();
  const slideEls = [...root.querySelectorAll('.saga-slide')];
  const tabs = [...root.querySelectorAll('.saga-tab')];
    let current = 0;

  function playIn(el) {
    if (still) return;
    animate(el.querySelector('.saga-emblem'), { opacity: [0, 1], scale: [0.6, 1], rotate: [-25, 0], filter: ['blur(8px)', 'blur(0px)'] }, { type: 'spring', bounce: 0.35, duration: 1 });
    animate(el.querySelector('.saga-num'), { opacity: [0, 0.18], x: [-80, 0] }, { duration: 0.9, ease: [0.2, 0.8, 0.2, 1] });
    animate(el.querySelectorAll('.c'), { opacity: [0, 1], y: [28, 0], rotateX: [70, 0] }, { delay: stagger(0.025, { startDelay: 0.15 }), duration: 0.5, ease: 'easeOut' });
    animate(el.querySelector('.saga-text'), { opacity: [0, 1], y: [18, 0] }, { delay: 0.55, duration: 0.6 });
  }

  function go(next, dir = 1) {
    next = (next + slides.length) % slides.length;
    if (next === current) return;
    const out = slideEls[current], inn = slideEls[next];
    tabs[current].classList.remove('active'); tabs[current].setAttribute('aria-selected', 'false');
    tabs[next].classList.add('active'); tabs[next].setAttribute('aria-selected', 'true');
    inn.hidden = false; inn.classList.add('active');
    if (still) { out.hidden = true; out.classList.remove('active'); }
    else {
      animate(out, { opacity: [1, 0], x: [0, -60 * dir], filter: ['blur(0px)', 'blur(6px)'] }, { duration: 0.5 })
        .then(() => { out.hidden = true; out.classList.remove('active'); out.style.cssText = ''; });
      animate(inn, { opacity: [0, 1], x: [60 * dir, 0] }, { duration: 0.6, ease: [0.2, 0.8, 0.2, 1] });
      storm?.flash?.(0.3 + Math.random() * 0.4);
      root.dataset.tone = slides[next].tone;
    }
    current = next;
    playIn(inn);
    schedule();
  }

  function schedule() {
    // The gold bar under the active tab is a CSS animation; when it ends, move on.
    const f = tabs[current].querySelector('.saga-fill');
    f.style.animation = 'none'; void f.offsetWidth; f.style.animation = '';
  }
  tabs.forEach((t, i) => t.querySelector('.saga-fill').addEventListener('animationend', () => { if (i === current) go(current + 1); }));

  tabs.forEach(t => t.addEventListener('click', () => go(Number(t.dataset.i), Number(t.dataset.i) > current ? 1 : -1)));
  root.querySelector('.prev').addEventListener('click', () => go(current - 1, -1));
  root.querySelector('.next').addEventListener('click', () => go(current + 1, 1));
  root.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') go(current - 1, -1); if (e.key === 'ArrowRight') go(current + 1, 1); });
  let sx = null;
  root.addEventListener('pointerdown', e => { sx = e.clientX; });
  root.addEventListener('pointerup', e => { if (sx !== null && Math.abs(e.clientX - sx) > 50) go(current + (e.clientX < sx ? 1 : -1), e.clientX < sx ? 1 : -1); sx = null; });
  const pause = v => root.classList.toggle('paused', v);
  // Hold the slide while a mouse rests on it or a keyboard user is on its controls.
  // A finger tap also fires mouse and focus events on phones; those must not freeze the slideshow.
  root.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') pause(true); });
  root.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') pause(false); });
  root.addEventListener('focusin', e => { if (e.target.matches?.(':focus-visible')) pause(true); });
  root.addEventListener('focusout', () => { if (!root.matches(':hover')) pause(false); });
  document.addEventListener('visibilitychange', () => pause(document.hidden));

  root.dataset.tone = slides[0].tone;
  playIn(slideEls[0]);
  schedule();

  // Stop timers and the storm when the page changes.
  const obs = new MutationObserver(() => {
    if (!document.body.contains(root)) { storm?.stop?.(); obs.disconnect(); }
  });
  obs.observe(document.getElementById('page-content'), { childList: true });
}
