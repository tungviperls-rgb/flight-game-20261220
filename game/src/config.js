// Ember Skies — shared constants, palette and mission definitions.
// One job: every number the rest of the game tunes itself by lives here.

export const VIEW = { width: 1280, height: 720, fovDeg: 68 };

export const WORLD = {
  size: 6800,            // island span in metres, centred on the origin
  grid: 84,              // heightfield vertices per side
  seaLevel: 0,
  ceiling: 1500,
  sunAzimuth: -1.92,     // radians, low in the west for golden hour
  sunElevation: 0.16,
};

export const RUNWAY = {
  x: -420, z: 1150,      // threshold centre, south-west coast
  heading: Math.PI / 2,  // strip runs east (runway 09)
  length: 620, width: 46,
  elevation: 14,
};

export const PLANE = {
  maxSpeed: 92,          // m/s, about 179 kt
  stallSpeed: 24,
  cruiseThrottle: 0.62,
  rollRate: 1.9,         // rad/s at full deflection
  pitchRate: 0.85,
  turnFromBank: 0.62,    // heading change per radian of bank
  fuelBurn: 0.011,       // fraction of tank per second at full throttle
};

export const PALETTE = {
  skyTop: '#2b3a67', skyMid: '#7e5a8c', skyLow: '#e8804f', horizon: '#ffb877',
  seaDeep: '#173f5f', seaShallow: '#2e7d8c', foam: '#eaf6f2',
  sand: '#e8cf9a', grass: '#4c9440', meadow: '#7ab54e', forest: '#2a6338',
  rock: '#7a6a5e', snow: '#f4f1ea', fog: '#f2a56b',
  hud: '#aef2c8', hudDim: 'rgba(174,242,200,0.55)', amber: '#ffc857',
  danger: '#ff5d5d', gold: '#ffd166', teal: '#3ee6c4',
};

// Three sorties over the same island. Rings are [x, altitude, z] in metres;
// the last objective of every sortie is a landing on runway 09.
export const MISSIONS = [
  {
    id: 'ring-run',
    name: 'Golden Hour Ring Run',
    brief: 'Thread 8 glowing rings around Ember Island, then land on runway 09.',
    fuel: 1.0, timeBonus: 900,
    start: { x: -1500, y: 330, z: 1500, heading: 1.15, speed: 58 },
    rings: [
      [-620, 300, 820], [180, 360, 260], [980, 300, -320], [1420, 430, -1080],
      [760, 520, -1680], [-240, 460, -1420], [-1180, 380, -760], [-1420, 300, 180],
    ],
  },
  {
    id: 'mail-run',
    name: 'Island Mail Run',
    brief: 'Low rings over the harbour, the lighthouse and the hill town. Mind the terrain.',
    fuel: 0.8, timeBonus: 700,
    start: { x: -1900, y: 240, z: 900, heading: 1.35, speed: 52 },
    rings: [
      [-980, 150, 1080], [-180, 120, 1420], [720, 170, 1180],
      [1280, 260, 420], [520, 340, -520], [-520, 300, -980],
    ],
  },
  {
    id: 'last-light',
    name: 'Last Light Landing',
    brief: 'Far out over the sea with a quarter tank. Reach the island and land before dark.',
    fuel: 0.34, timeBonus: 1100,
    start: { x: -2900, y: 520, z: 2300, heading: 0.72, speed: 66 },
    rings: [[-1700, 420, 1560], [-900, 300, 1180]],
  },
];

export const GRADES = [
  { min: 5200, label: 'S — Ember Ace' },
  { min: 4200, label: 'A — Golden Pilot' },
  { min: 3200, label: 'B — Steady Hand' },
  { min: 2000, label: 'C — Still Flying' },
  { min: 0, label: 'D — The Island Wins' },
];

export function gradeFor(score) {
  return GRADES.find((g) => score >= g.min).label;
}

// Deterministic RNG so the island, trees and clouds are identical every run.
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const headingDeg = (rad) => ((rad * 180) / Math.PI % 360 + 360) % 360;
export const toKnots = (ms) => ms * 1.94384;
export const toFeet = (m) => m * 3.28084;
