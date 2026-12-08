// Speedups bag: how many of each speedup a player has, by kind and size.
// The calculators use it to tell whether a plan can be finished with the speedups in the bag.

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(String(v ?? '').replace(/[,\s]/g, '')); return isFinite(n) && n > 0 ? n : 0; };

export const KINDS = [
  ['general', 'General', '⏱', 'Works on everything'],
  ['training', 'Training', '⚔', 'Training and promoting troops'],
  ['healing', 'Healing', '✚', 'Healing wounded troops'],
  ['building', 'Building', '⚒', 'Construction'],
  ['research', 'Research', 'ᚨ', 'Research']
];
export const RESOURCES = [['food', 'Food', '🍖'], ['lumber', 'Lumber', '🪵'], ['stone', 'Stone', '🪨'], ['gold', 'Gold', '🪙']];
// Reads "1.2B", "350M", "40k" or plain numbers.
export function amount(v) {
  const m = String(v ?? '').replace(/[,\s]/g, '').match(/^(\d*\.?\d+)([kmb]?)$/i);
  if (!m) return 0;
  return parseFloat(m[1]) * ({ '': 1, k: 1e3, m: 1e6, b: 1e9 }[m[2].toLowerCase()]);
}
const shortN = n => { n = Math.round(n); return n >= 1e9 ? (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n); };
export const SIZES = [['1m', 60], ['5m', 300], ['10m', 600], ['15m', 900], ['30m', 1800], ['1h', 3600], ['3h', 10800], ['8h', 28800], ['15h', 54000], ['24h', 86400], ['3d', 259200], ['7d', 604800]];

export function fmtLong(sec) {
  sec = Math.max(0, Math.round(sec));
  const d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  const hms = [h, m, s].map(x => String(x).padStart(2, '0')).join(':');
  return d ? `${d.toLocaleString('en-US')}d ${hms}` : hms;
}

function bag(S) {
  S.speedups ||= {};
  for (const [k] of KINDS) S.speedups[k] ||= {};
  return S.speedups;
}

// Seconds of speedups of one kind (counts per size plus any extra minutes typed).
export function stock(S, kind) {
  const b = bag(S)[kind];
  return SIZES.reduce((t, [size, sec]) => t + num(b[size]) * sec, 0) + num(b.extra) * 60;
}

// Says whether a plan can be done with the speedups (this kind + General) and the resources in the bag.
// need: { time, res: [4] } for the whole plan; per: { time, res } for one troop (optional), to say how many fit.
export function coverage(S, kind, need, per, unit) {
  const own = stock(S, kind), gen = stock(S, 'general'), have = own + gen;
  const R = S.resources || {};
  const haveRes = RESOURCES.map(([k]) => amount(R[k]));
  const anyRes = haveRes.some(Boolean);
  const label = KINDS.find(k => k[0] === kind)[1];
  if (!have && !anyRes) return `<div class="vs-check none"><span>⏱ Speedups and resources</span><p>Add your speedups and resources in <button type="button" class="vs-link" data-go="speedups">My Speedups</button> to check whether you can finish this.</p></div>`;
  const lines = [];
  let ok = true;
  const fits = [];
  if (have) {
    if (!need.time) lines.push(`⏱ You have <b>${fmtLong(have)}</b> of ${label} + General speedups.`);
    else if (have >= need.time) {
      const genUsed = Math.max(0, need.time - own);
      lines.push(`⏱ ✓ Speedups are enough: it uses ${fmtLong(Math.min(need.time, own))} of ${label}${genUsed ? ` and ${fmtLong(genUsed)} of General` : ''}, leaving <b>${fmtLong(have - need.time)}</b>.`);
    } else { ok = false; lines.push(`⏱ ✗ <b>Speedups short by ${fmtLong(need.time - have)}</b> (you have ${fmtLong(have)}).`); }
    if (per?.time) fits.push(Math.floor(have / per.time));
  } else lines.push('⏱ No speedups added yet.');
  if (anyRes) {
    const res = need.res || [0, 0, 0, 0];
    const short = RESOURCES.map(([, l, ico], j) => res[j] > haveRes[j] ? `${ico} ${shortN(res[j] - haveRes[j])} ${l.toLowerCase()}` : '').filter(Boolean);
    if (!res.some(Boolean)) lines.push('🍖 Resources added.');
    else if (!short.length) lines.push(`🍖 ✓ Resources are enough: left after it ${RESOURCES.map(([, l, ico], j) => `${ico} ${shortN(haveRes[j] - res[j])}`).join(' ')}.`);
    else { ok = false; lines.push(`🍖 ✗ <b>Resources short:</b> ${short.join(', ')}.`); }
    if (per?.res) RESOURCES.forEach((_, j) => { if (per.res[j] > 0) fits.push(Math.floor(haveRes[j] / per.res[j])); });
  } else lines.push('🍖 No resources added yet.');
  const busy = need.time || need.res?.some(Boolean);
  const fit = fits.length ? Math.min(...fits) : null;
  const verdict = !busy ? '' : ok ? '<p class="vs-v">✓ <b>You can do it.</b></p>' : `<p class="vs-v">✗ <b>Not enough yet.</b>${fit !== null && unit ? ` With what you have, you can do <b>${fit.toLocaleString('en-US')}</b> ${unit}.` : ''}</p>`;
  return `<div class="vs-check ${!busy ? '' : ok ? 'ok' : 'short'}"><span>${label} check</span><div>${verdict}${lines.map(l => `<p>${l}</p>`).join('')}</div></div>`;
}

export function viewSpeedups(S, accountBox) {
  const B = bag(S);
  const total = KINDS.reduce((t, [k]) => t + stock(S, k), 0);
  const cols = KINDS.map(([k, label, ico, hint]) => `<section class="vs-kind" aria-label="${label} speedups">
      <header><span class="vs-ico" aria-hidden="true">${ico}</span><div><h4>${label}</h4><small>${hint}</small></div></header>
      <div class="vs-sizes">${SIZES.map(([size]) => `<label><span>${size}</span><input inputmode="numeric" data-sp="${k}" data-size="${size}" value="${esc(B[k][size])}" placeholder="0" aria-label="${label} ${size} speedups"></label>`).join('')}
        <label class="vs-extra"><span>Other (minutes)</span><input inputmode="numeric" data-sp="${k}" data-size="extra" value="${esc(B[k].extra)}" placeholder="0" aria-label="${label} other minutes"></label></div>
      <footer><span>Total</span><b data-sptotal="${k}">${fmtLong(stock(S, k))}</b></footer></section>`).join('');
  const R = (S.resources ||= {});
  const resBox = `<section class="vs-res" aria-label="Resources"><h4>My Resources</h4><p>What you have now. You can type 1.2B, 350M or 40K.</p>
    <div class="vs-res-row">${RESOURCES.map(([k, label, ico]) => `<label><span>${ico} ${label}</span><input inputmode="decimal" data-res="${k}" value="${esc(R[k])}" placeholder="0"><small data-restotal="${k}">${R[k] ? amount(R[k]).toLocaleString('en-US') : ''}</small></label>`).join('')}</div></section>`;
  return `<div class="vt vs">${accountBox}${resBox}
    <div class="vs-head"><div><h3>My Speedups</h3><p>Type how many of each speedup you have in your bag. Troops, Building and Research then tell you if a plan can be finished with your speedups and resources.</p></div>
      <div class="vs-all"><span>All speedups</span><b data-sptotal="all">${fmtLong(total)}</b></div></div>
    <div class="vs-grid">${cols}</div>
    <div class="vt-bar-top"><button type="button" class="vt-buffs red" data-spreset="1">Clear speedups and resources</button></div>
  </div>`;
}

export function speedClick(d, S, save, draw) {
  if (d.spreset) { S.speedups = {}; S.resources = {}; save(); draw(); return true; }
  return false;
}

export function speedInput(el, S, save) {
  const d = el.dataset;
  if (d.res && el.isConnected) {
    (S.resources ||= {})[d.res] = el.value;
    save();
    const t = document.querySelector(`[data-restotal="${d.res}"]`);
    if (t) t.textContent = el.value ? amount(el.value).toLocaleString('en-US') : '';
    return true;
  }
  if (!d.sp || !el.isConnected) return false;
  bag(S)[d.sp][d.size] = el.value;
  save();
  const box = document.querySelector('.vs');
  if (box) {
    box.querySelector(`[data-sptotal="${d.sp}"]`).textContent = fmtLong(stock(S, d.sp));
    box.querySelector('[data-sptotal="all"]').textContent = fmtLong(KINDS.reduce((t, [k]) => t + stock(S, k), 0));
  }
  return true;
}
