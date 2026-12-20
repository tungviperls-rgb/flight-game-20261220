// Red Mesa Canyon Run — a midday desert-canyon flight game.
// Chase + cockpit cameras, software-projected canyon terrain, ring course,
// a plateau airstrip landing bonus, full HUD (ALT / SPD / HDG, compass, minimap).
(function () {
  'use strict';
  var W = window.RedMesaWorld;
  var clamp = W.clamp, lerp = W.lerp;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var VW = 1280, VH = 720;
  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    VW = canvas.width; VH = canvas.height;
  }
  window.addEventListener('resize', resize);
  resize();

  var params = new URLSearchParams(window.location.search);
  var SHOT = params.get('shot'); // deterministic screenshot presets: ?shot=1..4

  // ---- plane state -------------------------------------------------------
  var plane, cam, game;
  function resetGame() {
    plane = {
      x: W.riverX(650), y: 185, z: 650,
      yaw: 0, pitch: 0.02, roll: 0, speed: 58, throttle: 0.62, prop: 0
    };
    // yaw convention: forward = (sin(yaw), ., -cos(yaw)); north = 0.
    // Aim from the canyon mouth straight at Gate 1.
    plane.yaw = Math.atan2(W.RINGS[0].x - plane.x, -(W.RINGS[0].z - plane.z));
    game = {
      started: !!SHOT, crashed: 0, landed: false, score: 0,
      ring: 0, time: 0, message: '', messageT: 0, shake: 0
    };
    cam = { mode: 'chase' };
  }
  resetGame();

  // ---- input -------------------------------------------------------------
  var keys = {};
  var mouse = { x: 0, y: 0, active: false };
  window.addEventListener('keydown', function (e) {
    keys[e.code] = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
    if (e.code === 'KeyC') cam.mode = cam.mode === 'chase' ? 'cockpit' : 'chase';
    if (e.code === 'KeyR') resetGame(), game.started = true;
    if (e.code === 'Enter' || e.code === 'Space') startIfNeeded();
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });
  canvas.addEventListener('mousemove', function (e) {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener('mousedown', startIfNeeded);
  function startIfNeeded() {
    if (!game.started) {
      game.started = true;
      var el = document.getElementById('overlay');
      if (el) el.style.display = 'none';
    }
  }
  if (SHOT) {
    var ov = document.getElementById('overlay');
    if (ov) ov.style.display = 'none';
  }

  // ---- screenshot presets (real game state, frozen for capture) ----------
  function applyShot(n) {
    var r = W.RINGS;
    if (n === '1') { // chase: canyon, river, gold ring dead ahead
      plane.x = W.riverX(-170); plane.y = 102; plane.z = -170;
      plane.yaw = Math.atan2(r[0].x - plane.x, -(r[0].z - plane.z));
      plane.pitch = -0.03; plane.roll = 0.16; plane.speed = 64; plane.throttle = 0.7;
      game.ring = 0; game.score = 0; game.time = 24; cam.mode = 'chase';
    } else if (n === '2') { // cockpit: instruments lit, ring + canyon ahead
      plane.x = W.riverX(-2830); plane.y = 150; plane.z = -2830;
      plane.yaw = Math.atan2(r[4].x - plane.x, -(r[4].z - plane.z));
      plane.pitch = 0.01; plane.roll = -0.10; plane.speed = 71; plane.throttle = 0.78;
      game.ring = 4; game.score = 2000; game.time = 118; cam.mode = 'cockpit';
    } else if (n === '3') { // high chase over the mesas toward the airstrip
      plane.x = 470; plane.y = 465; plane.z = -1980;
      plane.yaw = Math.atan2(W.RUNWAY.x - plane.x, -(W.RUNWAY.z - plane.z));
      plane.pitch = -0.05; plane.roll = 0.22; plane.speed = 82; plane.throttle = 0.85;
      game.ring = 3; game.score = 1500; game.time = 132; cam.mode = 'chase';
    } else { // low banking run, several rings strung down the canyon
      plane.x = W.riverX(-2240) + 30; plane.y = 96; plane.z = -2240;
      plane.yaw = Math.atan2(r[3].x - plane.x, -(r[3].z - plane.z));
      plane.pitch = 0.04; plane.roll = -0.42; plane.speed = 76; plane.throttle = 0.82;
      game.ring = 3; game.score = 1500; game.time = 96; cam.mode = 'chase';
    }
    plane.prop = 0.35;
    game.message = n === '3' ? 'Airstrip ahead — land for +1000' : '';
    game.messageT = 3;
  }
  if (SHOT) applyShot(SHOT);

  // ---- camera + projection ----------------------------------------------
  var F = { x: 0, y: 0, z: -1 }, R = { x: 1, y: 0, z: 0 }, U = { x: 0, y: 1, z: 0 };
  var camPos = { x: 0, y: 0, z: 0 };
  function forwardVec(yaw, pitch) {
    return {
      x: Math.sin(yaw) * Math.cos(pitch),
      y: Math.sin(pitch),
      z: -Math.cos(yaw) * Math.cos(pitch)
    };
  }
  function updateCamera() {
    var f = forwardVec(plane.yaw, plane.pitch);
    var rollVis = plane.roll * (cam.mode === 'cockpit' ? 0.88 : 0.62);
    var r0 = norm(cross(f, { x: 0, y: 1, z: 0 }));
    var u0 = cross(r0, f);
    var c = Math.cos(rollVis), s = Math.sin(rollVis);
    R = { x: r0.x * c + u0.x * s, y: r0.y * c + u0.y * s, z: r0.z * c + u0.z * s };
    U = { x: -r0.x * s + u0.x * c, y: -r0.y * s + u0.y * c, z: -r0.z * s + u0.z * c };
    F = f;
    if (cam.mode === 'cockpit') {
      camPos = { x: plane.x + f.x * 2, y: plane.y + 2.2, z: plane.z + f.z * 2 };
    } else {
      var back = 34, up = 11;
      camPos = {
        x: plane.x - f.x * back + U.x * up,
        y: plane.y - f.y * back + up,
        z: plane.z - f.z * back + U.z * up
      };
    }
    if (game.shake > 0) {
      camPos.y += (Math.random() - 0.5) * game.shake;
      camPos.x += (Math.random() - 0.5) * game.shake;
    }
  }
  function cross(a, b) {
    return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
  }
  function norm(v) {
    var l = Math.hypot(v.x, v.y, v.z) || 1;
    return { x: v.x / l, y: v.y / l, z: v.z / l };
  }
  var focal = 900;
  function project(x, y, z) {
    var dx = x - camPos.x, dy = y - camPos.y, dz = z - camPos.z;
    var cz = dx * F.x + dy * F.y + dz * F.z;
    var cx = dx * R.x + dy * R.y + dz * R.z;
    var cy = dx * U.x + dy * U.y + dz * U.z;
    return {
      x: VW / 2 + (cx / cz) * focal,
      y: VH / 2 - (cy / cz) * focal,
      z: cz
    };
  }

  // ---- physics -----------------------------------------------------------
  function step(dt) {
    if (!game.started || SHOT) return;
    game.time += dt;
    if (game.messageT > 0) game.messageT -= dt;
    if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 6);

    var pitchIn = 0, rollIn = 0;
    if (keys.ArrowUp) pitchIn -= 1;      // push nose down
    if (keys.ArrowDown) pitchIn += 1;    // pull nose up
    if (keys.ArrowLeft || keys.KeyA) rollIn -= 1;
    if (keys.ArrowRight || keys.KeyD) rollIn += 1;
    if (mouse.active && !keys.ArrowLeft && !keys.ArrowRight) {
      rollIn += clamp(mouse.x * 1.6, -1, 1);
      pitchIn += clamp(-mouse.y * 1.2, -1, 1);
    }
    if (keys.KeyW || keys.ShiftLeft) plane.throttle = clamp(plane.throttle + dt * 0.45, 0, 1);
    if (keys.KeyS || keys.ControlLeft) plane.throttle = clamp(plane.throttle - dt * 0.45, 0, 1);

    plane.roll = clamp(plane.roll + rollIn * dt * 2.4 - plane.roll * dt * (rollIn ? 0.25 : 1.5), -1.15, 1.15);
    plane.pitch = clamp(plane.pitch + pitchIn * dt * 0.85, -0.62, 0.55);

    var targetSpeed = 26 + plane.throttle * 78 - Math.sin(plane.pitch) * 26;
    plane.speed += (targetSpeed - plane.speed) * Math.min(1, dt * 0.55);
    if (plane.speed < 34) plane.pitch = clamp(plane.pitch - dt * 0.5, -0.62, 0.55); // stall drop

    plane.yaw += Math.sin(plane.roll) * dt * (26 / Math.max(30, plane.speed)) * 1.55;
    var f = forwardVec(plane.yaw, plane.pitch);
    plane.x += f.x * plane.speed * dt;
    plane.y += f.y * plane.speed * dt;
    plane.z += f.z * plane.speed * dt;
    plane.y = Math.min(plane.y, 900);
    plane.prop += dt * (6 + plane.throttle * 55);

    // Desert thermals: sun-baked mesa tops breathe rising air. Riding one
    // lifts the plane for free — the intended way to climb out of the canyon
    // toward the airstrip without bleeding speed in a steep climb.
    var overMesa = Math.abs(plane.x - W.riverX(plane.z)) > 460;
    if (overMesa && plane.y < 560 && plane.y > W.terrainHeight(plane.x, plane.z) + 24) {
      plane.y += 9.5 * dt;
      game.thermalCd = (game.thermalCd || 0) - dt;
      if (game.thermalCd <= 0 && game.messageT <= 0) {
        game.message = 'Thermal! Rising air over the mesa ↑';
        game.messageT = 2.2;
        game.thermalCd = 14;
      }
    }

    // Ring course: fly through the gold gate.
    var ring = W.RINGS[game.ring];
    if (ring) {
      var d = Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z);
      if (d < ring.r * 0.92) {
        game.score += 500;
        game.ring += 1;
        game.message = game.ring >= W.RINGS.length
          ? 'Course complete! Land at the airstrip for +1000'
          : 'Gate ' + game.ring + ' of ' + W.RINGS.length + '  +500';
        game.messageT = 2.6;
      }
    }
    // Airstrip landing bonus: slow, flat, over the strip.
    var rw = W.RUNWAY;
    if (!game.landed
      && Math.abs(plane.x - rw.x) < rw.wid * 0.7
      && Math.abs(plane.z - rw.z) < rw.len * 0.5
      && plane.y < rw.elev + 9 && plane.speed < 52 && Math.abs(plane.pitch) < 0.14) {
      game.landed = true;
      game.score += 1000;
      game.message = 'Touchdown at Red Mesa Strip  +1000';
      game.messageT = 3.5;
      plane.throttle = 0.25;
    }
    // Terrain collision.
    var ground = W.terrainHeight(plane.x, plane.z);
    var onStrip = Math.abs(plane.x - rw.x) < rw.wid * 0.8 && Math.abs(plane.z - rw.z) < rw.len * 0.55;
    if (plane.y < ground + 3) {
      if (onStrip && plane.speed < 58) {
        plane.y = ground + 3;
        plane.pitch = Math.max(plane.pitch, 0);
      } else {
        game.crashed += 1;
        game.shake = 3;
        game.message = 'You clipped the canyon — back to the start (R)';
        game.messageT = 3;
        var keepScore = game.score, keepRing = game.ring;
        resetGame();
        game.started = true; game.score = keepScore; game.ring = keepRing;
        game.message = 'You clipped the canyon — back to the start (R)';
        game.messageT = 3;
      }
    }
  }

  // ---- scenery drawing ---------------------------------------------------
  var STRATA = ['#8f3b22', '#a84a26', '#bf5c2e', '#cf7138', '#dd8a4a', '#e8a860', '#f0c084'];
  function terrainColor(x, z, h, slope) {
    var dRiver = Math.abs(x - W.riverX(z));
    if (dRiver < 95) return '#dcb078';                       // sandy canyon floor (river ribbon drawn over it)
    var band = Math.abs(Math.floor(h / 24)) % STRATA.length;
    var c = STRATA[band];
    if (h > 300) c = '#e9b878';                              // sun-bleached mesa tops
    if (slope > 0.85) c = '#7c331e';                         // shadowed cliff faces
    return c;
  }

  function drawSky() {
    var g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#2e7fd9');
    g.addColorStop(0.42, '#7ec3ee');
    g.addColorStop(0.62, '#cfeaf7');
    g.addColorStop(0.72, '#f7e3bc');
    g.addColorStop(1, '#e8b878');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VW, VH);
    // Midday sun, high and to the east.
    var sun = project(camPos.x + 2600, camPos.y + 2400, camPos.z - 5200);
    if (sun.z > 0) {
      var rg = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 190);
      rg.addColorStop(0, 'rgba(255,252,220,0.95)');
      rg.addColorStop(0.18, 'rgba(255,240,180,0.55)');
      rg.addColorStop(1, 'rgba(255,240,180,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(sun.x - 200, sun.y - 200, 400, 400);
      ctx.fillStyle = '#fffbe8';
      ctx.beginPath(); ctx.arc(sun.x, sun.y, 30, 0, Math.PI * 2); ctx.fill();
    }
    // Distant mesa silhouettes (parallax layers keyed to heading).
    drawMesaLayer(0.30, '#c08aa0', 0.38, 62);
    drawMesaLayer(0.52, '#a85a40', 0.55, 88);
  }
  function drawMesaLayer(par, color, alpha, amp) {
    var horizon = VH * 0.56 - Math.sin(plane.pitch) * VH * 0.55;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-40, VH);
    for (var sx = -40; sx <= VW + 40; sx += 26) {
      var a = plane.yaw * par + sx / VW * 1.5;
      var h = amp * (0.45 + 0.55 * Math.abs(Math.sin(a * 3.1 + par * 9)) * Math.abs(Math.sin(a * 1.3)));
      var flat = Math.round(h / 26) * 26; // flat tops
      ctx.lineTo(sx, horizon - flat);
    }
    ctx.lineTo(VW + 40, VH);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawTerrain() {
    var stepM = 36, N = 80;
    var cx = Math.round(camPos.x / stepM) * stepM;
    var cz = Math.round(camPos.z / stepM) * stepM;
    var quads = [];
    var heights = [];
    for (var iz = 0; iz <= N; iz++) {
      heights[iz] = [];
      for (var ix = 0; ix <= N; ix++) {
        var x = cx + (ix - N / 2) * stepM;
        var z = cz + (iz - N / 2) * stepM;
        heights[iz][ix] = W.terrainHeight(x, z);
      }
    }
    for (var j = 0; j < N; j++) {
      for (var i = 0; i < N; i++) {
        var x0 = cx + (i - N / 2) * stepM, z0 = cz + (j - N / 2) * stepM;
        var pts = [
          [x0, heights[j][i], z0],
          [x0 + stepM, heights[j][i + 1], z0],
          [x0 + stepM, heights[j + 1][i + 1], z0 + stepM],
          [x0, heights[j + 1][i], z0 + stepM]
        ];
        var proj = [], ok = true, zSum = 0, hSum = 0;
        for (var k = 0; k < 4; k++) {
          var p = project(pts[k][0], pts[k][1], pts[k][2]);
          if (p.z < 4) { ok = false; break; }
          proj.push(p); zSum += p.z; hSum += pts[k][1];
        }
        if (!ok) continue;
        var slope = Math.abs(heights[j][i] - heights[j + 1][i + 1]) / stepM;
        quads.push({
          proj: proj, z: zSum / 4,
          color: terrainColor(x0 + stepM / 2, z0 + stepM / 2, hSum / 4, slope)
        });
      }
    }
    collectRiverQuads(quads);
    quads.sort(function (a, b) { return b.z - a.z; });
    for (var q = 0; q < quads.length; q++) {
      var quad = quads[q];
      // Distance haze toward the horizon colour.
      var haze = clamp((quad.z - 900) / 2600, 0, 0.62);
      ctx.fillStyle = quad.color;
      ctx.beginPath();
      ctx.moveTo(quad.proj[0].x, quad.proj[0].y);
      for (var m = 1; m < 4; m++) ctx.lineTo(quad.proj[m].x, quad.proj[m].y);
      ctx.closePath();
      ctx.fill();
      if (haze > 0.03) {
        ctx.fillStyle = 'rgba(207,234,247,' + haze.toFixed(3) + ')';
        ctx.fill();
      }
    }
  }


  // The river is a smooth ribbon over the canyon floor (segmented along z),
  // so it reads as one continuous turquoise band instead of terrain facets.
  function collectRiverQuads(quads) {
    var seg = 22;
    var zFar = Math.round((camPos.z - 3800) / seg) * seg;
    var zNear = camPos.z + 500;
    var layers = [
      { half: 70, y: 20.0, colors: ['#ecd29c', '#e6cf9a'] },   // sand banks
      { half: 44, y: 20.8, colors: ['#22b8ac', '#1cab9f'] },   // water
      { half: 18, y: 21.4, colors: ['#5fd8cc', '#4ccfc2'] }    // bright current
    ];
    var idx = 0;
    for (var z = zFar; z < zNear; z += seg, idx++) {
      var xA = W.riverX(z), xB = W.riverX(z + seg);
      for (var li = 0; li < layers.length; li++) {
        var layer = layers[li];
        var pts = [
          project(xA - layer.half, layer.y, z),
          project(xA + layer.half, layer.y, z),
          project(xB + layer.half, layer.y, z + seg),
          project(xB - layer.half, layer.y, z + seg)
        ];
        // Skip segments touching the near plane — they streak across the frame.
        if (pts.some(function (pt) {
          return pt.z < 26 || Math.abs(pt.x) > VW * 2.2 || Math.abs(pt.y) > VH * 2.2;
        })) continue;
        var zAvg = (pts[0].z + pts[1].z + pts[2].z + pts[3].z) / 4;
        // Bias nearer in the painter sort: the ribbon floats above the canyon
        // floor, so floor facets whose centres happen to be closer must not
        // stripe over it — while real canyon walls (much nearer) still occlude.
        // Per-layer epsilon keeps bank < water < current within a segment.
        quads.push({ proj: pts, z: zAvg - 95 - li, color: layer.colors[Math.abs(idx) % 2] });
      }
    }
  }

  function drawRunway() {
    var rw = W.RUNWAY;
    var corners = [
      [rw.x - rw.wid / 2, rw.elev + 0.6, rw.z - rw.len / 2],
      [rw.x + rw.wid / 2, rw.elev + 0.6, rw.z - rw.len / 2],
      [rw.x + rw.wid / 2, rw.elev + 0.6, rw.z + rw.len / 2],
      [rw.x - rw.wid / 2, rw.elev + 0.6, rw.z + rw.len / 2]
    ];
    var proj = corners.map(function (c) { return project(c[0], c[1], c[2]); });
    if (proj.some(function (p) { return p.z < 4; })) return;
    poly(proj, '#3c4148');
    // Centreline dashes + threshold bars.
    ctx.strokeStyle = '#f5f2e4';
    for (var i = 0; i < 12; i++) {
      var zA = rw.z - rw.len / 2 + 40 + i * 58;
      line3(rw.x, rw.elev + 1, zA, rw.x, rw.elev + 1, zA + 30, '#f5f2e4', 3);
    }
    for (var s = -2; s <= 2; s++) {
      if (s === 0) continue;
      line3(rw.x + s * 11, rw.elev + 1, rw.z + rw.len / 2 - 46,
            rw.x + s * 11, rw.elev + 1, rw.z + rw.len / 2 - 8, '#ffffff', 4);
    }
    // Edge lights.
    for (var e = 0; e <= 10; e++) {
      var zz = rw.z - rw.len / 2 + e * (rw.len / 10);
      dot3(rw.x - rw.wid / 2 - 3, rw.elev + 2, zz, '#ffd34d', 3.2);
      dot3(rw.x + rw.wid / 2 + 3, rw.elev + 2, zz, '#ffd34d', 3.2);
    }
    // Hangar + windsock beside the strip.
    drawBox(rw.x + 120, rw.elev, rw.z + 120, 70, 26, 46, '#b8452c', '#8f3520');
    drawBox(rw.x + 118, rw.elev, rw.z - 40, 44, 18, 34, '#e8e2d2', '#c9bfa6');
    var wp = project(rw.x - 70, rw.elev + 26, rw.z + 200);
    var wb = project(rw.x - 70, rw.elev, rw.z + 200);
    if (wp.z > 4) {
      ctx.strokeStyle = '#eeeeee'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(wb.x, wb.y); ctx.lineTo(wp.x, wp.y); ctx.stroke();
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath();
      ctx.moveTo(wp.x, wp.y);
      ctx.lineTo(wp.x + 26, wp.y + 5);
      ctx.lineTo(wp.x, wp.y + 11);
      ctx.closePath(); ctx.fill();
    }
  }
  function poly(proj, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(proj[0].x, proj[0].y);
    for (var i = 1; i < proj.length; i++) ctx.lineTo(proj[i].x, proj[i].y);
    ctx.closePath(); ctx.fill();
  }
  function line3(x1, y1, z1, x2, y2, z2, color, width) {
    var a = project(x1, y1, z1), b = project(x2, y2, z2);
    if (a.z < 4 || b.z < 4) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, width * 130 / Math.max(60, a.z));
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  function dot3(x, y, z, color, r) {
    var p = project(x, y, z);
    if (p.z < 4) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1.2, r * 130 / Math.max(60, p.z)), 0, Math.PI * 2);
    ctx.fill();
  }
  function drawBox(x, y, z, w, h, d, side, top) {
    var c = [
      [x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2],
      [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2]
    ];
    var bot = c.map(function (p) { return project(p[0], p[1], p[2]); });
    var up = c.map(function (p) { return project(p[0], p[1] + h, p[2]); });
    if (bot.concat(up).some(function (p) { return p.z < 4; })) return;
    for (var i = 0; i < 4; i++) {
      var n = (i + 1) % 4;
      poly([bot[i], bot[n], up[n], up[i]], i % 2 ? side : shade(side, 0.78));
    }
    poly(up, top);
  }
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16);
    var r = Math.round(((n >> 16) & 255) * f), g = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function drawRings(now) {
    for (var i = W.RINGS.length - 1; i >= 0; i--) {
      var ring = W.RINGS[i];
      var center = project(ring.x, ring.y, ring.z);
      if (center.z < 6 || center.z > 5200) continue;
      var isNext = i === game.ring;
      var done = i < game.ring;
      // Ring plane: right vector perpendicular to its facing yaw.
      var rx = Math.cos(ring.yaw), rz = Math.sin(ring.yaw);
      var pts = [];
      for (var a = 0; a <= 28; a++) {
        var t = (a / 28) * Math.PI * 2;
        var px = ring.x + rx * Math.cos(t) * ring.r;
        var pz = ring.z + rz * Math.cos(t) * ring.r;
        var py = ring.y + Math.sin(t) * ring.r;
        pts.push(project(px, py, pz));
      }
      if (pts.some(function (p) { return p.z < 4; })) continue;
      var pulse = isNext ? 0.75 + 0.25 * Math.sin(now * 0.006) : 1;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
      ctx.closePath();
      ctx.strokeStyle = done ? 'rgba(90,220,140,0.35)'
        : isNext ? 'rgba(255,196,0,' + (0.95 * pulse).toFixed(3) + ')'
        : 'rgba(64,224,255,0.55)';
      ctx.lineWidth = clamp(900 / center.z, 2, 13) * (isNext ? 1.35 : 1);
      ctx.shadowColor = isNext ? '#ffc400' : '#40e0ff';
      ctx.shadowBlur = isNext ? 18 : 6;
      ctx.stroke();
      ctx.shadowBlur = 0;
      // Beacon pylon under the next gate so it reads at thumbnail size.
      if (isNext) {
        var groundY = W.terrainHeight(ring.x, ring.z);
        line3(ring.x, groundY, ring.z, ring.x, ring.y - ring.r, ring.z, 'rgba(255,196,0,0.5)', 2);
        ctx.fillStyle = '#fff3c4';
        ctx.font = 'bold ' + clamp(2600 / center.z, 13, 30) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('GATE ' + (i + 1), center.x, center.y - clamp(3400 / center.z, 22, 52));
      }
    }
  }

  function drawProps() {
    var props = W.propsNear(camPos.x, camPos.z, 1500);
    props.sort(function (a, b) {
      return Math.hypot(b.x - camPos.x, b.z - camPos.z) - Math.hypot(a.x - camPos.x, a.z - camPos.z);
    });
    for (var i = 0; i < props.length; i++) {
      var pr = props[i];
      var base = project(pr.x, pr.y, pr.z);
      if (base.z < 8 || base.z > 1500) continue;
      var scale = focal / base.z;
      if (pr.kind === 'cactus') {
        var h = 13 * pr.s * scale, w = Math.max(2, 2.6 * pr.s * scale);
        ctx.fillStyle = '#2e7d46';
        roundRect(base.x - w / 2, base.y - h, w, h, w / 2); ctx.fill();
        roundRect(base.x - w * 1.7, base.y - h * 0.72, w * 0.72, h * 0.4, w * 0.36); ctx.fill();
        roundRect(base.x + w * 0.95, base.y - h * 0.86, w * 0.72, h * 0.46, w * 0.36); ctx.fill();
        ctx.fillStyle = '#ff5f8f';
        ctx.beginPath(); ctx.arc(base.x, base.y - h, Math.max(1.5, w * 0.32), 0, Math.PI * 2); ctx.fill();
      } else {
        var rw2 = 9 * pr.s * scale, rh = 6 * pr.s * scale;
        ctx.fillStyle = pr.seed > 0.5 ? '#9c4f38' : '#7c4a34';
        ctx.beginPath();
        ctx.moveTo(base.x - rw2, base.y);
        ctx.lineTo(base.x - rw2 * 0.4, base.y - rh);
        ctx.lineTo(base.x + rw2 * 0.5, base.y - rh * 0.8);
        ctx.lineTo(base.x + rw2, base.y);
        ctx.closePath(); ctx.fill();
      }
    }
    // Clouds.
    for (var c = 0; c < W.CLOUDS.length; c++) {
      var cl = W.CLOUDS[c];
      var p = project(cl.x, cl.y, cl.z);
      if (p.z < 100 || p.z > 9000) continue;
      var s = Math.min(cl.s * focal / p.z, VH * 0.42);
      ctx.fillStyle = 'rgba(214,232,246,0.85)';
      ellipse(p.x, p.y + s * 0.14, s * 0.95, s * 0.20);
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ellipse(p.x - s * 0.62, p.y + s * 0.05, s * 0.42, s * 0.24);
      ellipse(p.x - s * 0.28, p.y - s * 0.10, s * 0.48, s * 0.34);
      ellipse(p.x + s * 0.14, p.y - s * 0.16, s * 0.54, s * 0.40);
      ellipse(p.x + s * 0.58, p.y - s * 0.04, s * 0.46, s * 0.28);
      ellipse(p.x + s * 0.88, p.y + s * 0.07, s * 0.32, s * 0.18);
    }
    // Striped hot-air balloon drifting over the plateau — a landmark.
    var bx = 1500, by = 520, bz = -2600;
    var bp = project(bx, by, bz);
    if (bp.z > 60 && bp.z < 7000) {
      var bs = 46 * focal / bp.z;
      var stripes = ['#e23b3b', '#ffb020', '#2e9e6b', '#2e7fd9', '#e23b3b'];
      for (var si = 0; si < stripes.length; si++) {
        ctx.fillStyle = stripes[si];
        ctx.beginPath();
        ctx.ellipse(bp.x + (si - 2) * bs * 0.34, bp.y, bs * 0.36, bs * 1.05, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#6b4a2a';
      ctx.fillRect(bp.x - bs * 0.32, bp.y + bs * 1.35, bs * 0.64, bs * 0.5);
      ctx.strokeStyle = 'rgba(60,40,20,0.8)';
      ctx.beginPath();
      ctx.moveTo(bp.x - bs * 0.5, bp.y + bs * 0.8); ctx.lineTo(bp.x - bs * 0.3, bp.y + bs * 1.35);
      ctx.moveTo(bp.x + bs * 0.5, bp.y + bs * 0.8); ctx.lineTo(bp.x + bs * 0.3, bp.y + bs * 1.35);
      ctx.stroke();
    }
  }
  function ellipse(x, y, rx, ry) {
    ctx.beginPath(); ctx.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2); ctx.fill();
  }
  function roundRect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---- the plane (chase view) --------------------------------------------
  function drawPlaneChase() {
    var cx = VW / 2, cy = VH * 0.66;
    var s = VH / 720;
    // Ground shadow.
    var gy = W.terrainHeight(plane.x, plane.z);
    var sh = project(plane.x, gy + 1, plane.z);
    if (sh.z > 4 && plane.y - gy < 320) {
      ctx.fillStyle = 'rgba(40,16,8,' + clamp(0.4 - (plane.y - gy) / 900, 0.05, 0.4).toFixed(3) + ')';
      ellipse(sh.x, sh.y, 120 * s * 60 / Math.max(50, sh.z), 16 * s * 60 / Math.max(50, sh.z));
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(plane.roll * 0.42);
    ctx.scale(s, s);
    // Main wing (behind fuselage), red with white tips.
    ctx.fillStyle = '#d92b2b';
    ctx.beginPath();
    ctx.moveTo(-196, 6); ctx.lineTo(-58, -16); ctx.lineTo(58, -16); ctx.lineTo(196, 6);
    ctx.lineTo(188, 26); ctx.lineTo(52, 14); ctx.lineTo(-52, 14); ctx.lineTo(-188, 26);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(-196, 6); ctx.lineTo(-158, 1); ctx.lineTo(-152, 20); ctx.lineTo(-188, 26); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(196, 6); ctx.lineTo(158, 1); ctx.lineTo(152, 20); ctx.lineTo(188, 26); ctx.closePath(); ctx.fill();
    // Aileron hinge lines + nav lights.
    ctx.strokeStyle = 'rgba(120,10,10,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-150, 4); ctx.lineTo(-60, -6); ctx.moveTo(150, 4); ctx.lineTo(60, -6); ctx.stroke();
    ctx.fillStyle = '#ff4040'; ctx.beginPath(); ctx.arc(-193, 14, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#35e065'; ctx.beginPath(); ctx.arc(193, 14, 5, 0, Math.PI * 2); ctx.fill();
    // Tailplane.
    ctx.fillStyle = '#b81f1f';
    ctx.beginPath();
    ctx.moveTo(-74, 62); ctx.lineTo(-16, 50); ctx.lineTo(16, 50); ctx.lineTo(74, 62);
    ctx.lineTo(68, 76); ctx.lineTo(-68, 76);
    ctx.closePath(); ctx.fill();
    // Fuselage.
    var fg = ctx.createLinearGradient(-34, 0, 34, 0);
    fg.addColorStop(0, '#c9ced6'); fg.addColorStop(0.5, '#ffffff'); fg.addColorStop(1, '#aeb6c2');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(0, -96);
    ctx.bezierCurveTo(30, -70, 36, -20, 30, 34);
    ctx.bezierCurveTo(26, 66, 14, 84, 0, 88);
    ctx.bezierCurveTo(-14, 84, -26, 66, -30, 34);
    ctx.bezierCurveTo(-36, -20, -30, -70, 0, -96);
    ctx.fill();
    // Red cheatline.
    ctx.fillStyle = '#d92b2b';
    ctx.beginPath();
    ctx.moveTo(-31, 8); ctx.quadraticCurveTo(0, 20, 31, 8);
    ctx.lineTo(29, 26); ctx.quadraticCurveTo(0, 38, -29, 26);
    ctx.closePath(); ctx.fill();
    // Canopy with sky reflection + pilot silhouette.
    var cg = ctx.createLinearGradient(0, -78, 0, -18);
    cg.addColorStop(0, '#bfe9ff'); cg.addColorStop(0.55, '#3f9fd8'); cg.addColorStop(1, '#1668a8');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(0, -80);
    ctx.bezierCurveTo(20, -66, 24, -34, 18, -16);
    ctx.quadraticCurveTo(0, -8, -18, -16);
    ctx.bezierCurveTo(-24, -34, -20, -66, 0, -80);
    ctx.fill();
    ctx.fillStyle = 'rgba(20,40,60,0.75)';
    ctx.beginPath(); ctx.arc(0, -42, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-9, -36, 18, 16);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-12, -70); ctx.quadraticCurveTo(-18, -44, -13, -24); ctx.stroke();
    // Vertical fin.
    ctx.fillStyle = '#d92b2b';
    ctx.beginPath();
    ctx.moveTo(-5, 44); ctx.lineTo(0, 8); ctx.lineTo(7, 44); ctx.lineTo(9, 80); ctx.lineTo(-9, 80);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('RM', 0, 66);
    // Propeller blur at the nose.
    ctx.save();
    ctx.translate(0, -98);
    ctx.fillStyle = 'rgba(30,30,36,0.20)';
    ellipse(0, 0, 62, 13);
    ctx.rotate(Math.sin(plane.prop) * 0.5);
    ctx.fillStyle = 'rgba(24,24,30,0.75)';
    ctx.beginPath(); ctx.ellipse(-38, 0, 38, 6, 0.12, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(38, 0, 38, 6, -0.12, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#2b2f36';
    ctx.beginPath(); ctx.arc(0, -98, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath(); ctx.arc(0, -98, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ---- cockpit ------------------------------------------------------------
  function drawCockpit() {
    var s = VH / 720;
    // Engine cowling + spinning prop arc.
    ctx.fillStyle = '#c22424';
    ctx.beginPath();
    ctx.moveTo(VW * 0.36, VH);
    ctx.quadraticCurveTo(VW * 0.42, VH * 0.74, VW * 0.5, VH * 0.72);
    ctx.quadraticCurveTo(VW * 0.58, VH * 0.74, VW * 0.64, VH);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath();
    ctx.moveTo(VW * 0.46, VH); ctx.quadraticCurveTo(VW * 0.48, VH * 0.76, VW * 0.5, VH * 0.73);
    ctx.quadraticCurveTo(VW * 0.52, VH * 0.76, VW * 0.54, VH);
    ctx.closePath(); ctx.fill();
    ctx.save();
    ctx.translate(VW / 2, VH * 0.71);
    ctx.fillStyle = 'rgba(25,25,32,0.16)';
    ellipse(0, 0, 250 * s, 34 * s);
    ctx.rotate(Math.sin(plane.prop) * 0.35);
    ctx.fillStyle = 'rgba(22,22,28,0.42)';
    ctx.beginPath(); ctx.ellipse(-128 * s, 0, 128 * s, 9 * s, 0.05, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(128 * s, 0, 128 * s, 9 * s, -0.05, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Windshield frame pillars.
    ctx.fillStyle = '#23272e';
    ctx.beginPath();
    ctx.moveTo(0, VH); ctx.lineTo(0, VH * 0.30); ctx.lineTo(VW * 0.055, VH * 0.30);
    ctx.lineTo(VW * 0.17, VH); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(VW, VH); ctx.lineTo(VW, VH * 0.30); ctx.lineTo(VW * 0.945, VH * 0.30);
    ctx.lineTo(VW * 0.83, VH); ctx.closePath(); ctx.fill();
    ctx.fillRect(0, 0, VW, VH * 0.045);
    // Instrument panel.
    var py = VH * 0.775;
    var pg = ctx.createLinearGradient(0, py, 0, VH);
    pg.addColorStop(0, '#343a44'); pg.addColorStop(1, '#171b21');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(VW * 0.10, VH);
    ctx.lineTo(VW * 0.13, py + 26 * s);
    ctx.quadraticCurveTo(VW * 0.5, py - 34 * s, VW * 0.87, py + 26 * s);
    ctx.lineTo(VW * 0.90, VH);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#4b545f'; ctx.lineWidth = 2; ctx.stroke();
    var altFt = Math.round(plane.y * 3.281);
    var spdKt = Math.round(plane.speed * 1.944);
    var hdg = headingDeg();
    gauge(VW * 0.30, py + 92 * s, 62 * s, 'ALT', altFt + ' ft', (altFt % 1000) / 1000);
    gauge(VW * 0.50, py + 82 * s, 68 * s, 'SPD', spdKt + ' kt', clamp(spdKt / 200, 0, 1));
    gauge(VW * 0.70, py + 92 * s, 62 * s, 'HDG', pad3(hdg) + '°', hdg / 360);
    // Warning / status lamps.
    lamp(VW * 0.185, py + 52 * s, plane.speed < 38 ? '#ff4040' : '#3a2a2a', 'STALL');
    lamp(VW * 0.815, py + 52 * s, game.ring < W.RINGS.length ? '#ffc400' : '#35e065', 'GATE');
    // Yoke.
    ctx.save();
    ctx.translate(VW / 2, VH * 1.03);
    ctx.rotate(plane.roll * 0.55);
    ctx.strokeStyle = '#101318'; ctx.lineWidth = 17 * s; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-120 * s, -58 * s); ctx.quadraticCurveTo(0, -22 * s, 120 * s, -58 * s);
    ctx.stroke();
    ctx.strokeStyle = '#2c333d'; ctx.lineWidth = 11 * s;
    ctx.beginPath();
    ctx.moveTo(-120 * s, -58 * s); ctx.quadraticCurveTo(0, -22 * s, 120 * s, -58 * s);
    ctx.stroke();
    ctx.restore();
  }
  function gauge(x, y, r, label, value, frac) {
    ctx.fillStyle = '#0d1015';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#9fb4c4'; ctx.lineWidth = 3; ctx.stroke();
    for (var i = 0; i < 12; i++) {
      var a = i / 12 * Math.PI * 2;
      ctx.strokeStyle = '#cfe3f2'; ctx.lineWidth = i % 3 === 0 ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(x + Math.sin(a) * r * 0.80, y - Math.cos(a) * r * 0.80);
      ctx.lineTo(x + Math.sin(a) * r * 0.92, y - Math.cos(a) * r * 0.92);
      ctx.stroke();
    }
    var na = frac * Math.PI * 2;
    ctx.strokeStyle = '#ffc400'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(na) * r * 0.74, y - Math.cos(na) * r * 0.74);
    ctx.stroke();
    ctx.fillStyle = '#e8f2fa';
    ctx.beginPath(); ctx.arc(x, y, r * 0.10, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8fd0ff';
    ctx.font = 'bold ' + Math.round(r * 0.30) + 'px system-ui, sans-serif';
    ctx.fillText(label, x, y - r * 0.34);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold ' + Math.round(r * 0.34) + 'px ui-monospace, monospace';
    ctx.fillText(value, x, y + r * 0.62);
  }
  function lamp(x, y, color, label) {
    ctx.fillStyle = color;
    ctx.shadowColor = color; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#cfe3f2';
    ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(label, x, y + 28);
  }

  // ---- HUD ----------------------------------------------------------------
  function headingDeg() {
    var d = Math.round(plane.yaw * 180 / Math.PI) % 360;
    return (d + 360) % 360;
  }
  function pad3(n) { return ('00' + n).slice(-3); }
  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(10,22,34,0.62)';
    roundRect(x, y, w, h, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(143,208,255,0.55)'; ctx.lineWidth = 1.5;
    roundRect(x, y, w, h, 12); ctx.stroke();
  }
  function drawHUD(now) {
    var s = VH / 720;
    var altFt = Math.round(plane.y * 3.281);
    var spdKt = Math.round(plane.speed * 1.944);
    var hdg = headingDeg();
    // Primary flight data, top-left.
    panel(18 * s, 18 * s, 252 * s, 118 * s);
    ctx.textAlign = 'left';
    var rows = [['ALT', altFt + ' ft'], ['SPD', spdKt + ' kt'], ['HDG', pad3(hdg) + '°']];
    for (var i = 0; i < 3; i++) {
      var y = (52 + i * 36) * s;
      ctx.fillStyle = '#8fd0ff';
      ctx.font = 'bold ' + Math.round(21 * s) + 'px system-ui, sans-serif';
      ctx.fillText(rows[i][0], 36 * s, y);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold ' + Math.round(27 * s) + 'px ui-monospace, monospace';
      ctx.fillText(rows[i][1], 104 * s, y);
    }
    // Compass tape, top-centre.
    var cw = 430 * s, cx0 = VW / 2 - cw / 2;
    panel(cx0, 18 * s, cw, 52 * s);
    ctx.save();
    ctx.beginPath(); ctx.rect(cx0 + 6, 20 * s, cw - 12, 48 * s); ctx.clip();
    ctx.textAlign = 'center';
    for (var d = -60; d <= 60; d += 15) {
      var deg = ((hdg + d) % 360 + 360) % 360;
      var x = VW / 2 + d * 3.4 * s;
      var label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(Math.round(deg / 10));
      ctx.fillStyle = (deg % 90 === 0) ? '#ffc400' : '#dff1ff';
      ctx.font = 'bold ' + Math.round((deg % 90 === 0 ? 24 : 17) * s) + 'px system-ui, sans-serif';
      ctx.fillText(label, x, 52 * s);
      ctx.fillRect(x - 1, 56 * s, 2, 8 * s);
    }
    ctx.restore();
    ctx.fillStyle = '#ffc400';
    ctx.beginPath();
    ctx.moveTo(VW / 2 - 8 * s, 20 * s); ctx.lineTo(VW / 2 + 8 * s, 20 * s); ctx.lineTo(VW / 2, 32 * s);
    ctx.closePath(); ctx.fill();
    // Score / gates / time, bottom-right (chase view; cockpit has gauges there).
    if (cam.mode === 'cockpit') {
      ctx.textAlign = 'center';
      ctx.font = 'bold ' + Math.round(20 * s) + 'px system-ui, sans-serif';
      var scoreText = 'SCORE ' + game.score + '   GATES ' + Math.min(game.ring, W.RINGS.length) + '/' + W.RINGS.length;
      panel(VW / 2 - 150 * s, 78 * s, 300 * s, 36 * s);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(scoreText, VW / 2, 103 * s);
    }
    if (cam.mode !== 'cockpit') {
    panel(VW - 286 * s, VH - 118 * s, 268 * s, 100 * s);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8fd0ff';
    ctx.font = 'bold ' + Math.round(19 * s) + 'px system-ui, sans-serif';
    ctx.fillText('SCORE', VW - 262 * s, VH - 82 * s);
    ctx.fillText('GATES', VW - 262 * s, VH - 48 * s);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold ' + Math.round(27 * s) + 'px ui-monospace, monospace';
    ctx.fillText(String(game.score), VW - 168 * s, VH - 80 * s);
    ctx.fillText(Math.min(game.ring, W.RINGS.length) + ' / ' + W.RINGS.length, VW - 168 * s, VH - 46 * s);
    var mm = Math.floor(game.time / 60), ss = Math.floor(game.time % 60);
    ctx.fillStyle = '#dff1ff';
    ctx.font = 'bold ' + Math.round(19 * s) + 'px ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(mm + ':' + ('0' + ss).slice(-2), VW - 36 * s, VH - 82 * s);
    // Throttle, bottom-left.
    panel(18 * s, VH - 118 * s, 252 * s, 100 * s);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8fd0ff';
    ctx.font = 'bold ' + Math.round(19 * s) + 'px system-ui, sans-serif';
    ctx.fillText('THROTTLE  W / S', 36 * s, VH - 82 * s);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(36 * s, VH - 66 * s, 216 * s, 20 * s, 9 * s); ctx.fill();
    ctx.fillStyle = plane.throttle > 0.85 ? '#ff7a1a' : '#35e065';
    roundRect(36 * s, VH - 66 * s, 216 * s * plane.throttle, 20 * s, 9 * s); ctx.fill();
    ctx.fillStyle = '#dff1ff';
    ctx.font = Math.round(16 * s) + 'px system-ui, sans-serif';
    ctx.fillText('C camera · R reset · mouse steers', 36 * s, VH - 28 * s);
    }
    drawMinimap(s);
    // Next-gate target marker.
    var ring = W.RINGS[game.ring];
    if (ring) {
      var p = project(ring.x, ring.y, ring.z);
      var dist = Math.round(Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z));
      if (p.z > 6) {
        var mx = clamp(p.x, 70 * s, VW - 70 * s), my = clamp(p.y, 110 * s, VH - 150 * s);
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(Math.PI / 4);
        ctx.strokeStyle = '#ffc400'; ctx.lineWidth = 3;
        ctx.shadowColor = '#ffc400'; ctx.shadowBlur = 10;
        ctx.strokeRect(-13 * s, -13 * s, 26 * s, 26 * s);
        ctx.restore();
        ctx.fillStyle = '#fff3c4';
        ctx.font = 'bold ' + Math.round(19 * s) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(dist + ' m', mx, my + 42 * s);
      }
    }
    if (game.message && game.messageT > 0) {
      ctx.textAlign = 'center';
      ctx.font = 'bold ' + Math.round(34 * s) + 'px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(10,22,34,0.55)';
      var tw = ctx.measureText(game.message).width;
      roundRect(VW / 2 - tw / 2 - 22 * s, VH * 0.16, tw + 44 * s, 54 * s, 14 * s); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(game.message, VW / 2, VH * 0.16 + 38 * s);
    }
    if (plane.speed < 38 && game.started) {
      ctx.textAlign = 'center';
      ctx.fillStyle = (Math.floor(now / 300) % 2) ? '#ff4040' : '#ffb0b0';
      ctx.font = 'bold ' + Math.round(30 * s) + 'px system-ui, sans-serif';
      ctx.fillText('STALL — nose down, add power (W)', VW / 2, VH * 0.30);
    }
  }
  function drawMinimap(s) {
    var mw = 196 * s, mh = 196 * s;
    var x0 = VW - mw - 18 * s, y0 = 18 * s;
    panel(x0, y0, mw, mh);
    ctx.save();
    roundRect(x0, y0, mw, mh, 12); ctx.clip();
    ctx.fillStyle = '#e8a860';
    ctx.fillRect(x0, y0, mw, mh);
    // World -> map: x in [-1600,1900], z in [900,-7200].
    function mx(wx) { return x0 + (wx + 1600) / 3500 * mw; }
    function mz(wz) { return y0 + (900 - wz) / 8100 * mh; }
    // River.
    ctx.strokeStyle = '#1fa8a0'; ctx.lineWidth = 7 * s; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (var z = 900; z >= -7200; z -= 200) {
      var px = mx(W.riverX(z)), py = mz(z);
      if (z === 900) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    // Airstrip.
    ctx.fillStyle = '#3c4148';
    ctx.fillRect(mx(W.RUNWAY.x) - 3 * s, mz(W.RUNWAY.z + W.RUNWAY.len / 2), 6 * s,
      Math.abs(mz(W.RUNWAY.z - W.RUNWAY.len / 2) - mz(W.RUNWAY.z + W.RUNWAY.len / 2)));
    // Gates.
    for (var i = 0; i < W.RINGS.length; i++) {
      ctx.fillStyle = i < game.ring ? '#35e065' : i === game.ring ? '#ffc400' : '#40e0ff';
      ctx.beginPath();
      ctx.arc(mx(W.RINGS[i].x), mz(W.RINGS[i].z), (i === game.ring ? 6 : 4) * s, 0, Math.PI * 2);
      ctx.fill();
    }
    // Plane arrow.
    ctx.save();
    ctx.translate(mx(plane.x), mz(plane.z));
    ctx.rotate(plane.yaw);
    ctx.fillStyle = '#d92b2b';
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -11 * s); ctx.lineTo(7 * s, 8 * s); ctx.lineTo(0, 4 * s); ctx.lineTo(-7 * s, 8 * s);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold ' + Math.round(15 * s) + 'px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('RED MESA', x0 + 12 * s, y0 + 22 * s);
    ctx.textAlign = 'right';
    ctx.fillText('N ↑', x0 + mw - 12 * s, y0 + 22 * s);
  }

  // ---- main loop ----------------------------------------------------------
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(dt);
    focal = VH * 1.18;
    updateCamera();
    drawSky();
    drawTerrain();
    drawRunway();
    drawProps();
    drawRings(now);
    if (cam.mode === 'cockpit') drawCockpit(); else drawPlaneChase();
    drawHUD(now);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Exposed for smoke tests / debugging.
  window.RedMesaGame = {
    getState: function () {
      return {
        x: plane.x, y: plane.y, z: plane.z, yaw: plane.yaw,
        speed: plane.speed, ring: game.ring, score: game.score, camera: cam.mode
      };
    }
  };
})();
