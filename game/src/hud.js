// Heads-up display: compass strip, speed and altitude tapes, target
// guidance, warnings, minimap — plus the menu and debrief screens.

import { VIEW, PALETTE, RUNWAY, clamp, headingDeg, toKnots, toFeet, wrapAngle } from './config.js';
import { project } from './render3d.js';

const FONT = 'system-ui, sans-serif';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12,20,26,0.52)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(174,242,200,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
}

function tape(ctx, x, y, h, value, step, label, format, dangerBelow) {
  panel(ctx, x, y, 86, h);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, 86, h, 9); ctx.clip();
  const pxPer = h / (step * 6);
  const first = Math.floor((value - step * 3) / step) * step;
  ctx.font = `600 15px ${FONT}`; ctx.textAlign = 'right';
  for (let v = first; v <= value + step * 3; v += step) {
    const ty = y + h / 2 - (v - value) * pxPer;
    ctx.strokeStyle = 'rgba(174,242,200,0.6)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + 58, ty); ctx.lineTo(x + 76, ty); ctx.stroke();
    if (v < 0) continue;
    ctx.fillStyle = dangerBelow !== undefined && v < dangerBelow
      ? PALETTE.danger : 'rgba(220,255,235,0.88)';
    ctx.fillText(format(v), x + 52, ty + 5);
  }
  ctx.restore();
  // Current-value window.
  ctx.fillStyle = 'rgba(8,26,20,0.92)';
  ctx.beginPath(); ctx.roundRect(x + 6, y + h / 2 - 19, 74, 38, 6); ctx.fill();
  ctx.strokeStyle = PALETTE.hud; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.font = `800 23px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillStyle = '#eafff2';
  ctx.fillText(format(Math.round(value)), x + 43, y + h / 2 + 8);
  ctx.font = `700 13px ${FONT}`;
  ctx.fillStyle = PALETTE.hud;
  ctx.fillText(label, x + 43, y - 9);
}

export function drawHud(ctx, state) {
  const { plane, mission, rings, nextRing, score, timeLeft, popups, message, time } = state;
  const W = VIEW.width, H = VIEW.height;

  // Compass strip across the top.
  const hdg = headingDeg(plane.heading);
  panel(ctx, W / 2 - 230, 16, 460, 46);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(W / 2 - 230, 16, 460, 46, 9); ctx.clip();
  ctx.font = `700 17px ${FONT}`; ctx.textAlign = 'center';
  const cardinals = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -75; d <= 75; d += 5) {
    const deg = Math.round((hdg + d) / 5) * 5;
    const shown = ((deg % 360) + 360) % 360;
    const x = W / 2 + (deg - hdg) * 3.1;
    const major = shown % 45 === 0;
    ctx.strokeStyle = 'rgba(174,242,200,0.75)'; ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(x, 50); ctx.lineTo(x, major ? 34 : 42); ctx.stroke();
    if (major) {
      ctx.fillStyle = shown === 0 ? PALETTE.amber : '#eafff2';
      ctx.fillText(cardinals[shown], x, 31);
    } else if (shown % 30 === 0) {
      ctx.font = `600 12px ${FONT}`;
      ctx.fillStyle = 'rgba(220,255,235,0.75)';
      ctx.fillText(String(shown / 10).padStart(2, '0'), x, 31);
      ctx.font = `700 17px ${FONT}`;
    }
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, 64); ctx.lineTo(W / 2 + 8, 64); ctx.lineTo(W / 2, 52);
  ctx.closePath(); ctx.fill();
  ctx.font = `800 19px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillStyle = '#0c141a';
  ctx.beginPath(); ctx.roundRect(W / 2 - 42, 68, 84, 30, 6); ctx.fill();
  ctx.strokeStyle = PALETTE.amber; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#ffe9bd';
  ctx.fillText(`HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, W / 2, 90);

  // Speed and altitude tapes.
  tape(ctx, 26, H * 0.3, 288, toKnots(plane.speed), 20, 'SPD KT',
    (v) => String(Math.max(0, v)), 52);
  tape(ctx, W - 112, H * 0.3, 288, toFeet(plane.y), 200, 'ALT FT',
    (v) => String(Math.max(0, v)));

  // Vertical-speed caret beside the altitude tape.
  const vs = plane.sinkRate * 196.85;
  ctx.font = `700 15px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillStyle = vs < -700 ? PALETTE.danger : PALETTE.hud;
  ctx.fillText(`${vs >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(vs / 10) * 10)} fpm`, W - 69, H * 0.3 - 32);

  // Mission card, top-left.
  panel(ctx, 26, 16, 300, 104);
  ctx.textAlign = 'left';
  ctx.font = `800 19px ${FONT}`; ctx.fillStyle = '#ffe9bd';
  ctx.fillText(mission.name.toUpperCase(), 42, 44);
  ctx.font = `600 16px ${FONT}`; ctx.fillStyle = '#eafff2';
  const objective = nextRing < rings.length
    ? `RING ${nextRing + 1} OF ${rings.length}` : 'LAND ON RUNWAY 09';
  ctx.fillText(objective, 42, 70);
  for (let i = 0; i < rings.length; i++) {
    ctx.beginPath();
    ctx.arc(52 + i * 26, 96, 8, 0, Math.PI * 2);
    ctx.strokeStyle = i < nextRing ? '#7ee787' : i === nextRing ? PALETTE.gold : 'rgba(174,242,200,0.4)';
    ctx.lineWidth = 3; ctx.stroke();
    if (i < nextRing) {
      ctx.fillStyle = '#7ee787'; ctx.font = `800 12px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText('✓', 52 + i * 26, 100); ctx.textAlign = 'left';
    }
  }

  // Score and clock, top-right.
  panel(ctx, W - 252, 16, 226, 104);
  ctx.textAlign = 'right';
  ctx.font = `800 30px ${FONT}`; ctx.fillStyle = '#ffe9bd';
  ctx.fillText(score.toLocaleString('en-US'), W - 44, 54);
  ctx.font = `700 14px ${FONT}`; ctx.fillStyle = PALETTE.hud;
  ctx.fillText('SCORE', W - 44, 76);
  const mins = Math.floor(timeLeft / 60), secs = Math.floor(timeLeft % 60);
  ctx.font = `700 19px ${FONT}`;
  ctx.fillStyle = timeLeft < 45 ? PALETTE.danger : '#eafff2';
  ctx.fillText(`BONUS CLOCK ${mins}:${String(secs).padStart(2, '0')}`, W - 44, 104);

  // Throttle, fuel and hull bars, bottom-left.
  const bar = (y, label, frac, colour) => {
    ctx.font = `700 14px ${FONT}`; ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hud;
    ctx.fillText(label, 26, y + 5);
    ctx.fillStyle = 'rgba(12,20,26,0.6)';
    ctx.beginPath(); ctx.roundRect(96, y - 9, 190, 17, 5); ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.roundRect(98, y - 7, 186 * clamp(frac, 0, 1), 13, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(174,242,200,0.4)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(96, y - 9, 190, 17, 5); ctx.stroke();
  };
  if (state.view !== 'cockpit') { // the cockpit gauges already show these
    bar(H - 96, 'THR', plane.throttle, PALETTE.amber);
    bar(H - 68, 'FUEL', plane.fuel, plane.fuel < 0.18 ? PALETTE.danger : '#7ee787');
    bar(H - 40, 'HULL', plane.hull / 100, plane.hull < 40 ? PALETTE.danger : PALETTE.teal);
  }

  // Centre reticle and flight-path marker.
  ctx.strokeStyle = 'rgba(234,255,242,0.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(W / 2, H / 2, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 34, H / 2); ctx.lineTo(W / 2 - 20, H / 2);
  ctx.moveTo(W / 2 + 20, H / 2); ctx.lineTo(W / 2 + 34, H / 2);
  ctx.moveTo(W / 2, H / 2 - 34); ctx.lineTo(W / 2, H / 2 - 20);
  ctx.stroke();
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath(); ctx.arc(W / 2, H / 2, 2.6, 0, Math.PI * 2); ctx.fill();

  // Target guidance: diamond on the objective, arrow when off-screen.
  const target = nextRing < rings.length ? rings[nextRing]
    : { x: RUNWAY.x + 200, y: RUNWAY.elevation + 30, z: RUNWAY.z };
  const dist = Math.hypot(target.x - plane.x, target.y - plane.y, target.z - plane.z);
  const tp = project(state.cam, target.x, target.y, target.z);
  const label = nextRing < rings.length ? `RING ${nextRing + 1}` : 'RWY 09';
  ctx.font = `800 17px ${FONT}`; ctx.textAlign = 'center';
  if (tp && tp.x > 60 && tp.x < W - 60 && tp.y > 90 && tp.y < H - 60) {
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(tp.x, tp.y - 20); ctx.lineTo(tp.x + 20, tp.y);
    ctx.lineTo(tp.x, tp.y + 20); ctx.lineTo(tp.x - 20, tp.y);
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = '#ffe9bd';
    ctx.fillText(`${label} · ${Math.round(dist)}m`, tp.x, tp.y - 30);
  } else {
    const bearing = Math.atan2(target.x - plane.x, -(target.z - plane.z));
    const rel = wrapAngle(bearing - plane.heading);
    const ax = W / 2 + Math.sin(rel) * 330;
    const ay = H / 2 - Math.cos(rel) * 190 + 40;
    ctx.save();
    ctx.translate(ax, ay); ctx.rotate(rel);
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.moveTo(0, -22); ctx.lineTo(13, 12); ctx.lineTo(0, 4); ctx.lineTo(-13, 12);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffe9bd';
    ctx.fillText(`${label} · ${Math.round(dist)}m`, ax, ay + 40);
  }

  // Warnings, centre-top under the compass.
  const warnings = [];
  if (plane.stalled) warnings.push('STALL — NOSE DOWN, ADD POWER');
  if (plane.engineOut) warnings.push('ENGINE OUT — GLIDE TO THE STRIP');
  else if (plane.fuel < 0.15) warnings.push('LOW FUEL');
  if (plane.speed > 104) warnings.push('OVERSPEED — HULL STRAIN');
  if (plane.y - state.groundBelow < 55 && plane.sinkRate < -7) warnings.push('TERRAIN — PULL UP');
  warnings.forEach((w, i) => {
    if (Math.sin(time * 7 + i) < -0.55) return;
    ctx.font = `800 21px ${FONT}`; ctx.textAlign = 'center';
    const wdt = ctx.measureText(w).width + 36;
    ctx.fillStyle = 'rgba(80,14,14,0.72)';
    ctx.beginPath(); ctx.roundRect(W / 2 - wdt / 2, 112 + i * 40, wdt, 34, 7); ctx.fill();
    ctx.strokeStyle = PALETTE.danger; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#ffe1e1';
    ctx.fillText(w, W / 2, 136 + i * 40);
  });

  // Score popups rising from the reticle.
  for (const pop of popups) {
    ctx.globalAlpha = clamp(pop.life, 0, 1);
    ctx.font = `800 ${pop.size}px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillStyle = pop.colour;
    ctx.strokeStyle = 'rgba(20,16,8,0.7)'; ctx.lineWidth = 4;
    ctx.strokeText(pop.text, W / 2, pop.y);
    ctx.fillText(pop.text, W / 2, pop.y);
  }
  ctx.globalAlpha = 1;

  if (message) {
    ctx.font = `700 20px ${FONT}`; ctx.textAlign = 'center';
    const wdt = ctx.measureText(message).width + 40;
    ctx.fillStyle = 'rgba(12,20,26,0.66)';
    const msgY = state.view === 'cockpit' ? H - 254 : H - 92;
    ctx.beginPath(); ctx.roundRect(W / 2 - wdt / 2, msgY, wdt, 38, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,200,110,0.5)'; ctx.stroke();
    ctx.fillStyle = '#ffe9bd';
    ctx.fillText(message, W / 2, msgY + 25);
  }

  drawMinimap(ctx, state);
}

function drawMinimap(ctx, state) {
  const { plane, rings, nextRing } = state;
  const cx = VIEW.width - 118, cy = VIEW.height - 118, r = 88, scale = r / 3400;
  ctx.fillStyle = 'rgba(10,24,34,0.62)';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(174,242,200,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 2, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = 'rgba(93,156,78,0.85)';
  ctx.beginPath(); ctx.ellipse(cx, cy, r * 0.78, r * 0.74, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(47,107,60,0.9)';
  ctx.beginPath(); ctx.ellipse(cx + 18, cy - 24, r * 0.34, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f2eee2'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx + RUNWAY.x * scale, cy + RUNWAY.z * scale);
  ctx.lineTo(cx + (RUNWAY.x + RUNWAY.length) * scale, cy + RUNWAY.z * scale);
  ctx.stroke();
  rings.forEach((ring, i) => {
    ctx.beginPath();
    ctx.arc(cx + ring.x * scale, cy + ring.z * scale, i === nextRing ? 6 : 4, 0, Math.PI * 2);
    ctx.strokeStyle = i < nextRing ? '#7ee787' : i === nextRing ? PALETTE.gold : 'rgba(62,230,196,0.8)';
    ctx.lineWidth = 2.4; ctx.stroke();
  });
  ctx.restore();
  ctx.font = `800 14px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.amber;
  ctx.fillText('N', cx, cy - r + 17);
  ctx.save();
  ctx.translate(cx + plane.x * scale, cy + plane.z * scale);
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#fff7e0';
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(6, 8); ctx.lineTo(0, 4); ctx.lineTo(-6, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// ---- screens ---------------------------------------------------------------

export function drawMenu(ctx, missions, selected, time) {
  const W = VIEW.width, H = VIEW.height;
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(16,18,34,0.42)');
  shade.addColorStop(0.55, 'rgba(16,18,34,0.08)');
  shade.addColorStop(1, 'rgba(16,18,34,0.66)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center';
  ctx.font = `900 92px ${FONT}`;
  ctx.fillStyle = 'rgba(40,20,10,0.55)';
  ctx.fillText('EMBER SKIES', W / 2 + 4, 138);
  const title = ctx.createLinearGradient(0, 60, 0, 140);
  title.addColorStop(0, '#fff3d6'); title.addColorStop(0.6, '#ffc857'); title.addColorStop(1, '#ff7a3c');
  ctx.fillStyle = title;
  ctx.fillText('EMBER SKIES', W / 2, 134);
  ctx.font = `600 24px ${FONT}`;
  ctx.fillStyle = '#ffe9bd';
  ctx.fillText('Golden-hour ring runs over Ember Island — thread the rings, grease the landing.', W / 2, 178);

  missions.forEach((m, i) => {
    const x = W / 2 - 470 + i * 320, y = 408, w = 300, h = 168;
    const active = i === selected;
    ctx.fillStyle = active ? 'rgba(46,32,20,0.88)' : 'rgba(14,20,30,0.78)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
    ctx.strokeStyle = active ? PALETTE.gold : 'rgba(174,242,200,0.35)';
    ctx.lineWidth = active ? 3 : 1.6; ctx.stroke();
    ctx.textAlign = 'left';
    ctx.font = `800 15px ${FONT}`; ctx.fillStyle = PALETTE.amber;
    ctx.fillText(`SORTIE ${i + 1} — PRESS ${i + 1}`, x + 20, y + 34);
    ctx.font = `800 24px ${FONT}`; ctx.fillStyle = '#fff7e0';
    ctx.fillText(m.name, x + 20, y + 68);
    ctx.font = `500 16px ${FONT}`; ctx.fillStyle = 'rgba(234,255,242,0.88)';
    wrapText(ctx, m.brief, x + 20, y + 96, w - 40, 21);
    ctx.font = `700 15px ${FONT}`; ctx.fillStyle = PALETTE.hud;
    ctx.fillText(`${m.rings.length} rings · fuel ${Math.round(m.fuel * 100)}%`, x + 20, y + h - 18);
  });

  const pulse = 0.75 + Math.sin(time * 3.4) * 0.25;
  ctx.textAlign = 'center';
  ctx.font = `800 30px ${FONT}`;
  ctx.fillStyle = `rgba(255,233,189,${pulse})`;
  ctx.fillText('PRESS ENTER TO FLY', W / 2, 640);
  ctx.font = `600 17px ${FONT}`;
  ctx.fillStyle = 'rgba(234,255,242,0.9)';
  ctx.fillText('Arrows / WASD fly · Shift & Ctrl throttle · mouse hold steers · wheel throttle', W / 2, 674);
  ctx.fillText('C cockpit · F flaps · G gear · Space brake · P pause · M mute', W / 2, 700);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxWidth && line) {
      ctx.fillText(line, x, cy); cy += lineHeight; line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) ctx.fillText(line, x, cy);
}

export function drawDebrief(ctx, result) {
  const W = VIEW.width, H = VIEW.height;
  ctx.fillStyle = 'rgba(12,14,26,0.62)';
  ctx.fillRect(0, 0, W, H);
  const x = W / 2 - 330, y = 118, w = 660, h = 470;
  ctx.fillStyle = 'rgba(20,24,38,0.94)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = `900 46px ${FONT}`;
  ctx.fillStyle = result.landed ? '#7ee787' : PALETTE.danger;
  ctx.fillText(result.headline, W / 2, y + 72);
  ctx.font = `600 20px ${FONT}`; ctx.fillStyle = '#ffe9bd';
  ctx.fillText(result.subline, W / 2, y + 108);
  ctx.font = `600 21px ${FONT}`; ctx.textAlign = 'left';
  result.lines.forEach((line, i) => {
    ctx.fillStyle = 'rgba(234,255,242,0.92)';
    ctx.fillText(line[0], x + 64, y + 168 + i * 38);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffe9bd';
    ctx.fillText(line[1], x + w - 64, y + 168 + i * 38);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.font = `900 54px ${FONT}`; ctx.fillStyle = PALETTE.gold;
  ctx.fillText(result.score.toLocaleString('en-US'), W / 2, y + h - 88);
  ctx.font = `800 24px ${FONT}`; ctx.fillStyle = '#eafff2';
  ctx.fillText(result.grade, W / 2, y + h - 52);
  ctx.font = `600 18px ${FONT}`; ctx.fillStyle = 'rgba(234,255,242,0.85)';
  ctx.fillText('ENTER fly again · ESC back to sorties', W / 2, y + h + 44);
}

export function drawPaused(ctx) {
  const W = VIEW.width, H = VIEW.height;
  ctx.fillStyle = 'rgba(12,14,26,0.5)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.font = `900 64px ${FONT}`; ctx.fillStyle = '#ffe9bd';
  ctx.fillText('PAUSED', W / 2, H / 2 - 10);
  ctx.font = `600 20px ${FONT}`; ctx.fillStyle = '#eafff2';
  ctx.fillText('P resume · R restart sortie · ESC menu', W / 2, H / 2 + 36);
}
