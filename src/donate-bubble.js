// Small floating ❤ bubble that stays put while the page scrolls. Tapping it opens a short PayPal support note.
// Shared by the website and the chat app. Each app sets --donate-left/right/bottom to keep it clear of its own buttons.
// Two ways to give: a Payoneer payment link (card) and a bank transfer (IBAN).
// Fill these in to turn the bubble on. A part left empty is hidden; with both empty there is no bubble on the live site.
const DONATE = {
  payoneerUrl: '',   // e.g. https://link.payoneer.com/Token?t=...
  accountName: '',   // name on the bank account
  iban: '',          // e.g. AL47 2121 1009 0000 0002 3569 8741
  bank: ''           // optional, e.g. bank name and SWIFT/BIC
};
// Local preview only: show sample details so the popup can be checked before the real ones are in.
if (import.meta.env?.DEV && !DONATE.payoneerUrl && !DONATE.iban) Object.assign(DONATE, { payoneerUrl: '#payoneer-link-goes-here' },
  new URLSearchParams(location.search).has('bank') ? { accountName: 'Account name goes here', iban: 'AL00 0000 0000 0000 0000 0000 0000', bank: 'Bank name · SWIFT/BIC' } : {});
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const CSS = `
.donate-fab { position: fixed; z-index: 890; bottom: var(--donate-bottom, 18px); left: var(--donate-left, auto); right: var(--donate-right, auto);
  width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; font-size: 20px; line-height: 1; cursor: pointer;
  color: #fff; background: radial-gradient(circle at 35% 30%, #f6d48a, #c9933e 60%, #8a5a22); border: 2px solid #3b2515;
  box-shadow: 0 0 0 2px rgba(242,196,107,.35), 0 6px 16px rgba(0,0,0,.55); -webkit-tap-highlight-color: transparent; transition: transform .15s; }
.donate-fab:hover, .donate-fab:focus-visible { transform: scale(1.08); outline: none; }
.donate-pop { position: fixed; z-index: 891; bottom: calc(var(--donate-bottom, 18px) + 56px); left: var(--donate-left, auto); right: var(--donate-right, auto);
  width: min(290px, calc(100vw - 32px)); padding: 16px 16px 14px; border-radius: 14px; color: #ead9b8; font: 15px/1.45 inherit;
  max-height: calc(100dvh - var(--donate-bottom, 18px) - 80px); overflow-y: auto;
  background: linear-gradient(180deg, #3a2618, #24170f); border: 1px solid rgba(201,162,78,.55); box-shadow: 0 14px 34px rgba(0,0,0,.6); }
.donate-pop[hidden] { display: none; }
.donate-pop h4 { margin: 0 26px 6px 0; color: #f2c46b; font-size: 1.05rem; }
.donate-pop p { margin: 0 0 12px; font-size: .92rem; }
.donate-pop .donate-go { display: block; text-align: center; text-decoration: none; font-weight: 700; padding: 11px 14px; border-radius: 999px;
  color: #2a1a0e; background: linear-gradient(180deg, #f2c46b, #c9933e); }
.donate-or { display: flex; align-items: center; gap: 8px; margin: 12px 0 10px; font-size: .78rem; opacity: .7; text-transform: uppercase; letter-spacing: .08em; }
.donate-or::before, .donate-or::after { content: ""; flex: 1; height: 1px; background: rgba(201,162,78,.35); }
.donate-bank { margin: 0; padding: 10px 12px; border-radius: 10px; background: rgba(0,0,0,.25); border: 1px solid rgba(201,162,78,.25); font-size: .88rem; }
.donate-bank dt { font-size: .72rem; opacity: .7; text-transform: uppercase; letter-spacing: .06em; margin-top: 6px; }
.donate-bank dt:first-child { margin-top: 0; }
.donate-bank dd { margin: 2px 0 0; display: flex; align-items: center; justify-content: space-between; gap: 8px; word-break: break-all; }
.donate-bank .iban { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: .86rem; color: #f2c46b; }
.donate-copy { flex: none; padding: 5px 10px; border-radius: 999px; border: 1px solid rgba(242,196,107,.6); background: transparent; color: #f2c46b; font: inherit; font-size: .78rem; cursor: pointer; }
.donate-pop small { display: block; margin-top: 8px; text-align: center; opacity: .7; font-size: .78rem; }
.donate-pop .donate-x { position: absolute; top: 8px; right: 8px; width: 30px; height: 30px; border: 0; border-radius: 50%; background: transparent; color: #ead9b8; font-size: 20px; cursor: pointer; }
`;

export function startDonateBubble() {
  if (document.querySelector('.donate-fab') || (!DONATE.payoneerUrl && !DONATE.iban)) return;
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const fab = document.createElement('button');
  fab.className = 'donate-fab'; fab.type = 'button'; fab.setAttribute('aria-label', 'Support Kingdom 500'); fab.setAttribute('aria-expanded', 'false');
  fab.textContent = '❤';
  const pop = document.createElement('div');
  pop.className = 'donate-pop'; pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Support Kingdom 500');
  const card = DONATE.payoneerUrl ? `<a class="donate-go" href="${esc(DONATE.payoneerUrl)}" target="_blank" rel="noopener noreferrer">💳 Pay by card (Payoneer)</a>` : '';
  const bank = DONATE.iban ? `<dl class="donate-bank">
      <dt>🏦 Bank transfer</dt>
      ${DONATE.accountName ? `<dt>Account name</dt><dd>${esc(DONATE.accountName)}</dd>` : ''}
      <dt>IBAN</dt><dd><span class="iban">${esc(DONATE.iban)}</span><button class="donate-copy" type="button">Copy</button></dd>
      ${DONATE.bank ? `<dt>Bank</dt><dd>${esc(DONATE.bank)}</dd>` : ''}
    </dl>` : '';
  pop.innerHTML = `<button class="donate-x" type="button" aria-label="Close">×</button>
    <h4>❤️ Support Kingdom 500</h4>
    <p>The website and chat app are free. If you want to help pay for hosting, you can leave a tip.</p>
    ${card}${card && bank ? '<div class="donate-or">or</div>' : ''}${bank}
    <small>Just a thank-you. No in-game perks.</small>`;
  const copy = pop.querySelector('.donate-copy');
  if (copy) copy.addEventListener('click', async () => {
    const iban = DONATE.iban.replace(/\s+/g, '');
    try { await navigator.clipboard.writeText(iban); }
    catch { const t = document.createElement('textarea'); t.value = iban; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
    copy.textContent = 'Copied ✓'; setTimeout(() => { copy.textContent = 'Copy'; }, 1800);
  });
  const toggle = open => { pop.hidden = !open; fab.setAttribute('aria-expanded', String(open)); };
  fab.addEventListener('click', e => { e.stopPropagation(); toggle(pop.hidden); });
  pop.querySelector('.donate-x').addEventListener('click', () => toggle(false));
  document.addEventListener('click', e => { if (!pop.hidden && !pop.contains(e.target)) toggle(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') toggle(false); });
  document.body.append(fab, pop);
}
