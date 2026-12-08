import { TRAIN, HEAL, ROMAN, TIER_COLORS } from './troop-data.js';
import { coverage } from './speedups.js';

// Troops calculator: tier cards, a stats panel and a resource bar with the Actual Time,
// in the same layout as the Valhalla Guide troops screen.

const RES = [['food', 'Food', '🍖'], ['lumber', 'Lumber', '🪵'], ['stone', 'Stone', '🪨'], ['gold', 'Gold', '🪙']];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(String(v ?? '').replace(/[,\s]/g, '')); return isFinite(n) && n > 0 ? n : 0; };
const big = n => Math.round(n).toLocaleString('en-US');
function short(n) {
  n = Math.round(n);
  if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return String(n);
}
function fmt(sec) {
  sec = Math.max(0, Math.round(sec));
  const d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  const hms = [h, m, s].map(x => String(x).padStart(2, '0')).join(':');
  return d ? `${d}d ${hms}` : hms;
}

function state(S) {
  S.troop ||= {};
  const T = S.troop;
  T.tier ??= 7; T.from ??= 4; T.to ??= 6;
  T.count ||= { train: '', heal: '', promote: '' };
  T.buffs ||= { train: { speed: '', save: '' }, heal: { speed: '', save: '' } };
  T.edits ||= { train: {}, heal: {} };
  T.cap ??= '';
  return T;
}

// Table with any member corrections on top of the built-in numbers.
function table(T, kind) {
  const base = kind === 'heal' ? HEAL : TRAIN;
  return base.map((row, i) => {
    const e = T.edits[kind][i] || {};
    return {
      might: e.might !== undefined && e.might !== '' ? num(e.might) : row.might,
      res: row.res.map((v, j) => e['r' + j] !== undefined && e['r' + j] !== '' ? num(e['r' + j]) : v),
      time: e.time !== undefined && e.time !== '' ? num(e.time) : row.time,
      edited: Object.values(e).some(v => v !== '')
    };
  });
}

function compute(S) {
  const T = state(S);
  const mode = S.mode;
  const n = num(T.count[mode]);
  const train = table(T, 'train');
  const b = T.buffs[mode === 'heal' ? 'heal' : 'train'];
  const speed = num(b.speed), save = Math.min(100, num(b.save));
  let per, might;
  if (mode === 'train') { const t = train[T.tier - 1]; per = { res: t.res, time: t.time }; might = t.might; }
  else if (mode === 'heal') { const h = table(T, 'heal')[T.tier - 1]; per = { res: h.res, time: h.time }; might = train[T.tier - 1].might; }
  else {
    const a = train[T.from - 1], z = train[T.to - 1];
    const ok = T.to > T.from;
    per = { res: z.res.map((v, j) => ok ? Math.max(0, v - a.res[j]) : 0), time: ok ? Math.max(0, z.time - a.time) : 0 };
    might = ok ? z.might - a.might : 0;
  }
  const res = per.res.map(v => v * n * (1 - save / 100));
  const time = per.time * n / (1 + speed / 100);
  const cap = num(T.cap);
  return {
    n, res, time, perUnit: { time: per.time / (1 + speed / 100), res: per.res.map(v => v * (1 - save / 100)) },
    might: n * might,
    vr: mode === 'heal' ? null : n * might * 10,
    quick: mode === 'heal' || !cap || !n ? null : Math.ceil(n / cap),
    badPromote: mode === 'promote' && T.to <= T.from
  };
}

export function viewTroops(S) {
  const T = state(S);
  const mode = S.mode;
  const isHeal = mode === 'heal', isPro = mode === 'promote';
  const c = compute(S);
  const buffKind = isHeal ? 'heal' : 'train';
  const cards = ROMAN.map((r, i) => {
    const t = i + 1;
    const on = isPro ? (t === T.from || t === T.to) : t === T.tier;
    const tag = isPro ? (t === T.from ? 'From' : t === T.to ? 'To' : '') : '';
    return `<button type="button" class="vt-card${on ? ' on' : ''}${isPro && t === T.from ? ' from' : ''}" style="--c:${TIER_COLORS[i]}" data-tier="${t}" aria-pressed="${on}" aria-label="Tier ${r}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4l9 9M20 4l-9 9M7 13l-3 3 4 4 3-3M17 13l3 3-4 4-3-3M5 19l2 2M19 19l-2 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      <b>${r}</b>${tag ? `<span class="vt-tag">${tag}</span>` : ''}</button>`;
  }).join('');
  const field = (label, val, cls = '') => `<div class="vt-f"><span>${label}</span><output class="vt-v ${cls}">${val}</output></div>`;
  const buff = T.buffs[buffKind];
  return `<div class="vt">
    <div class="vt-bar-top"><button type="button" class="vt-buffs${T.showBuffs ? ' on' : ''}" data-tbuffs="1">${isHeal ? '✚' : '⚔'} ${isHeal ? 'Healing' : 'Training'} Buffs</button>
      <button type="button" class="vt-buffs${T.showCosts ? ' on' : ''}" data-tcosts="1">Troop costs</button>
      <button type="button" class="vt-buffs red" data-treset="1">Reset</button></div>
    ${T.showBuffs ? `<div class="vt-pop"><label>${isHeal ? 'Healing' : 'Training'} speed (%)<input inputmode="decimal" data-tb="speed" value="${esc(buff.speed)}" placeholder="0"></label>
      <label>Resource cost cut (%)<input inputmode="decimal" data-tb="save" value="${esc(buff.save)}" placeholder="0"></label>
      <p>Use the totals from your city's buff screen. Speed makes the time shorter; the cost cut lowers the resources.</p></div>` : ''}
    <div class="vt-cards" role="group" aria-label="Troop tier">${cards}</div>
    ${isPro ? `<p class="vt-help">Pick the tier to promote <b>from</b>, then the tier to promote <b>to</b>.${c.badPromote ? ' <em>The “to” tier must be higher than the “from” tier.</em>' : ''}</p>` : ''}
    <div class="vt-panel">
      <div class="vt-f"><span>${isHeal ? 'Wounded Troops' : 'Number of Troops'}</span><input class="vt-v vt-in" inputmode="numeric" data-tcount="1" value="${esc(T.count[mode])}" placeholder="0"></div>
      <div class="vt-f"><span>Training Capacity</span>${isHeal ? '<output class="vt-v">–</output>' : `<input class="vt-v vt-in" inputmode="numeric" data-tcap="1" value="${esc(T.cap)}" placeholder="per batch">`}</div>
      <i class="vt-sep" aria-hidden="true"></i>
      ${field(isHeal ? 'Might Recovered' : 'Might Gained', c.might ? '+' + big(c.might) : '–', c.might ? 'up' : '')}
      ${field('VR Points', c.vr ? '+' + big(c.vr) : '–', c.vr ? 'up' : '')}
      ${field(isPro ? 'Quick Promote' : 'Quick Train', c.quick ? '×' + c.quick : '–', c.quick ? 'gold' : '')}
    </div>
    ${coverage(S, isHeal ? 'healing' : 'training', c.n && !c.badPromote ? { time: c.time, res: c.res } : { time: 0 }, c.badPromote ? null : c.perUnit, isHeal ? 'heals' : 'troops')}
    ${T.showCosts ? costsTable(T, buffKind) : ''}
    <div class="vt-res" aria-live="polite">
      <div class="vt-res-list">${RES.map(([k, label, ico], j) => `<span class="vt-r" title="${label}"><i aria-hidden="true">${ico}</i><span class="sr-only">${label}</span>${c.n ? short(c.res[j]) : '–'}</span>`).join('')}</div>
      <div class="vt-time"><span>⌛ Actual Time</span><b>${c.n ? fmt(c.time) : '–'}</b></div>
    </div>
    <p class="vt-note">VR Points are 10 × Might. Quick ${isPro ? 'Promote' : 'Train'} is how many batches it takes at your training capacity. Numbers marked “est.” in Troop costs are estimates; fix them there if your game shows different ones.</p>
  </div>`;
}

function costsTable(T, kind) {
  const rows = table(T, kind);
  const known = i => kind === 'heal' ? i === 6 : i <= 6;
  const mightKnown = kind === 'train';
  const cell = (i, k, v) => `<td><input inputmode="decimal" data-tedit="${kind}" data-i="${i}" data-k="${k}" value="${esc((T.edits[kind][i] || {})[k] ?? '')}" placeholder="${v}" aria-label="${k}"></td>`;
  return `<div class="vt-costs"><h4>${kind === 'heal' ? 'Healing' : 'Training'} cost for one troop</h4>
    <p>Green rows come from the game (training: Chief's Hall 25 with normal buffs, so leave Training speed at 0 unless you have more). The rest are estimates (est.). Type over any value to use your own; empty boxes use the value shown.</p>
    <div class="vt-scroll"><table><thead><tr><th>Tier</th>${kind === 'train' ? '<th>Might</th>' : ''}${RES.map(r => `<th>${r[2]} ${r[1]}</th>`).join('')}<th>Seconds</th><th></th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr class="${known(i) ? 'known' : ''}"><th>T${i + 1}</th>${kind === 'train' ? cell(i, 'might', r.might) : ''}${r.res.map((v, j) => cell(i, 'r' + j, v)).join('')}${cell(i, 'time', r.time)}<td class="vt-src">${kind === 'heal' && i === 6 ? 'game' : kind === 'train' && i <= 6 ? 'your game' : mightKnown ? 'might: game, rest est.' : 'est.'}</td></tr>`).join('')}
    </tbody></table></div></div>`;
}

export function troopClick(d, S, save, draw) {
  const T = state(S);
  if (d.tier) {
    const t = +d.tier;
    if (S.mode === 'promote') {
      if (t <= T.from || T.pick === 'from') { T.from = t; T.pick = 'to'; if (T.to <= T.from) T.to = Math.min(10, T.from + 1); }
      else { T.to = t; T.pick = 'from'; }
    } else T.tier = t;
    save(); draw(); return true;
  }
  if (d.tbuffs) { T.showBuffs = !T.showBuffs; save(); draw(); return true; }
  if (d.tcosts) { T.showCosts = !T.showCosts; save(); draw(); return true; }
  if (d.treset) { T.count[S.mode] = ''; T.cap = ''; T.buffs = { train: { speed: '', save: '' }, heal: { speed: '', save: '' } }; save(); draw(); return true; }
  return false;
}

export function troopInput(el, e, S, save, draw) {
  const T = state(S);
  const d = el.dataset;
  if (!el.isConnected) return;
  if (d.tcount) T.count[S.mode] = el.value;
  else if (d.tcap) T.cap = el.value;
  else if (d.tb) T.buffs[S.mode === 'heal' ? 'heal' : 'train'][d.tb] = el.value;
  else if (d.tedit) { (T.edits[d.tedit][d.i] ||= {})[d.k] = el.value; }
  else return;
  save();
  if (e.type === 'change' || d.tcount || d.tcap || d.tb || d.tedit) refresh(S);
}

// Update the numbers without redrawing the inputs, so typing is not interrupted.
function refresh(S) {
  const box = document.querySelector('.vt');
  if (!box) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = viewTroops(S);
  const fresh = tmp.firstElementChild;
  ['.vt-panel output', '.vt-res-list', '.vt-time b'].forEach(sel => {
    const a = box.querySelectorAll(sel), b = fresh.querySelectorAll(sel);
    a.forEach((el, i) => { if (b[i]) { el.innerHTML = b[i].innerHTML; el.className = b[i].className; } });
  });
  const oldCheck = box.querySelector('.vs-check'), newCheck = fresh.querySelector('.vs-check');
  if (oldCheck && newCheck) oldCheck.replaceWith(newCheck);
}
