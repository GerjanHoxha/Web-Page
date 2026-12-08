// Per-troop numbers for the Troops calculator, one entry per tier (T1–T10).
// res = [food, lumber, stone, gold]; time in seconds, before any buffs.
//
// "game" values were read from the in-game / calculator screens Kingdom 500 shared:
//   - T7 might is 13 (7,000 T7 trained = +91,000 Might).
//   - VR Points are 10 x Might.
//   - Healing one T7 costs 120 food, 120 lumber, 120 stone, 150 gold and 5 seconds.
//   - Promoting T4 -> T6 costs 235 food, 235 lumber, 175 stone, 130 gold and 45 seconds per troop, +4 Might.
// Everything else is an estimate that fits those numbers. Members can correct any value
// on the page (Troop costs), and the change is kept in their browser.

export const TIER_COLORS = ['#6b6a6b', '#4f8a65', '#4f8a65', '#5574b8', '#7a64b2', '#9563a8', '#b38a2a', '#5a4a22', '#5a3420', '#4e2c1c'];
export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export const TRAIN = [
  { might: 1, res: [50, 50, 0, 0], time: 3 },
  { might: 2, res: [60, 60, 45, 0], time: 6 },
  { might: 3, res: [80, 80, 60, 0], time: 10 },
  { might: 4, res: [100, 100, 75, 20], time: 15 },
  { might: 6, res: [200, 200, 150, 75], time: 30 },
  { might: 8, res: [335, 335, 250, 150], time: 60 },
  { might: 13, res: [480, 480, 480, 600], time: 90 },
  { might: 18, res: [720, 720, 720, 900], time: 120 },
  { might: 24, res: [1000, 1000, 1000, 1250], time: 160 },
  { might: 32, res: [1400, 1400, 1400, 1750], time: 210 }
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

// Which numbers came straight from the game screens (the rest are estimates).
export const FROM_GAME = { train: { 6: ['might'] }, heal: { 6: ['res', 'time'] }, promote: '4-6' };
