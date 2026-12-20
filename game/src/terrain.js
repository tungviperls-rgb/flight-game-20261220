// Ember Island: a seeded heightfield with a flattened runway bench,
// plus every prop that stands on it — pines, harbour houses, a lighthouse,
// wind turbines and boats. Pure data; render3d.js draws it.

import { WORLD, RUNWAY, PALETTE, makeRng, clamp, lerp } from './config.js';

const N = WORLD.grid;
const STEP = WORLD.size / (N - 1);
const HALF = WORLD.size / 2;

// Smooth value noise from a hashed lattice, a few octaves deep.
function lattice(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = (h * 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
function noise(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  return lerp(
    lerp(lattice(ix, iz), lattice(ix + 1, iz), sx),
    lerp(lattice(ix, iz + 1), lattice(ix + 1, iz + 1), sx), sz);
}

// Analytic island height before the runway bench is carved in.
export function islandHeight(x, z) {
  const d = Math.hypot(x, z) / HALF;
  const falloff = clamp(1.18 - d * d * 1.25, 0, 1);
  let h = -26 + falloff * 120;
  h += (noise(x, z, 1500) - 0.42) * 340 * falloff;          // broad massif
  h += (noise(x + 900, z - 400, 620) - 0.5) * 150 * falloff; // ridges
  h += (noise(x - 300, z + 700, 240) - 0.5) * 46 * falloff;  // detail
  // Ember Peak, the snow-capped cone north-east of centre.
  const peak = Math.hypot(x - 780, z + 980);
  h += Math.max(0, 1 - peak / 1150) ** 2 * 520;
  // A sheltered bay bites into the south coast for the harbour.
  const bay = Math.hypot(x - 260, z - 2050);
  h -= Math.max(0, 1 - bay / 900) ** 2 * 90;
  return h;
}

// Distance from a point to the runway centreline segment.
function runwayDistance(x, z) {
  const dx = Math.sin(RUNWAY.heading), dz = -Math.cos(RUNWAY.heading);
  const px = x - RUNWAY.x, pz = z - RUNWAY.z;
  const along = clamp(px * dx + pz * dz, -60, RUNWAY.length + 60);
  return Math.hypot(px - dx * along, pz - dz * along);
}

export function groundHeight(x, z) {
  let h = islandHeight(x, z);
  const rd = runwayDistance(x, z);
  if (rd < 260) { // bench the airfield flat, feathered at the edges
    const t = clamp((rd - 70) / 190, 0, 1);
    h = lerp(RUNWAY.elevation, h, t * t * (3 - 2 * t));
  }
  return h;
}

// Vertex colour by altitude and slope, precomputed once.
function vertexColour(h, slope, jitter) {
  const mix = (a, b, t) => {
    const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
    const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
    return pa.map((v, i) => Math.round(lerp(v, pb[i], clamp(t, 0, 1))));
  };
  let c;
  if (h < 1.5) c = mix(PALETTE.seaDeep, PALETTE.sand, clamp((h + 9) / 10.5, 0, 1) ** 1.6);
  else if (h < 9) c = mix(PALETTE.sand, PALETTE.meadow, (h - 1.5) / 7.5);
  else if (h < 130) c = mix(PALETTE.meadow, PALETTE.grass, (h - 9) / 121);
  else if (h < 300) c = mix(PALETTE.grass, PALETTE.forest, (h - 130) / 170);
  else if (h < 470) c = mix(PALETTE.forest, PALETTE.rock, (h - 300) / 170);
  else c = mix(PALETTE.rock, PALETTE.snow, (h - 470) / 130);
  if (slope > 0.55 && h > 20) c = mix('#7a6a5e', '#5d5049', clamp((slope - 0.55), 0, 1));
  const j = 0.965 + jitter * 0.07;
  return c.map((v) => Math.round(clamp(v * j, 0, 255)));
}

export function buildIsland() {
  const heights = new Float32Array(N * N);
  const colours = new Array(N * N);
  const rng = makeRng(20261220);
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      const x = -HALF + ix * STEP, z = -HALF + iz * STEP;
      heights[iz * N + ix] = groundHeight(x, z);
    }
  }
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      const h = heights[iz * N + ix];
      const hx = heights[iz * N + Math.min(ix + 1, N - 1)] - h;
      const hz = heights[Math.min(iz + 1, N - 1) * N + ix] - h;
      const slope = Math.hypot(hx, hz) / STEP;
      colours[iz * N + ix] = vertexColour(h, slope, rng());
    }
  }
  return { heights, colours, n: N, step: STEP, half: HALF };
}

// Bilinear height from the built grid (matches what is drawn).
export function heightAt(island, x, z) {
  const gx = clamp((x + island.half) / island.step, 0, island.n - 1.001);
  const gz = clamp((z + island.half) / island.step, 0, island.n - 1.001);
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const h = island.heights, n = island.n;
  return lerp(
    lerp(h[iz * n + ix], h[iz * n + ix + 1], fx),
    lerp(h[(iz + 1) * n + ix], h[(iz + 1) * n + ix + 1], fx), fz);
}

// ---- props ---------------------------------------------------------------

export function scatterProps(island) {
  const rng = makeRng(77123);
  const trees = [], houses = [], boats = [], turbines = [];
  for (let i = 0; i < 2600 && trees.length < 950; i++) {
    const x = (rng() * 2 - 1) * 3000, z = (rng() * 2 - 1) * 3000;
    const h = heightAt(island, x, z);
    if (h < 8 || h > 330 || runwayDistance(x, z) < 150) continue;
    trees.push({ x, z, y: h, s: 0.75 + rng() * 0.9, tone: rng() });
  }
  // Harbour town on the bay, hill town inland, farmsteads between.
  const town = (cx, cz, count, spread) => {
    for (let i = 0; i < count; i++) {
      const x = cx + (rng() * 2 - 1) * spread;
      const z = cz + (rng() * 2 - 1) * spread * 0.7;
      const h = heightAt(island, x, z);
      if (h < 3 || h > 260) continue;
      houses.push({
        x, z, y: h, w: 14 + rng() * 16, d: 12 + rng() * 12,
        hgt: 9 + rng() * 13, rot: rng() * Math.PI,
        wall: ['#f3e5cf', '#e8b48c', '#d98e73', '#f7f0e1', '#c9d6c5'][Math.floor(rng() * 5)],
        roof: ['#a8442f', '#7c4a35', '#5d6e7a', '#93402e'][Math.floor(rng() * 4)],
      });
    }
  };
  town(240, 1560, 46, 340);    // harbour
  town(-760, -240, 34, 300);   // hill town
  town(1150, 760, 20, 260);    // east village
  town(-150, 980, 12, 200);    // airfield hamlet
  for (let i = 0; i < 9; i++) { // ridge wind turbines
    const x = -1500 + i * 330 + rng() * 90, z = -1500 + Math.sin(i * 1.4) * 260;
    const h = heightAt(island, x, z);
    if (h > 60) turbines.push({ x, z, y: h, phase: rng() * 6.28 });
  }
  for (let i = 0; i < 14; i++) { // boats working the bay and the strait
    const a = rng() * Math.PI * 2, r = 2500 + rng() * 900;
    boats.push({
      x: Math.cos(a) * r, z: Math.sin(a) * r * 0.92 + 500,
      heading: rng() * Math.PI * 2, speed: 3 + rng() * 4, phase: rng() * 6.28,
    });
  }
  const lighthouse = { x: 1180, z: 1960, y: Math.max(6, heightAt(island, 1180, 1960)) };
  return { trees, houses, boats, turbines, lighthouse };
}

export function buildClouds() {
  const rng = makeRng(4451);
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (rng() * 2 - 1) * 4200, z: (rng() * 2 - 1) * 4200,
      y: 620 + rng() * 420, s: 260 + rng() * 520, drift: 2 + rng() * 3,
      seed: rng() * 100,
    });
  }
  return clouds;
}
