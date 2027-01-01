// The grass further off, in real blades too (먼 풀도 한 잎씩): from where the single blades about one's feet (meadowBlades.js) thin out, on over
// the slopes and the hills behind them, till a blade is finer than the eye can tell and the ground's own picture of the grass is enough.
//
// The ones close by are planted a tuft at a time by the processor. So many as this it could not plant. So here a square of blades is made
// once, and the shader stands it anywhere: how high the ground is under each blade, which way it slopes, what colour the grass is and how
// long, it looks up in a small picture of the land about you (leaSheet.js; ../whorl/land.js SHEET). They bow to the same waves, lie the same
// way, and wear the same light.
//   · rings: each ring's square is as wide as the one's inside it or twice so: small enough that few reach out past the edge of a phone's
//     narrow picture, or over a hill. Its blades are about half as close and twice as broad, so they come to the same few pixels wherever
//     they stand. A blade of one ring comes in just where one of the ring before goes, each at a distance of its own: there is no line
//     between them.
//   · cost: solid triangles, one or three to a blade, only of the squares in view; the far half of a ring sends only as many as stand there.
import * as THREE from 'three';
import { ATMOS } from './atmos.js';
import { windTime } from './wind.js';
import { PET_AT, sheetShaders } from './meadowBlades.js';

/** in: m, from where to where its blades come in; out: where they go; s: the square's side; per: how many to the square metre at in[0]; segs: pieces to a blade; shade: under the sun's shadow maps */
export const RINGS = [
  { in: [9.5, 17.5], out: [25, 34], s: 3, per: 52, segs: 2, shade: true },
  { in: [25, 34], out: [50, 66], s: 6, per: 21, segs: 2, shade: true },
  { in: [50, 66], out: [104, 132], s: 6, per: 8.6, segs: 1 },
  { in: [104, 132], out: [215, 270], s: 12, per: 3.1, segs: 1 },
  { in: [215, 270], out: [400, 478], s: 24, per: 1.1, segs: 1 },
];

/** a square of blades, the first of them standing at any distance the ring has, the last only at its near end (aB.z: its rank, 0..1) */
function square(R, n) {
  let k = 7001 + Math.round(R.s * 13); const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647, pos = new Float32Array(n * (R.segs * 2 + 1) * 3), ab = new Float32Array(n * (R.segs * 2 + 1) * 4), af = new Float32Array(ab.length), ix = [];
  // (evenly strewn, whichever share of them stands: every next one where a fine lattice of fractions puts it, a little off)
  let v = 0;
  for (let i = 0; i < n; i++) {
    const x = ((((i + 1) * 0.7548776662466927) % 1) + (rnd() - 0.5) * 0.9 / Math.sqrt(n) + 1) % 1 - 0.5, z = ((((i + 1) * 0.5698402909980532) % 1) + (rnd() - 0.5) * 0.9 / Math.sqrt(n) + 1) % 1 - 0.5;
    const fa = rnd() * Math.PI * 2, r1 = 0.001 + rnd() * 0.998, len = 0.42 + 0.58 * rnd(), hang = 0.25 + rnd() * 0.85, w = 0.0068 + rnd() * 0.005, b = v;
    for (let s = 0; s <= R.segs; s++) for (const e of s === R.segs ? [0] : [-1, 1]) {
      pos.set([x * R.s, s / R.segs, z * R.s], v * 3); ab.set([e, r1, (i + 0.5) / n, len], v * 4); af.set([Math.cos(fa), Math.sin(fa), hang, w], v * 4); v++;
    }
    for (let s = 1; s <= R.segs; s++) { const q = b + s * 2; if (s === R.segs) ix.push(q - 2, q - 1, q); else ix.push(q - 2, q - 1, q, q, q - 1, q + 1); }
  }
  return { position: new THREE.BufferAttribute(pos, 3), aB: new THREE.BufferAttribute(ab, 4), aF: new THREE.BufferAttribute(af, 4), index: new THREE.BufferAttribute(v > 65535 ? new Uint32Array(ix) : new Uint16Array(ix), 1) };
}

/**
 * glsl, uniforms: the land's sheetAt and what it wants. stand(x, z, s, out): what a square of side s about (x, z) is like: false where no grass
 * is; out[0] its middle height, out[1] how far up and down from that it goes (m). round:
 * the land curls up and comes round to itself after so many metres of x (roll/bend.js; its cull says how far off a place then is: away).
 */
export function createSheetBlades(scene, { glsl, uniforms: own, stand, part, rings = RINGS, name = 'grass', much = 1, round = 0, from = 17.5 }) {
  if (round) rings = rings.map((R, i) => (i > 1 ? { ...R, s: R.s * 2 } : R)); // (land that curls up shows nearly all of itself: smaller squares would only be more to count)
  if (from < rings[0].in[1]) rings = [{ ...rings[0], in: [from * 0.55, from] }, ...rings.slice(1)]; // (from: m, where the single blades about one's feet have all gone: nearer on a weak phone)
  const [vertexShader, fragmentShader] = sheetShaders(glsl), eye = { value: new THREE.Vector3() }, amb = { value: new THREE.Color() }, sun = { value: new THREE.Color() }, fire = { value: new THREE.Vector4(0, -999, 0, 0) }, player = { value: new THREE.Vector3(0, 0, 1e6) }, at = [0, 0];
  const parts = [];
  for (const R of rings) {
    const n = Math.round(R.per * much * R.s * R.s), G = square(R, n), mid = Math.sqrt(R.in[0] * R.out[1]);
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, THREE.UniformsLib.lights, { uStraight: { value: new THREE.Vector2(R.segs > 1 ? 40 : 0, R.segs > 1 ? 60 : 1) }, uRing: { value: new THREE.Vector4(...R.in, ...R.out) }, uRank: { value: new THREE.Vector2(R.in[0] * 1.35, 1.3 / Math.sqrt(much)) } }]);
    Object.assign(uniforms, { uEyeFix: eye, uAmb: amb, uSun: sun, uFire: fire, uPlayer: player, uTime: windTime, uSunWay: ATMOS.sunDir, uDew: ATMOS.dew, uFrost: ATMOS.frost, uPart: part, uPet: PET_AT }, own);
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, fog: true, lights: true, side: THREE.DoubleSide });
    // (twice: the near half of the ring with all its blades, the far half with as many as can stand there)
    for (const [d0, d1] of [[0, mid], [mid, 1e9]]) {
      const share = Math.min(1, (R.in[0] * 1.35) / Math.max(d0, 0.1)), max = Math.ceil(((R.out[1] * 2) / R.s + 3) ** 2 * (round ? 1 : 0.6)), cell = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
      const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'aB', 'aF']) g.setAttribute(k, G[k]); g.setIndex(G.index); g.setAttribute('aCell', cell); g.instanceCount = 0; g.setDrawRange(0, Math.ceil(n * share) * (R.segs * 2 - 1) * 3);
      const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.receiveShadow = !!R.shade; mesh.visible = false; mesh.name = name; mesh.matrixAutoUpdate = false; scene.add(mesh); parts.push({ R, d0, d1, g, cell, mesh, max, n: 0 });
    }
  }
  let turn = -1, seen = -1, on = true;
  return {
    parts, get tris() { let t = 0; for (const p of parts) t += p.g.instanceCount * p.g.drawRange.count / 3; return t; },
    set visible(v) { on = v; if (!v) { turn = -1; for (const p of parts) p.mesh.visible = false; } },
    setLight(a, s, f) { amb.value.copy(a); sun.value.copy(s); if (f) fire.value.set(f.x, f.y + 0.5, f.z, f.strength); else fire.value.w = 0; },
    player(x, z) { player.value.set(x, 0, z); },
    /** the squares in view (cull: meadowBlades.js Cull). version: goes up when the picture of the land has changed; hills: what these hide (skyline.js), or none */
    show(cull, version = 0, hills = null) {
      eye.value.set(cull.x - Math.fround(cull.x), cull.y - Math.fround(cull.y), cull.z - Math.fround(cull.z));
      if (!on || (turn === cull.turn && seen === version)) return;
      turn = cull.turn; seen = version; for (const p of parts) p.n = 0;
      for (let k = 0; k < parts.length; k += 2) {
        const { s, in: from, out } = parts[k].R, wide = round ? Math.min(round / 2 + s, out[1] * 1.6) : out[1], i0 = Math.floor((cull.x - wide) / s), i1 = Math.floor((cull.x + wide) / s), j0 = Math.floor((cull.z - out[1]) / s), j1 = Math.floor((cull.z + out[1]) / s), half = s * 0.7072;
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = (i + 0.5) * s, z = (j + 0.5) * s; if (!round && !cull.may(x, z, half + 1, 160)) continue;
          const dx = x - cull.x, dz = z - cull.z, flat = Math.hypot(dx, dz); if ((round ? Math.abs(dz) : flat) - half > out[1] || !stand(x, z, s, at)) continue;
          const dy = Math.max(0, Math.abs(at[0] - cull.y) - at[1]), d = round ? cull.away(x, at[0], z) - at[1] : Math.hypot(flat, dy);
          if (d - half > out[1] || (round ? d + half + 2 * at[1] : Math.hypot(flat + half, Math.abs(at[0] - cull.y) + at[1])) < from[0] * 0.92 || !cull.sees(x, at[0], z, Math.hypot(half, at[1]) + 1) || (hills && hills.hides(x, z, half, at[0] + at[1]))) continue;
          const p = parts[d - half < parts[k].d1 ? k : k + 1]; if (p.n >= p.max) continue;
          const q = ((i * 7 + j * 13) % 4 + 4) % 4, a = p.cell.array, o = p.n++ * 4; a[o] = x; a[o + 1] = z; a[o + 2] = q === 0 ? 1 : q === 2 ? -1 : 0; a[o + 3] = q === 1 ? 1 : q === 3 ? -1 : 0;
        }
      }
      for (const p of parts) { p.g.instanceCount = p.n; p.mesh.visible = p.n > 0; if (p.n) { p.cell.clearUpdateRanges(); p.cell.addUpdateRange(0, p.n * 4); p.cell.needsUpdate = true; } }
    },
  };
}
