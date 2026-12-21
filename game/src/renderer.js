/* ==========================================================================
   EMBERWING — renderer.js
   Software-3D Canvas 2D renderer: perspective camera with roll, sunset sky
   with sun, clouds and hazy mesa silhouettes, depth-sorted canyon heightfield
   and river ribbon with glitter, props (rings, balloons, waterfalls, bridges,
   mesa towns, docks, buoy lanes, birds), seaplanes, particles & overlays.
   ========================================================================== */
(function () {
  'use strict';
  var EW = window.EW, W = EW.World, PI = Math.PI, TAU = PI * 2, SUNV = EW.SUNV;
  var SUNH = (function () { var l = Math.sqrt(SUNV.x * SUNV.x + SUNV.z * SUNV.z); return { x: SUNV.x / l, z: SUNV.z / l }; })();
  var SKY = {
    golden: ['#12325c', '#3b4d86', '#a4567e', '#e8744d', '#ffb24f', '#ffe7a8', '#5a2c3e'],
    haze: ['#2c3a5a', '#6a5478', '#b26a6a', '#e08a54', '#f5b56a', '#f7d7a0', '#6a4038'],
    dusk: ['#100e34', '#361f5e', '#7d2d6c', '#d6435c', '#ff8f52', '#ffd08a', '#3a2038'],
    storm: ['#2c2c3a', '#52455a', '#8a5a5a', '#c07a52', '#e2a862', '#f0cf98', '#4a342e'],
    night: ['#04081a', '#111a46', '#33245e', '#7c3560', '#d8654e', '#ffcf96', '#100b20']
  };
  var FOG = { golden: [[238, 144, 98], 0.00084], haze: [[228, 152, 102], 0.0014], dusk: [[142, 86, 136], 0.0012], storm: [[178, 140, 104], 0.0023], night: [[34, 30, 64], 0.00145] };
  var BPAL = { crimson: ['#e34b45', '#ffe6c2', '#a8233a'], teal: ['#1ba6a6', '#ffe9c4', '#0c6a74'], amber: ['#ffb347', '#8f2f3c', '#ffe6b8'], plum: ['#8b3b7a', '#ffcf7a', '#5a2556'] };
  var GCOL = { rings: [255, 150, 60], storm: [255, 160, 86], mail: [86, 226, 196], thermal: [128, 238, 162], photo: [255, 214, 116], slalom: [255, 112, 84], festival: [255, 226, 122] };
  var CLOUDS = [], MOTES = [], STARS = [];
  (function () {
    var r = EW.rng(7771), i;
    for (i = 0; i < 18; i++) CLOUDS.push({ az: i * TAU / 18 + r() * 0.22, el: 0.06 + r() * 0.32, w: 0.14 + r() * 0.2, h: 0.015 + r() * 0.022, seed: r() * 100, a: 0.46 + r() * 0.3, streak: false });
    for (i = 0; i < 14; i++) CLOUDS.push({ az: i * TAU / 14 + r() * 0.3, el: 0.07 + r() * 0.26, w: 0.3 + r() * 0.3, h: 0.007 + r() * 0.009, seed: r() * 100, a: 0.3 + r() * 0.24, streak: true });
    r = EW.rng(3311);
    for (i = 0; i < 64; i++) MOTES.push({ x: r(), y: r(), s: 0.5 + r() * 1.4, ph: r() * TAU, sp: 0.15 + r() * 0.4 });
    r = EW.rng(9182);
    for (i = 0; i < 64; i++) STARS.push({ az: r() * TAU, el: 0.24 + r() * 0.9, s: 0.6 + r() * 1.5, ph: r() * TAU });
  })();
  function spr(r, g, b) {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',1)'); gr.addColorStop(0.35, 'rgba(' + r + ',' + g + ',' + b + ',0.55)'); gr.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return c;
  }
  function sm(a, b, x) { var t = EW.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function mesa(az, s) {
    return sm(0.05, 0.5, Math.sin(az * 2 + s) * 0.62 + Math.sin(az * 5.1 + s * 2.1) * 0.26 + Math.sin(az * 11 + s * 0.7) * 0.1) + 0.55 * sm(0.12, 0.55, Math.sin(az * 3.6 + s * 3.3) * 0.5 + Math.sin(az * 1.3 + s) * 0.5);
  }

  function Renderer(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d', { alpha: false });
    this.W = 1280; this.H = 720; this.dpr = 1;
    this.basis = { px: 0, py: 0, pz: 0, rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0, fx: 0, fy: 0, fz: 1, f: 600, cx: 640, cy: 360 };
    this.cam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 62 };
    this._pool = []; this._active = []; this._tc = new Float32Array(W.terrain.count * 3); this._wc = new Float32Array(W.water.verts.length);
    this.parts = []; this._partI = 0; this.wake = []; this.trail = []; this._trT = 0; this._wakeT = 0; this._exT = 0; this._spT = 0; this._mistT = 0;
    this.sprites = { white: spr(255, 246, 230), amber: spr(255, 176, 80), smoke: spr(150, 140, 150), teal: spr(120, 236, 214), red: spr(255, 96, 80), green: spr(120, 255, 170), gold: spr(255, 224, 150) };
    this.frameInfo = { sun: { x: 0, y: 0, vis: false } };
    this._townArt = W.towns.map(function (t) {
      var rnd = EW.rng(t.seed), bs = [];
      for (var i = 0; i < 22; i++) {
        var row = i < 7 ? 0 : i < 15 ? 1 : 2;
        bs.push({ row: row, ox: (rnd() * 2 - 1) * (0.52 + row * 0.16), w: 8 + rnd() * 14, h: (row === 0 ? 8 : 6) + rnd() * 8, lit: rnd() > 0.25, wins: 2 + ((rnd() * 3) | 0), arch: rnd() > 0.6, tone: rnd() });
      }
      return bs;
    });
    this.resize();
  }
  Renderer.prototype.resize = function () {
    var w = Math.max(640, window.innerWidth || 1280), h = Math.max(360, window.innerHeight || 720);
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5); this.W = w; this.H = h;
    this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr);
  };
  Renderer.prototype.setCamera = function (cam) {
    var b = this.basis, c = Math.cos(cam.yaw), s = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    var fx = s * cp, fy = sp, fz = -c * cp, rx = c, rz = s;
    var ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy, cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
    b.px = cam.x; b.py = cam.y; b.pz = cam.z;
    b.rx = rx * cr - ux * sr; b.ry = -uy * sr; b.rz = rz * cr - uz * sr;
    b.ux = ux * cr + rx * sr; b.uy = uy * cr; b.uz = uz * cr + rz * sr;
    b.fx = fx; b.fy = fy; b.fz = fz;
    b.f = this.H * 0.5 / Math.tan((cam.fov || 62) * PI / 360); b.cx = this.W * 0.5; b.cy = this.H * 0.5;
    this.cam = cam;
  };
  Renderer.prototype.point = function (x, y, z) {
    var b = this.basis, dx = x - b.px, dy = y - b.py, dz = z - b.pz;
    var xc = dx * b.rx + dy * b.ry + dz * b.rz, yc = dx * b.ux + dy * b.uy + dz * b.uz, zc = dx * b.fx + dy * b.fy + dz * b.fz;
    var vis = zc > 0.6;
    return { x: vis ? b.cx + xc / zc * b.f : 0, y: vis ? b.cy - yc / zc * b.f : 0, d: zc, s: vis ? b.f / zc : 0, vis: vis };
  };
  Renderer.prototype.dirPoint = function (dx, dy, dz) {
    var b = this.basis, zc = dx * b.fx + dy * b.fy + dz * b.fz;
    return { x: b.cx + (dx * b.rx + dy * b.ry + dz * b.rz) / zc * b.f, y: b.cy - (dx * b.ux + dy * b.uy + dz * b.uz) / zc * b.f, d: zc, vis: zc > 0.08 };
  };
  Renderer.prototype.localToWorld = function (st, lx, ly, lz) {
    var cy = Math.cos(st.yaw), sy = Math.sin(st.yaw), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch), cr = Math.cos(st.roll), sr = Math.sin(st.roll);
    var y2x = -sy * sp, y2y = cp, y2z = cy * sp, z2x = sy * cp, z2z = -cy * cp;
    var ax = cy * cr - y2x * sr, ay = -y2y * sr, az = sy * cr - y2z * sr, bx = y2x * cr + cy * sr, by = y2y * cr, bz = y2z * cr + sy * sr;
    return [st.x + ax * lx + bx * ly + z2x * lz, st.y + ay * lx + by * ly + sp * lz, st.z + az * lx + bz * ly + z2z * lz];
  };

  /* ---------- sky, sun, clouds, stars, rainbow, mesa silhouettes ---------- */
  Renderer.prototype.seedTrail = function (st) {
    this.trail.length = 0;
    for (var i = 0; i < 18; i++) {
      var back = { x: st.x - Math.sin(st.yaw) * i * 2.3, y: st.y + Math.sin(st.pitch || 0) * i * 2.3, z: st.z + Math.cos(st.yaw) * i * 2.3, yaw: st.yaw, pitch: st.pitch || 0, roll: st.roll || 0 };
      for (var sd = -1; sd <= 1; sd += 2) {
        var wp = this.localToWorld(back, sd * 6.6, 4.66, -0.25);
        this.trail.push({ x: wp[0], y: wp[1], z: wp[2], life: 0.85 - i * 0.035, max: 0.85, side: sd });
      }
    }
  };
  Renderer.prototype._sky = function (t, w) {
    var c = this.ctx, H = this.H, Wd = this.W, b = this.basis, f = b.f, cam = this.cam, pal = SKY[w.key] || SKY.golden, i, gr, R1, R2;
    var yH = Math.tan(cam.pitch) * f, top = yH - H * 1.55;
    c.save(); c.translate(b.cx, b.cy); c.rotate(-cam.roll);
    gr = c.createLinearGradient(0, yH, 0, yH + H * 1.5); gr.addColorStop(0, pal[4]); gr.addColorStop(0.25, pal[6]); gr.addColorStop(1, '#1a0f1e');
    c.fillStyle = gr; c.fillRect(-Wd * 2, yH - 1, Wd * 4, H * 3.2);
    gr = c.createLinearGradient(0, top, 0, yH + 2);
    gr.addColorStop(0, pal[0]); gr.addColorStop(0.24, pal[1]); gr.addColorStop(0.48, pal[1]); gr.addColorStop(0.66, pal[2]); gr.addColorStop(0.82, pal[3]); gr.addColorStop(0.93, pal[4]); gr.addColorStop(1, pal[5]);
    c.fillStyle = gr; c.fillRect(-Wd * 2, top, Wd * 4, H * 1.56 + 2);
    c.save(); c.globalCompositeOperation = 'lighter';
    gr = c.createLinearGradient(0, yH - H * 0.44, 0, yH + 4);
    gr.addColorStop(0, 'rgba(255,150,100,0)'); gr.addColorStop(0.62, 'rgba(255,168,108,' + (0.08 + w.haze * 0.08) + ')'); gr.addColorStop(1, 'rgba(255,216,152,' + (0.19 + w.haze * 0.12) + ')');
    c.fillStyle = gr; c.fillRect(-Wd * 2, yH - H * 0.44, Wd * 4, H * 0.44 + 4); c.restore();
    c.globalCompositeOperation = 'lighter';
    gr = c.createRadialGradient(0, yH, 0, 0, yH, H * 0.95); gr.addColorStop(0, 'rgba(255,190,110,' + (0.34 - w.storm * 0.12) + ')'); gr.addColorStop(0.45, 'rgba(255,140,80,0.12)'); gr.addColorStop(1, 'rgba(255,120,60,0)');
    c.fillStyle = gr; c.fillRect(-Wd * 1.6, yH - H * 1.1, Wd * 3.2, H * 1.2);
    if (w.dusk > 0.4 && w.storm < 0.3) {
      c.fillStyle = '#fff3d8';
      for (i = 0; i < STARS.length; i++) {
        var st = STARS[i], dx = Math.sin(st.az) * Math.cos(st.el), dy = Math.sin(st.el), dz = -Math.cos(st.az) * Math.cos(st.el), zc = dx * b.fx + dy * b.fy + dz * b.fz;
        var yy = dx * b.ux + dy * b.uy + dz * b.uz;
        if (zc > 0.15 && yy > -Math.sin(cam.pitch) + 0.12) { c.globalAlpha = w.dusk * (0.35 + 0.35 * Math.sin(t * 2 + st.ph)); c.beginPath(); c.arc((dx * b.rx + dy * b.ry + dz * b.rz) / zc * f, -yy / zc * f, st.s, 0, TAU); c.fill(); }
      }
      c.globalAlpha = 1;
    }
    c.restore();
    // clouds
    for (i = 0; i < CLOUDS.length; i++) {
      var cl = CLOUDS[i], cd = { x: Math.sin(cl.az) * Math.cos(cl.el), y: Math.sin(cl.el), z: -Math.cos(cl.az) * Math.cos(cl.el) }, p = this.dirPoint(cd.x, cd.y, cd.z);
      if (!p.vis) continue;
      var wp = Math.tan(cl.w) * b.f / p.d, hp = Math.tan(cl.h) * b.f / p.d;
      if (p.x < -wp * 2 || p.x > Wd + wp * 2) continue;
      var near = cd.x * SUNV.x + cd.z * SUNV.z, dark = w.dusk > 0.5, storm = w.storm > 0.5;
      var warm = dark ? '255,150,140' : storm ? '210,170,140' : '255,186,130', cool = dark ? '70,44,110' : storm ? '86,72,84' : '128,84,136';
      var nblob = cl.streak ? 5 : 3;
      for (var k = 0; k < nblob; k++) {
        var rnd = EW.rng((cl.seed * 97 + k * 31) | 0), ox = (rnd() - 0.5) * wp * (cl.streak ? 1.7 : 1.5), oy = (rnd() - 0.5) * hp * (cl.streak ? 0.8 : 0.9), rx = wp * (cl.streak ? 0.4 + rnd() * 0.34 : 0.7 + rnd() * 0.6), ry = hp * (cl.streak ? 0.5 + rnd() * 0.4 : 0.7 + rnd() * 0.6);
        var cg = c.createRadialGradient(ox, oy + ry * 0.35, ry * 0.1, ox, oy, rx);
        cg.addColorStop(0, 'rgba(' + warm + ',' + (cl.a * (cl.streak ? 0.2 : 0.26) * (0.72 + near * 0.3) * (1 - w.storm * 0.25)).toFixed(3) + ')'); cg.addColorStop(0.5, 'rgba(' + cool + ',' + (cl.a * (cl.streak ? 0.14 : 0.18)).toFixed(3) + ')'); cg.addColorStop(1, 'rgba(' + cool + ',0)');
        c.save(); c.translate(p.x + ox, p.y + oy); c.scale(cl.streak ? 2.5 : 1, ry / rx); c.fillStyle = cg; c.beginPath(); c.arc(0, 0, rx, 0, TAU); c.fill(); c.restore();
      }
    }
    // sun
    var sp = this.dirPoint(SUNV.x, SUNV.y, SUNV.z), sv = sp.vis && sp.x > -Wd * 0.4 && sp.x < Wd * 1.4 && sp.y > -H * 0.5 && sp.y < H * 1.5;
    this.frameInfo.sun = { x: sp.x, y: sp.y, vis: sv };
    if (sv) {
      var dm = 1 - w.storm * 0.45 - w.haze * 0.12;
      c.save(); c.globalCompositeOperation = 'lighter';
      R1 = H * 0.5; gr = c.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, R1);
      gr.addColorStop(0, 'rgba(255,166,86,' + (0.13 * dm) + ')'); gr.addColorStop(0.4, 'rgba(255,120,70,' + (0.05 * dm) + ')'); gr.addColorStop(1, 'rgba(255,90,50,0)');
      c.fillStyle = gr; c.fillRect(sp.x - R1, sp.y - R1, R1 * 2, R1 * 2);
      R2 = H * 0.13; gr = c.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, R2);
      gr.addColorStop(0, 'rgba(255,232,182,' + (0.34 * dm) + ')'); gr.addColorStop(0.45, 'rgba(255,180,92,' + (0.13 * dm) + ')'); gr.addColorStop(1, 'rgba(255,150,70,0)');
      c.fillStyle = gr; c.fillRect(sp.x - R2, sp.y - R2, R2 * 2, R2 * 2);
      c.save(); c.translate(sp.x, sp.y); c.scale(1, 0.04); gr = c.createRadialGradient(0, 0, 0, 0, 0, H * 0.5);
      gr.addColorStop(0, 'rgba(255,196,120,' + (0.14 * dm) + ')'); gr.addColorStop(1, 'rgba(255,150,80,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(0, 0, H * 0.5, 0, TAU); c.fill(); c.restore();
      for (i = 0; i < 2; i++) {
        var fgx = sp.x + (b.cx - sp.x) * (0.4 + i * 0.26), fgy = sp.y + (b.cy - sp.y) * (0.4 + i * 0.26), fr2 = H * (0.022 + i * 0.014);
        gr = c.createRadialGradient(fgx, fgy, 0, fgx, fgy, fr2);
        gr.addColorStop(0, 'rgba(255,198,138,' + (0.1 * dm) + ')'); gr.addColorStop(0.65, 'rgba(255,150,104,' + (0.035 * dm) + ')'); gr.addColorStop(1, 'rgba(255,120,80,0)');
        c.fillStyle = gr; c.beginPath(); c.arc(fgx, fgy, fr2, 0, TAU); c.fill();
      }
      R1 = 20 * H / 720; gr = c.createRadialGradient(sp.x, sp.y, R1 * 0.1, sp.x, sp.y, R1);
      gr.addColorStop(0, 'rgba(255,246,220,' + dm + ')'); gr.addColorStop(0.6, 'rgba(255,208,128,' + (0.85 * dm) + ')'); gr.addColorStop(1, 'rgba(255,170,90,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(sp.x, sp.y, R1 * 1.08, 0, TAU); c.fill(); c.restore();
    }
    if (w.rainbow) {
      var rc = ['255,90,90', '255,180,80', '255,240,120', '110,230,140', '110,170,255', '170,110,240'];
      c.save(); c.globalCompositeOperation = 'lighter';
      for (i = 0; i < rc.length; i++) { c.strokeStyle = 'rgba(' + rc[i] + ',' + (0.15 - i * 0.008) + ')'; c.lineWidth = 9 * H / 720; c.beginPath(); c.arc(Wd * 0.34, H * 1.06, H * (0.62 + i * 0.022), PI * 1.12, PI * 1.88); c.stroke(); }
      c.restore();
    }
    // layered mesa silhouettes at infinity
    var Ls = [
      [1.3, 0.078, 0, w.storm > 0.5 ? [196, 154, 126] : w.dusk > 0.5 ? [150, 82, 128] : [220, 128, 116], 0.55],
      [4.6, 0.108, -0.012, w.storm > 0.5 ? [150, 112, 100] : w.dusk > 0.5 ? [104, 50, 104] : [168, 80, 96], 0.8],
      [8.2, 0.07, -0.024, w.storm > 0.5 ? [104, 78, 80] : w.dusk > 0.5 ? [64, 30, 74] : [112, 48, 70], 0.92],
      [14.5, 0.055, -0.032, w.storm > 0.5 ? [74, 58, 66] : w.dusk > 0.5 ? [46, 22, 60] : [84, 38, 62], 0.98]
    ];
    for (var li = 0; li < 4; li++) {
      var L = Ls[li], open = false, last = null, a;
      c.beginPath();
      for (a = cam.yaw - 1.45; a <= cam.yaw + 1.45; a += 0.03) {
        var el = L[2] + L[1] * mesa(a, L[0]) + 0.014 * Math.sin(a * 17 + L[0]), pp = this.dirPoint(Math.sin(a) * Math.cos(el), Math.sin(el), -Math.cos(a) * Math.cos(el));
        if (!pp.vis) { if (open && last) { c.lineTo(last.x, H * 1.6); c.closePath(); open = false; } continue; }
        if (!open) { c.moveTo(pp.x, pp.y); c.lineTo(pp.x, H * 1.6); open = true; } else c.lineTo(pp.x, pp.y);
        last = pp;
      }
      if (open && last) { c.lineTo(last.x, H * 1.6); c.closePath(); }
      c.fillStyle = 'rgba(' + L[3][0] + ',' + L[3][1] + ',' + L[3][2] + ',' + L[4] + ')'; c.fill();
      if (li < 3) { c.strokeStyle = 'rgba(255,214,152,' + ((0.18 - li * 0.03) * (1 - w.storm * 0.5)) + ')'; c.lineWidth = 1.3; c.stroke(); }
    }
  };

  /* ---------- depth-sorted scene: terrain, water, glitter, props, planes ---------- */
  Renderer.prototype._scene = function (sc) {
    var c = this.ctx, Wd = this.W, Hd = this.H, b = this.basis, f = b.f, cx = b.cx, cy = b.cy, t = sc.time, w = sc.weather || EW.WEATHER.golden;
    var F = FOG[w.key] || FOG.golden, fr = F[0][0], fg = F[0][1], fb = F[0][2], fk = F[1];
    var pool = this._pool, list = this._active, pi = 0;
    function add(d) { var o = pool[pi]; if (!o) o = pool[pi] = {}; list[pi] = o; o.d = d; pi++; return o; }
    var px = b.px, py = b.py, pz = b.pz, rx = b.rx, ry = b.ry, rz = b.rz, ux = b.ux, uy = b.uy, uz = b.uz, fx = b.fx, fy = b.fy, fz = b.fz, i, k, o, d, dx, dy, dz;
    function proj4(v, tc) {
      var a0 = v[0] * 3, a1 = v[1] * 3, a2 = v[2] * 3, a3 = v[3] * 3, z0 = tc[a0 + 2], z1 = tc[a1 + 2], z2 = tc[a2 + 2], z3 = tc[a3 + 2];
      if (z0 < 0.8 || z1 < 0.8 || z2 < 0.8 || z3 < 0.8) return null;
      d = (z0 + z1 + z2 + z3) * 0.25; if (d < 1.5) return null;
      var x0 = cx + tc[a0] / z0 * f, y0 = cy - tc[a0 + 1] / z0 * f, x1 = cx + tc[a1] / z1 * f, y1 = cy - tc[a1 + 1] / z1 * f;
      var x2 = cx + tc[a2] / z2 * f, y2 = cy - tc[a2 + 1] / z2 * f, x3 = cx + tc[a3] / z3 * f, y3 = cy - tc[a3 + 1] / z3 * f;
      if ((x0 < -20 && x1 < -20 && x2 < -20 && x3 < -20) || (x0 > Wd + 20 && x1 > Wd + 20 && x2 > Wd + 20 && x3 > Wd + 20)) return null;
      if ((y0 < -20 && y1 < -20 && y2 < -20 && y3 < -20) || (y0 > Hd + 20 && y1 > Hd + 20 && y2 > Hd + 20 && y3 > Hd + 20)) return null;
      return [x0, y0, x1, y1, x2, y2, x3, y3];
    }
    function rct(r, g, bl) { return 'rgb(' + ((r + 0.5) | 0) + ',' + ((g + 0.5) | 0) + ',' + ((bl + 0.5) | 0) + ')'; }
    // terrain
    var T = W.terrain, tv = T.verts, tc = this._tc, i3;
    for (i = 0; i < T.count; i++) {
      i3 = i * 3; dx = tv[i3] - px; dy = tv[i3 + 1] - py; dz = tv[i3 + 2] - pz;
      tc[i3] = dx * rx + dy * ry + dz * rz; tc[i3 + 1] = dx * ux + dy * uy + dz * uz; tc[i3 + 2] = dx * fx + dy * fy + dz * fz;
    }
    for (i = 0; i < T.quads.length; i++) {
      var q = T.quads[i], s4 = proj4(q.i, tc); if (!s4) continue;
      var fq = Math.min(0.9, 1 - Math.exp(-Math.max(0, d - 30) * fk));
      var rim = Math.max(0, q.nx * SUNV.x + q.nz * SUNV.z) * (0.5 + 0.5 * Math.min(1, q.cy / 90)) * 26 * (1 - w.storm * 0.45);
      o = add(d); o.k = 0; o.p = s4;
      o.c = rct(Math.min(255, q.r + rim + (fr - q.r) * fq), Math.min(255, q.g + rim * 0.45 + (fg - q.g) * fq), Math.min(255, q.b + rim * 0.14 + (fb - q.b) * fq));
    }
    // river ribbon
    var Wa = W.water, wv = Wa.verts, wc = this._wc;
    for (i = 0; i < wv.length; i += 3) {
      dx = wv[i] - px; dy = wv[i + 1] - py; dz = wv[i + 2] - pz;
      wc[i] = dx * rx + dy * ry + dz * rz; wc[i + 1] = dx * ux + dy * uy + dz * uz; wc[i + 2] = dx * fx + dy * fy + dz * fz;
    }
    for (i = 0; i < Wa.quads.length; i++) {
      var wq = Wa.quads[i], s5 = proj4(wq.i, wc); if (!s5) continue;
      var v = wq.i, qx = (wv[v[0] * 3] + wv[v[1] * 3] + wv[v[2] * 3] + wv[v[3] * 3]) * 0.25, qz = (wv[v[0] * 3 + 2] + wv[v[1] * 3 + 2] + wv[v[2] * 3 + 2] + wv[v[3] * 3 + 2]) * 0.25;
      var ut = Math.min(1, Math.abs(wq.u)), r2 = 10 + 14 * ut, g2 = 92 + 52 * ut, b2 = 112 + 30 * ut;
      dx = qx - px; dz = qz - pz; var hl = Math.sqrt(dx * dx + dz * dz) || 1, cs = (dx * SUNH.x + dz * SUNH.z) / hl;
      var gl = cs > 0 ? Math.pow(cs, 5) : 0, gm = gl * (0.36 + 0.56 * (0.5 + 0.5 * Math.sin(qz * 0.17 + t * 2.3 + wq.u * 4.4))) * (1 - w.storm * 0.45);
      r2 += (255 - r2) * gm; g2 += (176 - g2) * gm; b2 += (88 - b2) * gm;
      var rf = cs > 0 ? Math.pow(cs, 3) * (0.15 + 0.10 * Math.sin(qz * 0.55 + t * 1.9 + wq.u * 3.2)) : 0;
      r2 += (255 - r2) * rf; g2 += (224 - g2) * rf; b2 += (170 - b2) * rf;
      if (wq.edgeL || wq.edgeR) { var fo = 0.26 + 0.24 * Math.sin(qz * 0.43 + t * 2.6 + (wq.edgeL ? 0 : 2.1)); r2 += (255 - r2) * fo; g2 += (238 - g2) * fo; b2 += (212 - b2) * fo; }
      fq = Math.min(0.9, 1 - Math.exp(-Math.max(0, d - 30) * fk));
      o = add(d - 0.01); o.k = 0; o.p = s5; o.c = rct(r2 + (fr - r2) * fq, g2 + (fg - g2) * fq, b2 + (fb - b2) * fq);
    }
    // sun glitter on the water
    var gl2 = W.glitter;
    for (i = 0; i < gl2.length; i++) {
      var g = gl2[i]; if (Math.abs(g.z - pz) > 840) continue;
      var p = this.point(g.x, 0.12, g.z); if (!p.vis || p.x < -10 || p.x > Wd + 10 || p.y < -10 || p.y > Hd + 10) continue;
      dx = g.x - px; dz = g.z - pz; var gln = Math.sqrt(dx * dx + dz * dz) || 1, cg = (dx * SUNH.x + dz * SUNH.z) / gln;
      var glow = cg > 0 ? Math.pow(cg, 5) : 0, tw = 0.5 + 0.5 * Math.sin(t * g.sp * 1.7 + g.ph), al = (glow * (0.44 + 0.6 * tw) + (g.big ? 0.3 * tw : 0)) * (1 - w.storm * 0.5);
      if (al < 0.05) continue;
      o = add(p.d - 0.05); o.k = 4; o.x = p.x; o.y = p.y; o.l = Math.min(44, g.len * p.s * (0.9 + tw * 1.0)); o.a = Math.min(0.95, al); o.wm = glow > 0.22;
    }
    // ember rings (including the decorative title rings framing the hero plane)
    var ringList = [];
    if (sc.sortie && sc.camMode !== 'title') {
      for (i = 0; i < sc.sortie.gates.length; i++) if (sc.sortie.gates[i].result !== 'hit' && sc.sortie.gates[i].result !== 'skipped') ringList.push(sc.sortie.gates[i]);
      if (this._festival && sc.sortie.bonusRings) for (i = 0; i < sc.sortie.bonusRings.length; i++) if (!sc.sortie.bonusRings[i].taken) ringList.push(sc.sortie.bonusRings[i]);
    } else if (sc.camMode === 'title') {
      // one ember ring hanging in the open sky to the right, clear of the logo and hero plane
      ringList.push({ type: 'rings', x: W.riverX(252) - 116, y: 42, z: 252, R: 9.5, ux: 1, uz: 0, _title: true, _act: false });
    }
    for (i = 0; i < ringList.length; i++) {
      var gt = ringList[i];
      var gp = this.point(gt.x, gt.y, gt.z); if (!gp.vis || gp.d > 1000) continue;
      var Rr = gt.R * gp.s; if (gp.x < -Rr * 2 || gp.x > Wd + Rr * 2 || gp.y < -Rr * 2 || gp.y > Hd + Rr * 2) continue;
      var pts = []; var ok = true;
      for (k = 0; k < 22; k++) {
        var an = k / 22 * TAU, ca = Math.cos(an), sa = Math.sin(an), qp = this.point(gt.x + gt.ux * ca * gt.R, gt.y + sa * gt.R, gt.z + gt.uz * ca * gt.R);
        if (!qp.vis) { ok = false; break; } pts.push(qp.x, qp.y);
      }
      if (!ok) continue;
      o = add(gp.d); o.k = 5; o.pts = pts; o.x = gp.x; o.y = gp.y; o.R = Rr; o.tb = Math.max(1.3, 1.35 * gp.s);
      o.act = gt._title ? !!gt._act : (gt._bonus ? true : gt.i === sc.sortie.gateIdx); o.g = gt;
    }
    // balloons
    for (i = 0; i < W.balloons.length; i++) {
      var ba = W.balloons[i], bp = this.point(ba.x + Math.sin(t * 0.21 + ba.phase) * 3.2, ba.y + Math.sin(t * 0.55 + ba.phase) * 1.8, ba.z + Math.cos(t * 0.17 + ba.phase) * 4);
      if (!bp.vis || bp.d > 1400) continue;
      var br = ba.R * bp.s; if (br < 1.1 || bp.x < -br * 2 || bp.x > Wd + br * 2 || bp.y < -br * 3 || bp.y > Hd + br * 3) continue;
      o = add(bp.d); o.k = 6; o.x = bp.x; o.y = bp.y; o.r = br; o.pal = ba.pal; o.ph = ba.phase;
    }
    // world props
    for (i = 0; i < W.waterfalls.length; i++) { var wf = W.waterfalls[i], wp = this.point(wf.x, (wf.top + wf.baseY) * 0.5, wf.z); if (wp.vis && wp.d < 1100) { o = add(wp.d); o.k = 7; o.wf = wf; } }
    for (i = 0; i < W.bridges.length; i++) { var brg = W.bridges[i], bp3 = this.point(brg.cx, 20, brg.z); if (bp3.vis && bp3.d < 1150 && bp3.d > 8) { o = add(bp3.d); o.k = 8; o.br = brg; } }
    for (i = 0; i < W.towns.length; i++) { var tn = W.towns[i], tp = this.point(tn.x, tn.h + 12, tn.z); if (tp.vis && tp.d < 1500 && tp.d > 40) { o = add(tp.d); o.k = 9; o.tn = tn; o.ti = i; } }
    for (i = 0; i < W.docks.length; i++) {
      var dk = W.docks[i], dp = this.point(dk.centerX, 2, dk.z);
      if (dp.vis && dp.d < 1000 && dp.d > 5) {
        // sort by the near pier tip so foreground water quads never paint over the dock or its crew
        var dtip = this.point(dk.x - dk.side * 21, 2, dk.z - 2), dd0 = dtip.vis ? Math.min(dp.d, dtip.d) : dp.d;
        o = add(dd0 - 1.2); o.k = 10; o.dk = dk; o.dp = dp;
      }
    }
    for (i = 0; i < W.campfires.length; i++) { var cf = W.campfires[i], cp2 = this.point(cf.x, cf.y + 1, cf.z); if (cp2.vis && cp2.d < 650 && cp2.d > 4) { o = add(cp2.d); o.k = 14; o.cf = cf; o.cp = cp2; } }
    for (i = 0; i < W.flocks.length; i++) { var fk2 = W.flocks[i], fp = this.point(fk2.cx, fk2.cy, fk2.cz); if (fp.vis && fp.d < 900) { o = add(fp.d); o.k = 12; o.fl = fk2; } }
    // festival bunting and low balloon parade
    if (this._festival) {
      for (i = 0; i < W.bunting.length; i++) {
        var bn = W.bunting[i];
        if (Math.abs(bn.zL - pz) > 820) continue;
        var bmp = this.point((bn.xL + bn.xR) * 0.5, (bn.yL + bn.yR) * 0.5 - bn.sag * 0.5, (bn.zL + bn.zR) * 0.5);
        if (!bmp.vis || bmp.d > 920 || bmp.d < 6) continue;
        o = add(bmp.d); o.k = 15; o.bn = bn;
      }
      for (i = 0; i < W.parade.length; i++) {
        var pd = W.parade[i], pzz = pd.z + Math.sin(t * 0.13 + pd.phase) * 9;
        if (Math.abs(pzz - pz) > 950) continue;
        var pxx = W.riverX(pzz) + pd.off + Math.sin(t * 0.21 + pd.phase) * 2.2, pyy = pd.y + Math.sin(t * 0.4 + pd.phase) * 1.2;
        var prp = this.point(pxx, pyy, pzz);
        if (!prp.vis || prp.d > 950) continue;
        var prr = pd.R * prp.s; if (prr < 1.2) continue;
        o = add(prp.d); o.k = 16; o.x = prp.x; o.y = prp.y; o.r = prr; o.pal = pd.pal; o.ph = pd.phase; o.ps = prp.s;
      }
    }
    // seaplanes: bias their sort depth so foreground water/terrain quads never paint over them
    if (sc.plane && sc.camMode !== 'cockpit') {
      var pp2 = this.point(sc.plane.x, sc.plane.y + 3.2, sc.plane.z);
      o = add(pp2.d - 7); o.k = 20; o.st = sc.plane; o.pal = sc.palette || EW.PALETTES.sunset;
    }
    if (sc.rival) {
      var rp = this.point(sc.rival.x, sc.rival.y + 3.2, sc.rival.z);
      if (rp.vis) { o = add(rp.d - 7); o.k = 21; o.st = sc.rival; o.pal = EW.PALETTES.vesper; }
    }
    list.length = pi; list.sort(function (a, z) { return z.d - a.d; });
    c.lineJoin = 'round'; c.lineCap = 'round';
    for (i = 0; i < pi; i++) {
      o = list[i];
      if (o.k === 0) {
        var s6 = o.p; c.fillStyle = o.c; c.strokeStyle = o.c; c.lineWidth = 0.8;
        c.beginPath(); c.moveTo(s6[0], s6[1]); c.lineTo(s6[2], s6[3]); c.lineTo(s6[4], s6[5]); c.lineTo(s6[6], s6[7]); c.closePath(); c.fill(); c.stroke();
      } else if (o.k === 4) {
        c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = o.a; c.fillStyle = o.wm ? '#fff0c4' : '#ffe0a0';
        var ll = Math.max(1.6, o.l); c.beginPath(); c.ellipse(o.x, o.y, ll, Math.max(1, ll * 0.2), -0.03, 0, TAU); c.fill(); c.restore();
      } else if (o.k === 5) this._ring(o, t);
      else if (o.k === 6) this._balloon(o, t, w);
      else if (o.k === 7) this._waterfall(o.wf, t);
      else if (o.k === 8) this._bridge(o.br, t, w);
      else if (o.k === 9) this._town(o, t, w);
      else if (o.k === 10) this._dock(o.dk, o.dp, t, w);
      else if (o.k === 12) this._flock(o.fl, t);
      else if (o.k === 14) this._campfire(o, t, w);
      else if (o.k === 15) this._bunting(o.bn, t);
      else if (o.k === 16) this._parade(o, t, w);
      else if (o.k === 20 || o.k === 21) {
        if (o.st.y < 46 && W.isWater(o.st.x, o.st.z)) this._shadow(o.st);
        EW.PlaneModel.draw(this, o.st, o.pal, { time: t + (o.k === 21 ? 5 : 0) });
      }
    }
  };

  Renderer.prototype._ring = function (o, t) {
    var c = this.ctx, col = GCOL[o.g.type] || GCOL.rings, al = o.act ? 1 : 0.62, pts = o.pts, n = pts.length / 2, cs = col[0] + ',' + col[1] + ',' + col[2], i;
    c.save(); c.globalCompositeOperation = 'lighter';
    var gr = c.createRadialGradient(o.x, o.y, o.R * 0.18, o.x, o.y, o.R * (o.act ? 2.05 : 1.9));
    gr.addColorStop(0, 'rgba(' + cs + ',' + ((o.act ? 0.24 : 0.22) * al) + ')'); gr.addColorStop(0.5, 'rgba(' + cs + ',' + ((o.act ? 0.15 : 0.13) * al) + ')'); gr.addColorStop(1, 'rgba(' + cs + ',0)');
    c.fillStyle = gr; c.beginPath(); c.arc(o.x, o.y, o.R * (o.act ? 2.05 : 1.9), 0, TAU); c.fill();
    var g = o.g, sp = this.sprites.amber;
    for (i = 0; i < (o.act ? 8 : 3); i++) {
      var an = t * 1.25 + i * TAU / 8, rad = g.R * 1.06, p = this.point(g.x + g.ux * Math.cos(an) * rad, g.y + Math.sin(an) * rad, g.z + g.uz * Math.cos(an) * rad);
      if (!p.vis) continue;
      var sz = Math.max(3, (0.9 + 0.5 * Math.sin(t * 3 + i * 2)) * p.s * 2.4);
      c.globalAlpha = al * 0.9; c.drawImage(sp, p.x - sz / 2, p.y - sz / 2, sz, sz);
    }
    c.globalAlpha = 1;
    function path() { c.beginPath(); c.moveTo(pts[0], pts[1]); for (var q = 1; q < n; q++) c.lineTo(pts[q * 2], pts[q * 2 + 1]); c.closePath(); }
    path(); c.strokeStyle = 'rgba(' + cs + ',' + ((o.act ? 0.28 : 0.22) * al) + ')'; c.lineWidth = o.tb * (o.act ? 4.0 : 3.6); c.stroke();
    path(); c.strokeStyle = 'rgba(' + cs + ',' + (0.9 * al) + ')'; c.lineWidth = o.tb * (o.act ? 1.55 : 1.35); c.stroke();
    c.globalCompositeOperation = 'source-over';
    path(); c.strokeStyle = 'rgba(255,226,164,' + al + ')'; c.lineWidth = o.tb * (o.act ? 0.8 : 0.62); c.stroke();
    path(); c.strokeStyle = 'rgba(255,250,236,' + al + ')'; c.lineWidth = Math.max(1, o.tb * 0.24); c.stroke();
    if (o.act) { path(); c.setLineDash([o.tb * 1.2, o.tb * 2.6]); c.lineDashOffset = -t * o.tb * 6; c.strokeStyle = 'rgba(255,255,245,' + (0.55 + 0.25 * Math.sin(t * 5)) + ')'; c.lineWidth = Math.max(1, o.tb * 0.3); c.stroke(); c.setLineDash([]); }
    // flight path: a comet trail of ember sparks streaming through the next ring
    if (o.act && !o.g._title) {
      var g2 = o.g, nx = g2.nx || 0, nz = g2.nz || 1, gold = this.sprites.gold;
      c.globalCompositeOperation = 'lighter';
      for (i = 0; i < 12; i++) {
        var u = ((t * 0.42 + i / 12) % 1), along2 = (u - 0.5) * 96;
        var sp3 = this.point(g2.x + nx * along2 + Math.sin(i * 2.3 + t * 2) * 1.8, g2.y + Math.sin(i * 1.9 + t * 1.3) * 1.3, g2.z + nz * along2);
        if (!sp3.vis) continue;
        var ssz = Math.max(3, (0.55 + 0.55 * Math.sin(u * PI)) * sp3.s * 2.7);
        c.globalAlpha = Math.sin(u * PI) * 0.9; c.drawImage(i % 3 === 0 ? gold : sp, sp3.x - ssz / 2, sp3.y - ssz / 2, ssz, ssz);
      }
      c.globalAlpha = 1;
    }
    c.restore();
  };

  Renderer.prototype._balloon = function (o, t, w) {
    var c = this.ctx, x = o.x, y = o.y, r = o.r, p = BPAL[o.pal] || BPAL.crimson;
    if (r < 4) { c.fillStyle = p[0]; c.beginPath(); c.ellipse(x, y, r * 1.1, r * 1.3, 0, 0, TAU); c.fill(); c.fillStyle = p[1]; c.fillRect(x - r * 0.4, y + r, r * 0.8, r * 0.55); return; }
    c.save();
    // warm back-glow so balloons read against the bright sky
    var halo = c.createRadialGradient(x, y, r * 0.4, x, y, r * 2.1);
    halo.addColorStop(0, 'rgba(255,196,120,' + (0.2 - w.storm * 0.08) + ')'); halo.addColorStop(1, 'rgba(255,150,90,0)');
    c.fillStyle = halo; c.beginPath(); c.arc(x, y, r * 2.1, 0, TAU); c.fill();
    function env() {
      c.beginPath(); c.moveTo(x, y - r * 1.42);
      c.bezierCurveTo(x + r * 0.95, y - r * 1.36, x + r * 1.18, y - r * 0.35, x + r * 0.78, y + r * 0.36);
      c.bezierCurveTo(x + r * 0.62, y + r * 0.66, x + r * 0.42, y + r * 0.86, x + r * 0.3, y + r * 1.12);
      c.lineTo(x - r * 0.3, y + r * 1.12);
      c.bezierCurveTo(x - r * 0.42, y + r * 0.86, x - r * 0.62, y + r * 0.66, x - r * 0.78, y + r * 0.36);
      c.bezierCurveTo(x - r * 1.18, y - r * 0.35, x - r * 0.95, y - r * 1.36, x, y - r * 1.42); c.closePath();
    }
    env(); c.fillStyle = p[0]; c.fill();
    c.save(); env(); c.clip();
    var ws = [0.76, 0.5, 0.24];
    for (var i = 0; i < 3; i++) { c.fillStyle = i % 2 ? p[0] : p[1]; c.beginPath(); c.ellipse(x, y - r * 0.15, r * ws[i], r * 1.42, 0, 0, TAU); c.fill(); }
    c.fillStyle = p[2]; c.fillRect(x - r * 1.2, y + r * 0.3, r * 2.4, r * 0.26); c.fillRect(x - r * 1.2, y - r * 0.92, r * 2.4, r * 0.14);
    var gr = c.createLinearGradient(0, y - r * 1.44, 0, y + r * 1.14);
    gr.addColorStop(0, 'rgba(255,226,160,' + (0.55 - w.storm * 0.2) + ')'); gr.addColorStop(0.35, 'rgba(255,190,120,0.06)'); gr.addColorStop(1, 'rgba(40,14,40,0.5)');
    c.fillStyle = gr; c.fillRect(x - r * 1.3, y - r * 1.5, r * 2.6, r * 2.7); c.restore();
    c.strokeStyle = 'rgba(255,228,170,' + (0.55 - w.storm * 0.25) + ')'; c.lineWidth = Math.max(1, r * 0.055); env(); c.stroke();
    c.strokeStyle = 'rgba(58,32,28,0.85)'; c.lineWidth = Math.max(0.8, r * 0.035);
    c.beginPath(); c.moveTo(x - r * 0.28, y + r * 1.1); c.lineTo(x - r * 0.2, y + r * 1.3); c.moveTo(x + r * 0.28, y + r * 1.1); c.lineTo(x + r * 0.2, y + r * 1.3); c.stroke();
    c.fillStyle = '#5c3524'; c.fillRect(x - r * 0.22, y + r * 1.28, r * 0.44, r * 0.34);
    c.fillStyle = '#8a5434'; c.fillRect(x - r * 0.22, y + r * 1.28, r * 0.44, r * 0.1);
    if (w.dusk > 0.4 || w.storm > 0.4) { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.65 + 0.25 * Math.sin(t * 9 + o.ph); var bs = r * 1.4; c.drawImage(this.sprites.amber, x - bs / 2, y + r * 1.02 - bs / 2, bs, bs); c.restore(); }
    c.restore();
  };

  Renderer.prototype._parade = function (o, t, w) {
    var c = this.ctx, r = o.r;
    c.save();
    var cols = ['#ffd27a', '#e2463f', '#5fe0b0'];
    for (var k = 0; k < 3; k++) {
      var x0 = o.x + (k - 1) * r * 0.35, y0 = o.y + r * 1.75, sw = Math.sin(t * 2.6 + o.ph + k * 1.3) * r * 0.55;
      c.strokeStyle = cols[k]; c.globalAlpha = 0.78; c.lineWidth = Math.max(1, r * 0.09);
      c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x0 + sw, y0 + r * 1.2, x0 - sw * 0.6, y0 + r * 2.4); c.stroke();
    }
    c.globalAlpha = 1; c.restore();
    this._balloon(o, t, w);
    if (r > 5) {
      var fg = this.ctx; fg.save(); fg.translate(o.x, o.y + r * 2.55); fg.fillStyle = '#ffd27a';
      fg.beginPath(); fg.moveTo(-r * 0.25, -r * 0.05); fg.lineTo(r * 0.6, 0); fg.lineTo(-r * 0.25, r * 0.42); fg.closePath(); fg.fill(); fg.restore();
    }
  };
  Renderer.prototype._bunting = function (bn, t) {
    var c = this.ctx, n = 12, pts = [], u, p, i;
    for (i = 0; i <= n; i++) {
      u = i / n;
      var x = EW.lerp(bn.xL, bn.xR, u), z = EW.lerp(bn.zL, bn.zR, u);
      var y = EW.lerp(bn.yL, bn.yR, u) - bn.sag * 4 * u * (1 - u);
      p = this.point(x, y, z); pts.push(p);
    }
    c.save();
    c.strokeStyle = 'rgba(58,32,36,0.85)'; c.lineWidth = 1.5;
    c.beginPath(); var open = false;
    for (i = 0; i <= n; i++) { p = pts[i]; if (!p.vis) { open = false; continue; } if (!open) { c.moveTo(p.x, p.y); open = true; } else c.lineTo(p.x, p.y); }
    c.stroke();
    var cols = ['#e2463f', '#ffe6b8', '#1ba6a6', '#ffb347', '#8b3b7a'];
    for (i = 0; i < n; i++) {
      var a = pts[i], b = pts[i + 1]; if (!a.vis || !b.vis) continue;
      var mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5, dx = b.x - a.x, dy = b.y - a.y, dl = Math.sqrt(dx * dx + dy * dy) || 1;
      if (dl < 1.2 || dl > 180) continue;
      var w = Math.min(14, Math.max(1.8, dl * 0.42)), h = Math.min(24, Math.max(2.4, dl * 0.68));
      var wig = Math.sin(t * 4.2 + i * 1.7 + bn.i) * w * 0.18;
      c.fillStyle = cols[(i + bn.i) % cols.length]; c.globalAlpha = 0.96;
      c.beginPath(); c.moveTo(mx - dx / dl * w * 0.5, my - dy / dl * w * 0.5); c.lineTo(mx + dx / dl * w * 0.5, my + dy / dl * w * 0.5); c.lineTo(mx + wig, my + h); c.closePath(); c.fill();
    }
    c.globalAlpha = 1; c.restore();
  };

  Renderer.prototype._waterfall = function (wf, t) {
    var c = this.ctx, pt = this.point(wf.topX, wf.top, wf.z), pb = this.point(wf.baseX, wf.baseY, wf.z);
    if (!pt.vis || !pb.vis) return;
    var wp = 9 * (pt.s + pb.s) * 0.5; if (wp < 1.5) return;
    var ms = 34 * pb.s, gr;
    c.save(); c.globalCompositeOperation = 'lighter';
    gr = c.createRadialGradient(pb.x, pb.y - ms * 0.2, 0, pb.x, pb.y - ms * 0.2, ms * 1.5);
    gr.addColorStop(0, 'rgba(255,236,214,0.5)'); gr.addColorStop(0.5, 'rgba(255,214,190,0.22)'); gr.addColorStop(1, 'rgba(255,200,180,0)');
    c.fillStyle = gr; c.beginPath(); c.arc(pb.x, pb.y - ms * 0.2, ms * 1.5, 0, TAU); c.fill(); c.restore();
    gr = c.createLinearGradient(pt.x, pt.y, pb.x, pb.y);
    gr.addColorStop(0, 'rgba(255,244,224,0.92)'); gr.addColorStop(0.45, 'rgba(186,236,240,0.88)'); gr.addColorStop(1, 'rgba(255,248,236,0.9)');
    c.fillStyle = gr; c.beginPath(); c.moveTo(pt.x - wp * 0.42, pt.y);
    c.quadraticCurveTo((pt.x + pb.x) / 2 - wp * 0.6, (pt.y + pb.y) / 2, pb.x - wp * 0.8, pb.y); c.lineTo(pb.x + wp * 0.8, pb.y);
    c.quadraticCurveTo((pt.x + pb.x) / 2 + wp * 0.6, (pt.y + pb.y) / 2, pt.x + wp * 0.42, pt.y); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,248,0.6)'; c.lineWidth = Math.max(1, wp * 0.13);
    for (var s = 0; s < 3; s++) { var f2 = (t * 0.45 + s * 0.33) % 1, yy = pt.y + (pb.y - pt.y) * f2, xx = pt.x + (pb.x - pt.x) * f2 + (s - 1) * wp * 0.22; c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx + (pb.x - pt.x) * 0.07, yy + (pb.y - pt.y) * 0.07); c.stroke(); }
    c.save(); c.globalCompositeOperation = 'lighter';
    for (var k = 0; k < 3; k++) { var ph = (t * 0.25 + k * 0.33) % 1, pr = ms * (0.55 + ph * 0.8); c.globalAlpha = (1 - ph) * 0.4; c.drawImage(this.sprites.white, pb.x + Math.sin(k * 2.1 + t * 0.4) * ms * 0.8 - pr, pb.y - pr * 0.9 - ph * ms * 0.4, pr * 2, pr * 2); }
    // rising sunlit mist puffs billowing up from the plunge pool
    for (var m2 = 0; m2 < 7; m2++) {
      var mp = (t * 0.17 + m2 * 0.143) % 1, mx2 = pb.x + Math.sin(m2 * 2.4 + t * 0.35) * ms * 1.1 + (pb.x - pt.x) * mp * 0.25, my2 = pb.y - ms * 0.15 - mp * ms * 1.7, mr = ms * (0.45 + mp * 0.85);
      c.globalAlpha = Math.sin(Math.min(1, mp * 1.1) * PI) * 0.2;
      c.drawImage(this.sprites.white, mx2 - mr, my2 - mr * 0.7, mr * 2, mr * 1.4);
    }
    c.restore();
  };

  Renderer.prototype._bridge = function (br, t, w) {
    var c = this.ctx, z = br.z, cxw = br.cx, hw = br.w + 24, span = hw * 2, TTOP = 47, i, side, n = 18;
    function deck(x) { var u = (x - cxw) / hw; return br.deckY - 2 + u * u * 4.5; }
    var d0 = deck(cxw) + 2.2;
    function cab(x) { var u = (x - cxw) / hw; return d0 + (TTOP - 3.5 - d0) * u * u; }
    var cp = this.point(cxw, 20, z); if (!cp.vis) return;
    var sc = cp.s;
    for (side = -1; side <= 1; side += 2) {
      var zz = z + side * 1.5, tw, i2;
      for (tw = -1; tw <= 1; tw += 2) {
        var tx = cxw + tw * hw, pT = this.point(tx, TTOP, zz), pB = this.point(tx, deck(tx) - 9, zz);
        if (!pT.vis || !pB.vis) continue;
        c.strokeStyle = side < 0 ? '#2e1822' : '#40222c'; c.lineWidth = Math.max(1.4, 2.2 * sc);
        c.beginPath(); c.moveTo(pT.x, pT.y); c.lineTo(pB.x, pB.y); c.stroke();
        if (side > 0) {
          var t0 = this.point(tx, TTOP, z - 1.5), t1 = this.point(tx, TTOP, z + 1.5), b0 = this.point(tx, deck(tx) - 2, z - 1.5), b1 = this.point(tx, deck(tx) - 2, z + 1.5);
          if (t0.vis && t1.vis) { c.lineWidth = Math.max(1, 1.1 * sc); c.beginPath(); c.moveTo(t0.x, t0.y); c.lineTo(t1.x, t1.y); c.stroke(); c.lineWidth = Math.max(0.8, 0.5 * sc); c.beginPath(); c.moveTo(t0.x, t0.y); c.lineTo(b1.x, b1.y); c.moveTo(t1.x, t1.y); c.lineTo(b0.x, b0.y); c.stroke(); }
          c.save(); c.globalCompositeOperation = 'lighter'; var ls = Math.max(4, 2.6 * sc); c.drawImage(this.sprites.red, t1.x - ls, t1.y - ls, ls * 2, ls * 2); c.restore();
        }
      }
      c.strokeStyle = side < 0 ? 'rgba(38,20,28,0.85)' : '#2a161e'; c.lineWidth = Math.max(1.2, (side < 0 ? 0.5 : 0.72) * sc);
      c.beginPath(); var st = false;
      for (i = 0; i <= n; i++) { var x = cxw - hw + span * i / n, pp = this.point(x, cab(x), zz); if (!pp.vis) { st = false; continue; } if (!st) { c.moveTo(pp.x, pp.y); st = true; } else c.lineTo(pp.x, pp.y); }
      c.stroke();
      c.strokeStyle = side < 0 ? 'rgba(44,24,32,0.5)' : 'rgba(48,26,34,0.82)'; c.lineWidth = Math.max(0.6, 0.12 * sc);
      for (i = 1; i < n; i++) { var sx = cxw - hw + span * i / n, s1 = this.point(sx, cab(sx), zz), s2 = this.point(sx, deck(sx), zz); if (!s1.vis || !s2.vis) continue; c.beginPath(); c.moveTo(s1.x, s1.y); c.lineTo(s2.x, s2.y); c.stroke(); }
    }
    var pd = [], any = false;
    for (i = 0; i <= n; i++) { var xd = cxw - hw + span * i / n, p = this.point(xd, deck(xd), z); pd.push(p); if (p.vis) any = true; }
    if (!any) return;
    function deckLine(off, style, lw) {
      c.strokeStyle = style; c.lineWidth = lw; c.beginPath(); var st2 = false;
      for (var j = 0; j <= n; j++) { var q = pd[j]; if (!q.vis) { st2 = false; continue; } if (!st2) { c.moveTo(q.x, q.y + off); st2 = true; } else c.lineTo(q.x, q.y + off); }
      c.stroke();
    }
    deckLine(0, '#3c222a', Math.max(2, 1.5 * sc)); deckLine(-0.8 * sc, '#c9834c', Math.max(1, 0.38 * sc));
    var ns = w.dusk > 0.4 || w.storm > 0.4 ? 8 : 6;
    c.save(); c.globalCompositeOperation = 'lighter';
    for (i = 1; i <= ns; i++) { var xl = cxw - hw + span * i / (ns + 1), pl = this.point(xl, deck(xl) + 2.4, z + 0.6); if (!pl.vis) continue; var sz = Math.max(4, 1.9 * pl.s) * (1 + 0.12 * Math.sin(t * 5 + i)); c.drawImage(this.sprites.amber, pl.x - sz, pl.y - sz, sz * 2, sz * 2); }
    c.restore();
  };

  Renderer.prototype._town = function (o, t, w) {
    var c = this.ctx, tn = o.tn, p = this.point(tn.x, tn.h, tn.z); if (!p.vis) return;
    var art = this._townArt[o.ti], halfW = tn.r * 0.9 * p.s, s = p.s; if (halfW < 6) return;
    var lit = w.dusk > 0.35 || w.storm > 0.45 || w.haze > 0.3 ? 1 : 0.72, sunR = SUNV.x * this.basis.rx + SUNV.y * this.basis.ry + SUNV.z * this.basis.rz;
    c.save(); c.globalCompositeOperation = 'lighter';
    var hg = c.createRadialGradient(p.x, p.y - 8 * s, 0, p.x, p.y - 8 * s, halfW * 1.25);
    hg.addColorStop(0, 'rgba(255,178,90,' + (0.26 * lit) + ')'); hg.addColorStop(0.6, 'rgba(255,140,70,' + (0.1 * lit) + ')'); hg.addColorStop(1, 'rgba(255,120,60,0)');
    c.fillStyle = hg; c.beginPath(); c.ellipse(p.x, p.y - 8 * s, halfW * 1.25, halfW * 0.62, 0, 0, TAU); c.fill(); c.restore();
    c.fillStyle = 'rgba(58,24,34,0.45)'; c.beginPath(); c.ellipse(p.x, p.y + 1.5 * s, halfW * 0.98, Math.max(1.5, 2.6 * s), 0, 0, TAU); c.fill();
    var tower = false, st = 1 - w.storm * 0.14;
    for (var i = 0; i < art.length; i++) {
      var B = art[i], bx = p.x + B.ox * halfW, bw = B.w * s, bh = B.h * s * 0.86, by = p.y - (2 - B.row) * 3.6 * s, sw = bw * 0.24;
      c.fillStyle = EW.rgbStr([(232 + B.tone * 16) * st, (162 + B.tone * 22) * st, (110 + B.tone * 14) * st]); c.fillRect(bx, by - bh, bw, bh);
      c.fillStyle = EW.rgbStr([126 + B.tone * 16, 66 + B.tone * 10, 76 + B.tone * 12]); c.fillRect(sunR >= 0 ? bx : bx + bw - sw, by - bh, sw, bh);
      c.fillStyle = EW.rgbStr([255, 208, 150]); c.fillRect(bx, by - bh, bw, Math.max(1, 1.1 * s));
      if (B.lit) {
        var nw = B.wins, ww = Math.max(1.6, 1.5 * s), wh = Math.max(2, 2.4 * s);
        for (var k = 0; k < nw; k++) {
          var fl = 0.82 + 0.18 * Math.sin(t * 3.1 + i * 1.7 + k), wx = bx + bw * (k + 0.5) / nw - ww * 0.5 + (k % 2 ? 0.5 * s : -0.4 * s), wy = by - bh * (0.38 + 0.14 * ((k + i) % 3));
          c.fillStyle = 'rgba(255,' + ((196 + 26 * fl) | 0) + ',110,' + ((0.72 + 0.26 * lit) * fl).toFixed(2) + ')';
          c.fillRect(wx, wy, ww, wh); if (B.arch) { c.beginPath(); c.arc(wx + ww * 0.5, wy, ww * 0.5, PI, 0); c.fill(); }
        }
        if (i % 5 === 0) { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5 * lit; var gs = Math.max(3, 3.2 * s); c.drawImage(this.sprites.amber, bx + bw * 0.5 - gs, by - bh * 0.5 - gs, gs * 2, gs * 2); c.restore(); }
      }
      if (!tower && i === 12) {
        tower = true;
        var tx = p.x + 0.1 * halfW, tW = 11 * s, tH = 30 * s, tb = by - s;
        c.fillStyle = EW.rgbStr([238, 176, 122]); c.fillRect(tx - tW / 2, tb - tH, tW, tH);
        c.fillStyle = EW.rgbStr([132, 70, 78]); c.fillRect(tx - tW / 2, tb - tH, tW * 0.24, tH);
        c.fillStyle = EW.rgbStr([255, 214, 158]); c.fillRect(tx - tW / 2, tb - tH, tW, Math.max(1.5, 1.3 * s));
        c.fillStyle = 'rgba(58,28,30,0.85)'; c.beginPath(); c.arc(tx + 0.8 * s, tb - tH + 6.5 * s, 2.4 * s, PI, 0); c.rect(tx - 1.6 * s, tb - tH + 6.5 * s, 4.8 * s, 4.5 * s); c.fill();
        c.fillStyle = 'rgba(255,206,120,0.95)'; c.beginPath(); c.arc(tx + 0.8 * s, tb - tH + 7.2 * s, 1.7 * s, PI, 0); c.rect(tx - 0.9 * s, tb - tH + 7.2 * s, 3.4 * s, 3.2 * s); c.fill();
        c.strokeStyle = '#f3c98d'; c.lineWidth = Math.max(1, 0.8 * s); c.beginPath(); c.moveTo(tx, tb - tH); c.lineTo(tx, tb - tH - 6 * s); c.moveTo(tx - 2 * s, tb - tH - 3.8 * s); c.lineTo(tx + 2 * s, tb - tH - 3.8 * s); c.stroke();
      }
    }
    c.fillStyle = 'rgba(74,88,62,0.9)';
    for (var e = 0; e < 4; e++) { var er = Math.max(2, (4.2 + (e % 2) * 1.6) * s); c.beginPath(); c.ellipse(p.x + (e < 2 ? -1 : 1) * halfW * (0.88 + 0.04 * (e % 2)), p.y - er * 0.35, er, er * 0.9, 0, 0, TAU); c.fill(); }
  };

  Renderer.prototype._dock = function (dk, dp, t, w) {
    var self = this, c = this.ctx, z = dk.z, rx = W.riverX(z), hw = dk.half, side = dk.side, s = dp.s, i, u, p;
    function lx2Ref(a, b, idx, cnt) { return a + (b - a) * (idx / (cnt - 1)); }
    var bankX = rx + side * (hw - 0.5), endX = bankX - side * 21, xa = Math.min(bankX, endX), xb = Math.max(bankX, endX);
    var p1 = this.point(xa, 1.5, z - 3.2), p2 = this.point(xb, 1.5, z - 3.2), p3 = this.point(xb, 1.5, z + 3.2), p4 = this.point(xa, 1.5, z + 3.2);
    if (p1.vis && p2.vis && p3.vis && p4.vis) {
      c.strokeStyle = '#3a2228'; c.lineWidth = Math.max(1.2, 0.6 * s);
      for (i = 0; i < 3; i++) { var pxw = xa + (xb - xa) * [0.08, 0.5, 0.92][i], a = this.point(pxw, 1.9, z + 3.2), b = this.point(pxw, -0.6, z + 3.2); if (a.vis && b.vis) { c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); } }
      c.fillStyle = '#6b4531'; c.beginPath(); c.moveTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.lineTo(p3.x, p3.y); c.lineTo(p4.x, p4.y); c.closePath(); c.fill();
      c.strokeStyle = '#b47a48'; c.lineWidth = Math.max(1, 0.35 * s); c.beginPath(); c.moveTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.moveTo(p4.x, p4.y); c.lineTo(p3.x, p3.y); c.stroke();
    }
    var lit = 0.75 + 0.25 * (w.dusk > 0.4 || w.storm > 0.4 ? 1 : 0), lxs = [xa + (xb - xa) * 0.14, xa + (xb - xa) * 0.52, xb - side * 0.6];
    c.save(); c.globalCompositeOperation = 'lighter';
    for (i = 0; i < 3; i++) {
      var lx = lxs[i], top = this.point(lx, 5.2, z + 3.2), base = this.point(lx, 1.5, z + 3.2);
      if (!top.vis || !base.vis) continue;
      c.globalCompositeOperation = 'source-over'; c.strokeStyle = '#3a2228'; c.lineWidth = Math.max(1.2, 0.32 * s); c.beginPath(); c.moveTo(top.x, top.y); c.lineTo(base.x, base.y); c.stroke();
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = lit;
      var sz = Math.min(44, Math.max(4, 2.3 * s) * (1 + 0.08 * Math.sin(t * 4 + i * 2 + dk.id))); c.drawImage(this.sprites.amber, top.x - sz, top.y - sz, sz * 2, sz * 2);
      var rf = this.point(lx, 0.2, z + 4.5); if (rf.vis) { c.globalAlpha = 0.4 * lit; var rh = Math.min(30, Math.max(3, 2.4 * rf.s)); c.drawImage(this.sprites.amber, rf.x - rh * 0.4, rf.y, rh * 0.8, rh * 2.4); }
      var pool = this.point(lx, 1.52, z + 2.4); if (pool.vis) { c.globalAlpha = 0.3 * lit; var pw2 = Math.min(58, Math.max(8, 3.2 * pool.s)), ph2 = Math.min(18, Math.max(3, 1.1 * pool.s)); c.drawImage(this.sprites.amber, pool.x - pw2, pool.y - ph2, pw2 * 2, ph2 * 2); }
    }
    c.restore();
    // boathouse / dock warehouse with lit windows (skipped when the camera is almost inside it)
    var bh = this.point(bankX + side * 9, 2.2, z - 9);
    if (bh.vis && bh.s > 2 && bh.d > 14) {
      var bw = 28 * bh.s, bhh = 13 * bh.s;
      c.fillStyle = '#d99a66'; c.fillRect(bh.x - bw / 2, bh.y - bhh, bw, bhh);
      c.fillStyle = '#8a4a4a'; c.fillRect(bh.x - bw / 2, bh.y - bhh, bw * 0.24, bhh);
      c.fillStyle = 'rgba(255,214,130,0.9)'; c.fillRect(bh.x - bw * 0.22, bh.y - bhh * 0.72, bw * 0.13, bhh * 0.34); c.fillRect(bh.x + bw * 0.14, bh.y - bhh * 0.72, bw * 0.13, bhh * 0.34);
      c.fillStyle = '#7c2f32'; c.beginPath(); c.moveTo(bh.x - bw * 0.6, bh.y - bhh); c.lineTo(bh.x, bh.y - bhh - 6.2 * bh.s); c.lineTo(bh.x + bw * 0.6, bh.y - bhh); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,210,120,0.95)'; c.fillRect(bh.x - bw * 0.06, bh.y - bhh * 0.62, bw * 0.16, bhh * 0.62);
      c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.62 * lit; var ws = 7 * bh.s;
      c.drawImage(this.sprites.amber, bh.x - bw * 0.155 - ws, bh.y - bhh * 0.55 - ws, ws * 2, ws * 2); c.drawImage(this.sprites.amber, bh.x + bw * 0.205 - ws, bh.y - bhh * 0.55 - ws, ws * 2, ws * 2);
      c.globalAlpha = 0.5 * lit; c.drawImage(this.sprites.amber, bh.x + bw * 0.02 - ws, bh.y - bhh * 0.4 - ws, ws * 2.4, ws * 2.4); c.restore();
    }
    // dock crew, crates and barrels clustered at the river end of the pier, nearest the camera
    if (s > 3.2) {
      function crate(cxw, czw, cw, ch) {
        var b0 = self.point(cxw - cw * 0.5, 1.5, czw + 0.5), b1 = self.point(cxw + cw * 0.5, 1.5, czw + 0.5), t0 = self.point(cxw - cw * 0.5, 1.5 + ch, czw + 0.5), t1 = self.point(cxw + cw * 0.5, 1.5 + ch, czw + 0.5);
        var k0 = self.point(cxw - cw * 0.5, 1.5 + ch, czw - 0.5), k1 = self.point(cxw + cw * 0.5, 1.5 + ch, czw - 0.5);
        if (!b0.vis || !b1.vis || !t0.vis || !t1.vis) return;
        if (k0.vis && k1.vis) { c.fillStyle = '#9c6a3a'; c.beginPath(); c.moveTo(t0.x, t0.y); c.lineTo(t1.x, t1.y); c.lineTo(k1.x, k1.y); c.lineTo(k0.x, k0.y); c.closePath(); c.fill(); }
        c.fillStyle = '#cf9250'; c.beginPath(); c.moveTo(b0.x, b0.y); c.lineTo(b1.x, b1.y); c.lineTo(t1.x, t1.y); c.lineTo(t0.x, t0.y); c.closePath(); c.fill();
        c.strokeStyle = '#6e4426'; c.lineWidth = Math.max(1, 0.07 * s); c.stroke();
        c.beginPath(); c.moveTo(EW.lerp(b0.x, b1.x, 0.5), b0.y); c.lineTo(EW.lerp(t0.x, t1.x, 0.5), t0.y); c.stroke();
      }
      function crew(cxw, czw, coat, arm, cap) {
        var ft = self.point(cxw, 1.5, czw); if (!ft.vis) return;
        var hpx = 1.95 * ft.s, wp2 = hpx * 0.24, fx = ft.x, fy = ft.y;
        c.fillStyle = 'rgba(20,24,34,0.55)'; c.beginPath(); c.ellipse(fx - wp2 * 0.7, fy + 1, hpx * 0.42, hpx * 0.07, 0, 0, TAU); c.fill();
        c.fillStyle = '#33262e'; c.fillRect(fx - wp2 * 0.6, fy - hpx * 0.42, wp2 * 0.46, hpx * 0.42); c.fillRect(fx + wp2 * 0.14, fy - hpx * 0.42, wp2 * 0.46, hpx * 0.42);
        c.fillStyle = coat; c.beginPath(); c.moveTo(fx - wp2 * 0.8, fy - hpx * 0.38); c.lineTo(fx - wp2 * 0.72, fy - hpx * 0.78); c.lineTo(fx + wp2 * 0.72, fy - hpx * 0.78); c.lineTo(fx + wp2 * 0.8, fy - hpx * 0.38); c.closePath(); c.fill();
        if (arm) { c.strokeStyle = coat; c.lineWidth = wp2 * 0.46; c.lineCap = 'round'; c.beginPath(); c.moveTo(fx + wp2 * 0.55, fy - hpx * 0.72); c.lineTo(fx + wp2 * 1.3, fy - hpx * (arm === 2 ? 1.04 : 0.62)); c.stroke(); }
        c.fillStyle = '#e8b98e'; c.beginPath(); c.arc(fx, fy - hpx * 0.88, wp2 * 0.46, 0, TAU); c.fill();
        c.fillStyle = cap; c.beginPath(); c.arc(fx, fy - hpx * 0.93, wp2 * 0.5, PI, TAU); c.fill(); c.fillRect(fx - wp2 * 0.54, fy - hpx * 0.95, wp2 * 1.08, hpx * 0.055);
      }
      var xc0 = Math.min(xa, xb), xc1 = Math.max(xa, xb);
      crate(xc0 + (xc1 - xc0) * 0.03, z - 1.3, 1.35, 1.2); crate(xc0 + (xc1 - xc0) * 0.105, z - 2.1, 1.5, 1.0); crate(xc0 + (xc1 - xc0) * 0.16, z - 0.9, 1.15, 0.85);
      crew(xc0 + (xc1 - xc0) * 0.015, z - 2.3, '#c62a3a', 2, '#2e3c4a');
      crew(xc0 + (xc1 - xc0) * 0.115, z - 1.1, '#2f8f96', 1, '#f2e2c4');
      crew(xc0 + (xc1 - xc0) * 0.21, z - 1.8, '#e0a23c', 0, '#3a2a30');
    }
    // windsock on the pier end
    var wb = this.point(xb - side * 0.5, 1.5, z - 3.2), wt = this.point(xb - side * 0.5, 7.2, z - 3.2);
    if (wb.vis && wt.vis && s > 1.5) {
      c.strokeStyle = '#e9dcc6'; c.lineWidth = Math.max(1.2, 0.22 * s); c.beginPath(); c.moveTo(wt.x, wt.y); c.lineTo(wb.x, wb.y); c.stroke();
      var wd = dk.side > 0 ? -1 : 1, tip = this.point(xb - side * 0.5 + wd * 5.2, 6.6 + Math.sin(t * 3 + dk.id) * 0.2, z - 3.2 + wd * 1.2);
      if (tip.vis) {
        var mx = (wt.x + tip.x) * 0.5, my = (wt.y + tip.y) * 0.5 + 1.2 * s;
        c.fillStyle = '#ff8a3c'; c.beginPath(); c.moveTo(wt.x, wt.y - 0.7 * s); c.lineTo(mx, my - 1.3 * s); c.lineTo(tip.x, tip.y); c.lineTo(mx, my + 1.1 * s); c.lineTo(wt.x, wt.y + 0.7 * s); c.closePath(); c.fill();
        c.fillStyle = '#fff1d6'; c.beginPath(); c.moveTo(mx - 0.5 * s, my - 1.25 * s); c.lineTo(mx + 0.9 * s, my - 0.9 * s); c.lineTo(mx + 0.9 * s, my + 0.75 * s); c.lineTo(mx - 0.5 * s, my + 1.05 * s); c.closePath(); c.fill();
      }
    }
    // lantern string along the pier and glowing water reflections (always lit, brighter at dusk/night)
    var nl = w.night ? 1.45 : (w.dusk > 0.4 ? 1.15 : 0.85);
    {
      var lanN = 7, lpts = [];
      c.save(); c.globalCompositeOperation = 'lighter';
      for (i = 0; i < lanN; i++) {
        u = i / (lanN - 1);
        var lx2 = bankX + (endX - bankX) * u, ly2 = 7.6 - 1.0 * Math.sin(u * PI);
        var lp2 = this.point(lx2, ly2, z - 3.2); lpts.push(lp2);
      }
      c.restore();
      c.save(); c.strokeStyle = 'rgba(40,22,24,0.9)'; c.lineWidth = Math.max(1, 0.28 * s); c.beginPath(); var op = false;
      for (i = 0; i < lpts.length; i++) { p = lpts[i]; if (!p.vis) { op = false; continue; } if (!op) { c.moveTo(p.x, p.y); op = true; } else c.lineTo(p.x, p.y); }
      c.stroke(); c.restore();
      c.save(); c.globalCompositeOperation = 'lighter';
      for (i = 0; i < lpts.length; i++) {
        p = lpts[i]; if (!p.vis || p.d > 900) continue;
        var gs = Math.min(50, Math.max(5, 3.4 * p.s) * (0.75 + 0.45 * nl) * (1 + 0.09 * Math.sin(t * 5 + i * 1.9 + dk.id)));
        c.globalAlpha = Math.min(1, 0.72 * nl);
        c.drawImage(this.sprites.amber, p.x - gs, p.y - gs, gs * 2, gs * 2);
        c.globalAlpha = 1; c.fillStyle = '#ffe6a8'; c.beginPath(); c.ellipse(p.x, p.y, Math.min(4.5, Math.max(1.2, 0.45 * p.s)), Math.min(6.5, Math.max(1.6, 0.62 * p.s)), 0, 0, TAU); c.fill();
        var rf2 = this.point(lx2Ref(bankX, endX, i, lanN), 0.15, z + 2.2);
        if (rf2.vis) { c.globalAlpha = 0.4 * nl; var rh2 = Math.min(30, Math.max(5, 3.6 * rf2.s)); c.drawImage(this.sprites.amber, rf2.x - rh2 * 0.38, rf2.y, rh2 * 0.76, rh2 * 2.8); c.globalAlpha = 1; }
      }
      c.restore();
    }
    // buoy lane: pairs of red/cream buoys, flags and centre dashes
    var L = dk.lane, bz, sd, cd;
    for (bz = L.z0 + 12; bz <= L.z1 - 6; bz += 36) {
      for (cd = 0; cd < 2; cd++) {
        var z0 = bz - 5 + cd * 9, c0 = this.point(W.riverX(z0), 0.15, z0), c1 = this.point(W.riverX(z0 + 5), 0.15, z0 + 5);
        if (c0.vis && c1.vis) { c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(255,196,110,0.45)'; c.lineWidth = Math.max(1.2, 0.5 * c0.s); c.beginPath(); c.moveTo(c0.x, c0.y); c.lineTo(c1.x, c1.y); c.stroke(); c.restore(); }
      }
      for (sd = -1; sd <= 1; sd += 2) {
        var pb = this.point(W.riverX(bz) + sd * L.halfW, 0.5, bz); if (!pb.vis || pb.d > 720) continue;
        var bs = Math.max(1.6, 1.15 * pb.s), col = (((bz / 36) | 0) + (sd > 0 ? 0 : 1)) % 2 === 0;
        c.fillStyle = col ? '#e2463f' : '#fff1d6'; c.beginPath(); c.moveTo(pb.x, pb.y - bs * 1.5); c.lineTo(pb.x + bs, pb.y); c.lineTo(pb.x - bs, pb.y); c.closePath(); c.fill();
        if (pb.s > 2.2) {
          c.strokeStyle = '#3a2228'; c.lineWidth = Math.max(1, 0.16 * pb.s); c.beginPath(); c.moveTo(pb.x, pb.y - bs * 1.4); c.lineTo(pb.x, pb.y - bs * 3.3); c.stroke();
          var wav = Math.sin(t * 4 + bz * 0.2 + sd) * 0.5 * bs * 0.4;
          c.fillStyle = col ? '#ffd27a' : '#5fe0b0'; c.beginPath(); c.moveTo(pb.x, pb.y - bs * 3.3); c.lineTo(pb.x + bs * 1.6, pb.y - bs * 2.8 + wav); c.lineTo(pb.x, pb.y - bs * 2.3); c.closePath(); c.fill();
          if (pb.s > 1.6 && pb.d < 420) {
            c.save(); c.globalCompositeOperation = 'lighter';
            var gz = Math.min(30, Math.max(3.5, bs * 2.1)) * (1 + 0.12 * Math.sin(t * 5 + bz * 0.3 + sd));
            c.globalAlpha = Math.min(1, 0.72 * nl); c.drawImage(this.sprites.amber, pb.x - gz, pb.y - bs * 3.2 - gz, gz * 2, gz * 2);
            var rfb = this.point(W.riverX(bz) + sd * L.halfW, 0.12, bz + 3);
            if (rfb.vis) { c.globalAlpha = 0.42 * nl; var rw2 = Math.min(22, Math.max(3, bs * 1.9)), rh3 = Math.min(50, Math.max(8, bs * 5.2)); c.drawImage(this.sprites.amber, rfb.x - rw2 * 0.5, rfb.y, rw2, rh3); }
            c.restore();
          }
        }
      }
    }
  };

  Renderer.prototype._flock = function (fk, t) {
    var c = this.ctx, p0 = this.point(fk.cx, fk.cy, fk.cz);
    c.strokeStyle = 'rgba(46,26,38,0.82)'; c.lineWidth = Math.max(1, 0.22 * this.basis.f / Math.max(20, p0.d));
    for (var j = 0; j < fk.n; j++) {
      var ang = t * fk.speed + fk.phase + j * 0.42, p = this.point(fk.cx + Math.cos(ang) * fk.r + j * 2.4 - fk.n * 1.2, fk.cy + Math.sin(ang * 1.7 + j) * 5 + (j % 3) * 2.2, fk.cz + Math.sin(ang) * fk.r * 0.8 + j * 2);
      if (!p.vis || p.d > 600) continue;
      var sz = Math.max(2.2, 1.25 * p.s), fl = Math.sin(t * 7 + j * 1.3 + fk.phase) * 0.55;
      c.beginPath(); c.moveTo(p.x - sz, p.y - sz * fl); c.quadraticCurveTo(p.x - sz * 0.3, p.y - sz * 0.25, p.x, p.y); c.quadraticCurveTo(p.x + sz * 0.3, p.y - sz * 0.25, p.x + sz, p.y - sz * fl); c.stroke();
      c.fillStyle = 'rgba(46,26,38,0.82)'; c.beginPath(); c.ellipse(p.x, p.y + 0.3, sz * 0.22, sz * 0.13, 0, 0, TAU); c.fill();
    }
  };

  Renderer.prototype._campfire = function (o, t, w) {
    var c = this.ctx, cf = o.cf, p = o.cp; if (!p.vis) return;
    var s = p.s, fl = 0.72 + 0.28 * Math.sin(t * 7 + cf.ph) + 0.14 * Math.sin(t * 13.7 + cf.ph * 2), lit = 1 + (w.dusk > 0.4 || w.storm > 0.4 ? 0.45 : 0);
    var fw = Math.max(1.4, 1.3 * s), fh = Math.max(3, 3.4 * s * (0.8 + 0.3 * fl));
    c.save(); c.globalCompositeOperation = 'lighter';
    var gs = Math.max(7, 5.4 * s * lit); c.globalAlpha = 0.5 * fl; c.drawImage(this.sprites.amber, p.x - gs, p.y - gs * 0.9, gs * 2, gs * 2);
    c.globalAlpha = 0.9; c.fillStyle = 'rgba(255,196,90,' + (0.68 + 0.25 * fl).toFixed(2) + ')';
    c.beginPath(); c.moveTo(p.x - fw, p.y); c.quadraticCurveTo(p.x - fw * 0.3, p.y - fh * 0.7, p.x + Math.sin(t * 9 + cf.ph) * fw * 0.25, p.y - fh); c.quadraticCurveTo(p.x + fw * 0.6, p.y - fh * 0.5, p.x + fw, p.y); c.closePath(); c.fill();
    for (var k = 0; k < 3; k++) {
      var ph = (t * 0.9 + k * 0.33 + cf.ph) % 1, ex = p.x + Math.sin(ph * 8 + k + cf.ph) * fw * 1.7, ey = p.y - fh - ph * fh * 3.4, es = Math.max(1.5, 0.75 * s);
      c.globalAlpha = (1 - ph) * 0.8; c.drawImage(this.sprites.amber, ex - es, ey - es, es * 2, es * 2);
    }
    c.restore();
    c.strokeStyle = 'rgba(52,28,24,0.85)'; c.lineWidth = Math.max(1, 0.5 * s);
    c.beginPath(); c.moveTo(p.x - fw * 1.3, p.y); c.lineTo(p.x + fw * 1.1, p.y - fw * 0.4); c.moveTo(p.x + fw * 1.3, p.y); c.lineTo(p.x - fw * 1.1, p.y - fw * 0.4); c.stroke();
  };

  Renderer.prototype._shadow = function (st) {
    var c = this.ctx, alt = Math.max(0, st.y), p = this.point(st.x - SUNV.x * alt * 0.9, 0.06, st.z - SUNV.z * alt * 0.9);
    if (!p.vis) return;
    var a = 0.34 * (1 - alt / 46);
    c.save(); c.translate(p.x, p.y); c.scale(1, 0.28);
    var gr = c.createRadialGradient(0, 0, 0, 0, 0, 8.4 * p.s);
    gr.addColorStop(0, 'rgba(8,26,40,' + a + ')'); gr.addColorStop(0.6, 'rgba(8,26,40,' + (a * 0.55) + ')'); gr.addColorStop(1, 'rgba(8,26,40,0)');
    c.fillStyle = gr; c.beginPath(); c.arc(0, 0, 8.4 * p.s, 0, TAU); c.fill(); c.restore();
  };

  /* ---------- particles & wake ---------- */
  Renderer.prototype._spawn = function (type, x, y, z, vx, vy, vz, life, size, spr2, alpha, grow) {
    var idx = this.parts.length < 520 ? (this.parts.push({}) - 1) : (this._partI = (this._partI + 1) % 520), p = this.parts[idx];
    p.a = true; p.t = type; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = life; p.max = life; p.size = size; p.spr = spr2; p.al = alpha; p.grow = grow || 0;
  };
  Renderer.prototype.burst = function (x, y, z, spr2, count, speed, up, life, size) {
    for (var i = 0; i < count; i++) {
      var a = Math.random() * TAU, e = Math.random() * PI - PI / 2, sp = speed * (0.35 + Math.random() * 0.75);
      this._spawn(2, x, y, z, Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + up, Math.sin(a) * Math.cos(e) * sp, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8), spr2, 1, 0.3);
    }
  };
  /* pre-aged rooster-tail spray for staged low passes and the first frames after takeoff */
  Renderer.prototype.seedSpray = function (st) {
    var fwx = Math.sin(st.yaw), fwz = -Math.cos(st.yaw), i, back, x, z, up, p, sd;
    for (i = 0; i < 74; i++) {
      back = 0.6 + Math.random() * 11;
      sd = Math.random() < 0.5 ? -1 : 1;
      x = st.x - fwx * back + sd * (0.6 + Math.random() * 1.4) + (Math.random() - 0.5) * 2.2; z = st.z - fwz * back + (Math.random() - 0.5) * 3.0;
      up = 0.35 + Math.random() * Math.random() * (back < 4 ? 5.8 : 3.2);
      p = { a: true, t: Math.random() < 0.42 ? 1 : 0, x: x, y: up, z: z, vx: -fwx * (1.4 + Math.random() * 2) + (Math.random() - 0.5) * 2.4, vy: Math.random() < 0.55 ? 0.6 : -1.6, vz: -fwz * (1.4 + Math.random() * 2) + (Math.random() - 0.5) * 2.4, life: 0.3 + Math.random() * 0.55, size: 0.38 + Math.random() * 0.72 + (back < 5 ? 0.3 : 0), spr: 'white', al: 0.72 + Math.random() * 0.26, grow: 1.2 };
      p.max = p.life; this.parts.push(p);
    }
  };
  Renderer.prototype.onTouchdown = function (x, z, strength) {
    var n = Math.min(80, 24 + strength * 9), i;
    for (i = 0; i < n; i++) {
      var side = i % 2 ? 1 : -1, a = Math.random() * TAU, sp = 1.5 + Math.random() * 4.5 * Math.min(2, strength);
      this._spawn(1, x + side * 1.6 + (Math.random() - 0.5) * 1.5, 0.25, z + (Math.random() - 0.5) * 5, Math.cos(a) * sp, 2.2 + Math.random() * 4.2 * Math.min(1.8, strength), Math.sin(a) * sp * 0.8, 0.55 + Math.random() * 0.55, 0.32 + Math.random() * 0.42, 'white', 0.9, 0.4);
    }
    for (i = 0; i < 9; i++) this._spawn(0, x + (Math.random() - 0.5) * 4, 0.6, z + (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 3, 1.2 + Math.random() * 2.2, (Math.random() - 0.5) * 3, 1.1 + Math.random() * 0.6, 1.4 + Math.random() * 1.2, 'smoke', 0.3, 1.6);
  };
  Renderer.prototype._fx = function (dt, plane, rival, t) {
    if (dt > 0.06) dt = 0.06;
    var self = this, i, p, parts = this.parts;
    for (i = 0; i < parts.length; i++) {
      p = parts[i]; if (!p.a) continue;
      p.life -= dt; if (p.life <= 0) { p.a = false; continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.t === 0) { p.vy += 0.9 * dt; p.vx *= 0.98; p.vz *= 0.98; p.size += p.grow * dt; }
      else if (p.t === 1) { p.vy -= 8.2 * dt; if (p.y < 0.05) { p.life = 0; p.a = false; } }
      else { p.vy -= 1.2 * dt; p.vx *= 0.985; p.vz *= 0.985; p.size += p.grow * dt; }
    }
    function exhaust(st) {
      if (!st || (st.rpm || 0) <= 0.12) return;
      self._exT -= dt; if (self._exT > 0) return;
      self._exT = 0.045;
      for (var sd = -1; sd <= 1; sd += 2) {
        var e = self.localToWorld(st, sd * 0.62, 3.25, 4.1);
        self._spawn(0, e[0], e[1], e[2], -Math.sin(st.yaw) * 6 + (Math.random() - 0.5), 0.5 + Math.random() * 0.4, Math.cos(st.yaw) * 6 + (Math.random() - 0.5), 0.7 + Math.random() * 0.4, 0.42 + st.rpm * 0.25, 'smoke', 0.08 + st.rpm * 0.13, 1.4);
      }
    }
    exhaust(plane); exhaust(rival);
    this._spd = plane && plane.airborne ? (plane.throttle || 0) * EW.clamp((plane.v || 0) / 46, 0, 1.25) : 0;
    if (plane) {
      var v = plane.v || 0, fwx = Math.sin(plane.yaw), fwz = -Math.cos(plane.yaw), sd2, wl;
      if (plane.onWater && v > 2.5) {
        this._wakeT -= dt;
        if (this._wakeT <= 0) {
          this._wakeT = 0.04;
          for (sd2 = -1; sd2 <= 1; sd2 += 2) { wl = this.localToWorld(plane, sd2 * 1.66, 0.02, -3.4); this.wake.push({ x: wl[0], z: wl[2], life: 3.4, max: 3.4, side: sd2 }); }
          if (this.wake.length > 110) this.wake.splice(0, 2);
        }
        this._spT += dt * (v * 0.9 + 4);
        while (this._spT >= 1) {
          this._spT -= 1; sd2 = Math.random() < 0.5 ? -1 : 1; wl = this.localToWorld(plane, sd2 * 1.66, 0.2, 2.2 - Math.random() * 2.4);
          this._spawn(1, wl[0], 0.25, wl[2], sd2 * (1 + Math.random() * 2.2) + fwx * v * 0.12, 1.3 + Math.random() * 2.3, fwz * v * 0.12 + (Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 0.35, 0.24 + Math.random() * 0.3, 'white', 0.85, 0.5);
        }
      } else if (plane.airborne && plane.y < 16 && W.isWater(plane.x, plane.z) && v > 6) {
        // low over the river: rooster-tail spray kicked up behind the floats + trailing spray sheet
        var inten = (1 - plane.y / 16) * (v / 28);
        this._mistT += dt * (34 + 250 * Math.max(0, inten));
        while (this._mistT >= 1) {
          this._mistT -= 1;
          var r = Math.random(), along, sxm, szm;
          if (r < 0.44) {
            sd2 = Math.random() < 0.5 ? -1 : 1; wl = this.localToWorld(plane, sd2 * 1.55, 0.15, -2.0 - Math.random() * 1.6);
            this._spawn(1, wl[0], 0.3, wl[2], -fwx * (1.2 + Math.random() * 2.2) + sd2 * (0.6 + Math.random() * 1.6), 3.6 + Math.random() * 6.2 * (0.55 + inten), -fwz * (1.2 + Math.random() * 2.2) + (Math.random() - 0.5) * 1.6, 0.55 + Math.random() * 0.45, 0.34 + Math.random() * 0.42, 'white', 0.95, 0.5);
          } else if (r < 0.8) {
            along = 4 + Math.random() * 12; sxm = plane.x - fwx * along + (Math.random() - 0.5) * 5; szm = plane.z - fwz * along + (Math.random() - 0.5) * 5;
            this._spawn(0, sxm, 0.25, szm, (Math.random() - 0.5) * 3.2 - fwx * 2.6, 0.9 + Math.random() * 2.8, (Math.random() - 0.5) * 3.2 - fwz * 2.6, 0.45 + Math.random() * 0.42, 0.62 + Math.random() * 0.82, 'white', 0.3 + 0.4 * inten, 2.2);
          } else {
            this._spawn(0, plane.x - fwx * 6 + (Math.random() - 0.5) * 6, 0.2, plane.z - fwz * 6 + (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 2.4 - fwx * 2, 2.4 + Math.random() * 3.0, (Math.random() - 0.5) * 2.4 - fwz * 2, 0.6 + Math.random() * 0.5, 1.1 + Math.random() * 0.9, 'white', 0.16 + 0.16 * inten, 2.6);
          }
        }
      }
      if (plane.airborne && v > 5) {
        this._trT -= dt;
        if (this._trT <= 0) {
          this._trT = 0.035;
          for (sd2 = -1; sd2 <= 1; sd2 += 2) {
            wl = this.localToWorld(plane, sd2 * 6.6, 4.66, -0.25);
            this.trail.push({ x: wl[0], y: wl[1], z: wl[2], life: 0.85, max: 0.85, side: sd2 });
          }
          if (this.trail.length > 140) this.trail.splice(0, 2);
        }
      }
    }
    var wk = this.wake;
    for (i = wk.length - 1; i >= 0; i--) { wk[i].life -= dt; if (wk[i].life <= 0) wk.splice(i, 1); }
    var tr = this.trail;
    for (i = tr.length - 1; i >= 0; i--) { tr[i].life -= dt; if (tr[i].life <= 0) tr.splice(i, 1); }
  };

  Renderer.prototype._fxDraw = function (t, w) {
    var c = this.ctx, i, k, spr2;
    // wingtip trail ribbons
    var tr = this.trail;
    if (tr.length > 1) {
      c.save(); c.globalCompositeOperation = 'lighter';
      for (var pass = -1; pass <= 1; pass += 2) {
        c.lineCap = 'round';
        for (k = 0; k < tr.length - 1; k++) {
          var a = tr[k], b = tr[k + 1]; if (a.side !== pass || b.side !== pass || b.life > a.life) continue;
          var pa = this.point(a.x, a.y, a.z), pb = this.point(b.x, b.y, b.z); if (!pa.vis || !pb.vis) continue;
          var lf = (a.life + b.life) * 0.5 / a.max, sc2 = (pa.s + pb.s) * 0.5;
          c.strokeStyle = 'rgba(255,192,108,' + (lf * 0.28).toFixed(3) + ')'; c.lineWidth = Math.max(1, (1.2 + lf * 2.2) * sc2);
          c.beginPath(); c.moveTo(pa.x, pa.y); c.lineTo(pb.x, pb.y); c.stroke();
          c.strokeStyle = 'rgba(255,246,220,' + (lf * 0.32).toFixed(3) + ')'; c.lineWidth = Math.max(0.7, (0.4 + lf * 0.7) * sc2);
          c.beginPath(); c.moveTo(pa.x, pa.y); c.lineTo(pb.x, pb.y); c.stroke();
        }
      }
      c.restore();
    }
    // low river mist bands (kept away from the camera so they never wash out the hero plane)
    c.save(); c.globalCompositeOperation = 'screen';
    var pz0 = this.basis.pz, mistA = 0.05 + (w.haze || 0) * 0.1 + (w.storm || 0) * 0.08;
    for (var mz = Math.floor((pz0 - 360) / 55) * 55; mz <= pz0 + 360; mz += 55) {
      var mp = this.point(W.riverX(mz), 2.6 + Math.sin(t * 0.25 + mz * 0.01) * 0.8, mz); if (!mp.vis || mp.d < 55 || mp.d > 460) continue;
      var mw = Math.min(220, Math.max(18, 52 * mp.s)), mh = Math.max(3, 6 * mp.s);
      var mg = c.createRadialGradient(mp.x, mp.y, 0, mp.x, mp.y, mw);
      mg.addColorStop(0, 'rgba(255,226,198,' + mistA.toFixed(3) + ')'); mg.addColorStop(0.55, 'rgba(255,200,170,' + (mistA * 0.5).toFixed(3) + ')'); mg.addColorStop(1, 'rgba(255,190,160,0)');
      c.save(); c.translate(mp.x, mp.y); c.scale(1, mh / mw); c.fillStyle = mg; c.beginPath(); c.arc(0, 0, mw, 0, TAU); c.fill(); c.restore();
    }
    c.restore();
    // wake ribbons
    var wk = this.wake;
    if (wk.length > 1) {
      c.save();
      for (var pass = 0; pass < 2; pass++) {
        var side = pass === 0 ? -1 : 1;
        for (k = 0; k < wk.length - 1; k++) {
          var a = wk[k], b = wk[k + 1]; if (a.side !== side || b.side !== side || b.life > a.life) continue;
          var pa = this.point(a.x, 0.08, a.z), pb = this.point(b.x, 0.08, b.z); if (!pa.vis || !pb.vis) continue;
          var lf = (a.life + b.life) * 0.5 / a.max;
          c.strokeStyle = 'rgba(255,242,220,' + (lf * 0.5).toFixed(3) + ')'; c.lineWidth = Math.max(1, (0.25 + (1 - lf) * 1.5) * (pa.s + pb.s) * 0.5); c.lineCap = 'round';
          c.beginPath(); c.moveTo(pa.x, pa.y); c.lineTo(pb.x, pb.y); c.stroke();
        }
      }
      c.restore();
    }
    // thermal columns: glowing base, rising ember spiral and warm updraft sheath
    var th = W.thermals, sprA = this.sprites.amber;
    c.save(); c.globalCompositeOperation = 'lighter';
    for (i = 0; i < th.length; i++) {
      var T = th[i]; if (Math.abs(T.z - this.basis.pz) > 520) continue;
      var bpt = this.point(T.x, 1.2, T.z); if (!bpt.vis || bpt.d < 6 || bpt.d > 480) continue;
      var gs0 = Math.max(8, 11 * bpt.s);
      var bg = c.createRadialGradient(bpt.x, bpt.y, 0, bpt.x, bpt.y, gs0);
      bg.addColorStop(0, 'rgba(255,214,140,0.5)'); bg.addColorStop(0.5, 'rgba(255,150,80,0.22)'); bg.addColorStop(1, 'rgba(255,120,60,0)');
      c.globalAlpha = 1; c.fillStyle = bg; c.beginPath(); c.ellipse(bpt.x, bpt.y, gs0, gs0 * 0.35, 0, 0, TAU); c.fill();
      for (var m = 0; m < 30; m++) {
        var hgt = ((t * 10.5 + m * 3.9) % 86) + 1.2, fade = Math.sin(Math.min(1, hgt / 86) * PI);
        var an = t * 2.1 + hgt * 0.24 + m * 0.21, rr = (2.2 + hgt * 0.085) * (0.7 + 0.3 * Math.sin(m * 1.7));
        var pp = this.point(T.x + Math.cos(an) * rr, hgt, T.z + Math.sin(an) * rr); if (!pp.vis || pp.d > 460) continue;
        var sz = Math.max(2.4, (0.62 + (m % 3) * 0.24) * pp.s * 2.9);
        c.globalAlpha = fade * 0.72; c.drawImage(m % 4 === 0 ? this.sprites.gold : sprA, pp.x - sz / 2, pp.y - sz / 2, sz, sz);
      }
    }
    c.restore();
    // particles
    c.save();
    var parts = this.parts;
    for (i = 0; i < parts.length; i++) {
      var p = parts[i]; if (!p.a) continue;
      var q = this.point(p.x, p.y, p.z); if (!q.vis || q.d < 0.8) continue;
      var size = p.size * q.s; if (size < 0.4 || q.x < -size || q.x > this.W + size || q.y < -size || q.y > this.H + size) continue;
      var lf2 = p.life / p.max, al = p.al * (p.t === 0 ? Math.min(1, lf2 * 1.8) * (0.5 + lf2 * 0.5) : Math.min(1, lf2 * 2.2));
      c.globalCompositeOperation = p.t === 2 ? 'lighter' : 'source-over'; c.globalAlpha = Math.max(0, Math.min(1, al));
      spr2 = this.sprites[p.spr] || this.sprites.white; var ds = size * 2.2;
      c.drawImage(spr2, q.x - ds / 2, q.y - ds / 2, ds, ds);
    }
    c.restore();
  };

  Renderer.prototype._overlays = function (t, w, flash) {
    var c = this.ctx, Wd = this.W, Hd = this.H, i, gr;
    // golden dust motes
    c.save(); c.globalCompositeOperation = 'lighter';
    var n = w.storm > 0.5 ? MOTES.length : 46, mA = 0.28 + w.haze * 0.3 + w.storm * 0.2, sc = Hd / 720;
    for (i = 0; i < n; i++) {
      var mt = MOTES[i], mx = (((mt.x + t * 0.012 * mt.sp + Math.sin(t * mt.sp + mt.ph) * 0.01) % 1 + 1) % 1) * (Wd + 40) - 20, my = ((mt.y + t * 0.006 * mt.sp) % 1) * (Hd + 20) - 10, ms = mt.s * sc * 5;
      c.globalAlpha = mA * (0.5 + 0.5 * Math.sin(t * 1.7 + mt.ph)); c.drawImage(this.sprites.amber, mx - ms, my - ms, ms * 2, ms * 2);
    }
    c.restore();
    if (w.haze > 0.05) {
      c.save(); c.globalCompositeOperation = 'screen';
      gr = c.createLinearGradient(0, Hd * 0.25, 0, Hd); var ha = w.haze * 0.2 + w.storm * 0.08;
      gr.addColorStop(0, 'rgba(255,150,90,0)'); gr.addColorStop(0.55, 'rgba(244,150,96,' + ha + ')'); gr.addColorStop(1, 'rgba(255,176,110,' + (ha * 1.2) + ')');
      c.fillStyle = gr; c.fillRect(0, 0, Wd, Hd); c.restore();
    }
    if (w.rain > 0.2) {
      c.save(); var rnd = EW.rng(2024);
      c.strokeStyle = 'rgba(228,238,244,0.32)'; c.lineWidth = Math.max(1, sc * 1.1);
      for (i = 0; i < 130; i++) {
        var rx = rnd() * (Wd + 200), ry = ((rnd() * Hd + t * 950 * (0.75 + rnd() * 0.5)) % (Hd + 80)) - 40, rl = 16 + rnd() * 26;
        c.globalAlpha = 0.25 + rnd() * 0.4; c.beginPath(); c.moveTo(rx, ry); c.lineTo(rx - rl * 0.32, ry + rl); c.stroke();
      }
      c.restore();
    }
    if (w.night) { c.fillStyle = 'rgba(10,14,46,' + (0.12 * w.night).toFixed(3) + ')'; c.fillRect(0, 0, Wd, Hd); }
    // subtle radial speed lines at the screen edges when the throttle is open
    var spdK = this._spd || 0;
    if (spdK > 0.5) {
      c.save(); c.strokeStyle = 'rgba(255,240,214,0.6)'; c.lineCap = 'round';
      var rnd2 = EW.rng(777), kk = EW.clamp((spdK - 0.5) / 0.42, 0, 1);
      for (i = 0; i < 18; i++) {
        var an2 = rnd2() * TAU, rr1 = 0.62 + rnd2() * 0.3, len = 26 + rnd2() * 80, ca = Math.cos(an2), sa = Math.sin(an2);
        var x1 = Wd * 0.5 + ca * Wd * 0.55 * rr1 * 1.1, y1 = Hd * 0.5 + sa * Hd * 0.58 * rr1;
        c.globalAlpha = kk * (0.07 + rnd2() * 0.15); c.lineWidth = 1 + rnd2() * 1.3;
        c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 + ca * len, y1 + sa * len * 0.72); c.stroke();
      }
      c.restore();
    }
    var sun = this.frameInfo.sun;
    if (sun.vis && w.storm < 0.6) {
      c.save(); c.globalCompositeOperation = 'lighter';
      var strength = (1 - w.storm - w.haze * 0.5) * (w.dusk > 0.5 ? 0.34 : 0.58);
      for (i = 0; i < 6; i++) {
        var ang = 2.05 + i * 0.2 + Math.sin(t * 0.17 + i) * 0.035, wd = 0.03 + (i % 2) * 0.022, len = Hd * 1.25;
        c.fillStyle = 'rgba(255,200,124,' + ((0.028 + (i % 3) * 0.008) * strength).toFixed(3) + ')';
        c.beginPath(); c.moveTo(sun.x, sun.y); c.lineTo(sun.x + Math.cos(ang - wd) * len, sun.y + Math.sin(ang - wd) * len); c.lineTo(sun.x + Math.cos(ang + wd) * len, sun.y + Math.sin(ang + wd) * len); c.closePath(); c.fill();
      }
      c.restore();
    }
    gr = c.createRadialGradient(Wd * 0.5, Hd * 0.52, Math.min(Wd, Hd) * 0.4, Wd * 0.5, Hd * 0.52, Math.max(Wd, Hd) * 0.8);
    gr.addColorStop(0, 'rgba(8,6,18,0)'); gr.addColorStop(1, 'rgba(8,6,18,0.34)');
    c.fillStyle = gr; c.fillRect(0, 0, Wd, Hd);
    if (flash > 0.01) { c.fillStyle = 'rgba(255,248,232,' + Math.min(1, flash) + ')'; c.fillRect(0, 0, Wd, Hd); }
  };

  Renderer.prototype.render = function (sc) {
    var c = this.ctx, dpr = this.dpr, w = sc.weather || EW.WEATHER.golden, dt = sc.dt === undefined ? 0.016 : sc.dt;
    this._festival = sc.festival !== undefined ? !!sc.festival : (w.key === 'golden' && false);
    this._night = !!(w.night || w.key === 'night');
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    this.setCamera(sc.cam);
    this._sky(sc.time, w);
    this._scene(sc);
    this._fx(dt, sc.plane, sc.rival, sc.time);
    this._fxDraw(sc.time, w);
    this._overlays(sc.time, w, sc.flash || 0);
  };
  EW.Renderer = Renderer;
})();
