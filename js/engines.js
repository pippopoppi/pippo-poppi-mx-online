// The motors when watching a race or a replay. Each rider gets the game's own engine sound, fed with what their positions and wheels tell:
// speed, gear, gas, sliding, landings and falls. Nothing extra is sent or saved, so older replays have sound too.
const TOP = [0.27, 0.45, 0.64, 0.83, 1.06], RATIO = [24.5, 20.1, 16.6, 14.1, 11.7], G = 9.81;      // MX 2: top of each gear, part of the bike's top speed; MX 1: engine turns per turn of the back wheel
const sat = (x) => Math.max(0, Math.min(1, x)), soft = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

class Motor {
  constructor(ride, out) {
    const c = out.context, a = this.a = new ride.g.audio.constructor(); a.build(c); a.master.disconnect(); this.v2 = ride.v === 2; this.vmax = ride.g.world.sim?.spec.vmax || 27.5;
    if (c.createStereoPanner) { this.pan = c.createStereoPanner(); a.master.connect(this.pan); this.pan.connect(out); } else a.master.connect(out);
    this.sounds = [a.sOn, a.sOff]; const wheel = () => ({ contact: true, slipV: 0, surf: 0 }); this.bike = { rpm: 1800, speed: 0, engine: { dead: false, throttle: 0, limiting: false }, gearbox: { cutting: false }, front: wheel(), rear: wheel() }; this.reset();
  }
  reset() { this.speed = null; this.acc = this.load = this.cut = this.fall = 0; this.gear = 1; this.air = 0; this.down = null; }
  /** q: a rider (riders.js); dt: seconds of the race that went by; pace: 1 = normal, 0.5 = slow motion */
  update(q, t, dt, pace, cam, volume, muted) {
    const s = q.s, b = this.bike, A = q.buf[0], B = q.buf[1] || A, gap = B[1] - A[1], v = q.v || [0, 0, 0], H = 4; if (!(dt >= 0) || dt > 0.6) { this.reset(); dt = 0; }
    const fx = 1 - 2 * (s[4] * s[4] + s[5] * s[5]), fz = 2 * (s[3] * s[5] - s[4] * s[6]), h = Math.hypot(fx, fz) || 1, now = Math.min(60, Math.hypot(...v)), side = Math.abs(v[0] * fz - v[2] * fx) / h;
    if (this.speed === null) { this.speed = now; while (this.gear < 5 && now / this.vmax > TOP[this.gear - 1]) this.gear++; } const was = this.speed, sp = this.speed = soft(was, now, 9, dt); if (dt > 0) this.acc = soft(this.acc, (sp - was) / dt, 9, dt);
    const roll = gap > 0 ? Math.max(0, Math.min(60, (B[H + 11] - A[H + 11]) / gap * 0.34)) : sp;                          // how fast the back wheel turns, m/s
    const T = q.g.track.terrain, fly = s[17] - T.height(s[16], s[18]) > (this.v2 ? 1.5 : 1.35); this.air = fly ? this.air + dt : 0; const flying = this.air > 0.12;
    // the gas: what it takes to speed up like this, uphill and against the wind; in the air the wheel tells
    const push = this.v2 ? 8.6 * Math.max(0.15, 1 - (sp / this.vmax) ** 2.1) : Math.max(2, Math.min(8, 130 / Math.max(1, sp))), need = this.acc + 0.5 + 0.02 * sp + G * (now > 1 ? v[1] / now : 0);
    const gas = q.thrown ? 0 : flying ? sat(this.v2 ? (roll - 0.5 * sp) / 24 : (roll - sp) / 5 + 0.15) : sp < 0.6 && need < 1.2 ? 0 : sat(need / (push * 0.75)); this.load = soft(this.load, gas, 12, dt);
    const spin = sat((roll - sp) / 7), shift = (g) => { this.cut = g > this.gear ? 0.07 : 0; this.gear = g; }; this.cut = Math.max(0, this.cut - dt); let rpm;
    if (this.v2) {
      const x = sp / this.vmax; if (!flying) { if (this.gear < 5 && x > TOP[this.gear - 1] * 0.95) shift(this.gear + 1); else if (this.gear > 1 && x < TOP[this.gear - 2] * 0.72) shift(this.gear - 1); }
      rpm = 1700 + 11400 * Math.max(0.11, Math.min(1.08, 0.13 + x / TOP[this.gear - 1] * 0.82 + (flying ? this.load * 0.35 : spin * 0.16) + (x < 0.12 ? this.load * 0.3 : 0)));
    } else {
      const w = 9.549 / 0.33, r = sp * w * RATIO[this.gear - 1]; if (!flying) { if (this.gear < 5 && r > 7100 + 4700 * this.load) shift(this.gear + 1); else if (this.gear > 1 && r < 4300 + 3300 * this.load && sp * w * RATIO[this.gear - 2] < 6500 + 4400 * this.load) shift(this.gear - 1); }
      rpm = Math.max(1900 + 3200 * this.load, Math.min(13800, roll * w * RATIO[this.gear - 1]));
    }
    if (q.thrown) rpm = 900; this.rpm = soft(this.rpm || rpm, rpm, this.cut > 0 ? 22 : 13, dt); const slow = pace < 1 ? 0.45 + 0.55 * pace : 1;                 // slow motion sounds deeper
    b.rpm = this.rpm * slow; b.speed = sp * slow; b.engine.throttle = this.load; b.engine.dead = !!q.thrown; b.gearbox.cutting = this.cut > 0; b.front.contact = b.rear.contact = !flying; b.rear.slipV = Math.max(0, side - 0.5) + spin * 7; b.front.slipV = Math.max(0, side - 0.5);
    const e = cam.matrixWorldInverse.elements, x = s[0], y = s[1], z = s[2], X = e[0] * x + e[4] * y + e[8] * z + e[12], d = cam.position.distanceTo(q.ball.center), near = 1 / (1 + (d / 20) ** 1.6), a = this.a; a.muted = muted; a.volume = volume * near; a.update(b, true); if (this.pan) a.set(this.pan.pan, Math.max(-0.7, Math.min(0.7, X / Math.max(6, d))), 0.06);
    if (this.down !== null && dt > 0) { if (q.thrown && !this.down) a.crash(sp); else if (this.flew > 0.3 && !fly && !q.thrown && this.fall > 1.6) a.landing(Math.min(6, this.fall)); } this.down = !!q.thrown; this.flew = this.air; this.fall = fly ? Math.max(0, -v[1]) : 0;
  }
  quiet() { this.a.update(this.bike, false); }
  stop() { const a = this.a; try { a.master.disconnect(); this.pan?.disconnect(); for (const s of [...this.sounds]) s.stop(); } catch (_) { /* gone */ } a.ctx = null; }
}

export class Engines {
  constructor(ride) { this.ride = ride; this.list = new Map(); this.t = null; }
  /** t: seconds since the start, as shown; pace 0 = paused */
  update(rivals, t, pace) {
    const { g } = this.ride, main = g.audio, c = main.ctx, dt = this.t === null ? 0 : t - this.t; this.t = t; if (!c || c.state !== 'running' || this.broken) return;
    try {
      if (!this.out) { const o = this.out = c.createDynamicsCompressor(); o.threshold.value = -10; o.ratio.value = 10; o.connect(c.destination); }
      for (const [slot, q] of rivals) {
        let m = this.list.get(slot); const on = pace > 0 && q.s && q.buf.length && t - q.heard < 1.5; if (!on) { m?.quiet(); continue; }
        if (!m) this.list.set(slot, m = new Motor(this.ride, this.out)); m.update(q, t, dt, pace, g.camera, main.volume, main.muted);
      }
    } catch (e) { this.broken = true; console.error(e); this.stop(); }          // a race can be watched without sound
  }
  stop() { for (const m of this.list.values()) m.stop(); this.list.clear(); try { this.out?.disconnect(); } catch (_) { /* gone */ } this.out = null; }
}
