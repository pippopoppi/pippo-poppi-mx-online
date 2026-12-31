// Pippo Poppi MX Online: race rooms. One Durable Object per room code; it keeps the list of riders,
// starts and ends races, and passes each rider's position on to the others. It knows nothing about tracks or physics.
import { DurableObject } from 'cloudflare:workers';
import { Pen, bind } from '../js/tape.js';

const MAX = 6, CODE = /^[A-HJKLMNP-Z]{4}$/, ID = /^[a-z0-9-]{1,24}$/;
const ORIGINS = /^(https:\/\/pippopoppi\.github\.io|http:\/\/localhost(:\d+)?)$/;
const LOAD = 45e3, AFTER_FIRST = 90e3, LONGEST = 30 * 60e3, EMPTY = 60e3, COUNTDOWN = 4500;
const DAY = 864e5, KEEP = 90 * DAY, UNFINISHED = 2 * 36e5, PART = 240, MOST = 12e6;        // replays: kept this long after somebody last watched; positions per part; bytes

export default {
  async fetch(req, env) {
    const u = new URL(req.url), m = u.pathname.match(/^\/room\/([A-Z]{4})$/);
    if (u.pathname === '/') return new Response('Pippo Poppi MX Online: race server\n');
    const tape = u.pathname.match(/^\/replay\/([a-z0-9]{12})$/); if (tape && req.method === 'GET') {
      const o = req.headers.get('Origin') || '', b = await env.REPLAY.get(env.REPLAY.idFromName(tape[1])).load(); return new Response(b || 'Not found', { status: b ? 200 : 404, headers: { 'content-type': b ? 'application/octet-stream' : 'text/plain', 'cache-control': b ? 'private, max-age=3600' : 'no-store', vary: 'Origin', ...(ORIGINS.test(o) ? { 'access-control-allow-origin': o } : {}) } });
    }
    if (!m || !CODE.test(m[1])) return new Response('Not found', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket only', { status: 426 });
    if (!ORIGINS.test(req.headers.get('Origin') || '')) return new Response('Forbidden', { status: 403 });
    return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
  },
};

const fresh = () => ({ phase: 'lobby', host: 0, set: { v: 2, track: 'circuit', laps: 2 }, players: {}, startAt: 0, deadline: 0, race: 0, last: null, tape: null, replay: null, mark: '' });
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim().slice(0, 14) || 'Rider';
const triple = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => Number.isFinite(x) && Math.abs(x) < 1e5);
const id = (s, d) => (ID.test(s) ? s : d);

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.rate = new Map(); this.pen = new Pen(); this.wrote = new Map(); this.line = Promise.resolve(); this.shots = []; this.hits = []; this.fired = new Map();
    ctx.blockConcurrencyWhile(async () => { this.r = (await ctx.storage.get('room')) || fresh(); });
  }
  /** Join: ?token= (this browser's private id) &name= &bike= &rider= [&create=1] */
  async fetch(req) {
    const q = new URL(req.url).searchParams, token = q.get('token') || '', r = this.r, P = r.players, [client, server] = Object.values(new WebSocketPair());
    const no = (code, why) => { server.accept(); server.close(code, why); return new Response(null, { status: 101, webSocket: client }); };
    if (!/^[a-z0-9-]{16,40}$/i.test(token)) return no(4000, 'bad token');
    const watch = !!q.get('watch'); let slot = Object.keys(P).find((k) => P[k].token === token);
    if (slot === undefined) {
      const known = Object.keys(P).length > 0;
      if (q.get('create') && known) return no(4009, 'code in use'); if (!q.get('create') && !known) return no(4004, 'no such room');
      slot = this.place(watch); if (slot === undefined) return no(watch ? 4005 : 4003, 'room full');
      P[slot] = { token, watch, racing: false, ready: false, result: null };
    } else for (const w of this.ctx.getWebSockets()) { const a = w.deserializeAttachment(); if (a.token === token) { w.serializeAttachment({ ...a, old: true }); w.close(4001, 'opened elsewhere'); } }
    if (!P[slot].racing && !!P[slot].watch !== watch) slot = this.move(slot, watch) ?? slot;
    Object.assign(P[slot], { on: true, name: clean(q.get('name')), bike: id(q.get('bike'), 'red'), rider: id(q.get('rider'), 'pro') });
    this.ctx.acceptWebSocket(server); server.serializeAttachment({ slot: +slot, token });
    this.keepHost(); await this.save(); return new Response(null, { status: 101, webSocket: client });
  }

  /** A free place: 0-5 to ride, 6-11 to watch. */
  place(watch) { const { players: P, phase } = this.r, from = watch ? MAX : 0, all = Array.from({ length: MAX }, (_, i) => from + i); return all.find((k) => !P[k]) ?? (phase === 'lobby' ? all.find((k) => !P[k].on) : undefined); }
  /** From riding to watching or back. */
  move(slot, watch) { const r = this.r, to = this.place(watch); if (to === undefined) return; r.players[to] = { ...r.players[slot], watch }; delete r.players[slot]; if (r.host === +slot) r.host = to; return to; }
  live() { return this.ctx.getWebSockets().filter((w) => w.readyState === 1 && !w.deserializeAttachment().old); }
  keepHost() { const r = this.r; if (!r.players[r.host]?.on) { const k = Object.keys(r.players).find((q) => r.players[q].on); if (k !== undefined) r.host = +k; } }
  /** Store the room and show it to everybody. */
  async save() {
    const r = this.r; await this.ctx.storage.put('room', r); if (r.deadline) await this.ctx.storage.setAlarm(r.deadline); else await this.ctx.storage.deleteAlarm();
    const players = Object.entries(r.players).filter(([, p]) => p.on || (p.racing && r.phase !== 'lobby')).map(([k, { token, ...p }]) => ({ slot: +k, ...p }));
    for (const w of this.live()) { try { w.send(JSON.stringify({ t: 'room', you: w.deserializeAttachment().slot, now: Date.now(), phase: r.phase, host: r.host, set: r.set, startAt: r.startAt, race: r.race, last: r.last, replay: r.replay, players })); } catch (_) { /* closing */ } }
  }

  async webSocketMessage(ws, m) {
    const { slot, old } = ws.deserializeAttachment(), r = this.r, p = r.players[slot]; if (!p || old) return;
    const now = Date.now(), k = this.rate.get(slot) || { t: now, n: 0 }; if (now - k.t > 1000) { k.t = now; k.n = 0; } k.n++; this.rate.set(slot, k); if (k.n > 40) { if (k.n > 400) ws.close(4008, 'too many messages'); return; }
    if (typeof m !== 'string') {            // a rider's position: first number becomes the sender's place in the room
      if (r.phase === 'race' && p.racing && m.byteLength >= 80 && m.byteLength <= 400 && m.byteLength % 4 === 0) { const a = new Float32Array(m); a[0] = slot; for (const w of this.live()) if (w !== ws) { try { w.send(m); } catch (_) { /* closing */ } } this.write(slot, a, now); }
      return;
    }
    if (m.length > 500) return; let d; try { d = JSON.parse(m); } catch (_) { return; } if (!d || typeof d !== 'object') return;
    const host = slot === r.host; if (d.t === 'fire') { this.fire(slot, p, d, now); return; }
    if (d.t === 'time') { ws.send(JSON.stringify({ t: 'time', c: +d.c || 0, s: now })); return; }
    if (d.t === 'me') { p.name = clean(d.name); p.bike = id(d.bike, p.bike); p.rider = id(d.rider, p.rider);
      if (typeof d.watch === 'boolean' && d.watch !== !!p.watch && r.phase === 'lobby') { const to = this.move(slot, d.watch); if (to !== undefined) ws.serializeAttachment({ ...ws.deserializeAttachment(), slot: to }); } }
    else if (d.t === 'set' && host && r.phase === 'lobby') r.set = { v: d.v === 1 ? 1 : 2, track: id(d.track, 'circuit'), laps: Math.max(1, Math.min(10, d.laps | 0)), rockets: d.rockets === true };
    else if (d.t === 'start' && host && r.phase === 'lobby' && Object.values(r.players).some((q) => q.on && !q.watch)) {
      for (const q in r.players) { if (!r.players[q].on) delete r.players[q]; else Object.assign(r.players[q], { racing: !r.players[q].watch, ready: false, result: null, hits: 0 }); }
      r.phase = 'load'; r.startAt = 0; r.race++; r.last = r.replay = r.tape = null; r.mark = ''; r.deadline = now + LOAD;
    } else if (d.t === 'ready' && p.racing && d.race === r.race) { p.ready = true; r.mark ||= id(d.mark, ''); this.go(); }
    else if (d.t === 'finish' && r.phase === 'race' && p.racing && !p.result && d.race === r.race) {
      const t = +d.time, best = +d.best; if (!(t > 10 * r.set.laps && t < (now - r.startAt) / 1000 + 3)) return;
      p.result = { time: t, best: best > 5 && best <= t ? best : null }; r.deadline = Math.min(r.deadline, now + AFTER_FIRST); this.over();
    } else if (d.t === 'boom') { if (!this.boom(slot, p, d)) return; }
    else if (d.t === 'quit' && p.racing && r.phase !== 'lobby') { p.result ||= { out: true }; this.go(); this.over(); }
    else if (d.t === 'stop' && host && r.phase !== 'lobby') this.end();
    else return;
    await this.save();
  }
  // ---- the replay. Nothing here may ever disturb the race itself.
  book() { return this.env.REPLAY.get(this.env.REPLAY.idFromName(this.r.tape)); }
  /** One thing after the other: over the network, two calls may overtake each other. */
  later(job) { this.line = this.line.then(job).catch((e) => console.error('replay', e)); this.ctx.waitUntil(this.line); }
  /** By the rider's own clock (a[1]): positions often arrive in bursts. */
  write(slot, a, now) { const t = a[1]; if (!this.r.tape || !(t - (this.wrote.get(slot) ?? -99) > 0.055) || t > (now - this.r.startAt) / 1000 + 2) return; this.wrote.set(slot, t); if (this.pen.add(a) && this.pen.n >= PART) this.flush(); }
  flush() { if (!this.pen.n) return; const book = this.book(), part = this.pen.take(); this.later(() => book.add(part)); }
  /** Race over: keep it if somebody finished, then tell everybody. */
  keep() {
    const r = this.r, race = r.race, tape = r.tape; if (!tape) return; this.flush(); const book = this.book(); r.tape = null; if (!r.last.some((q) => q.time !== null)) { this.later(() => book.drop()); return; }
    const players = r.last.map((q) => ({ ...q, bike: r.players[q.slot].bike, rider: r.players[q.slot].rider }));
    const meta = { ...r.set, mark: r.mark, at: r.startAt, players, ...(r.set.rockets ? { shots: this.shots, hits: this.hits } : {}) };
    this.later(async () => { if (await book.finish(meta) && this.r.race === race && this.r.phase === 'lobby') { this.r.replay = tape; await this.save(); } });
  }
  // ---- rockets mode: passes on who fired and who was hit
  fire(slot, p, d, now) {
    const r = this.r, t = (now - r.startAt) / 1000; if (!r.set.rockets || r.phase !== 'race' || !p.racing || p.result || !triple(d.p) || !triple(d.v) || Math.hypot(...d.v) > 120 || !(Math.abs(d.at - t) < 3) || !Number.isInteger(d.n) || now - (this.fired.get(slot) || 0) < 2000) return;
    this.fired.set(slot, now); if (this.shots.length < 2000) this.shots.push([slot, d.n, d.at, ...d.p, ...d.v]); this.pass(slot, { t: 'fire', by: slot, n: d.n, at: d.at, p: d.p, v: d.v });
  }
  /** Told by the one who was hit. */
  boom(slot, p, d) {
    const r = this.r, by = r.players[d.by]; if (!r.set.rockets || r.phase !== 'race' || !p.racing || p.result || d.by === slot || !by?.racing || !triple(d.p) || !Number.isFinite(d.at) || !this.shots.some((q) => q[0] === d.by && q[1] === d.n) || this.hits.some((q) => q[0] === slot && (d.at - q[3] < 4 || (q[1] === d.by && q[2] === d.n)))) return false;
    this.hits.push([slot, d.by, d.n, d.at, ...d.p]); by.hits = (by.hits || 0) + 1; this.pass(slot, { t: 'boom', who: slot, by: d.by, n: d.n, at: d.at, p: d.p }); return true;
  }
  pass(slot, m) { const s = JSON.stringify(m); for (const w of this.live()) if (w.deserializeAttachment().slot !== slot) { try { w.send(s); } catch (_) { /* closing */ } } }
  racers() { return Object.values(this.r.players).filter((p) => p.racing && p.on && !p.result?.out); }
  /** Lights out once everybody has loaded the track. */
  go(force) { const r = this.r; if (r.phase !== 'load') return; const l = this.racers(); if (!l.length) return this.end(); if (!force && !l.every((p) => p.ready)) return; r.phase = 'race'; r.tape = newId(); this.pen.clear(); this.wrote.clear(); this.fired.clear(); this.shots = []; this.hits = []; r.startAt = Date.now() + COUNTDOWN; r.deadline = r.startAt + LONGEST; }
  over() { if (this.r.phase === 'race' && this.racers().every((p) => p.result)) this.end(); }
  end() {
    const r = this.r, raced = r.phase === 'race'; if (raced) r.last = Object.entries(r.players).filter(([, p]) => p.racing).map(([k, p]) => ({ slot: +k, name: p.name, time: p.result?.time ?? null, best: p.result?.best ?? null, ...(r.set.rockets ? { hits: p.hits || 0 } : {}) })).sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9)); if (raced) this.keep();
    r.phase = 'lobby'; r.startAt = r.deadline = 0; for (const p of Object.values(r.players)) p.racing = p.ready = false;
  }
  async webSocketClose(ws, code) { try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch (_) { /* gone */ } await this.gone(ws); }
  async webSocketError(ws) { await this.gone(ws); }
  async gone(ws) {
    const { slot, old, token } = ws.deserializeAttachment(), r = this.r; if (old || r.players[slot]?.token !== token) return; r.players[slot].on = false;
    if (!Object.values(r.players).some((p) => p.on)) r.deadline = Date.now() + EMPTY; else { this.keepHost(); this.go(); this.over(); } await this.save();
  }
  async alarm() {
    const r = this.r; if (!Object.values(r.players).some((p) => p.on)) { this.r = fresh(); await this.ctx.storage.deleteAll(); return; }
    r.deadline = 0; if (r.phase === 'load') { if (this.racers().some((p) => p.ready)) this.go(true); else this.end(); } else if (r.phase === 'race') this.end(); await this.save();
  }
}

/** One saved race. Its id is the only way to it. */
export class Replay extends DurableObject {
  async add(part) {
    const s = this.ctx.storage, q = s.sql; q.exec('CREATE TABLE IF NOT EXISTS part (n INTEGER PRIMARY KEY, b BLOB)'); if (await s.get('meta')) return; if (await s.getAlarm() === null) await s.setAlarm(Date.now() + UNFINISHED);
    if (q.databaseSize < MOST) q.exec('INSERT INTO part (b) VALUES (?)', part);
  }
  async finish(meta) { if (await this.ctx.storage.getAlarm() === null) return false; await this.ctx.storage.put('meta', meta); await this.ctx.storage.setAlarm(Date.now() + KEEP); return true; }
  async drop() { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }
  async load() {
    const s = this.ctx.storage, meta = await s.get('meta'); if (!meta) return null; if (await s.getAlarm() < Date.now() + KEEP - DAY) await s.setAlarm(Date.now() + KEEP);
    return bind(meta, [...s.sql.exec('SELECT b FROM part ORDER BY n')].map((x) => x.b));
  }
  async alarm() { await this.ctx.storage.deleteAll(); }
}
