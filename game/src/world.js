// Red Mesa Canyon Run — world model: carved desert canyon, river, rings, airstrip.
// Plain script (no modules) so the game runs straight from static files / file://.
(function () {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(a, b, v) {
    var t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }
  // Deterministic hash noise in [0,1) for scattered props.
  function hash(x, z) {
    var n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  // The river winds north (-z). Everything else keys off this centreline.
  function riverX(z) {
    return 430 * Math.sin(z * 0.00105) + 190 * Math.sin(z * 0.0026 + 1.7);
  }
  function riverSlope(z) { // dx/dz of the centreline
    return 430 * 0.00105 * Math.cos(z * 0.00105) + 190 * 0.0026 * Math.cos(z * 0.0026 + 1.7);
  }

  var RUNWAY = { x: 980, z: -1500, len: 760, wid: 64, elev: 238 };

  function plateauHeight(x, z) {
    var h = 225
      + 58 * Math.sin(x * 0.00125 + 0.6) * Math.cos(z * 0.00105)
      + 34 * Math.sin(x * 0.0031) * Math.sin(z * 0.0027 + 2.1)
      + 16 * Math.sin(x * 0.009 + z * 0.007);
    // Flat-topped mesa terracing.
    var stepped = Math.round(h / 52) * 52;
    return lerp(h, stepped, 0.55);
  }

  function terrainHeight(x, z) {
    var d = Math.abs(x - riverX(z));
    var t = smoothstep(55, 560, d);
    var h = lerp(16, plateauHeight(x, z), Math.pow(t, 1.25));
    // Strata terracing on the canyon walls.
    if (t > 0.04 && t < 0.96) {
      h = lerp(h, Math.round(h / 21) * 21, 0.38);
    }
    // Flat sandy floor under the river ribbon so facets never poke through it.
    h = lerp(h, 16, smoothstep(150, 70, d) * 0.94);
    // Flatten a bench for the airstrip.
    var rx = Math.abs(x - RUNWAY.x), rz = Math.abs(z - RUNWAY.z);
    var bench = smoothstep(RUNWAY.wid * 2.6, RUNWAY.wid * 0.9, rx)
      * smoothstep(RUNWAY.len * 0.85, RUNWAY.len * 0.55, rz);
    h = lerp(h, RUNWAY.elev, bench);
    return h;
  }

  // 10 gates threaded along the river, alternating height to force climbs/dives.
  var RINGS = [];
  (function buildRings() {
    for (var i = 0; i < 10; i++) {
      var z = -420 - i * 680;
      RINGS.push({
        x: riverX(z),
        y: 118 + (i % 3) * 46 + (i === 4 ? 40 : 0),
        z: z,
        r: 44,
        yaw: Math.atan2(riverSlope(z), -1) // facing along the river, heading north
      });
    }
  })();

  // Saguaro cacti + boulders scattered on the plateau (deterministic grid).
  function propsNear(cx, cz, radius) {
    var out = [];
    var cell = 170;
    var x0 = Math.floor((cx - radius) / cell), x1 = Math.floor((cx + radius) / cell);
    var z0 = Math.floor((cz - radius) / cell), z1 = Math.floor((cz + radius) / cell);
    for (var gx = x0; gx <= x1; gx++) {
      for (var gz = z0; gz <= z1; gz++) {
        var h1 = hash(gx, gz), h2 = hash(gz + 57, gx - 13);
        if (h1 > 0.62) continue;
        var x = gx * cell + h2 * cell;
        var z = gz * cell + hash(gx + 9, gz + 3) * cell;
        if (Math.abs(x - riverX(z)) < 300) continue; // keep the canyon clear
        if (Math.abs(x - RUNWAY.x) < 190 && Math.abs(z - RUNWAY.z) < 560) continue;
        out.push({
          x: x, z: z, y: terrainHeight(x, z),
          kind: h1 < 0.34 ? 'cactus' : 'rock',
          s: 0.75 + h2 * 0.9, seed: h2
        });
      }
    }
    return out;
  }

  var CLOUDS = [];
  (function buildClouds() {
    for (var i = 0; i < 26; i++) {
      CLOUDS.push({
        x: (hash(i, 3) - 0.5) * 7000,
        y: 560 + hash(i, 7) * 220,
        z: 1200 - hash(i, 11) * 9000,
        s: 130 + hash(i, 13) * 220
      });
    }
  })();

  window.RedMesaWorld = {
    clamp: clamp, lerp: lerp, smoothstep: smoothstep, hash: hash,
    riverX: riverX, riverSlope: riverSlope,
    terrainHeight: terrainHeight, plateauHeight: plateauHeight,
    RUNWAY: RUNWAY, RINGS: RINGS, CLOUDS: CLOUDS, propsNear: propsNear
  };
})();
