// Fire, smoke, sparks and rockets for the rockets mode. Drawn in the running game's own scene: one draw for all particles, one for all rockets.
const MAX = 900, FIRE = 0, SMOKE = 1, SPARK = 2, RING = 3, GLOW = 4, SCORCH = 5, FLASH = 6, DIRT = 7;
const rnd = (a, b) => a + Math.random() * (b - a);
const END = '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

const VERT = `attribute vec4 a, b, c; varying vec2 vP; varying vec4 vC;
void main() {
  vP = position.xy; vC = c; vec3 w = a.xyz; float k = c.x; vec4 m;
  if (k > 2.5 && k < 5.5) { vec3 n = normalize(b.xyz), t = normalize(cross(n, vec3(0.31, 0.02, 0.95))), u = cross(n, t); m = viewMatrix * vec4(w + (t * vP.x + u * vP.y) * a.w, 1.0); }
  else { m = viewMatrix * vec4(w, 1.0);
    if (k > 1.5 && k < 2.5) { vec3 d = (viewMatrix * vec4(b.xyz, 0.0)).xyz; float l = length(d.xy); vec2 x = l > 0.001 ? d.xy / l : vec2(1.0, 0.0); m.xy += x * vP.x * (a.w + l * 0.035) + vec2(-x.y, x.x) * vP.y * a.w; }
    else { float s = sin(b.w), q = cos(b.w); m.xy += mat2(q, s, -s, q) * vP * a.w; } }
  gl_Position = projectionMatrix * m;
}`;
const FRAG = `varying vec2 vP; varying vec4 vC;
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return n1(p) * 0.53 + n1(p * 2.1 + 3.7) * 0.29 + n1(p * 4.3 + 9.1) * 0.18; }
void main() {
  float k = vC.x, L = vC.y, s = vC.z, al = vC.w, r = length(vP), d = 0.0, add = 0.0; vec3 col = vec3(0.0); if (r > 1.0) discard;
  if (k < 0.5) { float n = fbm(vP * 2.1 + s * 17.0 + vec2(0.0, -L * 0.9)); float q = 1.0 - r * 1.02 + (n - 0.5) * 1.25 - L * 0.42; d = smoothstep(0.0, 0.32, q) * al; float heat = clamp(q * 1.25 + 0.55 - L * 1.25, 0.0, 1.0);
    col = mix(vec3(0.035, 0.03, 0.028), vec3(1.7, 0.27, 0.025), smoothstep(0.08, 0.42, heat)); col = mix(col, vec3(2.7, 0.95, 0.10), smoothstep(0.42, 0.78, heat)); col = mix(col, vec3(4.2, 2.7, 1.0), smoothstep(0.86, 1.0, heat)); add = smoothstep(0.15, 0.7, heat) * 0.4; }
  else if (k < 1.5) { float n = fbm(vP * 1.7 + fract(s) * 23.0 + L * 0.35); d = smoothstep(0.0, 0.55, 1.0 - r + (n - 0.5) * 1.1) * al; float tone = floor(s) * 0.1; col = vec3(1.0, 0.96, 0.92) * mix(0.35, 1.0, clamp(0.5 + vP.y * 0.35 + (n - 0.5) * 1.3, 0.0, 1.0)) * (0.06 + tone * 0.55); }
  else if (k < 2.5) { d = smoothstep(1.0, 0.1, abs(vP.y)) * smoothstep(1.0, 0.3, abs(vP.x)) * al; col = mix(vec3(5.0, 2.4, 0.5), vec3(2.6, 0.38, 0.03), smoothstep(0.0, 0.6, L)); add = 0.55; }
  else if (k < 3.5) { float n = fbm(vP * 5.0 + s * 9.0); d = smoothstep(0.62, 0.9, r) * smoothstep(1.0, 0.92, r) * (0.55 + n * 0.7) * al; col = vec3(0.75, 0.62, 0.48); add = 0.2; }
  else if (k < 4.5) { d = pow(1.0 - r, 2.0) * al; col = vec3(3.4, 1.3, 0.25); add = 1.0; }
  else if (k < 5.5) { float n = fbm(vP * 3.2 + s * 11.0); d = smoothstep(0.05, 0.6, 1.0 - r + (n - 0.5) * 0.9) * al; col = vec3(0.012, 0.010, 0.009); }
  else if (k < 6.5) { float g = atan(vP.y, vP.x), ray = pow(abs(sin(g * 4.0 + s * 6.0)), 14.0) * 0.5; d = (pow(1.0 - r, 2.6) + ray * pow(1.0 - r, 1.6)) * al; col = vec3(7.0, 5.2, 2.6); add = 1.0; }
  else { float n = n1(vP * 2.0 + s * 31.0); d = smoothstep(0.35, 0.5, 1.0 - r + (n - 0.5) * 0.7) * al; col = vec3(0.17, 0.095, 0.05) * (0.6 + n * 0.8); }
  if (d < 0.004) discard; gl_FragColor = vec4(col, 1.0);
  ${END}  gl_FragColor = vec4(gl_FragColor.rgb * d, d * (1.0 - add));
}`;

export class Blast {
  constructor(ride) {
    const { g, kit } = ride, T = kit.THREE, F32 = ride.win.Float32Array; this.g = g;        // the frame's own kind of array: three.js there does not know ours
     this.T = T; this.l = []; this.force = 0; this.out = null; this.ride = ride;
    const q = this.geo = new T.InstancedBufferGeometry(); q.setAttribute('position', new T.BufferAttribute(new F32([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
    for (const k of ['a', 'b', 'c']) { q.setAttribute(k, new T.InstancedBufferAttribute(new F32(MAX * 4), 4)); q.attributes[k].setUsage(T.DynamicDrawUsage); } q.instanceCount = 1;        // one that cannot be seen, so that everything is ready before the first bang
    this.mat = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor });
    this.mesh = new T.Mesh(q, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; g.scene.add(this.mesh); this.v = new T.Vector3(); this.rocketMesh();
  }
  rocketMesh() {
    const T = this.T, F32 = this.ride.win.Float32Array, part = [], put = (geo, col, f) => { const n = geo.toNonIndexed(); f(n); part.push([n, new T.Color(col)]); };       // built along +x
    put(new T.CylinderGeometry(0.075, 0.075, 0.56, 12), '#f3f0e8', (n) => n.rotateZ(-Math.PI / 2)); put(new T.ConeGeometry(0.075, 0.2, 12), '#ffffff', (n) => { n.rotateZ(-Math.PI / 2); n.translate(0.38, 0, 0); }); put(new T.CylinderGeometry(0.079, 0.079, 0.07, 12), '#ffffff', (n) => { n.rotateZ(-Math.PI / 2); n.translate(0.16, 0, 0); }); put(new T.CylinderGeometry(0.05, 0.07, 0.07, 12), '#22242a', (n) => { n.rotateZ(-Math.PI / 2); n.translate(-0.31, 0, 0); });
    for (let i = 0; i < 4; i++) put(new T.BoxGeometry(0.17, 0.15, 0.014), '#ffffff', (n) => { n.translate(-0.2, 0.13, 0); n.rotateX(i * Math.PI / 2); });
    const N = part.reduce((s, [n]) => s + n.attributes.position.count, 0), P = new F32(N * 3), M = new F32(N * 3), C = new F32(N * 4); let o = 0;
    part.forEach(([n, c], i) => { P.set(n.attributes.position.array, o * 3); M.set(n.attributes.normal.array, o * 3); for (let j = 0; j < n.attributes.position.count; j++) C.set([c.r, c.g, c.b, i === 0 || i === 3 ? 0 : 1], (o + j) * 4); o += n.attributes.position.count; n.dispose(); });
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(P, 3)); geo.setAttribute('normal', new T.BufferAttribute(M, 3)); geo.setAttribute('paint', new T.BufferAttribute(C, 4));
    const mat = new T.ShaderMaterial({ vertexShader: `attribute vec4 paint; varying vec3 vN, vK; void main() { vN = mat3(instanceMatrix) * normal; vK = mix(paint.rgb, instanceColor, paint.a); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec3 vN, vK; void main() { vec3 n = normalize(vN); gl_FragColor = vec4(vK * (0.42 + 0.95 * max(0.0, dot(n, normalize(vec3(0.4, 0.8, 0.35)))) + 0.15 * n.y), 1.0);\n${END}}` });
    const m = this.rockets = new T.InstancedMesh(geo, mat, 24); m.frustumCulled = false; m.setColorAt(0, new T.Color('#fff')); m.count = 1; m.setMatrixAt(0, new T.Matrix4().makeScale(0, 0, 0)); this.g.scene.add(m); this.M = new T.Matrix4(); this.Q = new T.Quaternion(); this.X = new T.Vector3(1, 0, 0); this.D = new T.Vector3(); this.One = new T.Vector3(1.25, 1.25, 1.25); this.K = new T.Color();
  }
  /** list: [{ x, y, z, dx, dy, dz, colour, spin }] */
  show(list) {
    const m = this.rockets; let i = 0; for (const r of list) { if (i === 24) break; this.Q.setFromUnitVectors(this.X, this.D.set(r.dx, r.dy, r.dz).normalize()); this.M.compose(this.v.set(r.x, r.y, r.z), this.Q, this.One); m.setMatrixAt(i, this.M); m.setColorAt(i, this.K.set(r.colour)); i++; }
    if (!i) m.setMatrixAt(i++, this.M.makeScale(0, 0, 0)); m.count = i; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  }
  put(k, p, o) { if (this.l.length >= MAX - 1) this.l.shift(); this.l.push({ k, x: p[0], y: p[1], z: p[2], vx: 0, vy: 0, vz: 0, s0: 1, s1: 1, life: 1, age: 0, rot: rnd(0, 6.3), vr: 0, seed: Math.random(), drag: 0, g: 0, al: 1, n: null, wait: 0, ...o }); }
  /** What a flying rocket leaves behind, between two moments. */
  trail(a, b, dir) {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.min(12, Math.ceil(d / 0.8)); for (let i = 0; i < n; i++) { const k = (i + Math.random()) / n, p = [0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * k - dir[j] * 0.5); this.put(SMOKE, p, { s0: 0.13, s1: rnd(0.5, 0.85), life: rnd(0.7, 1.25), al: 0.42, seed: 9 + Math.random() * 0.99, vx: rnd(-0.4, 0.4), vy: rnd(0.1, 0.7), vz: rnd(-0.4, 0.4), vr: rnd(-1, 1) }); }
    const t = [0, 1, 2].map((j) => b[j] - dir[j] * 0.52); this.put(FLASH, t, { s0: 0.62, s1: 0.45, life: 0.045 }); this.put(FIRE, t, { s0: 0.2, s1: 0.1, life: 0.09, vx: -dir[0] * 9, vy: -dir[1] * 9, vz: -dir[2] * 9 });
  }
  muzzle(p, dir) { this.put(FLASH, p, { s0: 1.1, s1: 1.6, life: 0.09 }); for (let i = 0; i < 9; i++) this.put(SMOKE, p, { s0: 0.2, s1: rnd(0.7, 1.2), life: rnd(0.4, 0.8), al: 0.35, seed: 8 + Math.random() * 0.99, vx: -dir[0] * rnd(1, 6) + rnd(-1.5, 1.5), vy: rnd(-0.3, 1.2), vz: -dir[2] * rnd(1, 6) + rnd(-1.5, 1.5), drag: 3 }); }
  /** The bang. p: where; n: the ground's normal; h: the ground's height there. */
  boom(p, n, h) {
    const low = p[1] - h < 2.6, c = [p[0], Math.max(p[1], h + 0.5), p[2]], up = low ? 1 : 0, ball = (s, u = 0) => { const a = rnd(0, 6.283), e = Math.asin(rnd(low ? 0.02 : -1, 1)), q = Math.cos(e) * s; return { vx: Math.cos(a) * q, vy: Math.sin(e) * s + u, vz: Math.sin(a) * q }; };
    this.put(FLASH, c, { s0: 5.5, s1: 8.5, life: 0.13 }); this.put(FLASH, c, { s0: 3, s1: 2, life: 0.26 });
    if (low) { const f = [p[0], h + 0.07, p[2]]; this.put(SCORCH, f, { n, s0: 2.3, s1: 2.5, life: 24, al: 0.85 }); this.put(GLOW, f, { n, s0: 9, s1: 7, life: 0.55, al: 0.9 }); this.put(RING, [p[0], h + 0.16, p[2]], { n, s0: 0.8, s1: 9.5, life: 0.5, al: 0.75 }); }
    for (let i = 0; i < 16; i++) this.put(FIRE, c, { ...ball(rnd(2, 8.5), 1.5 * up), s0: rnd(0.6, 1.1), s1: rnd(1.8, 3.0), life: rnd(0.45, 0.95), drag: 4.2, g: -3, vr: rnd(-1.5, 1.5), wait: rnd(0, 0.05) });
    for (let i = 0; i < 6; i++) this.put(FIRE, c, { vx: rnd(-1, 1), vy: rnd(3, 8), vz: rnd(-1, 1), s0: 0.8, s1: rnd(1.5, 2.4), life: rnd(0.7, 1.15), drag: 2.4, g: -2, vr: rnd(-1, 1), wait: rnd(0.02, 0.1) });
    for (let i = 0; i < 20; i++) { const b = ball(rnd(1.5, 6), 1.6); this.put(SMOKE, c, { ...b, s0: rnd(0.7, 1.1), s1: rnd(2.2, 3.9), life: rnd(1.5, 3.2), al: rnd(0.5, 0.8), seed: (i % 3) + Math.random() * 0.99, drag: 2.6, g: -0.9, vr: rnd(-0.5, 0.5), wait: rnd(0.08, 0.3) }); }
    for (let i = 0; i < 38; i++) this.put(SPARK, c, { ...ball(rnd(7, 24), 3 * up), s0: 0.045, s1: 0.02, life: rnd(0.4, 1.3), drag: 0.9, g: 12, floor: h });
    if (low) for (let i = 0; i < 24; i++) this.put(DIRT, c, { ...ball(rnd(3, 11), 4), s0: rnd(0.05, 0.17), s1: 0.06, life: rnd(0.8, 1.7), g: 12, drag: 0.3, vr: rnd(-9, 9), floor: h });
    const d = this.g.camera.position.distanceTo(this.v.set(...c)); this.force = Math.min(1, this.force + 1 / (1 + (d / 9) ** 2)); this.bang(d);
  }
  clear() { this.l.length = 0; this.force = 0; }
  /** dt: how much race time has passed. */
  update(dt, cam) {
    const l = this.l, A = this.geo.attributes.a.array, B = this.geo.attributes.b.array, C = this.geo.attributes.c.array, e = cam.position; let j = 0;
    for (const p of l) { if (p.wait > 0) { p.wait -= dt; l[j++] = p; continue; } p.age += dt; if (p.age >= p.life) continue; const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy = p.vy * f - p.g * dt; p.vz *= f; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt; if (p.floor !== undefined && p.y < p.floor + 0.03) { p.y = p.floor + 0.03; p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; } l[j++] = p; } l.length = j;
    for (const p of l) p.d = p.n ? 1e6 + (p.k === SCORCH ? 1 : 0) : (p.x - e.x) ** 2 + (p.y - e.y) ** 2 + (p.z - e.z) ** 2; l.sort((a, b) => b.d - a.d);
    let i = 0; for (const p of l) { if (p.wait > 0) continue; const L = p.age / p.life, grow = p.k === SMOKE || p.k === FIRE || p.k === RING ? 1 - (1 - L) ** 2.4 : L, o = i * 4; A[o] = p.x; A[o + 1] = p.y; A[o + 2] = p.z; A[o + 3] = p.s0 + (p.s1 - p.s0) * grow; const n = p.n; B[o] = n ? n[0] : p.vx; B[o + 1] = n ? n[1] : p.vy; B[o + 2] = n ? n[2] : p.vz; B[o + 3] = p.rot;
      C[o] = p.k; C[o + 1] = L; C[o + 2] = p.seed; C[o + 3] = p.al * (p.k === SMOKE ? Math.min(1, L * 9) * (1 - L) ** 1.3 : p.k === SCORCH ? Math.min(1, (1 - L) * 4) : p.k === FIRE || p.k === DIRT ? Math.min(1, (1 - L) * 3) : 1 - L); i++; }
    if (!i) { A[3] = 0; C[3] = 0; i = 1; } this.geo.instanceCount = i; for (const k of ['a', 'b', 'c']) this.geo.attributes[k].needsUpdate = true; this.force *= Math.exp(-4.2 * dt); if (this.force < 0.004) this.force = 0;
  }
  /** Shakes the camera, after the game has placed it. */
  shake(cam) { const f = this.force * this.force; if (!f) return; const s = () => (Math.random() - 0.5) * f; cam.position.x += s() * 0.5; cam.position.y += s() * 0.5; cam.position.z += s() * 0.5; cam.rotateZ(s() * 0.09); cam.rotateX(s() * 0.05); }

  // ---- sound, made on the spot like the rest of the game's sound
  play(f) { const a = this.g.audio, c = a.ctx; if (!c || c.state !== 'running' || a.muted) return; try { if (!this.out) { this.out = c.createDynamicsCompressor(); this.out.gainer = c.createGain(); this.out.connect(this.out.gainer); this.out.gainer.connect(c.destination); } this.out.gainer.gain.value = a.volume; f(c, c.currentTime); } catch (_) { /* no sound */ } }
  hiss(c, t, dur, vol, type, f0, f1, q = 0.7) { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.g.audio.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random()); s.stop(t + dur); }
  tone(c, t, dur, vol, f0, f1) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur); }
  bang(d) { const v = 1.1 / (1 + (d / 16) ** 1.4); if (v < 0.02) return; this.play((c, t0) => { const t = t0 + Math.min(0.25, d / 340); if (d < 40) this.hiss(c, t, 0.09, v * 0.8, 'highpass', 2500, 900); this.hiss(c, t, 1.7, v, 'lowpass', d < 30 ? 2600 : 900, 70); this.tone(c, t, 0.9, v, 120, 26); this.hiss(c, t + 0.12, 2.4, v * 0.35, 'lowpass', 420, 60); }); }
  whoosh(d) { const v = 0.55 / (1 + (d / 9) ** 1.5); if (v < 0.02) return; this.play((c, t) => { this.hiss(c, t, 0.9, v, 'bandpass', 2400, 380, 0.9); this.tone(c, t, 0.16, v * 0.8, 190, 60); }); }
  remove() { for (const m of [this.mesh, this.rockets]) { this.g.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } this.rockets.dispose(); try { this.out?.gainer.disconnect(); } catch (_) { /* gone */ } }
}
