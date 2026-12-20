// The Ember Kite: a forgiving arcade flight model with real consequences —
// stall, overspeed, fuel burn, hull damage and a landing grade.

import { PLANE, RUNWAY, clamp, lerp, wrapAngle } from './config.js';
import { heightAt } from './terrain.js';

export function createAircraft(start, fuel) {
  return {
    x: start.x, y: start.y, z: start.z,
    heading: start.heading, pitch: 0, roll: 0,
    speed: start.speed, throttle: PLANE.cruiseThrottle,
    fuel, hull: 100, flaps: false, gear: true,
    stalled: false, engineOut: false, onGround: false,
    sinkRate: 0, gForce: 1, propAngle: 0,
  };
}

// controls: { pitch: -1..1 (pull), roll: -1..1, throttleDelta, brake }
export function stepAircraft(p, controls, island, dt) {
  p.throttle = clamp(p.throttle + controls.throttleDelta * dt * 0.55, 0, 1);
  if (p.fuel <= 0) { p.fuel = 0; p.engineOut = true; }
  const thrust = p.engineOut ? 0 : p.throttle;
  p.fuel = Math.max(0, p.fuel - PLANE.fuelBurn * thrust * dt * (0.35 + thrust));

  const authority = clamp(p.speed / 46, 0.25, 1.15);
  const targetRoll = controls.roll * 1.15;
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * 3.2) * authority;
  if (Math.abs(controls.roll) < 0.02) p.roll *= Math.max(0, 1 - dt * 0.7);
  p.pitch = clamp(p.pitch + controls.pitch * PLANE.pitchRate * authority * dt, -0.85, 0.75);
  if (Math.abs(controls.pitch) < 0.02) p.pitch += (0 - p.pitch) * dt * 0.25;

  p.stalled = p.speed < PLANE.stallSpeed && !p.onGround;
  if (p.stalled) p.pitch = Math.max(-0.7, p.pitch - dt * 1.7); // nose drops, like it should

  // Coordinated turn from bank; energy trades between speed and height.
  p.heading = wrapAngle(p.heading + Math.sin(p.roll) * PLANE.turnFromBank * dt *
    clamp(52 / Math.max(p.speed, 18), 0.55, 1.5));
  const drag = 0.00042 * p.speed * p.speed + (p.flaps ? 1.6 : 0) + (p.gear ? 0.5 : 0) +
    Math.abs(Math.sin(p.roll)) * 1.1;
  const accel = thrust * 17 - drag - Math.sin(p.pitch) * 9.81 * 0.92 -
    (controls.brake ? 6 : 0);
  p.speed = clamp(p.speed + accel * dt, 6, 118);
  p.gForce = 1 / Math.max(0.35, Math.cos(p.roll)) + controls.pitch * 0.8;

  const vx = Math.sin(p.heading) * Math.cos(p.pitch) * p.speed;
  const vz = -Math.cos(p.heading) * Math.cos(p.pitch) * p.speed;
  const liftSink = p.stalled ? -9 : 0;
  const vy = Math.sin(p.pitch) * p.speed + liftSink;
  p.sinkRate = lerp(p.sinkRate, vy, Math.min(1, dt * 5));
  p.x += vx * dt; p.z += vz * dt; p.y += vy * dt;
  p.propAngle += dt * (4 + thrust * 46);
  p.onGround = false;

  // Overspeed shakes the airframe apart slowly.
  if (p.speed > 104) p.hull -= dt * 3.5;

  const ground = Math.max(heightAt(island, p.x, p.z), 0);
  if (p.y <= ground + 2.2) {
    p.y = ground + 2.2;
    return touchdown(p, ground);
  }
  return null;
}

// Classify a ground contact: a landing to grade, a bounce, or a crash.
function touchdown(p, ground) {
  const onStrip = stripPosition(p);
  const gentle = p.sinkRate > -4.5 && Math.abs(p.roll) < 0.34 && p.speed < 58;
  if (ground <= 0.5 && !onStrip) return { type: 'crash', reason: 'Ditched in the sea' };
  if (!gentle) {
    if (p.sinkRate < -11 || Math.abs(p.roll) > 0.8 || p.speed > 86) {
      return { type: 'crash', reason: onStrip ? 'Hit the runway too hard' : 'Crashed into the island' };
    }
    p.hull -= 16;
    p.pitch = Math.abs(p.pitch) * 0.4 + 0.12; // bounce back into the air
    p.y += 6;
    return { type: 'bounce' };
  }
  p.onGround = true;
  if (onStrip && p.speed < 30) {
    return { type: 'landed', grade: landingGrade(p, onStrip) };
  }
  if (!onStrip && p.speed < 26) {
    return { type: 'crash', reason: 'Put down in a field — the Kite is bent' };
  }
  return { type: 'rollout' };
}

// Where the aircraft sits relative to runway 09, or null when off the strip.
export function stripPosition(p) {
  const dx = Math.sin(RUNWAY.heading), dz = -Math.cos(RUNWAY.heading);
  const px = p.x - RUNWAY.x, pz = p.z - RUNWAY.z;
  const along = px * dx + pz * dz;
  const across = px * dz - pz * dx;
  if (along < -30 || along > RUNWAY.length + 30 || Math.abs(across) > RUNWAY.width / 2 + 8) {
    return null;
  }
  return { along, across, aligned: Math.abs(wrapAngle(p.heading - RUNWAY.heading)) < 0.35 };
}

function landingGrade(p, strip) {
  let score = 1000;
  score -= Math.abs(strip.across) * 14;                 // centreline discipline
  score -= Math.max(0, -p.sinkRate - 1.2) * 90;         // greased vs thumped
  score -= Math.max(0, p.speed - 34) * 12;              // hot arrivals cost
  if (!strip.aligned) score -= 260;
  if (!p.gear) score -= 320;                            // belly landing
  score = Math.max(120, Math.round(score));
  const word = score > 880 ? 'Greaser!' : score > 680 ? 'Smooth arrival'
    : score > 450 ? 'Firm, but down' : 'Any landing you walk away from…';
  return { score, word };
}
