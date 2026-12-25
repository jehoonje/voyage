// Sitting down (앉기) and the legs in the air (공중에서 다리). Every seat of the houses' furniture, from its own model, and the
// real figure on it, skinned: nothing of the body goes through the seat, its edge, its back or its arms, on either body,
// seated and on the way down; the steps there go round a chair and not through it; the players about you see the same.
// Then the falling clip, a fall, a jump, the rope and the wingsuit: long legs near together, no bent knees.
//   node tools/sit-test.mjs
import { readFileSync } from 'fs';
const noop = () => {};
const ctx2d = new Proxy({}, { get: (t, k) => (/^create(Radial|Linear|Pattern)/.test(String(k)) ? () => ({ addColorStop: noop }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document = { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }), getElementById: () => null, addEventListener: noop };
globalThis.addEventListener = noop; globalThis.localStorage = { getItem: () => null, setItem: noop, removeItem: noop }; globalThis.location = { search: '', href: 'http://x/', hostname: 'x', origin: 'http://x' };
globalThis.self = globalThis; globalThis.matchMedia = () => ({ matches: false, addEventListener: noop }); globalThis.Request = class { constructor(u) { this.url = u; } }; globalThis.fetch = () => new Promise(noop);
const THREE = await import('three');
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
const { createCharacter } = await import('../src/character/character.js');
const { CATALOG, BY_KEY, ROOM, FLOOR, UP, DOOR_IN, spotsOf, encodeLayout, createCabin } = await import('../src/cabin.js');
const { CABIN_FILES } = await import('../src/cabinFiles.js');
const { seatPose, sitDown, stepOff, STAND, BAG_PARTS } = await import('../src/seats.js');
const { suitPose } = await import('../src/wingsuit.js');
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

/* ---------- a piece's triangles, drawn as wide as the room draws it ---------- */
async function trisOf(key) {
  const b = readFileSync(new URL('../public/' + CABIN_FILES[key], import.meta.url)), jl = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + jl).toString());
  J.materials = (J.materials || []).map((m) => ({ name: m.name })); delete J.textures; delete J.images; delete J.samplers; // (the shape is enough)
  J.extensionsRequired = (J.extensionsRequired || []).filter((x) => /meshopt|quantization/.test(x)); J.extensionsUsed = J.extensionsRequired;
  let js = Buffer.from(JSON.stringify(J)); while (js.length % 4) js = Buffer.concat([js, Buffer.from(' ')]);
  const rest = b.subarray(20 + jl), h = Buffer.alloc(20); [0x46546c67, 2, 20 + js.length + rest.length, js.length, 0x4e4f534a].forEach((v, i) => h.writeUInt32LE(v, i * 4));
  const all = new Uint8Array(Buffer.concat([h, js, rest])), L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder); await MeshoptDecoder.ready;
  const g = await new Promise((r, j) => L.parse(all.buffer, '', r, j)); g.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g.scene, true), s = BY_KEY[key].w / (box.max.x - box.min.x), cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, out = [], v = new THREE.Vector3();
  g.scene.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position, I = o.geometry.index; for (let i = 0; i < (I ? I.count : p.count); i++) { v.fromBufferAttribute(p, I ? I.getX(i) : i).applyMatrix4(o.matrixWorld); out.push((v.x - cx) * s, (v.y - box.min.y) * s, (v.z - cz) * s); } });
  return new Float32Array(out);
}
/** how deep a point lies in it: rays both ways along each axis; within when most of them leave through a face from behind */
function solid(t) {
  const C = 0.05, bins = [new Map(), new Map(), new Map()], m = t.length / 9, N = new Float32Array(m * 3), P = [0, 0, 0];
  for (let i = 0; i < m; i++) {
    const o = i * 9, u = [0, 1, 2].map((k) => t[o + 3 + k] - t[o + k]), w = [0, 1, 2].map((k) => t[o + 6 + k] - t[o + k]);
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3, c = (a + 2) % 3; N[i * 3 + a] = u[b] * w[c] - u[c] * w[b];
      const lim = (k, f) => Math.floor(f(t[o + k], t[o + 3 + k], t[o + 6 + k]) / C);
      for (let p = lim(b, Math.min); p <= lim(b, Math.max); p++) for (let q = lim(c, Math.min); q <= lim(c, Math.max); q++) { const k = p * 4096 + q; if (!bins[a].has(k)) bins[a].set(k, []); bins[a].get(k).push(i); }
    }
  }
  return (x, y, z) => {
    P[0] = x; P[1] = y; P[2] = z; let within = 0, depth = 9;
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3, c = (a + 2) % 3, list = bins[a].get(Math.floor(P[b] / C) * 4096 + Math.floor(P[c] / C)); if (!list) return 0;
      let up = 9, un = 0, dn = 9, dw = 0;
      for (const i of list) {
        const o = i * 9, e = N[i * 3 + a]; if (Math.abs(e) < 1e-9) continue;
        const ab = t[o + b], ac = t[o + c], D = (t[o + 3 + b] - ab) * (t[o + 6 + c] - ac) - (t[o + 6 + b] - ab) * (t[o + 3 + c] - ac); if (Math.abs(D) < 1e-12) continue;
        const u = ((P[b] - ab) * (t[o + 6 + c] - ac) - (t[o + 6 + b] - ab) * (P[c] - ac)) / D, v = ((t[o + 3 + b] - ab) * (P[c] - ac) - (P[b] - ab) * (t[o + 3 + c] - ac)) / D; if (u < 0 || v < 0 || u + v > 1) continue;
        const d = t[o + a] + u * (t[o + 3 + a] - t[o + a]) + v * (t[o + 6 + a] - t[o + a]) - P[a]; if (d > 0 && d < up) { up = d; un = e; } if (d <= 0 && -d < dn) { dn = -d; dw = e; }
      }
      if (up < 9 && un > 0) { within++; depth = Math.min(depth, up); } if (dn < 9 && dw < 0) { within++; depth = Math.min(depth, dn); }
    }
    return within >= 4 ? depth : 0;
  };
}

/* ---------- the figure ---------- */
async function figure(body, bottom) { const c = createCharacter(new THREE.Scene()); await c.apply({ body, bottom }); c.hideParts(BAG_PARTS, true); return c; }
const G = (o) => ({ x: 0, y: 0, z: 0, face: 0, swim: false, grounded: true, land: 0, pace: 1, ...o });
const hold = (c, p, pose, secs, v = 0) => { for (let i = 0; i < secs * 60; i++) c.animate(1 / 60, G(p), v, pose); c.root.updateMatrixWorld(true); };
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
/** the deepest any of the body lies in the piece or under the floor (m), and which part. A skirt's own cloth, which lies
 *  on the seat about one, and the hair are let be */
function deepest(c, f, { every = 3, floor = 0 } = {}) {
  let d = 0, who = '';
  c.root.traverseVisible((o) => {
    const k = o.userData.kind; if (!o.isSkinnedMesh || o.userData.shadowOnly || o.material.side === THREE.BackSide || !k || /skirt|hair|hat|phones/.test(k)) return;
    const p = o.geometry.attributes.position, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, M = o.skeleton.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, o.skeleton.boneInverses[i]));
    for (let i = 0; i < p.count; i += every) {
      v0.fromBufferAttribute(p, i); v2.set(0, 0, 0); for (let s = 0; s < 4; s++) { const w = sw.getComponent(i, s); if (w) v2.addScaledVector(v1.copy(v0).applyMatrix4(M[si.getComponent(i, s)]), w); }
      const q = Math.max(f(v2.x, v2.y, v2.z), floor - v2.y); if (q > d) { d = q; who = k; }
    }
  });
  return { d, who };
}
const cm = (v) => `${(v * 100).toFixed(1)} cm`;

/* ---------- seated ---------- */
const seats = CATALOG.filter((c) => /^(sit|floorSit)$/.test(c.use || '')), F = {};
for (const c of seats) F[c.key] = solid(await trisOf(c.key));
const bodies = { 'a man in chinos': await figure('m', 'chinos'), 'a woman in shorts': await figure('f', 'shorts'), 'a woman in a skirt': await figure('f', 'skirt') };
const SOFT = 0.022; // m a seat gives under one
ok('fifteen kinds of seat', seats.length === 15, seats.map((c) => c.key).join(' '));
for (const [who, c] of Object.entries(bodies)) {
  const worst = [];
  for (const q of seats) for (const s of spotsOf({ key: q.key, x: 0, z: 0, r: 0 })) { const y = q.use === 'floorSit' ? s.y : 0; hold(c, { x: s.x, z: s.z, y }, seatPose(q, c.fit), 1.2); worst.push([q.key, deepest(c, F[q.key], { floor: -0.012 })]); }
  worst.sort((a, b) => b[1].d - a[1].d); const [k, w] = worst[0];
  ok(`${who}: on every seat, every place, on it and not in it`, w.d < SOFT, `at most ${cm(w.d)} (${k}, ${w.who})`);
}
{ // the way it was: the hips 0.2 m too low, the knees inside the seat
  const c = bodies['a man in chinos']; const old = (q) => ({ ...STAND, drop: q.seat + 0.06 - 0.93, back: -0.12, legL: -1.5, legR: -1.42, kneeL: 1.48, kneeR: 1.38 });
  hold(c, { z: -0.06 }, old(BY_KEY.divan), 1.2); const w = deepest(c, F.divan); ok('(and this finds the old way of sitting on the divan)', w.d > 0.2, cm(w.d));
}
{ // hips over the seat, knees past its edge, feet clear of the floor
  const c = bodies['a man in chinos'], off = [];
  for (const q of seats.filter((s) => s.use === 'sit')) { const s = spotsOf({ key: q.key, x: 0, z: 0, r: 0 })[0]; hold(c, { x: s.x, z: s.z }, seatPose(q, c.fit), 1.2); const h = c.bone('hips', new THREE.Vector3()), k = c.bone('shinL', new THREE.Vector3()), a = c.bone('footL', new THREE.Vector3()); if (!(h.y > q.seat + 0.06 && h.y < q.seat + 0.12 && h.z < q.front && k.z > q.front - 0.01 && a.z > q.front && a.y > 0.08)) off.push(q.key); }
  ok('on a chair: hips on the seat, knees past its edge, the shins down before it', !off.length, off.join(' '));
}
/* ---------- on the way down ---------- */
{
  const c = bodies['a man in chinos'], worst = [];
  for (const q of seats) {
    const s = spotsOf({ key: q.key, x: 0, z: 0, r: 0 })[0], z0 = s.z + stepOff(q), y = q.use === 'floorSit' ? s.y : 0; hold(c, { x: s.x, z: z0, y }, STAND, 0.6);
    for (let i = 0; i < 66; i++) { const d = sitDown(q, i / 60, c.fit); c.animate(1 / 60, G({ x: s.x, y, z: z0 + (s.z - z0) * d.k }), 0, d.pose); if (i % 4 === 0) { c.root.updateMatrixWorld(true); worst.push([q.key, deepest(c, F[q.key], { every: 9, floor: q.use === 'floorSit' ? -1 : -0.015 }), i]); } }
  }
  const low = worst.filter((w) => BY_KEY[w[0]].use === 'sit').sort((a, b) => b[1].d - a[1].d)[0]; ok('sitting down on a chair: over its edge, not through it', low[1].d < 0.03, `at most ${cm(low[1].d)} (${low[0]}, ${low[1].who}, frame ${low[2]})`);
}
/* ---------- in a room: the steps there ---------- */
{
  const P = { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, pace: 1 }, fig = bodies['a man in chinos'];
  const cabin = createCabin({ group: new THREE.Group(), P, progress: { state: { cabinHint: 1 }, touch() {}, toast() {} }, fit: () => fig.fit });
  const rec = { kind: 'house', x: 37, z: -12, y: 3, face: 0.7, tier: 2, stage: 5, shape: encodeLayout([{ key: 'armchair', x: 1.25, z: -0.8, r: 0 }, { key: 'boryo', x: 3.6, z: 0.4, r: -Math.PI / 2 }]), own: true, name: 'Me' };
  const C = Math.cos(rec.face), S = Math.sin(rec.face), put = (x, z) => { P.x = rec.x + x * C + z * S; P.z = rec.z - x * S + z * C; }, loc = () => { const dx = P.x - rec.x, dz = P.z - rec.z; return [dx * C - dz * S, dx * S + dz * C]; };
  put(DOOR_IN.x, 4); cabin.enter(rec); for (let i = 0; i < 40; i++) cabin.update(1 / 60, i / 60, [rec]); const floor = rec.y + UP + FLOOR;
  const c = BY_KEY.armchair; ok('in the room', cabin.placed);
  for (const [from, x, z] of [['before it', 1.25, 0.2], ['beside it', 2.0, -0.7], ['behind it', 1.3, -1.45]]) {
    put(x, z); P.y = floor; const did = cabin.use(rec); let hit = false, jump = 0, turn = 0, last = loc(), face = P.face, frames = 0, code = 0;
    for (let i = 0; i < 240; i++) {
      cabin.update(1 / 60, i / 60, [rec]); const l = loc(), dx = l[0] - 1.25, dz = l[1] + 0.8; jump = Math.max(jump, Math.hypot(l[0] - last[0], l[1] - last[1])); turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(P.face - face), Math.cos(P.face - face)))); last = l; face = P.face;
      if (!cabin.seatOn && Math.abs(dx) < c.w / 2 && Math.abs(dz) < c.d / 2) hit = true; if (cabin.seatOn && !frames) frames = i;
    }
    code = cabin.seatOn; const s = spotsOf({ key: 'armchair', x: 1.25, z: -0.8, r: 0 })[0];
    ok(`to the armchair from ${from}: round it, turned about, and seated`, did && !hit && jump < 0.08 && turn < 0.2 && code === c.id + 1 && Math.hypot(last[0] - s.x, last[1] - s.z) < 0.03 && Math.abs(Math.sin(P.face - rec.face)) < 0.02 && frames < 90, `${(frames / 60).toFixed(1)} s, at most ${cm(jump)} a frame`);
    cabin.standUp();
  }
  put(2.9, 0.4); P.y = floor; cabin.use(rec); for (let i = 0; i < 150; i++) cabin.update(1 / 60, i / 60, [rec]);
  ok('on the boryo: up on it', cabin.acting === 'floorSit' && Math.abs(P.y - floor - BY_KEY.boryo.lift) < 0.01);
  ok('…and the others are told what you sit on', cabin.seatOn === BY_KEY.boryo.id + 1 && Math.abs(cabin.seatedPose(cabin.seatOn, fig.fit).kneeL - seatPose(BY_KEY.boryo, fig.fit).kneeL) < 1e-9 && cabin.seatedPose(BY_KEY.stove.id + 1, fig.fit) === null && cabin.seatedPose(199, fig.fit) === null);
  cabin.standUp(); { const l = loc(); ok('…and up again, off its front edge', cabin.seatOn === 0 && !cabin.holding && l[0] < 3.6 - BY_KEY.boryo.d / 2 && l[0] > 2.6 && Math.abs(P.y - floor) < 0.01, l.map((q) => q.toFixed(2)).join()); }
  put(1.3, -1.45); cabin.use(rec); for (let i = 0; i < 20; i++) cabin.update(1 / 60, i / 60, [rec]); { const l = loc(); cabin.standUp(); const k = loc(); ok('changing one\'s mind on the way: one stops there', Math.hypot(k[0] - l[0], k[1] - l[1]) < 0.01 && !cabin.holding); }
  const net = read('src/net.js'), main = read('src/main.js');
  ok('net.js carries it, only in a room, and poses the other body by its own measures', /rm: s\.rm, \.\.\.\(s\.seat \? \{ st: s\.seat \} : \{\}\)/.test(net) && /seatedPose\(seat, p\.char\.fit\)/.test(net) && /seat: seen \? homes\.cabin\.seatOn : 0/.test(main) && /fit: \(\) => hero\.fit/.test(main));
}
/* ---------- in the air ---------- */
{
  const at = (c, s) => { const h = new THREE.Quaternion(), hb = c.root.getObjectByName('hips'); hb.getWorldQuaternion(h).invert(); const q = (b) => c.bone(b + s, new THREE.Vector3()).applyQuaternion(h), T = q('thigh'), K = q('shin'), A = q('foot'), a = K.clone().sub(T), b = A.clone().sub(K); return { knee: a.angleTo(b) * 57.3, out: Math.atan2((s === 'L' ? -1 : 1) * a.x, Math.hypot(a.y, a.z)) * 57.3 }; };
  for (const [who, c] of Object.entries(bodies)) {
    const most = (secs) => { let k = 0, o = 0; for (let t = 0; t < secs; t += 0.1) { hold(c, { grounded: false }, null, 0.1); for (const s of 'LR') { const l = at(c, s); k = Math.max(k, l.knee); o = Math.max(o, l.out); } } return [k, o]; };
    hold(c, {}, null, 0.5); hold(c, { grounded: false }, null, 0.9); let [k, o] = most(2); ok(`${who}, falling: long legs`, k < 17 && o < 6, `knees at most ${k.toFixed(0)}°, thighs ${o.toFixed(0)}° out`);
    c.play('grFall', { loop: true }); hold(c, { grounded: false }, null, 0.8); [k, o] = most(4.5); ok(`${who}, carried off by the storm: long legs`, k < 24 && o < 14, `knees at most ${k.toFixed(0)}°, thighs ${o.toFixed(0)}° out`);
    c.play('grLetGo', { snap: true }); hold(c, { grounded: false }, null, 0.9); [k, o] = most(0.5); ok(`${who}, flung from the rope: long legs`, k < 17 && o < 6, `knees at most ${k.toFixed(0)}°`);
    c.play(null); hold(c, { grounded: false }, suitPose(0, 0, 0), 1.2); const l = at(c, 'L'); ok(`${who}, in the wingsuit: spread, and straight`, l.knee < 10 && l.out > 14 && l.out < 26, `knees ${l.knee.toFixed(0)}°, thighs ${l.out.toFixed(0)}° out`);
  }
  // the clip's arms and trunk, and its swing, as they were
  const GR = (await import('../src/character/grappleClips.js')).default.grFall, raw = /"?grFall"?:\{.*?"q":\[([^\]]*)\]/.exec(read('src/character/grappleClips.js'))[1].split(',').map(Number); let moved = 0, legs = 0;
  for (let f = 0; f < GR.n; f++) for (let b = 0; b < 16; b++) for (let i = 0; i < 4; i++) { const k = (f * 16 + b) * 4 + i, d = Math.abs(GR.q[k] - raw[k]); if (b < 10) moved = Math.max(moved, d); else legs = Math.max(legs, d); }
  ok('only the legs of the falling clip are changed', moved === 0 && legs > 0.1);
}
console.log(bad ? `${bad} of ${n} failed` : `all ${n} checks passed`); process.exit(bad ? 1 : 0);
