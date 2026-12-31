// The other riders: received positions, smoothed, shown with the game's own bike and rider models.
export const DELAY = 0.18;
const AHEAD = 0.25;
export const COLOURS = ['#ff2c78', '#19d3c5', '#ffb000', '#6ea8ff', '#9be15d', '#ff7a3d'];
const HEAD = 4;                      // place, time, progress, thrown off; then the game's own snapshot

/** What this browser sends about its own bike. */
export function pack(ride, time) { const w = ride.g.world, s = w.view, a = new Float32Array(HEAD + s.length); a[1] = time; a[2] = ride.progress(); a[3] = w.ragdoll.active ? 1 : 0; a.set(s, HEAD); return a; }

export class Rival {
  constructor(p) { this.p = p; this.buf = []; this.prog = -1; this.heard = 0; }
  async build(ride) {
    const { g, kit } = ride, T = kit.THREE, v2 = !!kit.assets, slot = this.p.slot; let bike, rider;
    if (v2) { const pick = (l, id) => (l.some((q) => q.id === id) ? id : l[0].id), b = pick(kit.assets.BIKES, this.p.bike), r = pick(kit.assets.RIDERS, this.p.rider); await Promise.all([kit.assets.loadBike(b), kit.assets.loadRider(r)]); bike = new g.bikeModel.constructor(g.envMap, b); rider = new g.rider.constructor(g.envMap, r); }
    else { bike = new g.bikeModel.constructor(g.envMap); rider = new g.rider.constructor(g.envMap); }
    if (this.gone) return; this.g = g; this.T = T; this.bike = bike; this.rider = rider; this.own = !v2; const seen = new Set();
    for (const m of [bike, rider]) m.root.traverse((o) => {
      if (!o.isMesh) return; o.castShadow = false; if (v2) { for (const q of [].concat(o.material)) if (!seen.has(q)) { seen.add(q); q.onBeforeCompile = () => {}; q.customProgramCacheKey = () => 'rival'; } }      // the dirt belongs to the player's own bike
      else if (o.geometry.attributes.color && !seen.has(o.geometry)) { seen.add(o.geometry); recolour(T, o.geometry.attributes.color, turnFor(T, slot)); }
    });
    if (v2 && g.sunlight) for (const m of [bike, rider]) g.sunlight.dress(m.root);
    this.root = new T.Group(); this.root.visible = false; this.root.add(bike.root, rider.root); this.tag = label(T, ride.win.document, this.p.name, COLOURS[slot]); this.blob = g.blob.clone(); this.blob.material = g.blob.material.clone(); g.scene.add(this.root, this.tag, this.blob); this.tag.visible = this.blob.visible = false;
    this.ball = new T.Sphere(new T.Vector3(), 2); this.s = null; this.n = [0, 1, 0]; this.up = new T.Vector3(0, 1, 0); this.nv = new T.Vector3();
  }
  hear(a) {
    if (a.length < HEAD + 20) return; for (const x of a) if (!Number.isFinite(x) || Math.abs(x) > 1e5) return; const b = this.buf, l = b[b.length - 1]; if (l && a[1] <= l[1]) return;
    b.push(a); if (b.length > 30) b.shift(); if (!this.root) this.prog = a[2]; this.heard = a[1];
  }
  /** A replay jumps to another moment. */
  rewind() { this.buf = []; this.heard = 0; this.prog = -1; this.v = null; }
  /** time: seconds since the start, on the server's clock. */
  update(time, dt, cam, frustum) {
    if (!this.root) return; const b = this.buf, t = time - DELAY; if (!b.length || time - this.heard > 12) { this.root.visible = this.tag.visible = this.blob.visible = false; return; }
    while (b.length > 2 && b[1][1] <= t) b.shift(); const A = b[0], B = b[1] || A, n = Math.min(A.length, B.length) - HEAD, s = this.s?.length === n ? this.s : this.s = new Float64Array(n);
    const far = Math.hypot(B[HEAD] - A[HEAD], B[HEAD + 2] - A[HEAD + 2]) > 8 || A[3] !== B[3]; let k = B === A ? 0 : (t - A[1]) / (B[1] - A[1]); k = Math.max(0, Math.min(1 + AHEAD / Math.max(0.05, B[1] - A[1]), k)); if (far) k = k < 1 ? 0 : 1; if (k > 1 && B[3]) k = 1;
    let d = 0; for (let i = 3; i < 7; i++) d += A[HEAD + i] * B[HEAD + i]; for (let i = 0; i < n; i++) { const p = A[HEAD + i], q = B[HEAD + i]; s[i] = i >= 3 && i < 7 ? p + ((d < 0 ? -q : q) - p) * k : i >= 7 && k > 1 && i !== 10 && i !== 11 ? q : p + (q - p) * k; }
    const l = Math.hypot(s[3], s[4], s[5], s[6]) || 1; for (let i = 3; i < 7; i++) s[i] /= l;
    const gap = B[1] - A[1], v = this.v ||= [0, 0, 0]; if (gap > 0 && !far) for (let i = 0; i < 3; i++) v[i] = (B[HEAD + i] - A[HEAD + i]) / gap; this.prog = B[2]; const thrown = this.thrown = (k >= 1 ? B : A)[3] === 1, c = this.ball.center.set(s[0], s[1], s[2]), dist = c.distanceTo(cam.position), see = this.root.visible = frustum.intersectsSphere(this.ball) && dist < 400;
    if (see) { this.bike.update(s); if (thrown) this.rider.ragdoll(s, dt); else this.rider.pose(s, this.bike); }
    this.tag.visible = see && dist > 2.5; this.tag.position.set(s[0], s[1] + 1.55 + dist * 0.012, s[2]); const z = Math.max(0.28, Math.min(5, dist * 0.045)); this.tag.scale.set(z * 4, z, 1);
    const Tr = this.g.track.terrain, h = Tr.height(s[0], s[2]); if (this.blob.visible = see && dist < 90) { Tr.normal(s[0], s[2], this.n); this.blob.position.set(s[0], h + 0.03, s[2]); this.blob.quaternion.setFromUnitVectors(this.up, this.nv.set(...this.n)); this.blob.rotateY(Math.atan2(-2 * (s[3] * s[5] - s[4] * s[6]), 1 - 2 * (s[4] * s[4] + s[5] * s[5]))); this.blob.material.opacity = Math.max(0.25, 1 - (s[1] - h - 0.6) * 0.22); }
  }
  /** What the game's own camera wants to know about the bike it follows. */
  world() {
    const s = this.s, v = this.v, fx = 1 - 2 * (s[4] * s[4] + s[5] * s[5]), fz = 2 * (s[3] * s[5] - s[4] * s[6]), upY = 1 - 2 * (s[3] * s[3] + s[5] * s[5]), side = 2 * (s[4] * s[5] - s[3] * s[6]), air = s[1] - this.g.track.terrain.height(s[0], s[2]) > 1.3;
    return { view: s, bike: { heading: Math.atan2(-fz, fx), comVel: v, lean: Math.atan2(side, upY) * -1, upY, steer: s[9], airTime: air ? 0.3 : 0, crashed: this.thrown } };
  }
  remove() {
    this.gone = true; if (!this.root) return; this.g.scene.remove(this.root, this.tag, this.blob); this.tag.material.map.dispose(); this.tag.material.dispose(); this.blob.material.dispose(); const M = new Set();
    for (const m of [this.bike, this.rider]) m.root.traverse((o) => { if (o.isMesh) { [].concat(o.material).forEach((q) => M.add(q)); if (this.own) o.geometry.dispose(); } }); M.forEach((q) => q.dispose()); this.root = null;
  }
}
/** How far to turn the pink of the team kit to reach this rider's colour. */
const turnFor = (T, slot) => { const a = {}, b = {}; new T.Color(COLOURS[0]).getHSL(a); new T.Color(COLOURS[slot]).getHSL(b); return (b.h - a.h + 1) % 1; };
/** MX 1 has one kit for everybody: online, the player's own bike and clothes get the player's colour too. */
export function paintOwn(ride, slot) {
  const g = ride.g, T = ride.kit.THREE; if (ride.kit.assets || ride.slot === slot) return; const turn = (turnFor(T, slot) - (ride.slot === undefined ? 0 : turnFor(T, ride.slot)) + 1) % 1, seen = new Set(); ride.slot = slot;
  for (const m of [g.bikeModel, g.rider]) m.root.traverse((o) => { const c = o.isMesh && o.geometry.attributes.color; if (c && !seen.has(o.geometry)) { seen.add(o.geometry); recolour(T, c, turn); } });
}
/** Same clothes, other colours: turns the hue of everything that has one. */
function recolour(T, a, turn) { const c = new T.Color(), h = {}, v = a.array, m = v.BYTES_PER_ELEMENT === 1 ? 255 : 1; for (let i = 0; i < v.length; i += 3) { c.setRGB(v[i] / m, v[i + 1] / m, v[i + 2] / m); c.getHSL(h); if (h.s < 0.25) continue; c.setHSL((h.h + turn) % 1, h.s, h.l); v[i] = c.r * m; v[i + 1] = c.g * m; v[i + 2] = c.b * m; } a.needsUpdate = true; }
function label(T, doc, name, colour) {
  const c = doc.createElement('canvas'); c.width = 384; c.height = 96; const x = c.getContext('2d'); x.font = '700 50px system-ui, Arial, sans-serif'; x.textAlign = 'center'; const w = Math.min(330, x.measureText(name).width) + 44;
  x.fillStyle = 'rgba(15,31,61,.82)'; x.beginPath(); x.moveTo(192 - 13, 76); x.lineTo(192 + 13, 76); x.lineTo(192, 94); x.fill(); x.beginPath(); if (x.roundRect) x.roundRect(192 - w / 2, 4, w, 74, 20); else x.rect(192 - w / 2, 4, w, 74); x.fill(); x.fillStyle = colour; x.fillText(name, 192, 58, 330);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); s.renderOrder = 10; return s;
}
