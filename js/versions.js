// The two games, as Filippo and Lollo publish them. Their real pages run in a frame; nothing of theirs is copied or edited here.
// Everything this file expects from them: window.PippoMX / PippoMX2 (the Game object) and the names used in hook().
const ROOT = new URL('../../', import.meta.url).href;
export const VERSIONS = {
  1: { name: 'MX 1', by: 'Filippo', path: 'Pippo_Poppi_Mx_FILLO/', global: 'PippoMX', tracks: [{ id: 'outdoor', name: 'Ridge Valley MX' }, { id: 'circuit', name: 'Pippo Poppi Circuit' }], extra: "import { THREE } from './js/graphics/geo.js'; window.mxOnline = { THREE };" },
  2: { name: 'MX 2', by: 'Lollo', path: 'pippo-poppi-mx2/', global: 'PippoMX2', tracks: [{ id: 'circuit', name: 'Pippo Poppi Circuit' }], bikes: [{ id: 'red', name: 'Red 450' }], riders: [{ id: 'pro', name: 'Pro rider' }], extra: "import { THREE } from './js/graphics/geo.js'; import * as assets from './js/graphics/assets.js'; import { CIRCUITS } from './js/track/trackDefinition.js'; window.mxOnline = { THREE, assets, CIRCUITS };" },
};
const HIDE = '#menu,#btnRestart,#btnHome,#rotate{display:none!important}';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** One game page running in the frame. */
export class Ride {
  constructor(v, frame, cb) { this.v = v; this.def = VERSIONS[v]; this.frame = frame; this.cb = cb; this.queue = Promise.resolve(); this.ready = this.load(); }
  async load() {
    const f = this.frame; await new Promise((ok, no) => { f.onload = ok; f.onerror = no; f.src = ROOT + this.def.path; }); const w = this.win = f.contentWindow, d = w.document;
    const css = d.createElement('style'); css.textContent = HIDE; d.head.append(css); const s = d.createElement('script'); s.type = 'module'; s.textContent = this.def.extra; d.body.append(s);
    for (let i = 0; !(w[this.def.global] && w.mxOnline); i++) { const l = d.getElementById('loading'); if (this.dead) throw new Error('closed'); if (i > 600 || (l && /could not|did not|needs WebGL/.test(l.textContent))) throw new Error(l && !l.hidden && i <= 600 ? l.textContent : 'The game took too long to load'); await wait(100); }
    this.g = w[this.def.global]; this.kit = w.mxOnline; if (this.kit.CIRCUITS) { this.def.tracks = this.kit.CIRCUITS.map(({ id, name }) => ({ id, name })); this.def.bikes = this.kit.assets.BIKES; this.def.riders = this.kit.assets.RIDERS; }
    this.hook(); this.cb.loaded(this);
  }
  /** Listens in on the running game. All of it lives in memory only, and ends when the frame closes. */
  hook() {
    const g = this.g, w = this.win, cb = this.cb, draw = g.draw.bind(g), line = g.line.bind(g), toStart = g.toStart.bind(g);
    g.draw = (dt, sdt) => { try { cb.frame(this, dt); } catch (e) { if (!this.warned) { this.warned = true; console.error(e); } } draw(dt, sdt); };
    const sky = g.env.update.bind(g.env); g.env.update = (...a) => { this.shake?.(g.camera); sky(...a); };      // right after the game has placed its camera
    g.line = () => { const was = g.lastLap; g.lastLap = null; line(); const lap = g.lastLap; g.lastLap = lap ?? was; if (this.racing) { this.crossed = true; if (lap !== null) { this.laps++; this.best = Math.min(this.best ?? 1e9, lap); cb.lap(this, lap); } } };
    g.toStart = () => { if (!this.racing) toStart(); }; g.menu = () => cb.leave(); if (g.setSlow) g.setSlow = () => {};
    const b = w.document.getElementById('btnMenu'); if (b) b.textContent = 'Leave the race';
    for (const t of ['pointerup', 'touchend', 'keydown']) w.addEventListener(t, () => this.sound(), { passive: true });
  }
  sound() { try { this.g?.audio.unlock(); } catch (_) { /* no sound */ } }
  beep(f) { try { if (this.g.audio.ctx?.state === 'running') this.g.audio.beep(f); } catch (_) { /* no sound */ } }
  /** One track change at a time. */
  track(id) {
    return this.queue = this.queue.catch(() => {}).then(async () => {
      await this.ready; const g = this.g; if (!this.def.tracks.some((t) => t.id === id)) throw new Error('This track is not in the game any more. Pick another one'); if ((g.trackId ?? g.track.id) === id) return;
      if (this.kit.CIRCUITS) await this.kit.assets.loadTheme(this.kit.CIRCUITS.find((c) => c.id === id).theme); await wait(30); this.racing = false; g.select(id); g.lastT = 0;
    });
  }
  async wear(bike, rider) { await this.ready; const g = this.g, s = g.settings; if (!g.wear) return; if (s.bike !== bike && this.def.bikes.some((b) => b.id === bike)) { s.bike = bike; await g.wear(bike); } if (s.rider !== rider && this.def.riders.some((b) => b.id === rider)) { s.rider = rider; await g.dressUp(rider); } }
  /** Behind the lobby: the camera circles the bike. */
  idle() { const g = this.g; if (!g) return; this.unwatch(); this.racing = false; g.input.enabled = false; g.input.release(); g.state = 'menu'; g.ui.screen('menu'); g.toStart(); }
  /** On the start line, two rows of three. The physics waits for go(). */
  grid(place) {
    const g = this.g, t = g.track, L = t.line, i = t.start, h = t.heading(i); this.racing = false; g.toStart(); const side = [0, -1, 1][place % 3] * 1.7, back = place < 3 ? 0 : 3.2;
    g.place(L.x[i] - Math.cos(h) * back + Math.sin(h) * side, L.z[i] + Math.sin(h) * back + Math.cos(h) * side, h); Object.assign(this, { laps: 0, best: null, crossed: false, racing: true }); g.demo = false;
    g.ui.screen('play'); g.input.release(); g.input.enabled = true; g.state = 'grid'; this.win.focus();
  }
  /** Watching: no bike of our own, and the camera goes where aim(rig, dt, options) sends it. */
  watch(aim) {
    const g = this.g, rig = g.rig, own = rig.update.bind(rig); this.unwatch(); this.racing = false; g.toStart(); g.input.release(); g.input.enabled = false; g.ui.screen('watch'); g.state = 'watch'; this.watching = { own, last: 0 };
    rig.update = (_, w, rider, terrain, opt) => { const now = this.win.performance.now(), dt = Math.min(0.1, (now - (this.watching.last || now)) / 1000); this.watching.last = now; aim(own, dt, terrain, opt); };
  }
  unwatch() { if (!this.watching) return; const g = this.g; delete g.rig.update; this.watching = null; g.bikeModel.root.visible = g.rider.root.visible = true; g.blob.visible = !g.renderer.shadowMap.enabled; g.rig.snap = true; }
  go() { const g = this.g; if (g.state !== 'grid') return; g.state = 'play'; g.lastT = 0; g.world.acc = 0; }
  /** Laps done plus the part of this one. Negative before the start line. */
  progress() { const t = this.g.track, n = t.line.length, rel = (((this.g.lastS || 0) - t.finish) % n + n) % n / n; return this.crossed ? this.laps + rel : rel > 0.5 ? rel - 1 : 0; }
  /** A short mark of the track's shape, to notice when a replay is older than the track. */
  mark() { const { line: L, terrain: T } = this.g.track, step = Math.max(1, L.length / 200 | 0); let h = 2166136261; for (let i = 0; i < L.length; i += step) for (const v of [L.x[i], L.z[i], T.height(L.x[i], L.z[i])]) h = Math.imul(h ^ Math.round(v * 10 + 0.137), 16777619); return (h >>> 0).toString(36); }
  close() { this.dead = true; this.frame.src = 'about:blank'; }
}
