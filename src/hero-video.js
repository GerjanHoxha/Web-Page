// Home hero background: the official Viking Rise Anniversary CG Trailer,
// embedded from the official YouTube channel (not rehosted). Browsers only
// autoplay video that is muted, so it plays muted on a loop behind the title.
const VIDEO_ID = 'Y368hjZTrFQ';

export function wantsHeroVideo() {
  const small = window.matchMedia('(max-width: 760px)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saveData = navigator.connection?.saveData;
  return !small && !reduced && !saveData;
}

/** Load the trailer behind the hero; call onPlaying once it is actually playing. Returns a cleanup. */
export function startHeroVideo(hero, onPlaying) {
  const holder = hero.querySelector('.hero-video');
  if (!holder) return null;
  const params = new URLSearchParams({
    autoplay: '1', mute: '1', loop: '1', playlist: VIDEO_ID, controls: '0', disablekb: '1',
    playsinline: '1', rel: '0', iv_load_policy: '3', fs: '0', vq: 'hd1080', enablejsapi: '1',
    origin: location.origin
  });
  const iframe = document.createElement('iframe');
  iframe.src = `https://www.youtube-nocookie.com/embed/${VIDEO_ID}?${params}`;
  iframe.title = 'Viking Rise Anniversary CG Trailer (background)';
  iframe.allow = 'autoplay; encrypted-media';
  iframe.tabIndex = -1;
  iframe.setAttribute('aria-hidden', 'true');
  holder.appendChild(iframe);

  let shown = false;
  const show = () => {
    if (shown) return;
    shown = true;
    holder.classList.add('playing');
    hero.classList.add('has-video');
    onPlaying?.();
  };
  // Ask the player to report its state, and to prefer full HD.
  const send = (func, args = []) => iframe.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  const onMsg = e => {
    if (e.source !== iframe.contentWindow) return;
    let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
    if (d?.event === 'onReady') { send('mute'); send('setPlaybackQuality', ['hd1080']); send('playVideo'); }
    const state = d?.info?.playerState ?? (d?.event === 'onStateChange' ? d.info : undefined);
    if (state === 1) show();
  };
  window.addEventListener('message', onMsg);
  iframe.addEventListener('load', () => {
    iframe.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 'hero-video' }), '*');
  });
  return () => { window.removeEventListener('message', onMsg); iframe.remove(); };
}
