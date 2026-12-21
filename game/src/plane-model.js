/* ==========================================================================
   EMBERWING — plane-model.js
   A geometry-built vintage twin-float seaplane. Every part is a 3D polygon
   or strut in plane-local coordinates (x right, y up, z nose-forward,
   origin at the float waterline), transformed by yaw/pitch/roll each frame
   and painted back-to-front with golden-hour shading.
   ========================================================================== */
(function () {
  'use strict';
  var EW = window.EW, PI = Math.PI;

  var PALETTES = {
    sunset: {
      key: 'sunset', body: [249, 235, 205], stripe: [206, 30, 44], accent: [255, 158, 48], tip: [206, 30, 44],
      floatSide: [246, 228, 190], floatTop: [206, 30, 44], floatBot: [86, 36, 44], glass: [26, 118, 142],
      glassHot: [255, 172, 78], strut: [242, 222, 184], dark: [52, 26, 32], prop: [255, 240, 214]
    },
    crimson: {
      key: 'crimson', body: [204, 44, 54], stripe: [255, 236, 204], accent: [255, 190, 90], tip: [255, 236, 204],
      floatSide: [244, 226, 192], floatTop: [184, 34, 46], floatBot: [92, 40, 46], glass: [40, 138, 152],
      glassHot: [255, 204, 130], strut: [246, 228, 196], dark: [70, 36, 40], prop: [255, 240, 214]
    },
    teal: {
      key: 'teal', body: [250, 238, 214], stripe: [24, 128, 138], accent: [255, 196, 96], tip: [24, 128, 138],
      floatSide: [244, 230, 200], floatTop: [24, 128, 138], floatBot: [40, 70, 78], glass: [36, 132, 150],
      glassHot: [255, 198, 124], strut: [236, 216, 180], dark: [40, 62, 66], prop: [255, 242, 220]
    },
    storm: {
      key: 'storm', body: [76, 72, 86], stripe: [255, 168, 74], accent: [255, 168, 74], tip: [255, 168, 74],
      floatSide: [116, 110, 124], floatTop: [255, 168, 74], floatBot: [44, 40, 50], glass: [36, 132, 150],
      glassHot: [255, 190, 110], strut: [168, 160, 172], dark: [36, 32, 40], prop: [255, 236, 214]
    },
    vesper: {
      key: 'vesper', body: [56, 46, 62], stripe: [255, 192, 96], accent: [255, 110, 70], tip: [255, 192, 96],
      floatSide: [74, 62, 80], floatTop: [236, 168, 72], floatBot: [34, 26, 36], glass: [255, 150, 80],
      glassHot: [255, 196, 120], strut: [156, 136, 146], dark: [30, 22, 30], prop: [255, 214, 190]
    }
  };
  EW.PALETTES = PALETTES;

  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) {
    var l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  }

  /* lofted fuselage stations: [z, rx, ry, cy, paintMode] */
  var FUSE = [
    [5.45, 0.10, 0.10, 3.22, 'stripe'], [4.75, 0.48, 0.46, 3.24, 'stripe'],
    [3.70, 0.82, 0.80, 3.32, 'body'], [2.40, 0.93, 0.94, 3.38, 'body'],
    [0.60, 0.92, 0.95, 3.42, 'body'], [-1.50, 0.80, 0.84, 3.48, 'body'],
    [-3.30, 0.56, 0.62, 3.62, 'body'], [-4.85, 0.22, 0.30, 3.78, 'stripe']
  ];
  var FLOATS = [
    [3.15, 0.06, 0.86, 0.40], [2.45, 0.34, 1.06, 0.02], [1.00, 0.42, 1.02, 0.00],
    [-1.20, 0.42, 1.00, 0.00], [-2.70, 0.34, 0.98, 0.06], [-3.65, 0.10, 0.86, 0.34]
  ];
  var WING_Y = 4.42, WING_HALF = 6.9;
  function wingY(x) { return WING_Y + Math.abs(x) * 0.036; }
  function wingLE(x) { return EW.lerp(1.5, 1.0, EW.clamp((Math.abs(x) - 0.55) / 6.35, 0, 1)); }
  function wingTE(x) { return EW.lerp(-0.85, -0.45, EW.clamp((Math.abs(x) - 0.55) / 6.35, 0, 1)); }

  function buildGeometry(pal) {
    var faces = [];
    function poly(pts, c) {
      var n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
      if (!isFinite(n[0])) { n = [0, 1, 0]; }
      faces.push({ p: pts, c: c, n: n });
    }
    function line(a, b, c, w) { faces.push({ line: true, a: a, b: b, c: c, w: w || 0.15 }); }

    /* ---- fuselage: octagonal loft, cream with crimson cheatline & cowling ---- */
    for (var i = 0; i < FUSE.length - 1; i++) {
      var A = FUSE[i], B = FUSE[i + 1];
      for (var k = 0; k < 8; k++) {
        var a0 = (k * 45 + 22.5) * PI / 180, a1 = ((k + 1) * 45 + 22.5) * PI / 180;
        var pa = [Math.cos(a0) * A[1], A[3] + Math.sin(a0) * A[2], A[0]];
        var pb = [Math.cos(a1) * A[1], A[3] + Math.sin(a1) * A[2], A[0]];
        var pc = [Math.cos(a1) * B[1], B[3] + Math.sin(a1) * B[2], B[0]];
        var pd = [Math.cos(a0) * B[1], B[3] + Math.sin(a0) * B[2], B[0]];
        var stripeSector = (k === 3 || k === 7);
        var c = (A[4] === 'stripe' || stripeSector) ? pal.stripe : pal.body;
        poly([pa, pb, pc, pd], c);
      }
    }
    poly([[0.62, 3.14, 1.75], [0.62, 2.72, 1.85], [-0.62, 2.72, 1.85], [-0.62, 3.14, 1.75]], pal.accent); // belly emblem

    /* ---- canopy: warm glass + frame ---- */
    poly([[-0.62, 4.22, 3.05], [0, 4.56, 3.1], [0, 4.68, 1.35], [-0.56, 4.26, 1.3]], pal.glassHot);
    poly([[0.62, 4.22, 3.05], [0, 4.56, 3.1], [0, 4.68, 1.35], [0.56, 4.26, 1.3]], pal.glassHot);
    poly([[0, 4.68, 1.35], [-0.56, 4.26, 1.3], [-0.6, 4.06, 0.5], [0, 4.4, 0.5]], pal.glass);
    poly([[0, 4.68, 1.35], [0.56, 4.26, 1.3], [0.6, 4.06, 0.5], [0, 4.4, 0.5]], pal.glass);
    line([-0.62, 4.22, 3.05], [0, 4.56, 3.1], pal.body, 0.08);
    line([0.62, 4.22, 3.05], [0, 4.56, 3.1], pal.body, 0.08);
    line([0, 4.56, 3.1], [0, 4.68, 1.35], pal.stripe, 0.07);
    line([0, 4.68, 1.35], [0, 4.4, 0.5], pal.stripe, 0.07);

    /* ---- high wing with dihedral, crimson tips, amber sunburst decals ---- */
    for (var s = -1; s <= 1; s += 2) {
      var rX = 0.55 * s, tX = WING_HALF * s;
      var rLE = [rX, wingY(rX), 1.5], rTE = [rX, wingY(rX), -0.85];
      var tLE = [tX, wingY(tX), 1.0], tTE = [tX, wingY(tX), -0.45];
      var TH = 0.22;
      poly([rLE, tLE, tTE, rTE], pal.body); // top
      poly([[rLE[0], rLE[1] - TH, rLE[2]], [tLE[0], tLE[1] - TH, tLE[2]], [tTE[0], tTE[1] - TH, tTE[2]], [rTE[0], rTE[1] - TH, rTE[2]]], EW.mix3(pal.body, pal.dark, 0.12)); // bottom
      poly([rLE, tLE, [tLE[0], tLE[1] - TH, tLE[2]], [rLE[0], rLE[1] - TH, rLE[2]]], pal.accent); // leading edge
      poly([tLE, tTE, [tTE[0], tTE[1] - TH, tTE[2]], [tLE[0], tLE[1] - TH, tLE[2]]], pal.tip); // tip cap
      // wingtip stripe + sunburst decals floating a hair above the top surface
      function top(x, z) { return [x * s, wingY(x) + 0.02, z]; }
      poly([top(5.55, wingLE(5.55)), top(6.88, wingLE(6.88)), top(6.88, wingTE(6.88)), top(5.55, wingTE(5.55))], pal.tip);
      poly([top(2.5, 0.72), top(3.25, 0.6), top(3.9, -0.05), top(3.15, 0.08)], pal.accent);
      poly([top(3.35, 0.84), top(4.05, 0.76), top(4.62, 0.2), top(3.95, 0.3)], pal.tip);
      poly([top(4.1, -0.02), top(4.75, -0.12), top(5.1, -0.55), top(4.45, -0.48)], pal.accent);
    }
    poly([[-0.42, 4.36, 1.1], [0.42, 4.36, 1.1], [0.36, 4.34, -0.35], [-0.36, 4.34, -0.35]], EW.mix3(pal.body, pal.dark, 0.1));

    /* ---- twin floats: lofted pontoons, crimson bow/stern, cream hulls ---- */
    for (var fs = -1; fs <= 1; fs += 2) {
      var cx = 1.62 * fs;
      for (var j = 0; j < FLOATS.length - 1; j++) {
        var F = FLOATS[j], G = FLOATS[j + 1];
        var endSeg = (j === 0 || j === FLOATS.length - 2);
        var sideC = endSeg ? pal.stripe : pal.floatSide;
        // right (+x) and left (-x) flanks
        poly([[cx + F[1], F[2], F[0]], [cx + G[1], G[2], G[0]], [cx + G[1], G[3], G[0]], [cx + F[1], F[3], F[0]]], sideC);
        poly([[cx - F[1], F[2], F[0]], [cx - G[1], G[2], G[0]], [cx - G[1], G[3], G[0]], [cx - F[1], F[3], F[0]]], sideC);
        // deck (crimson) and planing bottom
        poly([[cx - F[1], F[2], F[0]], [cx + F[1], F[2], F[0]], [cx + G[1], G[2], G[0]], [cx - G[1], G[2], G[0]]], pal.floatTop);
        poly([[cx - F[1], F[3], F[0]], [cx + F[1], F[3], F[0]], [cx + G[1], G[3], G[0]], [cx - G[1], G[3], G[0]]], pal.floatBot);
      }
      // float struts up to the fuselage belly
      line([cx, 1.04, 1.65], [0.7 * fs, 2.7, 1.35], pal.strut, 0.15);
      line([cx, 1.04, 0.8], [0.7 * fs, 2.7, 0.85], pal.strut, 0.13);
      line([cx, 1.0, -1.65], [0.7 * fs, 2.74, -1.2], pal.strut, 0.15);
      line([cx, 1.0, -0.85], [0.7 * fs, 2.74, -0.75], pal.strut, 0.13);
      // wing struts
      line([0.9 * fs, 2.56, 1.05], [4.25 * fs, 4.36, 0.72], pal.strut, 0.14);
      line([0.9 * fs, 2.56, -0.75], [4.25 * fs, 4.36, -0.42], pal.strut, 0.14);
    }

    /* ---- horizontal stabilizer + fin (fixed parts) ---- */
    for (var hs = -1; hs <= 1; hs += 2) {
      var sx = 2.45 * hs;
      poly([[0.2 * hs, 4.0, -4.3], [sx, 4.0, -4.52], [sx, 4.0, -5.55], [0.2 * hs, 4.0, -5.72]], pal.body);
      poly([[sx * 0.8, 4.012, -4.47], [sx, 4.012, -4.52], [sx, 4.012, -5.55], [sx * 0.8, 4.012, -5.62]], pal.tip);
    }
    for (var fx2 = -1; fx2 <= 1; fx2 += 2) {
      var qx = 0.07 * fx2;
      poly([[qx, 4.45, -4.15], [qx, 5.66, -4.86], [qx, 5.66, -5.68], [qx, 4.45, -5.78]], pal.body);
      poly([[qx, 5.66, -4.86], [qx, 6.76, -5.26], [qx, 6.76, -5.86], [qx, 5.66, -5.68]], pal.tip);
    }
    poly([[-0.07, 6.76, -5.26], [0.07, 6.76, -5.26], [0.07, 6.76, -5.86], [-0.07, 6.76, -5.86]], pal.tip);

    /* ---- propeller spinner (blur disc is drawn additively in draw()) ---- */
    var nz = 5.46, ny = 3.22, tip = [0, ny, 6.1];
    for (var p = 0; p < 6; p++) {
      var an0 = p * PI / 3, an1 = (p + 1) * PI / 3;
      poly([tip, [Math.cos(an0) * 0.3, ny + Math.sin(an0) * 0.3, nz], [Math.cos(an1) * 0.3, ny + Math.sin(an1) * 0.3, nz]], pal.stripe);
    }
    return faces;
  }

  var CACHE = {};

  /* ---- dynamic control surfaces, rebuilt from deflection each frame ---- */
  function addDynamics(faces, pal, st) {
    var roll = EW.clamp(st.rollCmd || 0, -1, 1), pitch = EW.clamp(st.pitchCmd || 0, -1, 1), yaw = EW.clamp(st.yawCmd || 0, -1, 1);
    for (var s = -1; s <= 1; s += 2) {
      var xi = 3.25 * s, xo = 6.42 * s;
      var d = (s > 0 ? roll : -roll) * 0.42;
      var sy = Math.sin(d) * 0.32, cz = Math.cos(d) * 0.32;
      var zi = wingTE(xi), zo = wingTE(xo), yi = wingY(xi), yo = wingY(xo);
      var pts = [[xi, yi, zi], [xo, yo, zo], [xo, yo + sy, zo - cz], [xi, yi + sy, zi - cz]];
      var n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
      faces.push({ p: pts, c: pal.stripe, n: n });
    }
    // elevator
    var de = pitch * 0.38, ey = Math.sin(de) * 0.3, ez = Math.cos(de) * 0.3;
    var ep = [[-2.3, 3.98, -5.42], [2.3, 3.98, -5.42], [2.3, 3.98 + ey, -5.42 - ez], [-2.3, 3.98 + ey, -5.42 - ez]];
    faces.push({ p: ep, c: pal.stripe, n: norm(cross(sub(ep[1], ep[0]), sub(ep[2], ep[0]))) });
    // rudder
    var dr = yaw * 0.42, rx = Math.sin(dr) * 0.46, rz = Math.cos(dr) * 0.46;
    var rp = [[0, 6.76, -5.83], [rx, 6.76, -5.83 - rz], [rx, 4.92, -5.74 - rz], [0, 4.92, -5.74]];
    faces.push({ p: rp, c: pal.stripe, n: norm(cross(sub(rp[1], rp[0]), sub(rp[2], rp[0]))) });
  }

  var SUN = { x: 0, y: 0, z: 0 };

  /**
   * Draw a seaplane. R = renderer (needs R.basis), st = flight/visual state
   * {x,y,z,yaw,pitch,roll,rollCmd,pitchCmd,yawCmd,rpm,propPhase,thr...}, pal = livery.
   */
  function draw(R, st, pal, opts) {
    opts = opts || {};
    var geo = CACHE[pal.key] || (CACHE[pal.key] = buildGeometry(pal));
    var faces = geo.slice();
    addDynamics(faces, pal, st);
    var b = R.basis, f = b.f, cx = b.cx, cy = b.cy;

    // local -> world orientation columns (yaw, then pitch, then roll)
    var cyw = Math.cos(st.yaw), syw = Math.sin(st.yaw), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch);
    var cr = Math.cos(st.roll), sr = Math.sin(st.roll);
    // yaw basis: X=(cy,0,0? ) -> columns
    var Xx = cyw, Xy = 0, Xz = syw;      // yawed local x
    var Yx = 0, Yy = 1, Yz = 0;
    var Zx = syw, Zy = 0, Zz = -cyw;
    // pitch about yawed x
    var Y2x = Yx * cp - Zx * sp, Y2y = Yy * cp - Zy * sp, Y2z = Yz * cp - Zz * sp;
    var Z2x = Zx * cp + Yx * sp, Z2y = Zy * cp + Yy * sp, Z2z = Zz * cp + Yz * sp;
    // roll about Z2
    var Ax = Xx * cr - Y2x * sr, Ay = Xy * cr - Y2y * sr, Az = Xz * cr - Y2z * sr;
    var Bx = Y2x * cr + Xx * sr, By = Y2y * cr + Xy * sr, Bz = Y2z * cr + Xz * sr;
    // sun in local frame
    var SV = EW.SUNV;
    var slx = SV.x * Ax + SV.y * Ay + SV.z * Az;
    var sly = SV.x * Bx + SV.y * By + SV.z * Bz;
    var slz = SV.x * Z2x + SV.y * Z2y + SV.z * Z2z;

    var ox = st.x, oy = st.y, oz = st.z;
    var flex = (0.05 + Math.abs(st.roll || 0) * 0.2 + Math.max(0, st.pitchCmd || 0) * 0.12 + Math.abs(st.rollCmd || 0) * 0.1) * (opts.noProp ? 0 : 1);
    function camPt(p, o) {
      var lx = p[0], ly = p[1], lz = p[2];
      if (ly > 4.12 && ly < 5.05 && Math.abs(lx) > 1.1) ly += flex * Math.pow(Math.abs(lx) / 6.9, 2);
      var wx = ox + Ax * lx + Bx * ly + Z2x * lz;
      var wy = oy + Ay * lx + By * ly + Z2y * lz;
      var wz = oz + Az * lx + Bz * ly + Z2z * lz;
      var dx = wx - b.px, dy = wy - b.py, dz = wz - b.pz;
      o[0] = dx * b.rx + dy * b.ry + dz * b.rz;
      o[1] = dx * b.ux + dy * b.uy + dz * b.uz;
      o[2] = dx * b.fx + dy * b.fy + dz * b.fz;
      return o;
    }
    var tmp = [0, 0, 0], tmp2 = [0, 0, 0];

    // depth-sort faces far -> near
    var list = [];
    for (var i = 0; i < faces.length; i++) {
      var fc = faces[i], d;
      if (fc.line) {
        camPt(fc.a, tmp); camPt(fc.b, tmp2);
        d = (tmp[2] + tmp2[2]) * 0.5;
      } else {
        var px = 0, py = 0, pz = 0, ok = true;
        for (var k = 0; k < fc.p.length; k++) {
          camPt(fc.p[k], tmp);
          if (tmp[2] < 0.35) { ok = false; break; }
          px += tmp[0]; py += tmp[1]; pz += tmp[2];
        }
        if (!ok) continue;
        d = pz / fc.p.length;
        fc._px = px / fc.p.length; fc._py = py / fc.p.length; fc._pz = pz / fc.p.length;
      }
      if (d < 0.3) continue;
      list.push({ f: fc, d: d });
    }
    list.sort(function (a, c) { return c.d - a.d; });

    var ctx = R.ctx;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (var li = 0; li < list.length; li++) {
      var face = list[li].f;
      if (face.line) {
        camPt(face.a, tmp); camPt(face.b, tmp2);
        var x1 = cx + tmp[0] / tmp[2] * f, y1 = cy - tmp[1] / tmp[2] * f;
        var x2 = cx + tmp2[0] / tmp2[2] * f, y2 = cy - tmp2[1] / tmp2[2] * f;
        var zm = (tmp[2] + tmp2[2]) * 0.5, wpx = Math.max(1.2, face.w * f / zm);
        ctx.strokeStyle = EW.rgbStr([face.c[0] * 0.78, face.c[1] * 0.76, face.c[2] * 0.78]);
        ctx.lineWidth = wpx;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        continue;
      }
      // two-sided warm shading
      var lit = face.n[0] * slx + face.n[1] * sly + face.n[2] * slz;
      var ab = Math.abs(lit), warm = lit > 0 ? ab : ab * 0.3;
      var sh = 0.5 + 0.46 * ab + 0.12 * Math.max(0, face.n[1]);
      if (face.n[1] < -0.15) sh *= 0.84;
      var c = face.c;
      var rr = Math.min(252, c[0] * sh + 16 * warm), gg = Math.min(250, c[1] * sh + 7 * warm), bb = Math.min(246, c[2] * (sh * 0.92) + 8 * (1 - ab));
      ctx.fillStyle = EW.rgbStr([rr, gg, bb]);
      var zc = face._pz, sx0 = cx + face._px / zc * f, sy0 = cy - face._py / zc * f;
      ctx.beginPath();
      for (var q = 0; q < face.p.length; q++) {
        camPt(face.p[q], tmp);
        var sxp = cx + tmp[0] / tmp[2] * f, syp = cy - tmp[1] / tmp[2] * f;
        if (q === 0) ctx.moveTo(sxp, syp); else ctx.lineTo(sxp, syp);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.8; ctx.stroke();
    }

    /* ---- propeller blur disc / blades, drawn additively ---- */
    if (!opts.noProp) {
      var rpm = EW.clamp(st.rpm || 0, 0, 1.2);
      var pc = camPt([0, 3.22, 5.58], [0, 0, 0]);
      if (pc[2] > 1) {
        var psc = f / pc[2], pcx = cx + pc[0] / pc[2] * f, pcy = cy - pc[1] / pc[2] * f;
        var phase = st.propPhase || 0;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        if (rpm > 0.25) {
          // radial blur disc from projected rim points, with crisp motion-blur blade wedges
          var pt2 = [], pa2, ang, ex, ey, dcx = 0, dcy = 0;
          for (pa2 = 0; pa2 < 20; pa2++) {
            ang = pa2 / 20 * PI * 2;
            camPt([Math.cos(ang) * 1.58, 3.22 + Math.sin(ang) * 1.58, 5.58], tmp);
            ex = cx + tmp[0] / tmp[2] * f; ey = cy - tmp[1] / tmp[2] * f; pt2.push([ex, ey]); dcx += ex; dcy += ey;
          }
          dcx /= 20; dcy /= 20;
          var rr0 = Math.sqrt((pt2[6][0] - dcx) * (pt2[6][0] - dcx) + (pt2[6][1] - dcy) * (pt2[6][1] - dcy)) || 4;
          var dg = ctx.createRadialGradient(dcx, dcy, rr0 * 0.08, dcx, dcy, rr0 * 1.06);
          dg.addColorStop(0, 'rgba(255,236,205,0.02)'); dg.addColorStop(0.55, 'rgba(255,232,196,' + (0.09 + rpm * 0.11).toFixed(3) + ')');
          dg.addColorStop(0.85, 'rgba(255,244,222,' + (0.2 + rpm * 0.18).toFixed(3) + ')'); dg.addColorStop(1, 'rgba(255,220,170,0)');
          ctx.beginPath(); ctx.moveTo(pt2[0][0], pt2[0][1]); for (pa2 = 1; pa2 < 20; pa2++) ctx.lineTo(pt2[pa2][0], pt2[pa2][1]); ctx.closePath();
          ctx.fillStyle = dg; ctx.fill();
          var ns = 6;
          for (var sb = 0; sb < ns; sb++) {
            var a0 = phase + sb * PI * 2 / ns, a1 = a0 + 0.5;
            camPt([Math.cos(a0) * 0.24, 3.22 + Math.sin(a0) * 0.24, 5.58], tmp);
            camPt([Math.cos(a1) * 1.5, 3.22 + Math.sin(a1) * 1.5, 5.58], tmp2);
            var bx0 = cx + tmp[0] / tmp[2] * f, by0 = cy - tmp[1] / tmp[2] * f, bx1 = cx + tmp2[0] / tmp2[2] * f, by1 = cy - tmp2[1] / tmp2[2] * f;
            ctx.strokeStyle = 'rgba(255,244,224,' + (0.26 + rpm * 0.24).toFixed(3) + ')';
            ctx.lineWidth = Math.max(2, 0.11 * psc);
            ctx.beginPath(); ctx.moveTo(bx0, by0); ctx.lineTo(bx1, by1); ctx.stroke();
            var a2 = a0 + 0.07; camPt([Math.cos(a2) * 1.5, 3.22 + Math.sin(a2) * 1.5, 5.58], tmp);
            ctx.strokeStyle = 'rgba(58,32,28,' + (0.12 + rpm * 0.06).toFixed(3) + ')';
            ctx.lineWidth = Math.max(1, 0.045 * psc);
            ctx.beginPath(); ctx.moveTo(bx0, by0); ctx.lineTo(cx + tmp[0] / tmp[2] * f, cy - tmp[1] / tmp[2] * f); ctx.stroke();
          }
          // rim glint arc
          ctx.beginPath(); ctx.moveTo(pt2[0][0], pt2[0][1]); for (pa2 = 1; pa2 <= 10; pa2++) ctx.lineTo(pt2[pa2][0], pt2[pa2][1]);
          ctx.strokeStyle = 'rgba(255,226,180,' + (0.22 + rpm * 0.2).toFixed(3) + ')';
          ctx.lineWidth = Math.max(1.2, 0.055 * psc); ctx.stroke();
        } else {
          // idle: two crisp wooden blades
          for (var bl = 0; bl < 2; bl++) {
            var ab2 = phase + bl * PI;
            camPt([0, 3.22, 5.62], tmp);
            camPt([Math.cos(ab2) * 1.5, 3.22 + Math.sin(ab2) * 1.5, 5.62], tmp2);
            ctx.strokeStyle = EW.rgbStr(pal.dark, 0.9);
            ctx.lineWidth = Math.max(2, 0.16 * psc);
            ctx.beginPath();
            ctx.moveTo(cx + tmp[0] / tmp[2] * f, cy - tmp[1] / tmp[2] * f);
            ctx.lineTo(cx + tmp2[0] / tmp2[2] * f, cy - tmp2[1] / tmp2[2] * f);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    /* ---- navigation lights: red port, green starboard, white strobe, amber beacon ---- */
    if (!opts.noLights) {
      var lights = [
        { p: [-6.98, wingY(6.98) + 0.02, -0.2], c: [255, 84, 70] },
        { p: [6.98, wingY(6.98) + 0.02, -0.2], c: [96, 255, 170] },
        { p: [0, 4.84, -0.5], c: [255, 170, 70], small: true }
      ];
      var blink = (opts.time || 0) % 1.3 < 0.1;
      if (blink) lights.push({ p: [0, 6.8, -5.9], c: [255, 248, 230] });
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var ld = 0; ld < lights.length; ld++) {
        var L = lights[ld];
        camPt(L.p, tmp);
        if (tmp[2] < 1.5) continue;
        var lx = cx + tmp[0] / tmp[2] * f, ly = cy - tmp[1] / tmp[2] * f;
        var rad = Math.max(3, (L.small ? 0.35 : 0.62) * f / tmp[2]) * (blink && ld === 3 ? 1.8 : 1);
        var gr = ctx.createRadialGradient(lx, ly, 0, lx, ly, rad * 2.4);
        gr.addColorStop(0, 'rgba(' + L.c[0] + ',' + L.c[1] + ',' + L.c[2] + ',0.95)');
        gr.addColorStop(0.3, 'rgba(' + L.c[0] + ',' + L.c[1] + ',' + L.c[2] + ',0.45)');
        gr.addColorStop(1, 'rgba(' + L.c[0] + ',' + L.c[1] + ',' + L.c[2] + ',0)');
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.arc(lx, ly, rad * 2.4, 0, PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  EW.PlaneModel = { draw: draw, PALETTES: PALETTES };
})();
