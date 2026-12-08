import { heroCodex, troopInfo } from './heroes-data.js';

// Tool Card page: four cards at the top, each opens its own panel below.
// Builder tools and deep data live on Viking Rise Singularity, a community site;
// we link to it with credit and write our own short notes here, never copies.

const VRS = 'https://vikingrisesingularity.com/';

const tabs = [
  { id: 'tools', rune: 'ᛏ', title: 'Tools', text: 'Builders that help you plan jewels, mounts and marches.' },
  { id: 'heroes', rune: 'ᛉ', title: 'Hero Codex', text: 'Top picks per troop and the best farming march.' },
  { id: 'guides', rune: 'ᚱ', title: 'Guides', text: 'Gear, mounts and jewels: what Kingdom 500 builds.' },
  { id: 'mechanics', rune: 'ᛗ', title: 'Mechanics', text: 'March roles, skill types and the buffs that matter.' }
];

const tools = [
  { title: 'Divine Jewel Builder', url: VRS + 'divine_jewel_builder.html', text: 'Try jewel combinations and see the combined effects before you spend materials.' },
  { title: 'Mount Skill Builder', url: VRS + 'mount_skill_builder.html', text: 'Mix mount skills and check what the combination gives your march.' },
  { title: 'March Builder', url: '', text: 'Plan a full march from heroes, gear and mounts. Not released yet on their site.' }
];

const library = [
  { title: 'Heroes', url: VRS + 'heroes.html' },
  { title: 'Skills', url: VRS + 'skills.html' },
  { title: 'Mounts', url: VRS + 'mounts.html' },
  { title: 'Equipment', url: VRS + 'gear.html' },
  { title: 'Jewels', url: VRS + 'jewels.html' },
  { title: 'Mechanics', url: VRS + 'mechanics.html' }
];

// Council guidance, kept short and in our own words. Edit freely.
const guides = [
  {
    title: 'Gear', rune: 'ᛟ',
    points: [
      'Basic gear is for gathering. Keep a set on your farm marches and never take it to war.',
      'Monster gear boosts hunting. Wear it when the kingdom clears monsters and bosses.',
      'Blessed gear is the battle set. Put your best materials here and build one troop type at a time.',
      'Match the gear to the troop type of the march lead, not to the secondary hero.'
    ],
    link: { label: 'Gear details', url: VRS + 'gear.html' }
  },
  {
    title: 'Mounts', rune: 'ᛖ',
    points: [
      'Pick mount skills that boost the troop type your march uses.',
      'Give your main war march the best mount first. Farm marches can wait.',
      'Plan the skill mix in the Mount Skill Builder before you reroll.'
    ],
    link: { label: 'Mount list', url: VRS + 'mounts.html' }
  },
  {
    title: 'Jewels', rune: 'ᛃ',
    points: [
      'Jewels add stats to a march, so match them to the march role: damage, tank or support.',
      'Test Divine Jewel combinations in the builder first, because materials are scarce.',
      'Ask the council in chat before a big jewel upgrade during KvK prep.'
    ],
    link: { label: 'Jewel details', url: VRS + 'jewels.html' }
  }
];

const mechanics = [
  { title: 'March roles', items: [
    ['Infantry', troopInfo.Infantry],
    ['Archer', troopInfo.Archer],
    ['Pikeman', troopInfo.Pikeman],
    ['Leader', troopInfo.Leader],
    ['Gatherer', troopInfo.Gatherer]
  ] },
  { title: 'Skill types', items: [
    ['Basic attack', 'Grows with every normal hit. Strong in long fights and with attack-speed buffs.'],
    ['Skill damage', 'Big bursts when rage fills. Pair with heroes that build rage faster.'],
    ['Counterattack', 'Hits back when the march is attacked. Best on marches that hold a line or a garrison.'],
    ['Support', 'Shields, heals and buffs. Keeps the main damage dealer alive longer.']
  ] },
  { title: 'Buffs and debuffs to watch', items: [
    ['Attack and damage up', 'Raises the damage your march deals. Stack them on the damage dealer.'],
    ['Defense and damage taken down', 'Lets the front line survive longer. Key for garrisons and rallies.'],
    ['Shields and healing', 'Absorb or recover losses during a fight, so fewer troops are wounded.'],
    ['Enemy debuffs', 'Lower the enemy’s attack or defense. One debuff hero in a rally helps everyone.']
  ] }
];

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const ext = (url, label, cls = 'btn-gold-sm') => `<a class="${cls}" href="${url}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;

function panelTools() {
  return `<div class="tc-grid">${tools.map(t => `<article class="feature-tile tc-tile">
      <h3>${t.title}</h3><p>${t.text}</p>
      ${t.url ? ext(t.url, 'Open tool') : '<span class="tc-soon">Coming soon</span>'}
    </article>`).join('')}</div>
    <h3 class="tc-subhead">Game library</h3>
    <div class="tc-links">${library.map(l => ext(l.url, l.title, 'btn-outline-sm')).join('')}</div>`;
}

function panelHeroes() {
  const troops = ['Infantry', 'Archer', 'Pikeman', 'Leader'];
  const rank = { S: 0, A: 1, B: 2, C: 3, '': 4 };
  const top = t => heroCodex.filter(h => h.t === t && h.tier).sort((a, b) => rank[a.tier] - rank[b.tier]);
  const gatherers = heroCodex.filter(h => h.t === 'Gatherer').sort((a, b) => rank[a.tier] - rank[b.tier]);
  const row = h => `<li><span class="codex-tier tier-${h.tier}">${h.tier}</span><span><strong>${esc(h.name)}</strong> <span class="tc-muted">${h.r}</span><br><span class="tc-muted">${esc(h.use)}</span></span></li>`;
  return `<div class="tc-grid">${troops.map(t => `<article class="feature-tile tc-tile"><h3>${t}</h3><ul class="tc-picks">${top(t).map(row).join('')}</ul></article>`).join('')}</div>
    <article class="feature-tile tc-tile tc-wide">
      <h3>Best farming march</h3>
      <p>Send gatherers out with basic gear and keep your war heroes home. Use your best legendary gatherers first (${gatherers.filter(h => h.r === 'Legendary').map(h => esc(h.name)).join(', ')}), then the epics (${gatherers.filter(h => h.r === 'Epic').map(h => esc(h.name)).join(', ')}). Swap out rare gatherers as soon as you can.</p>
    </article>
    <div class="tc-links">
      <button class="btn-gold-sm" type="button" onclick="navigateSPA('heroes')">Open full Hero Codex</button>
      ${ext(VRS + 'heroes.html', 'Hero seasons and skills', 'btn-outline-sm')}
    </div>`;
}

function panelGuides() {
  return `<div class="tc-grid">${guides.map(g => `<article class="feature-tile tc-tile">
      <span class="feature-rune" aria-hidden="true">${g.rune}</span><h3>${g.title}</h3>
      <ul class="tc-list">${g.points.map(p => `<li>${p}</li>`).join('')}</ul>
      ${ext(g.link.url, g.link.label, 'btn-outline-sm')}
    </article>`).join('')}</div>`;
}

function panelMechanics() {
  return `<div class="tc-grid">${mechanics.map(m => `<article class="feature-tile tc-tile">
      <h3>${m.title}</h3>
      <dl class="tc-dl">${m.items.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    </article>`).join('')}</div>
    <div class="tc-links">${ext(VRS + 'mechanics.html', 'More on mechanics', 'btn-outline-sm')}</div>`;
}

const panels = { tools: panelTools, heroes: panelHeroes, guides: panelGuides, mechanics: panelMechanics };

export function renderToolCard(backBtn) {
  return `<main class="main-content subpage-content"><div class="subpage-header">${backBtn}<h1 class="tc-title">TOOL CARD</h1><p class="section-subtitle">Tools, hero picks, guides and game mechanics for Kingdom 500. Pick a card to open it.</p></div>
    <section class="section tc-section">
      <div class="tc-tabs" role="tablist" aria-label="Tool Card sections">${tabs.map((t, i) => `<button type="button" role="tab" class="tc-tab${i === 0 ? ' on' : ''}" id="tc-tab-${t.id}" data-tab="${t.id}" aria-selected="${i === 0}" aria-controls="tc-panel">
        <span class="feature-rune" aria-hidden="true">${t.rune}</span><span class="tc-tab-title">${t.title}</span><span class="tc-tab-text">${t.text}</span>
      </button>`).join('')}</div>
      <div class="tc-panel" id="tc-panel" role="tabpanel" aria-labelledby="tc-tab-tools" tabindex="-1">${panelTools()}</div>
      <p class="tc-credit">Builders and the game library are by <a href="${VRS}" target="_blank" rel="noopener noreferrer">Viking Rise Singularity</a>, a community site. Notes on this page are from the Kingdom 500 council.</p>
    </section></main>`;
}

export function initToolCard() {
  const panel = document.getElementById('tc-panel');
  if (!panel) return;
  const show = (id, focus) => {
    document.querySelectorAll('.tc-tab').forEach(b => { const on = b.dataset.tab === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    panel.setAttribute('aria-labelledby', 'tc-tab-' + id);
    panel.innerHTML = panels[id]();
    sessionStorage.setItem('k500_tc_tab', id);
    if (focus && panel.getBoundingClientRect().top > innerHeight - 160) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  document.querySelectorAll('.tc-tab').forEach(b => b.addEventListener('click', () => show(b.dataset.tab, true)));
  const last = sessionStorage.getItem('k500_tc_tab');
  if (last && panels[last] && last !== 'tools') show(last, false);
}
