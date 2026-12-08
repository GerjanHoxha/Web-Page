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

// A line that says whether `need` seconds can be covered by the kind's speedups plus General ones.
// perUnit (optional): seconds one troop/upgrade takes, to say how many fit in the bag.
export function coverage(S, kind, need, perUnit, unit) {
  const own = stock(S, kind), gen = stock(S, 'general'), have = own + gen;
  const label = KINDS.find(k => k[0] === kind)[1];
  if (!have) return `<div class="vs-check none"><span>⏱ Speedups</span><p>Add your speedups in <button type="button" class="vs-link" data-go="speedups">My Speedups</button> to check whether you can finish this.</p></div>`;
  const head = `<span>⏱ ${label} ${fmtLong(own)} + General ${fmtLong(gen)}</span>`;
  if (!need) return `<div class="vs-check">${head}<p>You have <b>${fmtLong(have)}</b> of speedups for this.</p></div>`;
  if (have >= need) {
    const genUsed = Math.max(0, need - own);
    return `<div class="vs-check ok">${head}<p>✓ <b>You can finish it.</b> It uses ${fmtLong(Math.min(need, own))} of ${label}${genUsed ? ` and ${fmtLong(genUsed)} of General` : ''} speedups, leaving <b>${fmtLong(have - need)}</b>.</p></div>`;
  }
  const fit = perUnit ? Math.floor(have / perUnit) : 0;
  return `<div class="vs-check short">${head}<p>✗ <b>Short by ${fmtLong(need - have)}.</b>${fit ? ` With the speedups you have, you can do <b>${fit.toLocaleString('en-US')}</b> ${unit}.` : ''}</p></div>`;
}

export function viewSpeedups(S, accountBox) {
  const B = bag(S);
  const total = KINDS.reduce((t, [k]) => t + stock(S, k), 0);
  const cols = KINDS.map(([k, label, ico, hint]) => `<section class="vs-kind" aria-label="${label} speedups">
      <header><span class="vs-ico" aria-hidden="true">${ico}</span><div><h4>${label}</h4><small>${hint}</small></div></header>
      <div class="vs-sizes">${SIZES.map(([size]) => `<label><span>${size}</span><input inputmode="numeric" data-sp="${k}" data-size="${size}" value="${esc(B[k][size])}" placeholder="0" aria-label="${label} ${size} speedups"></label>`).join('')}
        <label class="vs-extra"><span>Other (minutes)</span><input inputmode="numeric" data-sp="${k}" data-size="extra" value="${esc(B[k].extra)}" placeholder="0" aria-label="${label} other minutes"></label></div>
      <footer><span>Total</span><b data-sptotal="${k}">${fmtLong(stock(S, k))}</b></footer></section>`).join('');
  return `<div class="vt vs">${accountBox}
    <div class="vs-head"><div><h3>My Speedups</h3><p>Type how many of each speedup you have in your bag. Troops, Building and Research then tell you if a plan can be finished with them.</p></div>
      <div class="vs-all"><span>All speedups</span><b data-sptotal="all">${fmtLong(total)}</b></div></div>
    <div class="vs-grid">${cols}</div>
    <div class="vt-bar-top"><button type="button" class="vt-buffs red" data-spreset="1">Clear speedups</button></div>
  </div>`;
}

export function speedClick(d, S, save, draw) {
  if (d.spreset) { S.speedups = {}; save(); draw(); return true; }
  return false;
}

export function speedInput(el, S, save) {
  const d = el.dataset;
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
