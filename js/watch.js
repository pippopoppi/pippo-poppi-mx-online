// Watching a race: the camera follows one rider with the game's own views, or keeps the riders together in the picture.
import { COLOURS } from './riders.js';
const CAMS = ['Chase', 'Close', 'First person'], WIDE = 70;

export class Watch {
  /** who: 'all' or a rider's place in the room */
  constructor(race, ui) { this.race = race; this.ui = ui; this.who = 'all'; this.order = race.players.map((p) => p.slot); this.at = null; }
  start(ride) {
    this.ride = ride; this.g = ride.g; const T = this.T = ride.kit.THREE; this.mid = new T.Vector3(); this.eye = new T.Vector3(); this.look = new T.Vector3(); ride.watch((own, dt, terrain, opt) => this.aim(own, dt, terrain, opt)); this.g.rig.mode = 0; document.body.dataset.eye = '';
    const step = (d) => { const l = ['all', ...this.race.players.map((p) => p.slot)]; this.pick(l[(l.indexOf(this.who) + d + l.length) % l.length]); }, by = (id, f) => { this.ui.controls.querySelector(id).onclick = f; };
    by('#eyePrev', () => step(-1)); by('#eyeNext', () => step(1)); by('#eyeCam', () => this.next());
    this.keys = (e) => { if (e.target.id === 'tapeAt') return; if (e.code === 'ArrowLeft') step(-1); else if (e.code === 'ArrowRight') step(1); else if (e.code === 'KeyV') this.next(); else if (e.code === 'Space' && e.target.tagName !== 'BUTTON' && this.race.tape) { e.preventDefault(); this.race.tape.toggle(this.race.rivals); } }; for (const w of [window, ride.win]) w.addEventListener('keydown', this.keys); this.ui.controls.hidden = false; this.show();
  }
  pick(who) { this.free(); this.who = who; this.g.rig.snap = true; this.show(); }
  next() { if (this.who === 'all') return this.pick(this.order[0]); this.free(); this.g.rig.next(); this.show(); }
  /** Nobody stays headless after the first-person view. */
  free() { for (const q of this.race.rivals.values()) q.rider?.setFirstPerson(false); }
  show() { const p = this.race.players.find((q) => q.slot === this.who); this.ui.who.textContent = p ? p.name : 'Everybody'; this.ui.who.style.color = p ? COLOURS[p.slot] : ''; this.ui.cam.textContent = p ? CAMS[this.g?.rig.mode ?? 0] : 'Camera'; }
  aim(own, dt, terrain, opt) {
    const g = this.g; g.bikeModel.root.visible = g.rider.root.visible = g.blob.visible = false; const live = this.order.map((k) => this.race.rivals.get(k)).filter((q) => q?.root && q.s); if (!live.length) { if (!this.still) { this.still = true; own(0, g.world, g.rider, terrain, opt); } return; }
    const one = this.race.rivals.get(this.who); if (this.who !== 'all') { if (one?.root && one.s) own(dt, one.world(), one.rider, terrain, opt); return; }
    // the leader and everybody close enough to share the picture
    const lead = live[0], near = live.filter((q) => Math.hypot(q.s[0] - lead.s[0], q.s[2] - lead.s[2]) < WIDE), x = near.map((q) => q.s[0]), y = near.map((q) => q.s[1]), z = near.map((q) => q.s[2]), m = (a) => (Math.min(...a) + Math.max(...a)) / 2, r = Math.hypot(Math.max(...x) - Math.min(...x), Math.max(...z) - Math.min(...z)) / 2;
    const h = lead.world().bike.heading, snap = g.rig.snap || !this.at, k = snap ? 1 : 1 - Math.exp(-3 * dt); let d = snap ? 0 : ((h - this.at.h + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; if (snap) this.at = { h, r }; else { this.at.h += d * (1 - Math.exp(-1.6 * dt)); this.at.r += (r - this.at.r) * k; } g.rig.snap = false;
    this.look.set(m(x), m(y) + 0.4, m(z)); if (snap) this.mid.copy(this.look); this.mid.lerp(this.look, snap ? 1 : 1 - Math.exp(-7 * dt)); const D = 6.5 + this.at.r * 1.7, a = this.at.h - 0.35, c = g.camera;
    this.eye.set(this.mid.x - Math.cos(a) * D, this.mid.y + 2.2 + this.at.r * 0.75, this.mid.z + Math.sin(a) * D); this.eye.y = Math.max(this.eye.y, terrain.height(this.eye.x, this.eye.z) + 1.2, terrain.height((this.eye.x + this.mid.x) / 2, (this.eye.z + this.mid.z) / 2) + 1);
    c.position.copy(this.eye); c.up.set(0, 1, 0); c.lookAt(this.mid); if (c.fov !== 55) { c.fov = 55; c.updateProjectionMatrix(); }
  }
  stop() { delete document.body.dataset.eye; this.ui.controls.hidden = true; if (!this.g) return; for (const w of [window, this.ride.win]) w?.removeEventListener('keydown', this.keys); this.g.rig.mode = this.g.settings.camera; this.ride.unwatch(); }
}
