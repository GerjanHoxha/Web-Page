// Building and Research calculators, in the same layout as Troops:
// a grid of level cards ("0 / 50"), tap one to set its levels, and a resource bar
// along the bottom with the total resources and the Actual Time.
// Upgrade costs are not public, so each card takes the cost shown in the game
// for the levels you plan; the page adds everything up.

<<<<<<< HEAD
import { coverage } from './speedups.js';

=======
>>>>>>> 0ad649161d090ebff71a0dbd44733dca81a43e29
const RES = [['food', 'Food', '🍖'], ['lumber', 'Lumber', '🪵'], ['stone', 'Stone', '🪨'], ['gold', 'Gold', '🪙']];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(String(v ?? '').replace(/[,\s]/g, '')); return isFinite(n) && n > 0 ? n : 0; };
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
const BUFF = { building: 'Construction', research: 'Research' };

function state(S) {
  S.plan ||= {};
  const P = (S.plan[S.view] ||= { nodes: {}, speed: '', sel: null, showBuffs: false });
  return P;
}
const key = (S, i) => S.group[S.view] + '|' + i;
const node = (P, k) => (P.nodes[k] ||= { now: '', to: '', r0: '', r1: '', r2: '', r3: '', d: '', h: '', m: '' });
const secs = n => num(n.d) * 86400 + num(n.h) * 3600 + num(n.m) * 60;

function totals(S, items) {
  const P = state(S);
  const res = [0, 0, 0, 0];
  let time = 0, count = 0;
  for (const [k, n] of Object.entries(P.nodes)) {
    if (!k.startsWith(S.group[S.view] + '|')) continue;
    const max = items[+k.split('|')[1]]?.m || 0;
    if (Math.min(num(n.to), max) <= Math.min(num(n.now), max)) continue;
    count++;
    for (let j = 0; j < 4; j++) res[j] += num(n['r' + j]);
    time += secs(n);
  }
  return { res, time: time / (1 + num(P.speed) / 100), count };
}

export function viewPlan(S, groups) {
  const P = state(S);
  const items = groups[S.group[S.view]];
  const t = totals(S, items);
  const cards = items.map((it, i) => {
    const n = P.nodes[key(S, i)] || {};
    const now = Math.min(num(n.now), it.m), to = Math.min(Math.max(num(n.to), now), it.m);
    const on = P.sel === i;
    return `<button type="button" class="vp-card${on ? ' on' : ''}${to > now ? ' plan' : ''}" data-pnode="${i}" aria-pressed="${on}">
      <span class="vp-name">${esc(it.n)}</span>
      <span class="vp-bar"><i class="vp-fill" style="width:${now / it.m * 100}%"></i><i class="vp-add" style="left:${now / it.m * 100}%;width:${(to - now) / it.m * 100}%"></i><b>${to > now ? `${now} → ${to}` : now} <s>/</s> ${it.m}</b></span></button>`;
  }).join('');
  const sel = P.sel !== null && items[P.sel] ? items[P.sel] : null;
  const n = sel ? node(P, key(S, P.sel)) : null;
  const f = (k, label, ph = '0', cls = '') => `<label class="${cls}"><span>${label}</span><input inputmode="numeric" data-pf="${k}" value="${esc(n[k])}" placeholder="${ph}"></label>`;
  return `<div class="vt vp">
    <div class="vt-bar-top"><button type="button" class="vt-buffs${P.showBuffs ? ' on' : ''}" data-pbuffs="1">⚒ ${BUFF[S.view]} Buffs</button>
      <button type="button" class="vt-buffs red" data-preset="1">Reset</button></div>
    ${P.showBuffs ? `<div class="vt-pop"><label>${BUFF[S.view]} speed (%)<input inputmode="decimal" data-pspeed="1" value="${esc(P.speed)}" placeholder="0"></label>
      <p>Only needed if the times you type are without your buffs. Times copied from the game already include them, so leave this at 0.</p></div>` : ''}
    <p class="vt-help">Tap a ${S.view === 'building' ? 'building' : 'research'} to plan it; its box opens above the cards. Set its level now and the level you want, then copy the cost the game shows.</p>
    ${sel ? `<div class="vp-edit"><div class="vp-edit-head"><h4>${esc(sel.n)}</h4><button type="button" class="vg-x" data-pclose="1" aria-label="Close">×</button></div>
      <div class="vp-row">${f('now', 'Level now', '0')}${f('to', 'Target level', String(sel.m))}</div>
      <div class="vp-row">${RES.map(([, label, ico], j) => f('r' + j, ico + ' ' + label)).join('')}</div>
      <div class="vp-row vp-time">${f('d', 'Days')}${f('h', 'Hours')}${f('m', 'Minutes')}</div>
      <p class="vt-note">Add up what the game shows for each level from “now” to “target”. Max level here is ${sel.m}.</p></div>` : ''}
    <div class="vp-grid">${cards}</div>
    <div class="vt-res" aria-live="polite">
      <div class="vt-res-list">${RES.map(([, label, ico], j) => `<span class="vt-r" title="${label}"><i aria-hidden="true">${ico}</i><span class="sr-only">${label}</span>${t.count ? short(t.res[j]) : '–'}</span>`).join('')}</div>
      <div class="vt-time"><span>⌛ Actual Time</span><b>${t.count ? fmt(t.time) : '–'}</b></div>
    </div>
<<<<<<< HEAD
    ${coverage(S, S.view, t.count ? t.time : 0, 0, '')}
=======
>>>>>>> 0ad649161d090ebff71a0dbd44733dca81a43e29
    <p class="vt-note">${t.count ? `${t.count} upgrade${t.count > 1 ? 's' : ''} planned in ${esc(S.group[S.view])}.` : 'No upgrades planned yet.'}</p>
  </div>`;
}

export function planClick(d, S, save, draw) {
  const P = state(S);
  if (d.pnode !== undefined) { const i = +d.pnode; P.sel = P.sel === i ? null : i; save(); draw(); return true; }
  if (d.pclose) { P.sel = null; save(); draw(); return true; }
  if (d.pbuffs) { P.showBuffs = !P.showBuffs; save(); draw(); return true; }
  if (d.preset) { for (const k of Object.keys(P.nodes)) if (k.startsWith(S.group[S.view] + '|')) delete P.nodes[k]; P.sel = null; save(); draw(); return true; }
  return false;
}

export function planInput(el, e, S, save, groups) {
  const P = state(S);
  const d = el.dataset;
  if (!el.isConnected) return;
  if (d.pf && P.sel !== null) node(P, key(S, P.sel))[d.pf] = el.value;
  else if (d.pspeed) P.speed = el.value;
  else return;
  save();
  refresh(S, groups);
}

function refresh(S, groups) {
  const box = document.querySelector('.vp');
  if (!box) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = viewPlan(S, groups);
  const fresh = tmp.firstElementChild;
  ['.vt-res-list', '.vt-time b', '.vp-grid', '.vp > .vt-note:last-child'].forEach(sel => {
    const a = box.querySelector(sel), b = fresh.querySelector(sel);
    if (a && b) a.innerHTML = b.innerHTML;
  });
<<<<<<< HEAD
  const oldCheck = box.querySelector('.vs-check'), newCheck = fresh.querySelector('.vs-check');
  if (oldCheck && newCheck) oldCheck.replaceWith(newCheck);
=======
>>>>>>> 0ad649161d090ebff71a0dbd44733dca81a43e29
}
