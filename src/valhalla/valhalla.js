import { guides, guideGroups } from './guides.js';
import './valhalla.css';
import { viewTroops, troopClick, troopInput } from './troops.js';
import { viewPlan, planClick, planInput } from './plan.js';
import { viewSpeedups, speedClick, speedInput } from './speedups.js';
import { initAccount, accountPill, accountBox, accountClick, accountSubmit, queueSave } from './account.js';

// Valhalla Guide page: a hub with four sections (Troops, Building, Research, Guides),
// laid out like valhallaguide.com: side menu, paper sheet in the middle, quick switch.
// Everything is shown here; nothing links out to another site.

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const SECTIONS = [
  { id: 'troops', rune: 'ᛏ', title: 'Troops', text: 'Train, heal and promote' },
  { id: 'building', rune: 'ᚺ', title: 'Building', text: 'Upgrade cost and time' },
  { id: 'research', rune: 'ᚨ', title: 'Research', text: 'Research cost and time' },
  { id: 'speedups', rune: 'ᛊ', title: 'My Speedups', text: 'Your bag, saved to your account' },
  { id: 'guides', rune: 'ᚱ', title: 'Guides', text: 'How the game works' }
];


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

const CALC = {
  troops: { modes: [['train', 'Train Troops'], ['heal', 'Heal Troops'], ['promote', 'Promote Troops']] },
  building: { groups: BUILDINGS },
  research: { groups: RESEARCH }
};

// ---------- state (kept in this browser) ----------
const KEY = 'k500_vg_state';
let S = load();
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.sheets) return s; } catch {}
  return { view: 'home', mode: 'train', group: { building: 'City Building', research: 'Basic Internal Affairs' }, guide: 'beginner', open: 'basic', sheets: {} };
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} queueSave(); };
const saveLocal = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };

// Opens a sheet of the guide, e.g. from the player name in the top bar.
export function setValhallaView(view) {
  S.view = view;
  saveLocal();
  draw();
}

// ---------- shell ----------
let accountWired = false;
export function renderValhalla(backBtn) {
  return `<main class="main-content subpage-content vg-page"><div class="subpage-header">${backBtn}<h1 class="tc-title">VALHALLA GUIDE</h1><p class="section-subtitle">Viking Rise calculators and guides for Kingdom 500. Work it out on paper before you spend a single speedup.</p></div>
    <section class="section vg-section"><div class="vg-app" id="vg-app"></div></section></main>`;
}

export function initValhalla() {
  const app = document.getElementById('vg-app');
  if (!app) return;
  draw();
  if (!accountWired) {
    accountWired = true;
    initAccount({
      get: () => S,
      set: next => { const base = load(); S = { ...base, ...next, group: { ...base.group, ...(next.group || {}) }, sheets: next.sheets || {} }; saveLocal(); },
      redraw: () => { if (document.getElementById('vg-app')) draw(); }
    });
  }
  app.addEventListener('submit', e => { if (e.target.dataset.acctform) { e.preventDefault(); accountSubmit(e.target); } });
  app.addEventListener('click', onClick);
  app.addEventListener('input', onInput);
  app.addEventListener('change', onInput);
}

function draw() {
  const app = document.getElementById('vg-app');
  if (!app) return;
  const sec = SECTIONS.find(s => s.id === S.view);
  app.innerHTML = `<header class="vg-top"><span class="vg-brush">${sec ? sec.title : 'Valhalla Guide'}</span><span class="vg-top-r">${accountPill()}${S.view === 'home' ? '' : '<button type="button" class="vg-pill" data-go="home">Hub</button>'}</span></header>
    ${S.view === 'home' ? viewHome() : `<div class="vg-body"><aside class="vg-side">${side()}${quick()}</aside><div class="vg-main">${S.view === 'guides' ? viewGuide() : S.view === 'speedups' ? viewSpeedups(S, accountBox()) : S.view === 'troops' ? viewTroops(S, save) : viewPlan(S, CALC[S.view].groups)}</div></div>`}`;
}

function viewHome() {
  return `<div class="vg-hub"><p class="vg-hub-lead">Pick a sheet. Every calculator runs here on the page. Sign in and your speedups and plans are saved to your account.</p>
    <div class="vg-entries">${SECTIONS.map(s => `<button type="button" class="vg-entry" data-go="${s.id}"><span class="feature-rune" aria-hidden="true">${s.rune}</span><span class="vg-entry-t">${s.title}</span><span class="vg-entry-x">${s.text}</span></button>`).join('')}</div></div>`;
}

function quick() {
  return `<div class="vg-quick"><span>Quick switch</span><div>${SECTIONS.map(s => `<button type="button" class="vg-key${s.id === S.view ? ' on' : ''}" data-go="${s.id}" aria-label="${s.title}" title="${s.title}"><span>${s.rune}</span></button>`).join('')}</div></div>`;
}

function side() {
  if (S.view === 'troops') return `<nav class="vg-groups">${CALC.troops.modes.map(([id, label]) => `<button type="button" class="vg-group${S.mode === id ? ' on' : ''}" data-mode="${id}"><span class="vg-ico" aria-hidden="true">${{ train: '⚔', heal: '✚', promote: '⌃' }[id]}</span>${label}</button>`).join('')}</nav>`;
  if (S.view === 'speedups') return `<nav class="vg-groups"><p class="vg-side-l">Check a plan with your speedups</p>${SECTIONS.filter(s => ['troops', 'building', 'research'].includes(s.id)).map(s => `<button type="button" class="vg-group" data-go="${s.id}"><span class="vg-ico" aria-hidden="true">${s.rune}</span>${s.title}</button>`).join('')}</nav>`;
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

// ---------- events ----------
function onClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.acct) { accountClick(d); return; }
  if (S.view === 'speedups' && speedClick(d, S, save, draw)) return;
  if (S.view === 'troops' && troopClick(d, S, save, draw)) return;
  if ((S.view === 'building' || S.view === 'research') && planClick(d, S, save, draw)) return;
  if (d.go) { S.view = d.go; save(); draw(); document.getElementById('vg-app').scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
  if (d.mode) { S.mode = d.mode; save(); draw(); return; }
  if (d.group) { S.group[S.view] = d.group; if (S.plan?.[S.view]) S.plan[S.view].sel = null; save(); draw(); return; }
  if (d.plate) { S.open = S.open === d.plate ? '' : d.plate; save(); draw(); return; }
  if (d.guide) { S.guide = d.guide; save(); draw(); document.querySelector('.vg-doc')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
  if (d.toc) { document.getElementById('vg-h-' + d.toc)?.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
}

function onInput(e) {
  const el = e.target;
  const d = el.dataset;
  if (S.view === 'speedups') { speedInput(el, S, save); return; }
  if (S.view === 'troops') { troopInput(el, e, S, save, draw); return; }
  if (S.view === 'building' || S.view === 'research') planInput(el, e, S, save, CALC[S.view].groups);
}
