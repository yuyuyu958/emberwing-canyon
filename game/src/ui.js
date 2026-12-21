/* ==========================================================================
   EMBERWING — ui.js
   DOM screens over the live 3D scene: title cover, 12-contract board,
   hangar (refits / liveries / repair / fuel planning), settings, pause and
   the designed flight-recorder debrief with route trace and profile graph.
   ========================================================================== */
(function () {
  'use strict';
  var EW = window.EW, T = EW.t, Save = EW.Save;
  var UI = (EW.UI = { current: 'title', report: null, app: null, lastArg: null });

  function $(id) { return document.getElementById(id); }
  function t(k, v) { return T(k, v); }
  function stars(n) { var s = ''; for (var i = 0; i < 3; i++) s += i < n ? '★' : '<i>★</i>'; return '<span class="stars">' + s + '</span>'; }
  function dirName(deg) {
    var d = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return T('wd.' + d[Math.round(((deg % 360 + 360) % 360) / 45) % 8]);
  }
  function statusBadge(c, idx) {
    var comp = Save.d.completed[c.id];
    if (comp) return '<span class="c-badge ok">' + t('board.doneG', { g: comp.grade || '✓' }) + '</span>';
    if (!Save.isUnlocked(idx)) return '<span class="c-badge lock">' + t('board.locked', { n: 3 }) + '</span>';
    return '<span class="c-badge ok" style="background:rgba(255,179,71,.16);color:#ffd88f">' + t('board.available') + '</span>';
  }
  function contractSub(c) { return t(c.typeKey) + ' · ' + t('board.km', { d: c.distKm.toFixed(2) }) + ' · ' + t('board.par', { t: EW.fmtTime(c.par) }); }
  function medalSym(n) { return n ? ['', '●', '◆', '★'][n] : ''; }
  function medalTag(n) { return n ? '<span class="medal m' + n + '">' + medalSym(n) + ' ' + t('medal.' + n) + '</span>' : ''; }
  function controlsHTML() {
    var list = [
      ['W / ↑', 'ctl.up'], ['S / ↓', 'ctl.down'], ['A D / ← →', 'ctl.bank'], ['Q / E', 'ctl.rudder'],
      ['Shift / Ctrl', 'ctl.fine'], ['Space', 'ctl.space'], ['F', 'ctl.flaps'], ['B', 'ctl.brake'],
      ['G', 'ctl.drop'], ['C', 'ctl.cam'], ['M', 'ctl.map'], ['P', 'ctl.photo'], ['L', 'ctl.lang'], ['Mouse', 'ctl.mouse']
    ];
    return list.map(function (x, i) { return '<span class="ctl' + (i === 0 ? ' hot' : '') + '"><b>' + x[0] + '</b>' + t(x[1]) + '</span>'; }).join('');
  }

  /* ======================================================================
     TITLE
     ====================================================================== */
  function renderTitle() {
    var d = Save.d, sel = EW.clamp(d.selected | 0, 0, 11), di = EW.dailyInfo();
    if (!Save.isUnlocked(sel)) sel = 0;
    var rows = [sel], i;
    for (i = 0; i < 12 && rows.length < 3; i++) { var j = (sel + i) % 12; if (j !== sel && Save.isUnlocked(j)) rows.push(j); }
    var list = rows.map(function (idx) {
      var c = EW.Contracts[idx], comp = d.completed[c.id];
      return '<div class="c-row click' + (idx === sel ? ' sel' : '') + '" data-act="select" data-i="' + idx + '">' +
        '<div class="c-num">' + String(c.id).padStart(2, '0') + '</div>' +
        '<div><div class="c-name">' + t(c.nameKey) + '</div><div class="c-sub">' + contractSub(c) + ' · ' + t(EW.WEATHER[c.weather].labelKey) + (comp && comp.medals ? ' · <span class="medal m' + comp.medals + '">' + medalSym(comp.medals) + '</span>' : '') + '</div></div>' +
        '<div class="c-pay"><b>$' + c.pay + '</b>' + stars(c.diff) + '</div></div>';
    }).join('');
    var fi = EW.festivalInfo();
    $('s-title').innerHTML =
      '<div class="frame">' +
      '<div class="hero-title"><div class="eyebrow">' + t('title.eyebrow') + '</div>' +
      '<h1 class="logo"><span class="ember">EMBER</span><span class="wing">WING</span></h1>' +
      '<div class="title-sub">' + t('brand.sub') + '</div><div class="title-rule"></div></div>' +
      '<div class="title-credit"><b>' + t('title.credit1') + '</b>' + t('title.credit2') + '</div>' +
      '<aside class="board-panel">' +
      '<div class="bp-head"><div class="bp-title">' + t('title.board') + '</div><div class="bp-count">' + String(Save.completedCount()).padStart(2, '0') + ' / 12</div></div>' +
      '<div class="bp-career"><span class="chip amber">★ ' + t(Save.rankKey()) + '</span><span class="chip">$' + EW.fmtMoney(d.money) + '</span><span class="chip mint">✈ ' + Save.completedCount() + ' / 12</span></div>' +
      '<div class="bp-daily click' + (di.done ? ' done' : '') + '" data-act="daily"><span class="d-tag">' + t('daily.tag') + '</span><span class="d-name">' + t(di.contract.nameKey) + '</span><span class="d-pay">' + (di.done ? t('daily.done') : t('daily.fly')) + '</span></div>' +
      '<div class="bp-list">' + list + '</div>' +
      '<div class="bp-actions"><button class="btn ghost" data-act="screen" data-s="board">' + t('title.all') + '</button>' +
      '<button class="btn ghost" data-act="screen" data-s="hangar">' + t('title.hangar') + '</button>' +
      '<button class="btn ghost" data-act="screen" data-s="logbook">' + t('title.log') + '</button>' +
      '<button class="btn ghost" data-act="screen" data-s="settings">' + t('title.settings') + '</button></div>' +
      '<div class="press-enter click" data-act="start"><kbd>ENTER</kbd> ' + t('title.press') + '</div>' +
      '</aside>' +
      '<div class="controls-strip">' + controlsHTML() + '</div>' +
      '</div>';
  }

  /* ======================================================================
     CONTRACT BOARD (all 12)
     ====================================================================== */
  function renderBoard() {
    var d = Save.d, sel = EW.clamp(d.selected | 0, 0, 11), c0 = EW.Contracts[sel], di = EW.dailyInfo();
    var cards = EW.Contracts.map(function (c, idx) {
      var comp = d.completed[c.id], locked = !Save.isUnlocked(idx);
      return '<div class="c-card click' + (idx === sel ? ' sel' : '') + (locked ? ' locked' : '') + (comp ? ' done' : '') + '" data-act="select" data-i="' + idx + '">' +
        '<div class="c-top"><span class="c-idx">CONTRACT ' + String(c.id).padStart(2, '0') + '</span><span class="c-type ' + c.type + '">' + t(c.typeKey) + '</span></div>' +
        '<div class="c-title">' + t(c.nameKey) + '</div><div class="c-desc">' + t(c.descKey) + '</div>' +
        '<div class="c-stats"><span>' + t('board.km', { d: c.distKm.toFixed(2) }) + '</span><span>' + t('board.par', { t: EW.fmtTime(c.par) }) + '</span><span>' + t('board.wind', { d: dirName(c.windFrom), s: c.windKt }) + '</span><span>' + t(EW.WEATHER[c.weather].labelKey) + '</span>' + (c.nightReturn ? '<span>☾ ' + t('wx.night') + '</span>' : '') + '</div>' +
        '<div class="c-foot"><b>$' + c.pay + '</b>' + stars(c.diff) + (comp && comp.medals ? medalTag(comp.medals) : '') + statusBadge(c, idx) + '</div></div>';
    }).join('');
    var locked = !Save.isUnlocked(sel);
    $('s-board').innerHTML =
      '<div class="frame"><div class="sh-head"><div><div class="sh-title">' + t('board.title').split(' ')[0] + ' <em>' + (t('board.title').split(' ')[1] || '') + '</em></div>' +
      '<div class="sh-sub">' + t('board.sub', { done: Save.completedCount(), rank: t(Save.rankKey()), money: EW.fmtMoney(d.money) }) + '</div></div>' +
      '<div class="sh-right">' + (EW.festivalInfo().active ? '<span class="chip amber">✹ ' + t('festival.badge') + '</span>' : '') + '<button class="btn crim sm" data-act="gp">🏆 ' + t('gp.cta') + '</button><button class="btn ghost sm daily-btn" data-act="daily">' + t('daily.tag') + ' · ' + t(di.contract.nameKey) + ' · ' + (di.done ? t('daily.done') : '+' + Math.round((di.bonus - 1) * 100) + '%') + '</button><button class="btn ghost sm" data-act="screen" data-s="title">← ' + t('board.back') + '</button></div></div>' +
      '<div class="c-grid">' + cards + '</div>' +
      '<div class="board-foot"><div class="board-detail"><b>' + t(c0.nameKey) + '</b> — ' + t(c0.descKey) + ' ' +
      '<span class="muted">(' + t('board.km', { d: c0.distKm.toFixed(2) }) + ' · ' + t('board.par', { t: EW.fmtTime(c0.par) }) + ' · ' + t('board.wind', { d: dirName(c0.windFrom), s: c0.windKt }) + ' · ' + t(EW.WEATHER[c0.weather].labelKey) + ')</span></div>' +
      '<button class="btn" data-act="start"' + (locked ? ' disabled' : '') + '>' + t('board.fly') + '</button></div>' +
      '</div>';
  }

  /* ======================================================================
     HANGAR
     ====================================================================== */
  function renderHangar() {
    var d = Save.d, i;
    var upgrades = EW.UPGRADE_KEYS.map(function (k) {
      var lv = EW.clamp(d.upgrades[k] | 0, 0, 3), costs = EW.UPGRADE_COST[k], max = lv >= 3, cost = costs[Math.min(lv, 2)];
      var pips = '';
      for (var q = 0; q < 3; q++) pips += '<i class="' + (q < lv ? 'on' : '') + '"></i>';
      var ic = ({ engine: '⚙', floats: '⛵', paint: '✦' })[k] || '✦';
      var btn = max ? '<button class="btn ghost sm" disabled>' + t('upgrade.max') + '</button>'
        : '<button class="btn sm" data-act="upgrade" data-k="' + k + '">' + t('upgrade.buy', { c: cost }) + '</button>';
      return '<div class="upg k-' + k + '"><div class="uic">' + ic + '</div><div class="ubody"><div class="unm">' + t('upgrade.' + k + '.name') +
        '<span class="utier">' + t('upgrade.tier', { n: lv }) + '</span><span class="pips">' + pips + '</span></div><div class="uds">' + t('upgrade.' + k + '.desc') + '</div></div>' + btn + '</div>';
    }).join('');
    var mods = Save.mods(0);
    var bstats = [
      ['upgrade.stat.thrust', (mods.thrust - 1) / 0.5, '×' + mods.thrust.toFixed(2)],
      ['upgrade.stat.floats', (mods.floatsMul - 1) / 0.45, '×' + mods.floatsMul.toFixed(2)],
      ['upgrade.stat.aero', (1 - mods.dragMul) / 0.15, '×' + mods.dragMul.toFixed(2)],
      ['upgrade.stat.fuel', (mods.tankMul - 1) / 0.45, '×' + mods.tankMul.toFixed(2)]
    ];
    var buildHTML = bstats.map(function (bs) {
      return '<div class="bstat"><label>' + t(bs[0]) + '</label><div class="bbar"><i style="width:' + Math.round(EW.clamp(bs[1], 0.06, 1) * 100) + '%"></i></div><b>' + bs[2] + '</b></div>';
    }).join('');
    var refits = EW.REFIT_KEYS.map(function (k, idx) {
      var owned = !!d.refits[k], cost = EW.REFIT_COST[k], ic = ['⛽', '⚙', '⛵', '☀', '🌡'][idx] || '✦';
      var btn = owned ? '<button class="btn ghost sm" disabled>' + t('hangar.owned') + '</button>'
        : '<button class="btn sm" data-act="refit" data-k="' + k + '">' + t('hangar.buy', { c: cost }) + '</button>';
      return '<div class="refit"><div class="ic">' + ic + '</div><div><div class="nm">' + t('refit.' + k + '.name') + '<span class="lv"><i class="' + (owned ? 'on' : '') + '"></i></span></div><div class="ds">' + t('refit.' + k + '.desc') + '</div></div>' + btn + '</div>';
    }).join('');
    var sw = {
      sunset: 'linear-gradient(135deg,#c62a3a 0 32%,#f7e8ca 32% 70%,#ffb347 70%)',
      crimson: 'linear-gradient(135deg,#cc2c36 0 58%,#ffe9c4 58% 80%,#ffbe5a 80%)',
      teal: 'linear-gradient(135deg,#18808a 0 55%,#faeed6 55% 80%,#ffc460 80%)',
      storm: 'linear-gradient(135deg,#4c4856 0 60%,#ffa84a 60% 80%,#e8e0d0 80%)'
    };
    var liveries = ['sunset', 'crimson', 'teal', 'storm'].map(function (k) {
      var owned = d.liveries.indexOf(k) >= 0, cur = d.livery === k, cost = EW.LIVERY_COST[k];
      var sub = cur ? t('hangar.selected') : owned ? t('hangar.owned') : '$' + cost;
      return '<div class="livery click' + (cur ? ' sel' : '') + (owned ? '' : ' owned-yet') + '" data-act="livery" data-k="' + k + '"><div class="swatch" style="background:' + sw[k] + '"></div><div class="ln">' + t('livery.' + k) + '</div><div class="lp">' + sub + '</div></div>';
    }).join('');
    var dmg = Math.round(EW.clamp(d.damage, 0, 100)), rc = Save.repairCost();
    var repBtn = rc > 0 ? '<button class="btn sm" data-act="repair">' + t('hangar.repairBtn', { c: rc }) + '</button>' : '<button class="btn ghost sm" disabled>100%</button>';
    var fuelBtns = [0.4, 0.6, 0.8, 1.0].map(function (f) {
      return '<button class="' + (Math.abs(d.fuelLoad - f) < 0.02 ? 'on' : '') + '" data-act="fuel" data-v="' + f + '">' + Math.round(f * 100) + '%</button>';
    }).join('');
    var tankKg = Math.round(60 * (1 + 0.45 * d.refits.tanks) * d.fuelLoad);
    var upTiers = (d.upgrades.engine || 0) + (d.upgrades.floats || 0) + (d.upgrades.paint || 0);
    $('s-hangar').innerHTML =
      '<div class="frame"><div class="sh-head"><div><div class="sh-title">' + t('hangar.title') + '</div><div class="sh-sub">' + t('hangar.sub') + '</div></div>' +
      '<div class="sh-right"><span class="chip amber">' + t('hangar.money', { m: EW.fmtMoney(d.money) }) + '</span><span class="chip mint">★ ' + t(Save.rankKey()) + '</span><button class="btn ghost sm" data-act="screen" data-s="title">← ' + t('hangar.back') + '</button></div></div>' +
      '<div class="two-col"><div class="stack">' +
      '<div class="panel up-panel"><h3>' + t('hangar.upgrades') + '<span class="up-count">' + upTiers + ' / 9</span></h3>' + upgrades + '</div>' +
      '<div class="panel"><h3>' + t('hangar.build') + '<span class="up-count">' + t('hangar.money', { m: EW.fmtMoney(d.money) }) + '</span></h3><div class="build-grid">' + buildHTML + '</div></div>' +
      '<div class="panel"><h3>' + t('hangar.liveries') + '</h3><div class="livery-row">' + liveries + '</div></div>' +
      '<div class="panel" style="display:flex;flex-direction:column;gap:6px"><div style="display:flex;gap:6px;flex-wrap:wrap">' +
      '<span class="chip amber">★ ' + t(Save.rankKey()) + '</span><span class="chip">' + Save.completedCount() + ' / 12 ' + t('board.titleBadge') + '</span><span class="chip mint">' + Object.keys(d.feats || {}).length + ' / ' + EW.FEATS.length + ' feats</span></div>' +
      '<div style="font:600 11.5px/1.35 \'Segoe UI\',sans-serif;color:#ffe6c2">✈ ' + t('hangar.hint') + '</div></div>' +
      '</div><div class="stack">' +
      '<div class="panel"><h3>' + t('hangar.refits') + '</h3><div class="refit-grid">' + refits + '</div></div>' +
      '<div class="panel"><h3>' + t('hangar.repair') + '</h3><div style="display:flex;justify-content:space-between;align-items:center"><div style="font:700 14px \'Segoe UI\',sans-serif;color:#fff2dd">' + t('hangar.sound') + ' · ' + (100 - dmg) + '%</div>' + repBtn + '</div>' +
      '<div class="meter"><i style="width:' + (100 - dmg) + '%"></i></div><div class="ds" style="font:600 11px/1.3 \'Segoe UI\',sans-serif;color:#ebcfa9">' + t('hangar.dmgTxt', { d: dmg }) + '</div></div>' +
      '<div class="panel"><h3>' + t('hangar.fuel') + '</h3><div class="seg">' + fuelBtns + '</div>' +
      '<div style="margin-top:6px;font:800 13.5px \'Segoe UI\',sans-serif;color:#ffd27a">' + t('hangar.fuelL', { p: Math.round(d.fuelLoad * 100), kg: tankKg }) + '</div>' +
      '<div class="ds" style="font:600 11px/1.3 \'Segoe UI\',sans-serif;color:#ebcfa9;margin-top:3px">' + t('hangar.fuelNote') + '</div></div>' +
      '</div></div></div>';
  }

  /* ======================================================================
     PILOT LOGBOOK
     ====================================================================== */
  function renderLogbook() {
    var d = Save.d, log = d.log || [];
    var cards = EW.Contracts.map(function (c, idx) {
      var comp = d.completed[c.id];
      var sub = comp ? t('board.doneG', { g: comp.grade || '✓' }) + ' · $' + EW.fmtMoney(comp.pay) + ' · ' + EW.fmtTime(comp.time)
        : Save.isUnlocked(idx) ? t('board.available') : t('board.locked', { n: 3 });
      return '<div class="lb-card' + (comp ? ' done' : '') + '"><div class="lb-c-num">' + String(c.id).padStart(2, '0') + '</div>' +
        '<div class="lb-c-body"><div class="lb-c-name">' + t(c.nameKey) + '</div><div class="lb-c-sub">' + sub + '</div></div>' +
        '<div class="lb-medal">' + (comp && comp.medals ? '<span class="medal m' + comp.medals + '">' + medalSym(comp.medals) + '</span>' : '<span class="medal m0">·</span>') + '</div></div>';
    }).join('');
    var rows = log.length ? log.slice(0, 10).map(function (e) {
      var nm = t(e.nameKey || ('c' + e.contractId + '.name'));
      return '<div class="lb-row' + (e.ok ? '' : ' bad') + '"><span class="lb-date">' + e.date + '</span>' +
        '<span class="lb-name">' + nm + (e.daily ? ' <em>' + t('lb.dailyTag') + '</em>' : '') + '</span>' +
        '<span class="lb-grade">' + (e.ok ? e.grade : 'F') + '</span>' +
        (e.medal ? '<span class="medal m' + e.medal + '">' + medalSym(e.medal) + '</span>' : '<span></span>') +
        '<span class="lb-pay">$' + EW.fmtMoney(e.pay) + '</span><span class="lb-time">' + EW.fmtTime(e.time) + '</span></div>';
    }).join('') : '<div class="lb-empty">' + t('lb.none') + '</div>';
    $('s-logbook').innerHTML =
      '<div class="frame"><div class="sh-head"><div><div class="sh-title">' + t('lb.title') + '</div><div class="sh-sub">' + t('lb.sub') + '</div></div>' +
      '<div class="sh-right"><button class="btn ghost sm" data-act="screen" data-s="title">← ' + t('lb.back') + '</button></div></div>' +
      '<div class="lb-grid"><div class="panel"><h3>' + t('lb.medals') + '</h3><div class="lb-cards">' + cards + '</div></div>' +
      '<div class="panel"><h3>' + t('lb.career') + '</h3><div class="bp-career">' +
      '<span class="chip amber">★ ' + t(Save.rankKey()) + '</span><span class="chip">$' + EW.fmtMoney(d.money) + '</span>' +
      '<span class="chip mint">✈ ' + (d.totalFlights || 0) + '</span><span class="chip">✦ ' + Object.keys(d.feats || {}).length + ' / ' + EW.FEATS.length + '</span></div>' +
      '<h3 style="margin-top:12px">' + t('lb.recent') + '</h3><div class="lb-rows">' + rows + '</div></div></div></div>';
  }

  /* ======================================================================
     SETTINGS
     ====================================================================== */
  function renderSettings() {
    var s = Save.d.settings;
    function seg(setting, opts) {
      return '<div class="seg">' + opts.map(function (o) {
        return '<button class="' + (String(s[setting]) === String(o[0]) ? 'on' : '') + '" data-act="setting" data-k="' + setting + '" data-v="' + o[0] + '">' + t(o[1]) + '</button>';
      }).join('') + '</div>';
    }
    $('s-settings').innerHTML =
      '<div class="frame"><div class="sh-head"><div><div class="sh-title">' + t('set.title') + '</div><div class="sh-sub">' + t('set.sub') + '</div></div>' +
      '<div class="sh-right"><button class="btn ghost sm" data-act="screen" data-s="title">← ' + t('set.back') + '</button></div></div>' +
      '<div class="panel" style="max-width:860px;margin:8px auto 0;padding:12px 28px 18px">' +
      '<div class="set-row"><label>' + t('set.diff') + '</label>' + seg('difficulty', [['easy', 'set.easy'], ['standard', 'set.standard'], ['ace', 'set.ace']]) + '</div>' +
      '<div class="set-row"><label>' + t('set.hud') + '</label>' + seg('hudScale', [['0.9', '90%'], ['1', '100%'], ['1.1', '110%']]) + '</div>' +
      '<div class="set-row"><label>' + t('set.volume') + '</label><div style="display:flex;align-items:center;gap:12px"><input id="set-vol" type="range" min="0" max="100" value="' + Math.round(s.volume * 100) + '"><b id="set-vol-v" style="font:800 15px \'Segoe UI\',sans-serif;color:#ffd27a;min-width:42px;text-align:right">' + Math.round(s.volume * 100) + '%</b></div></div>' +
      '<div class="set-row"><label>' + t('set.mute') + '</label>' + seg('mute', [['false', 'set.off'], ['true', 'set.on']]) + '</div>' +
      '<div class="set-row"><label>' + t('set.invert') + '</label>' + seg('invertPitch', [['false', 'set.off'], ['true', 'set.on']]) + '</div>' +
      '<div class="set-row"><label>' + t('set.lang') + '</label>' + seg('lang', [['en', 'English'], ['zh', '中文']]) + '</div>' +
      '<div style="margin-top:12px;font:600 12.5px/1.5 \'Segoe UI\',sans-serif;color:#ebcfa9">' + t('set.note') + '</div>' +
      '</div></div>';
  }

  /* ======================================================================
     PAUSE
     ====================================================================== */
  function renderPause() {
    var app = UI.app, so = app && app.sortie, c = so ? so.c : null;
    $('s-pause').innerHTML =
      '<div class="frame"><div class="dim-bg"></div><div class="pause-box">' +
      '<h2>' + t('pause.title') + '</h2>' +
      '<div class="sh-sub">' + (c ? t(c.nameKey) + ' · ' + EW.fmtTime(so.timer) : '') + '</div>' +
      '<div class="pause-controls">' + controlsHTML() + '</div>' +
      '<div class="pause-actions"><button class="btn" data-act="resume">' + t('pause.resume') + '</button>' +
      '<button class="btn ghost" data-act="restart">' + t('pause.restart') + '</button>' +
      '<button class="btn ghost" data-act="photo">' + t('pause.photo') + '</button>' +
      '<button class="btn ghost" data-act="lang">' + t('pause.lang') + '</button>' +
      '<button class="btn ghost" data-act="quit">' + t('pause.quit') + '</button></div>' +
      '</div></div>';
  }

  /* ======================================================================
     DEBRIEF — flight recorder report
     ====================================================================== */
  function renderDebrief(rep) {
    if (!rep) return;
    UI.report = rep;
    var ok = rep.ok, c = rep.gp ? EW.gpContract() : EW.contract(rep.contractId);
    var verdict = rep.gp ? (ok ? t('db.verdictWin') : t('db.verdictCrash')) : (ok ? t('db.verdictOk') : t('db.verdictCrash'));
    var vcol = ok ? '#6fe6bd' : '#ff8a78';
    // --- grade / crash card ---
    var gradeCard;
    if (!ok) {
      gradeCard = '<div class="rcard" style="padding:0"><div class="crash-box"><h4>' + t('db.crashWhat') + '</h4>' +
        '<div class="ct">' + t(rep.causeTitleKey) + '</div><div class="cd">' + t(rep.causeDescKey) + '</div>' +
        '<div class="cd" style="margin-top:10px;color:#ffd0a8">' + t('db.events') + ' · ' + EW.fmtTime(rep.time) + ' / ' + t('db.parLabel') + ' ' + EW.fmtTime(rep.par) + '</div></div></div>';
    } else {
      var lg = rep.landing, sc = rep.scores || { touch: 0, sink: 0, center: 0, speed: 0, spray: 0 };
      var gTxt = { S: 'db.gradeS', A: 'db.gradeA', B: 'db.gradeB', C: 'db.gradeC', D: 'db.gradeD', F: 'db.gradeF' }[rep.grade] || 'db.gradeD';
      function sub(labelKey, val) {
        return '<div class="subscore"><label>' + t(labelKey) + '</label><div class="bar"><i style="width:' + EW.clamp(val, 0, 100) + '%"></i></div><b>' + Math.round(val) + '</b></div>';
      }
      gradeCard = '<div class="rcard"><h3>' + t('db.grade') + '<span>' + (lg && lg.dockKey ? t(lg.dockKey) : '') + '</span></h3>' +
        '<div class="grade-wrap"><div class="grade-letter">' + rep.grade + '</div><div class="grade-meta"><div class="gt">' + t(gTxt) + '</div>' +
        '<div class="gs">' + (lg ? EW.t('hud.sink') + ' ' + lg.sink.toFixed(1) + ' m/s · ' + Math.round(lg.speed * 1.94384) + ' kt · ' + (lg.dev).toFixed(1) + ' m ' + t('db.center').toLowerCase() : '') +
        (rep.diverted ? ' · ' + t('ev.divert', { dock: '' }) : '') + '</div>' +
        (rep.medal ? '<div style="margin-top:5px">' + medalTag(rep.medal) + '</div>' : '') + '</div></div>' +
        sub('db.touch', sc.touch) + sub('db.sink', sc.sink) + sub('db.center', sc.center) + sub('db.speed', sc.speed) + sub('db.spray', sc.spray) + '</div>';
    }
    // --- pay card ---
    var payRows = '';
    function prow(label, amt, cls) { payRows += '<div class="pay-row' + (cls ? ' ' + cls : '') + '"><span>' + label + '</span><b>' + (amt < 0 ? '−$' + EW.fmtMoney(-amt) : '+$' + EW.fmtMoney(amt)) + '</b></div>'; }
    if (!ok) {
      payRows += '<div class="pay-row"><span>' + t('db.crashPay') + '</span><b>+$' + EW.fmtMoney(rep.base) + '</b></div>';
    } else {
      prow(t('db.base'), rep.base);
      prow(t('db.time'), rep.timeBonus);
      prow(t('db.land'), rep.landingBonus);
      prow(t('db.streak'), rep.streakBonus);
      if (rep.extras) prow(t('db.extras'), rep.extras);
      if (rep.thermalBonus) prow(t('db.thermal'), rep.thermalBonus);
      if (rep.gp && rep.gp.prize) prow(t('db.podium'), rep.gp.prize);
      if (rep.featBonus) prow(t('db.feat'), rep.featBonus);
      if (rep.dailyBonus) prow(t('db.daily'), rep.dailyBonus);
    }
    var rivalRow = '', podiumHTML = '';
    if (rep.gp) {
      var pl = rep.gp.place || 3, rf = rep.rival && rep.rival.finishTime;
      var r1, r2;
      if (pl === 1) {
        r1 = ['1', t('gp.you') + ' · ' + EW.fmtTime(rep.time), 'p1'];
        r2 = ['2', t('hud.rivalName') + (rf ? ' · ' + EW.fmtTime(rf) : ''), 'p2'];
      } else {
        r1 = ['1', t('hud.rivalName') + (rf ? ' · ' + EW.fmtTime(rf) : ''), 'p1'];
        r2 = [String(pl), t('gp.you') + ' · ' + EW.fmtTime(rep.time), 'p' + pl];
      }
      podiumHTML = '<div class="podium-row">' +
        '<span class="podium ' + r1[2] + '"><b>' + r1[0] + '</b>' + r1[1] + '</span>' +
        '<span class="podium ' + r2[2] + '"><b>' + r2[0] + '</b>' + r2[1] + '</span>' +
        '<span class="podium-badge">🏆 ' + t('gp.p' + pl) + '</span></div>';
    }
    if (rep.rival && !rep.gp) rivalRow = '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap"><span class="chip ' + (rep.rival.win ? 'mint' : 'crim') + '">' + t('hud.rivalName') + (rep.rival.win ? ' · WIN' : ' · LOSS') + '</span><span class="chip">' + EW.fmtTime(rep.rival.finishTime || rep.time) + '</span></div>';
    var payCard = '<div class="rcard"><h3>' + t('db.pay') + '<span>' + t('db.hits', { h: rep.hits, n: rep.totalGates }) + ' · ' + EW.fmtTime(rep.time) + '</span></h3>' + payRows +
      '<div class="pay-total"><span>' + t('db.total') + '</span><b>$' + EW.fmtMoney(rep.totalPay) + '</b></div>' + podiumHTML + rivalRow + '</div>';
    // --- feats ---
    var feats = rep.feats && rep.feats.length ? rep.feats.map(function (f) {
      return '<div class="feat"><div class="fi">' + (EW.FEAT_ICON[f.id] || '✦') + '</div><div><div class="fn">' + t(f.nameKey) + '</div><div class="fd">' + t(f.descKey) + '</div></div><div class="fb">+$' + f.bonus + '</div></div>';
    }).join('') : '<div style="font:600 13px/1.4 \'Segoe UI\',sans-serif;color:#ebcfa9;padding:8px 2px">' + t('db.featsNone') + '</div>';
    // --- events ---
    var evs = rep.events && rep.events.length ? rep.events.slice(-10).map(function (e) {
      var str = '';
      try { str = T(e.key, e.vars); } catch (er) { str = e.key; }
      return '<div class="ev' + (e.kind === 'bad' ? ' bad' : '') + '"><time>' + EW.fmtTime(e.t) + '</time><span>' + str + '</span></div>';
    }).join('') : '<div class="ev"><time>00:00</time><span>—</span></div>';
    // --- logbook entry & radio chapter ---
    var le = rep.logEntry || (Save.d.log && Save.d.log[0]);
    var logHTML = le ? '<div class="lb-mini"><div class="lm-top"><span class="lb-date">' + le.date + '</span>' +
      (le.medal ? '<span class="medal m' + le.medal + '">' + medalSym(le.medal) + ' ' + t('medal.' + le.medal) + '</span>' : '<span class="medal m0">·</span>') + '</div>' +
      '<div class="lm-name">' + t(le.nameKey || ('c' + le.contractId + '.name')) + (le.daily ? ' <em>' + t('lb.dailyTag') + '</em>' : '') + '</div>' +
      '<div class="lm-stats"><b>' + le.grade + '</b><span>$' + EW.fmtMoney(le.pay) + '</span><span>' + EW.fmtTime(le.time) + '</span></div></div>'
      : '<div class="lb-empty">' + t('lb.none') + '</div>';
    var rc = rep.radio || (rep.gp ? null : EW.radioChapterFor(rep.contractId));
    var radioHTML = rc ? '<div class="radio-mini"><div class="rm-title">' + t(rc.titleKey) + '</div>' +
      rc.lines.slice(0, 2).map(function (k) { return '<div class="rm-line">' + t(k) + '</div>'; }).join('') + '</div>'
      : '<div class="radio-mini"><div class="rm-title">🏆 ' + t('gp.title') + '</div><div class="rm-line">' + t('gp.desc') + '</div></div>';
    var sideHead = rep.gp ? t('gp.podium') : t('db.radio');
    var sideSpan = rep.gp ? ('🏆 ' + t('gp.p' + (rep.gp.place || 3)).split(' · ')[0]) : ('#' + (rc ? rc.id : 1));
    var logCard = '<div class="rcard"><h3 style="letter-spacing:.09em">' + t('db.logbook') + '<span>' + t(Save.rankKey()) + '</span></h3><div class="log-mini-wrap">' + logHTML + '</div>' +
      '<h3 style="margin-top:7px">' + sideHead + '<span>' + sideSpan + '</span></h3>' + radioHTML + '</div>';
    // --- next sorties ---
    var nextIds = rep.next || [];
    var nextHTML = nextIds.length ? nextIds.map(function (id) {
      var nc = EW.contract(id);
      return '<div class="next-card click" data-act="fly" data-i="' + (id - 1) + '"><div class="nc-i">' + String(id).padStart(2, '0') + '</div><div style="min-width:0"><div class="nc-n">' + t(nc.nameKey) + '</div><div class="nc-m">' + t(nc.typeKey) + ' · ' + t('board.km', { d: nc.distKm.toFixed(2) }) + ' · $' + nc.pay + ' · ' + stars(nc.diff) + '</div></div></div>';
    }).join('') : '<div style="font:600 13px \'Segoe UI\',sans-serif;color:#ebcfa9;padding:10px">' + t('db.nextNone') + '</div>';
    var nextBtn = nextIds.length ? '<button class="btn" data-act="fly" data-i="' + (nextIds[0] - 1) + '">' + t('db.continue') + '</button>' : '';
    $('s-debrief').innerHTML =
      '<div class="frame">' +
      '<div class="rb-head"><div><div class="rb-kicker">' + t('db.kicker') + '</div>' +
      '<div class="rb-title"><span style="color:' + vcol + '">' + verdict + '</span> — <em>' + t(rep.nameKey) + '</em></div></div>' +
      '<div class="rb-right"><b>$' + EW.fmtMoney(rep.totalPay) + '</b>' + t('db.pilot') + ': ' + t(Save.rankKey()) + ' · ' + rep.date + ' · ' + EW.fmtTime(rep.time) + ' / ' + t('db.parLabel') + ' ' + EW.fmtTime(rep.par) + '</div></div>' +
      '<div class="rb-grid1">' +
      '<div class="rcard"><h3>' + t('db.route') + '<span>' + t(rep.weatherKey) + ' · ' + rep.windKt + ' kt</span></h3><canvas id="rb-map" style="width:428px;height:234px"></canvas></div>' +
      gradeCard + payCard + '</div>' +
      '<div class="rb-grid2">' +
      '<div class="rcard"><h3>' + t('db.profile') + '<span>' + t('db.profileSub') + '</span></h3><canvas id="rb-graph" style="width:380px;height:166px"></canvas></div>' +
      '<div class="rcard"><h3>' + t('db.feats') + '<span>' + (rep.feats ? rep.feats.length : 0) + '</span></h3><div class="feat-list">' + feats + '</div></div>' +
      '<div class="rcard"><h3>' + t('db.events') + '<span>' + (rep.engineOffLift > 1 ? t('db.engOff', { s: Math.round(rep.engineOffLift) }) : '') + '</span></h3><div class="ev-list">' + evs + '</div></div>' +
      logCard + '</div>' +
      '<div class="rb-grid3"><div class="rcard" style="padding:7px 10px;display:flex;gap:8px;align-items:stretch"><div style="writing-mode:vertical-rl;transform:rotate(180deg);font:800 10px \'Segoe UI\',sans-serif;letter-spacing:.16em;color:#ffcf8a;text-align:center;padding:2px 0">' + t('db.next') + '</div><div class="rb-next">' + nextHTML + '</div></div>' +
      '<div class="rb-actions">' + nextBtn + '<button class="btn ghost" data-act="retry">' + t('db.retry') + '</button><button class="btn ghost" data-act="screen" data-s="hangar">' + t('db.hangar') + '</button><button class="btn ghost" data-act="screen" data-s="board">' + t('db.board') + '</button></div></div>' +
      '</div>';
    // the writeup needs the card height compact for row 3
    var rc3 = document.querySelector('#s-debrief .rb-grid3 .rcard'); if (rc3) rc3.style.height = '78px';
    drawReportMap($('rb-map'), rep);
    drawReportGraph($('rb-graph'), rep);
  }

  /* ---------- debrief route map ---------- */
  function drawReportMap(cv, rep) {
    if (!cv) return;
    var w = 428, h = 234, d = 2, W_ = EW.World;
    cv.width = w * d; cv.height = h * d;
    var ctx = cv.getContext('2d'); ctx.scale(d, d);
    var bg = ctx.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#0a2f3e'); bg.addColorStop(1, '#061c27');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    var z0 = rep.startZ - 280, z1 = rep.endZ + 160, z;
    var minX = 1e9, maxX = -1e9;
    rep.samples.forEach(function (s) { minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); });
    rep.gates.forEach(function (g) { minX = Math.min(minX, g.x); maxX = Math.max(maxX, g.x); });
    for (z = z0; z <= z1; z += 25) { var rx = W_.riverX(z), hw = W_.riverHalf(z); minX = Math.min(minX, rx - hw * 1.1 - 50); maxX = Math.max(maxX, rx + hw * 1.1 + 50); }
    z0 = Math.min(z0, rep.samples[0].z - 130); z1 = Math.max(z1, rep.endZ + 80);
    var pad = 16, sc = Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (z1 - z0));
    var ox = (w - (maxX - minX) * sc) / 2 - minX * sc, oy = (h - (z1 - z0) * sc) / 2 - z0 * sc;
    function X(x) { return ox + x * sc; }
    function Y(zz) { return oy + zz * sc; }
    function river(expand, step) {
      ctx.beginPath(); var first = true;
      for (z = z0; z <= z1; z += step) { var x = W_.riverX(z) - W_.riverHalf(z) * (0.88 + expand); if (first) { ctx.moveTo(X(x), Y(z)); first = false; } else ctx.lineTo(X(x), Y(z)); }
      for (z = z1; z >= z0; z -= step) ctx.lineTo(X(W_.riverX(z) + W_.riverHalf(z) * (0.88 + expand)), Y(z));
      ctx.closePath();
    }
    // canyon shelf tint & river
    river(4.6, 14); ctx.fillStyle = 'rgba(196,96,62,0.2)'; ctx.fill();
    river(1.9, 14); ctx.fillStyle = 'rgba(170,76,56,0.16)'; ctx.fill();
    river(0, 14); ctx.fillStyle = 'rgba(28,152,162,0.95)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,160,0.4)'; ctx.lineWidth = 1; ctx.stroke();
    // bridges
    W_.bridges.forEach(function (b) {
      if (b.z < z0 || b.z > z1) return;
      ctx.strokeStyle = 'rgba(36,20,28,0.95)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(X(b.cx - b.w - 24), Y(b.z)); ctx.lineTo(X(b.cx + b.w + 24), Y(b.z)); ctx.stroke();
    });
    // docks & lanes
    W_.docks.forEach(function (dk) {
      if (dk.z + 40 < z0 || dk.z - 450 > z1) return;
      var L = dk.lane, isEnd = dk.id === rep.endDockId, isStart = dk.id === rep.startDockId;
      if (isEnd || isStart) {
        ctx.strokeStyle = 'rgba(255,226,170,0.65)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]);
        for (var sd = -1; sd <= 1; sd += 2) {
          ctx.beginPath();
          for (var lz = Math.max(L.z0, z0); lz <= Math.min(L.z1, z1); lz += 18) { var lx = X(W_.riverX(lz) + sd * L.halfW), ly = Y(lz); if (lz === Math.max(L.z0, z0)) ctx.moveTo(lx, ly); else ctx.lineTo(lx, ly); }
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }
      ctx.fillStyle = isEnd ? '#ffb347' : isStart ? '#6fe6bd' : 'rgba(255,236,206,0.7)';
      ctx.fillRect(X(dk.x) - 3, Y(dk.z) - 3, 6, 6);
      if (isEnd || isStart) {
        ctx.font = '800 9.5px "Segoe UI",sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = isEnd ? '#ffd27a' : '#a8f3dc';
        ctx.fillText(T(dk.nameKey).toUpperCase(), X(dk.x) + 7, Y(dk.z) + 3.5);
      }
    });
    // gates
    rep.gates.forEach(function (g) {
      var gx = X(g.x), gy = Y(g.z);
      ctx.save(); ctx.translate(gx, gy); ctx.rotate(Math.PI / 4);
      if (g.result === 'hit') { ctx.fillStyle = '#ffb347'; ctx.fillRect(-4, -4, 8, 8); ctx.strokeStyle = '#3a1a08'; ctx.lineWidth = 1; ctx.strokeRect(-4, -4, 8, 8); }
      else if (g.result === 'miss') { ctx.strokeStyle = '#ff7a68'; ctx.lineWidth = 2; ctx.strokeRect(-4, -4, 8, 8); }
      else { ctx.strokeStyle = 'rgba(255,236,206,0.5)'; ctx.lineWidth = 1.5; ctx.strokeRect(-3.5, -3.5, 7, 7); }
      ctx.restore();
      ctx.font = '700 8.5px "Segoe UI",sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,232,200,0.75)';
      ctx.fillText(String(g.i + 1), gx, gy - 8);
    });
    // flown trace
    var sm = rep.samples;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); sm.forEach(function (s, i) { if (i === 0) ctx.moveTo(X(s.x), Y(s.z)); else ctx.lineTo(X(s.x), Y(s.z)); });
    ctx.strokeStyle = 'rgba(255,190,100,0.3)'; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = '#ffe2a8'; ctx.lineWidth = 2.2; ctx.stroke();
    // start & finish
    ctx.fillStyle = '#6fe6bd'; ctx.beginPath(); ctx.arc(X(sm[0].x), Y(sm[0].z), 4, 0, 6.3); ctx.fill();
    var last = sm[sm.length - 1], ex = X(last.x), ey = Y(last.z);
    ctx.strokeStyle = '#fff3dc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ex, ey, 6, 0, 6.3); ctx.stroke();
    ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(ex, ey, 2.4, 0, 6.3); ctx.fill();
    // north arrow + scale
    ctx.fillStyle = '#ffcf8a'; ctx.font = '800 11px "Segoe UI",sans-serif'; ctx.textAlign = 'center'; ctx.fillText('N', w - 18, 20);
    ctx.beginPath(); ctx.moveTo(w - 18, 23); ctx.lineTo(w - 22, 33); ctx.lineTo(w - 14, 33); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,226,186,0.75)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(14, h - 12); ctx.lineTo(14 + 200 * sc, h - 12); ctx.stroke();
    ctx.textAlign = 'left'; ctx.font = '700 9.5px "Segoe UI",sans-serif'; ctx.fillStyle = 'rgba(255,232,200,0.8)'; ctx.fillText('200 m', 18 + 200 * sc, h - 9);
    // legend
    ctx.font = '700 9.5px "Segoe UI",sans-serif'; ctx.fillStyle = '#a8f3dc'; ctx.fillText('● START', 14, 16);
    ctx.fillStyle = '#ffcf8a'; ctx.fillText('◆ RING', 72, 16);
    ctx.fillStyle = '#ffe2a8'; ctx.fillText('— FLOWN', 126, 16);
  }

  /* ---------- debrief altitude & speed graph ---------- */
  function drawReportGraph(cv, rep) {
    if (!cv) return;
    var w = 380, h = 166, d = 2;
    cv.width = w * d; cv.height = h * d;
    var ctx = cv.getContext('2d'); ctx.scale(d, d);
    var bg = ctx.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#0a2f3e'); bg.addColorStop(1, '#061c27');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    var L = 40, R = 42, T = 16, B = 22, iw = w - L - R, ih = h - T - B;
    var sm = rep.samples, T0 = 0, T1 = Math.max(rep.time, sm[sm.length - 1].t, 1);
    var maxAlt = Math.max(60, Math.ceil((rep.maxAlt || 0) * 3.28084 / 60) * 60);
    var maxSpd = Math.max(40, Math.ceil((rep.maxSpd || 0) * 1.94384 / 20) * 20);
    function gx(tt) { return L + (tt - T0) / (T1 - T0) * iw; }
    function gyA(a) { return T + ih - (a * 3.28084) / maxAlt * ih; }
    function gyS(v) { return T + ih - (v * 1.94384) / maxSpd * ih; }
    ctx.font = '700 9px "Segoe UI",sans-serif';
    for (var g = 0; g <= 3; g++) {
      var yy = T + ih * g / 3;
      ctx.strokeStyle = 'rgba(255,214,160,0.13)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(L, yy); ctx.lineTo(L + iw, yy); ctx.stroke();
      ctx.fillStyle = 'rgba(255,214,160,0.85)'; ctx.textAlign = 'right'; ctx.fillText(Math.round(maxAlt * (3 - g) / 3) + '', L - 5, yy + 3);
      ctx.fillStyle = 'rgba(150,240,210,0.9)'; ctx.textAlign = 'left'; ctx.fillText(Math.round(maxSpd * (3 - g) / 3) + '', L + iw + 5, yy + 3);
    }
    ctx.fillStyle = 'rgba(255,226,186,0.7)'; ctx.textAlign = 'center';
    for (g = 0; g <= 4; g++) ctx.fillText(EW.fmtTime(T1 * g / 4), L + iw * g / 4, h - 6);
    // altitude area + line
    ctx.beginPath(); ctx.moveTo(gx(sm[0].t), T + ih);
    sm.forEach(function (s) { ctx.lineTo(gx(s.t), gyA(s.alt)); });
    ctx.lineTo(gx(sm[sm.length - 1].t), T + ih); ctx.closePath();
    var gr = ctx.createLinearGradient(0, T, 0, T + ih); gr.addColorStop(0, 'rgba(255,179,71,0.5)'); gr.addColorStop(1, 'rgba(255,179,71,0.04)');
    ctx.fillStyle = gr; ctx.fill();
    ctx.beginPath(); sm.forEach(function (s, i) { if (i === 0) ctx.moveTo(gx(s.t), gyA(s.alt)); else ctx.lineTo(gx(s.t), gyA(s.alt)); });
    ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();
    // speed line
    ctx.beginPath(); sm.forEach(function (s, i) { if (i === 0) ctx.moveTo(gx(s.t), gyS(s.spd)); else ctx.lineTo(gx(s.t), gyS(s.spd)); });
    ctx.strokeStyle = '#6fe6bd'; ctx.lineWidth = 1.8; ctx.setLineDash([5, 3]); ctx.stroke(); ctx.setLineDash([]);
    // landing marker
    if (rep.landing && rep.landing.time) {
      var lx = gx(Math.min(rep.landing.time, T1));
      ctx.strokeStyle = 'rgba(255,243,220,0.8)'; ctx.lineWidth = 1.4; ctx.setLineDash([3, 2]);
      ctx.beginPath(); ctx.moveTo(lx, T); ctx.lineTo(lx, T + ih); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.moveTo(lx, T - 1); ctx.lineTo(lx - 4, T + 6); ctx.lineTo(lx + 4, T + 6); ctx.closePath(); ctx.fill();
    }
    // legend
    ctx.textAlign = 'left'; ctx.font = '800 9.5px "Segoe UI",sans-serif';
    ctx.fillStyle = '#ffb347'; ctx.fillText('— ' + t('hud.alt') + ' ft', L + 4, 11);
    ctx.fillStyle = '#6fe6bd'; ctx.fillText('- - ' + t('hud.spd') + ' kt', L + 78, 11);
  }

  /* ======================================================================
     SCREEN SWITCHING, EVENTS, TOASTS, SCALING
     ====================================================================== */
  var IDS = { title: 's-title', board: 's-board', hangar: 's-hangar', logbook: 's-logbook', settings: 's-settings', paused: 's-pause', debrief: 's-debrief' };
  function show(name, arg) {
    Object.keys(IDS).forEach(function (k) { var el = $(IDS[k]); if (el) el.classList.add('hidden'); });
    UI.current = name || 'none';
    UI.lastArg = arg === undefined ? UI.lastArg : arg;
    if (!name || !IDS[name]) { UI.current = 'none'; return; }
    if (name === 'debrief') { renderDebrief(arg || UI.report); }
    else if (name === 'title') renderTitle();
    else if (name === 'board') renderBoard();
    else if (name === 'hangar') renderHangar();
    else if (name === 'logbook') renderLogbook();
    else if (name === 'settings') renderSettings();
    else if (name === 'paused') renderPause();
    $(IDS[name]).classList.remove('hidden');
    fit();
  }
  UI.show = show;
  UI.refresh = function () { var r = UI.lastArg; show(UI.current, UI.current === 'debrief' ? r : undefined); };

  function fit() {
    var vw = window.innerWidth || 1280, vh = window.innerHeight || 720;
    var k = Math.min(vw / 1280, vh / 720), ox = (vw - 1280 * k) / 2, oy = (vh - 720 * k) / 2;
    var frames = document.querySelectorAll('.frame');
    for (var i = 0; i < frames.length; i++) frames[i].style.transform = 'translate(' + ox + 'px,' + oy + 'px) scale(' + k + ')';
  }
  UI.fit = fit;

  UI.toast = function (text, kind) {
    var host = $('toast'); if (!host) return;
    var el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = text;
    host.appendChild(el);
    while (host.children.length > 3) host.removeChild(host.firstChild);
    window.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, kind === 'ach' ? 4200 : 2400);
  };

  function applyAction(act, el) {
    var app = UI.app, d = Save.d, res;
    EW.Audio.resume(); EW.Audio.event('click');
    switch (act) {
      case 'select': app.selectContract(parseInt(el.getAttribute('data-i'), 10) || 0); break;
      case 'start': app.startSelected(); break;
      case 'daily': app.startDaily(); break;
      case 'gp': app.startGrandPrix(); break;
      case 'fly': app.startContract(parseInt(el.getAttribute('data-i'), 10) || 0); break;
      case 'screen': app.openScreen(el.getAttribute('data-s')); break;
      case 'upgrade':
        res = Save.buyUpgrade(el.getAttribute('data-k'));
        UI.toast(res === 'ok' ? t('upgrade.bought') : res === 'poor' ? t('hangar.noMoney') : t('upgrade.max'), res === 'ok' ? 'good' : 'bad');
        app.applySettings(); show('hangar'); break;
      case 'refit':
        res = Save.buyRefit(el.getAttribute('data-k'));
        UI.toast(res === 'ok' ? t('hangar.bought') : res === 'poor' ? t('hangar.noMoney') : t('hangar.max'), res === 'ok' ? 'good' : 'bad');
        app.applySettings(); show('hangar'); break;
      case 'livery':
        res = Save.buyLivery(el.getAttribute('data-k'));
        if (res === 'poor') UI.toast(t('hangar.noMoney'), 'bad'); else if (res === 'ok') UI.toast(t('hangar.bought'), 'good');
        app.applySettings(); show('hangar'); break;
      case 'repair':
        res = Save.repair();
        UI.toast(res === 'ok' ? t('hangar.bought') : res === 'poor' ? t('hangar.noMoney') : '100%', res === 'ok' ? 'good' : res === 'poor' ? 'bad' : '');
        app.applySettings(); show('hangar'); break;
      case 'fuel': d.fuelLoad = EW.clamp(parseFloat(el.getAttribute('data-v')) || 0.75, 0.3, 1); Save.save(); show('hangar'); break;
      case 'setting': {
        var k = el.getAttribute('data-k'), v = el.getAttribute('data-v');
        if (k === 'hudScale' || k === 'volume') v = parseFloat(v);
        else if (k === 'mute' || k === 'invertPitch') v = v === 'true';
        app.setSetting(k, v); break;
      }
      case 'resume': app.resume(); break;
      case 'restart': app.restart(); break;
      case 'photo': app.photoFromPause(); break;
      case 'lang': app.toggleLang(); break;
      case 'quit': app.quitToTitle(); break;
      case 'retry': if (UI.report) { if (UI.report.gp) app.startGrandPrix(); else app.startContract(UI.report.contractId - 1); } break;
      default: break;
    }
  }

  UI.init = function (app) {
    UI.app = app;
    var root = $('ui');
    root.addEventListener('click', function (ev) {
      var el = ev.target;
      while (el && el !== root && !(el.getAttribute && el.getAttribute('data-act'))) el = el.parentNode;
      if (!el || el === root) return;
      if (el.hasAttribute('disabled')) return;
      applyAction(el.getAttribute('data-act'), el);
    });
    root.addEventListener('input', function (ev) {
      if (ev.target && ev.target.id === 'set-vol') {
        var v = (parseFloat(ev.target.value) || 0) / 100;
        Save.d.settings.volume = v; Save.save(); app.applySettings();
        var lab = $('set-vol-v'); if (lab) lab.textContent = Math.round(v * 100) + '%';
      }
    });
    window.addEventListener('resize', fit);
  };
})();
