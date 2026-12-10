// The igloo's shape, shared by the building game (igloo.js) and the world (homes.js).
//
// Snow blocks lie in rings up a dome, each ring smaller and steeper than the one under it, each block across the joint
// of the two below it, as an igloo is really laid. A block needs one under it (or the ground) to stand on. The doorway
// faces +z: the ground ring and the one above leave a gap there that can't be filled, and a short arched tunnel leads
// out from it once the ground ring is closed. What has been laid is kept as a few hex digits: one bit a slot.
import * as THREE from 'three';

export const IG = {
  Ri: 1.42,        // inside radius (m)
  T: 0.36,         // wall thickness
  ys: 1.1,         // the dome a little taller than round
  sink: 0.1,       // its sphere's middle this far below the ground (the bottom blocks lean in a touch)
  gap: 0.014,      // the joint between blocks (m)
};
export const IG_R = IG.Ri + IG.T; // outside radius at the ground
const DEG = Math.PI / 180;
// rings: elevation from–to (degrees), blocks round, and the turn of the first block's middle (doorway rings put a
// block's middle on +z; the others lay theirs across the joints below)
const RING_DEF = [
  { e0: 0, e1: 17, n: 9, door: true },
  { e0: 17, e1: 33, n: 8, door: true },
  { e0: 33, e1: 48, n: 7, half: 0 },
  { e0: 48, e1: 61, n: 5, half: 0.5 },
  { e0: 61, e1: 73, n: 4, half: 0 },
  { e0: 73, e1: 90, n: 1, cap: true },
];
export const RINGS = RING_DEF.map((r) => ({
  ...r, el0: r.e0 * DEG, el1: r.e1 * DEG,
  // turn so slot 0's middle is on the door (+z) for the doorway rings; else start half a slot round
  off: r.cap ? 0 : r.door ? -Math.PI / r.n : (r.half || 0) * (2 * Math.PI / r.n),
}));
/** every slot: { id, ring, i, az0, az1 (radians round from +z), el0, el1, door, cap } */
export const SLOTS = [];
RINGS.forEach((r, ring) => {
  for (let i = 0; i < r.n; i++) {
    const az0 = r.off + (i / r.n) * Math.PI * 2, az1 = r.off + ((i + 1) / r.n) * Math.PI * 2;
    SLOTS.push({ id: SLOTS.length, ring, i, az0, az1, el0: r.el0, el1: r.el1, door: !!r.door && i === 0, cap: !!r.cap });
  }
});
export const SLOT_COUNT = SLOTS.length;
export const DOOR_SLOTS = SLOTS.filter((s) => s.door).map((s) => s.id);
/** blocks that can be laid (the doorway can't) */
export const LAYABLE = SLOTS.filter((s) => !s.door).length;
/** the ground ring closed (but for the door): the igloo stands, and can be finished */
export const groundDone = (filled) => SLOTS.every((s) => s.ring !== 0 || s.door || filled.has(s.id));

const norm = (a) => { a %= Math.PI * 2; return a < 0 ? a + Math.PI * 2 : a; };
function overlaps(a0, a1, b0, b1) { // two arcs round the circle share some of their length
  const L = a1 - a0, M = b1 - b0;
  const d = norm(b0 - a0);
  return d < L - 1e-6 || norm(a0 - b0) < M - 1e-6;
}
/** can a block go here: the ground ring always (but the door); above, at least one block under it laid */
export function supported(slot, filled) {
  if (slot.door || filled.has(slot.id)) return false;
  if (slot.ring === 0) return true;
  if (slot.cap) return SLOTS.filter((s) => s.ring === slot.ring - 1).every((s) => filled.has(s.id));
  return SLOTS.some((s) => s.ring === slot.ring - 1 && filled.has(s.id) && overlaps(s.az0, s.az1, slot.az0, slot.az1));
}

/** a point on the dome: azimuth (from +z, toward +x), elevation, radius from the dome's middle */
export function domePoint(az, el, r, out = new THREE.Vector3()) {
  return out.set(r * Math.cos(el) * Math.sin(az), -IG.sink + r * Math.sin(el) * IG.ys, r * Math.cos(el) * Math.cos(az));
}

/* ---------- the shape as text: one bit a slot, hex ---------- */
export function encode(filled) {
  let s = '';
  for (let k = 0; k < SLOT_COUNT; k += 4) {
    let v = 0;
    for (let b = 0; b < 4; b++) if (filled.has(k + b)) v |= 1 << b;
    s += v.toString(16);
  }
  return s.replace(/0+$/, '') || '0';
}
export function decode(hex) {
  const out = new Set();
  if (typeof hex !== 'string' || !/^[0-9a-f]{1,32}$/.test(hex)) return out;
  for (let k = 0; k < hex.length; k++) {
    const v = parseInt(hex[k], 16);
    for (let b = 0; b < 4; b++) if (v & (1 << b) && k * 4 + b < SLOT_COUNT && !SLOTS[k * 4 + b].door) out.add(k * 4 + b);
  }
  return out;
}

/* ---------- a block: a piece of thick dome, its joints open a little, its edges eased ---------- */
const _m = new THREE.Matrix4();
/** where a slot's block sits and how it is turned (its middle; x round the dome, y up it, z out) */
export function slotFrame(slot, out = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() }) {
  const az = slot.cap ? 0 : (slot.az0 + slot.az1) / 2, el = slot.cap ? Math.PI / 2 : (slot.el0 + slot.el1) / 2;
  const rm = IG.Ri + IG.T / 2;
  domePoint(az, slot.cap ? (slot.el0 + slot.el1) / 2 * 0 + Math.PI / 2 : el, rm, out.pos);
  if (slot.cap) out.pos.set(0, -IG.sink + rm * IG.ys, 0);
  // the frame from the surface's own directions
  const p0 = domePoint(az - 0.01, el, rm, new THREE.Vector3()), p1 = domePoint(az + 0.01, el, rm, new THREE.Vector3());
  const q0 = domePoint(az, el - 0.01, rm, new THREE.Vector3()), q1 = domePoint(az, Math.min(Math.PI / 2, el + 0.01), rm, new THREE.Vector3());
  let x = p1.sub(p0), y = q1.sub(q0);
  if (slot.cap || x.lengthSq() < 1e-10) { x = new THREE.Vector3(1, 0, 0); y = new THREE.Vector3(0, 0, -1); }
  x.normalize(); y.normalize();
  const z = new THREE.Vector3().crossVectors(x, y).normalize(); y.crossVectors(z, x).normalize();
  _m.makeBasis(x, y, z); out.quat.setFromRotationMatrix(_m);
  return out;
}

/** a block's geometry in its own frame (slotFrame puts it in place); seed varies its tone and shape a little.
 *  Vertex colours: snow with a blue cast, darker inside and on the joint faces (the seams read as lines). */
export function blockGeometry(slot, seed = slot.id) {
  const rnd = (k) => { const x = Math.sin((seed + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  const { Ri, T, gap } = IG;
  const pos = [], col = [], idx = [];
  const tone = 0.95 + rnd(1) * 0.06, blue = rnd(2) * 0.03;
  const NA = slot.cap ? 10 : 5, NE = slot.cap ? 2 : 2;
  const P = (az, el, r) => domePoint(az, el, r, new THREE.Vector3());
  // the block's span, its joints opened by `gap`, a hand-cut unevenness
  const rmid = Ri + T / 2;
  const elTop = slot.cap ? Math.PI / 2 : slot.el1 - gap / rmid * 0.6, elBot = slot.el0 + gap / rmid * 0.6;
  const azPad = slot.cap ? 0 : gap / (rmid * Math.cos((slot.el0 + slot.el1) / 2) + 1e-3) * 0.6;
  const az0 = slot.az0 + azPad, az1 = slot.az1 - azPad;
  const ri = Ri + (rnd(3) - 0.5) * 0.02, ro = Ri + T + (rnd(4) - 0.5) * 0.03;
  const frame = slotFrame(slot), inv = new THREE.Matrix4().compose(frame.pos, frame.quat, new THREE.Vector3(1, 1, 1)).invert();
  const put = (p, c) => { p.applyMatrix4(inv); pos.push(p.x, p.y, p.z); col.push(c[0], c[1], c[2]); return pos.length / 3 - 1; };
  const C_OUT = [0.86 * tone, 0.92 * tone, (0.98 + blue) * tone], C_IN = [0.62, 0.7, 0.8], C_JOINT = [0.6, 0.68, 0.78];
  const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);
  // a grid over the outside and the inside
  const grid = (r, c, flip) => {
    const g = [];
    for (let j = 0; j <= NE; j++) {
      const row = [];
      for (let i = 0; i <= NA; i++) {
        const az = slot.cap ? (i / NA) * Math.PI * 2 : az0 + (az1 - az0) * (i / NA);
        const el = slot.cap ? elBot + (elTop - elBot) * (j / NE) : elBot + (elTop - elBot) * (j / NE);
        // the outside face bulges a little in the middle and is eased off at its edges (a cut block's soft corners)
        const edge = slot.cap ? (j === NE ? 1 : 0.5 + 0.5 * (j / NE)) : Math.min(1, Math.min(i, NA - i) / 1.2, Math.min(j, NE - j) / 0.8);
        const rr = r === 'o' ? ro - 0.035 * (1 - Math.min(1, edge)) + 0.012 * Math.sin((i / NA) * Math.PI) * Math.sin((j / NE) * Math.PI) : ri;
        row.push(put(P(az, el, rr), r === 'o' ? C_OUT : C_IN));
      }
      g.push(row);
    }
    for (let j = 0; j < NE; j++) for (let i = 0; i < NA; i++) {
      const a = g[j][i], b = g[j][i + 1], c = g[j + 1][i + 1], d = g[j + 1][i];
      if (flip) quad(a, d, c, b); else quad(a, b, c, d);
    }
    return g;
  };
  const go = grid('o', 0, false), gi = grid('i', 0, true);
  // the joint faces round the edges (darker: they show as the seams)
  const dup = (k) => { pos.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); col.push(C_JOINT[0], C_JOINT[1], C_JOINT[2]); return pos.length / 3 - 1; };
  const side = (oa, ob, ia, ib) => { const a = dup(oa), b = dup(ob), c = dup(ib), d = dup(ia); quad(a, d, c, b); };
  for (let i = 0; i < NA; i++) { side(go[0][i], go[0][i + 1], gi[0][i], gi[0][i + 1]); if (!slot.cap) side(go[NE][i + 1], go[NE][i], gi[NE][i + 1], gi[NE][i]); }
  if (!slot.cap) for (let j = 0; j < NE; j++) { side(go[j + 1][0], go[j][0], gi[j + 1][0], gi[j][0]); side(go[j][NA], go[j + 1][NA], gi[j][NA], gi[j + 1][NA]); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/* ---------- the tunnel at the door: two arches of blocks, and the cut blocks of their sides ---------- */
export function tunnelGeometry() {
  const geos = [];
  const W = 0.62, H = 0.82, T = 0.3, seg = 6;   // inside half-width, inside height, wall
  const z0 = IG_R - 0.22;
  for (let k = 0; k < 2; k++) {
    const za = z0 + k * 0.58 + 0.01, zb = za + 0.56;
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * Math.PI + 0.012, a1 = ((s + 1) / seg) * Math.PI - 0.012;
      const pts = [];
      for (const [a, r] of [[a0, 0], [a1, 0], [a1, 1], [a0, 1]]) {
        const rx = (W + r * T), ry = (H + r * T * 0.9);
        pts.push([Math.cos(a) * rx, Math.sin(a) * ry - 0.04]);
      }
      const pos = [], col = [], idx = [];
      const C = [0.88, 0.93, 0.99], Cin = [0.64, 0.72, 0.82];
      const ring = (z) => pts.map(([x, y]) => [x, y, z]);
      const A = ring(za), B = ring(zb);
      const push = (p, c) => { pos.push(...p); col.push(...c); return pos.length / 3 - 1; };
      const face = (q, c) => { const i = q.map((p) => push(p, c)); idx.push(i[0], i[1], i[2], i[0], i[2], i[3]); };
      face([A[0], A[1], B[1], B[0]], Cin);           // underside (inside of the arch)
      face([A[3], B[3], B[2], A[2]], C);             // outside
      face([A[0], A[3], A[2], A[1]], C);             // the face toward the dome
      face([B[0], B[1], B[2], B[3]], C);             // the open end
      face([A[0], B[0], B[3], A[3]], [0.6, 0.68, 0.78]);
      face([A[1], A[2], B[2], B[1]], [0.6, 0.68, 0.78]);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx); g.computeVertexNormals();
      geos.push(g);
    }
  }
  return geos;
}

/* ---------- the igloo as it stands in the world ---------- */
let OUTLINE = null;
const OUT_U = { uPx: { value: 1.6 }, uRes: { value: new THREE.Vector2(1, 1) } };
const _res = new THREE.Vector2();
/** an ink line round it, so a white igloo reads on white snow (back faces pushed out a few pixels) */
export function outlineMat() {
  if (OUTLINE) return OUTLINE;
  OUTLINE = new THREE.MeshBasicMaterial({ color: 0x35506b, side: THREE.BackSide });
  OUTLINE.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, OUT_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uPx; uniform vec2 uRes;')
      .replace('#include <project_vertex>', `#include <project_vertex>
{ vec3 vn = normalize(normalMatrix * normal); vec2 d = (projectionMatrix * vec4(vn, 0.)).xy;
  float l = length(d); if (l > 1e-5) gl_Position.xy += d / l * uPx * 2. / uRes * gl_Position.w; }`);
  };
  return OUTLINE;
}
export function outlineBefore(r) { r.getDrawingBufferSize(_res); OUT_U.uRes.value.copy(_res); OUT_U.uPx.value = 1.6 * r.getPixelRatio(); }

export function merge(geos) {
  let n = 0, m = 0;
  for (const g of geos) { n += g.attributes.position.count; m += g.index.count; }
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), nor = new Float32Array(n * 3), idx = new Uint32Array(m);
  let o = 0, q = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o * 3); col.set(g.attributes.color.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    const ix = g.index.array; for (let k = 0; k < ix.length; k++) idx[q + k] = ix[k] + o;
    o += g.attributes.position.count; q += ix.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}
const SNOW_MAT = { m: null };
export function snowMat() {
  if (!SNOW_MAT.m) SNOW_MAT.m = new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xffffff, emissive: 0x1a2533, side: THREE.DoubleSide });
  return SNOW_MAT.m;
}
// one of each for every igloo in the world (the doorway's glow is as strong at every one: it is the night's)
let MATS = null;
export const iglooMats = () => MATS || (MATS = {
  shade: new THREE.MeshBasicMaterial({ color: 0x6f86a0, transparent: true, opacity: 0.22, depthWrite: false }),
  pole: new THREE.MeshLambertMaterial({ color: 0x4b3a2c }),
  pennant: new THREE.MeshLambertMaterial({ color: 0xd8412f, side: THREE.DoubleSide, emissive: 0x3a0a05 }),
  glow: new THREE.MeshBasicMaterial({ color: 0xffb35c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
});
/** the igloo for the world: every laid block in place, the tunnel once the ground ring is closed, a pennant on a pole.
 *  One mesh for the blocks (and its outline); the group's userData.glow is a warm light in the doorway for the night. */
export function buildIgloo(filled, { flag = true } = {}) {
  const g = new THREE.Group();
  const geos = [];
  const fr = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() }, mtx = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  for (const s of SLOTS) {
    if (!filled.has(s.id)) continue;
    const geo = blockGeometry(s);
    slotFrame(s, fr); mtx.compose(fr.pos, fr.quat, one); geo.applyMatrix4(mtx);
    geos.push(geo);
  }
  if (groundDone(filled)) geos.push(...tunnelGeometry());
  if (geos.length) {
    const geo = merge(geos);
    const mesh = new THREE.Mesh(geo, snowMat()); mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'iglooBlocks';
    const ink = new THREE.Mesh(geo, outlineMat()); ink.onBeforeRender = outlineBefore; ink.name = 'iglooInk';
    g.add(mesh, ink);
  }
  // a dark ring of trodden snow round its foot, so it sits on the snow and does not float
  const M = iglooMats();
  const shade = new THREE.Mesh(new THREE.RingGeometry(IG_R - 0.25, IG_R + 0.55, 40), M.shade);
  shade.rotation.x = -Math.PI / 2; shade.position.y = 0.03; g.add(shade);
  if (flag && filled.size >= 6) {
    // a tall pole beside the door with a red pennant: you can see your igloo from far over the snow
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 2.9, 6), M.pole);
    pole.position.set(IG_R + 0.25, 1.45, IG_R * 0.35); pole.castShadow = true; g.add(pole);
    const pen = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.36, 6, 1), M.pennant);
    pen.geometry.translate(0.35, 0, 0); pen.position.set(IG_R + 0.25, 2.7, IG_R * 0.35); pen.name = 'pennant';
    const p = pen.geometry.attributes.position; // a swallow-tail: the free end tapers to a point
    for (let k = 0; k < p.count; k++) { const u = p.getX(k) / 0.7; p.setY(k, p.getY(k) * (1 - 0.75 * u)); }
    g.add(pen);
  }
  // the doorway's warm light at night (homes.js sets its strength)
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 16), M.glow);
  glow.position.set(0, 0.42, IG_R - 0.32); g.add(glow);
  g.userData.glow = glow;
  return g;
}
