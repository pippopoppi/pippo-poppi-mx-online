// How a race is written down. Used by the page and by the server.
// Every position is rounded to 1/4096 and stored as the difference from the same rider's one before, in as few bytes as it needs.
const Q = 4096;

export class Pen {
  constructor() { this.clear(); }
  clear() { this.out = []; this.was = new Map(); this.n = 0; }
  /** a: place, time, progress, thrown off, then the game's snapshot. False if it cannot be real. */
  add(a) {
    for (const x of a) if (!Number.isFinite(x) || Math.abs(x) > 1e5) return false; const slot = a[0], w = this.was.get(slot), old = w?.length === a.length ? w : new Int32Array(a.length), now = Int32Array.from(a, (x) => Math.round(x * Q)); this.num(slot); this.num(a.length);
    for (let i = 1; i < a.length; i++) { const d = (now[i] - old[i]) | 0; this.num(((d << 1) ^ (d >> 31)) >>> 0); } this.was.set(slot, now); this.n++; return true;
  }
  num(v) { while (v > 127) { this.out.push((v & 127) | 128); v >>>= 7; } this.out.push(v); }
  /** What was written since the last time. Each part can be read on its own. */
  take() { const b = Uint8Array.from(this.out); this.clear(); return b; }
}
export function read(b) {
  const list = [], was = new Map(); let p = 0; const num = () => { let v = 0, s = 0, c; do { c = b[p++]; v |= (c & 127) << s; s += 7; } while (c > 127); return v >>> 0; };
  while (p < b.length) { const slot = num(), n = num(); if (n > 200) throw new Error('damaged replay'); const w = was.get(slot), now = new Int32Array(n), a = new Float32Array(n); a[0] = slot; for (let i = 1; i < n; i++) { const z = num(); now[i] = ((w?.length === n ? w[i] : 0) + ((z >>> 1) ^ -(z & 1))) | 0; a[i] = now[i] / Q; } was.set(slot, now); list.push(a); }
  return list;
}
/** One file: the length and text of the facts, then the length and bytes of each part. */
export function bind(meta, parts) {
  const all = [new TextEncoder().encode(JSON.stringify(meta)), ...parts.map((p) => new Uint8Array(p))], b = new Uint8Array(all.reduce((n, p) => n + 4 + p.length, 0)), v = new DataView(b.buffer); let o = 0; for (const p of all) { v.setUint32(o, p.length); b.set(p, o + 4); o += 4 + p.length; } return b;
}
export function unbind(buf) { const v = new DataView(buf), l = []; for (let o = 0; o < buf.byteLength;) { const n = v.getUint32(o); l.push(new Uint8Array(buf, o + 4, n)); o += 4 + n; } return { meta: JSON.parse(new TextDecoder().decode(l[0])), frames: l.slice(1).flatMap(read) }; }
