/* ==========================================================================
   EMBERWING — audio.js
   Fully procedural WebAudio: a two-oscillator radial engine, airflow and
   water noise, a stall horn and one-shot chimes. Every entry point is
   wrapped in try/catch and checks its nodes, so missing or blocked audio
   can never interrupt a flight.
   ========================================================================== */
(function () {
  'use strict';
  var EW = window.EW;

  var A = (EW.Audio = {
    ctx: null, master: null, eng: null, noise: null, ready: false, failed: false,
    vol: 0.7, muted: false, _stall: false, _beepTimer: 0
  });

  A.init = function () {
    if (A.ready || A.failed) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { A.failed = true; return; }
      var ctx = new AC();
      var master = ctx.createGain();
      master.gain.value = A.muted ? 0 : A.vol * 0.6;
      master.connect(ctx.destination);

      // radial engine: sawtooth + triangle through a low-pass, gain driven by rpm
      var eg = ctx.createGain(); eg.gain.value = 0;
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 480; lp.Q.value = 0.8;
      var o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 48;
      var o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 96;
      o1.connect(lp); o2.connect(lp); lp.connect(eg); eg.connect(master);
      o1.start(); o2.start();

      // looping noise buffer shared by wind, water spray and splash bursts
      var len = Math.floor(ctx.sampleRate * 1.5);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      var noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
      var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.55;
      var ng = ctx.createGain(); ng.gain.value = 0;
      noise.connect(bp); bp.connect(ng); ng.connect(master); noise.start();

      A.ctx = ctx; A.master = master;
      A.eng = { gain: eg, lp: lp, o1: o1, o2: o2 };
      A.noise = { gain: ng, bp: bp, buf: buf };
      A.ready = true;
    } catch (e) {
      A.failed = true; A.ctx = null; A.master = null; A.eng = null; A.noise = null;
    }
  };

  A.resume = function () {
    try { if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume(); } catch (e) { /* ignore */ }
  };
  A.setVolume = function (v) {
    A.vol = EW.clamp(v, 0, 1);
    try { if (A.master && A.ctx) A.master.gain.setTargetAtTime(A.muted ? 0 : A.vol * 0.6, A.ctx.currentTime, 0.03); } catch (e) { /* ignore */ }
  };
  A.setMuted = function (m) {
    A.muted = !!m;
    try { if (A.master && A.ctx) A.master.gain.setTargetAtTime(A.muted ? 0 : A.vol * 0.6, A.ctx.currentTime, 0.03); } catch (e) { /* ignore */ }
  };

  /** One synth voice. All arguments are clamped so bad input cannot throw. */
  A.blip = function (freq, dur, type, gain, when) {
    try {
      if (!A.ready || !A.ctx || !A.master) return;
      var t0 = A.ctx.currentTime + (when || 0);
      var o = A.ctx.createOscillator(), g = A.ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, gain || 0.08), t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.03, dur || 0.12));
      o.connect(g); g.connect(A.master);
      o.start(t0); o.stop(t0 + Math.max(0.05, dur || 0.12) + 0.03);
    } catch (e) { /* ignore */ }
  };

  /** Short filtered-noise burst for splashes and crashes. */
  A.burst = function (dur, gain, freq, q, type, when) {
    try {
      if (!A.ready || !A.ctx || !A.master || !A.noise || !A.noise.buf) return;
      var t0 = A.ctx.currentTime + (when || 0);
      var src = A.ctx.createBufferSource(); src.buffer = A.noise.buf;
      var f = A.ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = freq || 900; f.Q.value = q || 0.7;
      var g = A.ctx.createGain();
      g.gain.setValueAtTime(Math.max(0.001, gain || 0.2), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.05, dur || 0.4));
      src.connect(f); f.connect(g); g.connect(A.master);
      src.start(t0); src.stop(t0 + Math.max(0.06, dur || 0.4) + 0.05);
    } catch (e) { /* ignore */ }
  };

  /** Per-frame engine / wind / stall horn update. */
  A.update = function (fl, dt) {
    if (!A.ready || !A.ctx || !A.eng || !A.noise || !A.master) return;
    try {
      var t = A.ctx.currentTime;
      if (!fl) {
        A.eng.gain.gain.setTargetAtTime(0, t, 0.12);
        A.noise.gain.setTargetAtTime(0, t, 0.12);
        A._stall = false;
        return;
      }
      var rpm = EW.clamp(fl.rpm || 0, 0, 1);
      var v = EW.clamp(fl.v || 0, 0, 90);
      var water = fl.onWater ? 1 : 0;
      A.eng.o1.frequency.setTargetAtTime(40 + rpm * 74, t, 0.05);
      A.eng.o2.frequency.setTargetAtTime(84 + rpm * 150, t, 0.05);
      A.eng.lp.frequency.setTargetAtTime(280 + rpm * 860, t, 0.08);
      A.eng.gain.gain.setTargetAtTime((0.03 + rpm * 0.105) * (0.82 + 0.18 * Math.sin(t * 29) * rpm), t, 0.08);
      A.noise.bp.frequency.setTargetAtTime(360 + v * 15 + water * 180, t, 0.1);
      var nv = Math.min(0.16, v / 42 * 0.07 + (water ? Math.min(0.12, v / 30 * 0.12) : 0));
      A.noise.gain.setTargetAtTime(nv, t, 0.12);
      // stall horn: short square-wave beeps every 0.42 s
      if (fl.stalled && fl.airborne) {
        if (!A._stall) { A._stall = true; A._beepTimer = 0; }
        A._beepTimer -= dt || 0.016;
        if (A._beepTimer <= 0) { A._beepTimer = 0.42; A.blip(880, 0.16, 'square', 0.045); }
      } else A._stall = false;
    } catch (e) { /* ignore */ }
  };

  /** One-shot UI / gameplay sounds. */
  A.event = function (name, arg) {
    if (!A.ready) return;
    try {
      switch (name) {
        case 'click': A.blip(620, 0.05, 'triangle', 0.06); break;
        case 'ui': A.blip(760, 0.07, 'sine', 0.05); A.blip(1140, 0.09, 'sine', 0.04, 0.06); break;
        case 'ring':
          A.blip(784, 0.14, 'triangle', 0.09); A.blip(1175, 0.2, 'triangle', 0.08, 0.08);
          A.burst(0.25, 0.05, 3200, 1.2, 'bandpass');
          break;
        case 'miss': A.blip(220, 0.22, 'sawtooth', 0.05); A.blip(156, 0.26, 'sawtooth', 0.04, 0.08); break;
        case 'mail': A.blip(523, 0.1, 'triangle', 0.08); A.blip(659, 0.12, 'triangle', 0.08, 0.08); A.blip(880, 0.2, 'triangle', 0.08, 0.16); break;
        case 'thermal': A.blip(440, 0.18, 'sine', 0.07); A.blip(660, 0.22, 'sine', 0.07, 0.1); break;
        case 'photo': A.burst(0.06, 0.12, 2600, 0.6, 'bandpass'); A.blip(1320, 0.1, 'sine', 0.06, 0.03); break;
        case 'splash':
          A.burst(0.7, 0.32, 1100, 0.6, 'lowpass');
          A.burst(0.4, 0.14, 3800, 0.9, 'bandpass', 0.05);
          break;
        case 'crash':
          A.burst(0.9, 0.42, 420, 0.5, 'lowpass');
          A.blip(70, 0.5, 'sawtooth', 0.14); A.blip(52, 0.7, 'square', 0.08, 0.08);
          break;
        case 'ach':
          A.blip(880, 0.12, 'triangle', 0.08); A.blip(1175, 0.12, 'triangle', 0.08, 0.09); A.blip(1568, 0.24, 'triangle', 0.09, 0.18);
          break;
        case 'fanfare':
          A.blip(523, 0.16, 'triangle', 0.09); A.blip(659, 0.16, 'triangle', 0.09, 0.13);
          A.blip(784, 0.16, 'triangle', 0.09, 0.26); A.blip(1047, 0.36, 'triangle', 0.1, 0.39);
          break;
        case 'flap': A.blip(240, 0.07, 'square', 0.04); break;
        case 'warn': A.blip(990, 0.12, 'square', 0.06); A.blip(990, 0.12, 'square', 0.06, 0.2); break;
        default: break;
      }
    } catch (e) { /* ignore */ }
  };
})();
