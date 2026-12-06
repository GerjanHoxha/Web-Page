const STORAGE_KEY = 'k500_effects_enabled';
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const smallScreen = window.matchMedia?.('(max-width: 700px)').matches ?? false;
const lowPower = (navigator.hardwareConcurrency || 8) <= 4 && smallScreen;

const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function initVisualEffects() {
  const hero = document.getElementById('hero-section');
  if (!hero || document.querySelector('.fx-toggle')) return null;

  const content = document.getElementById('page-content');
  const scene = document.createElement('div');
  scene.className = 'fx-scene';
  scene.setAttribute('aria-hidden', 'true');
  scene.innerHTML = `
    <canvas class="fx-sky"></canvas>
    <div class="fx-moon"></div>
    <div class="fx-ridge fx-ridge-far"></div>
    <div class="fx-castle"><i></i><i></i><i></i></div>
    <div class="fx-ridge fx-ridge-near"></div>
    <div class="fx-pines"></div>
    <div class="fx-water"><i></i><i></i><i></i></div>
    <svg class="fx-ship" viewBox="0 0 360 120" focusable="false">
      <path d="M22 69 Q180 105 338 69 L301 103 Q180 119 59 103Z" fill="var(--bg-dark)" stroke="var(--gold-dark)" stroke-width="4"/>
      <path d="M41 78 Q180 103 319 78" fill="none" stroke="var(--gold)" stroke-width="3"/>
      <path d="M179 11v62" stroke="var(--gold-light)" stroke-width="4"/>
      <path d="M174 18 Q106 18 105 68 Q146 70 174 61Z" fill="var(--gold-dark)" stroke="var(--gold)" stroke-width="2"/>
      <path d="M184 20 Q252 20 254 68 Q214 70 184 61Z" fill="var(--gold)" fill-opacity=".72" stroke="var(--gold-light)" stroke-width="2"/>
      <path d="M24 67 Q2 49 9 37 Q29 49 54 62" fill="none" stroke="var(--gold)" stroke-width="4"/>
      <circle cx="180" cy="79" r="5" fill="var(--gold-light)"/>
    </svg>
    <div class="fx-fog"></div>
    <div class="fx-ravens"></div>`;
  hero.insertBefore(scene, hero.firstChild);

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'fx-toggle';
  toggle.setAttribute('aria-pressed', 'false');
  toggle.textContent = 'Effects: Off';
  toggle.setAttribute('aria-label', 'Toggle visual effects');
  document.body.append(toggle);

  const canvas = scene.querySelector('.fx-sky');
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return null;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let raf = 0;
  let last = 0;
  let elapsed = 0;
  let wind = 0;
  let nextWind = 0;
  let nextShot = 0;
  let nextRune = 0;
  let nextRaven = 0;
  let nextEmber = 0;
  let pointerX = 0;
  let pointerY = 0;
  let targetX = 0;
  let targetY = 0;
  let running = false;
  let heroVisible = false;
  let pageObserver;
  let heroObserver;
  let orientationHandler;
  const stars = [];
  const snow = [];
  const embers = [];
  const disposers = [];

  let enabled = localStorage.getItem(STORAGE_KEY);
  enabled = enabled === null ? !(lowPower || reducedMotion) : enabled === 'true';
  if (reducedMotion) enabled = false;

  const listen = (target, type, fn, options) => {
    target.addEventListener(type, fn, options);
    disposers.push(() => target.removeEventListener(type, fn, options));
  };
  const makeSnow = () => ({ x: rand(0, width), y: rand(-height, height), r: rand(.7, 2), speed: rand(14, 38), drift: rand(-8, 8) });
  const makeEmber = () => ({ x: rand(0, width), y: height + rand(0, height * .35), r: rand(1, 2.5), speed: rand(12, 30), phase: rand(0, 7) });

  function resize() {
    const rect = hero.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = smallScreen ? 40 : Math.min(120, Math.round(width / 9));
    snow.length = 0;
    for (let i = 0; i < count; i++) snow.push(makeSnow());
    stars.length = 0;
    for (let i = 0, n = smallScreen ? 42 : 90; i < n; i++) stars.push({ x: rand(0, width), y: rand(0, height * .67), r: rand(.5, 1.6), phase: rand(0, 7) });
    embers.length = 0;
    for (let i = 0, n = smallScreen ? 14 : 32; i < n; i++) embers.push(makeEmber());
  }

  function setRunning() {
    const shouldRun = enabled && heroVisible && !document.hidden;
    document.documentElement.classList.toggle('fx-paused', !shouldRun);
    if (shouldRun && !running) {
      running = true;
      last = 0;
      raf = requestAnimationFrame(frame);
    } else if (!shouldRun && running) {
      running = false;
      cancelAnimationFrame(raf);
    }
  }

  function draw(now) {
    const dt = Math.min((now - last) / 1000 || 0, .05);
    last = now;
    elapsed += dt;
    if (elapsed > nextWind) { wind = rand(-11, 11); nextWind = elapsed + rand(5, 10); }
    ctx.clearRect(0, 0, width, height);

    // Soft aurora ribbons and a field of twinkling stars.
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(0, height * (.15 + i * .055));
      for (let x = 0; x <= width; x += 22) {
        ctx.lineTo(x, height * (.17 + i * .055) + Math.sin(x * .008 + elapsed * .19 + i) * 22 + Math.sin(x * .003 - elapsed * .13) * 17);
      }
      ctx.lineTo(width, height * .03);
      ctx.lineTo(0, height * .03);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, height * .08, 0, height * .36);
      grad.addColorStop(0, 'rgba(87,197,247,0)');
      grad.addColorStop(.55, 'rgba(87,197,247,.08)');
      grad.addColorStop(1, 'rgba(230,184,76,0)');
      ctx.fillStyle = grad;
      ctx.fill();
    }
    for (const star of stars) {
      const alpha = .3 + (Math.sin(elapsed * 1.7 + star.phase) + 1) * .32;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'var(--gold-light)';
      ctx.beginPath(); ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const flake of snow) {
      flake.y += flake.speed * dt;
      flake.x += (wind + flake.drift + Math.sin(elapsed + flake.y * .01) * 4) * dt;
      if (flake.y > height + 4) Object.assign(flake, makeSnow(), { y: -4 });
      if (flake.x < -5) flake.x = width + 5;
      if (flake.x > width + 5) flake.x = -5;
      ctx.globalAlpha = .35 + flake.r * .2;
      ctx.fillStyle = 'var(--text-main)';
      ctx.beginPath(); ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const ember of embers) {
      ember.y -= ember.speed * dt;
      ember.x += (Math.sin(elapsed * 2 + ember.phase) * 9 + wind * .35) * dt;
      if (ember.y < height * .56) Object.assign(ember, makeEmber());
      ctx.globalAlpha = clamp((height - ember.y) / (height * .38), 0, .7);
      ctx.fillStyle = 'var(--gold)';
      ctx.beginPath(); ctx.arc(ember.x, ember.y, ember.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (elapsed > nextShot) {
      const star = document.createElement('i');
      star.className = 'fx-shooting-star';
      star.style.setProperty('--shot-x', `${rand(15, 85)}%`);
      star.style.setProperty('--shot-y', `${rand(8, 36)}%`);
      scene.append(star);
      setTimeout(() => star.remove(), 1500);
      nextShot = elapsed + rand(7, 15);
    }
    if (elapsed > nextRune) {
      const rune = document.createElement('i');
      rune.className = 'fx-rune';
      rune.textContent = ['ᚠ', 'ᚱ', 'ᛟ', 'ᛉ', 'ᚨ'][Math.floor(Math.random() * 5)];
      rune.style.left = `${rand(12, 88)}%`;
      rune.style.setProperty('--rune-drift', `${rand(-24, 24)}px`);
      scene.append(rune);
      setTimeout(() => rune.remove(), 6500);
      nextRune = elapsed + rand(3, 6);
    }
    if (elapsed > nextRaven) {
      const raven = document.createElement('span');
      raven.className = 'fx-raven';
      raven.textContent = '⌁';
      scene.append(raven);
      setTimeout(() => raven.remove(), 9000);
      nextRaven = elapsed + rand(18, 30);
    }
    const dx = pointerX + (targetX - pointerX) * .035;
    const dy = pointerY + (targetY - pointerY) * .035;
    pointerX = dx; pointerY = dy;
    scene.style.setProperty('--parallax-x', `${dx}px`);
    scene.style.setProperty('--parallax-y', `${dy}px`);
    scene.style.setProperty('--sky-phase', `${elapsed}s`);
  }

  function frame(now) {
    if (!running) return;
    draw(now);
    raf = requestAnimationFrame(frame);
  }

  function updateToggle() {
    toggle.textContent = `Effects: ${enabled ? 'On' : 'Off'}`;
    toggle.setAttribute('aria-pressed', String(enabled));
    document.documentElement.classList.toggle('fx-enabled', enabled);
    setRunning();
  }

  listen(toggle, 'click', () => {
    enabled = !enabled;
    localStorage.setItem(STORAGE_KEY, String(enabled));
    if (enabled && window.DeviceOrientationEvent?.requestPermission) {
      window.DeviceOrientationEvent.requestPermission().then(result => {
        if (result === 'granted') listen(window, 'deviceorientation', orientationHandler, { passive: true });
      }).catch(() => {});
    }
    updateToggle();
  });
  listen(document, 'visibilitychange', setRunning);
  listen(window, 'resize', resize, { passive: true });
  listen(window, 'pointermove', event => {
    if (event.pointerType === 'touch') return;
    const rect = hero.getBoundingClientRect();
    targetX = clamp((event.clientX - rect.left - rect.width / 2) / 45, -12, 12);
    targetY = clamp((event.clientY - rect.top - rect.height / 2) / 55, -9, 9);
  }, { passive: true });
  orientationHandler = event => {
    targetX = clamp((event.gamma || 0) / 4, -10, 10);
    targetY = clamp((event.beta || 0) / 7, -8, 8);
  };

  heroObserver = new IntersectionObserver(entries => {
    heroVisible = entries[0]?.isIntersecting ?? false;
    setRunning();
  }, { threshold: .01 });
  heroObserver.observe(hero);

  const revealObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('fx-visible');
        revealObserver.unobserve(entry.target);
        const number = entry.target.matches('.stat-val') ? entry.target : entry.target.querySelector('.stat-val');
        if (number && !reducedMotion) countUp(number);
      }
    }
  }, { threshold: .12 });
  const observeContent = () => {
    content?.querySelectorAll('.section, .section-header, .glass-card, .subpage-header, .stat-val').forEach(el => {
      if (!el.classList.contains('fx-observed')) {
        el.classList.add('fx-observed');
        revealObserver.observe(el);
      }
    });
    content?.querySelectorAll('.portal-card, .glass-card, .btn-primary-lg, .btn-secondary-lg, .btn-gold-sm, .btn-outline-sm, .btn-primary-block').forEach(addInteraction);
    const motto = hero.querySelector('.hero-motto');
    if (motto && !reducedMotion && !motto.dataset.fxTyped) {
      motto.dataset.fxTyped = 'true';
      const phrase = motto.textContent;
      motto.setAttribute('aria-label', phrase);
      motto.textContent = '';
      let i = 0;
      const type = () => { if (!enabled || !motto.isConnected || i >= phrase.length) return; motto.textContent += phrase[i++]; setTimeout(type, 46); };
      setTimeout(type, 450);
    }
  };
  function countUp(el) {
    if (el.dataset.fxCounted) return;
    el.dataset.fxCounted = 'true';
    const target = Number(el.dataset.target);
    if (!Number.isFinite(target) || target <= 0) return;
    const start = performance.now();
    const duration = 1100;
    const step = now => {
      if (!el.isConnected) return;
      const t = clamp((now - start) / duration, 0, 1);
      const value = Math.floor(target * (1 - (1 - t) ** 3));
      el.textContent = value >= 1e9 ? `${(value / 1e9).toFixed(2)}B` : value >= 1e6 ? `${(value / 1e6).toFixed(1)}M` : value >= 1e3 ? `${Math.floor(value / 1e3)}K` : value.toLocaleString();
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function addInteraction(el) {
    if (el.dataset.fxInteractive) return;
    el.dataset.fxInteractive = 'true';
    if (el.matches('.glass-card, .portal-card')) {
      el.addEventListener('pointermove', event => {
        if (event.pointerType === 'touch' || reducedMotion) return;
        const rect = el.getBoundingClientRect();
        el.style.setProperty('--tilt-x', `${-((event.clientY - rect.top) / rect.height - .5) * 3}deg`);
        el.style.setProperty('--tilt-y', `${((event.clientX - rect.left) / rect.width - .5) * 3}deg`);
      }, { passive: true });
      el.addEventListener('pointerleave', () => { el.style.removeProperty('--tilt-x'); el.style.removeProperty('--tilt-y'); });
    }
    if (el.matches('button, a')) el.addEventListener('pointerdown', event => {
      const rect = el.getBoundingClientRect();
      el.style.setProperty('--ripple-x', `${event.clientX - rect.left}px`);
      el.style.setProperty('--ripple-y', `${event.clientY - rect.top}px`);
      el.classList.remove('fx-rippling');
      void el.offsetWidth;
      el.classList.add('fx-rippling');
      setTimeout(() => el.classList.remove('fx-rippling'), 650);
    }, { passive: true });
  }

  pageObserver = new MutationObserver(() => {
    content?.classList.remove('fx-page-arrive');
    void content?.offsetWidth;
    content?.classList.add('fx-page-arrive');
    observeContent();
    const newHero = document.getElementById('hero-section');
    if (newHero && newHero !== hero) {
      heroObserver.disconnect();
      // The next render creates a fresh canvas engine; this instance only owns the previous page.
    }
  });
  if (content) pageObserver.observe(content, { childList: true });

  resize();
  observeContent();
  updateToggle();

  return {
    flash() {
      if (!enabled || !heroVisible) return;
      scene.classList.remove('fx-flash');
      void scene.offsetWidth;
      scene.classList.add('fx-flash');
      setTimeout(() => scene.classList.remove('fx-flash'), 250);
    },
    destroy() {
      running = false;
      cancelAnimationFrame(raf);
      heroObserver?.disconnect();
      pageObserver?.disconnect();
      disposers.forEach(dispose => dispose());
      toggle.remove();
      scene.remove();
    }
  };
}
