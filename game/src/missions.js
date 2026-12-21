/* ==========================================================================
   EMBERWING — missions.js
   Career: twelve contracts, save & progression, refits, feats, sortie logic
   (gates, mail drops, thermals, photo frames, VESPER rival, landing grade,
   streak multiplier) and the flight-recorder report builder.
   ========================================================================== */
(function () {
  'use strict';
  var EW = window.EW, W = EW.World, PI = Math.PI;

  EW.WEATHER = {
    golden: { key: 'golden', labelKey: 'wx.golden', haze: 0.10, turbulence: 0.14, rain: 0, dusk: 0, storm: 0, thermalMul: 1.0, rivalMul: 1.0 },
    haze: { key: 'haze', labelKey: 'wx.haze', haze: 0.36, turbulence: 0.45, rain: 0, dusk: 0.08, storm: 0, thermalMul: 0.85, rivalMul: 1.0 },
    dusk: { key: 'dusk', labelKey: 'wx.dusk', haze: 0.18, turbulence: 0.16, rain: 0, dusk: 1, storm: 0, thermalMul: 0.6, rivalMul: 1.0 },
    storm: { key: 'storm', labelKey: 'wx.storm', haze: 0.68, turbulence: 1.0, rain: 1, dusk: 0.22, storm: 1, thermalMul: 0.4, rivalMul: 1.04 },
    night: { key: 'night', labelKey: 'wx.night', haze: 0.14, turbulence: 0.32, rain: 0, dusk: 1, storm: 0, thermalMul: 0.45, rivalMul: 1.03, night: 1 }
  };
  EW.TYPE_KEY = { rings: 't.rings', mail: 't.mail', splash: 't.splash', thermal: 't.thermal', slalom: 't.slalom', photo: 't.photo', race: 't.race', storm: 't.storm', gp: 't.gp' };

  function riverDist(z1, z2) {
    var a = Math.min(z1, z2), b = Math.max(z1, z2), d = 0, z;
    for (z = a; z < b; z += 10) { var s = W.riverSlope(z + 5); d += Math.sqrt(1 + s * s) * 10; }
    return d;
  }
  EW.riverDist = riverDist;

  /* id, type, rings n, start dock, end dock, pay, difficulty, wind from°, wind kt, weather, cargo, rival speed */
  var DEFS = [
    [1, 'rings', 6, 1, 2, 420, 1, 120, 6, 'golden', 0.1],
    [2, 'mail', 0, 1, 4, 760, 1, 150, 8, 'golden', 0.5],
    [3, 'splash', 2, 1, 2, 480, 1, 200, 7, 'golden', 0.1],
    [4, 'thermal', 3, 1, 2, 560, 2, 90, 5, 'golden', 0, 0, 1.08],
    [5, 'slalom', 4, 1, 3, 680, 2, 160, 9, 'golden', 0.2],
    [6, 'race', 4, 1, 2, 800, 2, 180, 7, 'golden', 0.1, 34.5],
    [7, 'photo', 0, 2, 4, 640, 1, 210, 6, 'golden', 0.1],
    [8, 'storm', 5, 2, 4, 900, 2, 230, 17, 'storm', 0.5],
    [9, 'race', 6, 0, 2, 1100, 3, 170, 10, 'haze', 0.2, 36.5],
    [10, 'thermal', 4, 0, 2, 980, 3, 100, 6, 'golden', 0, 0, 0.95],
    [11, 'slalom', 5, 0, 3, 1050, 3, 140, 10, 'dusk', 0.2],
    [12, 'race', 8, 0, 4, 1800, 3, 220, 15, 'dusk', 0.3, 37]
  ];
  EW.Contracts = DEFS.map(function (d) {
    var sd = W.docks[d[3]], ed = W.docks[d[4]], dm = riverDist(sd.lane.z0, ed.lane.aimZ);
    return {
      id: d[0], type: d[1], n: d[2], start: d[3], end: d[4], pay: d[5], diff: d[6], windFrom: d[7], windKt: d[8], weather: d[9],
      cargo: d[10], rivalSpeed: d[11], thermalMul: d[12], nameKey: 'c' + d[0] + '.name', descKey: 'c' + d[0] + '.desc', typeKey: EW.TYPE_KEY[d[1]],
      startDock: sd, endDock: ed, distM: dm, distKm: Math.round(dm / 10) / 100, par: Math.round(dm / 36 + 18),
      nightReturn: d[0] === 12
    };
  });
  EW.contract = function (id) { return EW.Contracts[(id | 0) - 1]; };

  /* ---------- Ember Grand Prix: timed checkpoint race vs VESPER's ghost plane ---------- */
  EW.GP_ID = 100;
  EW.GP_PRIZE = [0, 420, 200, 80];
  EW.gpContract = function () {
    var sd = W.docks[0], ed = W.docks[2], dm = riverDist(sd.lane.z0, ed.lane.aimZ);
    return {
      id: EW.GP_ID, isGP: true, type: 'gp', n: 7, start: 0, end: 2, pay: 1200, diff: 3, windFrom: 185, windKt: 8, weather: 'golden',
      cargo: 0, rivalSpeed: 35.2, thermalMul: 1.1, nameKey: 'gp.name', descKey: 'gp.desc', typeKey: 't.gp',
      startDock: sd, endDock: ed, distM: dm, distKm: Math.round(dm / 10) / 100, par: Math.round(dm / 36 + 18), nightReturn: false
    };
  };

  EW.FEATS = ['first', 'streak', 'feather', 'thermal', 'giant', 'postcard', 'dust', 'slalom', 'collector', 'ace', 'updraft'];
  EW.FEAT_BONUS = { first: 60, streak: 80, feather: 120, thermal: 100, giant: 150, postcard: 90, dust: 110, slalom: 90, collector: 400, ace: 130, updraft: 110 };
  EW.FEAT_ICON = { first: '✦', streak: '◈', feather: '❖', thermal: '♨', giant: '★', postcard: '▣', dust: '☄', slalom: '◉', collector: '✹', ace: '♛', updraft: '▲' };
  EW.LIVERY_COST = { sunset: 0, crimson: 260, teal: 260, storm: 420 };
  EW.REFIT_COST = { tanks: 520, engine: 680, floats: 500, lamps: 380, vario: 420 };
  EW.REFIT_KEYS = ['tanks', 'engine', 'floats', 'lamps', 'vario'];
  EW.GRADE_BONUS = { S: 180, A: 115, B: 70, C: 32, D: 10, F: 0 };

  /* ---------- v3: tiered hangar upgrades, achievements, radio & festival ---------- */
  EW.UPGRADE_KEYS = ['engine', 'floats', 'paint'];
  EW.UPGRADE_COST = { engine: [240, 520, 900], floats: [200, 460, 820], paint: [180, 380, 680] };
  EW.ACHIEVEMENTS = {
    first_flight: { nameKey: 'ach.firstFlight', icon: '✦' },
    hot_streak: { nameKey: 'ach.hotStreak', icon: '◈' },
    festival_ring: { nameKey: 'ach.festival', icon: '✹' },
    postcard: { nameKey: 'ach.postcard', icon: '▣' },
    night_return: { nameKey: 'ach.nightReturn', icon: '☾' },
    s_splash: { nameKey: 'ach.sSplash', icon: '❖' }
  };
  EW.RADIO = [
    { id: 1, titleKey: 'radio.ch1.title', lines: ['radio.ch1.l1', 'radio.ch1.l2', 'radio.ch1.l3'] },
    { id: 2, titleKey: 'radio.ch2.title', lines: ['radio.ch2.l1', 'radio.ch2.l2', 'radio.ch2.l3'] },
    { id: 3, titleKey: 'radio.ch3.title', lines: ['radio.ch3.l1', 'radio.ch3.l2', 'radio.ch3.l3'] },
    { id: 4, titleKey: 'radio.ch4.title', lines: ['radio.ch4.l1', 'radio.ch4.l2', 'radio.ch4.l3'] },
    { id: 5, titleKey: 'radio.ch5.title', lines: ['radio.ch5.l1', 'radio.ch5.l2', 'radio.ch5.l3'] }
  ];
  EW.radioChapterFor = function (contractId) {
    var n = contractId <= 3 ? 1 : contractId <= 6 ? 2 : contractId <= 9 ? 3 : contractId <= 11 ? 4 : 5;
    return EW.RADIO[n - 1];
  };
  EW.isFestivalDay = function () {
    var d = new Date(), s = new Date(d.getFullYear(), 0, 0);
    var day = Math.floor((d - s) / 86400000);
    return day % 2 === 0;
  };
  EW.festivalInfo = function () {
    var active = EW.isFestivalDay();
    return { active: active, titleKey: 'festival.title', badgeKey: 'festival.badge', ringBonus: 90 };
  };

  /* ---------- save game (localStorage, fully guarded) ---------- */
  function defaultSave() {
    return {
      money: 0, completed: {}, refits: { tanks: 0, engine: 0, floats: 0, lamps: 0, vario: 0 }, upgrades: { engine: 0, floats: 0, paint: 0 }, achievements: {}, livery: 'sunset', liveries: ['sunset'],
      damage: 0, fuelLoad: 0.75, feats: {}, settings: { difficulty: 'standard', hudScale: 1, volume: 0.7, mute: false, invertPitch: false, lang: 'en' },
      selected: 0, totalFlights: 0, daily: { date: '', id: 0, done: false }, log: []
    };
  }
  EW.Save = {
    KEY: 'emberwing-save-v2', d: null,
    load: function () {
      var def = defaultSave();
      try {
        var raw = window.localStorage.getItem(this.KEY);
        if (raw) {
          var o = JSON.parse(raw);
          if (o && typeof o === 'object') {
            for (var k in def) if (o[k] !== undefined) def[k] = o[k];
            for (var sk in o.settings || {}) def.settings[sk] = o.settings[sk];
            for (var rk in o.refits || {}) def.refits[rk] = o.refits[rk];
            for (var uk in o.upgrades || {}) def.upgrades[uk] = Math.max(0, Math.min(3, o.upgrades[uk] | 0));
            if (!def.achievements || typeof def.achievements !== 'object') def.achievements = {};
            if (!Array.isArray(def.liveries)) def.liveries = ['sunset'];
            if (def.liveries.indexOf('sunset') < 0) def.liveries.unshift('sunset');
            if (!def.gp || typeof def.gp !== 'object') def.gp = null;
          }
        }
      } catch (e) { /* storage unavailable: session-only save */ }
      this.d = def; return def;
    },
    save: function () { try { window.localStorage.setItem(this.KEY, JSON.stringify(this.d)); } catch (e) { /* ignore */ } },
    reset: function () { this.d = defaultSave(); this.save(); },
    completedCount: function () { return Object.keys(this.d.completed).length; },
    unlockedCount: function () { var n = this.completedCount(); return n >= 6 ? 12 : n >= 3 ? 8 : 4; },
    isUnlocked: function (i) { return i < this.unlockedCount(); },
    rankIdx: function () { var n = this.completedCount(); return n >= 12 ? 5 : n >= 9 ? 4 : n >= 6 ? 3 : n >= 4 ? 2 : n >= 2 ? 1 : 0; },
    rankKey: function () { return 'rank.' + this.rankIdx(); },
    repairCost: function () { return Math.ceil(this.d.damage) * 3; },
    repair: function () {
      var c = this.repairCost(), d = this.d;
      if (c <= 0) return 'none';
      if (d.money < c) return 'poor';
      d.money -= c; d.damage = 0; this.save(); return 'ok';
    },
    buyRefit: function (k) {
      var d = this.d, c = EW.REFIT_COST[k];
      if (!c || d.refits[k]) return 'max';
      if (d.money < c) return 'poor';
      d.money -= c; d.refits[k] = 1; this.save(); return 'ok';
    },
    buyLivery: function (k) {
      var d = this.d, c = EW.LIVERY_COST[k];
      if (c === undefined) return 'max';
      if (d.liveries.indexOf(k) >= 0) { d.livery = k; this.save(); return 'owned'; }
      if (d.money < c) return 'poor';
      d.money -= c; d.liveries.push(k); d.livery = k; this.save(); return 'ok';
    },
    buyUpgrade: function (k) {
      var d = this.d, costs = EW.UPGRADE_COST[k], lv = d.upgrades[k] | 0;
      if (!costs) return 'max';
      if (lv >= 3) return 'max';
      var c = costs[lv];
      if (d.money < c) return 'poor';
      d.money -= c; d.upgrades[k] = lv + 1; this.save(); return 'ok';
    },
    unlock: function (id) {
      var d = this.d, a = d.achievements || (d.achievements = {});
      if (a[id]) return false;
      a[id] = 1; this.save(); return true;
    },
    setSetting: function (k, v) { this.d.settings[k] = v; this.save(); },
    mods: function (cargo) {
      var d = this.d, r = d.refits, u = d.upgrades || {};
      return {
        thrust: 1 + 0.18 * r.engine + 0.10 * (u.engine || 0), tankMul: 1 + 0.45 * r.tanks, floatsMul: 1 + 0.3 * r.floats + 0.12 * (u.floats || 0),
        lampsMul: 1 + 0.2 * r.lamps, varioMul: 1 + 0.25 * r.vario, dragMul: 1 - 0.05 * (u.paint || 0),
        fuelLoad: d.fuelLoad, cargo: cargo || 0, damage: d.damage, difficulty: d.settings.difficulty, invert: !!d.settings.invertPitch
      };
    },
    complete: function (c, rep) {
      var d = this.d, prev = d.completed[c.id], medal = rep.medal || EW.medalOf(rep);
      if (c.isGP) {
        var gp = d.gp || (d.gp = { time: 0, place: 0, prize: 0, runs: 0 });
        gp.runs = (gp.runs || 0) + 1;
        if (rep.gp && rep.ok && rep.completed) {
          if (!gp.time || rep.time < gp.time) gp.time = rep.time;
          if ((rep.gp.place || 3) < (gp.place || 4)) gp.place = rep.gp.place;
          gp.prize = Math.max(gp.prize || 0, rep.gp.prize || 0);
        }
      } else {
        d.completed[c.id] = { pay: Math.max(prev ? prev.pay : 0, rep.totalPay), grade: rep.grade !== 'F' ? rep.grade : (prev ? prev.grade : ''), time: prev ? Math.min(prev.time, rep.time) : rep.time, medals: Math.max(prev ? (prev.medals || 0) : 0, medal) };
      }
      d.money += rep.totalPay; d.totalFlights = (d.totalFlights || 0) + 1;
      d.damage = rep.crash ? Math.min(100, Math.max(d.damage, 82)) : EW.clamp(d.damage + (rep.damageAfter || 0), 0, 100);
      d.log = d.log || [];
      d.log.unshift({ date: rep.date || EW.todayKey(), contractId: c.id, nameKey: c.nameKey, grade: rep.grade, pay: rep.totalPay, time: rep.time, medal: medal, daily: !!rep.daily, ok: !!rep.ok, cause: rep.cause || null });
      if (d.log.length > 24) d.log.length = 24;
      if (rep.daily && d.daily && d.daily.date === EW.todayKey()) d.daily.done = true;
      this.save();
    },
    nextContracts: function (curId, n) {
      var out = [], d = this.d, i, c;
      for (i = 0; i < 12 && out.length < n; i++) { c = EW.Contracts[i]; if (c.id !== curId && !d.completed[c.id] && this.isUnlocked(i)) out.push(c.id); }
      if (!out.length) for (i = 0; i < 12 && out.length < n; i++) { c = EW.Contracts[i]; if (c.id !== curId && this.isUnlocked(i)) out.push(c.id); }
      return out;
    }
  };

  /* ---------- daily contract, medal tiers & pilot logbook helpers ---------- */
  EW.todayKey = function () {
    var dt = new Date();
    return dt.getFullYear() + '-' + ('0' + (dt.getMonth() + 1)).slice(-2) + '-' + ('0' + dt.getDate()).slice(-2);
  };
  EW.dailyInfo = function () {
    var d = EW.Save.d, key = EW.todayKey(), i;
    if (!d.daily || d.daily.date !== key) {
      var dt = new Date(), seed = (dt.getFullYear() * 372 + (dt.getMonth() + 1) * 31 + dt.getDate()) >>> 0, pool = [];
      for (i = 0; i < 12; i++) if (EW.Save.isUnlocked(i)) pool.push(i);
      if (!pool.length) pool.push(0);
      d.daily = { date: key, id: EW.Contracts[pool[seed % pool.length]].id, done: false };
      EW.Save.save();
    }
    var c = EW.contract(d.daily.id) || EW.Contracts[0];
    return { date: key, id: c.id, idx: c.id - 1, contract: c, done: !!d.daily.done, bonus: 1.5, pay: Math.round(c.pay * 1.5) };
  };
  EW.medalOf = function (rep) {
    if (!rep || !rep.ok || !rep.completed) return 0;
    if ((rep.grade === 'S' || rep.grade === 'A') && rep.time <= rep.par * 1.3) return 3;
    if (rep.grade === 'S' || rep.grade === 'A' || rep.grade === 'B') return 2;
    return 1;
  };

  /* ---------- sortie ---------- */
  function dockFor(x, z) {
    var best = W.docks[0], bs = 1e18, i;
    for (i = 0; i < W.docks.length; i++) {
      var d = W.docks[i], L = d.lane, s = Math.max(0, L.z0 - 40 - z) + Math.max(0, z - L.z1 - 70) + Math.max(0, Math.abs(x - W.riverX(z)) - L.halfW - 6) * 2 + Math.abs(z - L.aimZ) * 0.02;
      if (s < bs) { bs = s; best = d; }
    }
    return best;
  }
  function mkGate(gates, type, z, x, y, R, capR, lm) {
    var s = W.riverSlope(z), nl = Math.sqrt(1 + s * s), nx = s / nl, nz = 1 / nl;
    var g = { i: gates.length, type: type, x: x, y: Math.max(y, 9), z: z, nx: nx, nz: nz, ux: nz, uz: -nx, R: R, capR: R * 1.28 * lm, result: null, resolved: false, dropped: false, prevS: -1e9, quality: 0, bonus: 0 };
    gates.push(g); return g;
  }
  function buildGates(c, diff, lampMul) {
    var gates = [], sd = c.startDock, ed = c.endDock, zA = sd.z + 170, zB = ed.z - 210, i, z, w, alt;
    var lm = lampMul * (diff === 'easy' ? 1.15 : diff === 'ace' ? 0.92 : 1);
    if (c.type === 'rings' || c.type === 'splash' || c.type === 'race' || c.type === 'storm') {
      var lat = [0.30, -0.34, 0.16, -0.24, 0.36, -0.14, 0.26, -0.3, 0.2, -0.2], alts = [26, 20, 31, 17, 28, 22, 33, 19, 25, 29];
      for (i = 0; i < c.n; i++) {
        z = c.n === 1 ? (zA + zB) / 2 : zA + (zB - zA) * i / (c.n - 1); w = W.riverHalf(z);
        alt = (c.type === 'storm' ? 0.7 : 1) * alts[i % 10] + 2; if (c.type === 'splash') alt = 18 + i * 8;
        mkGate(gates, c.type === 'storm' ? 'storm' : 'rings', z, W.riverX(z) + lat[i % 10] * w, alt, 12, 12, lm);
      }
    } else if (c.type === 'gp') {
      // Grand Prix: seven generous checkpoint rings along the whole run
      var glat = [0.20, -0.24, 0.04, -0.16, 0.26, -0.08, 0.14], galt = [25, 20, 31, 19, 28, 22, 27];
      for (i = 0; i < c.n; i++) {
        z = zA + (zB - zA) * i / Math.max(c.n - 1, 1); w = W.riverHalf(z);
        mkGate(gates, 'rings', z, W.riverX(z) + glat[i % 8] * w, galt[i % 8] + 2, 13, 13, lm);
      }
    } else if (c.type === 'mail') {
      for (i = 0; i < W.towns.length; i++) { var t = W.towns[i]; if (t.z > sd.z + 160 && t.z < ed.z - 150) mkGate(gates, 'mail', t.z, t.x - t.side * 16, t.h + 26, 13, 13, lm); }
    } else if (c.type === 'thermal') {
      var cand = W.thermals.filter(function (th) { return th.z > sd.z + 150 && th.z < ed.z - 140; });
      for (i = 0; i < c.n && cand.length; i++) { var th = cand[Math.round(i * (cand.length - 1) / Math.max(c.n - 1, 1))]; mkGate(gates, 'thermal', th.z, th.x, 46 + (i % 2) * 6, 12, 12, lm); }
    } else if (c.type === 'slalom') {
      var bs = W.balloons.filter(function (b) { return b.z > sd.z + 155 && b.z < ed.z - 110; }).sort(function (a, b) { return a.z - b.z; });
      if (bs.length > c.n) { var sel = []; for (i = 0; i < c.n; i++) sel.push(bs[Math.round(i * (bs.length - 1) / (c.n - 1))]); bs = sel; }
      for (i = 0; i < bs.length; i++) mkGate(gates, 'slalom', bs[i].z, bs[i].x + (i % 2 === 0 ? 21 : -21), bs[i].y - 15, 11, 11, lm);
    } else if (c.type === 'photo') {
      var fr = [[462, 5, 36], [526, -5, 41], [662, 8, 44]];
      for (i = 0; i < 3; i++) if (fr[i][0] > sd.z + 120 && fr[i][0] < ed.z - 120) mkGate(gates, 'photo', fr[i][0], W.riverX(fr[i][0]) + fr[i][1], fr[i][2], 13.5, 13.5, lm);
    }
    gates.sort(function (a, b) { return a.z - b.z; });
    for (i = 0; i < gates.length; i++) gates[i].i = i;
    return gates;
  }

  function Sortie(contract, opts) {
    opts = opts || {};
    var d = EW.Save.d, c = contract, toward = c.windFrom * PI / 180 + PI, spd = c.windKt * 0.5144;
    this.c = c; this.id = c.id; this.type = c.type; this.weather = EW.WEATHER[c.weather] || EW.WEATHER.golden;
    this.difficulty = opts.difficulty || d.settings.difficulty || 'standard';
    this.startDock = c.startDock; this.endDock = c.endDock; this.startZ = c.startZ || c.startDock.z; this.endZ = c.endDock.z;
    this.windX = Math.sin(toward) * spd; this.windZ = -Math.cos(toward) * spd;
    this.turbulence = this.weather.turbulence * (this.difficulty === 'ace' ? 1.25 : this.difficulty === 'easy' ? 0.7 : 1);
    this.thermalMul = this.weather.thermalMul * (c.thermalMul || 1);
    this.gates = buildGates(c, this.difficulty, 1 + 0.2 * d.refits.lamps); this.totalGates = this.gates.length;
    this.gateIdx = 0; this.phase = this.totalGates ? 'gates' : 'landing';
    this.hits = 0; this.missed = 0; this.photoHits = 0; this.streak = 0; this.maxStreak = 0; this.mult = 1; this.bonusCash = 0;
    this.timer = 0; this.status = 'flying'; this.rolloutT = 0; this.crashT = 0; this.events = []; this.toasts = []; this.samples = []; this.sampleT = 0.42;
    this.landing = null; this.crash = null; this.earlyLanding = false; this.diverted = false; this.bingoCleared = false;
    this.causeKey = null; this.report = null; this.rival = null; this.rivalWin = false; this.planeHdg = 0;
    this.daily = !!opts.daily;
    this.photoMoments = this._buildPhotoMoments();
    this.festival = opts.festival === true || EW.isFestivalDay() || c.id === 5 || c.id === 11;
    this.bonusRings = this.festival ? this._buildBonusRings() : [];
    this.nightReturn = !!c.nightReturn;
    this.gp = !!c.isGP;
    this.gpSplits = []; this.gpLastDelta = null; this.gpGhostSplits = []; this.gpPlace = 0; this.gpPrize = 0;
    this.thermalRide = 0; this.thermalCash = 0; this._thT = 0; this._updraftSaid = false;
    this.radio = this.gp ? null : EW.radioChapterFor(c.id); this.radioIdx = 0; this.radioLine = null;
    this.radioTimes = [2.2, 9.5, 17.5];
    this.squallT = 18 + (c.id % 4) * 1.5 - (this.weather.storm ? 4 : 0);
    this.squallWarn = false; this.squallActive = false; this.squallX = 0; this.squallZ = 0; this.squallVy = 0; this.squallN = 0;
    this.tauntKey = null; this.tauntT = 0; this.tauntIdx = 0; this.tauntCool = 4.5;
    if (this.type === 'race' || this.gp) { this._buildRival(opts); if (this.gp) this._buildGhostSplits(); }
  }
  EW.Sortie = Sortie;
  /* VESPER's ghost pace: target arrival time at each GP checkpoint */
  Sortie.prototype._buildGhostSplits = function () {
    if (!this.rival) return;
    var segs = this.rival.route.segs, acc = 0, spd = (this.c.rivalSpeed || 35) * this.weather.rivalMul;
    this.gpGhostSplits = [];
    for (var i = 0; i < this.gates.length; i++) { acc += segs[i] ? segs[i].len : 0; this.gpGhostSplits.push(3.0 + acc / spd); }
  };
  Sortie.prototype._buildPhotoMoments = function () {
    var z0 = this.startDock.lane.z0 + 80, z1 = this.endDock.lane.aimZ - 70, i, cand = [];
    if (z1 - z0 < 160) { z0 = Math.min(this.startDock.lane.z0, this.endDock.lane.aimZ) + 40; z1 = Math.max(this.startDock.lane.z0, this.endDock.lane.aimZ) - 40; }
    function add(key, x, y, z, r) { if (z > z0 && z < z1) cand.push({ key: key, x: x, y: y, z: z, r: r, bonus: 80, taken: false }); }
    for (i = 0; i < W.waterfalls.length; i++) { var wf = W.waterfalls[i]; add('pm.waterfall', wf.baseX, Math.min(60, wf.top * 0.5 + 10), wf.z, 68); }
    for (i = 0; i < W.bridges.length; i++) { var br = W.bridges[i]; add('pm.bridge', br.cx, 26, br.z, 62); }
    for (i = 0; i < W.balloons.length; i += 3) { var ba = W.balloons[i]; add('pm.balloons', ba.x, ba.y, ba.z, 55); }
    for (i = 0; i < W.towns.length; i++) { var tn = W.towns[i]; add('pm.town', tn.x, tn.h + 22, tn.z, 75); }
    var out = [], used = {};
    for (i = 0; i < cand.length && out.length < 2; i++) { if (used[cand[i].key]) continue; used[cand[i].key] = 1; out.push(cand[i]); }
    for (i = 0; i < cand.length && out.length < 2; i++) if (out.indexOf(cand[i]) < 0) out.push(cand[i]);
    if (!out.length) { var mz = (z0 + z1) / 2; out.push({ key: 'pm.sunset', x: W.riverX(mz), y: 24, z: mz, r: 70, bonus: 80, taken: false }); }
    return out;
  };
  Sortie.prototype._buildBonusRings = function () {
    var zA = this.startDock.z + 170, zB = this.endDock.z - 210, out = [], fr = [0.3, 0.68], i;
    if (zB - zA < 180) { zA = Math.min(this.startDock.z, this.endDock.z) + 100; zB = Math.max(this.startDock.z, this.endDock.z) - 100; }
    for (i = 0; i < fr.length; i++) {
      var z = zA + (zB - zA) * fr[i], w = W.riverHalf(z), off = (i % 2 ? -1 : 1) * w * 0.42;
      out.push({ i: i, type: 'festival', _bonus: true, x: W.riverX(z) + off, y: 23 + i * 6, z: z, nx: 0, nz: 1, ux: 1, uz: 0, R: 9.5, capR: 11.5, taken: false, bonus: 90 });
    }
    return out;
  };
  Sortie.prototype.currentWeather = function () {
    return this.nightReturn && this.phase === 'landing' ? EW.WEATHER.night : this.weather;
  };
  Sortie.prototype.unlock = function (id) {
    var def = EW.ACHIEVEMENTS[id];
    if (!def || this._staged) return false;
    if (!EW.Save.unlock(id)) return false;
    this.addEvent('good', 'ach.toast', { name: EW.t(def.nameKey) });
    return true;
  };
  Sortie.prototype.nearMoment = function (fl) {
    var ms = this.photoMoments || [];
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i]; if (m.taken) continue;
      var dx = fl.x - m.x, dy = fl.y + 3 - m.y, dz = fl.z - m.z;
      if (Math.sqrt(dx * dx + dy * dy + dz * dz) < m.r * 1.15) return m;
    }
    return null;
  };
  Sortie.prototype.captureMoment = function (fl) {
    if (this.status !== 'flying') return null;
    var m = this.nearMoment(fl);
    if (!m) return null;
    m.taken = true; this.bonusCash += m.bonus;
    this.addEvent('good', 'ev.photoBonus', { b: m.bonus, name: EW.t(m.key) });
    this.unlock('postcard');
    return m;
  };
  Sortie.prototype.addEvent = function (kind, key, vars, silent) {
    var ev = { t: this.timer, kind: kind, key: key, vars: vars || {} };
    this.events.push(ev); if (!silent) this.toasts.push({ kind: kind, key: key, vars: vars || {} }); return ev;
  };
  Sortie.prototype.spawn = function () { var z = this.startDock.lane.z0 + 62; return { x: W.riverX(z) - 4, y: 0, z: z, yaw: W.riverYaw(z, 1), v: 0, throttle: 0 }; };
  Sortie.prototype.activeGate = function () { return this.phase === 'gates' && this.gateIdx < this.totalGates ? this.gates[this.gateIdx] : null; };
  Sortie.prototype.objective = function () {
    var g = this.activeGate();
    if (!g) { var dk = EW.t(this.endDock.nameKey); return { key: 'obj.land', vars: { dock: dk }, text: EW.t('obj.land', { dock: dk }) }; }
    var k = 'obj.' + (g.type === 'rings' ? 'ring' : g.type);
    return { key: k, vars: {}, text: EW.t(k), gate: g };
  };
  Sortie.prototype.environment = function (t) {
    var tb = this.turbulence, sq = this.squallActive ? 1 : 0;
    return {
      windX: this.windX + (Math.sin(t * 0.83 + 1.3) + 0.55 * Math.sin(t * 2.17 + 0.4)) * tb * 2.6 + this.squallX * sq,
      windZ: this.windZ + (Math.cos(t * 0.71 + 0.2) + 0.5 * Math.sin(t * 1.93 + 2.2)) * tb * 2.2 + this.squallZ * sq,
      gustVy: (Math.sin(t * 1.37 + 0.5) + 0.6 * Math.sin(t * 2.9)) * tb * 0.62 + this.squallVy * sq * (0.7 + 0.3 * Math.sin(t * 3.1)),
      thermalMul: this.thermalMul, turbulence: tb + sq * 0.8, squall: sq
    };
  };
  Sortie.prototype.distToGate = function (fl, g) { var dx = g.x - fl.x, dy = g.y - fl.y, dz = g.z - fl.z; return Math.sqrt(dx * dx + dy * dy + dz * dz); };

  Sortie.prototype._resolveGate = function (g, d) {
    var hit = false, bonus = 0, q, k;
    g.resolved = true;
    if (g.type === 'mail') {
      q = EW.clamp(1 - d / (g.capR * 1.9), 0, 1); hit = d <= g.capR * 1.9; if (hit) { bonus = Math.round(40 + 70 * q); g.quality = q; }
      this.addEvent(hit ? 'good' : 'bad', hit ? 'ev.mail' : 'ev.mailMiss', { b: bonus });
    } else if ((hit = d <= g.capR)) {
      g.quality = EW.clamp(1 - d / g.capR, 0, 1);
      if (g.type === 'thermal') { bonus = 60; this.addEvent('good', 'ev.thermal', { b: 60 }); }
      else if (g.type === 'photo') { bonus = 50; this.photoHits++; this.addEvent('good', 'ev.photo', { b: 50 }); }
      else { this.streak++; if (this.streak > this.maxStreak) this.maxStreak = this.streak; this.mult = 1 + Math.min(this.streak, 6) * 0.1; this.addEvent('good', 'ev.ring', { n: g.i + 1, t: this.totalGates, m: this.mult.toFixed(1) }); if (this.streak >= 3) this.unlock('hot_streak'); }
    } else {
      k = g.type === 'photo' || g.type === 'thermal' ? 'ev.ringMiss' : 'ev.ringMiss';
      this.addEvent('bad', k, {});
    }
    g.result = hit ? 'hit' : 'miss';
    if (hit) {
      this.hits++; this.bonusCash += bonus; g.bonus = bonus;
      if (this.gp && this.gpGhostSplits.length) {
        var ghost = this.gpGhostSplits[g.i], delta = this.timer - ghost;
        this.gpLastDelta = delta; this.gpSplits.push({ i: g.i, t: this.timer, delta: delta });
        this.addEvent(delta <= 0 ? 'good' : 'info', 'ev.gpSplit', { n: g.i + 1, d: (delta <= 0 ? '−' : '+') + Math.abs(delta).toFixed(2) });
      }
    } else { this.missed++; this.streak = 0; this.mult = 1; }
    if (++this.gateIdx >= this.totalGates) {
      this.phase = 'landing';
      if (this.nightReturn) this.addEvent('good', 'ev.nightReturn', { dock: EW.t(this.endDock.nameKey) });
    }
  };
  Sortie.prototype.dropMail = function (fl) {
    var g = this.activeGate();
    if (this.status !== 'flying' || !g || g.type !== 'mail' || g.dropped) return false;
    var s = (fl.x - g.x) * g.nx + (fl.z - g.z) * g.nz;
    if (s > 6 || s < -340) return false;
    var ac = (fl.x - g.x) * g.ux + (fl.z - g.z) * g.uz, up = fl.y + 3 - g.y;
    g.dropped = true; this._resolveGate(g, Math.sqrt(ac * ac + up * up)); return true;
  };

  /* landing score shared by real touchdowns and the staged debrief */
  function scoreLanding(sink, v, roll, pitch, dz, dev, inLane) {
    var touch = EW.clamp(100 - Math.abs(dz) * 0.22, 0, 100), sinkS = EW.clamp(100 - Math.max(0, sink - 0.9) * 24, 0, 100);
    var centerS = EW.clamp(100 - Math.max(0, dev - 1.5) * 6.5, 0, 100);
    var speedS = EW.clamp(100 - Math.max(0, v - 26.5) * 5 - Math.max(0, 19 - v) * 6, 0, 100);
    var sprayS = EW.clamp(100 - Math.abs(roll) * 95 - Math.max(0, -pitch * 57 - 1) * 7 - Math.max(0, sink - 2.5) * 9 + (sink < 1.6 ? 6 : 0), 0, 100);
    var total = 0.22 * touch + 0.26 * sinkS + 0.2 * centerS + 0.16 * speedS + 0.16 * sprayS;
    if (!inLane) total *= 0.72;
    return { total: total, scores: { touch: Math.round(touch), sink: Math.round(sinkS), center: Math.round(centerS), speed: Math.round(speedS), spray: Math.round(sprayS) }, grade: total >= 93 ? 'S' : total >= 84 ? 'A' : total >= 73 ? 'B' : total >= 58 ? 'C' : 'D' };
  }
  Sortie.prototype._doLanding = function (info) {
    var dock = dockFor(info.x, info.z), L = dock.lane, dz = info.z - L.aimZ, dev = Math.abs(info.x - W.riverX(info.z));
    var inLane = info.z > L.z0 - 10 && info.z < L.z1 + 45 && dev < L.halfW + 2.5, sc = scoreLanding(info.sink, info.v, info.roll, info.pitch, dz, dev, inLane), g = sc.grade;
    this.diverted = dock !== this.endDock; this.earlyLanding = this.phase === 'gates';
    if (this.earlyLanding) { for (var i = this.gateIdx; i < this.gates.length; i++) { this.gates[i].resolved = true; this.gates[i].result = 'skipped'; } this.phase = 'landing'; this.addEvent('bad', 'ev.early', {}); }
    if (this.diverted) this.addEvent('bad', 'ev.divert', { dock: EW.t(dock.nameKey) });
    var bonus = Math.round(EW.GRADE_BONUS[g] * (this.diverted ? 0.6 : 1)); if (this.earlyLanding) bonus = Math.round(bonus * 0.4);
    this.landing = {
      dockId: dock.id, dockKey: dock.nameKey, grade: g, total: Math.round(sc.total), inLane: inLane, dz: dz, dev: dev, sink: info.sink, speed: info.v, roll: info.roll,
      pitch: info.pitch, time: info.time, scores: sc.scores, bonus: bonus, x: info.x, z: info.z
    };
    this.status = 'rollout'; this.rolloutT = 0;
    this.addEvent(g === 'S' || g === 'A' ? 'good' : 'info', 'ev.touchdown', { g: g, b: bonus });
    if (g === 'S') this.unlock('s_splash');
    if (this.nightReturn) this.unlock('night_return');
  };
  Sortie.prototype._doCrash = function (info) {
    if (this.status === 'done' || this.status === 'crashed') return;
    this.crash = { type: info.type, sink: info.sink || 0, v: info.v || 0 }; this.causeKey = 'crash.' + info.type + '.title';
    this.status = 'crashed'; this.crashT = 0;
  };

  /* VESPER rival follows the gate polyline with light rubber-banding */
  Sortie.prototype._buildRival = function (opts) {
    var sp = this.spawn(), pts = [{ x: sp.x, y: 0.5, z: sp.z }], i, j, segs = [], total = 0;
    for (i = 0; i < this.gates.length; i++) pts.push({ x: this.gates[i].x, y: this.gates[i].y, z: this.gates[i].z });
    var az = this.endDock.lane.aimZ; pts.push({ x: W.riverX(az), y: 0, z: az });
    for (j = 0; j < pts.length - 1; j++) {
      var a = pts[j], b = pts[j + 1], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      segs.push({ a: a, b: b, len: len, s0: total, dirx: dx / len, diry: dy / len, dirz: dz / len }); total += len;
    }
    var base = this.c.rivalSpeed || 35; if (opts && opts.rivalSpeed) base = opts.rivalSpeed;
    this.rival = {
      route: { segs: segs, total: total }, dist: Math.min(58, total * 0.06), v: base * 0.6, x: sp.x, y: 0.5, z: sp.z, yaw: sp.yaw, pitch: 0, roll: 0,
      throttle: 0.85, rpm: 0.85, propPhase: 0, pitchCmd: 0, rollCmd: 0, yawCmd: 0, finished: false, finishTime: null, baseSpeed: base, gap: 0, playerProg: 0
    };
  };
  Sortie.prototype._routeSample = function (dist) {
    var segs = this.rival.route.segs, i;
    if (dist <= 0) return { x: segs[0].a.x, y: segs[0].a.y, z: segs[0].a.z, yaw: Math.atan2(segs[0].dirx, -segs[0].dirz) };
    for (i = 0; i < segs.length; i++) {
      var s = segs[i];
      if (dist <= s.s0 + s.len || i === segs.length - 1) {
        var t = EW.clamp((dist - s.s0) / s.len, 0, 1);
        return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t, z: s.a.z + (s.b.z - s.a.z) * t, yaw: Math.atan2(s.dirx, -s.dirz) };
      }
    }
    return { x: 0, y: 0, z: 0, yaw: 0 };
  };
  Sortie.prototype._playerProgress = function (fl) {
    if (!this.rival) return 0;
    var segs = this.rival.route.segs, best = 1e18, prog = 0, i;
    for (i = 0; i < segs.length; i++) {
      var s = segs[i], px = fl.x - s.a.x, py = fl.y - s.a.y, pz = fl.z - s.a.z, t = EW.clamp((px * s.dirx + py * s.diry + pz * s.dirz) / s.len, 0, 1);
      var qx = px - s.dirx * s.len * t, qy = py - s.diry * s.len * t, qz = pz - s.dirz * s.len * t, dd = qx * qx + qy * qy + qz * qz;
      if (dd < best) { best = dd; prog = s.s0 + s.len * t; }
    }
    return prog;
  };
  Sortie.prototype._updateRival = function (dt, fl) {
    var r = this.rival; if (!r) return;
    var pp = this._playerProgress(fl); r.playerProg = pp; r.gap = r.dist - pp;
    if (r.finished) { r.v *= Math.exp(-dt * 1.4); r.roll *= Math.exp(-dt * 3); r.pitch *= Math.exp(-dt * 3); r.y += (0 - r.y) * Math.min(1, dt * 2); r.rpm += (0.25 - r.rpm) * dt; return; }
    var remain = r.route.total - r.dist, target = r.baseSpeed * this.weather.rivalMul * (this.difficulty === 'easy' ? 0.86 : this.difficulty === 'ace' ? 1.07 : 1), gap = r.dist - pp;
    if (gap > 170) target *= 0.9; else if (gap < -130) target *= 1.11;
    if (remain < 140) target = Math.min(target, 15 + remain * 0.19);
    r.v += (target - r.v) * Math.min(1, dt * 0.9); r.dist += r.v * dt;
    var sm = this._routeSample(Math.min(r.dist, r.route.total)), sm2 = this._routeSample(Math.min(r.dist + 34, r.route.total)), dy = EW.angDiff(sm.yaw, r.yaw);
    r.x = sm.x; r.y = sm.y; r.z = sm.z; r.yaw += dy * Math.min(1, dt * 4.5); r.yawCmd = EW.clamp(dy * 1.6, -1, 1);
    var bankT = EW.clamp(EW.angDiff(sm2.yaw, sm.yaw) * 1.7, -0.72, 0.72); r.roll += (bankT - r.roll) * Math.min(1, dt * 3.2); r.rollCmd = EW.clamp((bankT - r.roll) * 2.4, -1, 1);
    var pitchT = EW.clamp((sm2.y - sm.y) / 34 * 1.1, -0.32, 0.28); r.pitch += (pitchT - r.pitch) * Math.min(1, dt * 3); r.pitchCmd = EW.clamp((pitchT - r.pitch) * 2, -1, 1);
    r.rpm += (0.86 - r.rpm) * Math.min(1, dt * 2); r.propPhase += dt * (1.6 + r.rpm * 46);
    if (r.dist >= r.route.total) { r.dist = r.route.total; r.finished = true; r.finishTime = this.timer; r.y = 0; this.addEvent('bad', 'ev.rivalFinish', { t: EW.fmtTime(r.finishTime) }); }
  };

  Sortie.prototype.update = function (fl, dt, evts) {
    if (this.status === 'done') return;
    this.timer += dt;
    var i, g, ev, type, data;
    if (this.status === 'flying') {
      this.squallT -= dt;
      if (this.squallActive) {
        if (this.squallT <= 0) {
          this.squallActive = false; this.squallWarn = false; this.squallT = 20 + (this.c.id % 5) * 2.5;
          this.addEvent('info', 'ev.squallClear', {});
        }
      } else {
        if (!this.squallWarn && this.squallT <= 3.5) { this.squallWarn = true; this.addEvent('bad', 'ev.squallWarn', { s: Math.ceil(this.squallT) }); }
        if (this.squallT <= 0) {
          this.squallActive = true; this.squallWarn = false; this.squallT = 5.2; this.squallN++;
          var mag = 8 + this.turbulence * 8 + this.weather.storm * 2.5, ang = this.c.windFrom * PI / 180 + PI + (this.squallN % 2 ? 1 : -1) * 1.2;
          this.squallX = Math.sin(ang) * mag; this.squallZ = -Math.cos(ang) * mag; this.squallVy = 1.0 + this.turbulence * 1.7;
          this.addEvent('bad', 'ev.squall', {});
        }
      }
    }
    if (evts) {
      for (i = 0; i < evts.length; i++) {
        ev = evts[i]; type = ev[0]; data = ev[1];
        if (type === 'liftoff' && this.status === 'flying') { this.addEvent('good', 'ev.liftoff', {}); this.unlock('first_flight'); }
        else if (type === 'touchdown') this._doLanding(data);
        else if (type === 'crash') this._doCrash(data);
        else if (type === 'fuelLow') this.addEvent('bad', 'ev.fuelLow', { dock: EW.t(W.nearestDock(fl.x, fl.z).nameKey) });
        else if (type === 'fuelOut') this.addEvent('bad', 'ev.fuelOut', {});
        else if (type === 'overheat') this.addEvent('bad', 'ev.overheat', {});
      }
    }
    if (this.status === 'crashed') {
      this.crashT += dt; this._updateRival(dt, fl);
      if (this.crashT >= 1.15) { this.status = 'done'; this.finish(fl, this.crash.type); }
      return;
    }
    if (this.status === 'rollout') {
      this.rolloutT += dt; this._updateRival(dt, fl);
      if (fl.v < 6.5 || this.rolloutT >= 3.3) { this.status = 'done'; this.finish(fl, null); return; }
    }
    if (this.status === 'flying') {
      g = this.activeGate();
      if (g) {
        var s = (fl.x - g.x) * g.nx + (fl.z - g.z) * g.nz;
        if (g.prevS < 0 && s >= 0) {
          var ac = (fl.x - g.x) * g.ux + (fl.z - g.z) * g.uz, up = fl.y + 3 - g.y;
          g.dropped = true; this._resolveGate(g, Math.sqrt(ac * ac + up * up));
        }
        g.prevS = s;
      }
      if (fl.bingoSaid && !this.bingoCleared) {
        var dk = W.dockForZ(fl.z);
        if (dk && Math.abs(fl.x - W.riverX(fl.z)) < 18) { this.bingoCleared = true; this.addEvent('good', 'ev.bingoCleared', {}); }
      }
      this._updateRival(dt, fl);
      if (this.rival) {
        if (this.tauntT > 0) this.tauntT -= dt;
        this.tauntCool -= dt;
        if (this.tauntCool <= 0) {
          this.tauntCool = 11 + (this.tauntIdx % 3) * 3;
          var gap = this.rival.gap || 0, key;
          if (this.rival.finished) key = 'taunt.finish';
          else if (gap > 45) key = 'taunt.ahead';
          else if (gap < -45) key = 'taunt.behind';
          else key = 'taunt.close';
          this.tauntKey = key; this.tauntT = 6; this.tauntIdx++;
          this.addEvent('info', key, {});
        }
      }
    }
    if (this.status === 'flying') {
      // thermal columns: riding a rising ember column earns cash and the updraft feat
      if (fl.inThermal && fl.airborne && !fl.crash) {
        this.thermalRide += dt; this._thT += dt;
        while (this._thT >= 0.5) {
          this._thT -= 0.5;
          if (this.thermalCash < 120) { this.thermalCash += 8; this.bonusCash += 8; }
        }
        if (!this._updraftSaid && this.thermalRide >= 2.0) {
          this._updraftSaid = true;
          this.addEvent('good', 'ev.updraft', {});
        }
      } else this._thT = 0;
      if (this.radio && this.radioIdx < this.radio.lines.length && this.timer >= (this.radioTimes[this.radioIdx] || 999)) {
        var rline = this.radio.lines[this.radioIdx];
        this.radioLine = { key: rline, n: this.radioIdx + 1, total: this.radio.lines.length, t: 7.5 };
        this.addEvent('info', 'ev.radio', { n: this.radioIdx + 1, line: EW.t(rline) }, true);
        this.radioIdx++;
      }
      if (this.radioLine) { this.radioLine.t -= dt; if (this.radioLine.t <= 0) this.radioLine = null; }
      if (this.bonusRings && this.bonusRings.length) {
        for (i = 0; i < this.bonusRings.length; i++) {
          var br = this.bonusRings[i]; if (br.taken) continue;
          var bdx = fl.x - br.x, bdy = fl.y + 3 - br.y, bdz = fl.z - br.z;
          if (bdx * bdx + bdy * bdy + bdz * bdz < br.capR * br.capR) {
            br.taken = true; this.bonusCash += br.bonus;
            this.addEvent('good', 'ev.festivalRing', { b: br.bonus });
            this.unlock('festival_ring');
          }
        }
      }
    }
    this.sampleT += dt;
    if (this.sampleT >= 0.42) {
      this.sampleT = 0;
      if (this.samples.length < 460) this.samples.push({ t: this.timer, x: fl.x, z: fl.z, alt: Math.max(0, fl.y), spd: fl.v });
    }
  };

  Sortie.prototype.finish = function (fl, cause, opts) {
    opts = opts || {};
    var c = this.c, d = EW.Save.d, total = this.totalGates, i, k, sk;
    if (fl && isFinite(fl.x) && isFinite(fl.z)) this.samples.push({ t: this.timer, x: fl.x, z: fl.z, alt: Math.max(0, fl.y || 0), spd: fl.v || 0 });
    if (this.samples.length < 2) this.samples.push({ t: this.timer + 0.1, x: fl ? fl.x : 0, z: fl ? fl.z : 0, alt: 0, spd: 0 });
    var completed = !cause && !this.earlyLanding, hitRatio = total ? this.hits / total : 1;
    var base, timeBonus = 0, landingBonus = 0, streakBonus = 0, thermalBonus = 0, gpPlace = 0, gpPrize = 0, extras = cause ? 0 : this.bonusCash, featBonus = 0, feats = [];
    if (cause) base = Math.round(c.pay * 0.25);
    else {
      base = Math.round(c.pay * (completed ? 0.55 + 0.45 * hitRatio : 0.25));
      if (completed) {
        timeBonus = Math.round(c.pay * 0.3 * EW.clamp((c.par - this.timer) / Math.max(c.par * 0.35, 8), 0, 1));
        streakBonus = Math.round(c.pay * 0.06 * Math.max(0, this.maxStreak - 1));
      }
      if (this.landing) landingBonus = this.landing.bonus;
      thermalBonus = this.thermalCash;
      if (thermalBonus) extras = Math.max(0, extras - thermalBonus);
      if (this.gp) {
        var beatRival = !(this.rival && this.rival.finished && this.rival.finishTime < this.timer);
        gpPlace = !completed ? 3 : beatRival ? 1 : (this.timer <= c.par * 1.2 ? 2 : 3);
        gpPrize = completed ? (EW.GP_PRIZE[gpPlace] || 0) : 0;
        if (completed) this.addEvent(gpPlace === 1 ? 'good' : 'info', 'ev.gpPodium', { p: gpPlace });
        this.gpPlace = gpPlace; this.gpPrize = gpPrize;
      }
    }
    var owned = opts.demo ? (opts.owned || {}) : (d.feats || {});
    function grant(id) {
      if (owned[id]) return;
      owned[id] = true;
      feats.push({ id: id, nameKey: 'feat.' + id + '.name', descKey: 'feat.' + id + '.desc', bonus: EW.FEAT_BONUS[id] || 0 });
      featBonus += EW.FEAT_BONUS[id] || 0;
    }
    var rivalWon = this.rival ? !(this.rival.finished && this.rival.finishTime < this.timer) : false;
    if (!cause) {
      if (completed) grant('first');
      if (this.maxStreak >= 5) grant('streak');
      if (this.thermalRide >= 2.0) grant('updraft');
      if (this.landing && this.landing.grade === 'S') grant('feather');
      if (fl && fl.engOffLift >= 20) grant('thermal');
      if (rivalWon && completed) grant('giant');
      if (this.type === 'photo' && total > 0 && this.photoHits >= total) grant('postcard');
      if (this.weather.storm && completed) grant('dust');
      if (this.type === 'slalom' && total > 0 && this.hits >= total) grant('slalom');
      if (!opts.demo) {
        var ids = {}; ids[c.id] = 1;
        for (k in d.completed) ids[k] = 1;
        if (completed && Object.keys(ids).length >= 12) grant('collector');
      }
      if (completed && this.landing) {
        var allHigh = true;
        for (sk in this.landing.scores) if (this.landing.scores[sk] <= 85) allHigh = false;
        if (allHigh) grant('ace');
      }
    }
    this.rivalWin = !cause && rivalWon;
    var dailyBonus = 0, dsh = d.daily;
    if (!cause && this.daily && dsh && dsh.date === EW.todayKey() && !dsh.done) dailyBonus = Math.round((base + timeBonus + landingBonus + streakBonus + extras) * 0.5);
    var dt = new Date(), dateStr = dt.getFullYear() + '-' + ('0' + (dt.getMonth() + 1)).slice(-2) + '-' + ('0' + dt.getDate()).slice(-2);
    this.report = {
      contractId: c.id, nameKey: c.nameKey, typeKey: c.typeKey, ok: !cause, cause: cause || null, causeTitleKey: cause ? 'crash.' + cause + '.title' : null,
      causeDescKey: cause ? 'crash.' + cause + '.desc' : null, completed: completed, grade: cause ? 'F' : (this.landing ? this.landing.grade : 'D'),
      gradeScore: this.landing ? this.landing.total : 0, landing: this.landing, scores: this.landing ? this.landing.scores : null, time: this.timer, par: c.par,
      hits: this.hits, totalGates: total, missed: this.missed, earlyLanding: this.earlyLanding, diverted: this.diverted, maxStreak: this.maxStreak, mult: this.mult,
      photoHits: this.photoHits, base: base, timeBonus: timeBonus, landingBonus: landingBonus, streakBonus: streakBonus, extras: extras, thermalBonus: thermalBonus, gp: this.gp ? { place: gpPlace, prize: gpPrize, splits: this.gpSplits.slice(), lastDelta: this.gpLastDelta } : null, featBonus: featBonus,
      totalPay: base + timeBonus + landingBonus + streakBonus + extras + thermalBonus + gpPrize + featBonus + dailyBonus, feats: feats, events: this.events.slice(), samples: this.samples.slice(),
      gates: this.gates.map(function (g) { return { x: g.x, z: g.z, y: g.y, type: g.type, result: g.result, i: g.i }; }),
      rival: this.rival ? { win: this.rivalWin, finishTime: this.rival.finishTime, time: this.timer } : null, engineOffLift: fl ? fl.engOffLift : 0,
      damageAfter: cause ? 100 : (fl ? EW.clamp(fl.damage, 0, 100) : 0), fuelLeft: fl ? fl.fuel : 0, maxAlt: 0, maxSpd: 0, date: dateStr, demo: !!opts.demo,
      startZ: this.startZ, endZ: this.endZ, endDockId: this.endDock.id, startDockId: this.startDock.id, windKt: c.windKt, windFrom: c.windFrom,
      weatherKey: (this.nightReturn && this.phase === 'landing' ? EW.WEATHER.night.labelKey : this.weather.labelKey), distKm: c.distKm, daily: !!this.daily, dailyBonus: dailyBonus, medal: 0,
      festival: !!this.festival, nightReturn: !!this.nightReturn, festivalRings: (this.bonusRings || []).filter(function (r) { return r.taken; }).length,
      radio: this.radio ? { id: this.radio.id, titleKey: this.radio.titleKey, lines: this.radio.lines.slice() } : null,
      photoMoments: (this.photoMoments || []).map(function (m) { return { key: m.key, taken: m.taken }; })
    };
    for (i = 0; i < this.samples.length; i++) {
      if (this.samples[i].alt > this.report.maxAlt) this.report.maxAlt = this.samples[i].alt;
      if (this.samples[i].spd > this.report.maxSpd) this.report.maxSpd = this.samples[i].spd;
    }
    this.report.medal = EW.medalOf(this.report);
    this.report.logEntry = { date: dateStr, contractId: c.id, nameKey: c.nameKey, grade: this.report.grade, pay: this.report.totalPay, time: this.report.time, medal: this.report.medal, daily: !!this.daily, ok: this.report.ok, gp: !!this.gp };
    if (!opts.demo) this.report.next = EW.Save.nextContracts(c.isGP ? 0 : c.id, 2);
    return this.report;
  };

  /* staged flight-recorder report for ?shot=debrief (built by the real report code) */
  EW.makeStagedReport = function (contractId, opts) {
    opts = opts || {};
    var gp = opts.gp === true, c = gp ? EW.gpContract() : EW.contract(contractId || 1), s = new Sortie(c, { difficulty: 'standard' }), sp = s.spawn(), rnd = EW.rng(4242), i, g;
    s.hits = 0; s.missed = 0; s.maxStreak = 0; s.streak = 0; s.bonusCash = 0;
    if (gp) { s.thermalRide = 4.6; s.thermalCash = 64; s.bonusCash = 64; s.timer = 76.4; }
    for (i = 0; i < s.gates.length; i++) {
      g = s.gates[i]; var hit = i !== 3; g.resolved = true; g.result = hit ? 'hit' : 'miss';
      if (hit) { s.hits++; s.streak++; s.maxStreak = Math.max(s.maxStreak, s.streak); } else { s.missed++; s.streak = 0; }
    }
    s.phase = 'landing'; s.gateIdx = s.totalGates; if (!gp) s.timer = 42.6; s.mult = 1.2; s.earlyLanding = false;
    if (gp) {
      s.gpSplits = [{ i: 0, t: 15.8, delta: -0.42 }, { i: 1, t: 24.6, delta: -0.28 }, { i: 2, t: 33.1, delta: 0.35 }, { i: 3, t: 42.4, delta: -0.12 }, { i: 4, t: 51.0, delta: -0.55 }, { i: 5, t: 60.2, delta: 0.18 }, { i: 6, t: 69.1, delta: -0.31 }];
      s.gpLastDelta = -0.31;
      if (s.rival) { s.rival.finished = true; s.rival.finishTime = 78.1; }
    }
    var pts = [{ x: sp.x, y: 0, z: sp.z, v: 0 }];
    for (i = 0; i < s.gates.length; i++) {
      g = s.gates[i];
      if (i === 3) pts.push({ x: g.x + 17, y: g.y - 5, z: g.z, v: 36 });
      else pts.push({ x: g.x + (rnd() - 0.5) * 4, y: g.y + (rnd() - 0.5) * 2.5, z: g.z, v: 35 + rnd() * 7 });
    }
    var az = s.endDock.lane.aimZ, total = pts.length - 1, T = s.timer, k, seg, f, a, b, sm, u, alt;
    pts.push({ x: W.riverX(az - 80) + 1.5, y: 11, z: az - 80, v: 29 }); pts.push({ x: W.riverX(az + 18) + 3.35, y: 0, z: az + 18, v: 28.9 }); pts.push({ x: W.riverX(az + 62) + 2.2, y: 0, z: az + 62, v: 4 });
    total = pts.length - 1;
    for (k = 0; k <= 88; k++) {
      u = k / 88 * total; seg = Math.min(Math.floor(u), total - 1); f = u - seg; a = pts[seg]; b = pts[seg + 1]; sm = f * f * (3 - 2 * f);
      alt = a.y + (b.y - a.y) * sm; if (seg === 0) alt = Math.min(b.y, f * f * b.y * 1.15);
      s.samples.push({ t: T * k / 88, x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, alt: Math.max(0, alt), spd: Math.max(0, a.v + (b.v - a.v) * f) });
    }
    s.events = gp ? [
      { t: 3.8, kind: 'good', key: 'ev.liftoff', vars: {} }, { t: 15.8, kind: 'good', key: 'ev.gpSplit', vars: { n: 1, d: '−0.42' } },
      { t: 24.6, kind: 'good', key: 'ev.gpSplit', vars: { n: 2, d: '−0.28' } }, { t: 33.1, kind: 'info', key: 'ev.gpSplit', vars: { n: 3, d: '+0.35' } },
      { t: 42.4, kind: 'good', key: 'ev.gpSplit', vars: { n: 4, d: '−0.12' } }, { t: 46.5, kind: 'good', key: 'ev.updraft', vars: {} },
      { t: 51.0, kind: 'good', key: 'ev.gpSplit', vars: { n: 5, d: '−0.55' } }, { t: 60.2, kind: 'info', key: 'ev.gpSplit', vars: { n: 6, d: '+0.18' } },
      { t: 69.1, kind: 'good', key: 'ev.gpSplit', vars: { n: 7, d: '−0.31' } }, { t: 75.6, kind: 'good', key: 'ev.touchdown', vars: { g: 'A', b: 115 } }
    ] : [
      { t: 3.8, kind: 'good', key: 'ev.liftoff', vars: {} }, { t: 9.9, kind: 'good', key: 'ev.ring', vars: { n: 1, t: 6, m: '1.1' } },
      { t: 15.6, kind: 'good', key: 'ev.ring', vars: { n: 2, t: 6, m: '1.2' } }, { t: 21.0, kind: 'good', key: 'ev.ring', vars: { n: 3, t: 6, m: '1.3' } },
      { t: 25.4, kind: 'bad', key: 'ev.ringMiss', vars: {} }, { t: 29.6, kind: 'good', key: 'ev.ring', vars: { n: 5, t: 6, m: '1.1' } },
      { t: 34.0, kind: 'good', key: 'ev.ring', vars: { n: 6, t: 6, m: '1.2' } }, { t: 40.9, kind: 'good', key: 'ev.touchdown', vars: { g: 'A', b: 115 } }
    ];
    // graded A with every sub-score above 85
    var ldz = 18, ldev = 3.35, lsink = 1.48, lspd = 28.9, lroll = 0.05, lp = 0.04, sc = scoreLanding(lsink, lspd, lroll, lp, ldz, ldev, true);
    s.landing = {
      dockId: s.endDock.id, dockKey: s.endDock.nameKey, grade: sc.grade, total: Math.round(sc.total), inLane: true, dz: ldz, dev: ldev, sink: lsink, speed: lspd,
      roll: lroll, pitch: lp, time: 41.9, scores: sc.scores, bonus: Math.round(EW.GRADE_BONUS[sc.grade]), x: W.riverX(az + ldz) + ldev, z: az + ldz
    };
    var rep = s.finish({ engOffLift: 0, fuel: 17.5, damage: 6 }, null, { demo: true, owned: gp ? { first: true } : {} });
    rep.next = gp ? [6, 9] : [2, 6];
    rep.logEntry = { date: rep.date, contractId: c.id, nameKey: c.nameKey, grade: rep.grade, pay: rep.totalPay, time: rep.time, medal: rep.medal, daily: false, ok: true, gp: gp };
    return rep;
  };
  EW.makeGPStagedReport = function () { return EW.makeStagedReport(0, { gp: true }); };
})();
