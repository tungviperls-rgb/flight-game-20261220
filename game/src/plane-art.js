// The Ember Kite herself: a cream-and-crimson taildragger drawn for the
// chase camera, and a lamplit cockpit with working round gauges.

import { VIEW, PALETTE, clamp, toKnots, toFeet, headingDeg } from './config.js';

// Chase view: the aircraft centred low in frame, banking with the turn.
export function drawChasePlane(ctx, plane, time) {
  const cx = VIEW.width / 2;
  const cy = VIEW.height * 0.62 - plane.pitch * 46;
  const s = 1 + plane.speed / 900;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll * 0.42);
  ctx.scale(s, s);

  // Soft shadow-glow beneath, sells altitude over the ground.
  ctx.fillStyle = 'rgba(30,20,40,0.18)';
  ctx.beginPath(); ctx.ellipse(0, 66, 190, 20, 0, 0, Math.PI * 2); ctx.fill();

  const wing = (side) => {
    const grad = ctx.createLinearGradient(0, 0, side * 252, 0);
    grad.addColorStop(0, '#f3e5cf');
    grad.addColorStop(0.72, '#e8d3ae');
    grad.addColorStop(1, '#c73e2e');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 26, -6);
    ctx.lineTo(side * 248, 26 + plane.roll * side * -14);
    ctx.lineTo(side * 254, 44 + plane.roll * side * -14);
    ctx.lineTo(side * 30, 30);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,50,30,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    // Aileron hinge line and a crimson tip stripe.
    ctx.strokeStyle = 'rgba(90,50,30,0.28)';
    ctx.beginPath();
    ctx.moveTo(side * 120, 12); ctx.lineTo(side * 246, 34 + plane.roll * side * -14); ctx.stroke();
    ctx.fillStyle = '#c73e2e';
    ctx.beginPath();
    ctx.moveTo(side * 208, 20 + plane.roll * side * -12);
    ctx.lineTo(side * 248, 26 + plane.roll * side * -14);
    ctx.lineTo(side * 254, 44 + plane.roll * side * -14);
    ctx.lineTo(side * 214, 38 + plane.roll * side * -12);
    ctx.closePath(); ctx.fill();
  };
  wing(-1); wing(1);

  // Tailplane and fin, crimson with a cream flash.
  ctx.fillStyle = '#e8d3ae';
  ctx.beginPath();
  ctx.moveTo(-88, 58); ctx.lineTo(88, 58); ctx.lineTo(96, 74); ctx.lineTo(-96, 74);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,50,30,0.35)'; ctx.stroke();
  // Fuselage: a tapered body with a crimson cheatline.
  const body = ctx.createLinearGradient(-46, 0, 46, 0);
  body.addColorStop(0, '#c9a87c');
  body.addColorStop(0.32, '#f7ecd4');
  body.addColorStop(0.62, '#f3e5cf');
  body.addColorStop(1, '#b8935f');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(34, -104, 44, -58, 42, -6);
  ctx.bezierCurveTo(40, 40, 24, 66, 0, 70);
  ctx.bezierCurveTo(-24, 66, -40, 40, -42, -6);
  ctx.bezierCurveTo(-44, -58, -34, -104, 0, -118);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,50,30,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#c73e2e';
  ctx.beginPath();
  ctx.moveTo(-42, 6); ctx.quadraticCurveTo(0, 20, 42, 6);
  ctx.lineTo(40, 22); ctx.quadraticCurveTo(0, 36, -40, 22);
  ctx.closePath(); ctx.fill();

  // Fin rises behind the canopy, crimson with the registration flash.
  const fin = ctx.createLinearGradient(0, -78, 0, 62);
  fin.addColorStop(0, '#d94f38'); fin.addColorStop(1, '#a83224');
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-5, 60); ctx.lineTo(-6, -30);
  ctx.quadraticCurveTo(-5, -72, 10, -70);
  ctx.quadraticCurveTo(20, -68, 17, -16);
  ctx.lineTo(10, 60);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,50,30,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#f7f0e1';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.save(); ctx.translate(5, -38); ctx.rotate(0.04);
  ctx.fillText('ES·07', 0, 0); ctx.restore();

  // Glass canopy with a sunset glint and the pilot's silhouette.
  const glass = ctx.createLinearGradient(-24, -96, 24, -34);
  glass.addColorStop(0, '#ffe3b0');
  glass.addColorStop(0.45, '#7fb2c9');
  glass.addColorStop(1, '#2e4a63');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(0, -100);
  ctx.bezierCurveTo(22, -94, 27, -62, 24, -38);
  ctx.quadraticCurveTo(0, -28, -24, -38);
  ctx.bezierCurveTo(-27, -62, -22, -94, 0, -100);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,40,60,0.55)'; ctx.stroke();
  ctx.fillStyle = 'rgba(46,36,44,0.85)';
  ctx.beginPath(); ctx.arc(0, -56, 10.5, 0, Math.PI * 2); ctx.fill(); // helmet
  ctx.fillStyle = 'rgba(255,244,214,0.75)';
  ctx.beginPath(); ctx.ellipse(-9, -78, 5, 13, 0.5, 0, Math.PI * 2); ctx.fill();

  // Engine cowling, exhausts and the blurred propeller disc.
  ctx.fillStyle = '#a83224';
  ctx.beginPath(); ctx.ellipse(0, -112, 27, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(40,30,30,0.8)';
  ctx.beginPath(); ctx.ellipse(-15, -104, 6, 4, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(15, -104, 6, 4, -0.4, 0, Math.PI * 2); ctx.fill();
  const disc = ctx.createRadialGradient(0, -116, 4, 0, -116, 96);
  disc.addColorStop(0, 'rgba(60,50,55,0.05)');
  disc.addColorStop(0.8, 'rgba(60,50,55,0.16)');
  disc.addColorStop(1, 'rgba(60,50,55,0.02)');
  ctx.fillStyle = disc;
  ctx.beginPath(); ctx.ellipse(0, -116, 96, 21, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(50,40,45,0.5)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let b = 0; b < 2; b++) {
    const a = plane.propAngle + b * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -88, -116 + Math.sin(a) * -19);
    ctx.lineTo(Math.cos(a) * 88, -116 + Math.sin(a) * 19);
    ctx.stroke();
  }
  ctx.fillStyle = '#f3e5cf';
  ctx.beginPath(); ctx.ellipse(0, -116, 9, 6, 0, 0, Math.PI * 2); ctx.fill();

  // Fixed gear with spats, when lowered.
  if (plane.gear) {
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#5d5049'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(side * 30, 34); ctx.lineTo(side * 52, 74); ctx.stroke();
      ctx.fillStyle = '#c73e2e';
      ctx.beginPath(); ctx.ellipse(side * 54, 82, 15, 19, side * 0.15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2c2c30';
      ctx.beginPath(); ctx.ellipse(side * 54, 94, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Navigation lights: red port, green starboard, white tail strobe.
  const blink = (Math.sin(time * 5.2) > 0.72) ? 1 : 0.25;
  const navLight = (x, y, colour, a) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, 17);
    g.addColorStop(0, colour); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = a; ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  };
  navLight(-252, 36, 'rgba(255,70,60,0.95)', 0.9);
  navLight(252, 36, 'rgba(80,255,140,0.95)', 0.9);
  navLight(0, 72, 'rgba(255,255,255,0.95)', blink);
  ctx.restore();
}

// ---- cockpit ---------------------------------------------------------------

function gauge(ctx, x, y, r, label, value, min, max, unit, warnAt) {
  const face = ctx.createRadialGradient(x, y - r * 0.3, r * 0.1, x, y, r);
  face.addColorStop(0, '#2b3242'); face.addColorStop(1, '#141926');
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a7a5c'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,200,110,0.25)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(x, y, r - 5, 0, Math.PI * 2); ctx.stroke();
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  for (let i = 0; i <= 10; i++) {
    const a = a0 + ((a1 - a0) * i) / 10;
    const inner = i % 5 === 0 ? r * 0.72 : r * 0.82;
    ctx.strokeStyle = warnAt !== undefined && min + ((max - min) * i) / 10 >= warnAt
      ? PALETTE.danger : '#f3e5cf';
    ctx.lineWidth = i % 5 === 0 ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  const t = clamp((value - min) / (max - min), 0, 1);
  const na = a0 + (a1 - a0) * t;
  ctx.strokeStyle = PALETTE.amber; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(na) * r * 0.16, y - Math.sin(na) * r * 0.16);
  ctx.lineTo(x + Math.cos(na) * r * 0.8, y + Math.sin(na) * r * 0.8);
  ctx.stroke();
  ctx.fillStyle = '#f3e5cf';
  ctx.beginPath(); ctx.arc(x, y, r * 0.09, 0, Math.PI * 2); ctx.fill();
  ctx.font = `600 ${Math.round(r * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(243,229,207,0.85)';
  ctx.fillText(label, x, y + r * 0.52);
  ctx.font = `700 ${Math.round(r * 0.3)}px system-ui, sans-serif`;
  ctx.fillStyle = '#ffe9bd';
  ctx.fillText(`${Math.round(value)}${unit}`, x, y - r * 0.34);
}

function attitudeBall(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(plane.roll);
  const pitchPx = plane.pitch * r * 1.15;
  const sky = ctx.createLinearGradient(0, -r, 0, pitchPx);
  sky.addColorStop(0, '#4a7fb5'); sky.addColorStop(1, '#cfe8f2');
  ctx.fillStyle = sky;
  ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 1.5 + pitchPx);
  const gnd = ctx.createLinearGradient(0, pitchPx, 0, r);
  gnd.addColorStop(0, '#a8763e'); gnd.addColorStop(1, '#6e4a26');
  ctx.fillStyle = gnd;
  ctx.fillRect(-r * 1.5, pitchPx, r * 3, r * 1.5);
  ctx.strokeStyle = '#fff7e0'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r, pitchPx); ctx.lineTo(r, pitchPx); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#8a7a5c'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  // Fixed miniature aircraft symbol.
  ctx.strokeStyle = PALETTE.amber; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.18, y); ctx.lineTo(x - r * 0.18, y + r * 0.14);
  ctx.moveTo(x + r * 0.62, y); ctx.lineTo(x + r * 0.18, y); ctx.lineTo(x + r * 0.18, y + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
}

export function drawCockpit(ctx, plane, controls, time) {
  const W = VIEW.width, H = VIEW.height;
  // Canopy frame pillars and the glareshield.
  ctx.fillStyle = '#232733';
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, H * 0.34); ctx.lineTo(64, H * 0.52);
  ctx.lineTo(150, H); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, H); ctx.lineTo(W, H * 0.34); ctx.lineTo(W - 64, H * 0.52);
  ctx.lineTo(W - 150, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,190,120,0.16)';
  ctx.fillRect(0, H * 0.34, 10, H * 0.4);
  ctx.fillRect(W - 10, H * 0.34, 10, H * 0.4);

  // Instrument panel, warmly backlit.
  const panelY = H * 0.7;
  const panel = ctx.createLinearGradient(0, panelY, 0, H);
  panel.addColorStop(0, '#333a4a'); panel.addColorStop(0.14, '#262c3a'); panel.addColorStop(1, '#171b26');
  ctx.fillStyle = panel;
  ctx.beginPath();
  ctx.moveTo(96, H);
  ctx.quadraticCurveTo(W * 0.5, panelY - 66, W - 96, H);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,110,0.4)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(96, H);
  ctx.quadraticCurveTo(W * 0.5, panelY - 66, W - 96, H);
  ctx.stroke();

  const gy = H * 0.828;
  gauge(ctx, W * 0.325, gy, 60, 'AIRSPEED KT', toKnots(plane.speed), 0, 200, '', 168);
  attitudeBall(ctx, W * 0.5, gy - 8, 66, plane);
  gauge(ctx, W * 0.675, gy, 60, 'ALTITUDE FT', toFeet(plane.y) / 100, 0, 50, '00');
  gauge(ctx, W * 0.185, gy + 10, 42, 'FUEL', plane.fuel * 100, 0, 100, '%');
  gauge(ctx, W * 0.815, gy + 10, 42, 'HEADING', headingDeg(plane.heading), 0, 360, '°');

  // Annunciator lamps: gear, flaps, stall, fuel.
  const lamp = (x, label, on, colour) => {
    ctx.fillStyle = on ? colour : 'rgba(70,76,92,0.9)';
    ctx.beginPath();
    ctx.roundRect(x - 34, H * 0.735, 68, 24, 5);
    ctx.fill();
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = on ? '#1c1408' : 'rgba(200,205,220,0.6)';
    ctx.fillText(label, x, H * 0.735 + 16);
  };
  lamp(W * 0.36, 'GEAR', plane.gear, '#7ee787');
  lamp(W * 0.44, 'FLAPS', plane.flaps, PALETTE.amber);
  lamp(W * 0.56, 'STALL', plane.stalled && Math.sin(time * 9) > -0.2, PALETTE.danger);
  lamp(W * 0.64, 'FUEL LO', plane.fuel < 0.18 && Math.sin(time * 6) > -0.2, PALETTE.danger);

  // Yoke, turning with the pilot's roll input.
  ctx.save();
  ctx.translate(W / 2, H * 1.02);
  ctx.rotate(controls.roll * 0.55 + plane.roll * 0.12);
  ctx.strokeStyle = '#10131c'; ctx.lineWidth = 17; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, 104, Math.PI * 1.16, Math.PI * 1.84); ctx.stroke();
  ctx.strokeStyle = '#3a4152'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, 104, Math.PI * 1.16, Math.PI * 1.84); ctx.stroke();
  ctx.fillStyle = '#262c3a';
  ctx.beginPath(); ctx.roundRect(-30, -118, 60, 30, 9); ctx.fill();
  ctx.fillStyle = PALETTE.amber;
  ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('EMBER', 0, -98);
  ctx.restore();

  // Throttle quadrant on the right.
  const tx = W * 0.925, ty = H * 0.8;
  ctx.fillStyle = '#1b202e';
  ctx.beginPath(); ctx.roundRect(tx - 20, ty - 74, 40, 150, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,110,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
  const knobY = ty + 58 - plane.throttle * 116;
  ctx.strokeStyle = '#8a93a8'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(tx, ty + 62); ctx.lineTo(tx, knobY); ctx.stroke();
  ctx.fillStyle = '#c73e2e';
  ctx.beginPath(); ctx.roundRect(tx - 16, knobY - 11, 32, 22, 7); ctx.fill();
  ctx.font = '700 12px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(243,229,207,0.85)';
  ctx.fillText('THR', tx, ty + 96);
}
