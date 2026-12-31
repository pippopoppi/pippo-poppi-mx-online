import { Net, newCode } from './net.js';
import { Ride, VERSIONS } from './versions.js';
import { Rival, pack, paintOwn, COLOURS, DELAY } from './riders.js';
import { Watch } from './watch.js';
import { fetchTape, DAYS } from './replay.js';
import { Rockets } from './rockets.js';
import { Engines } from './engines.js';

const $ = (id) => document.getElementById(id), KEY = 'pippo-poppi-mx-online', RATE = 12;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`, nth = (n) => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
const mine = { name: '', bike: 'red', rider: 'pro', v: 2 }; try { Object.assign(mine, JSON.parse(localStorage.getItem(KEY))); } catch (_) { /* private mode */ }
const remember = () => { try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch (_) { /* private mode */ } };

let opening = '';                                // the replay being loaded
let watching = false, skip = 0;                 // skip: the race this watcher has left
let room = null, ride = null, asked = '', trackErr = '', race = null;          // race: { no, place, phase, rivals, sent, done, startAt }
mine.tapes = (Array.isArray(mine.tapes) ? mine.tapes : []).filter((q) => q.at > Date.now() - DAYS * 864e5);
const net = new Net({ room: onRoom, state: onState, rocket: (m) => { if (race?.rockets) { if (m.t === 'fire') race.rockets.add(m); else race.rockets.hit(m); } }, lost: () => { say('Connection lost. Trying again…'); }, closed: (why) => { home(why); } });
const me = () => ({ name: mine.name, bike: mine.bike, rider: mine.rider, ...(watching ? { watch: 1 } : {}) });
const say = (t) => { $('note').textContent = t; if (room && !race) $('status').textContent = t; };
const at = (where) => { document.body.dataset.at = where; $('home').hidden = where !== 'home'; $('room').hidden = where !== 'room'; $('race').hidden = where !== 'race'; $('game').hidden = where === 'home'; };

// ---------------------------------------------------------------- lobby
function home(err = '') { watching = false; endRace(!!race?.tape); net.leave(); room = null; opening = ''; ride?.close(); ride = null; delete document.body.dataset.v; asked = ''; at('home'); $('err').textContent = err; history.replaceState(null, '', location.pathname + location.search); shelf(); }
function enter(code, create) {
  mine.name = $('name').value.trim().slice(0, 14) || 'Rider'; remember(); $('err').textContent = 'Connecting…'; net.join(code, me(), create);
  if (matchMedia('(pointer: coarse)').matches && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
}
$('name').value = mine.name === 'Rider' ? '' : mine.name; const linked = () => location.hash.match(/^#r=([a-z0-9]{12})$/)?.[1]; $('code').value = linked() ? '' : location.hash.slice(1, 5).toUpperCase().replace(/[^A-Z]/g, '');
if ($('code').value) { $('joinForm').querySelector('button').classList.add('go'); $('err').textContent = `You are invited to race ${$('code').value}. Type your name and press Join`; }
$('btnNew').onclick = () => enter(newCode(), true);
$('joinForm').onsubmit = (e) => { e.preventDefault(); const c = $('code').value.toUpperCase(); if (/^[A-HJKLMNP-Z]{4}$/.test(c)) enter(c, false); else $('err').textContent = 'The code has 4 letters'; };
$('btnExit').onclick = () => home();
$('btnShare').onclick = () => {
  share($('btnShare'), net.code, `Race me! Code ${net.code}`);
};
async function share(b, hash, text) {
  const url = `${location.origin}${location.pathname}#${hash}`, was = b.dataset.was ||= b.textContent; if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: 'Pippo Poppi MX Online', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; setTimeout(() => { b.textContent = was; }, 2500); } catch (_) { if (race) $('note').textContent = url; else $('status').textContent = url; }
}
const change = (o) => net.send({ t: 'set', ...room.set, ...o });
for (const b of $('pickV').children) b.onclick = () => { mine.v = +b.value; remember(); change({ v: mine.v, track: VERSIONS[b.value].tracks[0].id }); };
for (const b of $('pickMode').children) b.onclick = () => change({ rockets: b.value === 'rockets' });
for (const b of $('pickLaps').children) b.onclick = () => change({ laps: +b.value });
$('pickTrack').onchange = (e) => change({ track: e.target.value });
for (const [id, k] of [['pickBike', 'bike'], ['pickRider', 'rider']]) $(id).onchange = (e) => { mine[k] = e.target.value; remember(); net.me = me(); net.send({ t: 'me', ...me() }); ride?.wear(mine.bike, mine.rider); };
for (const b of $('pickRole').children) b.onclick = () => net.send({ t: 'me', ...me(), watch: b.value === 'watch' });
$('btnStart').onclick = () => net.send({ t: 'start' });
document.addEventListener('click', () => ride?.sound());

const hitText = (n) => `${n} ${n === 1 ? 'hit' : 'hits'}`;
function fill(sel, list, value) { const key = list.map((q) => q.id).join(); if (sel.dataset.key !== key) { sel.dataset.key = key; sel.replaceChildren(...list.map((q) => { const o = el('option', '', q.name); o.value = q.id; return o; })); } sel.value = value; }
function lobby() {
  const { set, players, host, you, phase, last } = room, V = VERSIONS[set.v], boss = host === you, wait = phase !== 'lobby', riders = players.filter((p) => !p.watch), all = [...riders, ...players.filter((p) => p.watch)]; $('roomCode').textContent = net.code; $('who').textContent = `Riders (${riders.length} of 6)`;
  $('riders').replaceChildren(...all.map((p) => { const li = el('li'), d = el('i', p.watch ? 'dot eye' : 'dot'); if (!p.watch) d.style.background = COLOURS[p.slot]; li.append(d, el('span', '', p.name + (p.slot === you ? ' (you)' : '')), el('small', '', [p.watch && 'Watching', p.slot === host && 'Starts the race'].filter(Boolean).join(' · '))); return li; }));
  for (const b of $('pickV').children) b.setAttribute('aria-pressed', +b.value === set.v); for (const b of $('pickMode').children) b.setAttribute('aria-pressed', (b.value === 'rockets') === !!set.rockets); $('modeNote').hidden = !set.rockets; for (const b of $('pickLaps').children) b.setAttribute('aria-pressed', +b.value === set.laps); fill($('pickTrack'), V.tracks, set.track); $('setup').disabled = !boss || wait;
  for (const b of $('pickRole').children) { b.setAttribute('aria-pressed', (b.value === 'watch') === watching); b.disabled = wait; } $('looks').hidden = !V.bikes || watching; if (V.bikes) { fill($('pickBike'), V.bikes, mine.bike); fill($('pickRider'), V.riders, mine.rider); }
  const boot = !ride?.g; $('btnStart').hidden = !boss || wait; $('btnStart').disabled = boot || !!trackErr || !riders.length; $('btnStart').textContent = boot ? 'Loading…' : players.length > 1 || watching ? 'Start the race' : 'Ride alone'; $('btnWatch').hidden = !wait;
  $('status').textContent = trackErr || (wait ? 'A race is on' : boot ? 'Loading the game…' : boss ? (!riders.length ? 'Somebody has to ride: invite a friend or choose Ride' : players.length > 1 ? '' : 'Invite your friends, then start') : `Waiting for ${players.find((p) => p.slot === host)?.name || 'the host'} to start`);
  $('results').hidden = !last; $('tapeRow').hidden = !room.replay; if (last) $('results').querySelector('ol').replaceChildren(...last.map((q, i) => { const li = el('li'); li.append(el('span', '', q.time === null ? '–' : `${i + 1}`), el('span', '', q.name), el('span', '', q.time === null ? 'Not finished' : fmt(q.time))); const more = [q.best && `Best lap ${fmt(q.best)}`, q.hits !== undefined && hitText(q.hits)].filter(Boolean).join(' · '); if (more) li.append(el('small', '', more)); return li; }));
}
/** Keep the right game and track running behind the lobby. */
function show(set = room.set) {
  document.body.dataset.v = set.v; if (ride?.v !== set.v) { ride?.close(); asked = trackErr = ''; const f = $('game').cloneNode(); $('game').replaceWith(f); f.hidden = false; const mineNow = ride = new Ride(set.v, f, { loaded: () => { if (room) lobby(); }, frame, lap, leave }); ride.ready.then(() => ride === mineNow && ride.wear(mine.bike, mine.rider)).catch((e) => { if (ride === mineNow) { trackErr = e.message; if (room) lobby(); } }); }
  if (asked === set.track) return ride.queue; asked = set.track; trackErr = ''; const r = ride; return r.track(set.track).then(() => { if (r === ride && !race) r.idle(); }).catch((e) => { if (r === ride) { trackErr = e.message; asked = ''; if (room) lobby(); } throw e; });
}

function onRoom(m) {
  room = m; if (m.replay) keepTape(m.replay, { ...m.set, at: Date.now(), players: m.last }); if (race?.tape || opening) { if (m.phase === 'lobby') return; opening = ''; endRace(true); }        // a replay goes on until the next race starts
  history.replaceState(null, '', `${location.pathname}${location.search}#${net.code}`); $('note').textContent = ''; const self = m.players.find((p) => p.slot === m.you), riding = self?.racing && !self.result?.out, inRace = m.phase !== 'lobby' && (riding || (!self?.racing && skip !== m.race)); watching = !!self?.watch; net.me = me();
  if (!inRace) { if (race) endRace(true); at('room'); show().catch(() => {}); lobby(); return; }
  if (race?.no !== m.race) startRace(m); race.players = m.players.filter((p) => p.racing);
  if (m.phase === 'race' && !race.startAt) race.startAt = m.startAt; if (race.ready) { if (m.phase === 'load' && !race.eye && !self.ready) net.send({ t: 'ready', race: race.no, mark: ride.mark() }); rivals(); } if (race.eye && race.startAt && !race.gone) race.eye.show(); if (race.done && !self.result) net.send(race.done); note();
}

// ---------------------------------------------------------------- race
async function startRace(m) {
  const R = race = { no: m.race, laps: m.set.laps, startAt: 0, rivals: new Map(), sent: 0, shown: 0, done: null, players: m.players.filter((p) => p.racing), last: null, eye: null }, self = m.players.find((p) => p.slot === m.you); if (!self?.racing) R.eye = new Watch(R, { controls: $('eye'), who: $('eyeWho'), cam: $('eyeCam') }); at('race'); $('board').replaceChildren(); $('place').firstElementChild.textContent = $('place').lastElementChild.textContent = ''; big('Loading the track', true);
  try { await show(); await ride.wear(mine.bike, mine.rider); if (race !== R) return; if (R.eye) { R.eye.start(ride); ride.sound(); arm(R, null); R.ready = true; await rivals(); if (race === R) big(R.startAt ? '' : 'Waiting for the riders', true); return; } const order = R.players.map((p) => p.slot); ride.grid(((order.indexOf(m.you) + m.race) % order.length)); paintOwn(ride, m.you); arm(R, m.you); R.ready = true; await rivals(); if (race !== R) return; big('Waiting for the others', true); net.send({ t: 'ready', race: R.no, mark: ride.mark() }); }
  catch (e) { console.error(e); if (race === R) { net.send({ t: 'quit' }); trackErr = e.message; } }
}
/** Rockets mode, for this race or replay. */
function arm(R, me, on = room?.set.rockets) {
  if (!on) return; const name = (s) => R.players.find((p) => p.slot === s)?.name || 'Somebody'; R.rockets = new Rockets(ride, R, me, (m) => net.send(m), (who, by) => { if (by === me && !R.done) { big(`You hit ${name(who)}!`, true, 1600); ride.beep(880); setTimeout(() => ride.beep(1320), 110); } }); ride.shake = (c) => R.rockets.fx.shake(c);
}
/** One model for each opponent, built once. */
function rivals() { const R = race; for (const p of R.players) if ((R.tape || p.slot !== room.you) && !R.rivals.has(p.slot)) { const q = new Rival(p); R.rivals.set(p.slot, q); q.built = q.build(ride).catch((e) => console.error(e)); } return Promise.all([...R.rivals.values()].map((q) => q.built)); }
function endRace(byServer) { if (!race) return; if (!byServer) net.send({ t: 'quit' }); race.eye?.stop(); race.engines?.stop(); if (race.rockets) { ride.shake = null; race.rockets.stop(); } for (const q of race.rivals.values()) q.remove(); race = null; delete document.body.dataset.tape; $('tape').hidden = true; big(''); $('note').textContent = ''; if (ride) { ride.racing = false; if (ride.g) ride.idle(); } }
function leave() { if (race?.tape) closeTape(); else if (race?.eye) { skip = race.no; endRace(true); at('room'); lobby(); } else if (race) net.send({ t: 'quit' }); }
$('eyeLeave').onclick = leave; $('btnWatch').onclick = () => { skip = 0; onRoom(room); };
function onState(a) { race?.rivals.get(a[0])?.hear(a); }
let bigT; function big(t, words = false, ms = 0) { clearTimeout(bigT); $('big').textContent = t; $('big').className = words ? 'words' : ''; if (ms) bigT = setTimeout(() => { $('big').textContent = ''; }, ms); }
const clock = () => (race.tape ? race.tape.t : race.startAt ? (net.now() - race.startAt) / 1000 : -99);

/** Called by the game just before it draws each picture. */
function frame(r, dt) {
  const R = race; if (!R || r !== ride || !R.ready) return; if (R.tape) R.tape.step(R.rivals, performance.now()); const t = clock(), g = r.g;
  if (R.startAt && !R.gone) {
    if (t >= 0) { R.gone = true; r.go(); big('GO!', false, 900); r.beep(1320); } else { const n = Math.ceil(-t); if (n <= 3 && n !== R.count) { R.count = n; big(String(n)); r.beep(660); } else if (n > 3 && R.count !== 9) { R.count = 9; big('Get ready', true); } }
  }
  const T = r.kit.THREE; R.m ||= new T.Matrix4(); R.f ||= new T.Frustum(); g.camera.updateMatrixWorld(); R.f.setFromProjectionMatrix(R.m.multiplyMatrices(g.camera.projectionMatrix, g.camera.matrixWorldInverse)); for (const q of R.rivals.values()) q.update(t, dt, g.camera, R.f); if (R.eye) (R.engines ||= new Engines(r)).update(R.rivals, t, R.tape ? (R.tape.playing ? R.tape.speed : 0) : 1); if (R.rockets && R.gone) R.rockets.update(R.eye ? t - DELAY : t, g.state === 'play');
  if (R.gone || R.startAt) { const now = performance.now(), gap = g.state === 'play' ? 1000 / RATE : 500; if (!R.eye && now - R.sent >= gap - 4) { R.sent = now; net.send(pack(r, t)); } if (now - R.shown > 250) { R.shown = now; board(r); if (R.tape) reel(); } }
}
function lap(r) {
  if (!race || race.eye) return; if (r.laps >= race.laps && !race.done) { race.done = { t: 'finish', race: race.no, time: clock(), best: r.best }; net.send(race.done); r.beep(1760); note(); } else if (r.laps === race.laps - 1) big('Last lap', true, 1800);
}
function standing(r) {
  const R = race, len = r.g.track.line.length, l = R.players.map((p) => { const you = !R.tape && p.slot === room.you, q = R.rivals.get(p.slot), time = R.tape ? (p.time !== null && R.tape.t >= p.time ? p.time : null) : p.result?.time ?? (you ? R.done?.time : null) ?? null; return { p, you, time, out: p.result?.out || !p.on, prog: you ? r.progress() : q ? q.prog : -1 }; });
  l.sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9) || (a.out ? 1 : 0) - (b.out ? 1 : 0) || b.prog - a.prog); const i = l.findIndex((q) => q.you); return { l, i, len };
}
function board(r) {
  const { l, i, len } = standing(r), own = l[i] || l[0]; if (!own) return; if (race.eye) { $('place').firstElementChild.textContent = ''; $('place').lastElementChild.textContent = `${race.tape ? 'Replay' : 'Watching'} · lap ${Math.max(1, Math.min(race.laps, Math.floor(own.prog) + 1))} of ${race.laps}`; race.eye.order = l.map((q) => q.p.slot); race.eye.show(); }
  else $('place').firstElementChild.textContent = l.length > 1 ? `${nth(i + 1)}` : ''; if (!race.eye) $('place').lastElementChild.textContent = race.done ? 'Finished' : `Lap ${Math.min(race.laps, r.laps + 1)} of ${race.laps}`;
  $('board').replaceChildren(...(l.length > 1 ? l : []).map((q) => { const li = el('li', q.you ? 'me' : ''), d = el('i', 'dot'), m = Math.round((q.prog - own.prog) * len); d.style.background = COLOURS[q.p.slot]; const hits = race.rockets ? (race.tape ? race.rockets.count(q.p.slot, race.tape.t) : q.p.hits || 0) : 0; li.append(d, el('span', '', q.p.name + (hits ? ` (${hitText(hits)})` : '')), el('small', '', q.time !== null ? fmt(q.time) : q.out ? 'out' : q === own || !race.gone || !race.rivals.get(q.p.slot)?.heard ? '' : `${m < 0 ? '−' : '+'}${Math.abs(m)} m`)); return li; }));
}
function note() { if (!race?.done) return; const { i, l } = standing(ride); big(l.length > 1 ? `${nth(i + 1)} place` : 'Finished', true); $('note').textContent = l.some((q) => q.time === null && !q.out) ? `${fmt(race.done.time)}. Waiting for the others` : fmt(race.done.time); }

// ---------------------------------------------------------------- replays
/** This browser's own list: races it was in, and replays it opened. */
function keepTape(id, { v, track, rockets, at: when, players }) { if (mine.tapes.some((q) => q.id === id)) return; mine.tapes = [{ id, v, ...(rockets ? { rockets } : {}), track: VERSIONS[v]?.tracks.find((q) => q.id === track)?.name || track, at: when, who: players.map((p) => p.name).join(', ') }, ...mine.tapes].slice(0, 20); remember(); }
function shelf() {
  $('shelf').hidden = !mine.tapes.length; $('tapes').replaceChildren(...mine.tapes.map((q) => { const li = el('li'), b = el('button'); b.type = 'button'; b.append(el('span', '', q.who), el('small', '', `${VERSIONS[q.v]?.name || ''}${q.rockets ? ' Rockets' : ''} · ${q.track} · ${new Date(q.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`)); b.onclick = () => openTape(q.id); li.append(b); return li; }));
}
async function openTape(id) {
  if (race || opening) return; opening = id; const mineNow = () => opening === id; at('race'); big('Loading the replay', true); if (!room) history.replaceState(null, '', `${location.pathname}${location.search}#r=${id}`);
  try {
    const tape = await fetchTape(id); if (!mineNow()) return; const m = tape.meta; if (!VERSIONS[m.v]) throw new Error('This replay is from another game'); await show(m); if (!mineNow()) return; keepTape(id, m);
    const R = race = { no: 0, laps: m.laps, startAt: 1, gone: true, rivals: new Map(), sent: 0, shown: 0, done: null, players: m.players.map((p) => ({ ...p, on: true })), tape }; R.eye = new Watch(R, { controls: $('eye'), who: $('eyeWho'), cam: $('eyeCam') }); R.eye.start(ride); ride.sound(); arm(R, null, m.rockets); R.rockets?.load(m.shots || [], m.hits || []); document.body.dataset.tape = ''; $('board').replaceChildren(); await rivals(); if (race !== R) return;
    opening = ''; R.ready = true; $('tape').hidden = false; big(''); reel(); if (m.mark && m.mark !== ride.mark()) { $('note').textContent = 'The track has changed since this race'; setTimeout(() => { if (race === R) $('note').textContent = ''; }, 6000); }
  } catch (e) { if (!mineNow()) return; opening = ''; if (e.lost) { mine.tapes = mine.tapes.filter((q) => q.id !== id); remember(); } if (race) endRace(true); big(''); if (room) { asked = ''; onRoom(room); $('status').textContent = e.message; } else home(e.message); }
}
function closeTape() { endRace(true); if (room) onRoom(room); else home(); }
/** The bar under a replay. */
function reel() { const q = race.tape; $('tapePlay').textContent = q.playing ? 'Pause' : 'Play'; $('tapeAt').min = q.start; $('tapeAt').max = q.end; $('tapeAt').value = q.t; $('tapeAt').setAttribute('aria-valuetext', fmt(Math.max(0, q.t))); $('tapeTime').textContent = `${fmt(Math.max(0, q.t)).slice(0, -3)} / ${fmt(q.end).slice(0, -3)}`; $('tapeSpeed').textContent = `${q.speed}×`; }
const jump = (t) => { race.tape.seek(t, race.rivals); ride.g.rig.snap = true; reel(); }, play = () => { race.tape.toggle(race.rivals); reel(); };
$('tapePlay').onclick = play; $('tapeAt').oninput = (e) => jump(+e.target.value); $('tapeSpeed').onclick = () => { const l = [1, 0.5, 0.25, 2], q = race.tape; q.speed = l[(l.indexOf(q.speed) + 1) % l.length]; reel(); };
$('tapeShare').onclick = () => share($('tapeShare'), `r=${race.tape.id}`, 'Watch this race'); $('btnTape').onclick = () => openTape(room.replay); $('btnTapeShare').onclick = () => share($('btnTapeShare'), `r=${room.replay}`, 'Watch this race');
window.addEventListener('hashchange', () => { if (linked() && !room && !race && !opening) openTape(linked()); });

window.MXOnline = { net, get ride() { return ride; }, get race() { return race; }, get room() { return room; } };
if (linked()) openTape(linked()); else { at('home'); shelf(); }
