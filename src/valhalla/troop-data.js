// Per-troop numbers for the Troops calculator, one entry per tier (T1–T10).
// res = [food, lumber, stone, gold]; time in seconds, before any buffs.
//
// T1–T7 training cost and time come from Kingdom 500's own game (Chief's Hall 25, normal game buffs),
// given per 1,000 troops: food = lumber = stone; time as hours:minutes per 1,000.
//   T1 40K / gold 0 / 2:15   T2 65K / 0 / 4:31   T3 115K / 15K / 6:47   T4 165K / 20K / 9:00
//   T5 300K / 50K / 12:03    T6 400K / 150K / 14:50   T7 600K / 500K / 22:00
// T8–T10 are estimates that keep growing by 1.5x per tier, as T6 -> T7 does.
// Other "game" values, from the calculator screens Kingdom 500 shared:
//   - Might per troop, from the game: T1 1, T2 2, T3 4, T4 5, T5 7, T6 9, T7 13, T8 14, T9 16, T10 18.
//   - VR Points are 10 x Might.
//   - Healing one T7 costs 120 food, 120 lumber, 120 stone, 150 gold and 5 seconds.
// Everything else is an estimate. Members can correct any value on the page (Troop costs).

const per1000 = (res, gold, h, m) => ({ res: [res, res, res, gold].map(v => v / 1000), time: (h * 3600 + m * 60) / 1000 });
const T7 = per1000(600000, 500000, 22, 0);
const grow = (n, base) => ({ res: base.res.map(v => Math.round(v * 1.5 ** n)), time: +(base.time * 1.5 ** n).toFixed(1) });

export const TIER_COLORS = ['#6b6a6b', '#4f8a65', '#4f8a65', '#5574b8', '#7a64b2', '#9563a8', '#b38a2a', '#5a4a22', '#5a3420', '#4e2c1c'];
export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export const TRAIN = [
  { might: 1, ...per1000(40000, 0, 2, 15) },
  { might: 2, ...per1000(65000, 0, 4, 31) },
  { might: 4, ...per1000(115000, 15000, 6, 47) },
  { might: 5, ...per1000(165000, 20000, 9, 0) },
  { might: 7, ...per1000(300000, 50000, 12, 3) },
  { might: 9, ...per1000(400000, 150000, 14, 50) },
  { might: 13, ...T7 },
  { might: 14, ...grow(1, T7) },
  { might: 16, ...grow(2, T7) },
  { might: 18, ...grow(3, T7) }
];

// Healing: one troop, resources and seconds.
export const HEAL = [
  { res: [12, 12, 0, 0], time: 0.2 },
  { res: [15, 15, 11, 0], time: 0.4 },
  { res: [20, 20, 15, 0], time: 0.6 },
  { res: [25, 25, 19, 5], time: 1 },
  { res: [50, 50, 38, 19], time: 2 },
  { res: [84, 84, 63, 38], time: 3.3 },
  { res: [120, 120, 120, 150], time: 5 },
  { res: [180, 180, 180, 225], time: 7 },
  { res: [250, 250, 250, 312], time: 9 },
  { res: [350, 350, 350, 438], time: 12 }
];


