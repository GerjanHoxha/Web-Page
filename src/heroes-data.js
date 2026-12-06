// Hero codex for Viking Rise, compiled from community guides (commander lists, tier lists and
// availability notes) and written in our own words. Tiers are community opinions, not game data.
// t = troop/class, r = rarity, tier = community tier (S/A/B/C) or '', get = how/when you get them.
const H = (name, t, r, get, tier = '', use = '') => ({ name, t, r, get, tier, use });

export const TROOPS = ['Infantry', 'Archer', 'Pikeman', 'Leader', 'Gatherer'];
export const TIERS = ['S', 'A', 'B', 'C'];

export const troopInfo = {
  Infantry: 'Front-line fighters with heavy health and armour. They soak damage so the rest of the march survives.',
  Archer: 'Ranged damage dealers. Strongest when a solid front line keeps enemies off them.',
  Pikeman: 'Melee control and area damage, good at holding a formation together and punishing attackers.',
  Leader: 'Universal commanders whose buffs work with any troop type. Great as a secondary in almost any march.',
  Gatherer: 'Economy heroes that speed up resource gathering and city growth. Keep them on the farms, not the front.'
};

export const heroCodex = [
  // Infantry
  H('Cecia', 'Infantry', 'Epic', 'Main story, from the start', 'A', 'A basic-attack infantry lead that holds up well in early PvP.'),
  H('Gregory', 'Infantry', 'Legendary', 'Story and Clan Shop shards, from the start'),
  H('Jens', 'Infantry', 'Legendary', 'Selectable legendary reward and Clan Shop shards; an SP version exists'),
  H('Bjorn', 'Infantry', 'Legendary', 'Vikings’ Reign, around the first KvK'),
  H('Hobert', 'Infantry', 'Legendary', 'Vikings’ Reign, around the first KvK'),
  H('Lagertha', 'Infantry', 'Legendary', 'Mid to late game'),
  H('Margit', 'Infantry', 'Legendary', 'Mid to late game'),
  H('Vali', 'Infantry', 'Legendary', 'Mid to late game'),
  H('Sephina', 'Infantry', 'Legendary', 'Mid to late game'),
  H('Sigrid', 'Infantry', 'Legendary', 'Mid to late game'),
  H('Greta', 'Infantry', 'Legendary', 'Mid to late game'),
  H('Olaf', 'Infantry', 'Legendary', 'Mid to late game, Lucky Roulette when featured'),
  H('Thorstein', 'Infantry', 'Legendary', 'Mid to late game'),
  H('Havarl', 'Infantry', 'Legendary', 'Late game'),
  H('Rollo', 'Infantry', 'Legendary', 'Collaboration event'),
  H('Harald Sigurdsson', 'Infantry', 'Legendary', 'Collaboration event'),
  // Archers
  H('Artur', 'Archer', 'Legendary', 'Vikings’ Reign and Hall of Valor pulls', 'S', 'A skill-damage archer and one of the strongest PvP damage dealers.'),
  H('Olena', 'Archer', 'Epic', 'Normal play, from the start', 'A', 'A skill-based archer that carries early ranged marches.'),
  H('Verdandi', 'Archer', 'Legendary', 'Vikings’ Reign and Hall of Valor pulls; an SP version exists'),
  H('Yulmi', 'Archer', 'Legendary', 'Mid to late game'),
  H('Leandra', 'Archer', 'Legendary', 'Mid to late game'),
  H('Alf', 'Archer', 'Legendary', 'Mid to late game'),
  H('Sasha', 'Archer', 'Legendary', 'Mid to late game'),
  H('Heidrun', 'Archer', 'Legendary', 'Mid to late game'),
  H('Charlton', 'Archer', 'Legendary', 'Mid to late game'),
  H('Gloa', 'Archer', 'Legendary', 'Mid to late game'),
  H('Dalen', 'Archer', 'Legendary', 'Mid to late game'),
  H('Eflreya', 'Archer', 'Legendary', 'Late game'),
  H('Freydis Eriksdotter', 'Archer', 'Legendary', 'Collaboration event'),
  H('Athelstan', 'Archer', 'Legendary', 'Collaboration event'),
  // Pikemen
  H('Laird', 'Pikeman', 'Legendary', 'Free from the start', 'S', 'A counterattack pikeman and a top PvP pick that every account can build.'),
  H('Wooder', 'Pikeman', 'Epic', 'Free from the start', 'A', 'A counterattack pikeman with shields; a sturdy early PvP option.'),
  H('Yvette', 'Pikeman', 'Legendary', 'First-purchase bonus and Prosperity chests'),
  H('Sigurd', 'Pikeman', 'Legendary', 'Selectable legendary reward and Clan Shop shards; an SP version exists'),
  H('Rosky', 'Pikeman', 'Legendary', 'Mid to late game'),
  H('Helgar', 'Pikeman', 'Legendary', 'Mid to late game'),
  H('Naya', 'Pikeman', 'Legendary', 'Mid to late game'),
  H('Rolfe', 'Pikeman', 'Legendary', 'Mid to late game'),
  H('Gunnar', 'Pikeman', 'Legendary', 'Mid to late game'),
  H('Hilda', 'Pikeman', 'Legendary', 'Mid to late game'),
  H('Signy', 'Pikeman', 'Legendary', 'Mid to late game'),
  H('Tiroti', 'Pikeman', 'Legendary', 'Mid to late game'),
  H('Galveig', 'Pikeman', 'Legendary', 'Late game'),
  H('Leif Eriksson', 'Pikeman', 'Legendary', 'Collaboration event'),
  H('Heahmund', 'Pikeman', 'Legendary', 'Collaboration event'),
  // Leaders
  H('Ragnar', 'Leader', 'Legendary', 'Prosperity chests', 'S', 'A support leader that shines in garrisons and also helps the economy.'),
  H('Ivana', 'Leader', 'Legendary', 'Sacred Crucible Glory Shop', 'S', 'A support leader useful both for gathering and in PvP.'),
  H('Ivor', 'Leader', 'Epic', 'Starter hero', 'A', 'A flexible skill leader that fits into any team.'),
  H('Leidolf', 'Leader', 'Epic', 'Leidolf in Hiding event', 'B', 'Best for PvE: hunting and clearing the map.'),
  H('Aethelflaed', 'Leader', 'Legendary', 'Event hero'),
  // Gatherers
  H('Varka', 'Gatherer', 'Legendary', 'Staging Post quests'),
  H('Sheila', 'Gatherer', 'Legendary', 'Clan Shop shards'),
  H('Snorri', 'Gatherer', 'Epic', 'Normal play', 'B', 'A solid gatherer for daily resource runs.'),
  H('Michaela', 'Gatherer', 'Epic', 'Normal play', 'B', 'A solid gatherer for daily resource runs.'),
  H('Lindy', 'Gatherer', 'Epic', 'Normal play', 'B', 'A gatherer that also gives ranged troops a boost.'),
  H('Erik', 'Gatherer', 'Epic', 'Normal play'),
  H('Durin', 'Gatherer', 'Epic', 'Mid to late game'),
  H('Eugen', 'Gatherer', 'Rare', 'Normal play', 'C', 'An early gatherer; swap out once you have epics.'),
  H('Sveinn', 'Gatherer', 'Rare', 'Normal play', 'C', 'An early gatherer; swap out once you have epics.'),
  H('Ulf', 'Gatherer', 'Rare', 'Normal play', 'C', 'An early gatherer; swap out once you have epics.'),
  H('Waltham', 'Gatherer', 'Rare', 'Normal play', 'C', 'An early gatherer with a little healing support.')
];
