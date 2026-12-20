/* ==========================================================================
   EMBERWING — main.js
   Game controller: screens & modes, keyboard/mouse input, fixed-step flight
   simulation, chase / cockpit / photo cameras, title hero staging, the five
   ?shot= staging setups (title, hangar, flight, landing, debrief) and the built-in
   ?test=enter self-test that presses Enter and holds only ArrowUp.
   ========================================================================== */
(function () {
  'use strict';
  var EW = window.EW, W = EW.World, PI = Math.PI;
  var ERRORS = [];
  window.addEventListener('error', function (e) { ERRORS.push(String((e && e.message) || 'error')); });
  window.onerror = function (m) { ERRORS.push(String(m)); };
  var _cerr = console.error;
  console.error = function () { try { ERRORS.push(Array.prototype.join.call(arguments, ' ')); } catch (e) { /* ignore */ } _cerr.apply(console, arguments); };

  var Q = new URLSearchParams(window.location.search || '');
  var canvas = document.getElementById('game'), hudCanvas = document.getElementById('hud');
  var R = new EW.Renderer(canvas); EW.renderer = R;
  var keys = {};
  var mouse = { dragging: false, lx: 0, ly: 0, ox: 0, oy: 0 };
  var rig = { x: 0, y: 0, z: 0, cyaw: 0, cpitch: 0, croll: 0, ready: false, photoAng: 2.4, photoEl: 0.24, photoDist: 21 };
  var app = (EW.app = {
    mode: 'title', flight: null, sortie: null, rival: null, hero: null, time: 0, lastFrame: 0, acc: 0,
    photo: false, staged: false, finishing: false, finishTimer: 0, shake: 0, flash: 0, curIdx: 0,
    hud: { camMode: 'chase', bigMap: false }, shot: Q.get('shot'), test: Q.get('test')
  });

  function syncHud() { hudCanvas.width = R.canvas.width; hudCanvas.height = R.canvas.height; }
  function clearHud() { var c = hudCanvas.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, hudCanvas.width, hudCanvas.height); }
  function clearKeys() { for (var k in keys) keys[k] = false; }

  /* ======================================================================
     TITLE HERO STAGE — seaplane idling at the Ember Falls dock
     ====================================================================== */
  function makeHero() {
    return {
      plane: {
        x: 133.5, y: 0.05, z: 151.5, yaw: -0.40, pitch: 0.012, roll: 0.0, v: 0, throttle: 0.16, rpm: 0.44,
        onWater: true, airborne: false, hasTakenOff: false, propPhase: 0, rollCmd: 0.0, pitchCmd: 0.0, yawCmd: 0.0,
        stalled: false, stallSeverity: 0, damage: 4, temp: 0.4, fuel: 40, fuelMax: 60, flaps: 0, inThermal: false, engOffLift: 0
      }
    };
  }
  function heroCam(t) {
    var yaw = 196 * PI / 180 + Math.sin(t * 0.19) * 0.014;
    var fx = Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = Math.sin(yaw);
    var p = app.hero.plane, dist = 15.4, side = 4.7, up = 4.25;
    return {
      x: p.x - fx * dist - rx * side + Math.sin(t * 0.31) * 0.12, y: up + Math.sin(t * 0.8) * 0.07,
      z: p.z - fz * dist - rz * side, yaw: yaw, pitch: -0.052 + Math.sin(t * 0.37) * 0.004, roll: Math.sin(t * 0.43) * 0.004, fov: 55
    };
  }
  function enterTitle() {
    app.mode = 'title'; app.flight = null; app.sortie = null; app.rival = null; app.photo = false;
    app.finishing = false; app.staged = false; app.shake = 0; app.hud.camMode = 'chase'; app.hud.bigMap = false;
    app.hero = makeHero();
    rig.ready = false; mouse.ox = 0; mouse.oy = 0;
    R.wake.length = 0; R.trail.length = 0; R.parts.forEach(function (p) { p.a = false; });
    EW.UI.show('title');
    clearHud();
  }

  /* ======================================================================
     STARTING A SORTIE
     ====================================================================== */
  app.startContract = function (idx, opts) {
    idx = EW.clamp(idx | 0, 0, 11);
    opts = opts || {};
    if (!EW.Save.isUnlocked(idx)) { EW.UI.toast(EW.t('board.locked', { n: 3 }), 'bad'); return; }
    var c = EW.Contracts[idx];
    EW.Save.d.selected = idx; EW.Save.save();
    clearKeys();
    EW.Audio.init(); EW.Audio.resume();
    app.curIdx = idx; app.mode = 'flight'; app.photo = false; app.staged = false; app.finishing = false;
    app.hud.camMode = 'chase'; app.hud.bigMap = false; app.flash = 0; app.shake = 0;
    var mods = EW.Save.mods(c.cargo);
    app.flight = new EW.Flight(mods);
    app.sortie = new EW.Sortie(c, { daily: !!opts.daily });
    app.flight.reset(app.sortie.spawn());
    app.sortie.planeHdg = app.flight.headingDeg;
    app.rival = app.sortie.rival;
    rig.ready = false; rig.cyaw = undefined; rig.cpitch = undefined; rig.croll = 0; mouse.ox = 0; mouse.oy = 0;
    R.wake.length = 0; R.trail.length = 0; R.parts.forEach(function (p) { p.a = false; });
    EW.UI.show(null);
    if (EW.Save.d.damage > 45) EW.UI.toast(EW.t('hangar.dmgTxt', { d: Math.round(EW.Save.d.damage) }), 'bad');
  };
  app.startSelected = function () {
    var sel = EW.Save.d.selected | 0;
    if (!EW.Save.isUnlocked(sel)) { EW.UI.toast(EW.t('board.locked', { n: 3 }), 'bad'); return; }
    app.startContract(sel);
  };
  app.startDaily = function () {
    var di = EW.dailyInfo();
    if (di.done) { EW.UI.toast(EW.t('daily.doneToast'), ''); return; }
    app.startContract(di.idx, { daily: true });
  };
  app.selectContract = function (idx) {
    idx = EW.clamp(idx | 0, 0, 11);
    if (app.mode !== 'board' && !EW.Save.isUnlocked(idx)) return;
    EW.Save.d.selected = idx; EW.Save.save(); EW.UI.refresh(); EW.Audio.event('click');
  };
  app.openScreen = function (name) {
    if (name === 'title') { enterTitle(); return; }
    if (name === 'board') { app.mode = 'board'; EW.UI.show('board'); EW.Audio.event('click'); }
    else if (name === 'hangar') { app.mode = 'hangar'; EW.UI.show('hangar'); EW.Audio.event('click'); }
    else if (name === 'logbook') { app.mode = 'logbook'; EW.UI.show('logbook'); EW.Audio.event('click'); }
    else if (name === 'settings') { app.mode = 'settings'; EW.UI.show('settings'); EW.Audio.event('click'); }
  };
  app.resume = function () {
    if (app.photo) { app.photo = false; mouse.ox = 0; mouse.oy = 0; EW.UI.show(null); return; }
    if (app.mode === 'paused') { app.mode = 'flight'; EW.UI.show(null); clearKeys(); }
  };
  app.restart = function () { app.startContract(app.curIdx | 0); };
  app.photoFromPause = function () {
    if (app.mode !== 'paused') return;
    app.mode = 'flight'; app.photo = true; rig.photoAng = app.flight.yaw + 2.35; rig.photoEl = 0.24; rig.photoDist = 21;
    mouse.ox = 0; mouse.oy = 0; EW.UI.show(null); clearKeys();
    app.capturePhoto();
  };
  app.capturePhoto = function () {
    var so = app.sortie, fl = app.flight;
    if (!so || !fl || app.staged || app.mode !== 'flight') return;
    var m = so.captureMoment(fl);
    if (!m) return;
    R.burst(fl.x, fl.y + 3, fl.z, 'gold', 30, 7, 1.5, 1.0, 1.1);
    EW.Audio.event('photo'); drainToasts();
  };
  app.quitToTitle = function () { clearKeys(); enterTitle(); };
  app.applySettings = function () {
    var s = EW.Save.d.settings;
    EW.setLang(s.lang || 'en');
    EW.Audio.setVolume(typeof s.volume === 'number' ? s.volume : 0.7);
    EW.Audio.setMuted(!!s.mute);
  };
  app.setSetting = function (k, v) {
    EW.Save.d.settings[k] = v; EW.Save.save();
    if (k === 'lang') EW.setLang(v);
    app.applySettings();
    if (['title', 'board', 'hangar', 'logbook', 'settings', 'paused', 'debrief'].indexOf(app.mode) >= 0) EW.UI.refresh();
  };
  app.toggleLang = function () { app.setSetting('lang', EW.lang === 'zh' ? 'en' : 'zh'); };

  /* ======================================================================
     SIMULATION STEP
     ====================================================================== */
  function simStep(dt) {
    var fl = app.flight, so = app.sortie;
    if (!fl || !so || so.status === 'done') return;
    var inp = {
      up: !!(keys.ArrowUp || keys.KeyW), down: !!(keys.ArrowDown || keys.KeyS),
      left: !!(keys.ArrowLeft || keys.KeyA), right: !!(keys.ArrowRight || keys.KeyD),
      q: !!keys.KeyQ, e: !!keys.KeyE, shift: !!(keys.ShiftLeft || keys.ShiftRight), ctrl: !!(keys.ControlLeft || keys.ControlRight),
      brake: !!keys.KeyB, airbrake: !!keys.Space
    };
    var env = so.environment(app.time);
    fl.step(inp, dt, env);
    var evts = fl.drainEvents(), i;
    for (i = 0; i < evts.length; i++) {
      var type = evts[i][0], data = evts[i][1];
      if (type === 'touchdown') {
        R.onTouchdown(data.x, data.z, 0.7 + data.sink * 0.5);
        app.shake = Math.max(app.shake, 0.3 + data.sink * 0.1);
        EW.Audio.event('splash');
      } else if (type === 'crash') {
        R.onTouchdown(fl.x, fl.z, 2.4);
        R.burst(fl.x, Math.max(2, fl.y + 2), fl.z, 'amber', 34, 8, 3, 1.1, 1.3);
        R.burst(fl.x, Math.max(2, fl.y + 2), fl.z, 'smoke', 12, 4, 2, 1.4, 1.9);
        app.shake = 1.7; EW.Audio.event('crash');
      } else if (type === 'liftoff') {
        app.shake = Math.max(app.shake, 0.12);
      }
    }
    so.planeHdg = fl.headingDeg;
    var prevHits = so.hits;
    so.update(fl, dt, evts);
    // world bursts for gates we just hit
    if (so.hits > prevHits) {
      for (i = 0; i < so.gates.length; i++) {
        var g = so.gates[i];
        if (g.result === 'hit' && !g._fx) {
          g._fx = true;
          var spr = g.type === 'mail' || g.type === 'thermal' ? 'teal' : g.type === 'photo' ? 'gold' : 'amber';
          R.burst(g.x, g.y, g.z, spr, 30, 9, 1.5, 0.9, 1.0);
        }
      }
    }
    // festival bonus ring sparkle
    if (so.bonusRings) for (i = 0; i < so.bonusRings.length; i++) {
      var brg = so.bonusRings[i];
      if (brg.taken && !brg._fx) { brg._fx = true; R.burst(brg.x, brg.y, brg.z, 'gold', 34, 9, 1.5, 1.0, 1.1); }
    }
    // toasts + audio from the sortie queue
    while (so.toasts.length) {
      var tt = so.toasts.shift(), msg = EW.t(tt.key, tt.vars);
      var kind = tt.kind === 'bad' ? 'bad' : tt.kind === 'good' ? 'good' : tt.kind === 'ach' ? 'ach' : '';
      if (app.mode === 'flight' && !app.staged) EW.UI.toast(msg, kind);
      switch (tt.key) {
        case 'ev.ring': EW.Audio.event('ring'); break;
        case 'ev.ringMiss': EW.Audio.event('miss'); break;
        case 'ev.mail': EW.Audio.event('mail'); break;
        case 'ev.mailMiss': EW.Audio.event('miss'); break;
        case 'ev.thermal': EW.Audio.event('thermal'); break;
        case 'ev.photo': EW.Audio.event('photo'); break;
        case 'ev.festivalRing': EW.Audio.event('ring'); break;
        case 'ach.toast': EW.Audio.event('ach'); break;
        case 'ev.fuelLow': EW.Audio.event('warn'); break;
        case 'ev.rivalFinish': EW.Audio.event('warn'); break;
        case 'ev.squallWarn': case 'ev.squall': EW.Audio.event('warn'); break;
        case 'ev.squallClear': EW.Audio.event('click'); break;
        case 'ev.photoBonus': EW.Audio.event('photo'); break;
        case 'ev.nightReturn': EW.Audio.event('warn'); break;
        default: if (tt.key.indexOf('taunt.') === 0) EW.Audio.event('click'); break;
      }
    }
    if (so.status === 'done' && !app.finishing && app.mode === 'flight') {
      app.finishing = true; app.finishTimer = 0.85; clearKeys();
    }
  }
  function finishSortie() {
    var so = app.sortie, rep = so && so.report;
    if (!rep) { enterTitle(); return; }
    EW.Save.complete(so.c, rep);
    rep.logEntry = EW.Save.d.log && EW.Save.d.log[0] ? EW.Save.d.log[0] : null;
    rep.next = EW.Save.nextContracts(so.c.id, 2);
    app.finishing = false; app.mode = 'debrief'; app.photo = false; app.staged = false;
    clearKeys();
    EW.UI.show('debrief', rep);
    EW.Audio.event(rep.ok ? 'fanfare' : 'click');
  }

  /* ======================================================================
     CAMERAS
     ====================================================================== */
  function computeCam(dt) {
    var fl = app.flight, b = R.basis;
    if (app.photo) {
      if (!mouse.dragging) rig.photoAng += dt * 0.11;
      var ang = rig.photoAng, el = rig.photoEl, dist = rig.photoDist;
      var tx = fl.x + Math.sin(ang) * Math.cos(el) * dist, ty = fl.y + 3.2 + Math.sin(el) * dist, tz = fl.z + Math.cos(ang) * Math.cos(el) * dist;
      ty = Math.max(ty, W.isWater(tx, tz) ? 1.3 : W.terrainHeight(tx, tz) + 1.5);
      var dx = fl.x - tx, dy = (fl.y + 3.1) - ty, dz = fl.z - tz, len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      return { x: tx, y: ty, z: tz, yaw: Math.atan2(dx, -dz), pitch: Math.asin(EW.clamp(dy / len, -1, 1)), roll: 0, fov: 50 };
    }
    var so = app.sortie, tb = so ? so.turbulence : 0;
    app.shake *= Math.exp(-dt * 3.1);
    var shBase = (tb * 0.28 + (fl.stallSeverity || 0) * 1.1) * 0.0055 + app.shake * 0.024;
    var shx = (Math.sin(app.time * 23.1) + 0.5 * Math.sin(app.time * 41.3 + 0.7)) * shBase;
    var shy = (Math.sin(app.time * 29.3 + 1.2) + 0.5 * Math.sin(app.time * 47.1)) * shBase;
    var shr = Math.sin(app.time * 19.7 + 0.4) * shBase * 0.9;
    if (app.hud.camMode === 'cockpit') {
      var p = R.localToWorld(fl, 0, 4.66, 2.25);
      if (!mouse.dragging) { mouse.ox *= Math.exp(-dt * 1.2); mouse.oy *= Math.exp(-dt * 1.2); }
      return {
        x: p[0], y: p[1], z: p[2], yaw: fl.yaw + mouse.ox * 0.7 + shx, pitch: fl.pitch * 0.9 - 0.02 + mouse.oy * 0.5 + shy,
        roll: fl.roll + shr, fov: 70
      };
    }
    // chase camera: behind, above and slightly left of the plane for a 3/4 hero view
    if (!rig.ready) {
      var f0x = Math.sin(fl.yaw), f0z = -Math.cos(fl.yaw), r0x = Math.cos(fl.yaw), r0z = Math.sin(fl.yaw);
      rig.x = fl.x - f0x * 16.4 - r0x * 3.9; rig.y = fl.y + 5.35; rig.z = fl.z - f0z * 16.4 - r0z * 3.9;
      rig.cyaw = undefined; rig.cpitch = undefined; rig.croll = 0; rig.ready = true;
    }
    if (!mouse.dragging) { mouse.ox *= Math.exp(-dt * 1.0); mouse.oy *= Math.exp(-dt * 1.0); }
    var yaw = fl.yaw;
    var fx = Math.sin(yaw), fz = -Math.cos(yaw), rxv = Math.cos(yaw), rzv = Math.sin(yaw);
    var ddx = fl.x - fx * 16.4 - rxv * 3.9, ddz = fl.z - fz * 16.4 - rzv * 3.9, ddy = fl.y + 5.35 + (fl.onWater ? 0 : Math.min(3, fl.v * 0.02));
    var kp = 1 - Math.exp(-dt * 8.5);
    rig.x += (ddx - rig.x) * kp; rig.y += (ddy - rig.y) * kp; rig.z += (ddz - rig.z) * kp;
    var minY = (W.isWater(rig.x, rig.z) ? 1.25 : W.terrainHeight(rig.x, rig.z) + 1.5);
    if (rig.y < minY) rig.y = minY;
    var lyaw = fl.yaw + mouse.ox;
    var lx = fl.x + Math.sin(lyaw) * 12.0 + rxv * 1.4, lz = fl.z - Math.cos(lyaw) * 12.0 + rzv * 1.4, ly = fl.y + 3.5 + mouse.oy * 7;
    var vx = lx - rig.x, vy = ly - rig.y, vz = lz - rig.z, vlen = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
    var cyaw = Math.atan2(vx, -vz), cpitch = Math.asin(EW.clamp(vy / vlen, -1, 1));
    var ks = 1 - Math.exp(-dt * 7.5);
    rig.cyaw = rig.cyaw === undefined ? cyaw : rig.cyaw + EW.angDiff(cyaw, rig.cyaw) * ks;
    rig.cpitch = rig.cpitch === undefined ? cpitch : rig.cpitch + (cpitch - rig.cpitch) * ks;
    rig.croll += (fl.roll * 0.33 - rig.croll) * (1 - Math.exp(-dt * 5));
    return { x: rig.x + shx * 4, y: rig.y + shy * 4, z: rig.z, yaw: rig.cyaw + shx, pitch: rig.cpitch + shy, roll: rig.croll + shr, fov: 62 };
  }

  /* ======================================================================
     RENDER ONE FRAME
     ====================================================================== */
  function renderNow(dt) {
    var d = EW.Save.d, pal = EW.PALETTES[d.livery] || EW.PALETTES.sunset;
    if ((app.mode === 'flight' || app.mode === 'paused') && app.flight && app.sortie) {
      var cam = computeCam(dt);
      var wx = app.sortie.currentWeather ? app.sortie.currentWeather() : app.sortie.weather;
      R.render({
        mode: 'flight', cam: cam, plane: app.flight, rival: app.rival, sortie: app.sortie, time: app.time, dt: dt,
        weather: wx, palette: pal, camMode: app.hud.camMode, flash: app.flash, festival: !!app.sortie.festival
      });
      EW.HUD.draw(hudCanvas.getContext('2d'), hudCanvas.width, hudCanvas.height, R.dpr, {
        fl: app.flight, sortie: app.sortie, R: R, time: app.time, camMode: app.hud.camMode, bigMap: app.hud.bigMap,
        hudScale: d.settings.hudScale, weather: wx, photo: app.photo
      });
    } else {
      var hp = app.hero ? app.hero.plane : null;
      if (!hp) return;
      // gentle idle bob and slow prop rotation keep the cover alive
      hp.propPhase += dt * (1.6 + hp.rpm * 46);
      hp.y = 0.05 + Math.sin(app.time * 1.25) * 0.055;
      hp.roll = 0.014 * Math.sin(app.time * 0.95);
      hp.pitch = 0.012 + 0.008 * Math.sin(app.time * 0.8 + 0.6);
      hp.rpm = 0.42 + 0.04 * Math.sin(app.time * 2.1);
      R.render({
        mode: 'title', cam: heroCam(app.time), plane: hp, rival: null, sortie: null, time: app.time, dt: dt,
        weather: EW.WEATHER.golden, palette: pal, camMode: 'title', hero: { noProp: false }, festival: EW.isFestivalDay()
      });
      clearHud();
    }
    app.flash *= Math.exp(-dt * 7);
  }

  /* ======================================================================
     MAIN LOOP
     ====================================================================== */
  function loop(ts) {
    window.requestAnimationFrame(loop);
    var now = ts / 1000, dt = app.lastFrame ? Math.min(0.05, now - app.lastFrame) : 1 / 60;
    app.lastFrame = now;
    app.time += dt;
    if ((app.mode === 'flight' || app.mode === 'paused') && app.flight && app.sortie) {
      if (app.mode === 'flight' && !app.photo && !app.staged && app.sortie.status !== 'done' && !app.finishing) {
        app.acc += dt; var steps = 0;
        while (app.acc >= 1 / 60 && steps < 4) { simStep(1 / 60); app.acc -= 1 / 60; steps++; }
        if (app.acc > 0.2) app.acc = 0;
      }
      if (app.finishing) { app.finishTimer -= dt; if (app.finishTimer <= 0) finishSortie(); }
      EW.Audio.update(app.mode === 'flight' && !app.photo ? app.flight : null, dt);
    } else if (app.mode === 'title' || app.mode === 'board' || app.mode === 'hangar' || app.mode === 'logbook' || app.mode === 'settings') {
      EW.Audio.update(null, dt);
    }
    try { renderNow(dt); } catch (err) { ERRORS.push('render: ' + (err && err.message ? err.message : err)); }
  }

  /* ======================================================================
     INPUT
     ====================================================================== */
  function selectStep(dir) {
    var i = EW.Save.d.selected | 0, k;
    for (k = 0; k < 12; k++) {
      i = (i + dir + 12) % 12;
      if (app.mode === 'board' || EW.Save.isUnlocked(i)) { app.selectContract(i); break; }
    }
  }
  function onKeyDown(e) {
    var c = e.code || '';
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].indexOf(c) >= 0) { try { e.preventDefault(); } catch (er) { /* ignore */ } }
    if (e.repeat) { keys[c] = true; return; }
    keys[c] = true;
    if (c === 'KeyL') { app.toggleLang(); return; }
    var m = app.mode, rep;
    if (m === 'title') {
      if (c === 'Enter' || c === 'NumpadEnter') app.startSelected();
      else if (c === 'Tab') app.openScreen('board');
      else if (c === 'KeyH') app.openScreen('hangar');
      else if (c === 'KeyJ') app.openScreen('logbook');
      else if (c === 'KeyO') app.openScreen('settings');
      else if (c === 'ArrowUp') selectStep(-1);
      else if (c === 'ArrowDown') selectStep(1);
    } else if (m === 'board') {
      if (c === 'Enter' || c === 'NumpadEnter') app.startSelected();
      else if (c === 'Escape' || c === 'Tab') app.openScreen('title');
      else if (c === 'ArrowUp') selectStep(-1);
      else if (c === 'ArrowDown') selectStep(1);
    } else if (m === 'hangar' || m === 'logbook' || m === 'settings') {
      if (c === 'Escape' || c === 'Enter') app.openScreen('title');
    } else if (m === 'debrief') {
      rep = EW.UI.report;
      if (c === 'Enter' || c === 'NumpadEnter') { if (rep && rep.next && rep.next.length) app.startContract(rep.next[0] - 1); else app.openScreen('board'); }
      else if (c === 'Escape') app.openScreen('board');
      else if (c === 'KeyH') app.openScreen('hangar');
      else if (c === 'KeyR' && rep) app.startContract(rep.contractId - 1);
    } else if (m === 'paused') {
      if (c === 'Escape') app.resume();
      else if (c === 'KeyR') app.restart();
      else if (c === 'KeyP') app.photoFromPause();
    } else if (m === 'flight') {
      if (app.photo) {
        if (c === 'KeyP' || c === 'Escape') { app.photo = false; mouse.ox = 0; mouse.oy = 0; }
      } else if (c === 'Escape') {
        app.mode = 'paused'; EW.UI.show('paused'); clearKeys(); EW.Audio.update(null, 0.016);
      } else if (c === 'KeyP') {
        app.photo = true; rig.photoAng = app.flight.yaw + 2.35; rig.photoEl = 0.24; rig.photoDist = 21; mouse.ox = 0; mouse.oy = 0;
        app.capturePhoto();
      } else if (c === 'KeyC') {
        app.hud.camMode = app.hud.camMode === 'chase' ? 'cockpit' : 'chase'; mouse.ox = 0; mouse.oy = 0; EW.Audio.event('click');
      } else if (c === 'KeyM') {
        app.hud.bigMap = !app.hud.bigMap; EW.Audio.event('click');
      } else if (c === 'KeyF') {
        if (app.flight) { app.flight.cycleFlaps(); EW.Audio.event('flap'); }
      } else if (c === 'KeyG') {
        if (app.sortie && app.flight && app.mode === 'flight' && !app.staged) { app.sortie.dropMail(app.flight); drainToasts(); }
      }
    }
  }
  function drainToasts() {
    var so = app.sortie; if (!so) return;
    while (so.toasts.length) {
      var tt = so.toasts.shift();
      EW.UI.toast(EW.t(tt.key, tt.vars), tt.kind === 'bad' ? 'bad' : tt.kind === 'good' ? 'good' : tt.kind === 'ach' ? 'ach' : '');
      if (tt.key === 'ev.mail') EW.Audio.event('mail'); else if (tt.key === 'ev.mailMiss') EW.Audio.event('miss');
      else if (tt.key === 'ev.photoBonus') EW.Audio.event('photo'); else if (tt.key === 'ev.festivalRing') EW.Audio.event('ring');
      else if (tt.key === 'ach.toast') EW.Audio.event('ach');
    }
  }
  function onKeyUp(e) { keys[e.code || ''] = false; }
  function setupInput() {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    window.addEventListener('mousedown', function (e) {
      if (app.mode === 'flight' && e.target && (e.target.id === 'game' || e.target.id === 'hud')) {
        mouse.dragging = true; mouse.lx = e.clientX; mouse.ly = e.clientY;
      }
    });
    window.addEventListener('mousemove', function (e) {
      if (!mouse.dragging) return;
      var dx = e.clientX - mouse.lx, dy = e.clientY - mouse.ly; mouse.lx = e.clientX; mouse.ly = e.clientY;
      if (app.photo) { rig.photoAng -= dx * 0.006; rig.photoEl = EW.clamp(rig.photoEl + dy * 0.005, 0.04, 1.25); }
      else { mouse.ox = EW.clamp(mouse.ox - dx * 0.004, -1.3, 1.3); mouse.oy = EW.clamp(mouse.oy - dy * 0.004, -0.5, 0.6); }
    });
    window.addEventListener('mouseup', function () { mouse.dragging = false; });
    window.addEventListener('resize', function () { R.resize(); syncHud(); EW.UI.fit(); });
  }

  /* ======================================================================
     STAGED SHOTS & DEMO SAVE
     ====================================================================== */
  function demoSave() {
    var d = EW.Save.d;
    d.money = 1735; d.totalFlights = 6; d.damage = 6; d.selected = 0; d.fuelLoad = 0.75;
    d.completed = {
      3: { pay: 560, grade: 'B', time: 38.2 }, 4: { pay: 690, grade: 'A', time: 44.7 },
      5: { pay: 710, grade: 'A', time: 61.4 }, 8: { pay: 1020, grade: 'B', time: 88.9 }
    };
    d.refits = { tanks: 0, engine: 0, floats: 0, lamps: 1, vario: 0 };
    d.upgrades = { engine: 1, floats: 2, paint: 1 }; d.achievements = {};
    d.livery = 'sunset'; d.liveries = ['sunset', 'crimson'];
    d.feats = { first: true, streak: true, dust: true };
  }
  function clearFx() { R.wake.length = 0; R.trail.length = 0; R.parts.forEach(function (p) { p.a = false; }); R._wakeT = 0; R._exT = 0; R._spT = 0; R._mistT = 0; R._trT = 0; }
  function stageGate(so, type, z, off, y, Rr, result) {
    var s = W.riverSlope(z), nl = Math.sqrt(1 + s * s), nx = s / nl, nz = 1 / nl;
    var g = {
      i: so.gates.length, type: type, x: W.riverX(z) + off, y: y, z: z, nx: nx, nz: nz, ux: nz, uz: -nx,
      R: Rr || 12, capR: (Rr || 12) * 1.28 * (1 + 0.2 * EW.Save.d.refits.lamps), result: result || null, resolved: !!result,
      dropped: false, prevS: -1e9, quality: 0, bonus: 0
    };
    so.gates.push(g); return g;
  }

  function setupShotFlight() {
    demoSave(); EW.setLang(EW.Save.d.settings.lang);
    var c = EW.contract(6);
    app.curIdx = 5; app.mode = 'flight'; app.photo = false; app.staged = true; app.finishing = false;
    app.hud.camMode = 'chase'; app.hud.bigMap = false; app.flash = 0; app.shake = 0;
    var so = new EW.Sortie(c, { difficulty: 'standard' });
    so.gates = [];
    stageGate(so, 'rings', -492, -7, 22, 12, 'hit'); stageGate(so, 'rings', -404, 4, 30, 12, 'hit');
    stageGate(so, 'rings', -208, 8, 27, 12, null); stageGate(so, 'rings', -80, -7, 22, 12, null);
    stageGate(so, 'rings', 52, 3, 29, 12, null);
    so.totalGates = 5; so.gateIdx = 2; so.phase = 'gates'; so.hits = 2; so.missed = 0; so.streak = 2; so.maxStreak = 2; so.mult = 1.2;
    so.timer = 41.3; so.status = 'flying'; so.bonusCash = 0; so.earlyLanding = false;
    so.festival = true; so.radio = EW.radioChapterFor(6); so.radioLine = { key: so.radio.lines[0], n: 1, total: 3, t: 7.5 };
    so.bonusRings = [
      { i: 0, type: 'festival', _bonus: true, x: W.riverX(-176) - 7, y: 24, z: -176, ux: 1, uz: 0, R: 10.5, capR: 12.5, taken: false, bonus: 90 },
      { i: 1, type: 'festival', _bonus: true, x: W.riverX(-42) + 9, y: 31, z: -42, ux: 1, uz: 0, R: 10.5, capR: 12.5, taken: false, bonus: 90 }
    ];
    so._buildRival({ rivalSpeed: 33 });
    var fl = new EW.Flight(EW.Save.mods(0.1));
    var pz = -352, px = W.riverX(pz) + 21;
    fl.reset({ x: px, y: 26, z: pz, yaw: 0, v: 41, air: true, throttle: 0.82, flaps: 0 });
    var g0 = so.gates[2];
    fl.yaw = EW.yawTo(g0.x - px, g0.z - pz) + 0.14;
    fl.pitch = 0.04; fl.roll = 0.03; fl.rpm = 0.86; fl.fuel = 42; fl.temp = 0.56; fl.damage = 4;
    fl.hasTakenOff = true; fl.airborne = true; fl.onWater = false; fl.propPhase = 1.4;
    fl.headingDeg = ((fl.yaw * 180 / PI) % 360 + 360) % 360;
    // VESPER about 70 m ahead on the route
    var r = so.rival, targetZ = pz - 72, best = 0, bd = 1e9, d;
    for (d = 0; d <= r.route.total; d += 1.5) {
      var smp = so._routeSample(d); if (smp.z > pz - 8) continue;
      var dd = Math.abs(smp.z - targetZ); if (dd < bd) { bd = dd; best = d; }
    }
    r.dist = best; var sm2 = so._routeSample(best);
    r.x = sm2.x + 5.0; r.z = sm2.z + 2; r.y = sm2.y + 2.2; r.yaw = sm2.yaw - 0.05; r.pitch = 0.035; r.roll = -0.44;
    r.v = 37; r.rpm = 0.9; r.propPhase = 2.1; r.pitchCmd = 0.1; r.rollCmd = -0.4; r.yawCmd = 0.1; r.finished = false;
    r.playerProg = so._playerProgress(fl); r.gap = r.dist - r.playerProg;
    so.planeHdg = fl.headingDeg;
    so.daily = true; so.tauntKey = 'taunt.ahead'; so.tauntT = 9; so.squallWarn = true; so.squallT = 2.4;
    app.flight = fl; app.sortie = so; app.rival = r;
    rig.ready = false; rig.cyaw = undefined; rig.cpitch = undefined; rig.croll = 0; clearFx(); keys = {};
    R.seedTrail(fl);
    EW.UI.show(null);
    EW.UI.toast(EW.t('ach.toast', { name: EW.t('ach.festival') }), 'ach');
  }

  function setupShotLanding() {
    demoSave(); EW.setLang(EW.Save.d.settings.lang);
    var c = EW.contract(12);
    app.curIdx = 11; app.mode = 'flight'; app.photo = false; app.staged = true; app.finishing = false;
    app.hud.camMode = 'chase'; app.hud.bigMap = false; app.flash = 0; app.shake = 0;
    var so = new EW.Sortie(c, { difficulty: 'standard' });
    for (var i = 0; i < so.gates.length; i++) { so.gates[i].resolved = true; so.gates[i].result = 'hit'; }
    so.totalGates = so.gates.length; so.gateIdx = so.totalGates; so.phase = 'landing'; so.hits = so.totalGates;
    so.streak = so.totalGates; so.maxStreak = so.totalGates; so.mult = 1 + Math.min(so.maxStreak, 6) * 0.1;
    so.timer = 86.4; so.status = 'flying'; so.bonusCash = 90; so.festival = false; so.bonusRings = [];
    so.radioLine = { key: so.radio.lines[2], n: 3, total: 3, t: 7.5 };
    var fl = new EW.Flight(EW.Save.mods(0.2));
    var L = so.endDock.lane, pz = L.aimZ - 70, px = W.riverX(pz) + 0.9, ideal = Math.max(0, L.aimZ - pz) * 0.063 + 1.4;
    fl.reset({ x: px, y: ideal, z: pz, yaw: W.riverYaw(pz) + 0.012, v: 26.5, air: true, throttle: 0.28, flaps: 1 });
    fl.pitch = -0.03; fl.roll = 0.025; fl.rpm = 0.33; fl.fuel = 24; fl.temp = 0.5; fl.damage = 5;
    fl.hasTakenOff = true; fl.airborne = true; fl.onWater = false; fl.propPhase = 0.7;
    fl.headingDeg = ((fl.yaw * 180 / PI) % 360 + 360) % 360;
    so.planeHdg = fl.headingDeg;
    app.flight = fl; app.sortie = so; app.rival = null;
    rig.ready = false; rig.cyaw = undefined; rig.cpitch = undefined; rig.croll = 0; clearFx(); keys = {};
    R.seedTrail(fl);
    EW.UI.show(null);
  }

  function setupShotHangar() {
    demoSave(); EW.setLang(EW.Save.d.settings.lang);
    app.mode = 'hangar'; app.staged = true; app.flight = null; app.sortie = null; app.rival = null;
    app.hero = makeHero();
    EW.UI.show('hangar');
    clearHud();
  }

  function setupShotDebrief() {
    demoSave(); EW.setLang(EW.Save.d.settings.lang);
    app.mode = 'debrief'; app.staged = true; app.flight = null; app.sortie = null; app.rival = null;
    app.hero = makeHero();
    var rep = EW.makeStagedReport(1);
    rep.next = EW.Save.nextContracts(1, 2);
    EW.UI.show('debrief', rep);
    clearHud();
  }

  function setupShot(name) {
    var lang = Q.get('lang');
    if (lang === 'zh' || lang === 'en') { EW.Save.d.settings.lang = lang; EW.setLang(lang); }
    if (name === 'flight') setupShotFlight();
    else if (name === 'landing') setupShotLanding();
    else if (name === 'hangar') setupShotHangar();
    else if (name === 'debrief') setupShotDebrief();
    else { demoSave(); app.hero = makeHero(); app.mode = 'title'; EW.UI.show('title'); clearHud(); }
  }

  /* ======================================================================
     SELF-TEST — ?test=enter : synthetic Enter then held ArrowUp only
     ====================================================================== */
  function fireKey(type, code, key) {
    try { window.dispatchEvent(new KeyboardEvent(type, { code: code, key: key || code, bubbles: true, cancelable: true })); } catch (e) { ERRORS.push('fireKey: ' + e); }
  }
  function runSelfTest() {
    var res = { steps: [], errors: [], pass: false };
    try {
      EW.Save.reset(); EW.setLang('en'); app.applySettings();
      enterTitle();
      res.steps.push('title:' + app.mode + ',titleShown=' + !document.getElementById('s-title').classList.contains('hidden'));
      fireKey('keydown', 'Enter', 'Enter'); fireKey('keyup', 'Enter', 'Enter');
      res.steps.push('afterEnter:' + app.mode + ',sortie=' + (app.sortie ? app.sortie.id : 0));
      if (app.mode !== 'flight' || !app.sortie || !app.flight) throw new Error('Enter did not start a flight');
      var fl = app.flight, i;
      renderNow(1 / 60);
      for (i = 0; i < 60; i++) { simStep(1 / 60); app.time += 1 / 60; }
      res.idleSpeed = +fl.v.toFixed(2);
      keys.ArrowUp = true;
      var liftoffT = null, maxAlt = 0, maxV = 0;
      for (i = 0; i < 12 * 60; i++) {
        simStep(1 / 60); app.time += 1 / 60;
        if (fl.hasTakenOff && liftoffT === null) liftoffT = (i + 1) / 60;
        if (fl.y > maxAlt) maxAlt = fl.y;
        if (fl.v > maxV) maxV = fl.v;
        if (i % 30 === 0) renderNow(1 / 60);
      }
      keys.ArrowUp = false;
      res.liftoffT = liftoffT === null ? null : +liftoffT.toFixed(2);
      res.maxAltM = +maxAlt.toFixed(2); res.maxSpeedMs = +maxV.toFixed(2); res.airborne = !!fl.airborne; res.onWater = !!fl.onWater; res.crash = fl.crash ? fl.crash.type : null;
      res.throttle = +fl.throttle.toFixed(2);
      res.steps.push('airborne=' + fl.airborne + ',liftoffT=' + res.liftoffT + ',alt=' + res.maxAltM);
      renderNow(1 / 60);
      // camera toggle
      fireKey('keydown', 'KeyC', 'c'); renderNow(1 / 60); res.cockpit = app.hud.camMode;
      fireKey('keydown', 'KeyC', 'c'); renderNow(1 / 60); res.camBack = app.hud.camMode;
      // photo mode
      fireKey('keydown', 'KeyP', 'p'); renderNow(1 / 60); res.photo = app.photo;
      fireKey('keydown', 'KeyP', 'p'); renderNow(1 / 60); res.photoOff = !app.photo;
      // big map
      fireKey('keydown', 'KeyM', 'm'); renderNow(1 / 60); res.bigMap = app.hud.bigMap;
      fireKey('keydown', 'KeyM', 'm'); renderNow(1 / 60);
      // flaps
      fireKey('keydown', 'KeyF', 'f'); res.flapsAfterF = fl.flaps;
      // pause / resume
      fireKey('keydown', 'Escape', 'Escape'); res.paused = app.mode;
      fireKey('keydown', 'Escape', 'Escape'); res.resumed = app.mode;
      // language
      var l0 = EW.lang; fireKey('keydown', 'KeyL', 'l'); res.lang1 = EW.lang; fireKey('keydown', 'KeyL', 'l'); res.lang2 = EW.lang; res.lang0 = l0;
      // UI screens
      EW.Save.d.money = 2000;
      var m0 = EW.Save.mods(0), ur = [EW.Save.buyUpgrade('engine'), EW.Save.buyUpgrade('floats'), EW.Save.buyUpgrade('paint')], m1 = EW.Save.mods(0);
      res.upgrades = { res: ur.join(','), engine: EW.Save.d.upgrades.engine, floats: EW.Save.d.upgrades.floats, paint: EW.Save.d.upgrades.paint, thrust: m1.thrust > m0.thrust, floatsOk: m1.floatsMul > m0.floatsMul, drag: m1.dragMul < m0.dragMul, tiers: EW.UPGRADE_KEYS.length * 3 };
      app.openScreen('board'); res.board = app.mode + ':' + !!document.querySelector('#s-board .c-card');
      app.openScreen('hangar'); res.hangar = app.mode + ':' + !!document.querySelector('#s-hangar .refit');
      res.hangarUpgrades = document.querySelectorAll('#s-hangar .upg').length;
      app.openScreen('logbook'); res.logbook = app.mode + ':' + !!document.querySelector('#s-logbook .lb-card');
      app.openScreen('settings'); res.settings = app.mode;
      res.daily = EW.dailyInfo().bonus;
      var fso = new EW.Sortie(EW.contract(5), { festival: true }), br0 = fso.bonusRings[0], ffl = new EW.Flight(EW.Save.mods(0));
      ffl.reset({ x: br0.x, y: br0.y - 3, z: br0.z, air: true, v: 24, throttle: 0.5 });
      fso.update(ffl, 1 / 60, []);
      res.festival = { active: fso.festival, rings: fso.bonusRings.length, collected: br0.taken, day: typeof EW.isFestivalDay() === 'boolean' };
      res.radio = { chapters: EW.RADIO.length, ch: EW.radioChapterFor(12).id, heard: app.sortie.radioIdx, line: EW.t(EW.radioChapterFor(1).lines[0]).length > 0 };
      var f12 = new EW.Sortie(EW.contract(12)); f12.phase = 'landing';
      res.nightReturn = { flag: f12.nightReturn, key: f12.currentWeather().key, night: !!(EW.WEATHER.night && EW.WEATHER.night.night) };
      res.achievements = { first: !!EW.Save.d.achievements.first_flight, count: Object.keys(EW.Save.d.achievements || {}).length, toast: EW.t('ach.toast', { name: 'X' }).indexOf('X') >= 0 };
      res.systems = { squall: typeof app.sortie.squallT === 'number', photoMoments: app.sortie.photoMoments.length, taunt: 'tauntKey' in app.sortie };
      // debrief render from staged report
      var rep = EW.makeStagedReport(1); EW.UI.show('debrief', rep);
      res.debrief = { grade: rep.grade, ok: rep.ok, totalPay: rep.totalPay, medal: rep.medal, feats: rep.feats.map(function (f) { return f.id; }), mapCanvas: !!document.getElementById('rb-map'), logbook: !!document.querySelector('#s-debrief .lb-mini'), radio: !!document.querySelector('#s-debrief .radio-mini') };
      // crash scenario check: dive into terrain via model only
      var f2 = new EW.Flight(EW.Save.mods(0)); f2.reset({ x: W.riverX(300) + 120, y: 60, z: 300, yaw: 1.2, v: 40, air: true, throttle: 0.7 });
      f2.roll = 0.9; var cr = null;
      for (i = 0; i < 600 && !cr; i++) { f2.step({ right: true, up: false, down: true }, 1 / 60, { windX: 0, windZ: 0, gustVy: 0, thermalMul: 0 }); var ev = f2.drainEvents(); if (ev.length && ev[0][0] === 'crash') cr = ev[0][1].type; }
      res.crashScenario = cr;
      res.pass = !!(res.afterEnterOk !== false && app.sortie && liftoffT !== null && liftoffT <= 10 && maxAlt > 18 && !fl.crash &&
        ERRORS.length === 0 && res.cockpit === 'cockpit' && res.camBack === 'chase' && res.photo === true && res.photoOff === true &&
        res.paused === 'paused' && res.resumed === 'flight' && res.lang1 === 'zh' && res.lang2 === 'en' && rep.grade === 'A' &&
        res.logbook === 'logbook:true' && res.daily === 1.5 && res.systems.photoMoments >= 1 &&
        res.debrief.mapCanvas && cr === 'cfit' &&
        res.upgrades.res === 'ok,ok,ok' && res.upgrades.thrust && res.upgrades.floatsOk && res.upgrades.drag && res.upgrades.tiers === 9 &&
        res.hangarUpgrades === 3 && res.festival.rings >= 2 && res.festival.collected && res.festival.day &&
        res.radio.chapters === 5 && res.radio.heard >= 1 && res.radio.line &&
        res.nightReturn.flag && res.nightReturn.key === 'night' && res.nightReturn.night &&
        res.achievements.first && res.achievements.toast &&
        res.debrief.logbook && res.debrief.radio);
    } catch (e) { ERRORS.push('EXCEPTION: ' + ((e && e.stack) || e)); res.pass = false; }
    res.errors = ERRORS.slice();
    res.title = 'TEST-' + (res.pass ? 'PASS' : 'FAIL');
    document.title = res.title;
    var out = document.getElementById('test-result'); if (out) out.textContent = JSON.stringify(res, null, 1);
    try { console.log('EMBERTEST ' + JSON.stringify(res)); } catch (e) { /* ignore */ }
  }

  /* ======================================================================
     BOOT
     ====================================================================== */
  function boot() {
    EW.Save.load();
    var lang = Q.get('lang');
    if (lang === 'zh' || lang === 'en') EW.Save.d.settings.lang = lang;
    EW.setLang(EW.Save.d.settings.lang || 'en');
    EW.UI.init(app);
    app.applySettings();
    setupInput();
    R.resize(); syncHud(); EW.UI.fit();
    if (app.test) { runSelfTest(); return; }
    if (app.shot) { setupShot(app.shot); }
    else { enterTitle(); }
    window.requestAnimationFrame(function (ts) { app.lastFrame = 0; loop(ts); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
