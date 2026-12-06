// "Want a design for your kingdom?" offer: a small banner that slides down from
// the top once, 20 seconds after a visitor opens the site. "Contact me" opens
// WhatsApp; the council can point it elsewhere in Council Hall (Codes & Heroes).
import { readExtras } from './extras.js';

const SEEN_KEY = 'k500_design_offer_seen';
const DELAY_MS = 20000;
const DEFAULT_CONTACT = 'https://wa.me/355693168917';

function contactUrl() {
  const x = readExtras();
  const url = [x.contact].map(v => (typeof v === 'string' ? v.trim() : '')).find(v => /^(https:\/\/|mailto:)/.test(v));
  return url || DEFAULT_CONTACT;
}

function busy() {
  // Never cover a dialog the visitor is already using.
  return !!document.querySelector('.lightbox, .hero-dialog, #admin-modal.active');
}

export function scheduleDesignOffer() {
  try { if (localStorage.getItem(SEEN_KEY)) return; } catch { return; }
  const tryShow = () => {
    if (document.hidden || busy()) { setTimeout(tryShow, 5000); return; }
    show(contactUrl());
  };
  setTimeout(tryShow, DELAY_MS);
}

function show(url) {
  const remember = () => { try { localStorage.setItem(SEEN_KEY, String(Date.now())); } catch {} };
  const bar = document.createElement('aside');
  bar.className = 'design-offer';
  bar.setAttribute('role', 'status');
  bar.setAttribute('aria-label', 'Design offer');
  const safe = url.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  bar.innerHTML = `<span class="design-offer-rune" aria-hidden="true">ᚲ</span>
    <p class="design-offer-text">Want a design for your kingdom?</p>
    <a class="btn-gold-sm design-offer-contact" href="${safe}" target="_blank" rel="noopener noreferrer">Contact me</a>
    <button class="design-offer-close" type="button" aria-label="Close">✕</button>`;
  const close = () => {
    remember();
    bar.classList.remove('open');
    setTimeout(() => bar.remove(), 300);
  };
  bar.querySelector('.design-offer-close').addEventListener('click', close);
  bar.querySelector('.design-offer-contact').addEventListener('click', remember);
  document.body.append(bar);
  requestAnimationFrame(() => requestAnimationFrame(() => bar.classList.add('open')));
}

/** The same offer sits in the bottom-left of the footer on every page; keep its link in step with Council Hall. */
export function updateFooterOffer() {
  const a = document.getElementById('footer-design-contact');
  if (a) a.href = contactUrl();
}
