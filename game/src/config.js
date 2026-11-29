// Emberworks Foundry — shared constants: world size, physics, palette.
export const W = 1280;
export const H = 720;
export const GROUND_Y = 648; // top of the foundry floor
export const DT = 1 / 60;
export const ITERATIONS = 4;
export const GRAVITY = 1500; // px / s^2
export const GRID = 20;

export const COL = {
  skyTop: '#2b1a4a',
  skyMid: '#7a2d4d',
  skyLow: '#e8642a',
  sun: '#ffb347',
  ground: '#3a2a22',
  groundTop: '#5c4033',
  wood: '#a9713d',
  woodDark: '#7d4f27',
  metal: '#8d99a8',
  metalDark: '#5b6673',
  iron: '#4a4f57',
  ball: '#e8642a',
  wheel: '#2f3542',
  rope: '#d8c49a',
  spring: '#7fd4c1',
  rocket: '#e8e8e8',
  balloon: '#ff5d73',
  bomb: '#22242a',
  magnetR: '#e03131',
  magnetB: '#1971c2',
  molten: '#ff9d00',
  spark: '#ffd166',
  smoke: '#8a7f78',
  ui: '#f5e6c8',
  accent: '#ffb347',
};

export const TOOLS = [
  { id: 'box', name: 'Box', key: '1' },
  { id: 'plank', name: 'Plank', key: '2' },
  { id: 'ball', name: 'Ball', key: '3' },
  { id: 'wheel', name: 'Wheel', key: '4' },
  { id: 'rope', name: 'Rope', key: '5' },
  { id: 'spring', name: 'Spring', key: '6' },
  { id: 'rocket', name: 'Rocket', key: '7' },
  { id: 'balloon', name: 'Balloon', key: '8' },
  { id: 'bomb', name: 'Bomb', key: '9' },
  { id: 'magnet', name: 'Magnet', key: '0' },
  { id: 'pin', name: 'Pin', key: 'p' },
  { id: 'grab', name: 'Grab', key: 'g' },
  { id: 'eraser', name: 'Eraser', key: 'e' },
];

// Seeded RNG (mulberry32) — deterministic scenes for screenshots.
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
