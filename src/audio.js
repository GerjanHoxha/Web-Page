/**
 * KINGDOM 500 - AUDIO ENGINE
 * The soundtrack plays through the footer player in index.html (site-audio).
 * This class only provides the small button click sound.
 */

export class AudioEngine {
  constructor() {
    this._ctx = null;
  }

  playClick() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!this._ctx) this._ctx = new Ctx();
      const ctx = this._ctx;
      if (ctx.state === 'suspended') ctx.resume();

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(500, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(150, ctx.currentTime + 0.05);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.06);
    } catch (_) {}
  }

  /**
   * Soundtrack auto-play. Browsers only allow sound after the visitor has
   * interacted with the page, so we try to start it straight away and, if that
   * is blocked, start it on the visitor's first click, tap or key press.
   * A floating button mutes and unmutes it; the choice is remembered.
   */
  initSoundtrack() {
    const audio = document.getElementById('site-audio');
    if (!audio || this._track) return;
    this._track = audio;
    audio.loop = true;
    // Nothing is downloaded until the soundtrack actually starts, so phones on mobile data load the page fast.
    audio.preload = 'none';
    audio.volume = 0.6;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sound-toggle';
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path class="waves" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path class="cross" d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    document.body.append(btn);

    const muted = () => localStorage.getItem('k500_sound_muted') === 'true';
    const update = () => {
      const on = !audio.paused && !audio.muted;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', String(on));
      btn.setAttribute('aria-label', on ? 'Mute soundtrack' : 'Play soundtrack');
      btn.title = on ? 'Mute soundtrack' : 'Play soundtrack';
    };
    const start = () => audio.play().then(update).catch(update);

    const events = ['pointerdown', 'keydown', 'touchend'];
    const onFirst = event => {
      if (event.target.closest?.('.sound-toggle, #site-audio')) return;
      events.forEach(t => window.removeEventListener(t, onFirst, true));
      if (!muted() && audio.paused) start();
    };

    btn.addEventListener('click', () => {
      events.forEach(t => window.removeEventListener(t, onFirst, true));
      if (audio.paused || audio.muted) {
        audio.muted = false;
        localStorage.setItem('k500_sound_muted', 'false');
        start();
      } else {
        audio.pause();
        localStorage.setItem('k500_sound_muted', 'true');
        update();
      }
    });
    ['play', 'pause', 'volumechange'].forEach(t => audio.addEventListener(t, update));

    update();
    if (muted()) return;
    audio.play().then(update).catch(() => {
      // Blocked until the visitor interacts: start on their first click, tap or key.
      events.forEach(t => window.addEventListener(t, onFirst, { capture: true, passive: true }));
      update();
    });
  }

  toggleSoundtrack() { this._track?.paused ? this._track.play().catch(() => {}) : this._track?.pause(); }
}