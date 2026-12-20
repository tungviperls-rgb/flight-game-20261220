// Ember Skies — game loop, sortie flow, ring scoring and screens.
// ?shot=1..4 freezes four staged moments for the entry screenshots.

import { VIEW, MISSIONS, RUNWAY, clamp, gradeFor } from './config.js';
import { buildIsland, scatterProps, buildClouds, heightAt } from './terrain.js';
import { createAircraft, stepAircraft } from './aircraft.js';
import { makeCamera, drawSky, drawSea, drawTerrain, drawRunway, drawRings, drawProps, drawClouds } from './render3d.js';
import { drawChasePlane, drawCockpit } from './plane-art.js';
import { drawHud, drawMenu, drawDebrief, drawPaused } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();
const island = buildIsland();
const props = scatterProps(island);
const clouds = buildClouds();

const game = {
  state: 'menu', selected: 0, view: 'chase', time: 0,
  plane: null, mission: MISSIONS[0], rings: [], nextRing: 0,
  score: 0, ringScore: 0, combo: 0, lastRingAt: -99,
  clock: 0, popups: [], message: '', messageUntil: 0,
  result: null, prevSide: 1, frozen: false,
};

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function buildRings(mission) {
  return mission.rings.map(([x, y, z], i, all) => {
    const from = i === 0 ? mission.start : { x: all[i - 1][0], z: all[i - 1][2] };
    return { x, y, z, radius: 36, course: Math.atan2(x - from.x, -(z - from.z)) };
  });
}

function startSortie(index) {
  game.selected = index;
  game.mission = MISSIONS[index];
  game.rings = buildRings(game.mission);
  game.plane = createAircraft(game.mission.start, game.mission.fuel);
  game.nextRing = 0;
  game.score = 0; game.ringScore = 0; game.combo = 0; game.lastRingAt = -99;
  game.clock = 150 + game.rings.length * 38;
  game.popups = []; game.result = null; game.view = 'chase';
  game.state = 'flying';
  say(`${game.mission.name} — ring 1 is lit gold. Follow the arrow!`, 5);
  audio.unlock(); audio.click();
}

function say(text, seconds = 3.5) {
  game.message = text;
  game.messageUntil = game.time + seconds;
}

function popup(text, colour = '#ffd166', size = 40) {
  game.popups.push({ text, colour, size, y: VIEW.height * 0.4, life: 1.6 });
}

function finishSortie(landed, headline, subline, landing) {
  const timeBonus = landed ? Math.round(game.clock * 4) : 0;
  const hullBonus = landed ? Math.round(game.plane.hull * 4) : 0;
  const fuelBonus = landed ? Math.round(game.plane.fuel * 300) : 0;
  const landingScore = landing ? landing.score : 0;
  game.score += timeBonus + hullBonus + fuelBonus + landingScore;
  game.result = {
    landed, headline, subline, score: game.score, grade: gradeFor(game.score),
    lines: [
      [`Rings threaded (${game.nextRing}/${game.rings.length})`, String(game.ringScore)],
      ['Landing', landing ? `${landing.word} · ${landingScore}` : '—'],
      ['Time bonus', String(timeBonus)],
      ['Hull intact bonus', String(hullBonus)],
      ['Fuel remaining bonus', String(fuelBonus)],
    ],
  };
  game.state = 'debrief';
  if (landed) audio.fanfare(); else audio.thud();
}

function checkRing(plane) {
  if (game.nextRing >= game.rings.length) return;
  const ring = game.rings[game.nextRing];
  const ax = Math.sin(ring.course), az = -Math.cos(ring.course);
  const relX = plane.x - ring.x, relY = plane.y - ring.y, relZ = plane.z - ring.z;
  const along = relX * ax + relZ * az;
  const side = Math.sign(along) || 1;
  const radial = Math.hypot(relX - ax * along, relY, relZ - az * along);
  if (game.prevSide < 0 && side >= 0) {
    if (radial <= ring.radius) {
      const quick = game.time - game.lastRingAt < 30;
      game.combo = quick ? game.combo + 1 : 0;
      const points = 500 + game.combo * 100;
      game.ringScore += points; game.score += points;
      game.lastRingAt = game.time;
      popup(`+${points}  RING ${game.nextRing + 1} CLEAR`, '#ffd166', 42);
      audio.ring(game.combo);
      game.nextRing += 1;
      if (game.nextRing >= game.rings.length) {
        say('All rings clear — bring her home to runway 09. Gear down, gentle flare.', 6);
      }
    } else if (radial <= ring.radius + 9) {
      game.plane.hull -= 5;
      popup('CLIPPED THE RING!', '#ff5d5d', 32);
      say('You scraped the ring — it still counts as missed. Circle back!', 4);
      audio.thud();
    }
  }
  game.prevSide = side;
}

function updateFlying(dt) {
  const plane = game.plane;
  const controls = input.controls();
  if (input.takePress('KeyC')) {
    game.view = game.view === 'chase' ? 'cockpit' : 'chase';
    say(game.view === 'cockpit' ? 'Cockpit view — mind the gauges.' : 'Chase view.', 2);
  }
  if (input.takePress('KeyF')) { plane.flaps = !plane.flaps; say(plane.flaps ? 'Flaps down — slower, steadier.' : 'Flaps up.', 2); }
  if (input.takePress('KeyG')) { plane.gear = !plane.gear; say(plane.gear ? 'Gear down.' : 'Gear up — less drag, no landing!', 2); }
  if (input.takePress('KeyM')) say(audio.toggleMute() ? 'Sound off.' : 'Sound on.', 2);
  if (input.takePress('KeyP') || input.takePress('Escape')) { game.state = 'paused'; return; }
  if (input.takePress('KeyR')) { startSortie(game.selected); return; }

  game.clock = Math.max(0, game.clock - dt);
  const event = stepAircraft(plane, controls, island, dt);
  checkRing(plane);
  audio.update(plane.throttle, plane.speed, true);

  if (plane.hull <= 0) {
    finishSortie(false, 'AIRFRAME LOST', 'The Ember Kite came apart over the island.', null);
    return;
  }
  if (event?.type === 'crash') {
    finishSortie(false, 'CRASHED', event.reason + '.', null);
  } else if (event?.type === 'bounce') {
    popup('BOUNCED!', '#ff5d5d', 34);
    say('Hard bounce — hull damaged. Go around and try again.', 4);
    audio.thud();
  } else if (event?.type === 'landed') {
    if (game.nextRing >= game.rings.length) {
      finishSortie(true, 'SORTIE COMPLETE', event.grade.word, event.grade);
    } else {
      finishSortie(true, 'DOWN EARLY', `${event.grade.word} — but rings remain unflown.`, event.grade);
    }
  } else if (event?.type === 'rollout') {
    plane.throttle = Math.max(0, plane.throttle - dt * 1.4);
    plane.speed = Math.max(0, plane.speed - dt * 9);
    plane.pitch *= Math.max(0, 1 - dt * 3);
    plane.roll *= Math.max(0, 1 - dt * 3);
  }
  for (const pop of game.popups) { pop.y -= dt * 46; pop.life -= dt * 0.62; }
  game.popups = game.popups.filter((p) => p.life > 0);
}

// Menu backdrop: the Kite circles the island on autopilot.
function demoPlane(time) {
  const a = time * 0.021 + 2.4;
  const plane = createAircraft(
    { x: Math.cos(a) * 2050, y: 430 + Math.sin(time * 0.13) * 46, z: Math.sin(a) * 2050,
      heading: Math.atan2(-Math.sin(a), -Math.cos(a)) + Math.PI, speed: 57 }, 1);
  plane.heading = Math.atan2(Math.cos(a + Math.PI / 2) - Math.cos(a),
    -(Math.sin(a + Math.PI / 2) - Math.sin(a)));
  plane.roll = 0.38;
  plane.pitch = 0.02;
  plane.propAngle = time * 34;
  return plane;
}

function drawWorld(plane, dt) {
  const cam = makeCamera(plane, game.view, game.time);
  drawSky(ctx, cam, game.time);
  drawSea(ctx, cam, game.time);
  drawTerrain(ctx, cam, island);
  drawRunway(ctx, cam, plane, game.time);
  drawProps(ctx, cam, props, island, game.time);
  drawRings(ctx, cam, game.rings, game.nextRing, island, game.time);
  drawClouds(ctx, cam, clouds, game.time, dt);
  return cam;
}

function drawSpeedStreaks(plane) {
  if (plane.speed < 72 || game.view !== 'chase') return;
  ctx.strokeStyle = 'rgba(255,244,220,0.28)';
  ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const seed = (i * 137.5 + game.time * 900) % 1;
    const angle = (i / 14) * Math.PI * 2 + seed;
    const r0 = 330 + seed * 260, r1 = r0 + 46 + plane.speed;
    const cx = VIEW.width / 2, cy = VIEW.height / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0 * 0.62);
    ctx.lineTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1 * 0.62);
    ctx.stroke();
  }
}

function drawVignette() {
  const g = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.42,
    VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.95);
  g.addColorStop(0, 'rgba(20,10,20,0)');
  g.addColorStop(1, 'rgba(20,10,20,0.34)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = game.frozen ? 0 : clamp((now - (frame.last || now)) / 1000, 0, 0.05);
  frame.last = now;
  if (!game.frozen) game.time += dt;

  if (game.state === 'menu') {
    if (input.takePress('Digit1')) game.selected = 0;
    if (input.takePress('Digit2')) game.selected = 1;
    if (input.takePress('Digit3')) game.selected = 2;
    if (input.takePress('ArrowLeft')) game.selected = (game.selected + 2) % 3;
    if (input.takePress('ArrowRight')) game.selected = (game.selected + 1) % 3;
    if (input.takePress('Enter')) { startSortie(game.selected); return; }
    game.mission = MISSIONS[game.selected];
    game.rings = buildRings(game.mission);
    game.nextRing = 0;
    const plane = demoPlane(game.time);
    game.view = 'chase';
    drawWorld(plane, dt);
    drawChasePlane(ctx, plane, game.time);
    drawVignette();
    drawMenu(ctx, MISSIONS, game.selected, game.time);
    audio.update(0, 0, false);
    return;
  }

  if (game.state === 'paused') {
    if (input.takePress('KeyP')) game.state = 'flying';
    if (input.takePress('KeyR')) startSortie(game.selected);
    if (input.takePress('Escape')) game.state = 'menu';
    const cam = drawWorld(game.plane, 0);
    if (game.view === 'cockpit') drawCockpit(ctx, game.plane, input.controls(), game.time);
    else drawChasePlane(ctx, game.plane, game.time);
    drawVignette();
    drawPaused(ctx);
    return;
  }

  if (game.state === 'debrief') {
    if (input.takePress('Enter')) { startSortie(game.selected); return; }
    if (input.takePress('Escape')) { game.state = 'menu'; return; }
    const plane = demoPlane(game.time);
    game.view = 'chase';
    drawWorld(plane, dt);
    drawChasePlane(ctx, plane, game.time);
    drawVignette();
    drawDebrief(ctx, game.result);
    audio.update(0, 0, false);
    return;
  }

  // Flying.
  if (!game.frozen) updateFlying(dt);
  if (game.state !== 'flying') return;
  const plane = game.plane;
  const cam = drawWorld(plane, dt);
  drawSpeedStreaks(plane);
  if (game.view === 'cockpit') drawCockpit(ctx, plane, input.controls(), game.time);
  else drawChasePlane(ctx, plane, game.time);
  drawVignette();
  drawHud(ctx, {
    plane, mission: game.mission, rings: game.rings, nextRing: game.nextRing,
    score: game.score, timeLeft: game.clock, popups: game.popups,
    message: game.time < game.messageUntil ? game.message : '',
    time: game.time, cam, view: game.view,
    groundBelow: Math.max(heightAt(island, plane.x, plane.z), 0),
  });
}

// ---- staged screenshot moments ---------------------------------------------
function stageShot(n) {
  const setups = {
    1: () => { // cover: chase view, gold ring ahead over the island
      startSortie(0);
      Object.assign(game.plane, { x: -92, y: 342, z: 338, heading: 1.07, pitch: 0.03, roll: 0.22, speed: 61, throttle: 0.68 });
      game.nextRing = 1; game.score = 1250; game.ringScore = 500; game.clock = 372;
      popup('+500  RING 1 CLEAR', '#ffd166', 40);
      say('Ring 2 ahead — thread the gold!', 99);
    },
    2: () => { // cockpit on final approach, instruments lit, runway ahead
      startSortie(0);
      Object.assign(game.plane, { x: -770, y: 66, z: RUNWAY.z, heading: Math.PI / 2, pitch: -0.045, roll: 0.04, speed: 39, throttle: 0.34, flaps: true, gear: true });
      game.nextRing = game.rings.length; game.score = 4650; game.ringScore = 4100; game.clock = 96;
      game.view = 'cockpit';
      say('Final approach, runway 09 — two red, two white.', 99);
    },
    3: () => { // banked hard, ring looming, harbour below
      startSortie(1);
      Object.assign(game.plane, { x: 498, y: 178, z: 1202, heading: 1.34, pitch: -0.02, roll: 0.52, speed: 66, throttle: 0.74 });
      game.nextRing = 2; game.score = 1150; game.ringScore = 1100; game.clock = 284;
      popup('+600  RING 2 CLEAR', '#ffd166', 40);
      say('Banking for the harbour ring!', 99);
    },
    4: () => { // low over the threshold at last light
      startSortie(0);
      Object.assign(game.plane, { x: -648, y: 56, z: RUNWAY.z - 64, heading: 1.47, pitch: 0.04, roll: -0.1, speed: 35, throttle: 0.22, flaps: true, gear: true });
      game.nextRing = game.rings.length; game.score = 5120; game.ringScore = 4100; game.clock = 61;
      say('Over the threshold — flare gently…', 99);
    },
  };
  if (!setups[n]) return;
  game.time = 42.5;
  setups[n]();
  game.messageUntil = game.time + 999;
  for (const pop of game.popups) { pop.y = VIEW.height * 0.36; pop.life = 1.4; }
  game.frozen = true;
}

const shot = Number(new URLSearchParams(location.search).get('shot'));
if (shot >= 1 && shot <= 4) stageShot(shot);
requestAnimationFrame(frame);
