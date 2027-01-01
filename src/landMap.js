// The land's map (땅 지도): how high the ground is, or how deep the sea, every 5 m for 1.2 km round you, in one small texture the far land's
// and the sea's shaders read at every dot.
//
// The far land is a sheet with a corner every 24 m, and where its corners were land and sea its shore ran from corner to corner:
// from the air every coast was a row of great teeth, its sea a flat dark blue that stopped in a straight line against the clear
// water over the real sea floor near you (jehoon, Jan 1: "랜더링되지못한 곳은 계단식으로되어있어 현실감이떨어짐", "랜더링된곳과 안된곳의 차이가
// 부자연스럽고"). Read from here the shore is a curve, and the water has its depth: the same sand, turquoise and blue as close by.
//
//   · laid out in a worker, 160 m tiles, the nearest first; the texture goes round and round (a tile's place is its own number, sixteen by
//     sixteen), so walking on only the tiles coming into reach are worked out
//   · where a tile is not there yet, and in the curled-up hills (curl/), the shaders do as they did
import * as THREE from 'three';
import { LOOP } from './curl/loop.js';
import { N, TILE, TILES, TSIZE, SPAN, tileRows } from './landMapTile.js';

/** what the shaders read: the map; where its middle is, how far from there it may be asked, 1 while it counts */
export const LAND_MAP = { tLandMap: { value: null }, uLandMap: { value: new THREE.Vector4(0, 0, SPAN / 2 - TSIZE, 0) } };

/** m: seen from so high up over the sea (from the first to the second, slowly), its floor and what grows there is no more made out, only its colour: the near
 *  water is then the far water all over, and the corals, the weed and the floor's own squares are not drawn (main.js, chunks.js). Flying along a
 *  coast, over half of all that was drawn was corals under sixty metres of air and the water (480 000 triangles of 780 000) */
export const SEA_SHUT = [22, 32];
/** is the floor of the deep sea out of sight at a square whose highest ground is top (m), its nearest corner r m off over the ground, the eye at y? */
export const shutDeep = (top, r, y) => LAND_MAP.uLandMap.value.w > 0.5 && top < -3 && y > 0.5 && (y > SEA_SHUT[1] + 1 || r > 94);

/** landAt(xz): x how high (m; below 0: water that deep), y 1 where the map is there. Drawn smooth through the texels round about
 *  (a cubic B-spline by four looks), so a shore is a curve and not a run of 5 m straights */
export const LAND_MAP_GLSL = /* glsl */ `
uniform sampler2D tLandMap; uniform vec4 uLandMap;
vec2 landAt(vec2 xz){
  vec2 m = abs(xz - uLandMap.xy); if (uLandMap.w < .5 || max(m.x, m.y) > uLandMap.z) return vec2(99., 0.);
  vec2 q = xz * ${(N / SPAN).toFixed(6)} - .5, i = floor(q), f = q - i, f2 = f * f, f3 = f2 * f, o = 1. - f;
  vec2 w0 = o * o * o / 6., w1 = (4. - 6. * f2 + 3. * f3) / 6., w3 = f3 / 6., g0 = w0 + w1, g1 = 1. - g0;
  vec2 a = (i - .5 + w1 / g0) / ${N}., b = (i + 1.5 + w3 / g1) / ${N}.;
  return (textureLod(tLandMap, a, 0.).rg * g0.x + textureLod(tLandMap, vec2(b.x, a.y), 0.).rg * g1.x) * g0.y + (textureLod(tLandMap, vec2(a.x, b.y), 0.).rg * g0.x + textureLod(tLandMap, b, 0.).rg * g1.x) * g1.y;
}
vec2 landNear(vec2 xz){ vec2 m = abs(xz - uLandMap.xy); if (uLandMap.w < .5 || max(m.x, m.y) > uLandMap.z) return vec2(99., 0.); return textureLod(tLandMap, xz * ${(1 / SPAN).toFixed(8)}, 0.).rg; }
/** the sea's floor by how deep it lies, sand: the ground it goes on from. As the near one's (terrainMaterial.js), before the light falls on it */
vec3 seaBed(vec3 sand, float d){
  float tq = smoothstep(0., .6, d);
  vec3 c = mix(mix(sand, vec3(.5, .86, .8), .45 * tq) * mix(vec3(1.), vec3(.85, 1., .97), tq), vec3(.05, .26, .36), smoothstep(.2, 7., d));
  return mix(c, vec3(.02, .1, .2), smoothstep(7., 20., d));
}`;

/** farSea: the water as it is seen from some way off, the floor and all, before the air in front of it. The near water (ocean.js) goes over into this
 *  before the real sea floor ends, and the far land (farland.js) draws nothing else: one sum for both, so there is no line between them.
 *  p: where; v: from the eye to it; d: how far; dp: how deep; sand: the floor's own colour; sh: the clouds' shade there */
export const SEA_GLSL = /* glsl */ `
float seaN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
vec3 farSea(vec2 p, vec3 v, float d, float dp, vec3 sand, float sh){
  vec3 bed = seaBed(mix(sand * mix(vec3(.66, .65, .61), vec3(.98), smoothstep(.35, .9, dp)), mix(vec3(.74, .69, .5), vec3(.38, .4, .3), smoothstep(1.5, 5., dp)), smoothstep(.3, 1.2, dp)), dp);
  if (d < 220. && dp < 5.) { // (the light's net on the floor, as far off as the near ground shows it)
    float cu = 0.;
    for (int i = 0; i < 2; i++) { float sc = i == 0 ? 1.1 : 1.9, sp = i == 0 ? 1. : -1.3; vec2 q = p * sc + vec2(uTime * .11 * sp, uTime * .07); float cs = abs(sin(q.x * 2.1 + sin(q.y * 1.7 + uTime * .6 * sp) * 1.6) + sin(q.y * 2.4 + sin(q.x * 1.9 - uTime * .5) * 1.6)); cu += pow(1. - smoothstep(0., .28, cs), 3.) * (i == 0 ? .7 : .45); }
    bed += vec3(.6, .85, .78) * mix(.06, cu, 1. - smoothstep(60., 220., d)) * (1. - smoothstep(.2, 5., dp)) * smoothstep(.05, .6, dp) * .4;
  }
  bed *= uHemiS + uSunL * max(uLDir.y, 0.) * sh;
  // the skin over it: how much of a mirror it is at this slant, the sky low down thrown back, the sun's road
  float dn = clamp(-v.y, 0., 1.), rg = .05 + .1 * (1. - exp(-d * .012)), fr = .02 + .98 * pow(1. - dn, 5. * exp(-2.69 * rg)) / (1. + 22.7 * pow(rg, 1.5)), cl = mix(.4, .95, .05 + .95 * pow(1. - dn, 4.)) * smoothstep(-.02, .35, dp);
  vec3 r = normalize(vec3(v.x, abs(v.y) + .03 + (seaN(p * .06 + uTime * .1) - .5) * .05, v.z));
  vec4 k = cloudsAt(r); vec3 sky = airGlow(vec3(0.), mix(uHorizon, uTop, pow(smoothstep(-.02, .65, r.y), .75)));
  float s = max(dot(normalize(vec3(v.x, 0., v.z)), normalize(vec3(uDir.x, 0., uDir.z) + 1e-4)), 0.), road = pow(s, 160.) * (.35 + seaN(p * .11 + uTime * .5) * seaN(p * .23 - uTime * .4) * 2.6) * smoothstep(.75, .1, uDir.y);
  return mix(bed, mix(mix(vec3(.012, .035, .085), vec3(.05, .345, .39), uDay), mix(sky * (1. - k.a) + k.rgb, sky, .3), .07 + .91 * fr) + uSunCol * road * .8 + vec3(.002, .01, .012) * uDay, cl);
}`;

export function createLandMap(renderer) {
  const data = new Uint16Array(N * N * 2), tex = new THREE.DataTexture(data, N, N, THREE.RGFormat, THREE.HalfFloatType), at = LAND_MAP.uLandMap.value;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true; LAND_MAP.tLandMap.value = tex;
  const slots = new Array(TILES * TILES).fill(null), slot = (i, j) => (((j % TILES) + TILES) % TILES) * TILES + ((i % TILES) + TILES) % TILES, none = new Uint16Array(TILE * TILE * 2);
  let worker = null, busy = 0, want = [], mid = null, by = null, there = 0;
  /** one tile put in its place, in what three.js keeps and on the graphics chip (only that tile: the whole is a megabyte) */
  function put(i, j, px) {
    const s = slot(i, j), x = (s % TILES) * TILE, y = Math.floor(s / TILES) * TILE; for (let r = 0; r < TILE; r++) data.set(px.subarray(r * TILE * 2, (r + 1) * TILE * 2), ((y + r) * N + x) * 2);
    const p = renderer.properties.get(tex); if (!p.__webglTexture || tex.version !== p.__version) return; // (not up there yet: it goes with the rest)
    const gl = renderer.getContext(); renderer.state.bindTexture(gl.TEXTURE_2D, p.__webglTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, TILE, TILE, gl.RG, gl.HALF_FLOAT, px); renderer.state.unbindTexture();
  }
  function laid(i, j, px) { const s = slots[slot(i, j)]; if (!s || s.i !== i || s.j !== j || s.there) return; s.there = true; there++; put(i, j, px); }
  function send() {
    while (busy < 2 && want.length) { const q = want.pop(), s = slots[slot(q.i, q.j)]; if (!s || s.i !== q.i || s.j !== q.j || s.asked) continue; s.asked = true; if (worker) { busy++; worker.postMessage([q.i, q.j]); } else { by = { q, it: tileRows(q.i, q.j) }; busy = 2; } }
  }
  function plan(x, z) {
    const ci = Math.round(x / TSIZE), cj = Math.round(z / TSIZE); mid = [ci, cj]; want = []; there = 0;
    for (let j = cj - TILES / 2; j < cj + TILES / 2; j++) for (let i = ci - TILES / 2; i < ci + TILES / 2; i++) {
      const k = slot(i, j), s = slots[k]; if (!s || s.i !== i || s.j !== j) { if (s && s.there) put(i, j, none); slots[k] = { i, j, there: false, asked: false }; } // (what lay in its place is another shore's)
      const q = slots[k]; if (q.there) there++; else if (!q.asked) want.push({ i, j, d: Math.hypot((i + 0.5) * TSIZE - x, (j + 0.5) * TSIZE - z) });
    }
    want.sort((a, b) => b.d - a.d); at.x = ci * TSIZE; at.y = cj * TSIZE;
  }
  try {
    worker = new Worker(new URL('./landMapWorker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { busy--; laid(...e.data); send(); };
    worker.onerror = () => { worker.terminate(); worker = null; busy = 0; for (const s of slots) if (s && !s.there) s.asked = false; mid = null; }; // (no workers here: a little a frame instead)
  } catch { worker = null; }
  return {
    get state() { return { there, want: want.length, busy, on: at.w }; }, get idle() { return !want.length && !busy; },
    /** each frame. on: false where the far land is not drawn (indoors, under the sea) */
    update(x, z, on, quick = false) {
      const flat = on && !LOOP.on; at.w = flat ? 1 : 0; if (!flat) return;
      if (!mid || Math.abs(x / TSIZE - mid[0]) > 0.75 || Math.abs(z / TSIZE - mid[1]) > 0.75) plan(x, z);
      if (by) { const t0 = performance.now(), ms = quick ? 8 : 1.5; do { const r = by.it.next(); if (r.done) { const q = by.q; by = null; busy = 0; laid(q.i, q.j, r.value); break; } } while (performance.now() - t0 < ms); }
      send();
    },
  };
}
