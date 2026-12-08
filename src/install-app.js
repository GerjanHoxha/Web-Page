// "Install app": registers the service worker and shows an Install button in the footer
// when the browser can install the site (Chrome/Edge/Samsung on Android and desktop),
// or a short "Share → Add to Home Screen" guide on iPhone and iPad, where Safari has no install prompt.

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

let deferredPrompt = null;

export function initInstallApp() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(err => console.warn('Service worker not registered:', err));
    });
  }

  const btn = document.getElementById('install-app-btn');
  if (!btn || isStandalone()) return;

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPrompt = e;
    btn.hidden = false;
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    btn.hidden = true;
  });

  if (isIOS()) btn.hidden = false;

  btn.addEventListener('click', async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      deferredPrompt = null;
      if (outcome === 'accepted') btn.hidden = true;
      return;
    }
    showIOSGuide();
  });
}

function showIOSGuide() {
  if (document.querySelector('.k-install')) return;
  const box = document.createElement('div');
  box.className = 'k-confirm k-install';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Install Kingdom 500');
  box.innerHTML = `<div class="k-confirm-card wood-panel">
      <img src="/icons/icon-192.png" alt="" width="64" height="64" class="k-install-icon">
      <h3>Install Kingdom 500</h3>
      <ol class="k-install-steps">
        <li>Tap the <strong>Share</strong> button <span class="k-share-ico" aria-hidden="true">⬆</span> at the bottom (or top) of Safari.</li>
        <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
        <li>Tap <strong>Add</strong>. The shield icon appears on your home screen.</li>
      </ol>
      <div class="k-confirm-actions"><button class="btn-gold-sm" type="button">Got it</button></div>
    </div>`;
  const close = () => box.remove();
  box.addEventListener('click', e => { if (e.target === box || e.target.closest('button')) close(); });
  document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); } });
  document.body.appendChild(box);
  box.querySelector('button').focus();
}
