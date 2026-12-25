// The other side's rock (다른 세계의 바위): spires, arches, and the loose stones lying about.
//
// The spires and the arches are made here: a few shapes of each, sculpted out of noise once (a cluster of worn,
// fluted columns grown together; a rib of rock bent over from one foot to the other), each in three finenesses, and
// set about by land.js piecesOf at their own size and turn. The loose stones are the game's own downloaded rocks
// (Stylized Boulder Large and Lichen-crusted rock, CC0; public/assets/LICENSES.md), their shapes only: here
// everything wears the same dark dye over the game's rock texture.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { vnoise, hash2, sstep } from '../noise.js';
import { TRIPLANAR_GLSL } from '../terrainMaterial.js';
import { dress } from './ground.js';
import { massifsNear, piecesOf, canyonsNear, canyonPieces, bouldersIn, BOULDER_CELL, valePieces } from './land.js';
import { valeNear } from './vale.js';
import { SHEETS, bakeSheet } from './stand.js';
import { QUALITY } from '../quality.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
export const SPIRES = 4, ARCHES = 2, STONES = 6; // (stones 0, 1 and 3: the downloaded ones, for the small; the rest our own, for the big)
const FAR = touch ? 6400 : 8200, NEAR_AT = touch ? 190 : 300, MID_AT = touch ? 850 : 1300, STONE_NEAR = touch ? 46 : 80; // m: the fine shape within, then the middling, then the rough
const CANYON_FAR = touch ? 2200 : 3200; // m: the columns and arches of a canyon (further off its walls are enough)
const STONE_R = touch ? 3 : 4; // cells of loose stones drawn round you

/** noise in three dimensions out of the two-dimensional one (enough for rock) */
const n3 = (x, y, z) => (vnoise(x + z * 0.37, y - z * 0.41) + vnoise(y + 31.7 + x * 0.29, z - x * 0.33) + vnoise(z - 17.3 + y * 0.31, x + y * 0.27)) / 3;
const rg = (x, y, z) => 1 - Math.abs(n3(x, y, z)) * 2.2; // (ridges)

/** a spire, 1 m tall and about 1 m from its middle to its foot's edge: a stack of upright columns grown together, the
 *  tallest in the middle, each fluted from top to bottom and broken off jagged. fine 0..2 */
export function spireShape(v, fine) {
  const A = [7, 15, 32][fine], Y = [5, 13, 34][fine], pos = [], idx = [], r = (k) => hash2(v * 37 + k, v * 11 + 5);
  const cols = [[0, 0, 0.36, 1]];
  for (let k = 0; k < [4, 8, 9][fine]; k++) { const a = k * 2.4 + r(k) * 1.1 + v, d = 0.2 + 0.62 * Math.sqrt((k + 0.4) / 9); cols.push([Math.cos(a) * d, Math.sin(a) * d, 0.3 - 0.13 * d + 0.12 * r(k + 20), (0.94 - d * 0.92) * (0.5 + 0.62 * r(k + 30))]); }
  cols.forEach(([cx, cz, w, h], c) => {
    const base = pos.length / 3, sx = (r(c + 50) - 0.5) * 0.14 + cx * -0.12, sz = (r(c + 60) - 0.5) * 0.14 + cz * -0.12;
    for (let j = 0; j <= Y; j++) {
      const t = j / Y;
      let R = w * (0.4 + 0.6 * (1 - t) ** 1.35) * (1 - 0.62 * sstep(0.84, 1, t)) + 0.24 * w * Math.exp(-t * 11);
      for (let i = 0; i < A; i++) {
        const a = (i / A) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), px = cx + ca * w * 0.8, pz = cz + sa * w * 0.8;
        // its broken top: some of it standing well over the rest
        const jag = 1 + 0.2 * vnoise(px * 9 + v * 5, pz * 9) + 0.09 * vnoise(px * 23, pz * 23 + v), y = t * h * (t > 0.5 ? 1 + (jag - 1) * ((t - 0.5) * 2) ** 1.6 : 1);
        const flute = (Math.abs(vnoise(px * 7 + v * 7 + y * 0.8, pz * 7)) - 0.32) * -0.62 + (Math.abs(vnoise(px * 17 + 3 - y * 1.4, pz * 17 + v)) - 0.3) * -0.3; // (creases cut down its faces)
        const bed = y * 7.5 + vnoise(px * 2, pz * 2) * 1.4, ledge = 0.05 * sstep(0.35, 0.85, bed - Math.floor(bed)) * (0.4 + r(Math.floor(bed) + 80)), lump = n3(px * 5 + v, y * 6, pz * 5) * 0.34 + n3(px * 13, y * 17, pz * 13 + v) * 0.13;
        const q = R * (1 + flute + lump + ledge);
        pos.push(cx + sx * t * h + ca * q, y, cz + sz * t * h + sa * q);
      }
    }
    const top = pos.length / 3; pos.push(cx + sx * h, h * 0.99, cz + sz * h);
    for (let j = 0; j < Y; j++) for (let i = 0; i < A; i++) { const a = base + j * A + i, b = base + j * A + ((i + 1) % A), e = a + A, d = b + A; idx.push(a, e, b, b, e, d); }
    for (let i = 0; i < A; i++) idx.push(base + Y * A + i, top, base + Y * A + ((i + 1) % A));
  });
  return finish(pos, idx);
}
/** an arch, 1 m tall, its feet at x = ±1: a rib of rock worn thin at its crown */
export function archShape(v, fine) {
  const N = [20, 46, 96][fine], A = [7, 13, 24][fine], pos = [], idx = [];
  for (let j = 0; j <= N; j++) {
    const t = j / N, a = Math.PI * t; // foot to foot
    const wob = vnoise(t * 5 + v * 9, 1) * 0.06 * Math.sin(a), cx = -Math.cos(a) * (0.94 + 0.05 * Math.sin(a)), cy = Math.sin(a) ** 0.72 * 0.86 + wob - 0.08, cz = vnoise(t * 3.1, v * 5 + 2) * 0.07;
    const e = 0.004, a2 = a + e, tx = -Math.cos(a2) * (0.94 + 0.05 * Math.sin(a2)) - cx, ty = Math.sin(Math.min(a2, Math.PI - 1e-4)) ** 0.72 * 0.86 + wob - 0.08 - cy, tl = Math.hypot(tx, ty) || 1;
    const nx = -ty / tl, ny = tx / tl; // (outward, in the arch's own plane)
    const foot = Math.exp(-Math.sin(a) * 5), side = t < 0.5 ? 1.25 : 0.92; // heavier at one end
    const thick = (0.075 + 0.17 * foot * side + 0.035 * vnoise(t * 7, v * 3)) , deep = 0.085 + 0.13 * foot * side;
    for (let i = 0; i < A; i++) {
      const b = (i / A) * Math.PI * 2, cb = Math.cos(b), sb = Math.sin(b);
      let px = cx + nx * cb * thick * 1.25, py = cy + ny * cb * thick * 1.25, pz = cz + sb * deep;
      const k = 1 + rg(px * 6 + v * 5, py * 6, pz * 9) * 0.3 - 0.12 + n3(px * 15, py * 15 + v, pz * 15) * 0.34 + (cb > 0.2 ? n3(px * 30, 2, pz * 30) * 0.12 : 0);
      px = cx + (px - cx) * k; py = cy + (py - cy) * k; pz = cz + (pz - cz) * k;
      pos.push(px, py, pz);
    }
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < A; i++) { const a = j * A + i, b = j * A + ((i + 1) % A), c = a + A, d = b + A; idx.push(a, c, b, b, c, d); }
  return finish(pos, idx);
}
/** a loose stone, 1 m across, sitting on y = 0 (until the downloaded ones are in, or where they are not) */
export function stoneShape(v, fine = 1) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(0.5, fine ? 13 : 4).deleteAttribute('normal').deleteAttribute('uv')), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const cut = (f, s) => Math.abs(vnoise(x * f + s + y * f * 0.6, z * f - y * f * 0.5 + s)); // (creases)
    const k = 1.06 + rg(x * 2.6 + v * 9, y * 3.4, z * 2.6) * 0.12 + n3(x * 6 + v, y * 7, z * 6) * 0.26 - (0.3 - Math.min(0.3, cut(5, v))) * 0.55 - (0.2 - Math.min(0.2, cut(12, v + 7))) * 0.34 + n3(x * 19, y * 19, z * 19 + v) * 0.07;
    x *= k; y *= k * 0.74; z *= k * (0.8 + 0.2 * hash2(v, 4));
    p.setXYZ(i, x, Math.max(-0.12, y) + 0.12, z);
  }
  return finish(null, null, g);
}
function finish(pos, idx, g = new THREE.BufferGeometry()) {
  if (pos) { g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); }
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}

/* ---------- what it is all dyed with ---------- */
const HEAD = `varying vec3 vWP, vWN; varying float vFoot, vDist, vIn, vLit; uniform sampler2D uCliff, uCliffN; vec3 gGlow = vec3(0.); float gMist = 0., gLit = 1.;
uniform float uT; uniform vec3 uMistC, uEye; uniform sampler2D uAirNoise;
float mN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
${TRIPLANAR_GLSL}`;
const ROCK = /* glsl */ `
vec3 gN = normalize(vWN), gRockN = gN; float gRockW = 0.;
{
  vec3 N = gN; float dist = vDist;
  vec3 tx = cliffTriplanar(vWP, N, gRockN) / .072; float tl = dot(tx, vec3(.33)), near = 1. - smoothstep(260., 900., dist);
  gRockW = near;
  // beds of it, harder and softer, running level through every spire of the place; dark varnish drawn down its faces
  float bd = mN(vec2(vWP.y * .3 + mN(vWP.xz * .02) * 3., 4.)), fine = mN(vec2(vWP.y * 1.4, (vWP.x + vWP.z) * .05)), run = mN(vec2((vWP.x - vWP.z) * .35, vWP.y * .03));
  vec3 c = mix(vec3(.072, .052, .138), vec3(.165, .124, .262), bd * .6 + fine * .4);
  c *= mix(1., tl, .85 * near) * (1. - .3 * smoothstep(.5, .75, run) * (1. - abs(N.y)));
  // navy sand and dust lying wherever it is flat enough
  float up = smoothstep(.62, .9, mix(N.y, gRockN.y, .4 * near)) * smoothstep(.3, .6, mN(vWP.xz * .4) + .15);
  c = mix(c, vec3(.13, .12, .35), up * .62);
  gLit = 1. - smoothstep(-6., 6., vLit - vWP.y); // (what the walls about it keep the light from)
  // the mist about its foot
  vec2 q = vWP.xz * .011 + vec2(uT * .012, uT * .007); float m = mN(q) * .5 + mN(q * 2.7 + 5. - uT * .011) * .32 + mN(q * 6.1 - 2. + uT * .02) * .18;
  gMist = (1. - smoothstep(0., 5. + 22. * m, vFoot)) * (.25 + .75 * m) * smoothstep(24., 240., dist) * .8 * smoothstep(-1., 1., vWP.y);
  float dp = -vWP.y; if (dp > 0.) { // (under the sea: its colour, and the light's net on whatever looks up)
    c = mix(c, vec3(.1, .34, .36) * (.5 + .6 * bd), .4 * smoothstep(0., 3., dp));
    if (uEye.y < 0.) { float ca = abs(mN(vWP.xz * .5 + uT * .16) - mN(vWP.xz * .5 - uT * .14 + 5.)); gGlow += vec3(.2, .6, .52) * smoothstep(.13, 0., ca) * exp(-dp / 13.) * smoothstep(.1, .8, N.y) * (1. - vIn); }
  }
  // (inside the hollow hill: no daylight; here and there a grain of the rock shines by itself)
  if (vIn > 0.) { c *= mix(1., .5, vIn); vec3 gp = vWP * 5.5, gq = floor(gp); float gr = fract(sin(dot(mod(gq, 97.), vec3(12.9898, 78.233, 37.719))) * 43758.5453); gGlow += vec3(.1, .75, .62) * step(.978, gr) * smoothstep(.34, .08, length(gp - gq - .5)) * (.55 + .45 * sin(uT * 1.3 + gr * 900.)) * vIn; }
  diffuseColor.rgb = c;
}`;
/** hollow: the cave's, dark within by its aIn */
export function rockMaterial(hollow = false, more = '') {
  return dress(new THREE.MeshLambertMaterial(hollow ? { side: THREE.DoubleSide } : {}), {
    head: HEAD, frag: ROCK + more, vhead: `attribute float aFoot; ${hollow ? 'attribute float aIn; ' : 'attribute float aLit; '}varying vec3 vWP, vWN; varying float vFoot, vDist, vIn, vLit;`,
    vert: `{ mat4 im = modelMatrix;
#ifdef USE_INSTANCING
im = modelMatrix * instanceMatrix;
#endif
vWP = (im * vec4(position, 1.)).xyz; mat3 q = mat3(im); vWN = normalize(q * (normal / vec3(dot(q[0], q[0]), dot(q[1], q[1]), dot(q[2], q[2])))); }
vFoot = vWP.y - aFoot; vDist = -mvPosition.z; vIn = ${hollow ? 'aIn' : '0.'}; vLit = ${hollow ? '-1000.' : 'aLit'};`,
  });
}

/** many of one shape, told each time where they stand */
function herd(group, geo, mat, max, shadow) {
  const g = geo.clone(); g.setAttribute('aFoot', new THREE.InstancedBufferAttribute(new Float32Array(max), 1)); g.setAttribute('aLit', new THREE.InstancedBufferAttribute(new Float32Array(max), 1));
  const m = new THREE.InstancedMesh(g, mat, max); m.count = 0; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = shadow; group.add(m);
  return { m, foot: g.attributes.aFoot, lit: g.attributes.aLit, n: 0, max };
}

/** what one walks into, and stands on: the shape seen from above (stand.js) */
export function sheet(kind, v, g) { SHEETS[kind][v] = bakeSheet(g.attributes.position.array, g.index ? g.index.array : null, kind === 'arch' ? 120 : kind === 'spire' ? 72 : 44, kind === 'arch'); }

export function createRocks(scene, models) {
  const mat = rockMaterial(), group = new THREE.Group(); group.name = 'other-rocks'; scene.add(group);
  const herds = { spire: [], arch: [], stone: [], pebble: [] }; // (pebble: the stones further off, in their rough shape)
  const CAP = [1100, 300, 70];
  // the shapes, sculpted one at a time (each a few milliseconds: make())
  const jobs = []; let shaped = false;
  for (let v = 0; v < STONES; v++) jobs.push(() => { herds.stone[v] = herd(group, stoneShape(v), mat, 60, true); herds.pebble[v] = herd(group, stoneShape(v, 0), mat, 220, false); });
  for (let v = 0; v < SPIRES; v++) { herds.spire[v] = []; for (const f of [0, 1, 2]) jobs.push(() => { herds.spire[v][f] = herd(group, spireShape(v, f), mat, CAP[f], f === 2); }); }
  for (let v = 0; v < ARCHES; v++) { herds.arch[v] = []; for (const f of [0, 1, 2]) jobs.push(() => { herds.arch[v][f] = herd(group, archShape(v, f), mat, [120, 40, 12][f], f === 2); }); }
  /** sculpt for ms milliseconds; true once every shape is there */
  for (let v = 0; v < STONES; v++) jobs.push(() => sheet('stone', v, herds.stone[v].m.geometry));
  for (let v = 0; v < SPIRES; v++) jobs.push(() => sheet('spire', v, herds.spire[v][2].m.geometry));
  for (let v = 0; v < ARCHES; v++) jobs.push(() => sheet('arch', v, herds.arch[v][2].m.geometry));
  function make(ms = 6) { const t0 = performance.now(); while (jobs.length) { jobs.shift()(); if (performance.now() - t0 > ms) break; } return (shaped = !jobs.length); }

  /** the downloaded rocks, once they are in: their shapes take two of the five stones' places */
  let mine = [['boulderLarge', 0], ['rockLichen', 1], ['boulderLarge', 3]];
  function borrow() {
    mine = mine.filter(([key, v]) => {
      const got = models && models.make(key, { fit: 'x', size: 1 }); if (!got) return !!models;
      got.updateMatrixWorld(true);
      const parts = []; got.traverse((o) => { if (o.isMesh) parts.push(o); });
      const pos = [], nor = [], p = new THREE.Vector3(), nm = new THREE.Matrix3();
      for (const o of parts) { // (its colours and pictures are left behind)
        const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, a = g.attributes; nm.getNormalMatrix(o.matrixWorld);
        for (let i = 0; i < a.position.count; i++) { p.fromBufferAttribute(a.position, i).applyMatrix4(o.matrixWorld); pos.push(p.x * (v === 3 ? 0.82 : 1), p.y * (v === 3 ? 1.35 : 1), p.z); p.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize(); nor.push(p.x, p.y, p.z); }
      }
      if (!pos.length) return false;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
      const h = herds.stone[v]; g.setAttribute('aFoot', h.foot); g.setAttribute('aLit', h.lit); g.computeBoundingSphere(); h.m.geometry.dispose(); h.m.geometry = g; sheet('stone', v, g);
      return false;
    });
  }

  const M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), Pz = new THREE.Vector3(), Sc = new THREE.Vector3(), near = [];
  function put(h, x, y, z, sx, sy, sz, yaw, tx, tz, foot, lit = -1e3) {
    if (h.n >= h.max) return;
    E.set(tx, yaw, tz); M.compose(Pz.set(x, y, z), Qt.setFromEuler(E), Sc.set(sx, sy, sz)); h.m.setMatrixAt(h.n, M); h.foot.array[h.n] = foot; h.lit.array[h.n] = lit; h.n++;
  }
  let ax = 1e9, az = 1e9, bx = 1e9, bz = 1e9;
  function placeBig(x, z) {
    for (const h of [...herds.spire.flat(), ...herds.arch.flat()]) h.n = 0;
    const set = (q) => {
      const d = Math.hypot(q.x - x, q.z - z); if (q.lit !== undefined && d > CANYON_FAR) return;
      const f = d < NEAR_AT ? 2 : d < MID_AT ? 1 : 0;
      const foot = q.y + q.h * (q.kind === 'arch' ? 0.03 : 0.06) + 1.5;
      if (q.kind === 'arch') put(herds.arch[q.v % ARCHES][f], q.x, q.y, q.z, q.w, q.h, q.w * 0.95, q.yaw, 0, 0, q.high ? -1e3 : foot, q.lit);
      else put(herds.spire[q.v % SPIRES][f], q.x, q.y, q.z, q.w * 1.5, q.h, q.w * 1.5, q.yaw, q.lean, q.lean * 0.7, foot, q.lit);
    };
    for (const m of massifsNear(x, z, FAR, near)) piecesOf(m).forEach(set);
    if (valeNear(x, z, CANYON_FAR)) valePieces().forEach(set); // (the violet vale's: vale.js)
    for (const c of canyonsNear(x, z, CANYON_FAR, near)) canyonPieces(c).forEach(set);
    flush([...herds.spire.flat(), ...herds.arch.flat()]);
  }
  function placeStones(x, z) {
    for (const h of [...herds.stone, ...herds.pebble]) h.n = 0;
    const ci = Math.floor(x / BOULDER_CELL), cj = Math.floor(z / BOULDER_CELL);
    for (let j = -STONE_R; j <= STONE_R; j++) for (let i = -STONE_R; i <= STONE_R; i++) for (const b of bouldersIn(ci + i, cj + j)) put(herds[Math.hypot(b.x - x, b.z - z) < STONE_NEAR + b.s * 3 ? 'stone' : 'pebble'][b.v % STONES], b.x, b.y, b.z, b.s, b.s * 0.95, b.s, b.yaw, b.tip, b.tip * 0.5, b.y + b.s * 0.16, b.lit);
    flush([...herds.stone, ...herds.pebble]);
  }
  function flush(list) { for (const h of list) { h.m.count = h.n; h.m.visible = h.n > 0; h.m.instanceMatrix.needsUpdate = true; h.foot.needsUpdate = h.lit.needsUpdate = true; } }

  return {
    group, material: mat, herds, make,
    /** fast: gone by in a blur (flung through the air): only the great ones, and now and then */
    update(x, z, fast = false) {
      if (!shaped && !make()) return;
      if (mine.length) borrow();
      if (Math.hypot(x - ax, z - az) > (fast ? 700 : 40)) { ax = x; az = z; placeBig(x, z); }
      if (!fast && Math.hypot(x - bx, z - bz) > 16) { bx = x; bz = z; placeStones(x, z); }
    },
    dispose() { for (const h of [...herds.spire.flat(), ...herds.arch.flat(), ...herds.stone, ...herds.pebble]) h.m.geometry.dispose(); scene.remove(group); mat.dispose(); },
  };
}
