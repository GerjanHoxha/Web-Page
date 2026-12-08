import { guides, guideGroups } from './guides.js';
import './valhalla.css';
import { viewTroops, troopClick, troopInput } from './troops.js';

// Valhalla Guide page: a hub with four sections (Troops, Building, Research, Guides),
// laid out like valhallaguide.com: side menu, paper sheet in the middle, quick switch.
// Everything is shown here; nothing links out to another site.

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const SECTIONS = [
  { id: 'troops', rune: 'ᛏ', title: 'Troops', text: 'Train, heal and promote' },
  { id: 'building', rune: 'ᚺ', title: 'Building', text: 'Upgrade cost and time' },
  { id: 'research', rune: 'ᚨ', title: 'Research', text: 'Research cost and time' },
  { id: 'guides', rune: 'ᚱ', title: 'Guides', text: 'How the game works' }
];

const TIERS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const TROOPS = ['Infantry', 'Pikemen', 'Archer', 'Porter'];

const split = s => s.split('; ').map(x => { const [n, m] = x.split('|'); return { n, m: +m }; });
const BUILDINGS = {
  'City Building': split("Chief's Hall|50; Academy|50; Tribe Hall|50; Walls|50; Battle Hall|50; Squad Base|50; Watchtower|50; Smithy|50; Infantry Barracks|50; Pikemen Barracks|50; Archer Barracks|50; Porter Barracks|50; Hall of Valor|50; Divination Shack|50; Warehouse|50; Eagle's Nest|50; Infirmary|50"),
  'Village Building': split("Village Hall|50; Workshop|50; Resource Hut|1; Fountain of Recovery|50; Earth Monument|50; Tyr Statue|50; Market|50; Supply Hub|1; Fountain of Blessings|50; Thunder Monument|50; Frigg Statue|50; Defender's Camp|50; Prison|1; Fountain of Fortune|50; Frost Monument|50; Thor Statue|50; Fountain of Spirits|50; Fire Monument|50; Sif Statue|50"),
  'Utility Building': split("Builder's Hut|1; Honey Tavern|1; Clan Camp|1; Outdoor Court|1; Notice Board|1; Staging Post|1; Bridge|1; Golden Lake Harbor|1; Beast Pen|1")
};
const RESEARCH = {
  'Basic Internal Affairs': split('Construction Speed I|1; Stone Mining|1; Worker Efficiency I|1; Worker Speed I|1; Food Gathering I|5; Lumber Gathering I|5; Stone Gathering I|5; Gold Mining|1; Gold Gathering I|5; Troop Load I|5; Construction Speed II|5; Food Gathering II|5; Lumber Gathering II|5; Stone Gathering II|5; Gold Gathering II|5; Research Speed I|5; Food Gathering III|10; Lumber Gathering III|10; Stone Gathering III|10; Warehouse Expansion I|10; Forging Consumption I|10; Gold Gathering III|10; Troop Load II|10; Construction Speed III|10; Food Gathering IV|10; Lumber Gathering IV|10; Stone Gathering IV|10; Forging Consumption II|10; Gold Gathering IV|10; Warehouse Expansion II|10; Research Speed II|10'),
  'Basic Military': split('Training Speed I|1; Infantry Attack I|5; Pikemen Attack I|5; Archer Attack I|5; Porter Attack I|5; T2 Axe Fighter|1; T2 Lancer|1; T2 Bow Ranger|1; T2 Carrier|1; March Speed I|5; Scout I|5; Marching Capacity I|5; Infantry Defense I|5; Pikemen Defence I|5; Archer Defense I|5; Porter Defence I|5; T3 Axe Brawler|1; T3 Toughened Lancer|1; T3 Bow Slinger|1; T3 Hauler|1; March Speed II|5; Scout II|5; Marching Capacity II|5; Troop Attack I|10; Troop Defense I|10; Troop Health I|10; T4 Axe Warrior|1; T4 Armored Lancer|1; T4 Bow Hunter|1; T4 Scavenger|1; Healing Speed I|10; Infantry Attack II|10; Pikemen Attack II|10; Archer Attack II|10; Porter Attack II|10; T5 Berserker|1; T5 Heavy Lancer|1; T5 Marksman|1; T5 Marauder|1; Marching Capacity III|10; Infantry Defense II|10; Pikemen Defence II|10; Archer Defense II|10; Porter Defence II|10; Healing Speed II|10; T6 Bruiser|1; T6 Elite Lancer|1; T6 Sniper|1; T6 Raider|1; Troop Attack II|10; Troop Defense II|10; Troop Health II|10; T7 Warring Guard|1; T7 Blessed Lancer|1; T7 Glory Sharpshooter|1; T7 Pillager|1'),
  'Dragon Crystal Internal Affairs': split("Building Blueprint I|10; Dragon Crystal Acquisition I|10; Dragon Crystal Yield I|10; Axeman Discount VII|10; Pikeman Discount VII|10; Archer Discount VII|10; Porter Discount VII|10; Energy Capacity I|10; Divination Recovery I|10; Trap Recovery I|10; Axeman Rapid Drill VII|10; Pikeman Rapid Drill VII|10; Archer Rapid Drill VII|10; Porter Rapid Drill VII|10; Prestige Multiplier I|10; Commission Reward I|10; City Gathering I|10; Axeman Healing VII|10; Pikeman Healing VII|10; Archer Healing VII|10; Porter Healing VII|10; Medical Expansion I|15; Dragon Crystal Acquisition II|15; Dragon Crystal Yield II|15; Axeman Discount VIII|15; Pikeman Discount VIII|15; Archer Discount VIII|15; Porter Discount VIII|15; Building Blueprint II|15; Forging Speedup I|15; Forging Discount I|15; Axeman Rapid Drill VIII|15; Pikeman Rapid Drill VIII|15; Archer Rapid Drill VIII|15; Porter Rapid Drill VIII|15; Energy Capacity II|15; Conversion Speedup I|15; Smelting Speedup I|15; Axeman Healing VIII|15; Pikeman Healing VIII|15; Archer Healing VIII|15; Porter Healing VIII|15; Odin's Grace I|15; Dragon Crystal Acquisition III|15; Dragon Crystal Yield III|15; Axeman Discount IX|15; Pikeman Discount IX|15; Archer Discount IX|15; Porter Discount IX|15; Medical Expansion II|15; Divination Recovery II|15; Trap Recovery II|15; Axeman Rapid Drill IX|15; Pikeman Rapid Drill IX|15; Archer Rapid Drill IX|15; Porter Rapid Drill IX|15; Energy Capacity III|15; Forging Speedup II|15; Forging Discount II|15; Axeman Healing IX|15; Pikeman Healing IX|15; Archer Healing IX|15; Porter Healing IX|15; Building Blueprint III|20; Dragon Crystal Acquisition IV|20; Dragon Crystal Yield IV|20; Axeman Discount X|20; Pikeman Discount X|20; Archer Discount X|20; Porter Discount X|20; Prestige Multiplier II|20; Commission Reward II|20; City Gathering II|20; Axeman Rapid Drill X|20; Pikeman Rapid Drill X|20; Archer Rapid Drill X|20; Porter Rapid Drill X|20; Medical Expansion III|20; Conversion Speedup II|20; Smelting Speedup II|20; Axeman Healing X|20; Pikeman Healing X|20; Archer Healing X|20; Porter Healing X|20; Divination Recovery III|20; Trap Recovery III|20; Odin's Grace II|20"),
  'Dragon Crystal Military': split('Training Capacity I|10; Watchtower Attack I|10; Watchtower Defense I|10; Watchtower Health I|10; Watchtower Protection I|10; Axeman Damage I|10; Pikeman Damage I|10; Archer Damage I|10; Porter Damage I|10; Rapid Rally I|10; Resource Battle Attack I|10; Resource Battle Defense I|10; Resource Battle Health I|10; Field Damage Reduction I|10; Rally Nemesis I|10; Rally Damage Boost I|10; Axeman Resistance I|10; Pikeman Resistance I|10; Archer Resistance I|10; Porter Resistance I|10; War Resolution I|10; Rally Attack I|10; Rally Defense I|10; Rally Health I|10; Rally Damage Reduction I|10; T8 Divine Warrior|1; T8 Divine Pikeman|1; T8 Divine Bowman|1; T8 Divine Raider|1; Training Capacity II|15; Garrison Attack I|15; Garrison Defense I|15; Garrison Health I|15; Watchtower Protection II|15; Axeman Nemesis I|15; Pikeman Nemesis I|15; Archer Nemesis I|15; Porter Nemesis I|15; Rapid Rally II|15; Watchtower Attack II|15; Watchtower Defense II|15; Watchtower Health II|15; Field Damage Reduction II|15; Axeman Damage II|15; Pikeman Damage II|15; Archer Damage II|15; Porter Damage II|15; War Resolution II|15; Rally Nemesis II|15; Rally Damage Boost II|15; Rally Damage Reduction II|15; Resource Battle Attack II|15; Resource Battle Defense II|15; Resource Battle Health II|15; Training Capacity III|15; T9 Valhalla Berserker|1; T9 Valhalla Spear Guard|1; T9 Valhalla Archer|1; T9 Valhalla Pillager|1; Watchtower Protection III|20; Rally Attack II|20; Rally Defense II|20; Rally Health II|20; Rapid Rally III|20; Axeman Resistance II|20; Pikeman Resistance II|20; Archer Resistance II|20; Porter Resistance II|20; Field Damage Reduction III|20; Garrison Attack II|20; Garrison Defense II|20; Garrison Health II|20; War Resolution III|20; Rally Nemesis III|20; Rally Damage Boost III|20; Axeman Nemesis II|20; Pikeman Nemesis II|20; Archer Nemesis II|20; Porter Nemesis II|20; Rally Damage Reduction III|20; T10 Valiant Divine Guard|1; T10 Arbiter Divine Guard|1; T10 Executioner Divine Guard|1; T10 Brutal Divine Guard|1')
};

const SPEEDUPS = [['1m', 60], ['5m', 300], ['10m', 600], ['15m', 900], ['30m', 1800], ['1h', 3600], ['3h', 10800], ['8h', 28800], ['15h', 54000], ['24h', 86400]];
const CALC = {
  troops: { modes: [['train', 'Train Troops', 'Training'], ['heal', 'Heal Troops', 'Healing'], ['promote', 'Promote Troops', 'Training']] },
  building: { groups: BUILDINGS, buff: 'Construction' },
  research: { groups: RESEARCH, buff: 'Research' }
};

// ---------- state (kept in this browser) ----------
const KEY = 'k500_vg_state';
const blankSheet = () => ({ rows: [], buff: '', extra: '', spec: {}, gen: {} });
let S = load();
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.sheets) return s; } catch {}
  return { view: 'home', mode: 'train', group: { building: 'City Building', research: 'Basic Internal Affairs' }, guide: 'beginner', open: 'basic', sheets: {} };
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const sheetKey = () => S.view === 'troops' ? 'troops:' + S.mode : S.view;
const sheet = () => (S.sheets[sheetKey()] ||= blankSheet());

// ---------- time helpers ----------
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) && n > 0 ? n : 0; };
const secsOf = r => num(r.d) * 86400 + num(r.h) * 3600 + num(r.m) * 60 + num(r.s);
function fmt(sec) {
  sec = Math.max(0, Math.round(sec));
  const d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  const hms = [h, m, s].map(x => String(x).padStart(2, '0')).join(':');
  return d ? `${d}d ${hms}` : hms;
}
const big = n => Math.round(n).toLocaleString('en-US');

// ---------- shell ----------
export function renderValhalla(backBtn) {
  return `<main class="main-content subpage-content vg-page"><div class="subpage-header">${backBtn}<h1 class="tc-title">VALHALLA GUIDE</h1><p class="section-subtitle">Viking Rise calculators and guides for Kingdom 500. Work it out on paper before you spend a single speedup.</p></div>
    <section class="section vg-section"><div class="vg-app" id="vg-app"></div></section></main>`;
}

export function initValhalla() {
  const app = document.getElementById('vg-app');
  if (!app) return;
  draw();
  app.addEventListener('click', onClick);
  app.addEventListener('input', onInput);
  app.addEventListener('change', onInput);
}

function draw() {
  const app = document.getElementById('vg-app');
  if (!app) return;
  const sec = SECTIONS.find(s => s.id === S.view);
  app.innerHTML = `<header class="vg-top"><span class="vg-brush">${sec ? sec.title : 'Valhalla Guide'}</span>${S.view === 'home' ? '' : '<button type="button" class="vg-pill" data-go="home">Hub</button>'}</header>
    ${S.view === 'home' ? viewHome() : `<div class="vg-body"><aside class="vg-side">${side()}${quick()}</aside><div class="vg-main">${S.view === 'guides' ? viewGuide() : S.view === 'troops' ? viewTroops(S, save) : viewCalc()}</div></div>`}`;
  if (S.view === 'building' || S.view === 'research') recalc();
}

function viewHome() {
  return `<div class="vg-hub"><p class="vg-hub-lead">Pick a sheet. Every calculator runs here on the page and keeps your numbers in this browser.</p>
    <div class="vg-entries">${SECTIONS.map(s => `<button type="button" class="vg-entry" data-go="${s.id}"><span class="feature-rune" aria-hidden="true">${s.rune}</span><span class="vg-entry-t">${s.title}</span><span class="vg-entry-x">${s.text}</span></button>`).join('')}</div></div>`;
}

function quick() {
  return `<div class="vg-quick"><span>Quick switch</span><div>${SECTIONS.map(s => `<button type="button" class="vg-key${s.id === S.view ? ' on' : ''}" data-go="${s.id}" aria-label="${s.title}" title="${s.title}"><span>${s.rune}</span></button>`).join('')}</div></div>`;
}

function side() {
  if (S.view === 'troops') return `<nav class="vg-groups">${CALC.troops.modes.map(([id, label]) => `<button type="button" class="vg-group${S.mode === id ? ' on' : ''}" data-mode="${id}"><span class="vg-ico" aria-hidden="true">${{ train: '⚔', heal: '✚', promote: '⌃' }[id]}</span>${label}</button>`).join('')}</nav>`;
  if (S.view === 'building' || S.view === 'research') {
    const groups = Object.keys(CALC[S.view].groups);
    return `<nav class="vg-groups">${groups.map(g => `<button type="button" class="vg-group${S.group[S.view] === g ? ' on' : ''}" data-group="${esc(g)}">${esc(g)}</button>`).join('')}</nav>`;
  }
  return `<nav class="vg-acc">${guideGroups.map(g => {
    const list = guides.filter(x => x.group === g.id);
    const open = S.open === g.id;
    return `<button type="button" class="vg-plate${open ? ' open' : ''}" data-plate="${g.id}" aria-expanded="${open}"><span>${g.title}</span><small>${list.length}</small></button>
      ${open ? (list.length ? list.map(x => `<button type="button" class="vg-item${S.guide === x.id ? ' on' : ''}" data-guide="${x.id}">${esc(x.title)}</button>`).join('') : '<p class="vg-empty">Coming soon</p>') : ''}`;
  }).join('')}</nav>`;
}

// ---------- guides ----------
function viewGuide() {
  const g = guides.find(x => x.id === S.guide) || guides[0];
  const heads = [...g.html.matchAll(/<h3([^>]*)>(.*?)<\/h3>/g)].map((m, i) => ({ i, label: (m[1].match(/data-short="([^"]+)"/) || [])[1] || m[2].replace(/<[^>]+>/g, '') }));
  let n = 0;
  const body = g.html.replace(/<h3/g, () => `<h3 id="vg-h-${n++}"`);
  const label = g.group === 'kvk' ? (g.season.startsWith('S') ? 'Season ' + g.season.slice(1) : g.season) : 'Basic Guide';
  return `<div class="vg-doc"><div class="vg-ban"><span class="vg-ban-k">${esc(label)}</span><h2>${esc(g.title)}</h2><p>${esc(g.intro)}</p></div>
    <div class="vg-doc-body"><article class="vg-paper vg-text">${body}${g.short ? '<p class="vg-note">Only the overview of this season is here for now.</p>' : ''}</article>
    <aside class="vg-toc"><div class="vg-toc-l">In this guide</div>${heads.map(h => `<button type="button" data-toc="${h.i}">${esc(h.label)}</button>`).join('')}</aside></div></div>`;
}

// ---------- calculators ----------
function viewCalc() {
  const sh = sheet();
  const isT = S.view === 'troops';
  const mode = isT ? CALC.troops.modes.find(m => m[0] === S.mode) : null;
  const buffName = isT ? mode[2] : CALC[S.view].buff;
  const items = isT ? null : CALC[S.view].groups[S.group[S.view]];
  const head = isT
    ? `<tr><th>Tier</th><th>Troop</th><th>Number of troops</th><th>Time for 1 troop</th><th></th></tr>`
    : `<tr><th>${S.view === 'building' ? 'Building' : 'Research'}</th><th>Level</th><th>Time shown in game</th><th></th></tr>`;
  const t = (r, i) => `<span class="vg-time">${['d', 'h', 'm', 's'].map(k => `<label><input inputmode="numeric" data-row="${i}" data-k="${k}" value="${esc(r[k] || '')}" aria-label="${k}"><i>${k}</i></label>`).join('')}</span>`;
  const rows = sh.rows.map((r, i) => isT
    ? `<tr><td data-l="Tier"><select data-row="${i}" data-k="tier">${TIERS.map((x, j) => `<option value="${j + 1}"${+r.tier === j + 1 ? ' selected' : ''}>T${j + 1} · ${x}</option>`).join('')}</select></td>
       <td data-l="Troop"><select data-row="${i}" data-k="type">${TROOPS.map(x => `<option${r.type === x ? ' selected' : ''}>${x}</option>`).join('')}</select></td>
       <td data-l="Troops"><input inputmode="numeric" data-row="${i}" data-k="count" value="${esc(r.count || '')}" placeholder="0"></td><td data-l="1 troop">${t(r, i)}</td>
       <td><button type="button" class="vg-x" data-del="${i}" aria-label="Remove line">×</button></td></tr>`
    : `<tr><td data-l="${S.view === 'building' ? 'Building' : 'Research'}"><select data-row="${i}" data-k="name">${items.map(x => `<option${r.name === x.n ? ' selected' : ''}>${esc(x.n)}</option>`).join('')}</select></td>
       <td data-l="Level"><input class="vg-lv" inputmode="numeric" data-row="${i}" data-k="lv" value="${esc(r.lv || '')}" placeholder="${(items.find(x => x.n === r.name) || items[0]).m > 1 ? '1–' + (items.find(x => x.n === r.name) || items[0]).m : '1'}"></td><td data-l="Time">${t(r, i)}</td>
       <td><button type="button" class="vg-x" data-del="${i}" aria-label="Remove line">×</button></td></tr>`).join('');
  const spd = (box, title) => `<div class="vg-spd"><h4>${title}</h4><div class="vg-spd-grid">${SPEEDUPS.map(([k]) => `<label><span>${k}</span><input inputmode="numeric" data-sp="${box}" data-k="${k}" value="${esc(sh[box][k] || '')}" placeholder="0"></label>`).join('')}</div></div>`;
  return `<div class="vg-paper vg-sheet">
    <div class="vg-sheet-head"><h3>${isT ? esc(mode[1]) : esc(S.group[S.view])}</h3><div class="vg-acts"><button type="button" class="vg-pill" data-add="1">+ Add line</button><button type="button" class="vg-pill" data-print="1">Print</button><button type="button" class="vg-pill red" data-reset="1">Reset</button></div></div>
    <p class="vg-hint">${isT ? 'Add a line for each tier you plan to ' + (S.mode === 'heal' ? 'heal' : S.mode === 'promote' ? 'promote' : 'train') + '. Type the time the game shows for one troop.' : 'Add a line for each upgrade. Type the time the game shows on the upgrade screen.'}</p>
    <div class="vg-scroll"><table class="vg-table"><thead>${head}</thead><tbody>${rows || `<tr><td colspan="${isT ? 5 : 4}" class="vg-empty">No lines yet. Press “+ Add line”.</td></tr>`}</tbody></table></div>
    <div class="vg-buffs"><label>${buffName} speed now (%)<input inputmode="decimal" data-buff="buff" value="${esc(sh.buff)}" placeholder="0"></label>
      <label>Extra buff coming (%)<input inputmode="decimal" data-buff="extra" value="${esc(sh.extra)}" placeholder="0"></label>
      <p class="vg-hint">The game time already counts your speed now. Add an extra buff (an event, a Kingdom Fortress stage, Worshipping Tyr) to see the new time.</p></div>
    <div class="vg-spds">${spd('spec', buffName + ' speedups')}${spd('gen', 'General speedups')}</div>
    <div class="vg-total" id="vg-total"></div></div>`;
}

function recalc() {
  const box = document.getElementById('vg-total');
  if (!box) return;
  const sh = sheet();
  const isT = S.view === 'troops';
  let base = 0, troops = 0;
  for (const r of sh.rows) {
    const t = secsOf(r);
    if (isT) { const c = num(r.count); base += t * c; troops += c; } else base += t;
  }
  const buff = num(sh.buff), extra = num(sh.extra);
  const actual = extra ? base * (100 + buff) / (100 + buff + extra) : base;
  const sum = o => SPEEDUPS.reduce((a, [k, s]) => a + num(o[k]) * s, 0);
  const spec = sum(sh.spec), gen = sum(sh.gen);
  const useSpec = Math.min(spec, actual), useGen = Math.min(gen, actual - useSpec);
  const left = actual - useSpec - useGen;
  box.innerHTML = `<dl class="vg-ledger">
    ${isT ? `<div><dt>Troops</dt><dd>${big(troops)}</dd></div>` : `<div><dt>Lines</dt><dd>${sh.rows.length}</dd></div>`}
    <div><dt>Time in game</dt><dd>${fmt(base)}</dd></div>
    ${extra ? `<div><dt>With +${extra}% extra</dt><dd>${fmt(actual)}</dd></div><div><dt>Time saved</dt><dd>${fmt(base - actual)}</dd></div>` : ''}
    <div><dt>${isT ? CALC.troops.modes.find(m => m[0] === S.mode)[2] : CALC[S.view].buff} speedups used</dt><dd>${fmt(useSpec)}</dd></div>
    <div><dt>General speedups used</dt><dd>${fmt(useGen)}</dd></div>
    <div class="vg-final ${actual === 0 ? '' : left > 0 ? 'short' : 'ok'}"><dt>Actual Time</dt><dd>${fmt(left)}</dd></div>
    ${left <= 0 && actual > 0 ? `<div><dt>Speedups left over</dt><dd>${fmt(spec + gen - actual)}</dd></div>` : ''}</dl>
    <p class="vg-hint">${actual === 0 ? (sh.rows.length ? 'Fill in the time to see the total.' : 'Add a line to start.') : left > 0 ? 'Your speedups are not enough. Actual Time is what still runs on the clock.' : 'Your speedups cover it. The type speedups are spent first, then general ones.'}</p>`;
}

// ---------- events ----------
function onClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (S.view === 'troops' && troopClick(d, S, save, draw)) return;
  if (d.go) { S.view = d.go; save(); draw(); document.getElementById('vg-app').scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
  if (d.mode) { S.mode = d.mode; save(); draw(); return; }
  if (d.group) { S.group[S.view] = d.group; S.sheets[S.view] = blankSheet(); save(); draw(); return; }
  if (d.plate) { S.open = S.open === d.plate ? '' : d.plate; save(); draw(); return; }
  if (d.guide) { S.guide = d.guide; save(); draw(); document.querySelector('.vg-doc')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
  if (d.toc) { document.getElementById('vg-h-' + d.toc)?.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
  if (d.add) {
    const sh = sheet();
    const last = sh.rows[sh.rows.length - 1];
    if (S.view === 'troops') sh.rows.push({ tier: last ? Math.min(10, +last.tier + 1) : 4, type: last?.type || 'Infantry' });
    else sh.rows.push({ name: CALC[S.view].groups[S.group[S.view]][0].n });
    save(); draw(); return;
  }
  if (d.del) { sheet().rows.splice(+d.del, 1); save(); draw(); return; }
  if (d.reset) { S.sheets[sheetKey()] = blankSheet(); save(); draw(); return; }
  if (d.print) { window.print(); }
}

function onInput(e) {
  const el = e.target;
  const d = el.dataset;
  if (S.view === 'troops') { troopInput(el, e, S, save, draw); return; }
  if (!('row' in d || 'sp' in d || 'buff' in d)) return;
  if (!el.isConnected) return;
  const sh = sheet();
  if ('row' in d) { if (!sh.rows[+d.row]) return; sh.rows[+d.row][d.k] = el.value; if (d.k === 'name' && e.type === 'change') { save(); draw(); return; } }
  else if ('sp' in d) sh[d.sp][d.k] = el.value;
  else sh[d.buff] = el.value;
  save();
  recalc();
}
