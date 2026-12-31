// Connection to the race server: joins a room, reconnects by itself, keeps the server's clock.
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), SERVER = LOCAL ? `ws://localhost:${new URLSearchParams(location.search).get('server') || 8787}` : 'wss://pippo-race.pippopoppi.workers.dev';
export const HTTP = SERVER.replace(/^ws/, 'http');
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', keep = (() => { try { sessionStorage.setItem('_', '1'); return sessionStorage; } catch (_) { return null; } })();
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => LETTERS[b % 24]).join('');
const WHY = { 4005: 'That race is full (6 riders and 6 watching)', 4004: 'No race with that code. Ask your friend for a new one', 4001: 'You opened this race in another tab', 4008: 'The connection was stopped' };

export class Net {
  constructor(on) { this.on = on; this.off = 0; this.rtt = Infinity; this.token = keep?.getItem('mx-token') || crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''); keep?.setItem('mx-token', this.token); }
  /** The server's clock, in ms. */
  now() { return Date.now() + this.off; }
  join(code, me, create = false) { this.leave(); this.code = code; this.me = me; this.create = create; this.tries = 0; this.in = false; this.open(); }
  open() {
    const q = new URLSearchParams({ token: this.token, ...this.me }); if (this.create && !this.in) q.set('create', 1);
    const ws = this.ws = new WebSocket(`${SERVER}/room/${this.code}?${q}`); ws.binaryType = 'arraybuffer';
    ws.onopen = () => { this.rtt = Infinity; clearInterval(this.clock); let n = 0; const ask = () => { this.send({ t: 'time', c: Date.now() }); if (++n === 6) { clearInterval(this.clock); this.clock = setInterval(ask, 25000); } }; ask(); this.clock = setInterval(ask, 300); };
    ws.onmessage = (e) => {
      if (this.ws !== ws) return; if (typeof e.data !== 'string') return this.on.state(new Float32Array(e.data)); const m = JSON.parse(e.data);
      if (m.t === 'time') { const now = Date.now(), rtt = now - m.c; if (rtt <= this.rtt + 5) { this.rtt = rtt; this.off = m.s + rtt / 2 - now; } return; }
      if (m.t === 'fire' || m.t === 'boom') return this.on.rocket(m); if (m.t === 'room') { if (this.rtt === Infinity) this.off = m.now - Date.now(); this.in = true; this.tries = 0; this.on.room(m); }
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return; clearInterval(this.clock); if (e.code === 4009 && !this.in) { this.code = newCode(); return this.open(); }
      if (e.code === 4003 && !this.me.watch) { this.me.watch = 1; return this.open(); }        // no place to ride: watch
      if (WHY[e.code] || (!this.in && this.tries >= 2)) { this.ws = null; return this.on.closed(WHY[e.code] || 'The race server did not answer. Check your connection and try again'); }
      this.on.lost(); this.retry = setTimeout(() => this.open(), Math.min(8000, 500 * 2 ** this.tries++));
    };
  }
  leave() { clearTimeout(this.retry); clearInterval(this.clock); const w = this.ws; this.ws = null; if (w) w.close(1000); }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(m instanceof Float32Array ? m : JSON.stringify(m)); }
}
