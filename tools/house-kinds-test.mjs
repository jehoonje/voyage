// The kinds of house (houseKinds.js, homes.js, cabin.js): what kind a house is rides in its layout code, unseen by older
// apps and kept when furniture moves; and each kind walks as it looks: up its steps, along its floors, onto its flat
// roof by the stair, out along the walkway and out of the sea by its steps, never into its walls, step by step as built.
//   node tools/house-kinds-test.mjs
import { readFileSync } from 'fs';
const noop = () => {};
const ctx = new Proxy({}, { get: (t, k) => (k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop: noop }) : k === 'measureText' ? () => ({ width: 10 }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
const el = () => ({ getContext: () => ctx, width: 0, height: 0, style: {}, addEventListener: noop, appendChild: noop, setAttribute: noop, classList: { add: noop, remove: noop, toggle: noop } });
globalThis.document = { createElement: el, getElementById: el, body: el(), documentElement: el(), addEventListener: noop, querySelector: () => null };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.addEventListener = noop;

const THREE = await import('three');
const { createHomes, groundCheck, tiersOf } = await import('../src/homes.js');
const { KINDS, KIND_CODE, DECK, OVER_SEA, pierOf } = await import('../src/houseKinds.js');
const { encodeLayout, decodeLayout, extrasOf, kindOf, kindShape, CATALOG, BY_KEY, canPlace, firstRoom, baseOf, roofAt, spotsOf, ROOM, FLOOR, UP } = await import('../src/cabin.js');
const { createPhysics } = await import('../src/physics.js');
const { sample } = await import('../src/world.js');
const { underHouse } = await import('../src/homeGround.js');
const { ko } = await import('../src/i18n/ko.js').then((m) => ({ ko: m.default || Object.values(m)[0] }));

let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; if (!c || process.env.V) console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

/* ---------- the code ---------- */
const DB = /^([0-9a-f]{1,32}|w[A-Za-z0-9_-]*)$/;
ok('a log house is an empty code, as ever', kindShape('log') === '0' && kindOf('0') === 'log' && kindOf(undefined) === 'log');
for (const k of Object.keys(KINDS)) {
  const s = kindShape(k);
  ok(`${k}: told by its code`, kindOf(s) === k && DB.test(s), s);
  ok(`${k}: no furniture in it (an older app leaves the letters out)`, decodeLayout(s).length === 0 && !CATALOG.some((c) => c.id === 63));
  const items = [{ key: CATALOG[0].key, x: 0, z: 0, r: 0 }, { key: CATALOG[3].key, x: 1, z: -1, r: 2 }];
  const full = encodeLayout(items, extrasOf(s));
  ok(`${k}: kept as furniture comes and goes`, kindOf(full) === k && decodeLayout(full).length === 2 && kindOf(encodeLayout([], extrasOf(full))) === k, full);
}
ok('every name, step and word of theirs is in Korean too', Object.values(KINDS).every((K) => [...K.done, ...K.tiers.flatMap((t) => (t ? [t.name, ...t.steps.map((q) => q[0])] : []))].every((s) => !s || ko[s])));

/* ---------- the models: a piece for every step ---------- */
const jsonOf = (f) => { const b = readFileSync(new URL('../public/' + f, import.meta.url)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); };
const stand = {};
for (const [k, K] of Object.entries(KINDS)) {
  const j = jsonOf(K.file), names = j.nodes.map((q) => q.name || ''), mats = j.materials.map((m) => m.name);
  for (let t = 1; t <= 3; t++) for (let s = 1; s <= 5; s++) if (!names.some((q) => q.startsWith(`T${t}S${s}_`))) ok(`${k}: something goes up at tier ${t}, step ${s}`, false);
  ok(`${k}: three tiers of five steps, windows that light at night`, K.tiers.slice(1).every((t) => t.steps.length === 5) && mats.includes('glass_glow'));
  const g = new THREE.Group(), M = mats.map((name) => Object.assign(new THREE.MeshLambertMaterial(), { name }));
  names.forEach((name, i) => { if (/^T\dS\d_/.test(name)) { const o = new THREE.Group(); o.name = name; const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), M[i % M.length]); o.add(m); g.add(o); } });
  stand[k] = g;
}

/* ---------- where they may stand ---------- */
function find(style, flat, deep = false) {
  for (let r = 60; r < 9000; r += 31) for (let a = 0; a < 6.28; a += 0.21) {
    const x = +(Math.cos(a) * r).toFixed(2), z = +(Math.sin(a) * r).toFixed(2);
    if (style === 'stilt') { if (sample(x, z).h > -0.2 || sample(x, z).h < -3) continue; }
    else if (!(sample(x, z).h > 2.5)) continue;
    for (let f = 0; f < (style === 'stilt' ? 12 : 1); f++) {
      const face = +(style === 'stilt' ? f * Math.PI / 6 : a).toFixed(3), c = groundCheck('house', x, z, style, face);
      if (!c.ok) continue;
      if (deep) { const q = { x: x + 6.6 * Math.cos(face) + 2.75 * Math.sin(face), z: z - 6.6 * Math.sin(face) + 2.75 * Math.cos(face) }; if (sample(q.x, q.z).h > -1.9 || sample(x - 1.3 * Math.sin(face), z - 1.3 * Math.cos(face)).h > -1.7) continue; }
      if (style !== 'stilt') { let lo = Infinity, hi = -Infinity; for (let i = -6; i <= 6; i += 1) for (let j = -6; j <= 6; j += 1) { const h = sample(x + i, z + j).h; lo = Math.min(lo, h); hi = Math.max(hi, h); } if (flat ? hi - lo > 0.7 : hi - lo < 1.1) continue; }
      return { x, z, face, y: c.y };
    }
  }
  return null;
}

const DT = 1 / 60;
const P = { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, pace: 1 };
/** a world with one house of this kind on it, and the walker's own body */
function setup(style, at, tier, stage) {
  const progress = { state: { house: { x: at.x, y: at.y, z: at.z, face: at.face, tier, stage, shape: kindShape(style), cut: [] } }, touch: noop, toast: noop, gain: noop, count: () => 0, addBuff: noop, takeItem: noop, addItem: noop };
  Object.assign(P, { x: at.x, z: at.z + 60, y: 0 });
  const homes = createHomes({ scene: new THREE.Scene(), world: { treesWithin: () => [], solidsNear: noop }, P, progress, fx: { smoke: noop }, moveTo: (x, z, f) => { P.x = x; P.z = z; P.y = Math.max(sample(x, z).h, -1.1); P.face = f; } });
  homes.fileOf(style).install('house', stand[style]);
  homes.restore();
  const rec = homes.house;
  const phys = createPhysics({ solidsNear(x, z, out) { out.length = 0; } }, { colliders: () => [] });
  phys.setStatics(() => homes.colliders()); phys.setCeilings((x, z, y) => homes.ceilingAt(x, z, y)); phys.setRoofs((x, z) => homes.roofsAt(x, z));
  const c = Math.cos(at.face), s = Math.sin(at.face);
  const w = (lx, lz) => ({ x: at.x + lx * c + lz * s, z: at.z - lx * s + lz * c });
  const loc = () => { const dx = P.x - at.x, dz = P.z - at.z; return { x: dx * c - dz * s, z: dx * s + dz * c, y: P.y - at.y }; };
  const put = (lx, lz, y = null) => { const q = w(lx, lz); Object.assign(P, { x: q.x, z: q.z, y: y === null ? Math.max(sample(q.x, q.z).h, -1.1) : at.y + y, vx: 0, vz: 0, vy: 0, grounded: true, swim: false }); };
  let rise = 0;
  /** walk to (lx, lz) of the house's frame, up to `secs` → where one ends up */
  const go = (lx, lz, secs = 6, run = false) => { rise = 0; for (let i = 0; i < secs * 60; i++) { const l = loc(), d = Math.hypot(lx - l.x, lz - l.z); if (d < 0.12) break; const q = w(lx, lz), y = P.y; phys.step(P, DT, (q.x - P.x) / d, (q.z - P.z) / d, run); rise = Math.max(rise, P.y - y); } return loc(); };
  const rest = (secs) => { for (let i = 0; i < secs * 60; i++) phys.step(P, DT, 0, 0, false); return loc(); };
  return { homes, rec, phys, w, loc, put, go, rest, rise: () => rise };
}
const at = (l) => `(${l.x.toFixed(2)}, ${l.z.toFixed(2)}) y ${l.y.toFixed(2)}`;

/* ---------- the hanok ---------- */
{
  const A = find('hanok', true); ok('a plot for a hanok', !!A);
  let W = setup('hanok', A, 1, 5), l;
  ok('hanok: drawn from its own file', W.rec.dressed && W.rec.style === 'hanok');
  ok('hanok: no grass through its floor, but round it', underHouse(A.x, A.z) && !underHouse(A.x + 12, A.z));
  W.put(1.05, 5); l = W.go(1.05, 0.55);
  ok('hanok: up the stone steps onto the wooden porch, no jump', Math.abs(l.y - 0.62) < 0.03 && W.rise() < 0.34, `${at(l)} rise ${W.rise().toFixed(2)}`);
  const door = W.homes.near(); ok('hanok: at its door, in one goes', door && (door.mode === 'cabinIn' || door.alt === 'cabinIn'), JSON.stringify(door && door.mode));
  l = W.go(1.05, -1.5, 2); ok('hanok: not through its paper doors', l.z > 0.05, at(l));
  l = W.go(-1.05, 0.5); l = W.go(-1.05, -2.5, 3); ok('hanok: along the porch and into the open hall', l.z < -2 && Math.abs(l.y - 0.62) < 0.03, at(l));
  W.put(0, -7); l = W.go(0, -1, 4); ok('hanok: not through its back wall', l.z < -3.3, at(l));
  W.put(1, -1.15, 7); P.grounded = false; l = W.rest(2); ok('hanok: down onto its tiles, standing on them', l.y > 3.6 && P.grounded, at(l));
  W = setup('hanok', A, 3, 5);
  W.put(-1.2, 3.75); l = W.go(-3.35, 3.75, 4); ok('hanok: up into the garden pavilion', Math.abs(l.y - 0.56) < 0.03, at(l));
  W.put(2.5, 9); l = W.go(2.5, 3.2, 5); ok('hanok: in by the garden gate', l.z < 3.6, at(l));
  // built up from nothing: each step stands and dresses, no one shut in
  for (let t = 1; t <= 3; t++) for (let s = 0; s <= 5; s++) setup('hanok', A, t, s);
  const B = find('hanok', false); ok('a hanok on a slope', !!B);
  W = setup('hanok', B, 1, 5); W.put(1.05, 6.5); l = W.go(1.05, 0.55, 8); ok('hanok: from lower ground up the steps too', Math.abs(l.y - 0.62) < 0.03, at(l) + ` slabs ${W.rec.slabs.length}`);
  ok('hanok: every step up from lower ground is a stride', W.rise() < 0.4, W.rise().toFixed(2));
}
/* ---------- the desert house ---------- */
{
  const A = find('adobe', true); ok('a plot for a desert house', !!A);
  let W = setup('adobe', A, 1, 5), l;
  W.put(0.55, 5); l = W.go(0.55, 1.75); ok('adobe: onto its doorstep', Math.abs(l.y - 0.15) < 0.03, at(l));
  l = W.go(0.55, -1, 2); ok('adobe: not through the door', l.z > 1.4, at(l));
  W.put(3.3, 3.4); l = W.go(3.3, -2.2, 6); ok('adobe: up the stair on its side to the roof’s height', l.y > 2.8, at(l));
  ok('adobe: a gentle climb', W.rise() < 0.2, W.rise().toFixed(2));
  l = W.go(1.0, -2.1, 4); ok('adobe: and onto the flat roof', Math.abs(l.y - 3.0) < 0.05 && l.x < 2, at(l));
  l = W.go(-1.5, 0, 4); ok('adobe: walking about up there, not shut in below', Math.abs(l.y - 3.0) < 0.05, at(l));
  W.homes.update(0.3, 0); ok('adobe: up there one stays', W.loc().y > 2.9);
  l = W.go(-1.5, 4, 4); ok('adobe: its parapet holds you', l.z < 1.4 && l.y > 2.9, at(l));
  W = setup('adobe', A, 3, 5);
  W.put(0.55, 9); l = W.go(0.55, 2.0, 8); ok('adobe: in by the courtyard gate and to the door', l.z < 2.3, at(l));
  for (let t = 1; t <= 3; t++) for (let s = 0; s <= 5; s++) setup('adobe', A, t, s);
}
/* ---------- the house on the water ---------- */
{
  const A = find('stilt'); ok('a place over the shallows', !!A, A ? `(${A.x}, ${A.z})` : '');
  ok('stilt: its floor over the sea', A.y === OVER_SEA);
  const p = pierOf(A.x, A.z, A.face); ok('stilt: a walkway to the shore', !!p && p.z1 > p.zs, JSON.stringify(p));
  let W = setup('stilt', A, 1, 5), l;
  const arr = W.homes.arrival('house'); P.x = arr.x; P.z = arr.z; P.y = sample(arr.x, arr.z).h; P.vy = 0;
  ok('stilt: arriving on the shore', P.y > 0.3, P.y.toFixed(2));
  ok('stilt: from there one can go on building', W.homes.atHouse(W.rec));
  l = W.go(0.55, 1.4, 14); ok('stilt: along the walkway to the door, dry-shod', Math.abs(l.y - DECK) < 0.03 && W.rise() < 0.3 && !P.swim, `${at(l)} rise ${W.rise().toFixed(2)}`);
  const door = W.homes.near(); ok('stilt: in one goes', door && door.mode === 'cabinIn');
  l = W.go(0.55, -1.5, 2); ok('stilt: not through the door', l.z > 0.7, at(l));
  l = W.go(-2.6, 1.4, 4); l = W.go(-5, 1.4, 2); ok('stilt: its rail keeps you on the deck', Math.abs(l.y - DECK) < 0.05 && l.x > -3, at(l));
  const D = find('stilt', false, true); ok('and one over deeper water', !!D);
  W = setup('stilt', D, 2, 5); W.put(6.6, 2.75, -2); P.swim = true; l = W.rest(1);
  { l = W.go(1.6, 2.75, 10); ok('stilt: out of the sea by its steps onto the sun deck', Math.abs(l.y - DECK) < 0.05, at(l)); }
  W.put(-6, -1.3, -2); P.swim = true; W.rest(0.5); l = W.go(5, -1.3, 14);
  ok('stilt: swimming under the house, between its piles', P.swim && l.y < -1, at(l));
  W = setup('stilt', A, 3, 5); W.put(-2, 0.9, 0.45); l = W.go(-4, 0.9, 5); ok('stilt: over the bridge to the pavilion', Math.abs(l.y - DECK) < 0.05 && l.x < -3.6, at(l));
  for (let t = 1; t <= 3; t++) for (let s = 0; s <= 5; s++) setup('stilt', A, t, s);
  ok('stilt: not on dry land', !groundCheck('house', 0, 0, 'stilt', 0).ok);
}
/* ---------- inside: each its own room, a few things in it from the start, eighteen new pieces ---------- */
{
  const { CABIN_FILES } = await import('../src/cabinFiles.js');
  const fresh = CATALOG.slice(44);
  ok('eighteen new pieces, on the end of the list, ids the code can hold', fresh.length === 18 && CATALOG.length <= 63 && CATALOG[43].key === 'rugWool');
  for (const c of fresh) {
    ok(`${c.key}: named in Korean`, !!ko[c.name]);
    const j = jsonOf(CABIN_FILES[c.key]);
    // (its size as the file has it: the bounds of its points through its nodes)
    let lo = [9, 9, 9], hi = [-9, -9, -9];
    const walk = (i, m) => { const q = j.nodes[i], M = m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...(q.translation || [0, 0, 0])), new THREE.Quaternion(...(q.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(q.scale || [1, 1, 1]))));
      if (q.mesh !== undefined) for (const p of j.meshes[q.mesh].primitives) { const a = j.accessors[p.attributes.POSITION], k = a.normalized ? (a.componentType === 5122 ? 32767 : 127) : 1; for (const s of [a.min, a.max]) { const v = new THREE.Vector3(s[0] / k, s[1] / k, s[2] / k).applyMatrix4(M).toArray(); lo = lo.map((x, n) => Math.min(x, v[n])); hi = hi.map((x, n) => Math.max(x, v[n])); } }
      for (const n of q.children || []) walk(n, M); };
    for (const n of j.scenes[0].nodes) walk(n, new THREE.Matrix4());
    const k = c.w / (hi[0] - lo[0]), d = (hi[2] - lo[2]) * k, h = (hi[1] - lo[1]) * k;
    ok(`${c.key}: as big as the list says`, Math.abs(k - 1) < 0.04 && Math.abs(d - c.d) < 0.05 && Math.abs(h - c.h) < 0.16, `${(hi[0] - lo[0]).toFixed(2)} × ${d.toFixed(2)} × ${h.toFixed(2)}`);
  }
  for (const k of Object.keys(KINDS)) {
    const list = firstRoom(k), put = [];
    for (const it of list) { const r = canPlace(put, it); ok(`${k}: ${it.key} fits where it is set down`, r.ok, r.why); put.push(it); }
    const code = encodeLayout(list, extrasOf(kindShape(k)));
    ok(`${k}: its first things are kept, and its kind with them`, DB.test(code) && code.length < 880 && decodeLayout(code).length === list.length && kindOf(code) === k);
    const j = jsonOf(KINDS[k].room), names = j.nodes.map((q) => q.name || '');
    ok(`${k}: a room of its own: floor, four walls, roof`, ['floor', 'roof', 'wall_back', 'wall_front', 'wall_left', 'wall_right'].every((p) => names.includes(p)) && j.materials.some((m) => m.name === 'glass_glow'));
    for (const lamp of ['chandelier', 'wovenLamp']) for (const z of [0, 1.5]) { const b = baseOf([], { key: lamp, x: 0, z, r: 0 }, -1, k), c = BY_KEY[lamp]; ok(`${k}: a ${lamp} hangs under its ceiling, at ${z}`, b + c.h < roofAt(z, k) - FLOOR && (z || b > 1.74), b.toFixed(2)); }
  }
  // walked into: a preview's room, its furniture solid, a floor cushion to sit on
  const A = find('hanok', true), W = setup('hanok', A, 1, 5);
  const B = { x: A.x + 40, z: A.z, face: 0.8 };
  W.homes.showOther({ kind: 'house', x: B.x, z: B.z, face: B.face, tier: 3, stage: 5, shape: encodeLayout(firstRoom('hanok'), extrasOf(kindShape('hanok'))), name: 'x', owner: 'preview:hanok' }, true);
  P.x = B.x; P.z = B.z + 12; P.y = sample(P.x, P.z).h;
  ok('a preview: straight into its room', W.homes.stepIn(B.x, B.z));
  for (let i = 0; i < 60; i++) W.homes.update(DT, i * 16);
  const c = W.homes.cabin, rec = c.inside; ok('…and standing in it', c.placed && rec.style === 'hanok' && Math.abs(P.y - (rec.y + UP + FLOOR)) < 0.05);
  ok('…free to rearrange it', c.decor.can);
  W.phys.setIndoors(() => W.homes.indoorSolids());
  const cs = Math.cos(B.face), sn = Math.sin(B.face), w = (lx, lz) => [B.x + lx * cs + lz * sn, B.z - lx * sn + lz * cs], loc = () => { const dx = P.x - B.x, dz = P.z - B.z; return [dx * cs - dz * sn, dx * sn + dz * cs]; };
  const walk = (lx, lz, secs) => { for (let i = 0; i < secs * 60; i++) { const [x, z] = w(lx, lz), d = Math.hypot(x - P.x, z - P.z); if (d < 0.1) break; W.phys.step(P, DT, (x - P.x) / d, (z - P.z) / d, false); c.keep(); W.homes.update(DT, i * 16); } return loc(); };
  let l = walk(1.25, -3, 4); ok('…stopped by the table and the seat, not through them', l[1] > -1.3, l.map((v) => v.toFixed(2)).join());
  walk(1.25, 0.2, 3); l = walk(0.45, -0.1, 3); const u = c.near([]); ok('…a cushion to sit on', u && u.mode === 'cabinUse', JSON.stringify(u && u.mode));
  c.use(rec); for (let i = 0; i < 60; i++) W.homes.update(DT, i * 16); ok('…sitting up on it, not in the floor', c.acting === 'floorSit' && Math.abs(P.y - (rec.y + UP + FLOOR) - BY_KEY.bangseok.lift) < 0.01);
  c.standUp(); ok('nothing of a preview is saved as yours', W.homes.house && W.homes.house.x === A.x);
  // its own room drawn from its file (the real file, less its pictures), in place of the log room that stood in
  const { gltfLoader } = await import('../src/glb.js');
  const parsed = (rel) => new Promise((yes, no) => {
    const b = readFileSync(new URL('../public/' + rel, import.meta.url)), len = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + len).toString());
    for (const m of j.materials) { delete m.emissiveTexture; delete m.pbrMetallicRoughness.baseColorTexture; } delete j.textures; delete j.images;
    let s = Buffer.from(JSON.stringify(j)); s = Buffer.concat([s, Buffer.alloc((4 - (s.length % 4)) % 4, 32)]); const rest = b.subarray(20 + len), h = Buffer.alloc(20);
    b.copy(h, 0, 0, 20); h.writeUInt32LE(20 + s.length + rest.length, 8); h.writeUInt32LE(s.length, 12);
    const all = Buffer.concat([h, s, rest]); gltfLoader().parse(all.buffer.slice(all.byteOffset, all.byteOffset + all.length), '', yes, no);
  });
  const names = (room) => [...new Set(room.g.children.map((q) => q.userData.part).filter(Boolean))].sort().join();
  for (const k of ['hanok', 'stilt', 'adobe']) {
  if (k !== 'hanok') { c.leave(); for (let i = 0; i < 60; i++) W.homes.update(DT, i * 16);
    W.homes.showOther({ kind: 'house', x: B.x, z: B.z, face: B.face, tier: 3, stage: 5, shape: encodeLayout(firstRoom(k), extrasOf(kindShape(k))), name: 'x', owner: 'preview:hanok' }, true); W.homes.stepIn(B.x, B.z); for (let i = 0; i < 60; i++) W.homes.update(DT, i * 16); }
  const before = c.roomNow.g.children.filter((q) => q.userData.part).length;
  const g = await parsed(KINDS[k].room); c.roomFile(k).install('room', g.scene); W.homes.update(DT, 0);
  const parts = c.roomNow.g.children.filter((q) => q.userData.part), box = new THREE.Box3(); for (const q of parts) { q.updateMatrix(); q.geometry.computeBoundingBox(); box.union(q.geometry.boundingBox.clone().applyMatrix4(q.matrix)); }
  ok(k + ': ' + 'its own room comes in for the stand-in', before > 0 && parts.length !== before && names(c.roomNow) === 'back,floor,front,left,right,roof', `${before} → ${parts.length}: ${names(c.roomNow)}`);
  ok(k + ': ' + '…round the same floor', Math.abs(box.min.x - ROOM.x0) < 0.4 && Math.abs(box.max.x - ROOM.x1) < 0.4 && Math.abs(box.min.z - ROOM.z0) < 0.4 && Math.abs(box.max.z - ROOM.z1) < 0.4 && box.min.y > FLOOR - 0.5 && box.min.y < FLOOR && box.max.y > FLOOR + 2.4, [box.min, box.max].map((v) => v.toArray().map((q) => q.toFixed(2)).join()).join(' … '));
  const rel = (q) => q.geometry.boundingBox.clone().applyMatrix4(q.matrix).getCenter(new THREE.Vector3());
  ok(k + ': ' + '…its back wall at the back, its left wall on the left', parts.filter((q) => q.userData.part === 'back').every((q) => rel(q).z < -2.8) && parts.filter((q) => q.userData.part === 'left').every((q) => rel(q).x < -2.4) && parts.filter((q) => q.userData.part === 'front').some((q) => rel(q).z > 2.8));
  ok(k + ': ' + '…the furniture still in it', c.roomNow.items.length === firstRoom(k).length);
  }
}
ok('a log house stays a log house', tiersOf({ style: 'log' })[1].name === 'Log cabin' && KIND_CODE[0] === 'log');
console.log(bad ? `${bad} of ${n} failed` : `house kinds: all ${n} passed`);
process.exit(bad ? 1 : 0);
