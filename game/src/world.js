/* ==========================================================================
   EMBERWING — world.js
   The canyon river valley: river spline, heightfield with painted strata,
   landmark layout (docks, buoy lanes, mesa towns, bridges, waterfalls,
   balloons, thermals, birds) and the static terrain / water meshes.
   Coordinates: +x east, +y up, -z north. Heading 0 = north, 90 = east.
   ========================================================================== */
(function () {
  'use strict';
  var EW = (window.EW = window.EW || {});
  var PI = Math.PI;

  /* ---------- small math helpers shared by every system ---------- */
  EW.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  EW.lerp = function (a, b, t) { return a + (b - a) * t; };
  EW.smoothstep = function (a, b, x) {
    var t = EW.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  EW.yawTo = function (dx, dz) { return Math.atan2(dx, -dz); };
  EW.angDiff = function (a, b) {
    var d = (a - b) % (PI * 2);
    if (d > PI) d -= PI * 2;
    if (d < -PI) d += PI * 2;
    return d;
  };
  EW.rng = function (seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  EW.mix3 = function (a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  EW.rgbStr = function (c, a) {
    var r = c[0] | 0, g = c[1] | 0, b = c[2] | 0;
    r = r < 0 ? 0 : r > 255 ? 255 : r; g = g < 0 ? 0 : g > 255 ? 255 : g; b = b < 0 ? 0 : b > 255 ? 255 : b;
    return a === undefined ? 'rgb(' + r + ',' + g + ',' + b + ')' : 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  };

  /* ---------- sun (fixed low golden-hour sun, SSW) ---------- */
  var SUN_AZ = 196 * PI / 180, SUN_EL = 13 * PI / 180;
  var SUNV = { x: Math.sin(SUN_AZ) * Math.cos(SUN_EL), y: Math.sin(SUN_EL), z: -Math.cos(SUN_AZ) * Math.cos(SUN_EL) };
  EW.SUN_AZ = SUN_AZ; EW.SUN_EL = SUN_EL; EW.SUNV = SUNV;

  var W = {};

  /* ---------- river spline ---------- */
  W.riverX = function (z) {
    return 132 * Math.sin(z * 0.0024 + 0.35) + 38 * Math.sin(z * 0.0061 + 1.2);
  };
  W.riverSlope = function (z) {
    return 132 * 0.0024 * Math.cos(z * 0.0024 + 0.35) + 38 * 0.0061 * Math.cos(z * 0.0061 + 1.2);
  };
  W.riverHalf = function (z) {
    return 34 + 7 * Math.sin(z * 0.0043 + 0.8) + 3 * Math.sin(z * 0.011 + 0.2);
  };
  W.waterY = 0;
  W.isWater = function (x, z) {
    var d = Math.abs(x - W.riverX(z));
    return d < W.riverHalf(z) - 2.5;
  };
  /** Heading (yaw) to fly along the river at z; dir +1 = downstream (south, +z). */
  W.riverYaw = function (z, dir) {
    dir = dir || 1;
    var s = W.riverSlope(z);
    return EW.yawTo(s * dir, dir);
  };

  /* ---------- side canyons carve sun gaps and depth into the walls ---------- */
  var SIDES = [
    { z: 720, side: -1, w: 95, depth: 0.86 },
    { z: 385, side: -1, w: 66, depth: 0.55 },
    { z: -240, side: 1, w: 80, depth: 0.66 },
    { z: 960, side: 1, w: 85, depth: 0.6 },
    { z: -820, side: -1, w: 85, depth: 0.6 }
  ];

  function rawHeight(x, z) {
    var off = x - W.riverX(z), a = Math.abs(off), w = W.riverHalf(z);
    if (a < w - 3) return -5.5;
    var n1 = Math.sin(z * 0.011 + off * 0.013) * 0.5 + Math.sin(z * 0.027 - off * 0.019 + 1.7) * 0.3 + Math.sin(z * 0.0047 + off * 0.006 + 0.5) * 0.7;
    var n2 = Math.sin(z * 0.0052 + 0.8) * 0.6 + Math.sin(z * 0.0131 + 2.1) * 0.4;
    var bank = EW.smoothstep(w - 3, w + 14, a) * 2.6;
    var wallW = 150 + 26 * Math.sin(z * 0.003 + 1.1);
    var t = EW.clamp((a - (w + 16)) / wallW, 0, 1);
    var s = t * t * (3 - 2 * t);
    var top = 150 + 26 * n2 + 10 * n1;
    var wall = Math.pow(s, 1.12) * top;
    var ledge = s > 0.04 ? Math.sin(wall * 0.105 + 0.6) * 5.5 * s : 0;
    var h = bank + wall + ledge;
    var beyond = Math.max(0, a - (w + 16 + wallW));
    h += EW.smoothstep(0, 240, beyond) * (24 + 34 * n2 + 16 * n1);
    h += Math.min(beyond, 560) * 0.045;
    // carve angled slot canyons into the walls
    for (var i = 0; i < SIDES.length; i++) {
      var sc = SIDES[i];
      if ((off < 0 ? -1 : 1) !== sc.side) continue;
      var zc = sc.z + (a - 100) * 0.45;
      var d = (z - zc) / sc.w;
      var notch = Math.exp(-d * d * 0.5);
      var ramp = EW.smoothstep(w + 26, w + 92, a);
      var carve = notch * ramp * sc.depth;
      if (carve > 0.001) {
        var floorH = 3 + wall * 0.13;
        h = h * (1 - carve) + floorH * carve;
      }
    }
    return h;
  }
  W.rawHeight = rawHeight;

  /* ---------- landmark tables ---------- */
  W.dockDefs = [
    { key: 'redwater', z: -1000, side: -1 },
    { key: 'hollow', z: -500, side: -1 },
    { key: 'ember', z: 150, side: 1 },
    { key: 'sundial', z: 670, side: 1 },
    { key: 'coyote', z: 1120, side: -1 }
  ];
  var townDefs = [
    { key: 'redwater', z: -900, side: 1, off: 240, r: 98 },
    { key: 'hollow', z: 90, side: 1, off: 238, r: 102 },
    { key: 'sundial', z: 760, side: 1, off: 234, r: 104 },
    { key: 'coyote', z: 1200, side: -1, off: 240, r: 98 }
  ];

  W.towns = townDefs.map(function (t, idx) {
    var x = W.riverX(t.z) + t.side * t.off;
    return { key: t.key, labelKey: 'town.' + t.key, x: x, z: t.z, h: rawHeight(x, t.z), side: t.side, r: t.r, seed: 11 + idx * 37 };
  });

  /** Terrain height with flattened mesa-town terraces. */
  W.terrainHeight = function (x, z) {
    var h = rawHeight(x, z);
    for (var i = 0; i < W.towns.length; i++) {
      var t = W.towns[i];
      var dx = x - t.x, dz = z - t.z, d2 = dx * dx + dz * dz;
      if (d2 < t.r * t.r * 1.7) {
        var d = Math.sqrt(d2);
        var f = 1 - EW.smoothstep(t.r * 0.7, t.r * 1.25, d);
        h = h * (1 - f) + t.h * f;
      }
    }
    return h;
  };

  W.docks = W.dockDefs.map(function (d, idx) {
    var w = W.riverHalf(d.z);
    return {
      id: idx, key: d.key, nameKey: 'dock.' + d.key, z: d.z, side: d.side,
      x: W.riverX(d.z) + d.side * (w - 1.5), centerX: W.riverX(d.z), half: w,
      lane: { z0: d.z - 430, z1: d.z - 18, aimZ: d.z - 140, halfW: 13 },
      seed: 100 + idx * 53
    };
  });

  W.bridges = [
    { z: -40, deckY: 20 },
    { z: 560, deckY: 20 }
  ].map(function (b, i) {
    var w = W.riverHalf(b.z);
    return {
      z: b.z, deckY: b.deckY, cx: W.riverX(b.z), w: w, seed: 7 + i * 19,
      xL: W.riverX(b.z) - (w + 24), xR: W.riverX(b.z) + (w + 24),
      gL: W.terrainHeight(W.riverX(b.z) - (w + 24), b.z) + 6,
      gR: W.terrainHeight(W.riverX(b.z) + (w + 24), b.z) + 6
    };
  });

  W.waterfalls = [
    { z: 290, side: -1 }, { z: 610, side: 1 }, { z: -330, side: 1 }, { z: -760, side: -1 }
  ].map(function (f, i) {
    var w = W.riverHalf(f.z);
    var bx = W.riverX(f.z) + f.side * (w + 46);
    var tx = W.riverX(f.z) + f.side * (w + 118);
    var top = W.terrainHeight(tx, f.z) - 4;
    return {
      z: f.z, side: f.side, baseX: bx, baseY: 3.5, topX: tx, top: Math.max(top, 70),
      x: (bx + tx) * 0.5, seed: 5 + i * 17
    };
  });

  /* balloons: palettes are defined in renderer; off = lateral offset from river centre */
  var balloonDefs = [
    { z: 230, off: 15, y: 66, pal: 'crimson' }, { z: 300, off: -32, y: 76, pal: 'teal' },
    { z: 520, off: 24, y: 98, pal: 'amber' }, { z: 640, off: -66, y: 118, pal: 'plum' },
    { z: -40, off: 70, y: 118, pal: 'crimson' }, { z: 62, off: -62, y: 86, pal: 'teal' },
    { z: -420, off: 88, y: 124, pal: 'amber' }, { z: -620, off: -70, y: 104, pal: 'plum' },
    { z: -262, off: 58, y: 64, pal: 'crimson' }, { z: -120, off: -54, y: 72, pal: 'amber' },
    { z: 860, off: 50, y: 92, pal: 'crimson' }, { z: 1010, off: -46, y: 114, pal: 'teal' },
    { z: -900, off: 62, y: 128, pal: 'amber' }, { z: 390, off: -54, y: 96, pal: 'amber' },
    { z: 500, off: -26, y: 68, pal: 'teal' }, { z: 455, off: 60, y: 78, pal: 'crimson' },
    { z: -370, off: -50, y: 70, pal: 'crimson' }, { z: 70, off: 34, y: 60, pal: 'amber' }
  ];
  W.balloons = balloonDefs.map(function (b, i) {
    return {
      id: i, x: W.riverX(b.z) + b.off, z: b.z, y: b.y, pal: b.pal, R: 13.5,
      phase: i * 1.71, seed: 3 + i * 13
    };
  });

  /* thermal columns over sun-warmed water and rock */
  var thermalDefs = [
    { z: -860, off: -6, str: 1.8 }, { z: -690, off: 10, str: 2.1 }, { z: -470, off: -9, str: 2.4 },
    { z: -300, off: 8, str: 1.9 }, { z: -170, off: -7, str: 2.2 }, { z: -20, off: 10, str: 2.6 },
    { z: 110, off: -8, str: 2.0 }, { z: 260, off: 11, str: 2.5 }, { z: 430, off: -8, str: 2.2 },
    { z: 560, off: 6, str: 2.0 }, { z: 720, off: -9, str: 2.7 }, { z: 900, off: 8, str: 2.3 },
    { z: 1060, off: -8, str: 2.1 }, { z: 1260, off: 6, str: 2.0 }
  ];
  W.thermals = thermalDefs.map(function (t) {
    return { x: W.riverX(t.z) + t.off, z: t.z, r: 31, base: 0, top: 165, str: t.str };
  });

  W.flocks = [0, 1, 2, 3, 4].map(function (i) {
    var z = [-160, 360, 880, -700, 172][i];
    return {
      cx: W.riverX(z) + [-60, 40, -30, 50, -26][i], cz: z, cy: [58, 74, 62, 90, 38][i],
      r: 36 + (i % 4) * 5, n: 6 + (i % 3), speed: (i % 2 ? -0.45 : 0.5), phase: i * 1.9
    };
  });

  /* riverside campfires: warm flickering beacons along the bank */
  W.campfires = [
    { z: 196, side: 1 }, { z: 118, side: -1 }, { z: -412, side: 1 }, { z: -84, side: -1 },
    { z: 438, side: -1 }, { z: 612, side: 1 }, { z: -718, side: 1 }, { z: 938, side: -1 }
  ].map(function (f, i) {
    var x = W.riverX(f.z) + f.side * (W.riverHalf(f.z) + 7);
    return { x: x, z: f.z, y: Math.max(0.6, W.terrainHeight(x, f.z)), side: f.side, ph: i * 1.73 };
  });

  /* festival bunting spans strung across the canyon on tall fiesta poles */
  W.bunting = [];
  for (var bzi = 0; bzi < 25; bzi++) {
    var bz = -1150 + bzi * 95, bhw = W.riverHalf(bz), bexp = 8;
    var zl = bz + 4 * Math.sin(bzi * 1.1), zr = bz - 4 * Math.cos(bzi * 0.9);
    var yl = 23 + 6 * Math.sin(bzi * 1.37), yr = 23 + 6 * Math.cos(bzi * 0.83);
    W.bunting.push({
      i: bzi, xL: W.riverX(zl) - bhw - bexp, zL: zl, yL: yl,
      xR: W.riverX(zr) + bhw + bexp, zR: zr, yR: yr, sag: 4.5 + (bzi % 3) * 1.1
    });
  }

  /* low festival balloon parade drifting along the river */
  var paradeDefs = [
    { z: -620, off: -16, y: 42, pal: 'crimson' }, { z: -530, off: 14, y: 36, pal: 'teal' },
    { z: -440, off: -18, y: 31, pal: 'amber' }, { z: -350, off: 16, y: 34, pal: 'plum' },
    { z: -260, off: -20, y: 29, pal: 'crimson' }, { z: -170, off: 15, y: 33, pal: 'teal' },
    { z: -80, off: -17, y: 30, pal: 'amber' }, { z: 10, off: 19, y: 35, pal: 'crimson' },
    { z: 110, off: -14, y: 31, pal: 'plum' }, { z: 260, off: 18, y: 38, pal: 'teal' },
    { z: 470, off: -16, y: 34, pal: 'amber' }, { z: 720, off: 18, y: 40, pal: 'crimson' },
    { z: 930, off: -15, y: 36, pal: 'teal' }
  ];
  W.parade = paradeDefs.map(function (b, i) {
    return { id: i, z: b.z, off: b.off, y: b.y, pal: b.pal, R: 8.6 + (i % 3) * 0.7, phase: i * 1.667, x: W.riverX(b.z) + b.off };
  });

  /* ==========================================================================
     Static meshes: the heightfield is a corridor grid that follows the river.
     Every quad carries its sun-lit colour; renderer adds distance haze live.
     ========================================================================== */
  var HALF = [0, 9, 18, 28, 40, 54, 70, 90, 114, 143, 177, 217, 262, 314, 374, 444, 526, 620];
  var OFFS = [];
  for (var hi = HALF.length - 1; hi >= 1; hi--) OFFS.push(-HALF[hi]);
  for (var hj = 0; hj < HALF.length; hj++) OFFS.push(HALF[hj]);
  var NX = OFFS.length, NZ = 60, Z0 = -1480, Z1 = 1480, DZ = (Z1 - Z0) / (NZ - 1);

  var STRATA = [
    [176, 74, 52], [208, 102, 58], [226, 134, 88], [156, 56, 52],
    [192, 82, 52], [236, 166, 118], [166, 64, 50], [212, 112, 70]
  ];
  var SAND = [212, 156, 98], SAGE = [104, 118, 76], SAGE2 = [136, 134, 84], TOP1 = [188, 108, 84], TOP2 = [204, 128, 82];

  function frac(v) { return v - Math.floor(v); }

  function quadBaseColor(cx, cy, cz, a, w, ny, seed) {
    var r = frac(Math.sin(seed * 12.9898 + 4.1) * 43758.5453);
    var r2 = frac(Math.sin(seed * 7.233 + 1.7) * 24634.6345);
    if (cy < 4.4 + r * 1.2 && a < w + 30) {
      // sandy bank with a darker wet band right at the waterline
      var wet = cy < 0.8 ? 0.72 : 1;
      return [(SAND[0] + (r - 0.5) * 22) * wet, (SAND[1] + (r2 - 0.5) * 18) * wet, (SAND[2] + (r - 0.5) * 14) * wet];
    }
    if (ny > 0.8 && cy > 70) {
      // plateau top: dusty topsoil with sage scrub patches
      var n3 = Math.sin(cx * 0.031 + cz * 0.017) * 0.5 + Math.sin(cz * 0.057 - cx * 0.023 + 1.3) * 0.35 + Math.sin(cx * 0.011 + cz * 0.009 + 2.2) * 0.4;
      var c = EW.mix3(TOP1, TOP2, frac(r + n3 * 0.5 + 0.5));
      if (n3 > 0.22) c = EW.mix3(c, SAGE, EW.clamp((n3 - 0.22) * 4.5, 0, 0.85));
      else if (n3 < -0.36) c = EW.mix3(c, SAGE2, EW.clamp((-n3 - 0.36) * 3.5, 0, 0.6));
      var s = 0.94 + r2 * 0.12;
      return [c[0] * s, c[1] * s, c[2] * s];
    }
    // canyon wall: tilted sedimentary bands
    var hb = cy + 5 * Math.sin(cz * 0.012 + 0.6) + 3 * Math.sin(cz * 0.027 + 1.3) + 2.2 * Math.sin(cx * 0.02);
    var band = Math.floor(hb / 15.5 + r * 0.3);
    var col = STRATA[((band % 8) + 8) % 8];
    var v = 0.9 + 0.2 * r2;
    var out = [col[0] * v, col[1] * v, col[2] * v];
    if (r > 0.84 && cy > 28) out = EW.mix3(out, [244, 190, 138], 0.5); // sun-bleached ledges
    if (cy < 20) out = EW.mix3(out, [214, 142, 92], 0.35); // talus dust
    return out;
  }

  function buildTerrain() {
    var xs = new Float32Array(NX * NZ), ys = new Float32Array(NX * NZ), zs = new Float32Array(NX * NZ);
    for (var r = 0; r < NZ; r++) {
      var z = Z0 + r * DZ, rx = W.riverX(z);
      for (var c = 0; c < NX; c++) {
        var off = OFFS[c], x = rx + off, idx = r * NX + c;
        xs[idx] = x; zs[idx] = z;
        ys[idx] = W.terrainHeight(x, z);
      }
    }
    var verts = new Float32Array(NX * NZ * 3);
    for (var i = 0; i < NX * NZ; i++) { verts[i * 3] = xs[i]; verts[i * 3 + 1] = ys[i]; verts[i * 3 + 2] = zs[i]; }
    var quads = [];
    for (var rr = 0; rr < NZ - 1; rr++) {
      for (var cc = 0; cc < NX - 1; cc++) {
        var i00 = rr * NX + cc, i01 = i00 + 1, i10 = i00 + NX, i11 = i10 + 1;
        // skip the submerged river-bed cell (the water ribbon covers it)
        if (ys[i00] < -0.4 && ys[i01] < -0.4 && ys[i10] < -0.4 && ys[i11] < -0.4) continue;
        var cx = (xs[i00] + xs[i01] + xs[i10] + xs[i11]) * 0.25;
        var cy = (ys[i00] + ys[i01] + ys[i10] + ys[i11]) * 0.25;
        var cz = (zs[i00] + zs[i01] + zs[i10] + zs[i11]) * 0.25;
        // normal from the quad diagonals
        var ax = xs[i11] - xs[i00], ay = ys[i11] - ys[i00], az = zs[i11] - zs[i00];
        var bx = xs[i10] - xs[i01], by = ys[i10] - ys[i01], bz = zs[i10] - zs[i01];
        var nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
        var zz = cz, offc = cx - W.riverX(zz), a = Math.abs(offc), w = W.riverHalf(zz);
        var base = quadBaseColor(cx, cy, cz, a, w, ny, rr * 131 + cc * 7.3);
        // golden-hour lighting: warm sun + violet sky fill
        var ndl = Math.max(0, nx * SUNV.x + ny * SUNV.y + nz * SUNV.z);
        var shade = 0.46 + 0.72 * ndl + 0.16 * ny;
        if (a < w + 6) shade = 0.66 + 0.42 * ndl + 0.1;
        var lr = base[0] * (shade * 1.04) + ndl * 10;
        var lg = base[1] * (shade * 0.96) + ndl * 4;
        var lb = base[2] * (shade * 0.84) + (1 - ndl) * 16 + 6;
        quads.push({
          i: [i00, i01, i11, i10], cx: cx, cy: cy, cz: cz, nx: nx, ny: ny, nz: nz,
          r: Math.min(255, lr), g: Math.min(255, lg), b: Math.min(255, lb)
        });
      }
    }
    return { verts: verts, count: NX * NZ, quads: quads, cols: NX, rows: NZ };
  }

  function buildWater() {
    var rows = 76, steps = 4, fr = [-1, -0.45, 0.45, 1];
    var wv = new Float32Array(rows * steps * 3);
    for (var r = 0; r < rows; r++) {
      var z = Z0 + r * (Z1 - Z0) / (rows - 1), rx = W.riverX(z), w = W.riverHalf(z) * 0.985;
      for (var c = 0; c < steps; c++) {
        var idx = (r * steps + c) * 3;
        wv[idx] = rx + fr[c] * w; wv[idx + 1] = 0; wv[idx + 2] = z;
      }
    }
    var quads = [];
    for (var rr = 0; rr < rows - 1; rr++) {
      for (var cc = 0; cc < 3; cc++) {
        var a = rr * steps + cc, b = a + 1, c2 = a + steps, d = c2 + 1;
        var z0 = wv[a * 3 + 2], z1 = wv[c2 * 3 + 2], zm = (z0 + z1) * 0.5;
        var wm = W.riverHalf(zm) * 0.985;
        quads.push({ i: [a, b, d, c2], z: zm, u: (fr[cc] + fr[cc + 1]) * 0.5, edgeL: cc === 0, edgeR: cc === 2, w: wm });
      }
    }
    return { verts: wv, rows: rows, steps: steps, quads: quads };
  }

  function buildGlitter() {
    var rnd = EW.rng(90417), out = [];
    for (var i = 0; i < 320; i++) {
      var z = Z0 + rnd() * (Z1 - Z0);
      var lat = (rnd() * 2 - 1) * 0.86;
      out.push({
        z: z, x: W.riverX(z) + lat * W.riverHalf(z) * 0.96, ph: rnd() * 6.283,
        sp: 1.6 + rnd() * 3.4, len: 0.5 + rnd() * 1.4, big: rnd() > 0.86
      });
    }
    return out;
  }

  W.terrain = buildTerrain();
  W.water = buildWater();
  W.glitter = buildGlitter();

  /** Nearest dock to a world position (used for fuel-bingo diversion). */
  W.nearestDock = function (x, z) {
    var best = W.docks[0], bd = 1e18;
    for (var i = 0; i < W.docks.length; i++) {
      var d = W.docks[i], dx = x - d.centerX, dz = z - (d.z - 100), dd = dx * dx + dz * dz;
      if (dd < bd) { bd = dd; best = d; }
    }
    return best;
  };
  /** Dock whose buoy lane contains z, or null. */
  W.dockForZ = function (z) {
    for (var i = 0; i < W.docks.length; i++) {
      var d = W.docks[i];
      if (z > d.lane.z0 - 20 && z < d.lane.z1 + 40) return d;
    }
    return null;
  };

  EW.World = W;
})();
