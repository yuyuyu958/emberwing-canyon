/* ==========================================================================
   EMBERWING — flight-model.js
   Readable, forgiving seaplane physics. Units: metres, seconds, m/s;
   HUD converts to knots and feet. One held ArrowUp / W both opens the
   throttle and commands pitch, so the plane takes off from the river on
   that key alone in about four seconds.
   ========================================================================== */
(function () {
  'use strict';
  var EW = window.EW;
  var G = 9.81;

  function Flight(mods) {
    mods = mods || {};
    this.mods = {
      thrust: mods.thrust || 1, tankMul: mods.tankMul || 1, floatsMul: mods.floatsMul || 1,
      lampsMul: mods.lampsMul || 1, varioMul: mods.varioMul || 1, dragMul: mods.dragMul === undefined ? 1 : mods.dragMul,
      fuelLoad: mods.fuelLoad === undefined ? 0.75 : mods.fuelLoad,
      cargo: mods.cargo || 0, damage: mods.damage || 0, difficulty: mods.difficulty || 'standard', invert: !!mods.invert
    };
    this.events = [];
    this.time = 0;
    this.reset({ x: 0, z: 0, y: 0, yaw: 0, v: 0, throttle: 0 });
  }

  Flight.prototype.emit = function (type, data) { this.events.push([type, data]); };
  Flight.prototype.drainEvents = function () { var e = this.events; this.events = []; return e; };

  Flight.prototype.reset = function (spawn) {
    var s = this, m = this.mods;
    s.x = spawn.x; s.y = spawn.y || 0; s.z = spawn.z; s.yaw = spawn.yaw || 0;
    s.pitch = spawn.pitch || 0; s.roll = spawn.roll || 0; s.v = spawn.v || 0;
    s.flaps = spawn.flaps || 0;
    s.throttle = spawn.throttle || 0; s.rpm = s.throttle;
    s.fuelMax = 60 * m.tankMul;
    s.fuel = s.fuelMax * EW.clamp(spawn.fuelLoad !== undefined ? spawn.fuelLoad : m.fuelLoad, 0.2, 1);
    s.temp = 0.36; s.overheatWarn = false; s.engineDead = false; s.bingoSaid = false;
    s.damage = EW.clamp(m.damage || 0, 0, 130);
    s.onWater = spawn.air ? false : true; s.airborne = !!spawn.air; s.hasTakenOff = !!spawn.air;
    s.stalled = false; s.stallSeverity = 0; s.inThermal = false; s.thermalLift = 0; s.engOffLift = 0;
    s.vyActual = 0; s.vs = 0; s.gustVy = 0; s.rollCmd = 0; s.pitchCmd = 0; s.yawCmd = 0;
    s.crash = null; s.time = 0; s.propPhase = 0; s.warnT = 0;
    s.touchdownInfo = null; s.events.length = 0;
    s.headingDeg = ((s.yaw * 180 / Math.PI) % 360 + 360) % 360;
  };

  Flight.prototype.cycleFlaps = function () {
    this.flaps = this.flaps === 0 ? 0.5 : this.flaps === 0.5 ? 1 : 0;
    return this.flaps;
  };
  Flight.prototype.fuelFrac = function () { return EW.clamp(this.fuel / this.fuelMax, 0, 1); };
  Flight.prototype.altFt = function () { return Math.max(0, this.y) * 3.28084; };
  Flight.prototype.kt = function () { return this.v * 1.94384; };
  Flight.prototype.vsFpm = function () { return this.vs * 196.85; };

  /**
   * Advance the simulation. inp flags: up, down, left, right, q, e, shift, ctrl, brake, airbrake.
   * env: { windX, windZ, gustVy, thermalMul, turbulence } — thermals come from EW.World.thermals.
   */
  Flight.prototype.step = function (inp, dt, env) {
    var s = this, m = s.mods;
    dt = Math.min(dt, 0.05);
    if (!(dt > 0)) return;
    s.time += dt;
    s.events.length = 0;
    if (s.crash) { s.v = Math.max(0, s.v - 6 * dt); return; }
    env = env || {};
    var easy = m.difficulty === 'easy', ace = m.difficulty === 'ace';

    /* ---------- controls ---------- */
    var pitchCmd = (inp.up ? 1 : 0) - (inp.down ? 0.72 : 0);
    if (m.invert) pitchCmd = -pitchCmd;
    pitchCmd = EW.clamp(pitchCmd, -1, 1);
    var rollCmd = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    var yawCmd = (inp.e ? 1 : 0) - (inp.q ? 1 : 0);
    s.pitchCmd = pitchCmd; s.rollCmd = rollCmd; s.yawCmd = yawCmd;

    /* ---------- throttle & engine ---------- */
    var tDelta = 0;
    if (inp.up) tDelta += 3.0;
    if (inp.down) tDelta -= 1.8;
    if (inp.shift) tDelta += 0.75;
    if (inp.ctrl) tDelta -= 0.75;
    s.throttle = EW.clamp(s.throttle + tDelta * dt, 0, 1);
    if (s.engineDead) s.throttle = Math.max(0, s.throttle - 1.4 * dt);
    var spool = s.engineDead ? 1.6 : (m.thrust > 1 ? 4.2 : 3.3);
    s.rpm += (s.throttle - s.rpm) * Math.min(1, dt * spool);
    s.rpm = EW.clamp(s.rpm, 0, 1);
    s.propPhase += dt * (1.6 + s.rpm * 46);

    /* ---------- engine temperature ---------- */
    var airflow = EW.clamp(s.v / 44, 0, 1.15);
    var heating = s.throttle * 0.045 + 0.004 - airflow * (0.036 + 0.010 * s.throttle);
    if (s.onWater) heating += 0.010 * s.throttle;
    s.temp = EW.clamp(s.temp + heating * dt, 0, 1.5);
    var power = 1;
    if (s.temp > 1.02) {
      power = EW.clamp(1 - (s.temp - 1.02) * 3.4, 0.2, 1);
      s.damage = EW.clamp(s.damage + (s.temp - 1.02) * (ace ? 34 : 24) * dt, 0, 140);
      if (!s.overheatWarn) { s.overheatWarn = true; s.emit('overheat'); }
    } else if (s.temp < 0.94) {
      s.overheatWarn = false;
    }
    if (s.temp > 1.3) { s.crash = { type: 'overheat' }; s.emit('crash', s.crash); return; }

    /* ---------- weight, stall and lift-off speeds ---------- */
    var weight = 1 + 0.10 * (m.fuelLoad - 0.6) + 0.16 * (m.cargo || 0) + 0.07 * (s.damage / 100);
    var vStall = 16.6 - 2.2 * s.flaps + 0.012 * s.damage + 0.6 * (m.cargo || 0) + (easy ? -1.3 : ace ? 0.5 : 0);
    var vLift = 23.2 - 1.8 * s.flaps + 1.6 * (weight - 1) + (easy ? -1.2 : 0);
    var dmgThrust = 1 - EW.clamp(s.damage, 0, 120) * 0.0035;
    var thrustAccel = s.rpm * 8.7 * m.thrust * power * dmgThrust / weight * (1.07 - s.v / 130);
    if (thrustAccel < 0) thrustAccel = 0;

    /* ---------- thermals ---------- */
    var lift = 0, inThermal = false, th = EW.World.thermals, tm = (env.thermalMul === undefined ? 1 : env.thermalMul) * m.varioMul;
    for (var i = 0; i < th.length; i++) {
      var T = th[i], dxT = s.x - T.x, dzT = s.z - T.z, rr = T.r * 1.35;
      if (Math.abs(dzT) > rr || !s.airborne) continue;
      var d = Math.sqrt(dxT * dxT + dzT * dzT);
      if (d < rr && s.y < T.top && s.y > -1) {
        lift += T.str * tm * (1 - 0.6 * d / rr);
        inThermal = true;
      }
    }
    s.inThermal = inThermal; s.thermalLift = lift;
    if (inThermal && s.airborne && s.throttle < 0.06) s.engOffLift += dt;

    /* ---------- water taxi, takeoff run and rollout ---------- */
    if (s.onWater) {
      s.y = 0; s.vyActual = 0;
      s.roll *= Math.exp(-9 * dt);
      var targetPitch = s.v > 9 ? 0.05 : 0.0;
      s.pitch += (targetPitch - s.pitch) * Math.min(1, dt * 3);
      var brake = inp.brake ? 1.7 : 0;
      var assist = inp.airbrake ? 2.1 : 0; // Space = takeoff assist on water
      var wdrag = 0.0048 * s.v * s.v + 0.22 + brake + (s.flaps > 0 ? 0.25 : 0);
      var acc = thrustAccel * 1.04 + assist - wdrag;
      s.v = Math.max(0, s.v + acc * dt);
      if (s.v < 0.45 && s.throttle < 0.02) s.v = 0;
      s.vs += (0 - s.vs) * Math.min(1, dt * 6);
      // heads-up: lift off once flying speed is reached with the nose commanded up
      if (s.v >= vLift && pitchCmd > 0.12) {
        s.onWater = false; s.airborne = true; s.hasTakenOff = true;
        s.pitch = 0.11; s.y = 0.2; s.vyActual = 0.6;
        s.emit('liftoff');
      }
    } else {
      /* ---------- free flight ---------- */
      var auth = EW.clamp(s.v / 26, 0.32, 1.12);
      if (pitchCmd > 0.05) s.pitch += pitchCmd * 0.58 * auth * dt;
      else if (pitchCmd < -0.05) s.pitch += pitchCmd * 0.62 * dt;
      else s.pitch += (0.035 - s.pitch) * Math.min(1, dt * 0.55);
      if (s.v < vStall) {
        s.pitch -= (vStall - s.v) * 0.30 * dt; // stall nose drop
        s.v = Math.max(2, s.v - (vStall - s.v) * 0.28 * dt);
      }
      s.pitch = EW.clamp(s.pitch, -0.62, 0.56);
      if (rollCmd !== 0) s.roll += rollCmd * 1.65 * dt;
      else s.roll -= Math.sign(s.roll) * Math.min(Math.abs(s.roll), 1.85 * dt);
      s.roll = EW.clamp(s.roll, -0.98, 0.98);
      var turn = (G / Math.max(s.v, 17)) * Math.tan(s.roll) * 0.86;
      s.yaw += (turn + yawCmd * 0.42 * EW.clamp(0.5 + s.v / 60, 0.5, 1)) * dt;

      var dragK = (0.00235 + s.flaps * 0.0021 + (inp.airbrake ? 0.0105 : 0) + s.damage * 0.00003 + (m.cargo || 0) * 0.0004) * m.dragMul;
      var drag = dragK * s.v * s.v;
      var dv = thrustAccel - drag - G * Math.sin(s.pitch);
      s.v = Math.max(0, s.v + dv * dt);

      var stalled = s.v < vStall;
      s.stalled = stalled; s.stallSeverity = stalled ? EW.clamp((vStall - s.v) / 4.5, 0, 1) : 0;
      var stallSink = -s.stallSeverity * 4.6;
      var cp = Math.cos(s.pitch), sp = Math.sin(s.pitch), syw = Math.sin(s.yaw), cyw = Math.cos(s.yaw);
      var ox = s.x, oy = s.y, oz = s.z;
      s.x += (syw * cp * s.v + (env.windX || 0)) * dt;
      s.z += (-cyw * cp * s.v + (env.windZ || 0)) * dt;
      s.y += (sp * s.v + stallSink + lift + (env.gustVy || 0)) * dt;
      var vy = (s.y - oy) / dt;
      s.vyActual = vy;
      s.vs += (vy - s.vs) * Math.min(1, dt * 5.5);

      /* ---------- water contact: splashdown grading input or crash ---------- */
      if (EW.World.isWater(s.x, s.z) && s.y <= 0) {
        var sink = Math.max(0, -vy);
        var sinkLimit = 7.4 * m.floatsMul * (easy ? 1.15 : ace ? 0.9 : 1);
        var rollDeg = Math.abs(s.roll);
        if (sink > sinkLimit || rollDeg > 0.62 || s.v > 56) {
          var kind = (s.v < vStall * 0.92 && s.pitch > 0.1) || s.stallSeverity > 0.55 ? 'stall' : 'hardSplash';
          s.crash = { type: kind, sink: sink, v: s.v, roll: s.roll };
          s.emit('crash', s.crash);
          return;
        }
        s.onWater = true; s.airborne = false; s.y = 0; s.vyActual = 0; s.vs = 0;
        s.roll *= 0.25;
        var hard = Math.max(0, sink - 3.2);
        s.damage = EW.clamp(s.damage + hard * 3.6 / m.floatsMul, 0, 130);
        s.touchdownInfo = {
          x: s.x, z: s.z, sink: sink, v: s.v, roll: s.roll, pitch: s.pitch, time: s.time,
          flaps: s.flaps, stall: s.stallSeverity, damageBefore: s.damage - hard * 3.6 / m.floatsMul
        };
        s.v *= 0.96;
        s.emit('touchdown', s.touchdownInfo);
      } else if (!EW.World.isWater(s.x, s.z)) {
        var ground = EW.World.terrainHeight(s.x, s.z);
        if (s.y <= ground + 0.4) {
          s.crash = { type: 'cfit', v: s.v, sink: Math.max(0, -vy) };
          s.emit('crash', s.crash);
          return;
        }
      }
    }

    /* ---------- fuel burn, bingo warning, engine-out ---------- */
    var burn = (0.0042 + 0.096 * s.rpm) * (m.thrust > 1 ? 1.05 : 1) * dt;
    s.fuel = Math.max(0, s.fuel - burn);
    if (s.fuel <= 0 && !s.engineDead) {
      s.engineDead = true; s.throttle = 0; s.emit('fuelOut');
    }
    if (!s.bingoSaid && s.fuel / s.fuelMax < 0.18 && !s.engineDead) {
      s.bingoSaid = true; s.emit('fuelLow');
    }
    s.headingDeg = ((s.yaw * 180 / Math.PI) % 360 + 360) % 360;
  };

  EW.Flight = Flight;
})();
