// Software 3D renderer on a 2D canvas: golden-hour sky, glittering sea,
// a shaded island heightfield, runway, rings and props — all painter-sorted.

import { VIEW, WORLD, RUNWAY, PALETTE, clamp, lerp, makeRng } from './config.js';
import { heightAt } from './terrain.js';

const SUN_DIR = (() => {
  const a = WORLD.sunAzimuth, e = WORLD.sunElevation;
  return { x: Math.sin(a) * Math.cos(e), y: Math.sin(e), z: -Math.cos(a) * Math.cos(e) };
})();

export function basisFrom(heading, pitch, roll) {
  const f = {
    x: Math.sin(heading) * Math.cos(pitch),
    y: Math.sin(pitch),
    z: -Math.cos(heading) * Math.cos(pitch),
  };
  let r = { x: -f.z, y: 0, z: f.x };
  const rl = Math.hypot(r.x, r.z) || 1;
  r = { x: r.x / rl, y: 0, z: r.z / rl };
  const u0 = {
    x: r.y * f.z - r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y - r.y * f.x,
  };
  const cr = Math.cos(roll), sr = Math.sin(roll);
  return {
    f,
    r: { x: r.x * cr - u0.x * sr, y: r.y * cr - u0.y * sr, z: r.z * cr - u0.z * sr },
    u: { x: r.x * sr + u0.x * cr, y: r.y * sr + u0.y * cr, z: r.z * sr + u0.z * cr },
  };
}

export function makeCamera(plane, view, time) {
  const focal = (VIEW.height / 2) / Math.tan((VIEW.fovDeg * Math.PI) / 360);
  let pos, basis;
  if (view === 'cockpit') {
    basis = basisFrom(plane.heading, plane.pitch, plane.roll);
    pos = {
      x: plane.x + basis.f.x * 3 + basis.u.x * 1.7,
      y: plane.y + basis.f.y * 3 + basis.u.y * 1.7,
      z: plane.z + basis.f.z * 3 + basis.u.z * 1.7,
    };
  } else {
    const bob = Math.sin(time * 1.7) * 0.35;
    basis = basisFrom(plane.heading, plane.pitch * 0.78 - 0.045, plane.roll * 0.55);
    const back = 30 + plane.speed * 0.09;
    pos = {
      x: plane.x - basis.f.x * back + basis.u.x * (8.5 + bob),
      y: plane.y - basis.f.y * back + basis.u.y * (8.5 + bob),
      z: plane.z - basis.f.z * back + basis.u.z * (8.5 + bob),
    };
  }
  return { pos, ...basis, focal, cx: VIEW.width / 2, cy: VIEW.height / 2 };
}

// Project a world point; null when behind the near plane.
export function project(cam, x, y, z) {
  const dx = x - cam.pos.x, dy = y - cam.pos.y, dz = z - cam.pos.z;
  const zc = dx * cam.f.x + dy * cam.f.y + dz * cam.f.z;
  if (zc < 4) return null;
  const xc = dx * cam.r.x + dy * cam.r.y + dz * cam.r.z;
  const yc = dx * cam.u.x + dy * cam.u.y + dz * cam.u.z;
  return { x: cam.cx + (cam.focal * xc) / zc, y: cam.cy - (cam.focal * yc) / zc, z: zc };
}

const FOG = [242, 165, 107];
function fogged(rgb, dist, shade = 1) {
  const t = 1 - Math.exp(-dist / 4600);
  const r = Math.round(lerp(rgb[0] * shade, FOG[0], t));
  const g = Math.round(lerp(rgb[1] * shade, FOG[1], t));
  const b = Math.round(lerp(rgb[2] * shade, FOG[2], t));
  return `rgb(${r},${g},${b})`;
}

// ---- sky and sea ----------------------------------------------------------

export function drawSky(ctx, cam, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.42, PALETTE.skyMid);
  grad.addColorStop(0.62, PALETTE.skyLow);
  grad.addColorStop(0.78, PALETTE.horizon);
  grad.addColorStop(1, PALETTE.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Early stars fading in overhead.
  const rng = makeRng(99);
  ctx.fillStyle = 'rgba(255,244,220,0.75)';
  for (let i = 0; i < 90; i++) {
    const sx = rng() * VIEW.width, sy = rng() * VIEW.height * 0.34;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.7 + i * 1.7));
    ctx.globalAlpha = tw * (1 - sy / (VIEW.height * 0.4)) * 0.8;
    ctx.fillRect(sx, sy, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;

  // The sun: layered glow, then the disc itself.
  const sun = project(cam, cam.pos.x + SUN_DIR.x * 9000,
    cam.pos.y + SUN_DIR.y * 9000, cam.pos.z + SUN_DIR.z * 9000);
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, 430);
    glow.addColorStop(0, 'rgba(255,214,150,0.95)');
    glow.addColorStop(0.18, 'rgba(255,166,88,0.55)');
    glow.addColorStop(0.55, 'rgba(240,110,70,0.18)');
    glow.addColorStop(1, 'rgba(240,110,70,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sun.x - 430, sun.y - 430, 860, 860);
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3d6';
    ctx.fill();
  }
  return sun;
}

export function drawSea(ctx, cam, time) {
  // A vast quad at sea level, near-clipped by projecting its far corners.
  const corners = [[-16000, -16000], [16000, -16000], [16000, 16000], [-16000, 16000]];
  const pts = [];
  for (const [ox, oz] of corners) {
    const p = project(cam, cam.pos.x + ox, 0, cam.pos.z + oz);
    if (p) pts.push(p);
  }
  if (pts.length < 3) return;
  const horizonY = Math.min(...pts.map((p) => p.y));
  const grad = ctx.createLinearGradient(0, horizonY, 0, VIEW.height);
  grad.addColorStop(0, '#e8906a');
  grad.addColorStop(0.16, '#7d6a8a');
  grad.addColorStop(0.45, PALETTE.seaDeep);
  grad.addColorStop(1, '#0f2c47');
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Sun glitter path: dashes along the sun azimuth, widening toward us.
  const rng = makeRng(1234);
  ctx.lineCap = 'round';
  for (let i = 0; i < 130; i++) {
    const dist = 260 + Math.pow(rng(), 1.6) * 5200;
    const spread = (rng() - 0.5) * dist * 0.16;
    const x = cam.pos.x + SUN_DIR.x * dist - SUN_DIR.z * spread;
    const z = cam.pos.z + SUN_DIR.z * dist + SUN_DIR.x * spread;
    const p = project(cam, x, 0.4, z);
    if (!p || p.y > VIEW.height) continue;
    const w = clamp((cam.focal * (4 + rng() * 9)) / p.z, 1.5, 46);
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 2.2 + i * 2.39));
    ctx.strokeStyle = `rgba(255,${190 + Math.floor(rng() * 40)},120,${0.5 * tw})`;
    ctx.lineWidth = clamp(w * 0.14, 1, 4);
    ctx.beginPath(); ctx.moveTo(p.x - w / 2, p.y); ctx.lineTo(p.x + w / 2, p.y); ctx.stroke();
  }
  // General wave sparkle near the aircraft.
  for (let i = 0; i < 110; i++) {
    const a = rng() * Math.PI * 2, d = 180 + rng() * 2200;
    const p = project(cam, cam.pos.x + Math.cos(a) * d, 0.4, cam.pos.z + Math.sin(a) * d);
    if (!p || p.y > VIEW.height || p.y < horizonY) continue;
    const tw = Math.abs(Math.sin(time * 1.8 + i * 3.1));
    ctx.strokeStyle = `rgba(210,240,240,${0.28 * tw})`;
    ctx.lineWidth = 1.4;
    const w = clamp((cam.focal * 5) / p.z, 2, 22);
    ctx.beginPath(); ctx.moveTo(p.x - w / 2, p.y); ctx.lineTo(p.x + w / 2, p.y); ctx.stroke();
  }
}

// ---- island mesh ----------------------------------------------------------

export function drawTerrain(ctx, cam, island) {
  const { heights, colours, n, step, half } = island;
  const tris = [];
  const emit = (ix, iz, s) => {
    const idx = [iz * n + ix, iz * n + ix + s, (iz + s) * n + ix + s, (iz + s) * n + ix];
    const world = idx.map((k) => ({
      x: -half + (k % n) * step, y: heights[k], z: -half + Math.floor(k / n) * step,
    }));
    const cx = (world[0].x + world[2].x) / 2, cz = (world[0].z + world[2].z) / 2;
    const dist = Math.hypot(cx - cam.pos.x, cz - cam.pos.z);
    if (dist > 3400) return;
    const proj = world.map((w) => project(cam, w.x, w.y, w.z));
    if (proj.some((p) => !p)) {
      if (dist > 700) return; // far cells vanish cleanly; near ones clip below
    }
    const gradX = (world[1].y - world[0].y) / (step * s);
    const gradZ = (world[3].y - world[0].y) / (step * s);
    const shade = clamp(0.92 - gradX * SUN_DIR.x * 0.55 + gradZ * SUN_DIR.z * 0.55, 0.74, 1.08);
    const avg = [0, 1, 2].map((c) =>
      (colours[idx[0]][c] + colours[idx[1]][c] + colours[idx[2]][c] + colours[idx[3]][c]) / 4);
    const colour = fogged(avg, dist, shade);
    for (const tri of [[0, 1, 2], [0, 2, 3]]) {
      const pts = tri.map((i) => proj[i]);
      if (pts.some((p) => !p)) continue;
      const depth = (pts[0].z + pts[1].z + pts[2].z) / 3;
      tris.push({ pts, depth, colour });
    }
  };
  for (let iz = 0; iz < n - 2; iz += 2) {
    for (let ix = 0; ix < n - 2; ix += 2) {
      const cx = -half + (ix + 1) * step, cz = -half + (iz + 1) * step;
      if (Math.hypot(cx - cam.pos.x, cz - cam.pos.z) < 1450) continue; // fine pass covers it
      emit(ix, iz, 2);
    }
  }
  for (let iz = 0; iz < n - 1; iz++) {
    for (let ix = 0; ix < n - 1; ix++) {
      const cx = -half + (ix + 0.5) * step, cz = -half + (iz + 0.5) * step;
      if (Math.hypot(cx - cam.pos.x, cz - cam.pos.z) >= 1500) continue;
      emit(ix, iz, 1);
    }
  }
  tris.sort((a, b) => b.depth - a.depth);
  for (const t of tris) {
    ctx.beginPath();
    ctx.moveTo(t.pts[0].x, t.pts[0].y);
    ctx.lineTo(t.pts[1].x, t.pts[1].y);
    ctx.lineTo(t.pts[2].x, t.pts[2].y);
    ctx.closePath();
    ctx.fillStyle = t.colour;
    ctx.fill();
  }
}

// ---- runway ---------------------------------------------------------------

function quad(ctx, cam, pts, fill) {
  const proj = pts.map(([x, y, z]) => project(cam, x, y, z));
  if (proj.some((p) => !p)) return null;
  ctx.beginPath();
  proj.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  return proj;
}

export function drawRunway(ctx, cam, plane, time) {
  const dx = Math.sin(RUNWAY.heading), dz = -Math.cos(RUNWAY.heading);
  const px = dz, pz = -dx; // across direction
  const y = RUNWAY.elevation + 0.35;
  const at = (along, across, lift = 0) => [
    RUNWAY.x + dx * along + px * across, y + lift, RUNWAY.z + dz * along + pz * across,
  ];
  const W = RUNWAY.width / 2, L = RUNWAY.length;
  const centre = project(cam, ...at(L / 2, 0));
  if (!centre || centre.z > 4200) return;
  quad(ctx, cam, [at(-26, -W - 9), at(L + 26, -W - 9), at(L + 26, W + 9), at(-26, W + 9)], '#8a7a5c');
  quad(ctx, cam, [at(0, -W), at(L, -W), at(L, W), at(0, W)], '#3c414d');
  quad(ctx, cam, [at(0, -W), at(L, -W), at(L, -W + 1.6), at(0, -W + 1.6)], '#e8e4da');
  quad(ctx, cam, [at(0, W - 1.6), at(L, W - 1.6), at(L, W), at(0, W)], '#e8e4da');
  for (let i = 0; i < 8; i++) { // threshold piano keys
    const a = -W + 3 + i * ((RUNWAY.width - 6) / 8);
    quad(ctx, cam, [at(4, a), at(34, a), at(34, a + 2.6), at(4, a + 2.6)], '#f2eee2');
  }
  for (let d = 70; d < L - 40; d += 64) { // centreline dashes
    quad(ctx, cam, [at(d, -1.1), at(d + 34, -1.1), at(d + 34, 1.1), at(d, 1.1)], '#f2eee2');
  }
  // Runway designator, laid flat by screen-space approximation.
  const num = project(cam, ...at(58, 0));
  const numDir = project(cam, ...at(120, 0));
  if (num && numDir) {
    const size = clamp((cam.focal * 17) / num.z, 4, 90);
    ctx.save();
    ctx.translate(num.x, num.y);
    ctx.rotate(Math.atan2(numDir.y - num.y, numDir.x - num.x) + Math.PI / 2);
    ctx.scale(1, 0.42);
    ctx.font = `700 ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(242,238,226,0.92)';
    ctx.fillText('09', 0, 0);
    ctx.restore();
  }
  // Edge and approach lights, lit for the evening.
  const light = (along, across, colour, r = 0.85) => {
    const p = project(cam, ...at(along, across, 1.1));
    if (!p) return;
    const rad = clamp((cam.focal * r) / p.z, 1.2, 7);
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad * 3.2);
    g.addColorStop(0, colour); g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, rad * 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff6dd';
    ctx.beginPath(); ctx.arc(p.x, p.y, rad * 0.55, 0, Math.PI * 2); ctx.fill();
  };
  for (let d = 0; d <= L; d += 52) { light(d, -W - 3, 'rgba(255,196,96,0.9)'); light(d, W + 3, 'rgba(255,196,96,0.9)'); }
  for (let d = -260; d < 0; d += 44) light(d, 0, 'rgba(255,240,200,0.95)', 1.0);
  light(0, -W, 'rgba(90,255,150,0.95)', 1.1); light(0, W, 'rgba(90,255,150,0.95)', 1.1);
  light(L, -W, 'rgba(255,90,90,0.95)', 1.1); light(L, W, 'rgba(255,90,90,0.95)', 1.1);
  // PAPI: red/white by glidepath angle.
  const distTo = Math.hypot(plane.x - RUNWAY.x, plane.z - RUNWAY.z);
  const glide = Math.atan2(plane.y - RUNWAY.elevation, Math.max(distTo, 1)) * 180 / Math.PI;
  const whites = glide > 3.6 ? 4 : glide > 3.1 ? 3 : glide > 2.7 ? 2 : glide > 2.2 ? 1 : 0;
  for (let i = 0; i < 4; i++) {
    light(300, -W - 12 - i * 7, i < whites ? 'rgba(255,250,235,1)' : 'rgba(255,70,60,1)', 1.15);
  }
  // Hangar, tower and a windsock that flutters in the sea breeze.
  drawBuilding(ctx, cam, at(180, -W - 66), 74, 30, 20, '#b8c4c9', '#5d6e7a', RUNWAY.heading);
  drawBuilding(ctx, cam, at(330, -W - 58), 26, 22, 34, '#e8ddc8', '#a8442f', RUNWAY.heading);
  const sockBase = at(90, W + 34, 0);
  const sockTop = project(cam, sockBase[0], sockBase[1] + 13, sockBase[2]);
  const sockFoot = project(cam, ...sockBase);
  if (sockTop && sockFoot) {
    ctx.strokeStyle = '#d8d2c4'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sockFoot.x, sockFoot.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
    const flap = Math.sin(time * 6) * 3;
    const len = clamp((cam.focal * 9) / sockTop.z, 4, 42);
    ctx.fillStyle = '#ff7a3c';
    ctx.beginPath();
    ctx.moveTo(sockTop.x, sockTop.y - 3);
    ctx.lineTo(sockTop.x + len, sockTop.y + 2 + flap);
    ctx.lineTo(sockTop.x, sockTop.y + 5);
    ctx.closePath(); ctx.fill();
  }
}

function drawBuilding(ctx, cam, base, w, d, h, wall, roof, rot) {
  const [bx, by, bz] = base;
  const c = Math.cos(rot), s = Math.sin(rot);
  const corner = (lx, ly, lz) => [bx + lx * c - lz * s, by + ly, bz + lx * s + lz * c];
  const faces = [
    { pts: [corner(-w / 2, 0, d / 2), corner(w / 2, 0, d / 2), corner(w / 2, h, d / 2), corner(-w / 2, h, d / 2)], fill: wall },
    { pts: [corner(w / 2, 0, -d / 2), corner(w / 2, 0, d / 2), corner(w / 2, h, d / 2), corner(w / 2, h, -d / 2)], fill: shadeHex(wall, 0.78) },
    { pts: [corner(-w / 2 - 2, h, -d / 2 - 2), corner(w / 2 + 2, h, -d / 2 - 2), corner(w / 2 + 2, h + h * 0.34, 0), corner(-w / 2 - 2, h + h * 0.34, 0)], fill: roof },
    { pts: [corner(-w / 2 - 2, h, d / 2 + 2), corner(-w / 2 - 2, h + h * 0.34, 0), corner(w / 2 + 2, h + h * 0.34, 0), corner(w / 2 + 2, h, d / 2 + 2)], fill: shadeHex(roof, 1.14) },
  ];
  for (const f of faces) quad(ctx, cam, f.pts, f.fill);
}

function shadeHex(hex, f) {
  const rgb = [1, 3, 5].map((i) => Math.round(clamp(parseInt(hex.slice(i, i + 2), 16) * f, 0, 255)));
  return `rgb(${rgb.join(',')})`;
}

// ---- rings ----------------------------------------------------------------

export function drawRings(ctx, cam, rings, nextIndex, island, time) {
  const sorted = rings
    .map((ring, i) => ({ ring, i, d: Math.hypot(ring.x - cam.pos.x, ring.z - cam.pos.z) }))
    .sort((a, b) => b.d - a.d);
  for (const { ring, i } of sorted) {
    const centre = project(cam, ring.x, ring.y, ring.z);
    if (!centre || centre.z > 4600) continue;
    const state = i < nextIndex ? 'done' : i === nextIndex ? 'next' : 'waiting';
    // Ring plane faces the course direction so you thread it head-on.
    const dx = Math.sin(ring.course), dz = -Math.cos(ring.course);
    const pts = [];
    for (let s = 0; s <= 40; s++) {
      const a = (s / 40) * Math.PI * 2;
      const lx = Math.cos(a) * ring.radius, ly = Math.sin(a) * ring.radius;
      const p = project(cam, ring.x + dz * lx, ring.y + ly, ring.z - dx * lx);
      if (!p) { pts.length = 0; break; }
      pts.push(p);
    }
    if (!pts.length) continue;
    if (state === 'next') { // light pillar so the target reads from miles out
      const groundY = Math.max(heightAt(island, ring.x, ring.z), 0);
      const base = project(cam, ring.x, groundY, ring.z);
      if (base) {
        const wTop = clamp((cam.focal * 7) / centre.z, 2, 30);
        const grad = ctx.createLinearGradient(0, centre.y, 0, base.y);
        grad.addColorStop(0, 'rgba(255,209,102,0.34)');
        grad.addColorStop(1, 'rgba(255,209,102,0.02)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(centre.x - wTop, centre.y); ctx.lineTo(centre.x + wTop, centre.y);
        ctx.lineTo(base.x + wTop * 1.8, base.y); ctx.lineTo(base.x - wTop * 1.8, base.y);
        ctx.closePath(); ctx.fill();
      }
    }
    const tube = clamp((cam.focal * 2.6) / centre.z, 1.6, 20);
    const pulse = state === 'next' ? 1 + Math.sin(time * 4.2) * 0.13 : 1;
    const colours = {
      next: ['rgba(255,170,40,0.4)', PALETTE.gold, '#fff7e0'],
      waiting: ['rgba(62,230,196,0.22)', 'rgba(62,230,196,0.75)', 'rgba(220,255,248,0.8)'],
      done: ['rgba(120,255,160,0.05)', 'rgba(120,255,160,0.22)', 'rgba(220,255,225,0.22)'],
    }[state];
    const stroke = (width, style, dash) => {
      ctx.beginPath();
      pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.setLineDash(dash || []);
      ctx.stroke();
      ctx.setLineDash([]);
    };
    stroke(tube * 3.4 * pulse, colours[0]);
    stroke(tube * 1.7 * pulse, colours[1]);
    stroke(tube * 0.62, colours[2], [tube * 2.4, tube * 1.8]);
    if (state === 'next' && centre.z < 1500) {
      ctx.font = `700 ${clamp((cam.focal * 11) / centre.z, 11, 34)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,247,224,0.95)';
      ctx.fillText(`${i + 1}`, centre.x, centre.y - (cam.focal * ring.radius) / centre.z - 14);
    }
  }
}

// ---- props ----------------------------------------------------------------

export function drawProps(ctx, cam, props, island, time) {
  const items = [];
  const push = (x, y, z, maxDist, draw) => {
    const d = Math.hypot(x - cam.pos.x, z - cam.pos.z);
    if (d > maxDist) return;
    const p = project(cam, x, y, z);
    if (p) items.push({ d, p, draw });
  };
  for (const t of props.trees) {
    push(t.x, t.y, t.z, 1750, (p) => {
      const h = (cam.focal * 17 * t.s) / p.z;
      if (h < 3) return;
      const w = h * 0.34;
      ctx.fillStyle = t.tone > 0.5 ? '#24512f' : '#2f6b3c';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - h); ctx.lineTo(p.x - w, p.y); ctx.lineTo(p.x + w, p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,180,110,0.35)';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - h); ctx.lineTo(p.x + w, p.y); ctx.lineTo(p.x + w * 0.2, p.y);
      ctx.closePath(); ctx.fill();
    });
  }
  for (const hse of props.houses) {
    push(hse.x, hse.y, hse.z, 2400, () => {
      drawBuilding(ctx, cam, [hse.x, hse.y - 1, hse.z], hse.w, hse.d, hse.hgt,
        hse.wall, hse.roof, hse.rot);
      const p = project(cam, hse.x, hse.y + hse.hgt * 0.55, hse.z);
      if (p && p.z < 1300) { // lamplit windows at dusk
        ctx.fillStyle = 'rgba(255,205,110,0.95)';
        const s = clamp((cam.focal * 1.7) / p.z, 1, 5);
        ctx.fillRect(p.x - s * 1.6, p.y, s, s * 1.3);
        ctx.fillRect(p.x + s * 0.8, p.y, s, s * 1.3);
      }
    });
  }
  for (const tb of props.turbines) {
    push(tb.x, tb.y, tb.z, 3200, (p) => {
      const top = project(cam, tb.x, tb.y + 62, tb.z);
      if (!top) return;
      ctx.strokeStyle = '#e9eef2'; ctx.lineWidth = clamp((cam.focal * 1.6) / p.z, 1, 5);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      const blade = (cam.focal * 26) / p.z;
      ctx.lineWidth = clamp((cam.focal * 0.9) / p.z, 1, 4);
      for (let b = 0; b < 3; b++) {
        const a = time * 1.5 + tb.phase + (b * Math.PI * 2) / 3;
        ctx.beginPath(); ctx.moveTo(top.x, top.y);
        ctx.lineTo(top.x + Math.cos(a) * blade, top.y + Math.sin(a) * blade); ctx.stroke();
      }
    });
  }
  for (const boat of props.boats) {
    boat.x += Math.sin(boat.heading) * boat.speed * 0.016;
    boat.z += -Math.cos(boat.heading) * boat.speed * 0.016;
    if (Math.hypot(boat.x, boat.z) > 3900) boat.heading += Math.PI;
    push(boat.x, 0, boat.z, 3400, (p) => {
      const s = clamp((cam.focal * 15) / p.z, 2, 60);
      const bob = Math.sin(time * 1.3 + boat.phase) * s * 0.05;
      ctx.strokeStyle = 'rgba(234,246,242,0.5)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(p.x - s * 1.7, p.y + 2); ctx.lineTo(p.x, p.y + 2); ctx.stroke();
      ctx.fillStyle = '#7c4a35';
      ctx.beginPath();
      ctx.moveTo(p.x - s * 0.7, p.y + bob); ctx.lineTo(p.x + s * 0.8, p.y + bob);
      ctx.lineTo(p.x + s * 0.45, p.y + s * 0.24 + bob); ctx.lineTo(p.x - s * 0.4, p.y + s * 0.24 + bob);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f7f0e1';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - s * 1.25 + bob); ctx.lineTo(p.x, p.y + bob);
      ctx.lineTo(p.x + s * 0.62, p.y + bob); ctx.closePath(); ctx.fill();
    });
  }
  const lh = props.lighthouse;
  push(lh.x, lh.y, lh.z, 4200, (p) => {
    const h = (cam.focal * 54) / p.z, w = h * 0.16;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#f2eee2' : '#c73e2e';
      const y0 = p.y - (h * i) / 5, y1 = p.y - (h * (i + 1)) / 5;
      const w0 = w * (1 - i * 0.07), w1 = w * (1 - (i + 1) * 0.07);
      ctx.beginPath();
      ctx.moveTo(p.x - w0, y0); ctx.lineTo(p.x + w0, y0);
      ctx.lineTo(p.x + w1, y1); ctx.lineTo(p.x - w1, y1);
      ctx.closePath(); ctx.fill();
    }
    const lampY = p.y - h - w * 0.5;
    const beamA = time * 0.55;
    const beamLen = h * 5.2;
    const grad = ctx.createLinearGradient(p.x, lampY,
      p.x + Math.cos(beamA) * beamLen, lampY + Math.sin(beamA) * beamLen * 0.24);
    grad.addColorStop(0, 'rgba(255,240,190,0.5)');
    grad.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(p.x, lampY);
    ctx.lineTo(p.x + Math.cos(beamA) * beamLen, lampY + Math.sin(beamA) * beamLen * 0.24 - h * 0.32);
    ctx.lineTo(p.x + Math.cos(beamA) * beamLen, lampY + Math.sin(beamA) * beamLen * 0.24 + h * 0.32);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(p.x, lampY, Math.max(2, w * 0.42), 0, Math.PI * 2); ctx.fill();
  });
  items.sort((a, b) => b.d - a.d);
  for (const item of items) item.draw(item.p);
}

// ---- clouds and birds ------------------------------------------------------

let cloudSprite = null;
function makeCloudSprite() {
  const c = document.createElement('canvas');
  c.width = 320; c.height = 160;
  const g = c.getContext('2d');
  const rng = makeRng(31337);
  for (let i = 0; i < 26; i++) {
    const x = 50 + rng() * 220, y = 62 + rng() * 44, r = 22 + rng() * 44;
    const grad = g.createRadialGradient(x, y - r * 0.35, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,238,224,0.55)');
    grad.addColorStop(0.65, 'rgba(248,196,170,0.34)');
    grad.addColorStop(1, 'rgba(240,160,140,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  return c;
}

export function drawClouds(ctx, cam, clouds, time, dt) {
  if (!cloudSprite) cloudSprite = makeCloudSprite();
  const sorted = [...clouds].sort((a, b) =>
    Math.hypot(b.x - cam.pos.x, b.z - cam.pos.z) - Math.hypot(a.x - cam.pos.x, a.z - cam.pos.z));
  for (const cloud of sorted) {
    cloud.x += cloud.drift * dt;
    if (cloud.x > 4600) cloud.x = -4600;
    const p = project(cam, cloud.x, cloud.y, cloud.z);
    if (!p || p.z > 6500) continue;
    const w = (cam.focal * cloud.s) / p.z;
    if (w < 26) continue;
    ctx.globalAlpha = clamp(1.15 - p.z / 5200, 0.25, 0.92);
    ctx.drawImage(cloudSprite, p.x - w / 2, p.y - w / 4, w, w / 2);
  }
  ctx.globalAlpha = 1;

  // Two skeins of evening birds crossing the bay.
  ctx.strokeStyle = 'rgba(40,32,48,0.85)';
  ctx.lineWidth = 2;
  for (let flock = 0; flock < 2; flock++) {
    const t = (time * (14 + flock * 4) + flock * 2600) % 5600;
    const bx = -2800 + t, bz = 900 - flock * 1500, by = 330 + flock * 130;
    for (let i = 0; i < 7; i++) {
      const side = i % 2 ? 1 : -1, rank = Math.ceil(i / 2);
      const p = project(cam, bx - rank * 26, by + Math.sin(time * 3 + i) * 3,
        bz + side * rank * 30);
      if (!p || p.z > 2600) continue;
      const s = clamp((cam.focal * 3.4) / p.z, 2, 15);
      const flap = Math.sin(time * 9 + i * 1.3) * s * 0.55;
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y - flap); ctx.lineTo(p.x, p.y); ctx.lineTo(p.x + s, p.y - flap);
      ctx.stroke();
    }
  }
}
