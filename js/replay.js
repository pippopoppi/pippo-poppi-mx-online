// A saved race: fetched from the race server and played through the same models and cameras as a live one.
import { HTTP } from './net.js';
import { unbind } from './tape.js';
export const DAYS = 90;

export async function fetchTape(id) {
  let r; for (let i = 0; ; i++) { try { r = await fetch(`${HTTP}/replay/${id}`); } catch (_) { throw new Error('The race server did not answer. Check your connection and try again'); } if (r.status !== 404 || i === 1) break; await new Promise((ok) => setTimeout(ok, 1200)); }
  if (r.status === 404) throw Object.assign(new Error('This replay is not saved any more'), { lost: true }); if (!r.ok) throw new Error('The replay could not be loaded. Try again later'); return new Tape(id, unbind(await r.arrayBuffer()));
}
export class Tape {
  constructor(id, { meta, frames }) {
    this.id = id; this.meta = meta; this.by = new Map(); for (const a of frames) { if (!this.by.has(a[0])) this.by.set(a[0], []); this.by.get(a[0]).push(a); }
    this.end = 1; for (const l of this.by.values()) this.end = Math.max(this.end, l[l.length - 1][1]); for (const q of meta.players) if (q.time) this.end = Math.max(this.end, q.time + 0.2);
    this.start = -1; this.t = this.start; this.speed = 1; this.playing = true; this.next = new Map(); this.last = 0;
  }
  /** Moves on, and gives each rider the positions of the next second. */
  step(rivals, now) {
    const dt = Math.min(0.1, (now - (this.last || now)) / 1000); this.last = now; if (this.playing) { this.t += dt * this.speed; if (this.t >= this.end) { this.t = this.end; this.playing = false; } }
    for (const [slot, q] of rivals) { const l = this.by.get(slot) || []; let i = this.next.get(slot) ?? 0; while (i < l.length && l[i][1] <= this.t + 1) q.hear(l[i++]); this.next.set(slot, i); }
  }
  seek(t, rivals) {
    this.t = Math.max(this.start, Math.min(this.end, t)); for (const [slot, q] of rivals) { const l = this.by.get(slot) || []; let a = 0, b = l.length; while (a < b) { const m = (a + b) >> 1; if (l[m][1] <= this.t - 0.4) a = m + 1; else b = m; } this.next.set(slot, Math.max(0, a - 1)); q.rewind(); }
  }
  toggle(rivals) { if (!this.playing && this.t >= this.end) this.seek(this.start, rivals); this.playing = !this.playing; }
}
