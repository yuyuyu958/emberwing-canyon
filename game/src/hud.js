/* ==========================================================================
   EMBERWING — hud.js
   Glass-panel flight HUD drawn in 720p logical units: top bar, heading
   ribbon, shared ALT/SPD tapes, artificial horizon, lamps, wind, minimap,
   world markers, landing guidance, rival gap bar, warnings, photo chrome
   and the riveted cockpit instrument panel.
   ========================================================================== */
(function () {
  'use strict';
  var EW = window.EW, Wd = EW.World, PI = Math.PI, TAU = PI * 2;
  var GL = 'rgba(7,36,48,0.84)', LN = 'rgba(255,208,150,0.45)', CR = '#fff3dc', C2 = '#ffe3ba', AM = '#ffb347', A2 = '#ffd27a', RD = '#ff7a68', MT = '#6fe6bd';
  var F = '"Segoe UI",system-ui,Arial,sans-serif';
  var dpr = 1; // set per draw for crisp canvases (unused placeholder)
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w * 0.5, h * 0.5);
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  function panel(c, x, y, w, h, r, fill, stroke, lw) {
    rr(c, x, y, w, h, r); c.fillStyle = fill || GL; c.fill();
    if (stroke !== false) { c.strokeStyle = stroke || LN; c.lineWidth = lw || 1.5; c.stroke(); }
  }
  function txt(c, s, x, y, f, col, al) { c.font = f; c.fillStyle = col; c.textAlign = al || 'left'; c.textBaseline = 'alphabetic'; c.fillText(s, x, y); }
  /* truncate with a real ellipsis using the font that is about to be drawn */
  function fitText(c, s, maxW) {
    if (c.measureText(s).width <= maxW) return s;
    while (s.length > 2 && c.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return s.replace(/[\s,;:.-]+$/, '') + '…';
  }
  function fnt(w, s) { return w + ' ' + s + 'px ' + F; }
  function distStr(m) { return m >= 1000 ? (m / 1000).toFixed(2) + ' km' : Math.max(0, Math.round(m)) + ' m'; }
  function gateName(g) { var k = { photo: 'hud.frame', mail: 'hud.mail', thermal: 'hud.thermal', slalom: 'hud.slalom' }[g.type] || 'hud.ring'; return EW.t(k) + ' ' + (g.i + 1) + '/' + (g._tot || 0); }

  /* ---------- minimap (mini & expanded) ---------- */
  function map(c, x, y, w, h, g, big) {
    var fl = g.fl, so = g.sortie, W_ = Wd, t = g.time, i, z, big2 = big;
    c.save(); panel(c, x, y, w, h, big ? 16 : 12, 'rgba(6,30,42,0.92)', 'rgba(255,205,140,0.5)', 1.6);
    rr(c, x + 3, y + 3, w - 6, h - 6, big ? 13 : 9); c.clip();
    var pad = big ? 26 : 8, s = (w - pad * 2) / (big ? 1900 : 860), cx = x + w / 2, cy = y + h / 2 + (big ? 6 : 3), zc = fl.z;
    function mx(wx) { return cx + (wx - W_.riverX(zc)) * s; }
    function my(wz) { return cy + (wz - zc) * s; }
    c.fillStyle = 'rgba(168,84,58,0.13)'; c.fillRect(x, y, w, h);
    var hz = (h / 2) / s, step = big ? 22 : 30, pts = [];
    for (z = zc - hz - 40; z <= zc + hz + 40; z += step) pts.push([z, W_.riverX(z) - W_.riverHalf(z) * 0.88]);
    for (z = zc + hz + 40; z >= zc - hz - 40; z -= step) pts.push([z, W_.riverX(z) + W_.riverHalf(z) * 0.88]);
    c.beginPath(); c.moveTo(mx(pts[0][1]), my(pts[0][0]));
    for (i = 1; i < pts.length; i++) c.lineTo(mx(pts[i][1]), my(pts[i][0]));
    c.closePath(); c.fillStyle = 'rgba(22,140,150,0.88)'; c.fill(); c.strokeStyle = 'rgba(255,214,160,0.32)'; c.lineWidth = 1; c.stroke();
    c.strokeStyle = 'rgba(255,236,200,0.22)'; c.beginPath(); var first = true;
    for (z = zc - hz - 40; z <= zc + hz + 40; z += step) { var X = mx(W_.riverX(z)), Y = my(z); if (first) { c.moveTo(X, Y); first = false; } else c.lineTo(X, Y); }
    c.stroke();
    for (i = 0; i < W_.bridges.length; i++) {
      var br = W_.bridges[i]; if (Math.abs(br.z - zc) > hz + 20) continue;
      c.strokeStyle = '#3a2228'; c.lineWidth = big ? 4 : 2.5; c.beginPath(); c.moveTo(mx(br.cx - br.w - 24), my(br.z)); c.lineTo(mx(br.cx + br.w + 24), my(br.z)); c.stroke();
    }
    for (i = 0; i < W_.towns.length; i++) {
      var tn = W_.towns[i]; if (Math.abs(tn.z - zc) > hz + 20) continue;
      var tx = mx(tn.x), ty = my(tn.z); c.fillStyle = A2; c.fillRect(tx - 2.5, ty - 2.5, 5, 5);
      if (big) txt(c, EW.t(tn.labelKey), tx + 8, ty + 4, fnt(700, 11), 'rgba(255,232,200,0.92)');
    }
    for (i = 0; i < W_.docks.length; i++) {
      var dk = W_.docks[i]; if (dk.z + 60 < zc - hz || dk.z - 450 > zc + hz) continue;
      var L = dk.lane, sd;
      c.strokeStyle = 'rgba(255,226,170,0.55)'; c.lineWidth = big ? 1.6 : 1; c.setLineDash([3, 3]);
      for (sd = -1; sd <= 1; sd += 2) {
        c.beginPath();
        for (z = L.z0; z <= L.z1; z += 22) { var lx = mx(W_.riverX(z) + sd * L.halfW), ly = my(z); if (z === L.z0) c.moveTo(lx, ly); else c.lineTo(lx, ly); }
        c.stroke();
      }
      c.setLineDash([]);
      var dx = mx(dk.x), dy = my(dk.z), isEnd = so && dk.id === so.endDock.id;
      c.fillStyle = isEnd ? AM : 'rgba(255,236,206,0.82)'; c.fillRect(dx - 3, dy - 3, 6, 6);
      if (isEnd) { c.strokeStyle = AM; c.lineWidth = 1.6; c.beginPath(); c.arc(dx, dy, 7 + Math.sin(t * 4) * 1.5, 0, TAU); c.stroke(); }
      if (big) txt(c, EW.t(dk.nameKey), dx + 9, dy + 4, fnt(700, 11), isEnd ? A2 : 'rgba(255,232,200,0.85)');
    }
    if (so) {
      var px0 = mx(fl.x), py0 = my(fl.z), prevX = px0, prevY = py0;
      for (i = Math.min(so.gateIdx, so.gates.length); i < so.gates.length; i++) {
        var gt = so.gates[i], gx = mx(gt.x), gy = my(gt.z), act = i === so.gateIdx, rad = act ? (big ? 10 : 6) : (big ? 5.5 : 3.5);
        c.strokeStyle = act ? 'rgba(255,190,100,0.95)' : 'rgba(255,190,100,0.32)'; c.lineWidth = act ? (big ? 2.4 : 1.8) : 1.2; c.setLineDash(act ? [6, 4] : [2, 4]);
        c.beginPath(); c.moveTo(prevX, prevY); c.lineTo(gx, gy); c.stroke(); c.setLineDash([]);
        c.save(); c.translate(gx, gy); c.rotate(PI / 4); c.fillStyle = act ? AM : 'rgba(255,179,71,0.4)'; c.fillRect(-rad / 2, -rad / 2, rad, rad); c.restore();
        if (act) { c.strokeStyle = '#ffe2a4'; c.lineWidth = 1.6; c.beginPath(); c.arc(gx, gy, rad + 4 + Math.sin(t * 5) * 1.6, 0, TAU); c.stroke(); }
        prevX = gx; prevY = gy;
      }
      var az = so.endDock.lane.aimZ, ax = mx(W_.riverX(az)), ay = my(az), land = so.phase === 'landing';
      c.strokeStyle = land ? 'rgba(111,230,189,0.95)' : 'rgba(111,230,189,0.3)'; c.lineWidth = land ? 2.2 : 1.2; c.setLineDash(land ? [6, 4] : [2, 4]);
      if (land) { c.beginPath(); c.moveTo(prevX, prevY); c.lineTo(ax, ay); c.stroke(); }
      c.setLineDash([]); c.fillStyle = land ? MT : 'rgba(111,230,189,0.6)'; c.beginPath(); c.arc(ax, ay, land ? 4.5 : 3, 0, TAU); c.fill();
      if (so.rival) {
        var rv = so.rival, rxs = mx(rv.x), rys = my(rv.z), rs = big ? 9 : 6;
        c.save(); c.translate(rxs, rys); c.rotate(rv.yaw); c.fillStyle = '#ff6a5a';
        c.beginPath(); c.moveTo(0, -rs); c.lineTo(rs * 0.7, rs * 0.8); c.lineTo(0, rs * 0.4); c.lineTo(-rs * 0.7, rs * 0.8); c.closePath(); c.fill(); c.restore();
        if (big) txt(c, EW.t('hud.rivalName'), rxs + 10, rys - 7, fnt(800, 11), '#ffb2a6');
      }
    }
    var ppx = mx(fl.x), ppy = my(fl.z), psz = big ? 11 : 7;
    c.save(); c.translate(ppx, ppy); c.rotate(fl.yaw); c.fillStyle = CR; c.strokeStyle = '#0b303c'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(0, -psz); c.lineTo(psz * 0.72, psz * 0.8); c.lineTo(0, psz * 0.42); c.lineTo(-psz * 0.72, psz * 0.8); c.closePath(); c.fill(); c.stroke(); c.restore();
    c.strokeStyle = 'rgba(255,179,71,0.9)'; c.lineWidth = 1.5; c.beginPath(); c.arc(ppx, ppy, (big ? 16 : 10) + Math.sin(t * 4) * 1.5, 0, TAU); c.stroke();
    var nx = x + w - (big ? 24 : 13), ny = y + (big ? 36 : 26);
    txt(c, 'N', nx, ny, fnt(800, big ? 14 : 11), '#ffcf8a', 'center');
    c.fillStyle = '#ffcf8a'; c.beginPath(); c.moveTo(nx, ny + 4); c.lineTo(nx - 4, ny + (big ? 14 : 11)); c.lineTo(nx + 4, ny + (big ? 14 : 11)); c.closePath(); c.fill();
    if (big) {
      txt(c, EW.t('hud.map'), x + 18, y + 30, fnt(800, 15), '#ffcf8a');
      c.strokeStyle = 'rgba(255,220,170,0.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 20, y + h - 24); c.lineTo(x + 20 + 500 * s, y + h - 24); c.stroke();
      txt(c, '500 m', x + 24 + 500 * s, y + h - 20, fnt(700, 11), 'rgba(255,232,200,0.8)');
    }
    c.restore();
  }

  /* ---------- top bar & heading ribbon ---------- */
  function topBar(c, W, g) {
    var so = g.sortie, fl = g.fl, cd = so.c, bw = 772, bx = W / 2 - bw / 2, by = 10, bh = 58, i;
    panel(c, bx, by, bw, bh, 14, 'rgba(7,36,48,0.88)', 'rgba(255,205,140,0.55)', 1.6);
    var gr = c.createLinearGradient(0, by, 0, by + bh); gr.addColorStop(0, A2); gr.addColorStop(1, '#e8573a');
    rr(c, bx + 2, by + 2, 6, bh - 4, 3); c.fillStyle = gr; c.fill();
    txt(c, (so.daily ? EW.t('hud.daily') + ' · ' : '') + EW.t(cd.nameKey).toUpperCase(), bx + 20, by + 20, fnt(800, 12.5), '#ffcf8a');
    var obj = so.objective().text; c.font = fnt(700, 17.5);
    while (c.measureText(obj).width > 400 && obj.length > 8) obj = obj.slice(0, -2);
    txt(c, obj, bx + 20, by + 45, fnt(700, 17.5), CR);
    var gate = so.activeGate(), dist = gate ? so.distToGate(fl, gate) : Math.abs(so.endDock.lane.aimZ - fl.z);
    var xs = [bx + 452, bx + 548, bx + 646], labs = ['DIST', 'TIME', EW.t('hud.streak')], vals = [distStr(dist), EW.fmtTime(so.timer), '×' + so.mult.toFixed(1)];
    c.strokeStyle = 'rgba(255,214,160,0.2)'; c.lineWidth = 1;
    for (i = 0; i < 3; i++) {
      var xx = xs[i];
      c.beginPath(); c.moveTo(xx - 12, by + 11); c.lineTo(xx - 12, by + bh - 11); c.stroke();
      txt(c, labs[i], xx, by + 20, fnt(800, 10.5), '#ffcf8a');
      txt(c, vals[i], xx, by + 44, fnt(800, 20), i === 1 ? CR : i === 0 ? A2 : (so.mult > 1 ? MT : 'rgba(255,243,220,0.55)'));
    }
    if (so.maxStreak > 0) txt(c, so.maxStreak + ' HIT', xs[2] + 58, by + 44, fnt(800, 10.5), 'rgba(255,226,186,0.85)');
  }
  function ribbon(c, W, g) {
    var hd = g.fl.headingDeg, rw = 436, x0 = W / 2 - rw / 2, y0 = 74, rh = 34, ppd = 4.85, deg, card = ['N', 'E', 'S', 'W'];
    panel(c, x0, y0, rw, rh, 10, 'rgba(7,36,48,0.8)', 'rgba(255,205,140,0.42)', 1.3);
    c.save(); rr(c, x0 + 2, y0 + 2, rw - 4, rh - 4, 8); c.clip();
    for (deg = Math.floor((hd - 46) / 5) * 5; deg <= hd + 46; deg += 5) {
      var x = W / 2 + (deg - hd) * ppd, d3 = ((deg % 360) + 360) % 360, mj = d3 % 10 === 0;
      if (x < x0 - 4 || x > x0 + rw + 4) continue;
      c.strokeStyle = mj ? 'rgba(255,236,204,0.85)' : 'rgba(255,236,204,0.4)'; c.lineWidth = mj ? 1.6 : 1.1;
      c.beginPath(); c.moveTo(x, y0 + rh - 2); c.lineTo(x, y0 + rh - (mj ? 13 : 8)); c.stroke();
      if (d3 % 15 === 0) {
        if (d3 % 90 === 0) txt(c, card[d3 / 90], x, y0 + 17, fnt(800, 15), AM, 'center');
        else txt(c, ('0' + (d3 / 10 | 0)).slice(-2), x, y0 + 16, fnt(700, 11), 'rgba(255,232,200,0.9)', 'center');
      }
    }
    c.restore();
    c.fillStyle = AM; c.beginPath(); c.moveTo(W / 2, y0 + 1); c.lineTo(W / 2 - 6, y0 - 7); c.lineTo(W / 2 + 6, y0 - 7); c.closePath(); c.fill();
    c.strokeStyle = AM; c.lineWidth = 2; c.beginPath(); c.moveTo(W / 2, y0 + 2); c.lineTo(W / 2, y0 + rh - 2); c.stroke();
    panel(c, W / 2 - 42, y0 + rh - 1, 84, 22, 7, 'rgba(7,36,48,0.92)', 'rgba(255,179,71,0.7)', 1.3);
    txt(c, ('00' + (Math.round(hd) % 360)).slice(-3) + '°', W / 2, y0 + rh + 16, fnt(800, 14), CR, 'center');
  }

  /* ---------- shared ALT (side 0) / SPD (side 1) tape ---------- */
  function tape(c, W, g, side) {
    var fl = g.fl, x = side ? W - 136 : 18, y = 196, w = 118, h = 272, i;
    panel(c, x, y, w, h, 14, GL, LN, 1.6);
    var val = side ? fl.kt() : fl.altFt(), label = EW.t(side ? 'hud.spd' : 'hud.alt'), unit = side ? 'KT' : 'FT';
    txt(c, label, x + 12, y + 21, fnt(800, 11.5), '#ffcf8a');
    txt(c, String(Math.round(val)), x + w - 10, y + 55, fnt(800, 31), CR, 'right');
    txt(c, unit, x + w - 12, y + 69, fnt(800, 10.5), '#ffcf8a', 'right');
    var tx = x + 8, ty = y + 78, tw = w - 16, th = 94, cyT = ty + th / 2, pp = side ? th / 80 : th / 700, step = side ? 10 : 50, rng = side ? 45 : 400, lab = side ? 20 : 100, base = Math.round(val / step) * step, v, yy, mj, col = 'rgba(255,236,204,';
    panel(c, tx, ty, tw, th, 8, 'rgba(4,24,34,0.72)', 'rgba(255,214,160,0.2)', 1);
    c.save(); rr(c, tx, ty, tw, th, 8); c.clip();
    for (v = base - rng; v <= base + rng; v += step) {
      if (v < 0) continue;
      yy = cyT - (v - val) * pp; if (yy < ty - 2 || yy > ty + th + 2) continue;
      mj = v % lab === 0;
      c.strokeStyle = col + (mj ? '0.85)' : '0.42)'); c.lineWidth = 1.3;
      c.beginPath(); c.moveTo(tx, yy); c.lineTo(tx + (mj ? 12 : 7), yy); c.stroke();
      if (mj) txt(c, String(v), tx + 16, yy + 3.6, fnt(700, 10.5), col + '0.92)');
    }
    c.restore();
    c.strokeStyle = AM; c.lineWidth = 1.6; c.beginPath(); c.moveTo(tx + 10, cyT); c.lineTo(tx + tw - 2, cyT); c.stroke();
    c.fillStyle = AM; c.beginPath(); c.moveTo(tx, cyT); c.lineTo(tx + 10, cyT - 6); c.lineTo(tx + 10, cyT + 6); c.closePath(); c.fill();
    if (!side) {
      var vy = y + 186, vs = fl.vsFpm(), vc = vs > 60 ? MT : vs < -60 ? RD : CR;
      panel(c, x + 8, vy, w - 16, 74, 8, 'rgba(4,24,34,0.62)', 'rgba(255,214,160,0.2)', 1);
      txt(c, 'VS · FPM', x + 16, vy + 17, fnt(800, 10.5), '#ffcf8a');
      c.fillStyle = vc; c.beginPath();
      if (vs >= -20) { c.moveTo(x + 22, vy + 28); c.lineTo(x + 30, vy + 44); c.lineTo(x + 14, vy + 44); }
      else { c.moveTo(x + 22, vy + 46); c.lineTo(x + 30, vy + 30); c.lineTo(x + 14, vy + 30); }
      c.closePath(); c.fill();
      txt(c, (vs >= 0 ? '+' : '') + Math.round(vs), x + 36, vy + 60, fnt(800, 20), vc);
      return;
    }
    var rows = [[EW.t('hud.thr'), fl.throttle, AM, Math.round(fl.throttle * 100) + '%'], [EW.t('hud.fuel'), fl.fuelFrac(), null, Math.round(fl.fuelFrac() * 100) + '%'], [EW.t('hud.temp'), EW.clamp(fl.temp / 1.2, 0, 1), null, (fl.temp * 100 | 0) + '%']];
    for (i = 0; i < 3; i++) {
      var r = rows[i], yb = y + 192 + i * 27, bx = x + 48, bw = 38;
      if (i === 1) r[2] = r[1] < 0.18 ? (Math.sin(g.time * 9) > 0 ? '#ff6a5a' : AM) : r[1] < 0.4 ? AM : MT;
      if (i === 2) r[2] = fl.temp > 1 ? (Math.sin(g.time * 10) > 0 ? '#ff6a5a' : A2) : fl.temp > 0.82 ? AM : MT;
      txt(c, r[0], x + 12, yb + 8, fnt(800, 10), '#ffcf8a');
      rr(c, bx, yb, bw, 9, 4); c.fillStyle = 'rgba(255,240,210,0.14)'; c.fill();
      if (r[1] > 0.01) { rr(c, bx, yb, Math.max(4, bw * EW.clamp(r[1], 0, 1)), 9, 4); c.fillStyle = r[2]; c.fill(); }
      txt(c, r[3], x + w - 10, yb + 8.5, fnt(800, 11.5), CR, 'right');
    }
  }

  function horizon(c, cx, cy, r, fl) {
    c.save(); c.beginPath(); c.arc(cx, cy, r + 7, 0, TAU); c.fillStyle = '#061c26'; c.fill(); c.strokeStyle = 'rgba(255,208,150,0.75)'; c.lineWidth = 2.5; c.stroke();
    c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.clip();
    c.save(); c.translate(cx, cy); c.rotate(-fl.roll); c.translate(0, fl.pitch * 78);
    var gr = c.createLinearGradient(0, -r * 2.2, 0, 0); gr.addColorStop(0, '#2f79b4'); gr.addColorStop(1, '#8fd0e6'); c.fillStyle = gr; c.fillRect(-r * 3, -r * 3, r * 6, r * 3);
    gr = c.createLinearGradient(0, 0, 0, r * 2.2); gr.addColorStop(0, '#b86a45'); gr.addColorStop(1, '#5a2a30'); c.fillStyle = gr; c.fillRect(-r * 3, 0, r * 6, r * 3);
    c.strokeStyle = '#fff6e4'; c.lineWidth = 2; c.beginPath(); c.moveTo(-r * 2, 0); c.lineTo(r * 2, 0); c.stroke();
    c.strokeStyle = 'rgba(255,246,228,0.8)'; c.lineWidth = 1.3;
    for (var p = 1; p <= 2; p++) { var dy = p * 0.18 * 78; for (var s = -1; s <= 1; s += 2) { c.beginPath(); c.moveTo(s * r * 0.25, -dy); c.lineTo(s * r * 0.6, -dy); c.moveTo(s * r * 0.25, dy); c.lineTo(s * r * 0.6, dy); c.stroke(); } }
    c.restore();
    c.strokeStyle = AM; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(cx - r * 0.62, cy); c.lineTo(cx - r * 0.2, cy); c.moveTo(cx + r * 0.2, cy); c.lineTo(cx + r * 0.62, cy); c.stroke();
    c.beginPath(); c.moveTo(cx - r * 0.2, cy); c.lineTo(cx - r * 0.2, cy + 6); c.moveTo(cx + r * 0.2, cy); c.lineTo(cx + r * 0.2, cy + 6); c.stroke();
    c.fillStyle = AM; c.beginPath(); c.arc(cx, cy, 4, 0, TAU); c.fill(); c.restore();
    c.save(); c.translate(cx, cy); c.strokeStyle = 'rgba(255,236,204,0.85)'; c.lineWidth = 2;
    [-0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9].forEach(function (a) { var an = -PI / 2 + a, r1 = r + 1, r2 = r - (a === 0 ? 9 : 6); c.beginPath(); c.moveTo(Math.cos(an) * r1, Math.sin(an) * r1); c.lineTo(Math.cos(an) * r2, Math.sin(an) * r2); c.stroke(); });
    c.rotate(fl.roll); c.fillStyle = AM; c.beginPath(); c.moveTo(0, -r + 8); c.lineTo(-6, -r + 19); c.lineTo(6, -r + 19); c.closePath(); c.fill(); c.restore();
  }

  function lamps(c, g) {
    var fl = g.fl, x0 = 160, y0 = 666, w = 446, h = 42;
    panel(c, x0, y0, w, h, 11, GL, LN, 1.5);
    var items = [
      [EW.t('hud.flap'), fl.flaps === 0 ? '0°' : fl.flaps === 0.5 ? '15°' : '30°', fl.flaps > 0 ? 1 : 0, 0],
      [fl.onWater ? EW.t('hud.water') : EW.t('hud.air'), fl.onWater ? '●' : '▲', 2, 2],
      [EW.t('hud.dmg'), Math.round(EW.clamp(fl.damage, 0, 100)) + '%', fl.damage > 20 ? 1 : 0, fl.damage > 55 ? 3 : 0],
      [EW.t('hud.lift'), fl.inThermal ? '+' + fl.thermalLift.toFixed(1) : (g.sortie.thermalCash ? '+$' + g.sortie.thermalCash : '—'), fl.inThermal ? 2 : (g.sortie.thermalCash ? 1 : 0), 0]
    ];
    for (var i = 0; i < 4; i++) {
      var it = items[i], cx = x0 + 8 + i * 88, cw = 84, warn = it[3] === 3, good = it[2] === 2, on = it[2] === 1;
      rr(c, cx, y0 + 5, cw, h - 10, 7);
      c.fillStyle = warn ? 'rgba(217,67,60,0.35)' : good ? 'rgba(111,230,189,0.16)' : on ? 'rgba(255,179,71,0.2)' : 'rgba(255,240,210,0.06)'; c.fill();
      c.strokeStyle = warn ? 'rgba(255,120,100,0.8)' : good ? 'rgba(111,230,189,0.5)' : on ? 'rgba(255,179,71,0.5)' : 'rgba(255,214,160,0.14)'; c.lineWidth = 1.1; c.stroke();
      txt(c, it[0], cx + 9, y0 + 19, fnt(800, 9.5), good ? '#9df3d7' : '#ffcf8a');
      txt(c, it[1], cx + 9, y0 + 35, fnt(800, 13.5), warn ? '#ffd0c4' : good ? '#d6fff1' : on ? '#ffe2ae' : 'rgba(255,243,220,0.72)');
    }
    // wind chip
    var so = g.sortie, from = so.c.windFrom, wx = 870, wy = 666, ww = 212;
    panel(c, wx, wy, ww, 42, 11, GL, LN, 1.5);
    var cxw = wx + 26, cyw = wy + 21, r = 13;
    c.strokeStyle = 'rgba(255,226,186,0.5)'; c.lineWidth = 1.3; c.beginPath(); c.arc(cxw, cyw, r, 0, TAU); c.stroke();
    c.save(); c.translate(cxw, cyw); c.rotate((from + 180 - so.planeHdg) * PI / 180);
    c.strokeStyle = AM; c.lineWidth = 2.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, r - 3); c.lineTo(0, -r + 4); c.stroke();
    c.fillStyle = AM; c.beginPath(); c.moveTo(0, -r + 1); c.lineTo(-5, -r + 8); c.lineTo(5, -r + 8); c.closePath(); c.fill(); c.restore();
    var dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    txt(c, EW.t('hud.wind') + ' ' + EW.t('wd.' + dirs[Math.round(((from % 360 + 360) % 360) / 45) % 8]), wx + 50, wy + 18, fnt(800, 10.5), '#ffcf8a');
    txt(c, so.c.windKt + ' kt' + (so.turbulence > 0.5 ? ' · GUST' : ''), wx + 50, wy + 34, fnt(800, 14), so.turbulence > 0.5 ? '#ffb2a6' : CR);
  }

  function guidance(c, W, g) {
    var fl = g.fl, so = g.sortie;
    if (so.phase !== 'landing' || so.status === 'done' || fl.crash) return;
    var ck = g.camMode === 'cockpit', L = so.endDock.lane, dz = L.aimZ - fl.z, ideal = Math.max(0, dz) * 0.063 + 1.4, dev = fl.y - ideal, off = fl.x - Wd.riverX(fl.z);
    var w = 256, h = 106, x = W / 2 - w / 2, y = ck ? 450 : 142;
    panel(c, x, y, w, h, 12, 'rgba(7,36,48,0.92)', 'rgba(255,179,71,0.68)', 1.7);
    txt(c, EW.t('hud.landing') + ' · ' + EW.t(so.endDock.nameKey).toUpperCase(), x + 12, y + 19, fnt(800, 11.5), '#ffcf8a');
    var b0 = x + 84, mid = b0 + 62, bw = 124;
    function row(ry, lab, val, lim, okT, hiT, loT) {
      txt(c, lab, x + 12, ry + 5, fnt(800, 11), C2);
      panel(c, b0, ry, bw, 10, 5, 'rgba(4,24,34,0.8)', 'rgba(255,214,160,0.25)', 1);
      c.strokeStyle = 'rgba(255,236,204,0.7)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(mid, ry - 2); c.lineTo(mid, ry + 12); c.stroke();
      var cl = EW.clamp(val / lim, -1, 1), ok = Math.abs(cl) < 0.34, col = ok ? MT : cl > 0 ? AM : RD;
      c.fillStyle = col; c.save(); c.translate(mid + cl * 50, ry + 5); c.rotate(PI / 4); c.fillRect(-4.5, -4.5, 9, 9); c.restore();
      txt(c, ok ? okT : cl > 0 ? hiT : loT, x + w - 12, ry + 8, fnt(800, 12), col, 'right');
    }
    row(y + 36, EW.t('hud.gs'), dev, 11, EW.t('hud.onGlide'), EW.t('hud.high'), EW.t('hud.low'));
    row(y + 60, EW.t('hud.loc'), off, 17, EW.t('hud.onLine'), EW.t('hud.right'), EW.t('hud.left'));
    txt(c, distStr(Math.max(0, dz)) + ' · ' + EW.t('hud.sink') + ' ' + Math.max(0, -fl.vs).toFixed(1) + ' m/s', x + 12, y + 94, fnt(700, 12), 'rgba(255,236,206,0.92)');
    txt(c, 'FLAPS ' + (fl.flaps === 0 ? '0°' : fl.flaps === 0.5 ? '15°' : '30°'), x + w - 12, y + 94, fnt(800, 11.5), fl.flaps >= 1 ? MT : '#ffcf8a', 'right');
  }

  function rivalBar(c, g) {
    var so = g.sortie; if (!so.rival) return;
    var gap = so.rival.gap || 0, x = 18, y = 118, w = 252, lead = gap <= 0;
    if (so.gp) {
      // Ember Grand Prix strip: checkpoint progress + live split delta vs VESPER's ghost
      var h = 64, ld = so.gpLastDelta, by = y + 47, bx = x + 12, bw = w - 24, fill = EW.clamp(Math.abs(gap) / 320, 0.04, 1) * (bw / 2 - 2);
      panel(c, x, y, w, h, 12, GL, 'rgba(255,196,120,0.62)', 1.5);
      txt(c, '🏆 ' + EW.t('gp.title'), x + 12, y + 19, fnt(800, 11.5), '#ffd88f');
      txt(c, EW.t('gp.cp', { n: Math.min(so.hits, so.totalGates), t: so.totalGates }), x + w - 12, y + 19, fnt(800, 12), C2, 'right');
      var dcol = ld === null || ld === undefined ? '#ffe2b4' : ld <= 0 ? MT : '#ffb2a6';
      var dtxt = ld === null || ld === undefined ? EW.t('gp.even') : ld <= 0 ? EW.t('gp.ahead', { d: Math.abs(ld).toFixed(2) }) : EW.t('gp.behind', { d: Math.abs(ld).toFixed(2) });
      c.font = fnt(800, 13); dtxt = fitText(c, dtxt, w - 118);
      txt(c, dtxt, x + 12, y + 38, fnt(800, 13), dcol);
      txt(c, EW.t('hud.rivalName') + ' ' + (lead ? '+' : '−') + (Math.abs(gap) / 1000).toFixed(2) + ' km', x + w - 12, y + 38, fnt(800, 11), lead ? MT : '#ffb2a6', 'right');
      panel(c, bx, by, bw, 8, 4, 'rgba(4,24,34,0.8)', 'rgba(255,214,160,0.22)', 1);
      var mid = bx + bw / 2;
      rr(c, lead ? mid - fill : mid, by + 1.5, fill, 5, 2.5); c.fillStyle = lead ? MT : '#ff6a5a'; c.fill();
      c.strokeStyle = 'rgba(255,236,204,0.8)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(mid, by - 2); c.lineTo(mid, by + 10); c.stroke();
      return;
    }
    var h2 = 56, by2 = y + 32, bx2 = x + 14, bw2 = w - 28, mid2 = bx2 + bw2 / 2, fill2 = EW.clamp(Math.abs(gap) / 320, 0.03, 1) * (bw2 / 2 - 2);
    panel(c, x, y, w, h2, 12, GL, 'rgba(255,122,104,0.5)', 1.5);
    txt(c, EW.t('hud.rivalName'), x + 12, y + 20, fnt(800, 13), '#ff8a78');
    txt(c, (lead ? '+' : '−') + (Math.abs(gap) / 1000).toFixed(2) + ' km', x + w - 12, y + 20, fnt(800, 15), lead ? MT : '#ffb2a6', 'right');
    panel(c, bx2, by2, bw2, 9, 5, 'rgba(4,24,34,0.8)', 'rgba(255,214,160,0.22)', 1);
    rr(c, lead ? mid2 - fill2 : mid2, by2 + 1.5, fill2, 6, 3); c.fillStyle = lead ? MT : '#ff6a5a'; c.fill();
    c.strokeStyle = 'rgba(255,236,204,0.8)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(mid2, by2 - 2); c.lineTo(mid2, by2 + 11); c.stroke();
    if (so.tauntKey && so.tauntT > 0) {
      var ts = fitText(c, EW.t(so.tauntKey), w - 24);
      txt(c, ts, x + 12, y + 53, fnt(700, 10.5), '#ffd4c8');
    } else {
      txt(c, EW.t('hud.you'), bx2, y + 53, fnt(800, 9.5), 'rgba(255,232,200,0.7)');
      txt(c, EW.t('hud.rivalName') + (so.rival.finished ? ' ✓' : ''), bx2 + bw2, y + 53, fnt(800, 9.5), 'rgba(255,160,146,0.85)', 'right');
    }
  }

  function markers(c, W, H, g) {
    var fl = g.fl, so = g.sortie, R = g.R, t = g.time, gate = so.activeGate(), tx, ty, tz, label;
    if (gate) { tx = gate.x; ty = gate.y; tz = gate.z; gate._tot = so.totalGates; label = gateName(gate); }
    else { var az = so.endDock.lane.aimZ; tx = Wd.riverX(az); ty = 2; tz = az; label = EW.t('hud.lane') + ' ' + EW.t(so.endDock.nameKey); }
    var dist = Math.sqrt((tx - fl.x) * (tx - fl.x) + (tz - fl.z) * (tz - fl.z) + (ty - fl.y) * (ty - fl.y)), ds = distStr(dist);
    var p = R.point(tx, ty, tz), b = R.basis, on = p.vis && p.d > 6 && p.x > 78 && p.x < W - 78 && p.y > 142 && p.y < H - 160, mx, my, edge = false, ang = 0;
    if (on) { mx = p.x; my = Math.max(146, p.y - (gate ? gate.R * p.s : 0) - 18); }
    else {
      edge = true;
      var dx = tx - b.px, dz = tz - b.pz, rx = dx * b.rx + dz * b.rz, fw = dx * b.fx + dz * b.fz;
      if (fw > 0.1 && p.vis) { mx = EW.clamp(p.x, 84, W - 84); my = EW.clamp(p.y, 150, H - 170); ang = Math.atan2(my - H / 2, mx - W / 2); }
      else { mx = W / 2 + (rx >= 0 ? 330 : -330); my = H - 190; ang = rx >= 0 ? 0.25 : PI - 0.25; }
    }
    var pc = Math.sin(t * 5) * 0.5 + 0.5;
    c.save(); c.translate(mx, my);
    if (edge) { c.save(); c.rotate(ang); c.fillStyle = AM; c.beginPath(); c.moveTo(16, 0); c.lineTo(-6, -9); c.lineTo(-2, 0); c.lineTo(-6, 9); c.closePath(); c.fill(); c.restore(); }
    c.strokeStyle = 'rgba(255,190,100,' + (0.9 - pc * 0.6) + ')'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 11 + pc * 7, 0, TAU); c.stroke();
    c.rotate(PI / 4); c.fillStyle = AM; c.fillRect(-5.5, -5.5, 11, 11); c.strokeStyle = '#ffe6b4'; c.lineWidth = 1.6; c.strokeRect(-5.5, -5.5, 11, 11);
    c.restore();
    var str = label + ' · ' + ds, tw = c.measureText(str).width, py = my - 40; if (py < 110) py = my + 16;
    c.font = fnt(800, 12.5); tw = c.measureText(str).width;
    // landing mode: the guidance panel already names the dock, so keep only the glowing aim marker
    if (gate) {
      panel(c, mx - tw / 2 - 11, py, tw + 22, 25, 12, 'rgba(7,36,48,0.88)', 'rgba(255,179,71,0.6)', 1.3);
      txt(c, str, mx, py + 17, fnt(800, 12.5), C2, 'center');
    }
    if (so.rival && g.camMode !== 'title') {
      var r = so.rival, rp = R.point(r.x, r.y + 8.5, r.z);
      if (rp.vis && rp.d > 10 && rp.x > 30 && rp.x < W - 30 && rp.y > 110 && rp.y < H - 60) {
        var rs = EW.t('hud.rivalName'); c.font = fnt(800, 11.5); var rw = c.measureText(rs).width;
        panel(c, rp.x - rw / 2 - 9, rp.y - 34, rw + 18, 21, 10, 'rgba(40,14,22,0.82)', 'rgba(255,122,104,0.65)', 1.2);
        txt(c, rs, rp.x, rp.y - 19, fnt(800, 11.5), '#ffb2a6', 'center');
        c.fillStyle = '#ff6a5a'; c.beginPath(); c.moveTo(rp.x, rp.y - 11); c.lineTo(rp.x - 5, rp.y - 4); c.lineTo(rp.x + 5, rp.y - 4); c.closePath(); c.fill();
      }
    }
  }

  function radioMsg(c, W, g) {
    var so = g.sortie, rl = so && so.radioLine;
    if (!rl || so.status !== 'flying') return;
    var ck = g.camMode === 'cockpit', w = ck ? 420 : 252, h = 58, x = ck ? W / 2 - w / 2 : 18, y = ck ? 398 : 474;
    panel(c, x, y, w, h, 11, 'rgba(7,36,48,0.9)', 'rgba(255,179,71,0.62)', 1.5);
    txt(c, EW.t('radio.label', { n: so.radio ? so.radio.id : 1 }), x + 11, y + 16, fnt(800, 9.5), '#ffcf8a');
    var words = EW.t(rl.key).split(' '), lines = [], cur = '', fsz = ck ? 12.5 : 11.5;
    for (var i = 0; i < words.length; i++) {
      var test = cur ? cur + ' ' + words[i] : words[i];
      c.font = fnt(700, fsz);
      if (cur && c.measureText(test).width > w - 22) { lines.push(cur); cur = words[i]; } else cur = test;
    }
    if (cur) lines.push(cur);
    c.font = fnt(700, fsz);
    if (lines.length > 2) { lines.length = 2; lines[1] = fitText(c, lines[1] + '…', w - 22); }
    for (i = 0; i < lines.length; i++) txt(c, lines[i], x + 11, y + 34 + i * 15, fnt(700, fsz), CR);
  }

  function warnings(c, W, H, g) {
    var fl = g.fl, so = g.sortie, t = g.time, y = (so.phase === 'landing' && g.camMode !== 'cockpit') ? 258 : 116, tw;
    function banner(str, bg, fg, border, blink) {
      if (blink && Math.sin(t * 11) < -0.25) { y += 36; return; }
      c.font = fnt(800, 14.5); tw = c.measureText(str).width;
      panel(c, W / 2 - tw / 2 - 20, y, tw + 40, 32, 10, bg, border, 1.8);
      txt(c, str, W / 2, y + 21.5, fnt(800, 14.5), fg, 'center'); y += 38;
    }
    if (fl.stalled && fl.airborne) banner(EW.t('hud.stall').toUpperCase(), 'rgba(150,32,30,0.92)', '#fff1e2', 'rgba(255,150,130,0.9)', true);
    if (fl.bingoSaid && !so.bingoCleared && !fl.engineDead && fl.airborne) banner(EW.t('hud.bingo', { dock: EW.t(Wd.nearestDock(fl.x, fl.z).nameKey) }), 'rgba(150,32,30,0.92)', '#fff1e2', 'rgba(255,150,130,0.9)', true);
    else if (fl.engineDead && fl.airborne) banner(EW.t('ev.fuelOut'), 'rgba(110,60,24,0.92)', '#ffe8c4', 'rgba(255,190,110,0.9)', false);
    if (fl.temp > 1 && fl.airborne) banner(EW.t('hud.overheat').toUpperCase(), 'rgba(140,70,20,0.92)', '#ffe8c4', 'rgba(255,190,110,0.9)', true);
    if (so.squallActive) banner(EW.t('hud.squall'), 'rgba(150,44,32,0.93)', '#fff1e2', 'rgba(255,150,130,0.9)', true);
    else if (so.squallWarn) banner(EW.t('hud.squallWarn', { s: Math.max(1, Math.ceil(so.squallT)) }), 'rgba(160,86,26,0.92)', '#fff1e2', 'rgba(255,190,110,0.9)', true);
    if (fl.inThermal && fl.airborne && fl.throttle < 0.06) banner(EW.t('hud.engOff') + ' · ' + EW.t('hud.glideFor', { s: (fl.engOffLift || 0).toFixed(1) }), 'rgba(10,84,74,0.9)', '#d6fff1', 'rgba(111,230,189,0.8)', false);
    var gate = so.activeGate();
    if (gate && gate.type === 'mail' && !gate.dropped && g.camMode !== 'cockpit') {
      var s = (fl.x - gate.x) * gate.nx + (fl.z - gate.z) * gate.nz;
      if (s > -360 && s < 10) {
        var str = EW.t('hud.drop') + ' · ' + distStr(Math.max(0, -s)); c.font = fnt(800, 15); tw = c.measureText(str).width;
        var yy = g.camMode === 'cockpit' ? 432 : 600;
        panel(c, W / 2 - tw / 2 - 22, yy, tw + 44, 34, 12, 'rgba(7,36,48,0.9)', 'rgba(255,179,71,0.85)', 1.8);
        txt(c, str, W / 2, yy + 23, fnt(800, 15), A2, 'center');
      }
    }
    var pm = so.nearMoment && so.nearMoment(fl);
    if (pm && !g.photo && so.status === 'flying') {
      var pstr = EW.t('hud.photoMoment') + ' · ' + EW.t(pm.key) + ' +$' + pm.bonus; c.font = fnt(800, 12.5); tw = c.measureText(pstr).width;
      var py = g.camMode === 'cockpit' ? 472 : ((so.phase === 'landing' || fl.inThermal) ? 294 : 140);
      panel(c, W / 2 - tw / 2 - 18, py, tw + 36, 28, 10, 'rgba(7,36,48,0.9)', 'rgba(255,214,116,0.85)', 1.6);
      txt(c, pstr, W / 2, py + 19, fnt(800, 12.5), '#ffe3a8', 'center');
    }
    // thermal column indicator: live lift + earnings while riding a rising ember column
    if (fl.inThermal && fl.airborne && !fl.crash && g.camMode !== 'photo') {
      var tstr = EW.t('hud.thermal') + '  ' + EW.t('hud.thermalRide', { sign: fl.thermalLift >= 0 ? '+' : '', l: fl.thermalLift.toFixed(1), c: EW.fmtMoney(so.thermalCash || 0) });
      c.font = fnt(800, 12.5); tw = c.measureText(tstr).width;
      var ty = g.camMode === 'cockpit' ? 408 : ((so.phase === 'landing') ? 258 : 142);
      panel(c, W / 2 - tw / 2 - 26, ty, tw + 52, 28, 10, 'rgba(8,74,62,0.92)', 'rgba(111,230,189,0.88)', 1.6);
      c.fillStyle = MT; c.beginPath(); c.moveTo(W / 2 - tw / 2 - 12, ty + 19); c.lineTo(W / 2 - tw / 2 - 3, ty + 8); c.lineTo(W / 2 - tw / 2 + 6, ty + 19); c.closePath(); c.fill();
      txt(c, tstr, W / 2 + 8, ty + 19, fnt(800, 12.5), '#d6fff1', 'center');
    }
    if (so.status === 'rollout') {
      var str2 = EW.t('hud.rollout', { g: so.landing ? so.landing.grade : 'D' }); c.font = fnt(800, 17); tw = c.measureText(str2).width;
      panel(c, W / 2 - tw / 2 - 24, 600, tw + 48, 40, 12, 'rgba(255,179,71,0.94)', 'rgba(255,236,200,0.9)', 2);
      txt(c, str2, W / 2, 627, fnt(800, 17), '#36180c', 'center');
    }
    if (g.camMode === 'photo') {
      var pm = EW.t('hud.photoMode'), ph = EW.t('hud.photoHint'); c.font = fnt(800, 16); tw = c.measureText(pm).width;
      panel(c, W / 2 - tw / 2 - 26, 112, tw + 52, 56, 14, 'rgba(7,36,48,0.9)', 'rgba(255,179,71,0.7)', 1.6);
      txt(c, pm, W / 2, 136, fnt(800, 16), A2, 'center'); txt(c, ph, W / 2, 156, fnt(600, 12.5), C2, 'center');
    }
  }

  /* ---------- riveted cockpit instrument panel ---------- */
  function cockpit(c, W, H, g) {
    var fl = g.fl, dy = 486, i, gr, k, an, cxp = W / 2, hd = fl.headingDeg, card = ['N', 'E', 'S', 'W'];
    c.save();
    c.fillStyle = '#07171e';
    c.beginPath(); c.moveTo(0, 0); c.lineTo(40, 0); c.lineTo(10, 520); c.lineTo(0, 520); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(W, 0); c.lineTo(W - 40, 0); c.lineTo(W - 10, 520); c.lineTo(W, 520); c.closePath(); c.fill();
    c.fillStyle = '#08202a'; c.fillRect(0, dy + 26, W, H - dy - 26);
    gr = c.createLinearGradient(0, dy, 0, dy + 80); gr.addColorStop(0, '#21505e'); gr.addColorStop(0.4, '#0f303c'); gr.addColorStop(1, '#071a22');
    c.fillStyle = gr; c.beginPath(); c.moveTo(0, dy + 50); c.quadraticCurveTo(W / 2, dy - 14, W, dy + 50); c.lineTo(W, dy + 130); c.lineTo(0, dy + 130); c.closePath(); c.fill();
    c.fillStyle = 'rgba(4,18,24,0.85)'; c.fillRect(0, dy + 116, W, H - dy - 116);
    c.strokeStyle = 'rgba(255,196,120,0.6)'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(0, dy + 50); c.quadraticCurveTo(W / 2, dy - 14, W, dy + 50); c.stroke();
    for (i = 0; i <= 30; i++) {
      var u = i / 30, x = u * W, y = (1 - u) * (1 - u) * (dy + 50) + 2 * (1 - u) * u * (dy + 2) + u * u * (dy + 50) + 13;
      c.fillStyle = 'rgba(255,224,176,0.5)'; c.beginPath(); c.arc(x, y, 2.4, 0, TAU); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.arc(x + 0.7, y + 0.9, 1.5, 0, TAU); c.fill();
    }
    // compass
    c.fillStyle = '#04141c'; c.beginPath(); c.arc(cxp, dy + 8, 28, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,196,120,0.8)'; c.lineWidth = 2.5; c.beginPath(); c.arc(cxp, dy + 8, 25, 0, TAU); c.stroke();
    c.save(); c.beginPath(); c.arc(cxp, dy + 8, 23, 0, TAU); c.clip();
    for (var dg = Math.floor((hd - 60) / 15) * 15; dg <= hd + 60; dg += 15) {
      var xx = cxp + (dg - hd) * 1.2, d3 = ((dg % 360) + 360) % 360;
      if (d3 % 90 === 0) txt(c, card[d3 / 90], xx, dy + 14, fnt(800, 15), A2, 'center');
      else if (d3 % 45 === 0) txt(c, String(d3), xx, dy + 13, fnt(800, 10), 'rgba(255,236,204,0.8)', 'center');
      else { c.strokeStyle = 'rgba(255,236,204,0.5)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(xx, dy - 15); c.lineTo(xx, dy - 9); c.stroke(); }
    }
    c.restore();
    c.fillStyle = AM; c.beginPath(); c.moveTo(cxp, dy - 22); c.lineTo(cxp - 6, dy - 32); c.lineTo(cxp + 6, dy - 32); c.closePath(); c.fill();
    // six dials: ASI, attitude, altimeter, V/S, engine, fuel
    var gx = [W / 2 - 330, W / 2 - 198, W / 2 - 66, W / 2 + 66, W / 2 + 198, W / 2 + 330], gy = dy + 92, R = 50, ST = PI * 0.75, RG = PI * 1.5;
    function face(cx, cy, r, plain) {
      c.save();
      if (plain) { c.beginPath(); c.arc(cx, cy, r * 0.93, 0, TAU); c.fillStyle = 'rgba(255,240,210,0.45)'; c.fill(); }
      c.strokeStyle = '#2a1c18'; c.lineWidth = 1.6;
      for (var q = 0; q <= 10; q++) { var a = ST + RG * q / 10, maj = q % 2 === 0, r1 = r * 0.9, r2 = r * (maj ? 0.76 : 0.83); c.beginPath(); c.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); c.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); c.stroke(); }
      c.restore();
    }
    function needle(cx, cy, r, val) {
      var a = ST + RG * EW.clamp(val, 0, 1);
      c.strokeStyle = '#c9283c'; c.lineWidth = 3.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(cx - Math.cos(a) * r * 0.16, cy - Math.sin(a) * r * 0.16); c.lineTo(cx + Math.cos(a) * r * 0.76, cy + Math.sin(a) * r * 0.76); c.stroke();
      c.fillStyle = '#2a1a16'; c.beginPath(); c.arc(cx, cy, r * 0.1, 0, TAU); c.fill();
      c.fillStyle = AM; c.beginPath(); c.arc(cx, cy, r * 0.045, 0, TAU); c.fill();
    }
    function bezel(cx, cy, r) {
      c.fillStyle = '#04141c'; c.beginPath(); c.arc(cx, cy, r + 8, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(255,207,138,0.9)'; c.lineWidth = 3.2; c.beginPath(); c.arc(cx, cy, r + 5.5, 0, TAU); c.stroke();
      var fg = c.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r); fg.addColorStop(0, '#fff6e0'); fg.addColorStop(1, '#d9c09a');
      c.fillStyle = fg; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill();
    }
    function cap(cx, cy, r, label, value) {
      c.fillStyle = '#04141c'; rr(c, cx - 40, cy + r + 8, 80, 18, 6); c.fill();
      txt(c, label, cx, cy + r + 21, fnt(800, 10.5), '#ffcf8a', 'center');
      c.fillStyle = '#08202a'; rr(c, cx - 42, cy + r + 28, 84, 22, 6); c.fill();
      txt(c, value, cx, cy + r + 44, fnt(800, 14), C2, 'center');
    }
    function dial(idx, label, value, val01, plain) {
      bezel(gx[idx], gy, R); face(gx[idx], gy, R, plain);
      if (val01 !== null) needle(gx[idx], gy, R, val01);
      cap(gx[idx], gy, R, label, value);
    }
    dial(0, EW.t('hud.asi'), Math.round(fl.kt()) + ' KT', fl.kt() / 140, true);
    // attitude ball
    c.save(); c.beginPath(); c.arc(gx[1], gy, R, 0, TAU); c.clip();
    c.save(); c.translate(gx[1], gy); c.rotate(-fl.roll); c.translate(0, fl.pitch * 95);
    c.fillStyle = '#3f8fc4'; c.fillRect(-R * 2, -R * 3, R * 4, R * 3); c.fillStyle = '#8a4630'; c.fillRect(-R * 2, 0, R * 4, R * 3);
    c.strokeStyle = '#fff6e4'; c.lineWidth = 2; c.beginPath(); c.moveTo(-R * 2, 0); c.lineTo(R * 2, 0); c.stroke();
    c.strokeStyle = 'rgba(255,246,228,0.75)'; c.lineWidth = 1.6;
    [-0.35, -0.7, 0.35, 0.7].forEach(function (p) { c.beginPath(); c.moveTo(-R * 0.22, p * R); c.lineTo(R * 0.22, p * R); c.stroke(); });
    c.restore();
    c.strokeStyle = AM; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(gx[1] - R * 0.62, gy); c.lineTo(gx[1] - R * 0.2, gy); c.moveTo(gx[1] + R * 0.2, gy); c.lineTo(gx[1] + R * 0.62, gy); c.stroke();
    c.fillStyle = AM; c.beginPath(); c.arc(gx[1], gy, 4, 0, TAU); c.fill(); c.restore();
    c.strokeStyle = 'rgba(255,207,138,0.9)'; c.lineWidth = 3; c.beginPath(); c.arc(gx[1], gy, R, 0, TAU); c.stroke();
    cap(gx[1], gy, R, EW.t('hud.att'), (fl.pitch >= 0 ? '+' : '') + Math.round(fl.pitch * 57.3) + '°');
    dial(2, EW.t('hud.alt'), Math.round(fl.altFt()) + ' FT', (fl.altFt() % 1000) / 1000, true);
    dial(3, 'V/S', (fl.vsFpm() >= 0 ? '+' : '') + Math.round(fl.vsFpm()) + ' FPM', (EW.clamp(fl.vsFpm(), -1500, 1500) + 1500) / 3000, true);
    dial(4, EW.t('hud.rpm'), Math.round(fl.rpm * 100) + '% · ' + Math.round(fl.temp * 100) + '°C', fl.rpm, true);
    dial(5, EW.t('hud.fuel'), Math.round(fl.fuelFrac() * 100) + '%', fl.fuelFrac(), true);
    for (i = 24; i < W; i += 88) { c.fillStyle = 'rgba(255,220,170,0.28)'; c.beginPath(); c.arc(i, H - 12, 2.6, 0, TAU); c.fill(); }
    c.restore();
  }

  EW.HUD = {
    draw: function (c, Wc, Hc, d, g) {
      var k = (Hc / d) / 720, W = Wc / d / k, H = 720, i;
      c.setTransform(k * d, 0, 0, k * d, 0, 0); c.clearRect(0, 0, W, H);
      if (!g || !g.fl || !g.sortie) return;
      var fl = g.fl, hs = g.hudScale || 1, ck = g.camMode === 'cockpit', ph = g.camMode === 'photo';
      c.lineCap = 'round'; c.lineJoin = 'round';
      if (ck) { cockpit(c, W, H, g); topBar(c, W, g); ribbon(c, W, g); rivalBar(c, g); guidance(c, W, g); markers(c, W, H, g); warnings(c, W, H, g); radioMsg(c, W, g); return; }
      topBar(c, W, g);
      if (ph) { warnings(c, W, H, g); return; }
      c.save();
      if (hs !== 1) { c.translate(W / 2, H / 2); c.scale(hs, hs); c.translate(-W / 2, -H / 2); }
      ribbon(c, W, g); tape(c, W, g, 0); tape(c, W, g, 1); horizon(c, 88, 596, 54, fl); lamps(c, g); rivalBar(c, g);
      if (g.bigMap) map(c, W / 2 - 300, 118, 600, 572, g, true);
      else { map(c, W - 186, H - 182, 168, 170, g, false); txt(c, EW.t('hud.map'), W - 178, H - 168, fnt(800, 9), 'rgba(255,207,138,0.75)'); }
      c.restore();
      guidance(c, W, g); markers(c, W, H, g); warnings(c, W, H, g); radioMsg(c, W, g);
    }
  };
})();
