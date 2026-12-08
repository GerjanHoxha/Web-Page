import { heroes, skills, mechanics, jewels, gear, mounts } from './singularity-data.js';

// Tool Card page: four cards at the top, each opens its own panel below.
// All data lives in singularity-data.js and is shown on this page; nothing links out.

const tabs = [
  { id: 'tools', rune: 'ᛏ', title: 'Tools', text: 'Mount skill and jewel builders to plan your march.' },
  { id: 'heroes', rune: 'ᛉ', title: 'Hero Codex', text: `${heroes.length} heroes with skills, traits and seasons.` },
  { id: 'guides', rune: 'ᚱ', title: 'Guides', text: 'Every gear piece, mount skill and jewel.' },
  { id: 'mechanics', rune: 'ᛗ', title: 'Mechanics', text: `${mechanics.length} effects and ${skills.length} skill cards explained.` }
];

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const seasonOf = s => {
  const v = String(s || '').toLowerCase();
  if (v.startsWith('warring')) return 'Warring Kingdom';
  if (v === 'event') return 'Event';
  if (v.startsWith('sx') || v.includes('season x')) return 'Season X';
  const m = v.match(/(?:season |s)(\d)/);
  return m ? 'Season ' + m[1] : (s || '');
};
const SEASONS = ['Warring Kingdom', 'Season 1', 'Season 2', 'Season 3', 'Season X', 'Event'];
const HERO_TROOPS = ['Infantry', 'Archer', 'Pikeman', 'Leader'];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const chip = (group, v, label = v, on = v === '') => `<button type="button" class="codex-chip${on ? ' on' : ''}" data-group="${group}" data-v="${esc(v)}">${esc(label)}</button>`;

// ---------- Tools ----------
const mountGroups = Object.keys(mounts);
function mountSlot(group, slot) {
  const m = mounts[group];
  if (m.troop !== 'All') return m[slot].map(([n, e]) => ({ n, e, type: m.type, crit: m.crit }));
  // Skeleton mounts reuse skills from the other three families.
  return m[slot].map(n => {
    for (const g of mountGroups) {
      const hit = mounts[g].troop !== 'All' && mounts[g][slot].find(([k]) => k === n);
      if (hit) return { n, e: hit[1], type: mounts[g].type, crit: mounts[g].crit };
    }
    return { n, e: '', type: '', crit: '' };
  });
}

function panelTools() {
  return `<div class="tc-grid tc-grid-2">
    <article class="feature-tile tc-tile" id="tc-mount-builder">
      <h3>Mount Skill Builder</h3>
      <p class="tc-muted">Pick a mount family, then one skill for each slot to see what the mount gives your march.</p>
      <label class="tc-field">Mount family<select id="mb-group">${mountGroups.map(g => `<option value="${g}">${g} (${mounts[g].troop})</option>`).join('')}</select></label>
      <label class="tc-field">Slot 1 skill<select id="mb-s1"></select></label>
      <label class="tc-field">Slot 2 skill<select id="mb-s2"></select></label>
      <div class="tc-result" id="mb-out" aria-live="polite"></div>
    </article>
    <article class="feature-tile tc-tile" id="tc-jewel-builder">
      <h3>Jewel Builder</h3>
      <p class="tc-muted">Choose your march's troop type to see which jewels fit, and what each one does.</p>
      <label class="tc-field">Your march<select id="jb-troop"><option value="Infantry">Infantry</option><option value="Archer">Archer</option><option value="Pikemen">Pikeman</option></select></label>
      <div class="tc-result" id="jb-out" aria-live="polite"></div>
    </article>
  </div>`;
}

function initTools() {
  const g = document.getElementById('mb-group'), s1 = document.getElementById('mb-s1'), s2 = document.getElementById('mb-s2');
  const draw = () => {
    const a = mountSlot(g.value, 's1')[s1.value], b = mountSlot(g.value, 's2')[s2.value];
    const troop = mounts[g.value].troop;
    document.getElementById('mb-out').innerHTML = `
      <p><strong>${esc(a.n)}</strong> <span class="tc-badge">${esc(a.type)} · slot 1 · +2% ${esc(a.crit)}</span><br>${esc(a.e)}</p>
      <p><strong>${esc(b.n)}</strong> <span class="tc-badge">${esc(b.type)} · slot 2 · +3% ${esc(b.crit)}</span><br>${esc(b.e)}</p>
      <p class="tc-muted">${a.crit === b.crit ? `Together: +5% ${esc(a.crit)}.` : `Crit bonus: +2% ${esc(a.crit)} and +3% ${esc(b.crit)}.`} Best for ${troop === 'All' ? 'any troop type' : esc(troop)} marches.</p>`;
  };
  const fill = () => {
    s1.innerHTML = mountSlot(g.value, 's1').map((k, i) => `<option value="${i}">${esc(k.n)}</option>`).join('');
    s2.innerHTML = mountSlot(g.value, 's2').map((k, i) => `<option value="${i}">${esc(k.n)}</option>`).join('');
    draw();
  };
  g.addEventListener('change', fill); s1.addEventListener('change', draw); s2.addEventListener('change', draw);
  fill();
  const t = document.getElementById('jb-troop');
  const drawJ = () => {
    const card = j => `<p><strong>${esc(j.name)}</strong> <span class="tc-badge">${esc(j.type)}${j.cond ? ' · ' + esc(j.cond) : ''}</span><br>${esc(j.effects)}</p>`;
    document.getElementById('jb-out').innerHTML = `<h4 class="tc-mini">Combat jewel</h4>${jewels.filter(j => j.troop === t.value).map(card).join('')}
      <h4 class="tc-mini">Utility jewels (any troop)</h4>${jewels.filter(j => j.troop === 'All').map(card).join('')}`;
  };
  t.addEventListener('change', drawJ); drawJ();
}

// ---------- Hero Codex ----------
function heroCard(h) {
  return `<details class="tc-hero">
    <summary><span class="codex-mono" aria-hidden="true">${esc(h.n.charAt(0))}</span><span class="tc-hero-head"><strong>${esc(h.n)}</strong><span class="tc-muted">${esc(h.t)} · ${esc(seasonOf(h.s))}</span></span></summary>
    <div class="tc-hero-body">
      <p class="tc-muted">${esc(h.o)}${h.tags?.length ? ' · ' + h.tags.map(esc).join(', ') : ''}</p>
      ${h.sk.map(k => `<p><strong>${esc(k.n)}</strong> <span class="tc-badge">${esc(k.ty)}</span><br>${esc(k.d)}</p>`).join('')}
      <p><strong>Traits:</strong> ${h.tr.map(esc).join(', ')}</p>
    </div>
  </details>`;
}

function panelHeroes() {
  return `<div class="codex-filters">
      <label class="sr-only" for="tc-hero-q">Search heroes</label>
      <input id="tc-hero-q" type="search" placeholder="Search a hero or skill…" maxlength="30">
      <div class="codex-chips" role="group" aria-label="Troop type">${chip('t', '', 'All troops')}${HERO_TROOPS.map(t => chip('t', t)).join('')}</div>
      <div class="codex-chips" role="group" aria-label="Season">${chip('s', '', 'All seasons')}${SEASONS.map(s => chip('s', s)).join('')}</div>
    </div>
    <p class="codex-count" id="tc-hero-count" aria-live="polite"></p>
    <div class="tc-hero-grid" id="tc-hero-grid"></div>`;
}

function initHeroes() {
  const st = { t: '', s: '', q: '' };
  const draw = () => {
    const list = heroes.filter(h => (!st.t || h.t === st.t) && (!st.s || seasonOf(h.s) === st.s)
      && (!st.q || (h.n + ' ' + h.sk.map(k => k.n).join(' ')).toLowerCase().includes(st.q)));
    document.getElementById('tc-hero-count').textContent = `${list.length} hero${list.length === 1 ? '' : 'es'}`;
    document.getElementById('tc-hero-grid').innerHTML = list.map(heroCard).join('') || '<p class="codex-empty">No heroes match these filters.</p>';
  };
  bindChips(st, draw);
  document.getElementById('tc-hero-q').addEventListener('input', e => { st.q = e.target.value.trim().toLowerCase(); draw(); });
  draw();
}

// ---------- Guides ----------
const guideViews = ['Gear', 'Mounts', 'Jewels'];
function panelGuides() {
  return `<div class="codex-chips tc-subtabs" role="group" aria-label="Guide">${guideViews.map((v, i) => chip('g', v, v, i === 0)).join('')}</div>
    <div id="tc-guide"></div>`;
}

function gearView() {
  const cats = [['basic', 'Basic gear', 'For gathering: boosts gathering speed and load.'], ['monster', 'Monster gear', 'Troop-specific stats with march speed.'], ['blessed', 'Blessed gear', 'The top battle sets, with extra stats at Epic and Legendary.']];
  return `<p class="tc-muted tc-center">Stat ranges run from Common to Legendary (in %).</p>` + cats.map(([c, title, note]) => `<h3 class="tc-subhead">${title}</h3><p class="tc-muted tc-center">${note}</p>
    <div class="table-container"><table class="roster-table tc-table"><thead><tr><th>Piece</th><th>Slot</th><th>Troop</th><th>Bonuses</th></tr></thead><tbody>
    ${gear.filter(g => g[1] === c).map(([n, , t, slot, b]) => `<tr><td><strong>${esc(n)}</strong></td><td>${esc(slot)}</td><td>${esc(t || 'Any')}</td><td>${esc(b)}</td></tr>`).join('')}
    </tbody></table></div>`).join('');
}

function mountsView() {
  return `<p class="tc-muted tc-center">Each mount family has two skill slots. Slot 1 gives +2% crit, slot 2 gives +3%. Skeleton mounts mix skills from the other families.</p>
    <div class="tc-grid">${mountGroups.map(g => {
      const m = mounts[g];
      const list = slot => mountSlot(g, slot).map(k => `<li><strong>${esc(k.n)}</strong>${k.e ? ` <span class="tc-muted">${esc(k.e)}</span>` : ''}</li>`).join('');
      return `<article class="feature-tile tc-tile"><h3>${g}</h3><p><span class="tc-badge">${esc(m.troop === 'All' ? 'All troops' : m.troop)} · ${esc(m.type)}</span></p>
        <details><summary class="tc-sum">Slot 1 skills (${m.s1.length})</summary><ul class="tc-list">${list('s1')}</ul></details>
        <details><summary class="tc-sum">Slot 2 skills (${m.s2.length})</summary><ul class="tc-list">${list('s2')}</ul></details></article>`;
    }).join('')}</div>`;
}

function jewelsView() {
  return `<div class="tc-grid">${jewels.map(j => `<article class="feature-tile tc-tile"><h3>${esc(j.name)}</h3>
    <p><span class="tc-badge">${esc(j.type)} · ${esc(j.troop === 'All' ? 'All troops' : j.troop)}</span></p>
    ${j.cond ? `<p class="tc-muted">Triggers on: ${esc(j.cond)}</p>` : ''}<p>${esc(j.effects)}</p></article>`).join('')}</div>`;
}

function initGuides() {
  const st = { g: 'Gear' };
  const views = { Gear: gearView, Mounts: mountsView, Jewels: jewelsView };
  const draw = () => { document.getElementById('tc-guide').innerHTML = views[st.g](); };
  bindChips(st, draw);
  draw();
}

// ---------- Mechanics ----------
const mechTypes = [['dot', 'Damage over time'], ['control', 'Control'], ['debuff', 'Debuffs'], ['buff', 'Buffs'], ['defense', 'Defense'], ['recovery', 'Recovery'], ['utility', 'Utility'], ['resource', 'Resource'], ['mechanic', 'Mechanics'], ['position', 'Position'], ['damage', 'Damage']];

function panelMechanics() {
  const groups = mechTypes.map(([k, label]) => [label, mechanics.filter(m => m.ty === k)]).filter(([, l]) => l.length);
  return `<h3 class="tc-subhead">Effects</h3>
    <div class="tc-grid">${groups.map(([label, list]) => `<article class="feature-tile tc-tile"><h3>${label}</h3>
      <dl class="tc-dl">${list.map(m => `<dt>${esc(m.n)}</dt><dd>${esc(m.d)}</dd>`).join('')}</dl></article>`).join('')}</div>
    <h3 class="tc-subhead">Skill cards</h3>
    <div class="codex-filters">
      <label class="sr-only" for="tc-skill-q">Search skills</label>
      <input id="tc-skill-q" type="search" placeholder="Search a skill or effect…" maxlength="30">
      <div class="codex-chips" role="group" aria-label="Skill type">${chip('ty', '', 'All types')}${['command', 'cooperation', 'counterattack', 'passive'].map(t => chip('ty', t, cap(t))).join('')}</div>
      <div class="codex-chips" role="group" aria-label="Rarity">${chip('r', '', 'Any rarity')}${chip('r', 'legendary', 'Legendary')}${chip('r', 'epic', 'Epic')}</div>
    </div>
    <p class="codex-count" id="tc-skill-count" aria-live="polite"></p>
    <div class="table-container"><table class="roster-table tc-table"><thead><tr><th>Skill</th><th>Type</th><th>Season</th><th>Effect</th></tr></thead><tbody id="tc-skill-rows"></tbody></table></div>`;
}

function initMechanics() {
  const st = { ty: '', r: '', q: '' };
  const draw = () => {
    const list = skills.filter(s => (!st.ty || s.ty === st.ty) && (!st.r || s.r === st.r) && (!st.q || (s.n + ' ' + s.d).toLowerCase().includes(st.q)));
    document.getElementById('tc-skill-count').textContent = `${list.length} skill${list.length === 1 ? '' : 's'}`;
    document.getElementById('tc-skill-rows').innerHTML = list.map(s => `<tr><td><strong class="${s.r === 'legendary' ? 'tc-leg' : 'tc-epic'}">${esc(s.n)}</strong></td><td>${cap(s.ty)}</td><td>${esc(seasonOf(s.s))}</td><td>${esc(s.d)}</td></tr>`).join('')
      || '<tr><td colspan="4">No skills match these filters.</td></tr>';
  };
  bindChips(st, draw);
  document.getElementById('tc-skill-q').addEventListener('input', e => { st.q = e.target.value.trim().toLowerCase(); draw(); });
  draw();
}

// ---------- Shell ----------
function bindChips(state, draw) {
  document.querySelectorAll('#tc-panel .codex-chip').forEach(btn => btn.addEventListener('click', () => {
    if (!(btn.dataset.group in state)) return;
    document.querySelectorAll(`#tc-panel .codex-chip[data-group="${btn.dataset.group}"]`).forEach(b => b.classList.toggle('on', b === btn));
    state[btn.dataset.group] = btn.dataset.v;
    draw();
  }));
}

const panels = {
  tools: [panelTools, initTools],
  heroes: [panelHeroes, initHeroes],
  guides: [panelGuides, initGuides],
  mechanics: [panelMechanics, initMechanics]
};

export function renderToolCard(backBtn) {
  return `<main class="main-content subpage-content"><div class="subpage-header">${backBtn}<h1 class="tc-title">TOOL CARD</h1><p class="section-subtitle">Tools, heroes, guides and game mechanics for Kingdom 500. Pick a card to open it.</p></div>
    <section class="section tc-section">
      <div class="tc-tabs" role="tablist" aria-label="Tool Card sections">${tabs.map((t, i) => `<button type="button" role="tab" class="tc-tab${i === 0 ? ' on' : ''}" id="tc-tab-${t.id}" data-tab="${t.id}" aria-selected="${i === 0}" aria-controls="tc-panel">
        <span class="feature-rune" aria-hidden="true">${t.rune}</span><span class="tc-tab-title">${t.title}</span><span class="tc-tab-text">${t.text}</span>
      </button>`).join('')}</div>
      <div class="tc-panel" id="tc-panel" role="tabpanel" aria-labelledby="tc-tab-tools" tabindex="-1"></div>
      <p class="tc-credit">Game data from Viking Rise Singularity.</p>
    </section></main>`;
}

export function initToolCard() {
  const panel = document.getElementById('tc-panel');
  if (!panel) return;
  const show = (id, focus) => {
    document.querySelectorAll('.tc-tab').forEach(b => { const on = b.dataset.tab === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    panel.setAttribute('aria-labelledby', 'tc-tab-' + id);
    panel.innerHTML = panels[id][0]();
    panels[id][1]();
    try { sessionStorage.setItem('k500_tc_tab', id); } catch {}
    if (focus && panel.getBoundingClientRect().top > innerHeight - 160) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  document.querySelectorAll('.tc-tab').forEach(b => b.addEventListener('click', () => show(b.dataset.tab, true)));
  let last = 'tools';
  try { last = sessionStorage.getItem('k500_tc_tab') || 'tools'; } catch {}
  show(panels[last] ? last : 'tools', false);
}
