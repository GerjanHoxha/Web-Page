/**
 * KINGDOM 500 - BATTLE EFFECTS
 * Live animations for the Viking battle theme, built on Motion (motion.dev).
 * Everything here is decoration: it never blocks clicks, and it is switched
 * off for visitors who ask their device for reduced motion.
 */
import { animate, inView, scroll, hover, press, stagger } from 'motion';
import { startStorm, isLiteDevice } from './storm.js';
import { wantsHeroVideo, startHeroVideo } from './hero-video.js';

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const rand = (min, max) => min + Math.random() * (max - min);

let heroCleanup = null;

/* ---------- Site-wide: buttons, cards, page arrivals ---------- */

export function initSiteFx() {
  if (reduced()) return;
  // Buttons hit like a shield bash: squash on press, spring back on release.
  press('.btn-primary-lg, .btn-secondary-lg, .btn-primary-block, .btn-gold-sm, .btn-outline-sm, .back-link, .nav-link, .portal-card', el => {
    animate(el, { scale: 0.94 }, { type: 'spring', stiffness: 700, damping: 18 });
    return () => animate(el, { scale: 1 }, { type: 'spring', stiffness: 500, damping: 12 });
  });
}

/** Runs after every page change: the page rises in, then sections reveal as they scroll into view. */
export function enterPage(container, page) {
  if (heroCleanup && page !== 'home') { heroCleanup(); heroCleanup = null; }
  if (!container || reduced()) return;
  animate(container, { opacity: [0, 1], y: [24, 0] }, { duration: 0.45, ease: [0.2, 0.8, 0.2, 1] });

  const head = container.querySelector('.subpage-header h1, .news-title');
  // Phones grow it up from smaller: starting at 125% made it wider than the screen for a moment,
  // and iPhones then zoomed the whole page out and let it slide sideways.
  if (head) animate(head, { opacity: [0, 1], scale: [window.innerWidth < 900 ? 0.88 : 1.25, 1], filter: ['blur(6px)', 'blur(0px)'] }, { duration: 0.6, ease: [0.2, 0.9, 0.3, 1.2] });

  // Groups of cards march in one after another when they come into view.
  container.querySelectorAll('.portal-grid, .gallery-grid, .feature-grid, .hero-card-grid, .cards-grid, .stats-grid, .leadership-grid-8, .stat-strip, .two-col-section, .news-list').forEach(group => {
    const items = [...group.children];
    if (!items.length) return;
    items.forEach(el => { el.style.opacity = '0'; });
    inView(group, () => {
      animate(items, { opacity: [0, 1], y: [60, 0], rotateX: [25, 0] }, { delay: stagger(0.09), type: 'spring', stiffness: 160, damping: 18 });
    }, { amount: 0.15 });
  });

  container.querySelectorAll('.section-header').forEach(el => {
    el.style.opacity = '0';
    inView(el, () => { animate(el, { opacity: [0, 1], letterSpacing: ['0.4em', '0em'] }, { duration: 0.7, ease: 'easeOut' }); }, { amount: 0.5 });
  });

  setupCardTilt(container);
}

/** Cards tilt toward the pointer and lift on a spring, like a shield raised to meet a blow. */
function setupCardTilt(container) {
  container.querySelectorAll('.portal-card, .card, .leader-card, .stat-card').forEach(card => {
    const icon = card.querySelector('.portal-icon, .card-icon, .leader-avatar, .officer-photo-img');
    hover(card, () => {
      animate(card, { y: -8, scale: 1.02 }, { type: 'spring', stiffness: 300, damping: 16 });
      if (icon) animate(icon, { scale: [1, 1.25, 1.12], rotate: [0, -10, 0] }, { duration: 0.5 });
      const move = e => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        animate(card, { rotateY: px * 12, rotateX: -py * 12 }, { duration: 0.2 });
      };
      card.addEventListener('pointermove', move);
      return () => {
        card.removeEventListener('pointermove', move);
        animate(card, { y: 0, scale: 1, rotateX: 0, rotateY: 0 }, { type: 'spring', stiffness: 260, damping: 18 });
        if (icon) animate(icon, { scale: 1 }, { duration: 0.3 });
      };
    });
  });
}

/** Count a number up with a spring-like ease (stats). */
export function countUp(el, target, format = String) {
  if (reduced()) { el.textContent = format(target); return; }
  animate(0, target, { duration: 2, ease: [0.16, 1, 0.3, 1], onUpdate: v => { el.textContent = format(Math.floor(v)); } });
}

/** KvK victory stars stamp in one after another. */
export function popStars(stars) {
  if (!stars.length || reduced()) return;
  animate(stars, { opacity: [0, 1], scale: [2.6, 1], rotate: [-90, 0] }, { delay: stagger(0.18, { startDelay: 0.6 }), type: 'spring', stiffness: 380, damping: 12 });
}

/** A new chat line slides in from the side. */
export function popIn(el) {
  if (!el || reduced()) return;
  animate(el, { opacity: [0, 1], x: [-30, 0] }, { type: 'spring', stiffness: 260, damping: 20 });
}

/* ---------- The home page battle scene ---------- */

export function initHero() {
  if (heroCleanup) { heroCleanup(); heroCleanup = null; }
  const hero = document.getElementById('hero-section');
  if (!hero) return;
  const timers = [];
  const stops = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  splitTitle(hero.querySelector('h1'));
  const storm = startStorm(hero.querySelector('.hero-storm'));
  if (storm) stops.push(() => storm.stop());
  if (reduced()) { storm?.still(); heroCleanup = () => { timers.forEach(clearTimeout); stops.forEach(s => s && s()); }; return; }
  hero.storm = storm;

  entrance(hero);
  stops.push(sailOnce(hero));
  // Desktop: the official trailer fades in behind the title once it plays; the storm then rests.
  if (wantsHeroVideo()) stops.push(startHeroVideo(hero, () => setTimeout(() => storm?.still(), 1800)));
  stops.push(embers(hero));
  stops.push(parallax(hero));

  const sky = hero.querySelector('.hero-sky-fx');
  const loop = (fn, min, max) => { const run = () => { if (!hero.classList.contains('is-offscreen') && !document.hidden) fn(sky, hero); later(run, rand(min, max)); }; later(run, rand(min, max) / 2); };
  loop(lightning, 4000, 9000);
  loop(ravens, 9000, 16000);
  loop(arrowVolley, 6000, 12000);

  // Click the crest: the axes strike and the runes flare.
  const emblem = hero.querySelector('.hero-emblem');
  const strike = () => {
    animate(emblem.querySelector('.axes'), { rotate: [0, -25, 360], scale: [1, 1.3, 1] }, { duration: 0.9, ease: [0.3, 1.4, 0.5, 1] });
    animate(emblem.querySelector('.rune-ring'), { opacity: [1, 0.3, 1], scale: [1, 1.15, 1] }, { duration: 0.6 });
    lightning(sky, hero);
  };
  emblem?.addEventListener('click', strike);
  stops.push(() => emblem?.removeEventListener('click', strike));

  // The crest glows like hot iron.
  const glow = animate(hero.querySelector('.axes'), { filter: ['drop-shadow(0 0 6px rgba(255,150,40,.4))', 'drop-shadow(0 0 26px rgba(255,170,60,.95))'] },
    { duration: 1.3, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' });
  stops.push(() => glow.stop());

  // Once the hero scrolls out of sight, freeze its looping animations so phones
  // are not repainting torches, banners and the glowing crest nobody can see.
  const io = new IntersectionObserver(([e]) => {
    hero.classList.toggle('is-offscreen', !e.isIntersecting);
    if (e.isIntersecting) glow.play(); else glow.pause();
  });
  io.observe(hero);
  stops.push(() => io.disconnect());

  heroCleanup = () => { timers.forEach(clearTimeout); stops.forEach(s => s && s()); };
}

function splitTitle(h1) {
  if (!h1 || h1.dataset.split) return;
  const text = h1.textContent;
  h1.setAttribute('aria-label', text);
  // Letters animate one by one; words stay whole so a line never breaks inside one.
  h1.innerHTML = text.split(' ').map(word => `<span class="word" aria-hidden="true">${[...word].map(c => `<span class="ch">${c}</span>`).join('')}</span>`).join(' ');
  h1.dataset.split = '1';
}

function entrance(hero) {
  const q = s => hero.querySelectorAll(s);
  animate(q('.war-banner'), { scaleY: [0, 1] }, { duration: 1.1, delay: stagger(0.15), ease: [0.3, 1.3, 0.5, 1] });
  animate(q('.torch'), { opacity: [0, 1], y: [40, 0] }, { duration: 0.8, delay: 0.3 });
  animate(q('.hero-emblem'), { opacity: [0, 1], y: [-160, 0], rotate: [-180, 0] }, { type: 'spring', stiffness: 120, damping: 11, delay: 0.2 });
  animate(q('.hero-subtitle'), { opacity: [0, 1], letterSpacing: ['1em', '0.45em'] }, { duration: 1, delay: 0.4 });
  animate(q('h1 .ch'), { opacity: [0, 1], y: [-90, 0], rotateX: [-90, 0], scale: [1.6, 1] }, { delay: stagger(0.06, { startDelay: 0.6 }), type: 'spring', stiffness: 260, damping: 14 });
  animate(q('.hero-motto, .hero-desc'), { opacity: [0, 1], y: [20, 0] }, { duration: 0.7, delay: stagger(0.15, { startDelay: 1.3 }) });
  animate(q('.hero-btn-group > *'), { opacity: [0, 1], scale: [0.6, 1] }, { delay: stagger(0.12, { startDelay: 1.6 }), type: 'spring', stiffness: 400, damping: 14 });
  // The shield wall locks together from the edges toward the middle.
  const shields = [...q('.shield')];
  const mid = (shields.length - 1) / 2;
  shields.forEach((el, i) => {
    animate(el, { opacity: [0, 1], y: [200, 0], x: [(i - mid) * 40, 0] },
      { type: 'spring', stiffness: 180, damping: 15, delay: 0.5 + Math.abs(i - mid) * 0.08 });
  });
}

/** When the page opens, a longship crosses the stormy sea once, pitching in the swell, then is gone. */
function sailOnce(hero) {
  const ship = hero.querySelector('.hero-ship');
  if (!ship) return null;
  const w = hero.clientWidth;
  const shipW = ship.offsetWidth || 400;
  const duration = Math.max(14, w / 90);
  const steps = 12;
  const xs = [], ys = [], rot = [];
  for (let i = 0; i <= steps; i++) {
    xs.push(-shipW - 40 + (w + shipW * 2 + 80) * (i / steps));
    ys.push(Math.sin(i * 1.3) * 16 + Math.sin(i * 0.55) * 10);
    rot.push(Math.sin(i * 1.3 + 0.9) * 5);
  }
  const ctrl = animate(ship, { x: xs, y: ys, rotate: rot, opacity: [0, 1, ...Array(steps - 3).fill(1), 1, 0] }, { duration, ease: 'linear', delay: 0.8 });
  ctrl.then(() => ship.remove());
  return () => ctrl.stop();
}

function parallax(hero) {
  const opts = { target: hero, offset: ['start start', 'end start'] };
  const parts = [
    [hero.querySelector('.hero-storm'), { y: [0, 120] }],
    [hero.querySelector('.hero-center'), { y: [0, 160], opacity: [1, 0] }],
    [hero.querySelector('.shield-wall'), { y: [0, -40] }],
  ].filter(([el]) => el);
  const stops = parts.map(([el, kf]) => scroll(animate(el, kf, { ease: 'linear' }), opts));
  return () => stops.forEach(s => s());
}

function lightning(sky, hero) {
  const flash = hero.querySelector('.hero-flash');
  const x = rand(10, 85);
  hero.storm?.flash(x / 100);
  animate(flash, { opacity: [0, 0.45, 0.05, 0.3, 0] }, { duration: 0.7, times: [0, 0.08, 0.2, 0.3, 1] });
  const bolt = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  bolt.setAttribute('viewBox', '0 0 140 360');
  bolt.setAttribute('class', 'hero-bolt');
  bolt.style.left = x + '%';
  let d = 'M70 0', cx = 70;
  for (let y = 30; y <= 330; y += 30) { cx += rand(-28, 28); d += ` L${cx.toFixed(0)} ${y}`; }
  bolt.innerHTML = `<path d="${d}" fill="none" stroke="#eef4ff" stroke-width="3" stroke-linejoin="bevel"/>`;
  sky.append(bolt);
  const path = bolt.querySelector('path');
  animate(path, { pathLength: [0, 1] }, { duration: 0.18, ease: 'easeIn' });
  animate(bolt, { opacity: [0, 1, 0.3, 1, 0] }, { duration: 0.8 }).then(() => bolt.remove());
}

const RAVEN = '<svg viewBox="0 0 54 30" fill="currentColor"><path class="wing" d="M27 16 C18 2 8 2 0 8 C10 8 18 12 24 18Z"/><path class="wing" d="M27 16 C36 2 46 2 54 8 C44 8 36 12 30 18Z"/><ellipse cx="27" cy="18" rx="6" ry="4"/><path d="M32 17 l6 -1 -5 3z"/></svg>';

function ravens(sky, hero) {
  const w = hero.clientWidth;
  const count = Math.round(rand(2, 4));
  const fromLeft = Math.random() > 0.5;
  const top = rand(40, 200);
  for (let i = 0; i < count; i++) {
    const el = document.createElement('div');
    el.className = 'raven';
    el.innerHTML = RAVEN;
    el.querySelectorAll('.wing').forEach(wg => { wg.style.animationDelay = `-${rand(0, .4).toFixed(2)}s`; });
    sky.append(el);
    const start = fromLeft ? -80 : w + 80;
    const end = fromLeft ? w + 80 : -80;
    const y = top + i * rand(14, 26);
    animate(el, { x: [start, (start + end) / 2, end], y: [y, y - rand(20, 60), y + rand(-30, 30)], scaleX: fromLeft ? 1 : -1 },
      { duration: rand(9, 13), delay: i * 0.35, ease: 'linear' }).then(() => el.remove());
  }
}

const ARROW = '<svg viewBox="0 0 70 8"><path d="M0 4h58" stroke="#2a1a12" stroke-width="2.5"/><path d="M58 0l12 4-12 4z" fill="#8a8378"/><path d="M0 4l6-4h6l-6 4 6 4h-6z" fill="#e9d9b4"/></svg>';

/** A volley of arrows arcs across the sky from the shield wall. */
function arrowVolley(sky, hero) {
  const w = hero.clientWidth;
  const h = hero.clientHeight;
  const fromLeft = Math.random() > 0.5;
  const n = Math.round(rand(5, 9));
  for (let i = 0; i < n; i++) {
    const el = document.createElement('div');
    el.className = 'arrow-shot';
    el.innerHTML = ARROW;
    sky.append(el);
    const sx = fromLeft ? rand(-60, w * 0.15) : rand(w * 0.85, w + 60);
    const ex = fromLeft ? sx + rand(w * 0.55, w * 0.85) : sx - rand(w * 0.55, w * 0.85);
    const sy = h - 120;
    const peak = rand(h * 0.12, h * 0.3);
    const dir = fromLeft ? 1 : -1;
    animate(el, {
      x: [sx, (sx + ex) / 2, ex],
      y: [sy, peak, sy + 60],
      rotate: [dir > 0 ? -50 : 230, dir > 0 ? 0 : 180, dir > 0 ? 50 : 130],
      opacity: [0, 1, 1, 0],
    }, { duration: rand(1.8, 2.4), delay: i * 0.07, ease: 'linear' }).then(() => el.remove());
  }
}

/** Embers drift up from the fires; drawn on one canvas so phones stay smooth. */
function embers(hero) {
  const canvas = hero.querySelector('.hero-embers');
  const ctx = canvas?.getContext('2d');
  if (!ctx) return null;
  let w = 0, h = 0, raf = 0, visible = true, last = performance.now();
  const lite = isLiteDevice();
  // Phones draw the embers at 1x: they are soft glows, so extra pixels are wasted battery.
  const dpr = lite ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  const parts = [];
  // One glowing ember is drawn once into a small sprite, then stamped for every particle.
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 64;
  const sc = sprite.getContext('2d');
  const sg = sc.createRadialGradient(32, 32, 0, 32, 32, 32);
  sg.addColorStop(0, 'rgba(255,220,140,1)');
  sg.addColorStop(0.4, 'rgba(255,120,40,0.6)');
  sg.addColorStop(1, 'rgba(255,80,20,0)');
  sc.fillStyle = sg; sc.fillRect(0, 0, 64, 64);
  const resize = () => {
    if (hero.clientWidth === w && hero.clientHeight === h) return;
    w = hero.clientWidth; h = hero.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  const spawn = () => ({ x: rand(0, w), y: h + rand(0, 40), r: rand(1, 3.2), vy: rand(25, 70), vx: rand(-10, 25), life: 0, max: rand(5, 11), sway: rand(0, 6.28) });
  resize();
  const count = w < 700 ? 18 : 40;
  for (let i = 0; i < count; i++) { const p = spawn(); p.y = rand(0, h); p.life = rand(0, p.max); parts.push(p); }

  const frame = now => {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      p.life += dt; p.sway += dt * 2;
      p.y -= p.vy * dt; p.x += (p.vx + Math.sin(p.sway) * 18) * dt;
      if (p.life > p.max || p.y < -10) { parts[i] = spawn(); continue; }
      const s = p.r * 4;
      ctx.globalAlpha = Math.sin(Math.PI * (p.life / p.max));
      ctx.drawImage(sprite, p.x - s, p.y - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1;
    raf = visible && !document.hidden ? requestAnimationFrame(frame) : 0;
  };
  const wake = () => { if (!raf && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); });
  io.observe(hero);
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', wake);
  wake();
  return () => {
    cancelAnimationFrame(raf); raf = 0; visible = false; io.disconnect();
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', wake);
  };
}
