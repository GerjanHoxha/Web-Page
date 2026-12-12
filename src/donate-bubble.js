// Small floating ❤ bubble that stays put while the page scrolls. Tapping it opens a short PayPal support note.
// Shared by the website and the chat app. Each app sets --donate-left/right/bottom to keep it clear of its own buttons.
const PAYPAL_URL = '#'; // TODO: the owner's PayPal.me or donate link

const CSS = `
.donate-fab { position: fixed; z-index: 890; bottom: var(--donate-bottom, 18px); left: var(--donate-left, auto); right: var(--donate-right, auto);
  width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; font-size: 20px; line-height: 1; cursor: pointer;
  color: #fff; background: radial-gradient(circle at 35% 30%, #f6d48a, #c9933e 60%, #8a5a22); border: 2px solid #3b2515;
  box-shadow: 0 0 0 2px rgba(242,196,107,.35), 0 6px 16px rgba(0,0,0,.55); -webkit-tap-highlight-color: transparent; transition: transform .15s; }
.donate-fab:hover, .donate-fab:focus-visible { transform: scale(1.08); outline: none; }
.donate-pop { position: fixed; z-index: 891; bottom: calc(var(--donate-bottom, 18px) + 56px); left: var(--donate-left, auto); right: var(--donate-right, auto);
  width: min(290px, calc(100vw - 32px)); padding: 16px 16px 14px; border-radius: 14px; color: #ead9b8; font: 15px/1.45 inherit;
  background: linear-gradient(180deg, #3a2618, #24170f); border: 1px solid rgba(201,162,78,.55); box-shadow: 0 14px 34px rgba(0,0,0,.6); }
.donate-pop[hidden] { display: none; }
.donate-pop h4 { margin: 0 26px 6px 0; color: #f2c46b; font-size: 1.05rem; }
.donate-pop p { margin: 0 0 12px; font-size: .92rem; }
.donate-pop .donate-go { display: block; text-align: center; text-decoration: none; font-weight: 700; padding: 11px 14px; border-radius: 999px;
  color: #2a1a0e; background: linear-gradient(180deg, #f2c46b, #c9933e); }
.donate-pop small { display: block; margin-top: 8px; text-align: center; opacity: .7; font-size: .78rem; }
.donate-pop .donate-x { position: absolute; top: 8px; right: 8px; width: 30px; height: 30px; border: 0; border-radius: 50%; background: transparent; color: #ead9b8; font-size: 20px; cursor: pointer; }
`;

export function startDonateBubble() {
  if (document.querySelector('.donate-fab')) return;
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const fab = document.createElement('button');
  fab.className = 'donate-fab'; fab.type = 'button'; fab.setAttribute('aria-label', 'Support Kingdom 500'); fab.setAttribute('aria-expanded', 'false');
  fab.textContent = '❤';
  const pop = document.createElement('div');
  pop.className = 'donate-pop'; pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Support Kingdom 500');
  pop.innerHTML = `<button class="donate-x" type="button" aria-label="Close">×</button>
    <h4>❤️ Support Kingdom 500</h4>
    <p>The website and chat app are free. If you want to help pay for hosting, you can leave a tip on PayPal.</p>
    <a class="donate-go" href="${PAYPAL_URL}" target="_blank" rel="noopener noreferrer">Support on PayPal</a>
    <small>Just a thank-you. No in-game perks.</small>`;
  const toggle = open => { pop.hidden = !open; fab.setAttribute('aria-expanded', String(open)); };
  fab.addEventListener('click', e => { e.stopPropagation(); toggle(pop.hidden); });
  pop.querySelector('.donate-x').addEventListener('click', () => toggle(false));
  document.addEventListener('click', e => { if (!pop.hidden && !pop.contains(e.target)) toggle(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') toggle(false); });
  document.body.append(fab, pop);
}
