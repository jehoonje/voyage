// Dense grass, wildflowers and shoreline reeds that follow the player.
// Each tuft is a few crossed cards painted with dozens of blades (see textures.js),
// so a modest number of triangles reads as a thick, tall meadow.
// Each field is a fixed G×G grid that wraps around the player (toroidal): when the
// player moves, only tufts that fall off one edge are re-placed on the opposite edge.
// Wind, gusts, distance fade and "push away from the player" run on the GPU.
// The green grass of every land and the straw of autumn: the tufts round the eye are drawn blade by blade instead (meadowBlades.js), and these cards take over
// from them farther out.
import { SUN_SHADOW_W } from './sunShadow.js';
import * as THREE from 'three';
import { DEW_HEAD } from './dew.js';
import { ATMOS } from './atmos.js';
import { hash2, vnoise, sstep } from './noise.js';
import { sample, biome, weights, meadowDry, groundColor, splat, autumnAt, winterAt, reedDrift, litterAt, pathAt, autumnNear } from './world.js';
import { wonderClear } from './wonders.js';
import { windTime } from './wind.js';
// a ride parting the grass (the buggy's driver's seat): radius in metres around the player, 0 = off; one for every field
export const PART = { value: 0 };
import { natureTextures, blades, silverGrass, fallenLeaves, flowerHeads } from './textures.js';
import { walkAt } from './walks.js';
import { models } from './glb.js';
import { createBlades, Cull, GUST_GLSL, PET_AT } from './meadowBlades.js';
import { trampled, fernDrift } from './turf.js';
import { LOOP, home, pick, stale } from './curl/loop.js';
import { onRuin } from './ruins.js';
import { groundVersion, changedSince } from './homeGround.js';
import { QUALITY } from './quality.js';
import { pathHere, flowerPatch, swardAt, blossomNear } from './blossom.js';

const touch = matchMedia('(pointer: coarse)').matches;

/** one card lying flat on the ground, w across (fallen leaves) */
export function flatCard(w) {
  const g = new THREE.InstancedBufferGeometry(), h = w / 2;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-h, 0.13, -h, h, 0.13, -h, h, 0.13, h, -h, 0.13, h], 3)); // lifted clear of the soil
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  return g;
}

/** `planes` vertical cards crossing at the centre, width w, height 1 (scaled per instance) */
export function crossedCards(planes, w) {
  const pos = [], uv = [], idx = [], card = [];
  for (let k = 0; k < planes; k++) {
    const a = (k / planes) * Math.PI + 0.3, c = Math.cos(a) * w / 2, s = Math.sin(a) * w / 2, b = pos.length / 3;
    pos.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    const nx = -Math.sin(a), nz = Math.cos(a); // the card's face (its normal, flat), and which card it is
    for (let v = 0; v < 4; v++) card.push(nx, nz, (k + 0.5) / planes);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aCard', new THREE.Float32BufferAttribute(card, 3));
  g.setIndex(idx);
  return g;
}

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
attribute vec4 aOff;   // world xyz, scale (0 = hidden; below 0: a tuft drawn blade by blade near the eye: meadowBlades.js)
attribute vec3 aCol;   // tint
attribute vec3 aCard;  // a crossed card's face (x, z: its flat normal) and which card it is (0 for other plants)
uniform float uTime; uniform vec3 uPlayer; uniform float uRadius; uniform float uStiff; uniform float uInner; uniform float uPart; uniform float uMeshH; uniform float uNearW; uniform float uBlades; uniform float uBladeEnd;
varying vec3 vCol; varying vec3 vWorld; varying vec2 vUv; varying float vH; varying float vEdge; varying float vThin; varying float vCard; varying float vSeed;
${GUST_GLSL}
void main(){
  vUv = uv;
  float h = uMeshH > 0. ? clamp(position.y, 0., 1.) : uv.y; // a card's height is its v; a modelled plant's, its own y
  vH = h;
  float rnd = fract(sin(dot(aOff.xz, vec2(12.9898, 78.233))) * 43758.5453);
  float a = rnd * 6.2831, c = cos(a), s = sin(a);
  vec3 p = position;
  p.xz = mat2(c, -s, s, c) * p.xz;
  float d = length(aOff.xz - uPlayer.xz);
  float size = abs(aOff.w), blades = aOff.w < 0. ? uBlades : 0.; // (blades: how far the meadow's single blades reach, m)
  float shortG = aCol.g < 0. && aCol.r > 0. ? 1. : 0.; // (the great meadows' close sward: too low for painted cards; past the single blades the ground's own nap is it: leaGround.js)
  float sc = size * (blades > 0. ? 1. : 1. - smoothstep(uRadius * .72, uRadius, d)) * (uInner > 0. && uNearW <= 0. ? smoothstep(uInner * .6, uInner, d) : 1.); // uInner: left to 3D models up close
  // the far field's tufts (nearAndFar) are some of the near field's own, at the same places, and just as wide: a tuft
  // keeps its width, height and turn at any distance. Only out at the far edge, where they are already fading in
  // (past 60% of the field's reach, some 34 m on a phone), do they widen a little to cover for the thinner far field.
  if (uNearW > 0.) p.xz *= mix(uNearW, 1., smoothstep(uRadius * .6, uRadius * .85, d));
  vThin = 0.; float tilt = 0.;
  if (blades > 0.) {
    // it comes in as the single blades thin out, its own painted blades filling in from the thickest on, not growing up;
    // and each tuft of a field ends at a distance of its own, so the field has no edge
    float steep = smoothstep(.4, .92, normalize(cameraPosition - aOff.xyz).y); // (looked down on: the splayed blades cover the ground farther out)
    tilt = steep;
    float from = blades * (.47 + .24 * rnd + .06 * steep), end = uBladeEnd * (.66 + .34 * fract(rnd * 57.3));
    vThin = 1. - smoothstep(from, from + blades * .2, distance(cameraPosition, aOff.xyz));
    sc *= 1. - smoothstep(end * .84, end, d);
    p.y *= .74 + .48 * fract(rnd * 23.7 + aCard.z * 3.3); // (no two cards as tall as each other: the field's top is ragged, as the blades' is)
    if (shortG > .5 || (uNearW <= 0. && aCard.z > .7)) sc = 0.; // (where they stand close, two cards a tuft cover the ground as three did)
  }
  if (uPart > 0.) sc *= .12 + .88 * smoothstep(uPart * .5, uPart, d); // pressed flat under the ride
  if (uPet.z > 0.) sc *= petLow(aOff.xz);
  p *= sc;
  // a tuft's cards all crossed through one middle read from above as a '*': so each card is set a little off the middle
  // and leans its own way, as real blades splay, and shows some face to a camera looking down
  vEdge = 1.; vCard = 0.; vSeed = fract(rnd * 5.3 + aCard.z);
  if (dot(aCard.xy, aCard.xy) > .25) {
    vCard = 1.;
    vec2 n = mat2(c, -s, s, c) * aCard.xy, tg = vec2(-n.y, n.x);
    float r1 = fract(rnd * 17.13 + aCard.z * 5.71), r2 = fract(rnd * 31.7 + aCard.z * 2.39), r3 = fract(rnd * 7.77 + aCard.z * 9.13);
    p.xz += (n * (r1 - .5) * .5 + tg * (r2 - .5) * .35) * sc;
    float lean = (r3 - .5) * .9 + (r3 > .5 ? .18 : -.18); // (never quite upright: 15 to 30 degrees, either way)
    if (blades > 0.) lean += (r3 > .5 ? .75 : -.75) * tilt; // (looked down on, they lie out flatter: grass from above, not the edges of boards)
    p.xz += n * lean * h * sc;
    vec3 face = normalize(vec3(n.x, -lean, n.y));
    // how square-on the card is seen: edge-on it is only a line, and is thinned away (the fragment shader)
    vec3 toCam = normalize(cameraPosition - (aOff.xyz + p));
    vEdge = abs(dot(toCam, face));
  }
  vec3 wp = aOff.xyz + p;
  float hh = h * h;
  float wave = sin(uTime * 1.7 + wp.x * .18 + wp.z * .11) * .6 + sin(uTime * 2.9 + wp.x * .5 - wp.z * .3) * .25;
  float gust = gustAt(aOff.xz, uTime); // (the same gusts that bow the single blades)
  float wv = aCol.r < 0. ? leaWave(aOff.xz, uTime) : 0.;
  vec2 bend = vec2(.8, .6) * (wave * .18 + gust * (aCol.r < 0. ? .2 : .38) + (aCol.r < 0. ? .15 + .32 * wv : 0.)) * hh * sc * uStiff;
  vec2 away = aOff.xz - uPlayer.xz; float ad = length(away);
  bend += (ad > .001 ? away / ad : vec2(0.)) * (1. - smoothstep(.3, max(1.6, uPart * 1.7), ad)) * .75 * hh * sc;
  wp.xz += bend;
  wp.y -= aCol.r < 0. ? min(dot(bend, bend) * .5, .45 * h * sc) : dot(bend, bend) * .5;
  vCol = abs(aCol) * (1. + .15 * gust * hh);
  if (aCol.r < 0.) vCol *= mix(vec3(1.4, 1.66, 1.25), vec3(.95, 1.16, .88), tilt) * (.68 + .56 * wv); // (the tall grass of the great meadows: light on a wave's back, dark between: meadowBlades.js)
  vWorld = wp;
  vec4 mvPosition = viewMatrix * vec4(wp, 1.);
  gl_Position = projectionMatrix * mvPosition;
  vec4 worldPosition = vec4(wp, 1.);
  vec3 transformedNormal = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
  #include <shadowmap_vertex>
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${SUN_SHADOW_W}
uniform sampler2D uTex;
uniform vec3 uAmb; uniform vec3 uSun; uniform vec4 uFire; uniform float uPre; uniform float uEdge;
uniform vec3 uSunWay; // (toward the sun or the moon)
${DEW_HEAD}
varying vec3 vCol; varying vec3 vWorld; varying vec2 vUv; varying float vH; varying float vEdge; varying float vThin; varying float vCard; varying float vSeed;
void main(){
  vec4 t = texture2D(uTex, vUv);
  // a card seen edge-on (from above, a hard line) thins away, its blades' tips going first
  // (and a crossed card has no straight foot: each of its blades ends in the ground at a height of its own)
  float foot = vCard > .5 ? 1. - smoothstep(0., .03 + .17 * fract(sin(floor(vUv.x * 41. + vSeed * 97.) * 12.9898) * 43758.5453), vH) : 0.;
  // (uEdge: how much a field thins its cards seen edge-on; the tall reeds hardly at all, or seen side-on their thin stems
  // broke into rows of dark dots)
  if (t.a < .4 + .5 * uEdge * (1. - smoothstep(.1, .42, vEdge)) * (.4 + .6 * vH) + .62 * vThin + .7 * foot) discard;
  if (uPre > .5) t.rgb = min(t.rgb / max(t.a, .02), 1.); // (textures.js: kept multiplied by its alpha, so far tufts keep their colour instead of going black)
  // the lower part of a meadow sits in its own shade
  float sunLit = sunShadowW();
  vec3 lit = uAmb * (.65 + .5 * vH) + uSun * sunLit * (.75 + .35 * vH);
#ifdef USE_FOG
  // a blade is thin: with the sun behind it, the light comes through, warm and yellow-green
  float thru = pow(max(dot(normalize(vFogPos), uAirSun.xyz), 0.), 3.) * vH;
  lit += uSun * sunLit * thru * vec3(.95, .86, .34);
#endif
  float fd = distance(vWorld, uFire.xyz);
  lit += vec3(1., .55, .25) * uFire.w / (1. + fd * fd * .3);
  vec3 gc = t.rgb * vCol; gc = mix(vec3(dot(gc, vec3(.3, .59, .11))), gc, .9);
  // the night's dew (dew.js): wet blades a shade darker, or frozen white at the tips where it is cold; and its beads
  // glinting, with the glow round your shadow's head
  gc *= 1. - .1 * uDew * (1. - uFrost);
  gc = mix(gc, vec3(.82, .88, .94), uFrost * uDew * (.3 + .55 * vH));
  gl_FragColor = vec4(gc * lit * 1.24 + dewLight(vWorld, uSunWay, uSun * 1.4, sunLit), 1.);
  #include <fog_fragment>
}`;

/** A wrapped field plus a sparser one of bigger tufts beyond it, so the grass reaches further out without the
 *  cost of the near density all the way: the far one fades in as the near one thins out. far: { grid, spacing, width } */
export function nearAndFar(scene, opts, { grid, spacing, width, cards = 3, nearW }) {
  // the far field's cells are 2×2 of the near field's: each holds one of their tufts (the same place, size and colour),
  // and the near field leaves that one out, so a tuft is drawn by one field only, near and far alike. Walking, the
  // near field's own tufts thin out past some 20 m, the kept ones stay where they are; nothing swaps places.
  const near = createField(scene, { ...opts, keep: { role: 'near' } });
  const farF = createField(scene, { ...opts, bladeGrid: grid, grid, spacing, geometry: crossedCards(cards, width), inner: near.radius * 0.95, keep: { role: 'far', nearSpacing: opts.spacing, nearW: (nearW || width) / width } });
  return {
    radius: farF.radius,
    set visible(v) { near.visible = v; farF.visible = v; },
    setLight(...a) { near.setLight(...a); farF.setLight(...a); },
    update(px, pz) { near.update(px, pz); farF.update(px, pz); },
    show(cull) { near.show(cull); farF.show(cull); },
    at: near.at, rgb: near.rgb,
  };
}

/** which of a far cell's four near cells (2×2) it keeps: the same for every field, from the world position alone */
export const keepOf = (fx, fz) => [hash2(fx * 3 + 7, fz * 5 - 2) < 0.5 ? 0 : 1, hash2(fx * 11 - 4, fz * 7 + 9) < 0.5 ? 0 : 1];

/** One wrapped field. place(x, z, r, s, out, jx) returns a scale (0 = none) and writes a tint into out.
 *  (ground: another land's own: (x, z) to { h }, and cells: how many go round it, where it comes round to itself: roll/verge.js) */
export function createField(scene, { grid, spacing, geometry, map, stiff = 1, inner = 0, meshH = false, place, sparse = null, keep = null, blades = 0, bladeGrid = grid, edge = 1, ground = sample, cells = 0 }) {
  // (bladeGrid: the meadow's tufts go this much farther than the others': only those in view are drawn, so there is room)
  const radius = (grid * spacing) / 2, bladeRadius = (bladeGrid * spacing) / 2; grid = bladeGrid;
  const N = grid * grid;
  const geo = geometry;
  // blades > 0 (the meadow's grass): only the tufts in view are sent (show), out of all those worked out (all, tint)
  const all = blades ? new Float32Array(N * 4) : null, tint = blades ? new Float32Array(N * 3) : null;
  const off = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const col = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aOff', off);
  geo.setAttribute('aCol', col);
  geo.instanceCount = N;
  const OFF = all || off.array, COL = tint || col.array;

  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, THREE.UniformsLib.lights, {
    uPlayer: { value: new THREE.Vector3() }, uRadius: { value: radius }, uStiff: { value: stiff }, uInner: { value: inner }, uMeshH: { value: meshH ? 1 : 0 }, uNearW: { value: keep && keep.role === 'far' ? keep.nearW : 0 }, uBlades: { value: blades }, uBladeEnd: { value: bladeRadius },
    uAmb: { value: new THREE.Color(0x8c8c8c) }, uSun: { value: new THREE.Color(0x737373) }, uFire: { value: new THREE.Vector4(0, -999, 0, 0) },
  }]);
  uniforms.uTime = windTime; // shared reference, not a copy
  uniforms.uSunWay = ATMOS.sunDir;
  uniforms.uDew = ATMOS.dew; uniforms.uFrost = ATMOS.frost; // (the night's dew: dew.js)
  uniforms.uPart = PART; uniforms.uPet = PET_AT;
  uniforms.uTex = { value: map };
  uniforms.uPre = { value: map && map.premultiplyAlpha ? 1 : 0 };
  uniforms.uEdge = { value: edge };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG, fog: true, lights: true, side: THREE.DoubleSide, alphaToCoverage: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  scene.add(mesh); mesh.name ||= 'grass'; // (?perf names it)
  if (all) mesh.userData.tufts = all;

  const cellX = new Int32Array(N).fill(1 << 30), cellZ = new Int32Array(N).fill(1 << 30);
  const rgb = [0, 0, 0];
  let lastKey = NaN, homesSeen = groundVersion(), loopV = LOOP.v;

  /** one tuft of the near grid's cell (cx, cz), at its spacing sp: where it stands, and its size (0: none) */
  const tuft = { x: 0, z: 0, y: 0, scale: 0 };
  function at(cx, cz, sp) {
    const c0 = cx; if (cells) cx -= Math.floor(cx / cells) * cells;
    const jx = hash2(cx * 7 + 3, cz * 13 - 5), jz = hash2(cx * 17 - 1, cz * 5 + 11), r = hash2(cx + 101, cz - 57);
    // (the green grass stands a little nearer its cell's middle, so no bald patch is left between four tufts)
    const x = (c0 + (blades ? 0.225 + jx * 0.55 : jx)) * sp, z = (cz + (blades ? 0.225 + jz * 0.55 : jz)) * sp; let lx = x, lz = z; if ((LOOP.on || LOOP.lap) && !cells) [lx, lz] = pick(x, z, jz); /* (round the ring of the blossom hills it is another end's ground: curl/loop.js) */ const s = ground(lx, lz);
    tuft.x = x; tuft.z = z; tuft.y = s.h; tuft.s = s; tuft.lx = lx; tuft.lz = lz; tuft.r = r; tuft.jx = jx;
    tuft.scale = s.h > -0.4 ? place(lx, lz, r, s, rgb, jx) : 0;
    return tuft;
  }
  function put(i, cx, cz) {
    let t;
    if (keep && keep.role === 'far') {
      // a far cell holds one of its four near cells' own tufts (keepOf picks which), drawn here from up close to far
      // off, so it never swaps for another as you walk; where tufts are sparse (a beach) it takes whichever of the
      // four has one, and the near field leaves those places to it
      const [a, b] = keepOf(cx, cz);
      t = at(cx * 2 + a, cz * 2 + b, keep.nearSpacing);
      if (!t.scale && sparse && sparse(t.s)) for (let k = 1; k < 4 && !t.scale; k++) {
        t = at(cx * 2 + ((a + (k & 1)) & 1), cz * 2 + ((b + (k >> 1)) & 1), keep.nearSpacing);
        if (t.scale && !sparse(t.s)) t.scale = 0; // (only a sparse place's tuft: a thick one next to it is the near field's)
      }
    } else {
      t = at(cx, cz, spacing);
      if (keep && keep.role === 'near' && t.scale) {
        const fx = Math.floor(cx / 2), fz = Math.floor(cz / 2), [a, b] = keepOf(fx, fz);
        if ((cx - fx * 2 === a && cz - fz * 2 === b) || (sparse && sparse(t.s))) t.scale = 0; // (the far field draws this one)
      }
    }
    OFF[i * 4] = t.x; OFF[i * 4 + 1] = t.y - 0.05; OFF[i * 4 + 2] = t.z; OFF[i * 4 + 3] = t.scale;
    if (t.scale) { COL[i * 3] = rgb[0]; COL[i * 3 + 1] = rgb[1]; COL[i * 3 + 2] = rgb[2]; }
  }

  let dirty = true, seen = -1;
  /** send only the tufts in view (and of the meadow's, not those near enough to be all single blades) */
  function show(cull) {
    if (!dirty && seen === cull.turn) return;
    dirty = false; seen = cull.turn;
    const P = uniforms.uPlayer.value, R2 = radius * radius, E2 = bladeRadius * bladeRadius, B2 = (blades * 0.47) ** 2;
    let n = 0;
    for (let k = 0; k < N * 4; k += 4) {
      const w = all[k + 3];
      if (!w) continue;
      const x = all[k], y = all[k + 1], z = all[k + 2];
      if ((x - P.x) ** 2 + (z - P.z) ** 2 > (w < 0 ? E2 : R2)) continue;
      if (w < 0 && (x - cull.x) ** 2 + (y - cull.y) ** 2 + (z - cull.z) ** 2 < B2) continue;
      if (!cull.sees(x, y + 0.6, z, 2)) continue;
      const a = n * 4, b = n * 3, c = k * 0.75;
      off.array[a] = x; off.array[a + 1] = y; off.array[a + 2] = z; off.array[a + 3] = w;
      col.array[b] = tint[c]; col.array[b + 1] = tint[c + 1]; col.array[b + 2] = tint[c + 2];
      n++;
    }
    geo.instanceCount = n;
    if (!n) return;
    off.clearUpdateRanges(); off.addUpdateRange(0, n * 4); off.needsUpdate = true;
    col.clearUpdateRanges(); col.addUpdateRange(0, n * 3); col.needsUpdate = true;
  }

  return {
    radius, at, rgb, show,
    set visible(v) { mesh.visible = v; },
    setLight(amb, sun, fire) {
      uniforms.uAmb.value.copy(amb);
      uniforms.uSun.value.copy(sun);
      if (fire) uniforms.uFire.value.set(fire.x, fire.y + 0.5, fire.z, fire.strength);
      else uniforms.uFire.value.w = 0;
    },
    update(px, pz) {
      uniforms.uPlayer.value.set(px, 0, pz);
      const fx = px / spacing, fz = pz / spacing;
      const key = Math.floor(fx * 2) * 65536 + Math.floor(fz * 2); // the wrap only moves on whole/half cells
      if (loopV !== LOOP.v) { loopV = LOOP.v; const e = bladeRadius + 2; if (!cells && stale(px - e, pz - e, px + e, pz + e)) { cellX.fill(1 << 30); lastKey = NaN; } } // (the ring's seam came, or went)
      if (homesSeen !== groundVersion()) { // a house came or went: its ground is planted anew
        for (const h of changedSince(homesSeen)) for (let i = 0; i < N; i++) if (Math.abs(cellX[i] * spacing - h.x) < 12 && Math.abs(cellZ[i] * spacing - h.z) < 12) { cellX[i] = 1 << 30; lastKey = NaN; }
        homesSeen = groundVersion();
      }
      if (key === lastKey) return;
      lastKey = key;
      let lo = N, hi = -1;
      for (let i = 0; i < N; i++) {
        const gx = i % grid, gz = (i / grid) | 0;
        const cx = gx + grid * Math.round((fx - gx) / grid), cz = gz + grid * Math.round((fz - gz) / grid);
        if (cx !== cellX[i] || cz !== cellZ[i]) {
          cellX[i] = cx; cellZ[i] = cz;
          put(i, cx, cz);
          if (i < lo) lo = i;
          hi = i;
        }
      }
      if (hi >= 0) dirty = true;
      if (hi >= 0 && !all) {
        // only the stretch that changed goes up to the graphics card (walking north or south that is a row or two of
        // the field, not all of it, every half step)
        off.addUpdateRange(lo * 4, (hi - lo + 1) * 4); off.needsUpdate = true; // (three merges ranges not yet sent, and clears them once sent)
        col.addUpdateRange(lo * 3, (hi - lo + 1) * 3); col.needsUpdate = true;
      }
    },
  };
}

/** autumn's straw and its fallen leaves, painted once: home's walks wear them, and the rolled land's road (roll/verge.js) */
let fallen = null;
export function fallPictures() {
  if (fallen) return fallen; const [c] = blades({ count: 90, hue: [32, 50], sat: [30, 50], light: [34, 58], dry: 0.3, minH: 0.4, w: 4, id: 19 });
  const straw = new THREE.CanvasTexture(c), leaves = new THREE.CanvasTexture(fallenLeaves()); straw.premultiplyAlpha = leaves.premultiplyAlpha = true; straw.anisotropy = 4; leaves.anisotropy = 8; return (fallen = { straw, leaves });
}

const GRASS_DENSITY = { meadow: 1, forest: 0.95, jungle: 0.95, mountain: 0.45, beach: 0.04, swamp: 0.12 }; // (a swamp: its own reeds and cattails, wonderFlora.js, and a little grass on the hummocks) // sea beaches: bare sand, the odd tuft at the back
const GRASS_HEIGHT = { meadow: 1.15, forest: 0.85, jungle: 1.0, mountain: 0.5, beach: 0.55 };
const DRY = [1.25, 1.05, 0.62];
/** how far the meadow's single blades go from the eye (m): meadowBlades.js */
export const BLADES = QUALITY === 'low' ? 12 : touch ? 18 : 24;
const FLOWER_DENSITY = { meadow: 0.55, forest: 0.08, jungle: 0.2, mountain: 0.18 };
const LEA_BLADE = [0.36, 0.46, 0.2]; // (the blades' own middling colour, which a tint is laid over)
const SPRING = [1.62, 1.8, 1.08]; // the blossom hills' grass: a light, fresh yellow-green (blossom.js)

export function createGrass(scene) {
  const T = natureTextures();
  const sw = [0, 0, 0, 0], tmp = [0, 0, 0];

  /** the great meadows' grass (greatMeadows.js): short and close on the hills, tall and fine on the plain of it. Its tint: the ground's own colour there */
  function leaGrass(x, z, r, s, out, jx) {
    const tr = trampled(x, z); if (!tr || jx > s.lea * 1.4 - 0.4) return 0;
    groundColor(s, x, z, tmp);
    const v = 0.9 + jx * 0.2, tall = r < s.wind * 1.5 - 0.25;
    for (let k = 0; k < 3; k++) out[k] = (tmp[k] / LEA_BLADE[k]) * v;
    out[1] = -out[1]; if (tall) out[0] = -out[0]; // (below 0: the shaders know it by that)
    const swell = Math.max(0, 1 - s.fir - s.daisy - s.fold - s.wind), short = swell * 0.44 + s.fir * 0.5 + s.daisy * 0.56 + s.fold * 0.34 + s.wind * 0.6;
    return -(tall ? 1.2 + 0.35 * r : short * (0.8 + r * 0.45)) * tr * (0.98 + 0.2 * vnoise(x * 0.09 + 13, z * 0.09 - 21));
  }

  const grass = nearAndFar(scene, {
    blades: BLADES, bladeGrid: touch ? 86 : 108,
    grid: touch ? 72 : 92, spacing: 0.8, geometry: crossedCards(3, 1.15), map: T.grass,
    sparse: (s) => (GRASS_DENSITY[biome(s)] || 0) < 0.2, // (a beach's odd tuft, a swamp's hummocks: kept whole, never thinned)
    place(x, z, r, s, out, jx) {
      if (s.h < 0.6) return 0;
      if (s.lea > 0.3) return leaGrass(x, z, r, s, out, jx);
      const b = biome(s), dens = GRASS_DENSITY[b] || 0;
      if (!dens) return 0;
      splat(s, sw, 0);
      if (b === 'beach' && s.h < 1.8) return 0; // nothing on the open sand
      if (s.bloom > 0.3) { if (r >= 0.97 * swardAt(x, z)) return 0; } // the blossom hills: long grass in massed patches only (blossom.js)
      else if (r >= dens * Math.max(sw[0], b === 'beach' ? 0.5 : 0)) return 0;
      if (b === 'jungle' && jx < 0.75 * Math.max(fernDrift(x, z), fernDrift(x, z, 37)) * (1 - wonderClear(x, z))) return 0; // the ferns' ground
      const tr = trampled(x, z);
      if (!tr) return 0;
      if (jx < autumnAt(x, z)) return 0; // autumn ground: the straw-gold field (below) grows here instead
      if (s.bloom > 0.3 && jx < pathHere(x, z) * 1.2) return 0; // the cherry avenue and the footpaths: trodden bare (blossom.js)
      if (jx < wonderClear(x, z) * 0.75) return 0; // short and thin round the great falls (wonders.js)
      const wa = winterAt(x, z);
      if (wa && jx < wa * 1.05) return 0; // under snow
      // tint toward the ground's own colour, plus sun-dried patches
      groundColor(s, x, z, tmp);
      const bl = s.bloom || 0; // the blossom hills (blossom.js): fresh spring green, never sun-dried
      const dry = ((b === 'meadow' ? meadowDry(x, z) * 0.42 : sstep(0.25, 0.6, vnoise(x * 0.035 + 7, z * 0.035 - 3)) * 0.2) + (b === 'beach' ? 0.5 : 0)) * (1 - bl);
      const v = 0.88 + jx * 0.24;
      for (let k = 0; k < 3; k++) out[k] = (0.45 + tmp[k] * 1.1 + (DRY[k] - 0.45 - tmp[k] * 1.1) * dry) * v;
      if (bl > 0.02) for (let k = 0; k < 3; k++) out[k] += (SPRING[k] * v - out[k]) * bl;
      let size = (GRASS_HEIGHT[b] || 0.7) * (0.75 + r * 0.55) * tr; // (the blossom hills: long grass, massed)
      // single blades near by (below 0 says so), everywhere but the odd tuft of a beach or a swamp
      if (dens < 0.2) return size;
      return -size * (0.98 + 0.26 * vnoise(x * 0.09 + 13, z * 0.09 - 21)); // (taller and lower in swaths a few metres wide)
    },
  }, { grid: touch ? 70 : 96, spacing: 1.6, width: 2.1, nearW: 1.15 }); // out to ~55 m on phones, ~75 m otherwise

  const flowers = createField(scene, {
    grid: touch ? 36 : 46, spacing: 1.8, geometry: crossedCards(2, 1.0), map: T.flowers,
    place(x, z, r, s, out) {
      if (s.h < 0.6) return 0;
      if (s.lea > 0.3) return 0; // (the great meadows have their own: leaFlowers.js)
      const b = biome(s), dens = (FLOWER_DENSITY[b] || 0) + (s.bloom || 0) * 0.9; // (the blossom hills: a carpet of them)
      if (!dens) return 0;
      if (trampled(x, z) < 1) return 0;
      if (s.bloom > 0.3 && pathHere(x, z) > 0.05) return 0; // (not on a path)
      splat(s, sw, 0);
      if (hash2(x * 3.1, z * 2.7) < Math.max(autumnAt(x, z), winterAt(x, z))) return 0; // no summer flowers in autumn or under snow
      const drift = sstep(0.35, 0.75, vnoise(x * 0.06 - 11, z * 0.06 + 5) * 0.5 + 0.5);
      if (s.bloom > 0.3) { if (r >= 0.9 * flowerPatch(x, z)) return 0; } // the blossom hills: in the drifts only, close-set (blossom.js)
      else if (r >= dens * sw[0] * (0.2 + drift * 1.5)) return 0;
      out[0] = out[1] = out[2] = 0.95;
      return 0.6 + r * 0.35;
    },
  });

  // reeds and rushes along the waterline, including the shallows
  const reeds = nearAndFar(scene, {
    grid: touch ? 44 : 56, spacing: 1.1, geometry: crossedCards(2, 0.9), map: T.reeds, stiff: 0.6, edge: 0.25,
    sparse: (s) => biome(s) === 'beach', // (a sea beach's odd clump: kept whole)
    place(x, z, r, s, out) {
      const b = biome(s);
      if (b === 'desert' || b === 'snow' || b === 'mountain' || s.fire > 0.1) return 0; // (nor by the burning ring's pools: volcano.js)
      if (b === 'sea') return 0; // open sea shallows stay clear
      const shore = sstep(-0.6, 0.2, s.h) * (1 - sstep(1.2, 2.2, s.h)); // band around the water's edge
      // reeds belong to rivers and lakes; sandy sea beaches only get the odd clump
      if (r >= shore * (b === 'beach' ? 0.015 : 0.75)) return 0;
      const wa = winterAt(x, z); // in winter, dry and pale
      out[0] = 0.95 + wa * 0.2; out[1] = 0.95; out[2] = 0.9 - wa * 0.25;
      // a sea beach's odd clump is dune grass in the sun and salt, pale grey-green and straw, not a riverbank's dark
      // rushes: on the bright sand the dark ones, in a palm's shade, read near black
      if (b === 'beach') { out[0] = 1.95; out[1] = 1.7; out[2] = 1.9; }
      return 1.5 + r * 0.9;
    },
  }, { grid: touch ? 50 : 64, spacing: 2.2, width: 1.6, cards: 2, nearW: 0.9 });

  /** the short straw of autumn ground at (x, z): its size (below 0, as the green grass above), its tint into out */
  function straw(x, z, r, s, out, jx) {
    const a = autumnAt(x, z);
    if (!a || jx >= a || s.h < 0.6) return 0;
    if (jx < pathAt(x, z) * 1.2) return 0; // a walk's path: trodden bare
    const b = biome(s), dens = GRASS_DENSITY[b] || 0;
    if (!dens || b === 'beach') return 0;
    splat(s, sw, 0);
    if (r >= dens * sw[0] * 0.96) return 0; // a little thinner than summer's, so the tufts and seed heads show
    const lit = litterAt(x, z);
    if (jx < lit * 0.85) return 0; // under the maples the grass gives way to a carpet of leaves
    const v = 0.85 + r * 0.3;
    out[0] = 1.05 * v; out[1] = 0.98 * v; out[2] = 0.9 * v;
    return -(GRASS_HEIGHT[b] || 0.7) * (0.7 + r * 0.5) * (0.98 + 0.26 * vnoise(x * 0.09 + 13, z * 0.09 - 21));
  }

  // the grass blade by blade round the eye: the same tufts as the cards', worked out by the same rules
  const single = createBlades(scene, {
    spacing: 0.8, reach: BLADES, part: PART, thatch: 34,
    levels: [[BLADES * 0.28, 96, 3], [BLADES * 0.64, 58, 2], [BLADES, 46, 1]], // (how far, blades to a tuft, pieces to a blade)
    cellAt(cx, cz, o) {
      const t = grass.at(cx, cz, 0.8), c = grass.rgb;
      let size = t.scale, turned = 1; // (autumn's straw stands where the green grass gives way to it: its tint's blue below 0 says so)
      if (!size && t.y > 0.6) { size = straw(t.lx, t.lz, t.r, t.s, c, t.jx); turned = -1; }
      if (!(size < 0)) { o.scale = 0; return; }
      o.scale = -size; o.r = c[0]; o.g = c[1]; o.b = c[2] * turned;
      o.x = t.x; o.z = t.z;
      const h = t.y, slope = (g) => Math.max(-1.2, Math.min(1.2, (g - h) * 2));
      o.y = h - 0.03; o.sx = slope(sample(t.lx + 0.5, t.lz).h); o.sz = slope(sample(t.lx, t.lz + 0.5).h);
    },
  });
  const cull = new Cull();

  const fields = [grass, flowers, reeds];
  // autumn grass: the same tufts in straw, gold and rust, only where the ground has turned (world.js AUTUMN).
  // Made the first time there is any autumn ground, so the rest of the time it costs nothing.
  let fall = null, light = null;
  function makeFall() {
    const { straw: map, leaves: lMap } = fallPictures();
    fall = nearAndFar(scene, {
      grid: touch ? 72 : 92, spacing: 0.8, geometry: crossedCards(3, 1.15), map,
      place: straw, blades: BLADES, bladeGrid: touch ? 86 : 108,
    }, { grid: touch ? 70 : 96, spacing: 1.6, width: 2.1, nearW: 1.15 });
    fields.push(fall);
    // silver grass (억새): gathered in drifts here and there among the straw grass (world.js reedDrift)
    const sMap = new THREE.CanvasTexture(silverGrass()); sMap.premultiplyAlpha = true;
    sMap.anisotropy = 4;
    const silver = nearAndFar(scene, {
      grid: touch ? 60 : 80, spacing: 1.3, geometry: crossedCards(3, 1.25), map: sMap, stiff: 0.8, // one field of it, near and far: nothing swaps in or shrinks as you walk
      place(x, z, r, s, out, jx) {
        const a = autumnAt(x, z);
        if (!a || s.h < 0.8 || s.riv) return 0;
        if (r >= a * reedDrift(x, z) * 0.95) return 0;
        const v = 0.9 + jx * 0.2;
        out[0] = 1.02 * v; out[1] = 0.98 * v; out[2] = 0.92 * v;
        return 1.35 + r * 0.75;
      },
    }, { grid: touch ? 60 : 80, spacing: 2.6, width: 2.2, nearW: 1.25 }); // out to ~80 m on phones, ~105 m otherwise
    fields.push(silver);
    // fallen maple leaves lying in drifts on the ground, thick under the trees (AUTUMN.litterAt)
    const litter = createField(scene, {
      grid: 96, spacing: 0.75, geometry: flatCard(1.5), map: lMap, stiff: 0, // out to 36 m on phones too (26 m left the far half of a walk bare; ~8% of a frame, against 6%)
      place(x, z, r, s, out, jx) {
        const a = autumnAt(x, z);
        if (!a || s.h < 0.8 || s.riv) return 0;
        const k = litterAt(x, z);
        if (r >= a * Math.min(1, k * 1.4)) return 0;
        const v = 0.85 + jx * 0.3, w = walkAt(x, z);
        if (w && w.w.kind === 'sequoia') { out[0] = v; out[1] = 0.6 * v; out[2] = 0.42 * v; } // rust needles, not red maple leaves
        else { out[0] = v; out[1] = v; out[2] = v; }
        return 1.0 + r * 0.5;
      },
    });
    fields.push(litter);
    autumnFields = [fall, silver, litter];
    if (light) for (const f of autumnFields) f.setLight(...light);
  }
  // ferns on the jungle floor (fern.glb: Poly Haven's Fern 02 made into one rosette of fronds by tools/fern.blend.py),
  // in drifts where the grass gives way to them; one instanced field (one draw). Made once there is jungle near and
  // the model is in; asleep elsewhere.
  let ferns = [], fernsAwake = false;
  function makeFerns() {
    const g = models.make('fern', { raw: true });
    if (!g) return false;
    let src = null; g.traverse((o) => { if (o.isMesh && !src) src = o; });
    if (!src) return false;
    const map = src.material.map;
    map.colorSpace = THREE.NoColorSpace; map.anisotropy = 4; map.needsUpdate = true; // (like the painted cards: read as it is)
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', src.geometry.attributes.position); geo.setAttribute('uv', src.geometry.attributes.uv);
    geo.setIndex(src.geometry.index);
    const f = createField(scene, {
      grid: touch ? 18 : 24, spacing: 2.6, geometry: geo, map, stiff: 0.45, meshH: true,
      place(x, z, r, s, out, jx) {
        if (s.h < 0.7 || s.riv) return 0;
        if (biome(s) !== 'jungle') return 0;
        if (trampled(x, z) < 1 || winterAt(x, z)) return 0;
        if (jx < wonderClear(x, z) * 1.1) return 0; // (the open ground round the great falls)
        const drift = Math.max(fernDrift(x, z), fernDrift(x, z, 37));
        if (r >= 0.95 * drift || onRuin(x, z)) return 0;
        // (its photo texture is far darker than the painted grass cards: lifted to sit with them)
        const v = 0.85 + jx * 0.3;
        out[0] = 1.75 * v; out[1] = 2.0 * v; out[2] = 1.45 * v;
        return 1.1 + r * 0.6; // jungle ferns: waist to head high
      },
    });
    if (light) f.setLight(...light);
    ferns.push(f); fields.push(f);
    return true;
  }
  // the blossom hills' wildflower carpet (blossom.js flowerPatch): blooms lying close over the drifts, so from above
  // they read as a carpet and not as the thin crosses of the upright flower cards. Made the first time the hills are
  // near; asleep elsewhere.
  let carpet = [], carpetAwake = false;
  function makeCarpet() {
    const im = flowerHeads(), map = new THREE.DataTexture(new Uint8Array(im.data.buffer), im.width, im.height);
    map.flipY = true; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter;
    map.anisotropy = 8; map.needsUpdate = true;
    const place = (lo) => (x, z, r, s, out, jx) => {
      if (!(s.bloom > 0.3) || s.h < 0.5 || s.riv) return 0;
      const p = flowerPatch(x, z);
      if (r >= 0.85 * p || pathHere(x, z) > 0.05) return 0;
      const v = 1.0 + jx * 0.15;
      out[0] = out[1] = out[2] = v;
      return lo + r * 0.4;
    };
    const near = createField(scene, { grid: touch ? 84 : 110, spacing: 0.6, geometry: flatCard(1.25), map, stiff: 0, meshH: true, place: place(0.9) });
    const far = createField(scene, { grid: touch ? 70 : 90, spacing: 1.3, geometry: flatCard(2.5), map, stiff: 0, meshH: true, inner: near.radius * 0.95, place: place(0.95) });
    for (const f of [near, far]) { if (light) f.setLight(...light); carpet.push(f); fields.push(f); }
  }
  /** is there jungle about (under you, or within ~40 m)? */
  function jungleNear(px, pz) {
    if (biome(sample(px, pz)) === 'jungle') return true;
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (biome(sample(px + Math.cos(a) * 40, pz + Math.sin(a) * 40)) === 'jungle') return true; }
    return false;
  }
  let autumnFields = [], awake = false, checkAt = 0;
  return {
    setLight(amb, sun, fire) { light = [amb, sun, fire]; single.setLight(amb, sun, fire); for (const f of fields) f.setLight(amb, sun, fire); },
    /** just before the picture is drawn: the eye's view, so that only the meadow grass in it is sent to be drawn */
    view(camera) {
      cull.look(camera);
      single.fill(cull.x, cull.z); single.show(cull); grass.show(cull);
      if (fall && awake) fall.show(cull);
    },
    /** a ride parts the grass this far round you (m; 0 = no ride): flattened under it, bent away beyond */
    part(r) { PART.value = r; },
    update(px, pz) {
      single.player(px, pz);
      // the autumn fields only wake near autumn ground (a walk, or the preview): asleep they cost nothing
      const now = performance.now();
      if (now > checkAt) {
        checkAt = now + 700; const Q = [px, pz]; if (LOOP.lap) [px, pz] = home(px, pz); awake = autumnNear(px, pz, 160); if (awake && !fall) makeFall(); for (const f of autumnFields) f.visible = awake;
        fernsAwake = jungleNear(px, pz); if (fernsAwake && !ferns.length) makeFerns(); for (const f of ferns) f.visible = fernsAwake;
        carpetAwake = blossomNear(px, pz) > 0; if (carpetAwake && !carpet.length) makeCarpet(); for (const f of carpet) f.visible = carpetAwake; [px, pz] = Q;
      }
      for (const f of fields) if ((awake || !autumnFields.includes(f)) && (fernsAwake || !ferns.includes(f)) && (carpetAwake || !carpet.includes(f))) f.update(px, pz);
    },
  };
}
