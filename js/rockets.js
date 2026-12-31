// Rockets mode. A rocket is only a start (place, speed, time): it flies straight, sinks a little and never steers, so every browser works out the same path.
// Whoever is in its way decides whether it hit, on their own screen and with their own bike.
import { Blast } from './blast.js';
import { COLOURS } from './riders.js';
export const RELOAD = 2.6, FIRST = 3;        // seconds between two rockets; seconds after GO without rockets
const FLY = 3, SPEED = 42, SINK = 2.5, HIT = 1.2, NEAR = 3.1, SAFE = 5.5;       // seconds; m/s on top of the bike's own speed; m/s2; metres from the bike for a hit; metres from a bang; seconds of peace after a hit
const CSS = `#mxFire{position:absolute;z-index:4;display:grid;place-items:center;padding:0;min-height:0;border-radius:18px;font:800 15px/1.1 system-ui,sans-serif;color:#fff;border:2px solid rgba(255,255,255,.75);background:linear-gradient(to top,#e01560 var(--full,100%),rgba(15,31,61,.6) var(--full,100%));touch-action:none;cursor:pointer}#mxFire small{display:none;font-size:11px;font-weight:600}#mxFire:disabled{color:rgba(255,255,255,.75)}
.mx1 #mxFire{right:calc(3.2vw + var(--sr) + min(var(--S),230px) + 12px);bottom:calc(5vh + var(--sb) + 60px);width:74px;height:66px}
.mx2 #mxFire{right:calc(30px + var(--sr) + var(--u) * 25);bottom:calc(5vh + 12px + var(--sb) + var(--u) * 36);width:calc(var(--u) * 23);height:calc(var(--u) * 21)}.mx2 .swap #mxFire{right:auto;left:calc(30px + var(--sl) + var(--u) * 25)}
@media (hover:hover) and (pointer:fine){#mxFire{right:18px!important;left:auto!important;bottom:calc(5vh + 12px)!important;width:92px!important;height:66px!important}#mxFire small{display:block}}`;

export class Rockets {
  /** me: this rider's place, or null when watching. send(message): to the others. told(who, by): somebody was hit. */
  constructor(ride, race, me, send, told) {
    Object.assign(this, { ride, race, me, send, told }); this.g = ride.g; this.fx = new Blast(ride); this.list = new Map(); this.hits = []; this.n = 0; this.last = -99; this.safe = -99; this.t = null; this.was = null; if (me !== null) this.button();
  }
  button() {
    const w = this.ride.win, d = w.document; this.css = d.createElement('style'); this.css.textContent = CSS; d.head.append(this.css); d.body.classList.add(`mx${this.ride.v}`); const b = this.b = d.createElement('button'); b.id = 'mxFire'; b.type = 'button'; b.innerHTML = '<span>FIRE<small>F key</small></span>'; b.disabled = true; d.getElementById('controls').append(b);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.want = true; }); this.key = (e) => { if (e.code === 'KeyF' && !e.repeat) this.want = true; }; for (const q of [w, window]) q.addEventListener('keydown', this.key);
  }
  pad() { for (const p of this.ride.win.navigator.getGamepads?.() || []) if (p?.connected && p.mapping === 'standard') { const d = p.buttons[5]?.pressed; if (d && !this.padded) this.want = true; this.padded = d; break; } }
  key_(by, n) { return `${by}/${n}`; }
  /** A rocket starts, here or somewhere else. s: { by, n, p, v, at } */
  add(s) {
    const k = this.key_(s.by, s.n); if (this.list.has(k)) return; const l = Math.hypot(...s.v) || 1; const r = { ...s, dir: s.v.map((q) => q / l), done: false }; this.path(r); this.list.set(k, r);
    if (this.list.size > 400 && !this.race.tape) this.list.delete(this.list.keys().next().value);
  }
  start(r) { r.begun = true; this.fx.muzzle(r.p, r.dir); this.fx.whoosh(this.g.camera.position.distanceTo(this.fx.v.set(...r.p))); }
  at(r, t, o = [0, 0, 0]) { const q = Math.max(0, t - r.at); o[0] = r.p[0] + r.v[0] * q; o[1] = r.p[1] + r.v[1] * q - 0.5 * SINK * q * q; o[2] = r.p[2] + r.v[2] * q; return o; }
  /** Where it meets the ground or a tree. */
  path(r) {
    const T = this.g.track.terrain, trees = this.g.world.sim?.colliders, o = [0, 0, 0]; r.end = r.at + FLY; r.ground = false;
    for (let q = 0.03; q < FLY; q += 1 / 90) { this.at(r, r.at + q, o); const h = T.height(o[0], o[2]); let hit = o[1] < h + 0.06; if (!hit && trees) for (const c of trees.near(o[0], o[2])) if (Math.hypot(o[0] - c.x, o[2] - c.z) < c.r + 0.12 && o[1] - T.height(c.x, c.z) < c.h) hit = true; if (hit) { r.end = r.at + q; r.ground = true; return; } }
  }
  fire(t) {
    const s = this.g.world.view, v = this.g.world.bike.comVel, fx = 1 - 2 * (s[4] * s[4] + s[5] * s[5]), fy = 2 * (s[3] * s[4] + s[5] * s[6]), fz = 2 * (s[3] * s[5] - s[4] * s[6]), up = Math.max(-0.35, Math.min(0.6, fy)) * 0.6 + 0.035, h = Math.hypot(fx, fz) || 1, l = Math.hypot(1, up), d = [fx / h / l, up / l, fz / h / l], R = (x) => Math.round(x * 1000) / 1000;
    const r = { by: this.me, n: ++this.n, at: R(t), p: [R(s[16] + d[0] * 1.15), R(s[17] + 0.3 + d[1]), R(s[18] + d[2] * 1.15)], v: [R(d[0] * SPEED + v[0]), R(d[1] * SPEED + v[1] * 0.4), R(d[2] * SPEED + v[2])] }; this.last = t; this.add(r); this.send({ t: 'fire', n: r.n, at: r.at, p: r.p, v: r.v });
  }
  /** h: { who, by, n, at, p } */
  hit(h) {
    this.hits.push(h); if (this.race.tape) return; const r = this.list.get(this.key_(h.by, h.n)), q = this.race.rivals.get(h.who); this.told(h.who, h.by); if (!r || r.done) return;
    if (this.me === null) { r.end = h.at; r.ground = false; r.spot = h.p; if (this.t < h.at) return; } this.bang(r, q?.s ? [q.s[16], q.s[17], q.s[18]] : h.p);
  }
  bang(r, p) { r.done = true; const T = this.g.track.terrain, n = [0, 1, 0]; T.normal(p[0], p[2], n); this.fx.boom(p, n, T.height(p[0], p[2])); }
  /** A replay: everything is known from the start. */
  load(shots, hits) { for (const [by, n, at, ...q] of shots) this.add({ by, n, at, p: q.slice(0, 3), v: q.slice(3, 6) }); this.hits = hits.map(([who, by, n, at, ...p]) => ({ who, by, n, at, p })); for (const h of this.hits) { const r = this.list.get(this.key_(h.by, h.n)); if (r && h.at < r.end) { r.end = h.at; r.spot = h.p; } } }
  count(slot, t) { return this.hits.filter((h) => h.by === slot && h.at <= t).length; }
  /** t: seconds since the start, as this screen shows the other riders. */
  update(t, playing) {
    const g = this.g, was = this.t ?? t, dt = t - was, w = g.world, s = w.view; this.t = t; if (dt < 0 || dt > 0.6) { this.fx.clear(); for (const r of this.list.values()) r.done = r.end <= t; this.was = null; }
    const live = [], me = this.me !== null && playing, mine = me ? [s[16], s[17], s[18]] : null, a = this.A ||= [0, 0, 0], b = this.B ||= [0, 0, 0];
    if (me) { this.pad(); const wait = Math.max(0, this.last + RELOAD - t, FIRST - t), ok = !w.bike.crashed && !wait && !this.race.done && g.state === 'play'; this.b.disabled = !ok; this.b.style.setProperty('--full', `${Math.round(100 * (1 - Math.min(1, wait / RELOAD)))}%`); if (this.want && ok) this.fire(t); this.want = false; }
    for (const r of this.list.values()) {
      if (r.done || t < r.at) continue; if (!r.begun || (this.race.tape && was < r.at)) this.start(r); const from = Math.max(r.at, was), to = Math.min(t, r.end); this.at(r, from, a); this.at(r, to, b);
      if (mine && r.by !== this.me && this.was && !w.bike.crashed && !this.race.done && t > this.safe && to >= from) {
        // closest the two came to each other since the last picture
        const x = a[0] - this.was[0], y = a[1] - this.was[1], z = a[2] - this.was[2], X = b[0] - mine[0] - x, Y = b[1] - mine[1] - y, Z = b[2] - mine[2] - z, m = X * X + Y * Y + Z * Z, k = m ? Math.max(0, Math.min(1, -(x * X + y * Y + z * Z) / m)) : 0, near = Math.hypot(x + X * k, y + Y * k, z + Z * k);
        if (near < HIT || (t >= r.end && Math.hypot(b[0] - mine[0], b[1] - mine[1], b[2] - mine[2]) < NEAR)) { this.struck(r, t, mine); continue; }
      }
      if (t >= r.end) { this.bang(r, r.spot || b); continue; }
      if (dt > 0) this.fx.trail([...a], [...b], r.dir); const q = t - r.at; live.push({ x: b[0], y: b[1], z: b[2], dx: r.v[0], dy: r.v[1] - SINK * q, dz: r.v[2], colour: COLOURS[r.by] });
    }
    this.was = mine; this.fx.show(live); this.fx.update(Math.max(0, Math.min(0.1, dt)), g.camera);
  }
  /** This rider is hit: thrown off by the game's own crash. */
  struck(r, t, p) {
    const w = this.g.world, m = w.sim, why = `${this.race.players.find((q) => q.slot === r.by)?.name || 'Somebody'} hit you`; this.safe = t + SAFE; this.bang(r, p);
    if (m) { m.invuln = 0; m.vy = Math.max(m.vy, 5.5); m.crash(why, 'high', Math.random() < 0.5 ? 1 : -1); } else { for (const v of [w.bike.vel, w.bike.rider.vel]) if (v) v[1] += 5; w.crash(why); }
    const h = { who: this.me, by: r.by, n: r.n, at: Math.round(t * 1000) / 1000, p: p.map((x) => Math.round(x * 100) / 100) }; this.hits.push(h); this.send({ t: 'boom', by: h.by, n: h.n, at: h.at, p: h.p }); this.told(h.who, h.by);
  }
  stop() { this.fx.remove(); if (this.b) { this.b.remove(); this.css.remove(); for (const q of [this.ride.win, window]) q?.removeEventListener('keydown', this.key); } }
}
