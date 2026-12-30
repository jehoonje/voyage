// What lives in the sea: the animals sculpted for it (seaModels.js), its fish (seaFish.js), a few scans of
// forbiddenlink/ocean-simulator, and the jellyfish made here.
//
//   · schools of reef fish (parrotfish, wrasse, angelfish, grouper) wheeling over the floor, scattering from a diver
//   · and more kinds: butterflyfish, Moorish idols and rock bream about the reefs, amberjack,
//     tuna and slow rings of barracuda in the open water, balls of sardines; an ocean sunfish on its own
//   · sharks — only in the sea's dangerous waters (zones.js, kind 'sea', Lv.6 like any hunting ground): hammerheads, and
//     great whites among them. They patrol, and come for anyone in the water there: circling in, a rush, a bite, off again
//     (a red mark rides over each, throbbing when it comes); three at most come at once, the others wait round about
//   · dolphins: out in the safe sea a pod comes to whoever is in it or on it, circling round them, and now and then
//     one leaps clear of the water in a burst of spray; one of them keeps close beside a swimmer and can be ridden
//     (dolphinRide.js). Other pods go by on their own rounds, leaping, seen from the shore too. Into the dangerous
//     waters they do not follow
//   · jellyfish drifting and pulsing, glowing (a sting, close to); eagle rays gliding over the sand; sea turtles;
//     a humpback whale now and then out in the deep, coming up to blow; octopus and squid; seahorses by the kelp and
//     corals; moray eels in the reefs; lobsters and hermit crabs on the floor; anglerfish in the deep dark, their
//     lures glowing; and cuttlefish, pufferfish, cowfish, sea slugs, sea cucumbers and nautilus about
//   · lobsters, hermit crabs and sea turtles come up onto the beach now and then, sit a while, and go back in
// None has a skeleton: seaSwim.js bends them as they go (a tail beat, flukes, wings, flippers, legs, arms, a jaw), each
// beating as fast as its pace asks and leaning into its turns. The harpoon (hunting.js) hits the same as the rifle does on land: sharks, rays, octopus, squid,
// morays, lobsters, crabs and anglerfish, for seafood (and a shark's tooth); dolphins, turtles, whales, seahorses
// and jellyfish are left alone.
import * as THREE from 'three';
import { sample, biome } from './world.js';
import { hash2 } from './noise.js';
import { zoneAt, zonesNear, noHunt } from './zones.js';
import { seaCell, FLORA_CELL, reefField, reefDepth } from './seaFlora.js';
import { nearestLand } from './dive.js';
import { fishMade, fishCrowd, fishLook, stroke, wantFish } from './seaFish.js';
import { swimMaterial, swimU, poise } from './seaSwim.js';

/** every animal: its body, length (m), how it swims (seaSwim.js: its style, how far the beat goes, what else moves), and for the harpoon its hit points, what it gives, XP */
export const SEA_SPECIES = {
  shark: { name: 'Hammerhead shark', model: 'shark', len: [3.8, 4.9], swim: 'lateral', amp: 0.085, speed: 2.2, hp: 6, predator: true, bite: 22, loot: { seafood: 2, sharkTooth: 1 }, xp: 90, thick: 0.13, look: { shine: 26, k: 6, pect: [0.012, 0.5] } },
  greatWhite: { name: 'Great white shark', model: 'greatWhite', len: [5.2, 6.4], swim: 'lateral', amp: 0.07, speed: 2.4, hp: 10, predator: true, bite: 30, loot: { seafood: 4, sharkTooth: 3 }, xp: 160, thick: 0.11, look: { shine: 26, k: 4.6, pect: [0.014, 0.5] } },
  dolphin: { name: 'Dolphin', model: 'dolphin', len: [2.3, 2.9], swim: 'vertical', amp: 0.085, speed: 4, safe: true, thick: 0.12, look: { shine: 70, gloss: 0x5a6a70, pect: [0.02, 0.5] } },
  ray: { name: 'Eagle ray', model: 'ray', len: [1.6, 2.3], swim: 'wing', amp: 0.2, speed: 1.1, hp: 3, loot: { seafood: 2 }, xp: 30, thick: 0.3, look: { shine: 22 } },
  turtle: { name: 'Sea turtle', model: 'turtle', len: [1.5, 1.9], swim: 'paddle', amp: 1.15, speed: 0.8, safe: true, ashore: 0.25, thick: 0.3, look: { shine: 18 } },
  whale: { name: 'Humpback whale', model: 'whale', len: [11, 14], swim: 'vertical', amp: 0.075, speed: 1.6, safe: true, thick: 0.12, look: { whale: true } },
  oceanSunfish: { name: 'Ocean sunfish', model: 'sunfish', len: [2.0, 2.8], swim: 'scull', amp: 0.16, speed: 0.45, safe: true, thick: 0.3 },
  octopus: { name: 'Octopus', model: 'octopus', len: [0.8, 1.1], swim: 'arms', amp: 0.05, speed: 0.4, floor: 0, hp: 2, loot: { seafood: 1 }, xp: 18, thick: 0.25, look: { shine: 30 } },
  squid: { name: 'Squid', model: 'squid', len: [0.45, 0.65], swim: 'jet', amp: 0.05, speed: 0.9, hp: 1, loot: { seafood: 1 }, xp: 12, thick: 0.15, look: { shine: 60, lift: 0.86 } },
  seahorse: { name: 'Seahorse', model: 'seahorse', len: [0.22, 0.3], swim: 'upright', amp: 0.05, speed: 0.1, safe: true, thick: 0.2 },
  moray: { name: 'Moray eel', model: 'moray', len: [1.2, 1.6], swim: 'eel', amp: 0.06, speed: 0.5, floor: 0.02, hp: 2, loot: { seafood: 1 }, xp: 20, thick: 0.08, look: { shine: 40 } },
  lobster: { name: 'Lobster', model: 'lobster', len: [0.55, 0.75], swim: 'walk', amp: 0.02, speed: 0.3, floor: 0, hp: 1, loot: { seafood: 1 }, xp: 10, ashore: 0.3, thick: 0.18, look: { shine: 34 } },
  hermitcrab: { name: 'Hermit crab', model: 'hermitcrab', len: [0.48, 0.6], swim: 'walk', amp: 0.02, speed: 0.3, floor: 0, hp: 1, loot: { seafood: 1 }, xp: 6, ashore: 0.45, thick: 0.35, look: { shine: 26 } },
  anglerfish: { name: 'Anglerfish', model: 'anglerfish', len: [0.7, 1.0], swim: 'lateral', amp: 0.06, speed: 0.35, floor: 0.6, hp: 1, loot: { seafood: 1 }, xp: 25, thick: 0.3, look: { pect: [0.045, 1.6], rod: true } },
  jellyfish: { name: 'Jellyfish', model: null, len: [0.4, 0.7], safe: true, thick: 0.4 },
  cuttlefish: { name: 'Cuttlefish', model: 'cuttlefish', len: [0.35, 0.5], swim: 'jet', amp: 0.04, speed: 0.5, safe: true, thick: 0.2, look: { shine: 40 } },
  pufferfish: { name: 'Pufferfish', model: 'pufferfish', len: [0.3, 0.4], swim: 'lateral', amp: 0.045, speed: 0.4, safe: true, thick: 0.35, look: { pect: [0.05, 2.3], puff: true, shine: 24 } },
  cowfish: { name: 'Cowfish', model: 'cowfish', len: [0.25, 0.35], swim: 'lateral', amp: 0.05, speed: 0.4, safe: true, thick: 0.3 },
  nudibranch: { name: 'Sea slug', model: 'nudibranch', len: [0.12, 0.16], swim: 'creep', amp: 0.02, speed: 0.03, floor: 0, safe: true, thick: 0.3 },
  seacucumber: { name: 'Sea cucumber', model: 'seacucumber', len: [0.3, 0.4], swim: 'creep', amp: 0.01, speed: 0.02, floor: 0, safe: true, thick: 0.3 },
  nautilus: { name: 'Nautilus', model: 'nautilus', len: [0.22, 0.3], swim: 'still', amp: 0, speed: 0.3, safe: true, thick: 0.4 },
};
/** the school fish: length (m) */
export const SCHOOL_FISH = { parrotfish: 0.5, wrasse: 0.36, angelfish: 0.3, grouper: 0.65,
  butterflyfish: 0.26, moorishIdol: 0.32, rockbream: 0.52, amberjack: 0.95, barracuda: 1.3, sardine: 0.24, tuna: 2.1 };
export const FISH_NAMES = { parrotfish: 'Parrotfish', wrasse: 'Wrasse', angelfish: 'Angelfish', grouper: 'Grouper',
  butterflyfish: 'Butterflyfish', moorishIdol: 'Moorish idol', rockbream: 'Rock bream', amberjack: 'Amberjack', barracuda: 'Barracuda', sardine: 'Sardine', tuna: 'Bluefin tuna' };
const REEF_FOUR = ['parrotfish', 'wrasse', 'angelfish', 'grouper'];
/** how each of the others keeps its school. n: how many; orbit: how wide it goes round (m), at lead m/s; mid: in the open water, not
 *  over the floor; close/sight: how near one another (m); low/top: how fast (m/s); swim: how it strokes (seaFish.js stroke; amp: how far, k: waves down its body).
 *  ball: no school that steers but one turning mass: R across, its fish going round it at v m/s (ring: with an empty middle) */
const WAY = {
  butterflyfish: { n: [3, 6], orbit: [2, 4], reef: true, close: 0.8, top: 1.4, swim: { amp: 0.055, k: 4, still: 0.25 } },
  moorishIdol: { n: [4, 8], orbit: [3, 6], reef: true, close: 0.9, top: 1.6, swim: { amp: 0.05, k: 3.6, still: 0.22 } },
  rockbream: { n: [5, 9], orbit: [3, 7], reef: true, close: 1.2, top: 1.8, swim: { amp: 0.06, k: 4.4 } },
  amberjack: { n: [9, 18], orbit: [9, 15], mid: true, lead: 2.6, close: 1.8, sight: 5, low: 1.5, top: 3.8, swim: { amp: 0.075, k: 5.4, still: 0.6 } },
  tuna: { n: [5, 9], orbit: [18, 28], mid: true, lead: 4.4, close: 3.4, sight: 9, low: 2.8, top: 5.6, swim: { amp: 0.06, k: 3.8, still: 0.75, pulse: 0.9 } },
  sardine: { n: [70, 110], ball: true, R: [1.9, 2.8], v: 1.5, mid: true, swim: { amp: 0.085, k: 6, pulse: 3.1 } },
  barracuda: { n: [10, 18], ball: true, ring: true, R: [3.6, 5.6], v: 0.9, mid: true, swim: { amp: 0.06, k: 7.5, pulse: 1.1 } },
};
const PLAIN = { n: [12, 30], orbit: [4, 11], swim: { amp: 0.065, k: 5 } };

const LIFE_CELL = 48, REACH = 105, GONE_MS = 8 * 60 * 1000;
/** the sharks of one dangerous water, and how they come: atOnce: so many at a time, the rest keep off, going round */
export const SHARK = { kinds: ['shark', 'shark', 'greatWhite', 'shark', 'shark', 'greatWhite', 'shark'], atOnce: 3, sight: 60, charge: 6.2, back: 4.5 };
/** near enough to bite: its nose reaches you (it is measured from its middle) */
export const biteReach = (len) => Math.max(2.2, len * 0.5 + 0.8);
export const POD = { n: 7, after: 4, ring: [6, 9], wide: [11, 17] };
/** pods on rounds of their own: one to a square of GRID m now and then, the same for every player */
export const ROUNDS = { grid: 420, share: 0.62, see: 200, n: [3, 5], R: [34, 60], v: 4.6 };
const MARK_M = 60;

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const depthAt = (x, z) => { const s = sample(x, z); return biome(s) === 'sea' ? -s.h : -1; };
const floorY = (x, z) => sample(x, z).h;

/** what a 48 m cell of the sea holds (the same for every player): [{ kind, slot, x, z }] — schools: { school: fish }
 *  (worked out once a cell: kept) */
const cellCache = new Map();
export function lifeCell(i, j) {
  const key = i + ',' + j;
  let c = cellCache.get(key);
  if (!c) { if (cellCache.size > 1500) cellCache.clear(); c = workOutCell(i, j); cellCache.set(key, c); }
  return c;
}
function workOutCell(i, j) {
  const x = (i + 0.5) * LIFE_CELL, z = (j + 0.5) * LIFE_CELL, d = depthAt(x, z);
  const out = [];
  if (d < 0.8) return out;
  const r = (k) => hash2(i * 733 + k * 7919, j * 911 - k * 104723);
  const at = (k) => [x + (r(k * 2 + 50) - 0.5) * LIFE_CELL, z + (r(k * 2 + 51) - 0.5) * LIFE_CELL];
  let slot = 0;
  const put = (kind, k, extra) => { const [px, pz] = at(k); if (depthAt(px, pz) > 0.5) out.push({ kind, slot: slot++, x: px, z: pz, ...extra }); };
  // near the floor everywhere it is shallow enough: crabs and lobsters (the shore's are the ones that come up onto it)
  if (d < 9) { const n = Math.floor(r(1) * 4); for (let k = 0; k < n; k++) put(r(k + 10) < 0.6 ? 'hermitcrab' : 'lobster', k + 10); }
  if (d > 2 && d < 18 && r(2) < 0.55) put('school', 20, { school: REEF_FOUR[Math.floor(r(3) * 4)] });
  if (d > 5 && d < 22 && r(4) < 0.4) put('school', 21, { school: REEF_FOUR[Math.floor(r(5) * 4)] });
  if (d > 3 && r(6) < 0.18) put('turtle', 22);
  if (d > 4 && r(7) < 0.2) put('ray', 23);
  if (d > 3 && d < 25 && r(8) < 0.22) put('octopus', 24);
  if (d > 4 && r(9) < 0.25) { const n = 2 + Math.floor(r(30) * 3); for (let k = 0; k < n; k++) put('squid', 31 + k); }
  if (d > 6 && r(11) < 0.22) { const n = 1 + Math.floor(r(40) * 3); for (let k = 0; k < n; k++) put('jellyfish', 41 + k); }
  if (d > 16 && r(12) < 0.55) { const n = 1 + Math.floor(r(13) * 2); for (let k = 0; k < n; k++) put('anglerfish', 50 + k); }
  if (d > 16 && r(14) < 0.3) put('nautilus', 53);
  // the reefs and kelp in and about this cell: seahorses, morays, and the reef's small fry
  const fi = Math.floor(x / FLORA_CELL), fj = Math.floor(z / FLORA_CELL), fc = seaCell(fi, fj);
  if (fc.kind === 'reef' || fc.kind === 'kelp' || fc.kind === 'meadow') {
    const n = 1 + Math.floor(r(15) * 3); for (let k = 0; k < n; k++) put('seahorse', 60 + k);
  }
  if (fc.kind === 'reef') {
    if (r(16) < 0.7) put('moray', 64);
    for (const [kind, k] of [['cuttlefish', 65], ['pufferfish', 66], ['cowfish', 67], ['nudibranch', 68], ['seacucumber', 69]]) if (r(k) < 0.45) put(kind, k);
  } else if (d > 1 && d < 12) { if (r(70) < 0.25) put('seacucumber', 70); if (r(71) < 0.2) put('nudibranch', 71); }
  // the made kinds, after all the others (so what was in a cell before is still there, just as it was)
  if (d > 2.5 && d < 18 && r(80) < (fc.kind === 'reef' ? 0.8 : 0.26)) put('school', 80, { school: ['butterflyfish', 'moorishIdol', 'rockbream'][Math.floor(r(81) * 3)] });
  if (d > 6 && r(82) < 0.2) put('school', 82, { school: r(83) < 0.6 ? 'amberjack' : 'barracuda' });
  if (d > 7 && r(84) < 0.11) put('school', 84, { school: 'sardine' });
  if (d > 13 && r(86) < 0.13) put('school', 86, { school: 'tuna' });
  if (d > 9 && r(88) < 0.05) put('oceanSunfish', 88);
  return out;
}

/** the pod that has its round in square (i, j) of the sea, or null: { key, x, z, R, n, dir }: open, deep water all along it, no dangerous one near */
const roundCache = new Map();
export function podRound(i, j) {
  const key = i + ',' + j; let p = roundCache.get(key);
  if (p !== undefined) return p;
  if (roundCache.size > 400) roundCache.clear();
  p = null;
  const r = (k) => hash2(i * 389 + k * 5003, j * 647 - k * 3571), G = ROUNDS.grid;
  if (r(1) < ROUNDS.share) for (let t = 0; t < 5 && !p; t++) {
    const x = (i + 0.2 + 0.6 * r(10 + t)) * G, z = (j + 0.2 + 0.6 * r(20 + t)) * G, R = ROUNDS.R[0] + r(30 + t) * (ROUNDS.R[1] - ROUNDS.R[0]);
    let ok = depthAt(x, z) > 5;
    for (let k = 0; k < 12 && ok; k++) ok = depthAt(x + Math.cos(k * 0.5236) * (R + 6), z + Math.sin(k * 0.5236) * (R + 6)) > 3.2;
    if (ok && !zonesNear(x, z, R + 40).some((q) => q.kind === 'sea')) p = { key: 'round:' + key, x, z, R, n: ROUNDS.n[0] + Math.floor(r(2) * (ROUNDS.n[1] - ROUNDS.n[0] + 1)), dir: r(3) < 0.5 ? 1 : -1 };
  }
  roundCache.set(key, p); return p;
}

/* ---------- made here: the jellyfish, and the anglerfish's lure ---------- */
/** a moon jelly one unit across: a bell with a scalloped edge, four frilled arms under it, fine tentacles round its rim.
 *  part: 0 the bell, 1 an arm, 2 a tentacle; uv: (round it 0..1, from the crown or the root out 0..1) */
function jellyGeometry() {
  const pos = [], uv = [], part = [], idx = [], TAU = Math.PI * 2, v = (x, y, z, a, s, k) => { pos.push(x, y, z); uv.push(a, s); part.push(k); return part.length - 1; };
  const N = 24, M = 9, rim = (a) => 1 + 0.014 * Math.cos(a * 8), rows = [];
  for (let j = 0; j <= M; j++) { const s = j / M, g = s * 1.66, row = []; for (let i = 0; i <= N; i++) { const a = i / N * TAU, r = 0.5 * Math.sin(Math.min(g, Math.PI / 2)) * (g > Math.PI / 2 ? 0.985 : 1) * (1 + (rim(a) - 1) * s * s); row.push(v(Math.cos(a) * r, 0.34 * Math.cos(g), Math.sin(a) * r, i / N, s, 0)); } rows.push(row); }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i], d = rows[j + 1][i + 1]; if (j) idx.push(a, b, c); idx.push(b, d, c); }
  const strip = (n, at) => { let last = null; for (let j = 0; j <= n; j++) { const e = at(j / n, j); if (last) idx.push(last[0], last[1], e[0], last[1], e[1], e[0]); last = e; } };
  for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.4, c = Math.cos(a), q = Math.sin(a); strip(11, (s, j) => { const r = 0.05 + 0.05 * s, w = 0.085 * (1 - s * 0.75) + 0.02, f = (j & 1 ? 1 : -1) * 0.05 * (1 - s * 0.6), y = 0.16 - s * 0.95; return [v(c * r - q * f, y, q * r + c * f, k / 4, s, 1), v(c * (r + w) + q * f, y - 0.02, q * (r + w) - c * f, k / 4 + 0.1, s, 1)]; }); }
  for (let k = 0; k < 18; k++) { const a = k / 18 * TAU, c = Math.cos(a), q = Math.sin(a), len = 0.75 + (k * 7 % 5) * 0.16, w = 0.009; strip(7, (s) => { const y = -0.02 - s * len, t = w * (1 - s * 0.7); return [v(c * 0.475 - q * t, y, q * 0.475 + c * t, a / TAU, s, 2), v(c * 0.475 + q * t, y, q * 0.475 - c * t, a / TAU, s, 2)]; }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** how far a jellyfish's bell is drawn in at moment m (beats): in quickly, out again slowly */
export const jellyPulse = (m) => { const f = m - Math.floor(m); return f < 0.3 ? sstep(0, 0.3, f) : 1 - sstep(0.3, 1, f); };
function jellyMaterial() {
  const u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uGlow: { value: 0 } }]);
  return new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    vertexShader: /* glsl */ `
      #include <common>
      #include <fog_pars_vertex>
      uniform float uT; attribute float part, aBeat; varying vec3 vC; varying vec2 vU; varying float vRim, vPart;
      float draw(float m) { float f = fract(m); return f < .3 ? smoothstep(0., .3, f) : 1. - smoothstep(.3, 1., f); }
      void main(){
        vec3 p = position, n0 = normal; float s = uv.y, a = uv.x * 6.2831853;
        if (part < .5) { // the bell: its rim draws in first, the crown a moment after; what it pushes out lifts it
          float c = draw(aBeat - (1. - s) * .12); p.xz *= 1. - .3 * c * s * s; p.y = p.y * (1. + .16 * c) - .09 * c * s * s * s; n0.y -= .5 * c * s; }
        else { // the rest hangs from it and streams after it
          float k = part < 1.5 ? .12 : .3, c = draw(aBeat - .08 - s * .45), l = part < 1.5 ? .5 : 1.;
          p.xz *= 1. - k * c * (1. - s * .5); p.y += .05 * c - s * .08 * draw(aBeat - .3 - s * .3);
          float q = uT * 1.1 + a * 1. - s * 4.2; p.x += sin(q) * .16 * s * s * l + sin(uT * .5 + s * 2.) * .14 * s; p.z += cos(q * .87 + a) * .16 * s * s * l + cos(uT * .41 + s * 2.4) * .12 * s; }
        vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.);
        vec4 mvPosition = viewMatrix * wp;
        vec3 n = normalize(normalMatrix * mat3(instanceMatrix) * n0);
        vRim = 1. - abs(dot(n, normalize(-mvPosition.xyz)));
        vC = instanceColor; vU = uv; vPart = part;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      uniform float uGlow;
      varying vec3 vC; varying vec2 vU; varying float vRim, vPart;
      void main(){
        float a, k, rim = pow(max(vRim, 0.), 2.); vec3 c = vC;
        if (vPart < .5) {
          float r = vU.y, an = vU.x * 6.2831853;
          // the four rings of its middle, the fine canals running out from them, the thick bright edge
          float leaf = abs(cos(an * 2.)), d = abs(r - .2 - .13 * leaf); float ring = smoothstep(.055, .02, d) * smoothstep(.1, .35, leaf) * step(r, .45);
          float canal = pow(abs(cos(an * 12.)), 24.) * smoothstep(.3, .42, r) * .5, edge = smoothstep(.9, .99, r);
          a = .2 + .5 * rim + .1 * r + ring * .45 + canal * .22 + edge * .35; k = .62 + 1.1 * rim + ring * .5 + canal * .4 + edge * .5; c = mix(c, c * vec3(1.15, .8, 1.05), ring);
        } else if (vPart < 1.5) { a = .5 * (1. - vU.y * .75) + .15 * rim; k = 1.05; } else { a = .5 * (1. - vU.y * .8); k = 1.25; }
        gl_FragColor = vec4(c * k * (1. + uGlow * 1.6), min(a * (1. + uGlow * .4), 1.)); // (by night they glow: bioluminescence)
        #include <fog_fragment>
      }`,
  });
}
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,230,1)'); g.addColorStop(0.25, 'rgba(220,255,170,.55)'); g.addColorStop(1, 'rgba(160,255,140,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const LURE = [-0.468, 0.452, 0];
/** the light at the end of an anglerfish's rod */
function lure(tex) {
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), new THREE.MeshBasicMaterial({ color: 0xeaffb0, fog: false })), halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xd8ffb0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  halo.scale.setScalar(0.5); return { bulb, halo };
}

/* the marks over them (as on land): red over a shark, throbbing when it comes; white over what the harpoon may take */
const markTex = (fill) => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  c.beginPath(); c.moveTo(10, 14); c.lineTo(54, 14); c.lineTo(32, 52); c.closePath();
  c.lineJoin = 'round'; c.lineWidth = 7; c.strokeStyle = 'rgba(10,10,10,.85)'; c.stroke();
  c.fillStyle = fill; c.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false });
};

/**
 * scene; models: createSeaModels(); ocean: createOcean() (the waves' heights, the spray).
 */
export function createSeaLife(scene, models, ocean) {
  const group = new THREE.Group(); group.name = 'seaLife';
  scene.add(group);
  const list = []; // the animals about now (not the school fish)
  const live = new Map(); // 'i,j:slot' → animal (spawned from a cell)
  const gone = new Map(); // 'i,j:slot' → back after (a hunted one's place stays empty a while)
  const marks = { predator: markTex('#ff4a2e'), prey: markTex('#ffffff') };
  const lureTex = glowTexture();
  const jellyMat = jellyMaterial();
  const jellies = new THREE.InstancedMesh(jellyGeometry(), jellyMat, 80);
  jellies.count = 0; jellies.frustumCulled = false; jellies.renderOrder = 4;
  jellies.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(80 * 3), 3);
  const jellyBeat = new THREE.InstancedBufferAttribute(new Float32Array(80), 1); jellies.geometry.setAttribute('aBeat', jellyBeat);
  group.add(jellies);
  const dummy = new THREE.Object3D(), tmpC = new THREE.Color(), v1 = new THREE.Vector3(), ray = new THREE.Ray();
  const JELLY_COLS = [0x8fd8ff, 0xff9fd8, 0xc8a8ff, 0xa8ffe0, 0xffc890];

  /* ---------- school fish: one instanced mesh per kind ---------- */
  const crowds = {}; // kind → its crowd: near fish finer than those a way off
  function crowdOf(kind) {
    if (crowds[kind]) return crowds[kind];
    const b = fishMade(kind); if (!b) return null; // (still on its way)
    const w = WAY[kind] || PLAIN, c = fishCrowd(b, kind === 'sardine' ? [18, 90, 400] : [14, 48, w === PLAIN ? 240 : 90], w.swim.amp, w.swim.k); group.add(...c.levels); return (crowds[kind] = c);
  }
  const schools = [];

  /* ---------- one animal ---------- */
  function body(kind, len) {
    const sp = SEA_SPECIES[kind];
    const holder = new THREE.Group();
    holder.rotation.order = 'YZX';
    const b = kind === 'oceanSunfish' ? fishMade(sp.model) : models.get(sp.model); if (!b) return null;
    const u = swimU(sp.amp ?? 0.03), I = b.info || {}, look = { ...sp.look, rig: !!b.lods, ...(I.jaw ? { jaw: I.jaw, hinge: I.hinge } : {}), front: I.front, rear: I.rear, root: I.root }; let main = null, glow = null;
    if (kind === 'oceanSunfish') Object.assign(look, fishLook(b), sp.look, { fins: true });
    for (const p of b.parts) {
      const mats = (Array.isArray(p.material) ? p.material : [p.material]).map((m) => swimMaterial(m, sp.swim, u, false, look));
      const m = new THREE.Mesh(p.geometry, mats.length > 1 ? mats : mats[0]); m.castShadow = m.receiveShadow = false; holder.add(m); main = main || m;
    }
    if (kind === 'anglerfish') { glow = lure(lureTex); holder.add(glow.bulb, glow.halo); }
    holder.scale.setScalar(len);
    group.add(holder);
    return { holder, u, box: b.box, glow, main, lods: b.lods || null, level: 0 };
  }

  function make(kind, x, y, z, extra = {}) {
    const sp = SEA_SPECIES[kind];
    const len = sp.len[0] + Math.random() * (sp.len[1] - sp.len[0]);
    if (kind === 'jellyfish') {
      const a = { kind, sp, x, y, z, len, yaw: 0, pitch: 0, speed: 0, hp: 1, dead: false, seed: Math.random() * 100, jelly: true, col: JELLY_COLS[Math.floor(Math.random() * JELLY_COLS.length)], vy: 0, ...extra };
      list.push(a); return a;
    }
    const b = body(kind, len);
    if (!b) return null;
    const a = { kind, sp, x, y, z, len, yaw: Math.random() * Math.PI * 2, pitch: 0, roll: 0, speed: 0, hp: sp.hp || 1, dead: false, butchered: false, deadT: 0,
      seed: Math.random() * 100, t: Math.random() * 5, state: 'roam', home: { x, z }, ...b, mark: null, ...extra };
    if (!sp.safe) {
      a.mark = new THREE.Sprite(marks[sp.predator ? 'predator' : 'prey'].clone()); a.mark.renderOrder = 20; a.mark.visible = false;
      group.add(a.mark);
    }
    list.push(a);
    return a;
  }
  function drop(a) {
    const i = list.indexOf(a); if (i >= 0) list.splice(i, 1);
    if (a.holder) { group.remove(a.holder); a.holder.traverse((o) => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) m.dispose(); } }); }
    if (a.mark) { group.remove(a.mark); a.mark.material.dispose(); }
    if (a.key) live.delete(a.key);
  }

  /* ---------- who is about: the cells round you, the sharks of a dangerous water, a pod, now and then a whale ---------- */
  function scan(px, pz) {
    const now = Date.now(), at = performance.now();
    const ci = Math.floor(px / LIFE_CELL), cj = Math.floor(pz / LIFE_CELL), R = Math.ceil(REACH / LIFE_CELL);
    const want = new Set();
    for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
      if (Math.hypot((i + 0.5) * LIFE_CELL - px, (j + 0.5) * LIFE_CELL - pz) > REACH + LIFE_CELL * 0.7) continue;
      for (const e of lifeCell(i, j)) {
        const key = `${i},${j}:${e.slot}`;
        want.add(key);
        if (live.has(key) || (gone.get(key) || 0) > now) continue;
        const d = depthAt(e.x, e.z);
        if (e.kind === 'school') { if (crowdOf(e.school)) live.set(key, spawnSchool(key, e)); continue; }
        const sp = SEA_SPECIES[e.kind];
        const y = sp.floor !== undefined ? -d + 0.05 : e.kind === 'anglerfish' ? -d + 0.6 : e.kind === 'jellyfish' ? -Math.min(d - 1, 2 + hash2(i * 5 + e.slot, j) * 8) : -Math.min(d - 0.8, 1.5 + hash2(i + e.slot * 3, j * 7) * Math.max(0.5, d - 2.5));
        const a = make(e.kind, e.x, y, e.z, { key, cellD: d });
        if (a) live.set(key, a);
      }
    }
    // out of reach: gone (a carcass waits a while to be dressed)
    for (const [key, a] of live) {
      if (want.has(key)) continue;
      if (a.members) { const i = schools.indexOf(a); if (i >= 0) schools.splice(i, 1); live.delete(key); continue; }
      if (a.dead && !a.butchered && at - a.deadAt < 90000) continue;
      if (a.state === 'ashore' || a.state === 'toShore') continue; // (out on the beach: back in its own time)
      if (a.sp && a.sp.predator && a.zone) continue; // (a dangerous water's sharks: theirs is the reach of their water, below)
      drop(a);
    }
    // the sharks of a dangerous water you are near
    for (const zn of zonesNear(px, pz, 110)) {
      if (zn.kind !== 'sea') continue;
      for (let k = 0; k < SHARK.kinds.length; k++) {
        const key = `shark:${zn.key}:${k}`;
        if (live.has(key) || (gone.get(key) || 0) > now) continue;
        const a0 = k * 2.4, rr = zn.r * (0.2 + 0.09 * k);
        const x = zn.x + Math.cos(a0) * rr, z = zn.z + Math.sin(a0) * rr, d = depthAt(x, z);
        if (d < 3) continue;
        const a = make(SHARK.kinds[k], x, -Math.min(d - 1.4, 2.4 + (k * 2.3) % 6), z, { key, zone: zn, ring: rr, ang: a0, way: k & 1 ? -1 : 1 });
        if (a) live.set(key, a);
      }
    }
    for (const a of list.slice()) if (a.sp.predator && a.zone && (!a.dead || at - a.deadAt > 90000) && Math.hypot(a.x - px, a.z - pz) > a.zone.r + 220) drop(a);
  }

  /** going fast: only let go of what is out of reach */
  function leaveBehind(px, pz) {
    for (const [key, a] of live) {
      if (a.zone || Math.hypot(a.x - px, a.z - pz) < REACH + 60) continue;
      if (a.members) { const i = schools.indexOf(a); if (i >= 0) schools.splice(i, 1); live.delete(key); } else drop(a);
    }
  }

  /* ---------- school fish: boids (after the classic flocking rules, and oryn-dev's and the simulator's fish) ----------
   * Every fish steers for itself: away from those too close (separation), the way its neighbours go (alignment),
   * toward the middle of them (cohesion), and after the school's leader, which circles the heart of the nearest reef.
   * A swimmer, a diver or a boat close by scatters them; once it has gone they gather again. A fish banks into its
   * turns and tips its nose up and down as it climbs and dives. */
  const BOID = { sight: 3, close: 1.15, sep: 4, ali: 0.9, coh: 0.3, lead: 0.35, top: 2.1, low: 0.55, flee: 5.5, bolt: 4.6 };
  function spawnSchool(key, e) {
    const w = WAY[e.school] || PLAIN, n = w.n[0] + Math.floor(hash2(e.x | 0, e.z | 0) * (w.n[1] - w.n[0])), span = (q) => q[0] + Math.random() * (q[1] - q[0]);
    if (w.mid) return spawnOpen(key, e, w, n, span);
    // home: the richest reef within reach of where the school was put
    let hx = e.x, hz = e.z, best = -1;
    for (let k = 0; k < 12; k++) {
      const a = k * 2.4, r = 3 + k * 2.6, x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r, d = depthAt(x, z);
      if (d < 2.5) continue;
      const v = reefField(x, z) * reefDepth(d) + 0.01;
      if (v > best) { best = v; hx = x; hz = z; }
    }
    const d = depthAt(hx, hz), y0 = -Math.min(d - 1.2, 1.5 + Math.random() * Math.max(0.5, Math.min(6, d - 3)));
    const s = { key, kind: e.school, len: SCHOOL_FISH[e.school], home: { x: hx, z: hz }, w, orbit: span(w.orbit), ang: Math.random() * 6.28, dir: Math.random() < 0.5 ? 1 : -1,
      lead: { x: hx, y: y0, z: hz }, t: Math.random() * 9, scare: 0, members: [] };
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28, r = Math.random() * 2;
      s.members.push({ x: hx + Math.cos(a) * r, y: y0 + (Math.random() - 0.5), z: hz + Math.sin(a) * r, vx: Math.cos(a) * 0.5, vy: 0, vz: Math.sin(a) * 0.5,
        yaw: a, pitch: 0, roll: 0, sc: 0.8 + Math.random() * 0.4 });
    }
    // where the school is as a whole (the scan's reach and the marks go by it)
    s.spread = 4; s.x = hx; s.z = hz; s.y = y0;
    schools.push(s);
    return s;
  }
  /** one of the open water: about a spot with room all round it; a ball turning on itself, or a school on a wide round */
  function spawnOpen(key, e, w, n, span) {
    let hx = e.x, hz = e.z, best = -1;
    for (let k = 0; k < 10; k++) { const a = k * 2.4, r = k * 4, x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r, m = Math.min(depthAt(x, z), depthAt(x + 14, z), depthAt(x - 14, z), depthAt(x, z + 14), depthAt(x, z - 14)); if (m > best) { best = m; hx = x; hz = z; } }
    const y0 = -Math.max(2.4, Math.min(11, depthAt(hx, hz) * (0.3 + Math.random() * 0.25))), R = w.ball ? span(w.R) : 0;
    const s = { key, kind: e.school, w, len: SCHOOL_FISH[e.school], home: { x: hx, z: hz }, orbit: w.ball ? 3 + Math.random() * 4 : span(w.orbit), y0, R, ang: Math.random() * 6.28, dir: Math.random() < 0.5 ? 1 : -1,
      lead: { x: hx, y: y0, z: hz }, t: Math.random() * 9, scare: 0, members: [], spread: R + 3, x: hx, y: y0, z: hz };
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28, q = w.ring ? 0.72 + Math.random() * 0.28 : 0.3 + 0.7 * Math.sqrt(Math.random()), h = (Math.random() * 2 - 1) * (w.ring ? 0.35 : Math.sqrt(1 - q * q * 0.85) * 0.75);
      s.members.push({ a, q, h, ph: Math.random() * 6.28, ox: 0, oy: 0, oz: 0, x: hx + Math.cos(a) * (R || 2) * q, y: y0, z: hz + Math.sin(a) * (R || 2) * q, vx: Math.cos(a), vy: 0, vz: Math.sin(a), yaw: a, pitch: 0, roll: 0, sc: 0.85 + Math.random() * 0.3 });
    }
    schools.push(s); return s;
  }
  /** a ball (or a slow ring) of fish: each goes round the middle of it at the same pace, so the inner ones turn quicker; whoever comes
   *  close opens a hollow in it, which closes again behind him */
  function ballStep(s, dt, px, py, pz) {
    const w = s.w; s.t += dt; s.ang += dt * s.dir * 0.35 / s.orbit;
    const cx = s.x = s.home.x + Math.cos(s.ang) * s.orbit, cz = s.z = s.home.z + Math.sin(s.ang) * s.orbit;
    if (s.fl === undefined || (s.flT = (s.flT || 0) - dt) <= 0) { s.flT = 0.5; s.fl = Math.max(floorY(cx, cz), floorY(cx + s.R, cz), floorY(cx - s.R, cz), floorY(cx, cz + s.R), floorY(cx, cz - s.R)); }
    const cy = s.y = Math.max(s.fl + s.R * 0.8 + 0.5, Math.min(-1.1 - s.R * 0.8, s.y0 + Math.sin(s.t * 0.21) * 1.2)), near = Math.hypot(cx - px, cy - py, cz - pz) < s.R + BOID.flee + 2;
    const breath = 1 + Math.sin(s.t * 0.6) * 0.1, k1 = Math.min(1, dt * 5), k2 = Math.min(1, dt * 0.9), k3 = Math.min(1, dt * 6); let scared = false;
    for (const m of s.members) {
      const r = m.q * s.R * breath; m.a += s.dir * w.v * (1 + s.scare * 0.5) / Math.max(0.7, r) * dt;
      let x = cx + Math.cos(m.a) * r, z = cz + Math.sin(m.a) * r, y = cy + m.h * s.R + Math.sin(m.a * 2 + m.ph + s.t * 0.7) * 0.16 * s.R * (w.ring ? 0.5 : 1), wx = 0, wy = 0, wz = 0;
      if (near) { const ex = x - px, ey = y - py, ez = z - pz, d = Math.hypot(ex, ey, ez) || 1; if (d < BOID.flee * 0.8) { const f = (BOID.flee * 0.8 - d) / d; wx = ex * f; wy = ey * f * 0.6; wz = ez * f; scared = true; } }
      const k = wx || wz ? k1 : k2; m.ox += (wx - m.ox) * k; m.oy += (wy - m.oy) * k; m.oz += (wz - m.oz) * k;
      x += m.ox; y = Math.min(-0.5, y + m.oy); z += m.oz;
      if (dt > 0) { m.vx += ((x - m.x) / dt - m.vx) * k3; m.vy += ((y - m.y) / dt - m.vy) * k3; m.vz += ((z - m.z) / dt - m.vz) * k3; }
      m.x = x; m.y = y; m.z = z; m.yaw = Math.atan2(m.vx, m.vz); m.pitch = Math.atan2(m.vy, Math.hypot(m.vx, m.vz) + 0.3); m.roll = -s.dir * (w.ring ? 0.12 : 0.3);
      if (s.seen !== false) stroke(m, dt, Math.hypot(m.vx, m.vy, m.vz), -s.dir * w.v / Math.max(0.7, r), s.len * m.sc, s.scare > 1.4 ? 1 : 0, w.swim);
    }
    s.scare = scared ? 2 : Math.max(0, s.scare - dt);
  }
  let tick = 0;
  function schoolStep(s, dt, px, py, pz) {
    if (s.w.ball) { ballStep(s, dt, px, py, pz); return; }
    s.t += dt;
    const W = s.w, sight = W.sight || BOID.sight, close = W.close || BOID.close, low = W.low || BOID.low;
    // the leader goes round the reef's heart, rising and falling a little; slower while the school is scattered
    s.ang += dt * s.dir * (s.scare > 0 ? 0.3 : 1) * (W.lead || 0.95) / s.orbit;
    const lx = s.home.x + Math.cos(s.ang) * s.orbit, lz = s.home.z + Math.sin(s.ang) * s.orbit, fl = floorY(lx, lz);
    s.lead.x = lx; s.lead.z = lz; s.lead.y = Math.min(-1, Math.max(fl + 1.4, W.mid ? s.y0 + Math.sin(s.t * 0.17) * 1.6 : fl + 2.2 + Math.sin(s.t * 0.27) * 1.1));
    const M = s.members, n = M.length;
    let cx = 0, cy = 0, cz = 0, scared = false;
    for (let i = 0; i < n; i++) {
      const m = M[i];
      let sx = 0, sy = 0, sz = 0, ax = 0, ay = 0, az = 0, hx = 0, hy = 0, hz = 0, k = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const o = M[j], dx = m.x - o.x, dy = m.y - o.y, dz = m.z - o.z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > sight * sight) continue;
        k++; ax += o.vx; ay += o.vy; az += o.vz; hx += o.x; hy += o.y; hz += o.z;
        if (d2 < close * close) { const d = Math.sqrt(d2) || 1e-3, f = (close - d) / d; sx += dx * f; sy += dy * f; sz += dz * f; }
      }
      let fx = sx * BOID.sep, fy = sy * BOID.sep, fz = sz * BOID.sep;
      if (k) {
        fx += (ax / k - m.vx) * BOID.ali + (hx / k - m.x) * BOID.coh;
        fy += (ay / k - m.vy) * BOID.ali + (hy / k - m.y) * BOID.coh;
        fz += (az / k - m.vz) * BOID.ali + (hz / k - m.z) * BOID.coh;
      }
      fx += (s.lead.x - m.x) * BOID.lead; fy += (s.lead.y - m.y) * BOID.lead; fz += (s.lead.z - m.z) * BOID.lead;
      // a swimmer, diver or boat close by: away from it
      const ex = m.x - px, ey = m.y - py, ez = m.z - pz, de = Math.hypot(ex, ey, ez);
      let top = W.top || BOID.top;
      if (de < BOID.flee) { const f = (BOID.flee - de) / BOID.flee * 9 / (de || 1); fx += ex * f; fy += ey * f * 0.5; fz += ez * f; top = Math.max(BOID.bolt, top * 1.5); scared = true; }
      // off the floor and below the surface; back from water too shallow
      if (m.fl === undefined || (tick + i) % 5 === 0) m.fl = floorY(m.x, m.z); // (the floor under each, looked up now and then: they go a hand's breadth meanwhile)
      const ff = m.fl;
      if (m.y < ff + 0.6) fy += (ff + 0.6 - m.y) * 6;
      if (m.y > -0.7) fy -= (m.y + 0.7) * 6;
      if (-ff < 1.4) { fx += (s.home.x - m.x) * 0.8; fz += (s.home.z - m.z) * 0.8; }
      m.vx += fx * dt; m.vy += fy * dt * 0.6; m.vz += fz * dt;
      const sp = Math.hypot(m.vx, m.vy, m.vz), lim = Math.min(top, Math.max(low, sp));
      if (sp > 1e-4) { m.vx *= lim / sp; m.vy *= lim / sp; m.vz *= lim / sp; }
      m.x += m.vx * dt; m.y = Math.min(-0.2, Math.max(m.fl + 0.12, m.y + m.vy * dt)); m.z += m.vz * dt;
      // bank into the turn, nose with the climb
      const yaw = Math.atan2(m.vx, m.vz), turn = Math.atan2(Math.sin(yaw - m.yaw), Math.cos(yaw - m.yaw));
      m.yaw = yaw;
      const rate = turn / Math.max(dt, 1e-3); m.roll += (Math.max(-0.75, Math.min(0.75, rate * 0.22)) - m.roll) * Math.min(1, dt * 5);
      if (s.seen !== false) stroke(m, dt, lim, rate, s.len * m.sc, s.scare > 1.4 ? 1 : 0, W.swim);
      m.pitch += (Math.atan2(m.vy, Math.hypot(m.vx, m.vz)) - m.pitch) * Math.min(1, dt * 5);
      cx += m.x; cy += m.y; cz += m.z;
    }
    s.scare = scared ? 2 : Math.max(0, s.scare - dt);
    s.x = cx / n; s.y = cy / n; s.z = cz / n;
    let far = 0; for (const m of M) far = Math.max(far, (m.x - s.x) ** 2 + (m.y - s.y) ** 2 + (m.z - s.z) ** 2);
    s.spread = Math.sqrt(far);
  }
  const fishDummy = new THREE.Object3D();
  fishDummy.rotation.order = 'YZX';
  /* what is drawn of all this. Under water no further than the water lets one see (past its fog's end a fish is the water's own
     colour), from above it no further and no deeper than shows through the surface; and only what the eye is turned to */
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), ball = new THREE.Sphere(), eye = new THREE.Vector3();
  const ABOVE = { far: 75, deep: 16 };
  let reachOf = 0, seenBelow = Infinity;
  function look(ctx) {
    const cam = ctx.camera; if (!cam) { reachOf = 0; return; }
    pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pm); eye.copy(cam.position);
    reachOf = ctx.under ? ctx.see + 1 : ABOVE.far; seenBelow = ctx.under ? Infinity : ABOVE.deep;
  }
  /** is a thing r across at (x, y, z) in sight at all? (no camera given: yes) */
  function inSight(x, y, z, r) {
    if (!reachOf) return true;
    if (-y - r > seenBelow || Math.hypot(x - eye.x, y - eye.y, z - eye.z) - r > reachOf) return false;
    ball.center.set(x, y, z); ball.radius = r; return frustum.intersectsSphere(ball);
  }
  function drawSchools(px, pz) {
    for (const k in crowds) crowds[k].begin();
    for (const s of schools) {
      const C = crowds[s.kind]; if (!C) continue;
      if (Math.hypot(s.x - px, s.z - pz) > REACH + 30) continue;
      if (!(s.seen = inSight(s.x, s.y, s.z, s.spread + s.len))) continue;
      const d0 = 1.4 + s.len * 5.5, d1 = 4 + s.len * 17; // (finer near by, by how large it looks)
      for (const m of s.members) {
        if (!inSight(m.x, m.y, m.z, s.len * 0.8)) continue;
        const d = reachOf ? Math.hypot(m.x - eye.x, m.y - eye.y, m.z - eye.z) : 0;
        C.put(m.x, m.y, m.z, m.roll, m.yaw, m.pitch, s.len * m.sc, m.mo || 0, m.bn || 0, m.vg ?? 0.6, m.hs || 0, d < d0 ? 0 : d < d1 ? 1 : 2);
      }
    }
    for (const k in crowds) crowds[k].end();
  }

  /* ---------- the pod of dolphins round whoever is out on the safe sea; one of them keeps by a swimmer's side ----------
   * A dolphin that is 'held' is another's to move (dolphinRide.js: the one ridden, and those that race along with it). */
  let podT = 0, pod = [], podAng = 0;
  function podStep(dt, ctx, px, pz) {
    const atSea = ctx.atSea && !ctx.inSeaZone && depthAt(px, pz) > 3;
    podT = atSea ? podT + dt : 0;
    if (atSea && podT > POD.after && pod.length === 0 && models.has('dolphin')) {
      const a0 = Math.random() * 6.28;
      for (let k = 0; k < POD.n; k++) {
        const r = 34 + k * 4, a1 = a0 + (k & 1 ? 0.12 : -0.12) * k, x = px + Math.cos(a1) * r, z = pz + Math.sin(a1) * r, w = k < 4 ? POD.ring : POD.wide;
        if (depthAt(x, z) < 2.5) continue;
        const a = make('dolphin', x, -1.2, z, { yaw: Math.atan2(px - x, pz - z), speed: 5, ring: w[0] + Math.random() * (w[1] - w[0]), lag: k < 4 ? k * (Math.PI * 2 / 4) : (k - 4) * (Math.PI * 2 / (POD.n - 4)) + 0.6, wide: k >= 4, leapT: 3 + Math.random() * 9, bob: Math.random() * 6 });
        if (a) pod.push(a);
      }
    }
    if (!pod.length) return;
    podAng += dt * 0.42;
    const swims = atSea && (ctx.swimming || ctx.diving);
    // the one that keeps by you: the nearest of them, and it stays the one
    let mate = swims ? pod.find((a) => a.mate && a.state !== 'leap') : null;
    if (swims && !mate) { let bd = 30; for (const a of pod) { if (a.state === 'leap' || a.state === 'held') continue; const d = Math.hypot(a.x - px, a.z - pz); if (d < bd) { bd = d; mate = a; } } }
    for (const a of pod) a.mate = a === mate;
    for (const a of pod.slice()) {
      if (a.state === 'leap' || a.state === 'held') continue; // (flying: leapStep; someone else's to move)
      const leaving = !atSea || Math.hypot(a.x - px, a.z - pz) > 160;
      let tx, ty, tz, top = leaving ? 5 : 4.2, turn = 2.2;
      a.awayT = leaving ? (a.awayT || 0) + dt : 0;
      if (leaving) { // off out to sea, and gone
        const ax = a.x - px, az = a.z - pz, d = Math.hypot(ax, az) || 1;
        tx = a.x + ax / d * 10; tz = a.z + az / d * 10; ty = -2;
        if (depthAt(tx, tz) < 2) { const w = a.yaw + 0.9; tx = a.x + Math.sin(w) * 8; tz = a.z + Math.cos(w) * 8; } // (not up the beach)
        if (d > 120 || (a.awayT > 30 && d > 40) || (d > 45 && depthAt(a.x, a.z) < 1.4)) { pod.splice(pod.indexOf(a), 1); drop(a); continue; }
      } else if (a.mate) { // at your side, its back awash, going as you go
        const f = ctx.face || 0, side = a.side || (a.side = (a.x - px) * Math.cos(f) - (a.z - pz) * Math.sin(f) > 0 ? 1 : -1);
        const qx = px + Math.cos(f) * side * 1.9 + Math.sin(f) * 0.5, qz = pz - Math.sin(f) * side * 1.9 + Math.cos(f) * 0.5, dq = Math.hypot(qx - a.x, qz - a.z);
        ty = ctx.diving ? Math.max(ctx.py + 0.5, floorY(qx, qz) + 0.8) : -0.32 + Math.sin(a.t * 1.1 + a.bob) * 0.07;
        if (dq < 1.1) { tx = a.x + Math.sin(f) * 0.6 + (qx - a.x) * 0.6; tz = a.z + Math.cos(f) * 0.6 + (qz - a.z) * 0.6; top = Math.max(0.25, (ctx.speed || 0) * 1.05); turn = 1.4; } else { tx = qx; tz = qz; top = Math.min(5.5, 1 + dq); turn = 3.2; }
        if (depthAt(tx, tz) < 1.6) { tx = a.x; tz = a.z; top = 0.2; }
      } else {
        const an = (a.wide ? -0.7 : 1) * podAng + a.lag;
        tx = px + Math.cos(an) * a.ring; tz = pz + Math.sin(an) * a.ring;
        ty = ctx.diving ? Math.max(ctx.py + 0.6 + (a.wide ? 1.5 : 0), floorY(tx, tz) + 1) : -0.9 + Math.sin(a.t * 0.8 + a.bob) * 0.35;
        if (depthAt(tx, tz) < 2) { tx = a.x; tz = a.z; }
      }
      a.t += dt;
      steer(a, tx, ty, tz, dt, top, turn);
      // now and then one leaps clear (only in water deep enough, near the surface)
      a.leapT -= dt;
      if (!leaving && !a.mate && a.leapT <= 0 && a.y > -2.2 && depthAt(a.x, a.z) > 3) leap(a, 6 + Math.random() * 1.5, 5.5);
    }
  }
  /** up and out of the water, vy up and speed on */
  function leap(a, vy, speed) { a.leapT = 6 + Math.random() * 10; a.state = 'leap'; a.vy = vy; a.speed = speed; ocean && ocean.spray(a.x, 0.1, a.z, 14, 3.5, 0.6); }

  /* ---------- the other pods, on rounds of their own: seen from the shore, from a boat ---------- */
  const rounds = new Map(); // podRound's key → { p, ang, members }
  let roundT = 0;
  function roundStep(dt, px, pz, on, fast) {
    if ((roundT -= dt) <= 0) {
      roundT = 1; const G = ROUNDS.grid, i0 = Math.floor(px / G), j0 = Math.floor(pz / G), want = new Set();
      if (on && !fast && models.has('dolphin')) for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
        const p = podRound(i, j); if (!p || Math.hypot(p.x - px, p.z - pz) - p.R > ROUNDS.see) continue;
        want.add(p.key); if (rounds.has(p.key)) continue;
        const w = { p, ang: ((performance.now() / 1000 * ROUNDS.v / p.R) * p.dir) % (Math.PI * 2), members: [] }; rounds.set(p.key, w);
        for (let k = 0; k < p.n; k++) { const lag = k * 3.4 / p.R, a = make('dolphin', p.x + Math.cos(w.ang - lag * p.dir) * p.R, -1, p.z + Math.sin(w.ang - lag * p.dir) * p.R, { round: w, lag, off: (Math.random() - 0.5) * 7, leapT: 1 + Math.random() * 8, bob: Math.random() * 6 }); if (a) w.members.push(a); }
      }
      for (const [k, w] of rounds) if (!want.has(k) && !(fast && Math.hypot(w.p.x - px, w.p.z - pz) - w.p.R < ROUNDS.see)) { for (const a of w.members) if (a.state !== 'held') drop(a); rounds.delete(k); }
    }
    for (const w of rounds.values()) {
      w.ang += w.p.dir * ROUNDS.v / w.p.R * dt;
      for (const a of w.members) {
        if (a.state === 'leap' || a.state === 'held') continue;
        a.t += dt; const an = w.ang - (a.lag - 5 / w.p.R) * w.p.dir, R = w.p.R + a.off;
        steer(a, w.p.x + Math.cos(an) * R, -0.55 + Math.sin(a.t * 1.7 + a.bob) * 0.5, w.p.z + Math.sin(an) * R, dt, ROUNDS.v * 1.35, 1.6);
        if ((a.leapT -= dt) <= 0) { leap(a, 6.2 + Math.random() * 1.6, 5.8); for (const b of w.members) if (b !== a && b.leapT > 0.9 && Math.random() < 0.6) b.leapT = 0.3 + Math.random() * 0.8; } // (one goes, and others after it)
      }
    }
  }
  function leapStep(a, dt) {
    a.vy -= 9.81 * dt;
    a.x += Math.sin(a.yaw) * a.speed * dt; a.z += Math.cos(a.yaw) * a.speed * dt; a.y += a.vy * dt;
    a.pitch = Math.atan2(a.vy, a.speed);
    if (a.y < -0.6 && a.vy < 0) { a.state = 'roam'; ocean && ocean.spray(a.x, 0.1, a.z, 22, 4.2, 0.8); a.vy = 0; }
  }

  /* ---------- a whale now and then, out in the deep ---------- */
  let whale = null, whaleT = 20;
  function whaleStep(dt, px, pz) {
    if (!whale) {
      if ((whaleT -= dt) > 0 || !models.has('whale')) return;
      whaleT = 60 + Math.random() * 90;
      for (let k = 0; k < 8; k++) {
        const a0 = Math.random() * 6.28, r = 70 + Math.random() * 60, x = px + Math.cos(a0) * r, z = pz + Math.sin(a0) * r;
        if (depthAt(x, z) > 18 && !zoneAt(x, z)) { whale = make('whale', x, -8, z, { yaw: a0 + Math.PI / 2, blowT: 8 + Math.random() * 10, blow: 0 }); break; }
      }
      return;
    }
    const a = whale;
    a.t += dt;
    const dfar = Math.hypot(a.x - px, a.z - pz);
    if (dfar > 240) { drop(a); whale = null; return; }
    a.blowT -= dt;
    const ahead = depthAt(a.x + Math.sin(a.yaw) * 20, a.z + Math.cos(a.yaw) * 20);
    if (ahead < 14) a.yaw += dt * 0.25;
    const ty = a.blowT < 6 ? -1.8 : Math.max(-14, floorY(a.x, a.z) + 5);
    if (a.blowT < 0) { // at the top: it blows
      ocean && ocean.spray(a.x - Math.sin(a.yaw) * a.len * 0.2, 0.5, a.z - Math.cos(a.yaw) * a.len * 0.2, 46, 7.5, 0.4);
      a.blowT = 18 + Math.random() * 14;
    }
    const tx = a.x + Math.sin(a.yaw) * 10, tz = a.z + Math.cos(a.yaw) * 10;
    steer(a, tx, ty, tz, dt, 1.6, 0.4);
  }

  /** swim toward (tx, ty, tz) at up to top m/s, turning at up to turn rad/s */
  function steer(a, tx, ty, tz, dt, top, turn) {
    const dx = tx - a.x, dz = tz - a.z, dh = Math.hypot(dx, dz);
    if (dh > 0.05) {
      let dy = Math.atan2(dx, dz) - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      a.yaw += Math.max(-turn * dt, Math.min(turn * dt, dy));
    }
    const want = Math.min(top, dh * 0.8 + 0.3);
    a.speed += (want - a.speed) * Math.min(1, dt * 1.5);
    const vy = Math.max(-1.5, Math.min(1.5, (ty - a.y) * 0.8));
    a.x += Math.sin(a.yaw) * a.speed * dt; a.z += Math.cos(a.yaw) * a.speed * dt; a.y += vy * dt;
    a.pitch += (Math.atan2(vy, Math.max(0.5, a.speed)) - a.pitch) * Math.min(1, dt * 3);
  }

  /* ---------- the sharks ---------- */
  const coming = (a) => a.state === 'stalk' || a.state === 'charge' || a.state === 'back';
  function sharkStep(a, dt, ctx, px, pz) {
    const zn = a.zone || (a.zone = { x: a.home.x, z: a.home.z, r: 40, key: 'here' });
    if (a.ring === undefined) { a.ring = 12; a.ang = 0; }
    const inWater = ctx.swimming || ctx.diving;
    const near = Math.hypot(a.x - px, a.y - ctx.py, a.z - pz);
    const hunting = inWater && !ctx.down && ctx.inSeaZone === zn && near < SHARK.sight;
    a.t += dt;
    if (!hunting && a.state !== 'patrol' && a.state !== 'roam') a.state = 'patrol';
    if (hunting && !coming(a) && (a.state !== 'wait' || a.t > 1)) { // (so many at once and no more: the rest go round further out until there is room)
      let n = 0; for (const b of list) if (b !== a && !b.dead && b.sp.predator && b.zone === zn && coming(b)) n++;
      if (n < SHARK.atOnce) { a.state = 'stalk'; a.t = 0; if (!a.noticed) { a.noticed = true; ctx.onNotice && ctx.onNotice(a); } } else { if (a.state !== 'wait') a.wa = Math.atan2(a.z - pz, a.x - px); a.state = 'wait'; a.t = 0; }
    }
    if (!hunting) a.noticed = false;
    const py = ctx.py + 0.6;
    if (a.state === 'stalk') { // circling in
      const an = Math.atan2(a.z - pz, a.x - px) + dt * 0.5, r = Math.max(a.len * 0.5 + 3.5, 12 + a.len * 0.6 - a.t * 1.2);
      steer(a, px + Math.cos(an) * r, py, pz + Math.sin(an) * r, dt, 3.2, 1.6);
      if (a.t > 4 + a.seed % 3) { a.state = 'charge'; a.t = 0; }
    } else if (a.state === 'wait') {
      a.wa += dt * 0.13 * (a.way || 1); const r = 19 + a.seed % 7;
      steer(a, px + Math.cos(a.wa) * r, py - 1.5, pz + Math.sin(a.wa) * r, dt, 2.8, 1);
    } else if (a.state === 'charge') {
      steer(a, px, py, pz, dt, SHARK.charge, 2.6);
      if (near < biteReach(a.len)) { ctx.onBite && ctx.onBite(a.sp.bite, a); a.state = 'back'; a.t = 0; a.away = a.yaw + Math.PI * (Math.random() < 0.5 ? 0.8 : -0.8); ocean && a.y > -1.5 && ocean.spray(a.x, 0.1, a.z, 10, 2.5); }
      if (a.t > 6) { a.state = 'stalk'; a.t = 0; }
    } else if (a.state === 'back') {
      const w = a.away === undefined ? a.yaw : a.away; // off again: a hard turn away (swung round, not snapped round)
      steer(a, a.x + Math.sin(w) * 8, a.y - 0.5, a.z + Math.cos(w) * 8, dt, SHARK.back, 3.2);
      if (a.t > 4) { a.state = 'wait'; a.t = 1; a.wa = Math.atan2(a.z - pz, a.x - px); } // (its turn is over: another may come first)
    } else { // patrol the ring
      a.ang += dt * 0.08 * (a.way || 1);
      const tx = zn.x + Math.cos(a.ang) * a.ring, tz = zn.z + Math.sin(a.ang) * a.ring, d = depthAt(tx, tz);
      steer(a, tx, -Math.min(Math.max(1.5, d - 1.5), 4 + Math.sin(a.ang * 3) * 2), tz, dt, 2, 0.6);
    }
    const fl = floorY(a.x, a.z), top = -Math.max(0.5, a.len * 0.14);
    if (a.y < fl + 0.5 + a.len * 0.12) a.y = fl + 0.5 + a.len * 0.12;
    if (a.y > top) a.y = top; // the fin may cut the surface
    if (a.y > top - 0.35 && a.speed > 1.5 && Math.random() < dt * 4) ocean && ocean.spray(a.x, 0.05, a.z, 2, 1.2, 0.3);
  }

  /* ---------- everything else ---------- */
  function roamStep(a, dt, ctx, px, pz) {
    const sp = a.sp;
    a.t += dt; a.age = (a.age || 0) + dt;
    if (a.state === 'flee') {
      if ((a.fleeT -= dt) <= 0) a.state = 'roam';
      steer(a, a.x + Math.sin(a.yaw) * 6, a.y, a.z + Math.cos(a.yaw) * 6, dt, (sp.speed || 0.5) * 3, 2.5);
    } else if (sp.ashore && (a.state === 'toShore' || a.state === 'ashore' || a.state === 'toSea')) {
      shoreStep(a, dt);
    } else if (sp.floor !== undefined) { // on the floor: a slow wander about home
      if (!a.goal || a.t > a.goalT) {
        a.t = 0; a.goalT = 4 + Math.random() * 8;
        const r = a.kind === 'moray' || a.kind === 'seacucumber' || a.kind === 'nudibranch' ? 1.5 : 6;
        a.goal = { x: a.home.x + (Math.random() - 0.5) * r * 2, z: a.home.z + (Math.random() - 0.5) * r * 2 };
        if (depthAt(a.goal.x, a.goal.z) < 0.4) a.goal = { x: a.home.x, z: a.home.z };
        // the shore's crabs, lobsters (and turtles, below) go up onto the beach now and then
        if (sp.ashore && a.cellD < 6 && Math.random() < sp.ashore * 0.25) {
          const spot = nearestLand(a.x, a.z, sample, 30);
          if (spot) { a.state = 'toShore'; a.shore = { x: spot.x - Math.sin(spot.face) * 1.5, z: spot.z - Math.cos(spot.face) * 1.5 }; a.t = 0; }
        }
      }
      const dx = a.goal.x - a.x, dz = a.goal.z - a.z, dd = Math.hypot(dx, dz);
      if (dd > 0.2) { a.yaw += Math.atan2(Math.sin(Math.atan2(dx, dz) - a.yaw), Math.cos(Math.atan2(dx, dz) - a.yaw)) * Math.min(1, dt * 2); a.speed = sp.speed; }
      else a.speed = 0;
      a.x += Math.sin(a.yaw) * a.speed * dt; a.z += Math.cos(a.yaw) * a.speed * dt;
      a.y = floorY(a.x, a.z) - a.box.min.y * a.len * 0.96 + (sp.floor || 0);
      a.pitch = 0;
    } else if (a.kind === 'seahorse') {
      a.y += Math.sin(a.t * 0.8 + a.seed) * dt * 0.05; a.pitch = 0.15 - Math.PI / 2; a.yaw += dt * 0.1; // (upright, its head at the top: the scan's nose is at the other end)
    } else if (a.kind === 'turtle' && a.cellD < 6 && a.age > (a.shoreNext ?? 25)) { // now and then, up the beach to bask
      a.shoreNext = a.age + 40 + Math.random() * 50;
      const spot = Math.random() < sp.ashore * 1.4 ? nearestLand(a.x, a.z, sample, 35) : null;
      if (spot) { a.state = 'toShore'; a.shore = { x: spot.x - Math.sin(spot.face) * 2, z: spot.z - Math.cos(spot.face) * 2 }; a.t = 0; }
    } else { // swimming: a lazy wander about home, kept off the floor and the surface
      if (!a.goal || a.t > a.goalT || Math.hypot(a.goal.x - a.x, a.goal.z - a.z) < 1) {
        a.t = 0; a.goalT = 6 + Math.random() * 10;
        const r = 14;
        a.goal = { x: a.home.x + (Math.random() - 0.5) * r * 2, z: a.home.z + (Math.random() - 0.5) * r * 2 };
        const dg = depthAt(a.goal.x, a.goal.z);
        a.goal.y = dg > 1.5 ? -Math.min(dg - 0.8, 1 + Math.random() * (dg - 1.5)) : a.y;
        if (dg < 1.2) a.goal = { x: a.home.x, z: a.home.z, y: a.y };
        if (a.kind === 'anglerfish') a.goal.y = floorY(a.goal.x, a.goal.z) + 0.7;
        if (a.kind === 'ray') a.goal.y = floorY(a.goal.x, a.goal.z) + 0.8 + Math.random();
      }
      steer(a, a.goal.x, a.goal.y, a.goal.z, dt, sp.speed || 0.5, 0.8);
      const fl = floorY(a.x, a.z);
      a.y = Math.min(-0.6, Math.max(fl + 0.35, a.y));
    }
    // a swimmer close by: the timid ones dart off
    if (!sp.predator && a.kind !== 'seahorse' && sp.floor === undefined && a.state === 'roam' && (ctx.swimming || ctx.diving)) {
      const d = Math.hypot(a.x - px, a.y - ctx.py, a.z - pz);
      if (d < 3.5 && a.kind !== 'turtle') { a.state = 'flee'; a.fleeT = 2.5; a.yaw = Math.atan2(a.x - px, a.z - pz); }
    }
  }
  /** up onto the sand, a while there, and back down into the sea */
  function shoreStep(a, dt) {
    const sp = a.sp, crawl = a.kind === 'turtle' ? 0.32 : sp.speed;
    if (a.state === 'toShore' || a.state === 'toSea') {
      const g = a.state === 'toShore' ? a.shore : a.home;
      const dx = g.x - a.x, dz = g.z - a.z, dd = Math.hypot(dx, dz);
      const want = Math.atan2(dx, dz);
      a.yaw += Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw)) * Math.min(1, dt * 1.5);
      a.speed = crawl;
      a.x += Math.sin(a.yaw) * crawl * dt; a.z += Math.cos(a.yaw) * crawl * dt;
      if (dd < 0.4) { if (a.state === 'toShore') { a.state = 'ashore'; a.t = 0; a.stay = 20 + Math.random() * 25; } else { a.state = 'roam'; a.goal = null; } }
    } else { // on the beach: a little shuffle, then back
      a.speed = a.t % 6 < 1.5 ? crawl * 0.6 : 0;
      a.yaw += Math.sin(a.t * 0.3 + a.seed) * dt * 0.4;
      a.x += Math.sin(a.yaw) * a.speed * dt; a.z += Math.cos(a.yaw) * a.speed * dt;
      if (a.t > a.stay) { a.state = 'toSea'; a.t = 0; }
    }
    const fl = floorY(a.x, a.z);
    a.y = fl - a.box.min.y * a.len * 0.9;
    // following the ground's slope a little
    const ahead = floorY(a.x + Math.sin(a.yaw) * 0.5, a.z + Math.cos(a.yaw) * 0.5);
    a.pitch = Math.atan2(ahead - fl, 0.5) * 0.8;
  }

  /* ---------- the jellyfish: drifting, pulsing, a sting close to ---------- */
  let stingSaid = -1e9;
  function jellyStep(a, dt, ctx, px, pz, now) {
    // each draw of its bell lifts it a little, along the way it leans; in between it sinks
    a.beat = (a.beat ?? a.seed) + dt * 0.52; const c = jellyPulse(a.beat), up = Math.max(0, c - (a.drawn ?? c)); a.drawn = c; a.push = (a.push || 0) * Math.max(0, 1 - dt * 1.3) + up * 0.42; if (a.deep === undefined) a.deep = a.y; a.y += (a.push - 0.168 - (a.y - a.deep) * 0.05) * dt;
    a.x += Math.sin(now / 9000 + a.seed) * dt * 0.08; a.z += Math.cos(now / 11000 + a.seed) * dt * 0.08;
    const fl = floorY(a.x, a.z);
    a.y = Math.max(fl + 1.4, Math.min(-1, a.y));
    if ((ctx.diving || ctx.swimming) && Math.hypot(a.x - px, a.y - (ctx.py + 0.8), a.z - pz) < 0.9 && now - stingSaid > 9000) {
      stingSaid = now;
      ctx.onSting && ctx.onSting(a);
    }
  }

  const want = { jaw: 0, go: undefined };
  function place(a, now, dt) {
    if (!a.holder) return;
    // what its body does about it: the jaw, the haste (seaSwim.js); a shark's hangs open as it comes, and snaps shut on you
    want.jaw = 0; want.go = undefined;
    if (a.sp.predator) { const near = eyeD(a); want.jaw = a.state === 'charge' ? (near < a.len * 1.6 ? 1.25 : 0.55) : a.state === 'back' && a.t < 1.4 ? 0.5 + 0.5 * Math.sin(a.t * 15) : 0.12; }
    else if (a.kind === 'moray') want.jaw = 0.35 + 0.35 * Math.sin(now / 900 + a.seed); else if (a.kind === 'anglerfish') want.jaw = 0.75 + 0.2 * Math.sin(now / 1700 + a.seed);
    if (a.sp.swim === 'paddle') want.go = a.state === 'toShore' || a.state === 'toSea' || a.state === 'ashore' ? (a.y > -0.25 ? 1 : 0) : 0;
    else if (a.state === 'flee' && (a.sp.swim === 'arms' || a.sp.swim === 'jet' || a.kind === 'pufferfish')) want.go = 1;
    if (!a.holder.visible) { a.poise = null; if (a.state === 'held') a.bank = 0; } else if (!a.frozen) poise(a, dt, want); // (its body only while it is seen)
    a.holder.position.set(a.x, a.y, a.z);
    a.holder.rotation.set((a.roll || 0) + (a.state === 'held' ? 0 : a.bank || 0), a.yaw + Math.PI / 2, -a.pitch);
    if (a.kind === 'nautilus' && !a.dead) a.holder.rotation.z += Math.sin(now / 700 + a.seed) * 0.12; // (it rocks as it jets along)
    if (a.glow) { // (at the end of the rod, wherever that nods: SWIM_ROD)
      const w = a.u.uSwimT.value * 6.2832, k = 0.75 + Math.sin(now / 500 + a.seed) * 0.25; a.glow.bulb.position.set(LURE[0], LURE[1] + 0.6 * 0.05 * Math.sin(w * 0.43 + 1), 0.6 * 0.07 * Math.sin(w * 0.61) + LURE[0] * LURE[0] * a.u.uBody.value.x * 0.5); a.glow.halo.position.copy(a.glow.bulb.position);
      a.glow.halo.material.opacity = k; a.glow.halo.scale.setScalar((0.5 + k * 0.25) * (1 + nightK * 1.2));
    }
  }
  const eyeD = (a) => Math.hypot(a.x - meX, a.z - meZ);
  let meX = 0, meZ = 0;

  /** the points along the body a harpoon can strike */
  function spheres(a) {
    const fx = Math.sin(a.yaw) * Math.cos(a.pitch), fy = Math.sin(a.pitch), fz = Math.cos(a.yaw) * Math.cos(a.pitch);
    const L = a.len, r = Math.max(0.12, L * (a.sp.thick || 0.15));
    return [[0.33, r * 0.9, true], [0, r, false], [-0.3, r * 0.8, false]].map(([k, rr, head]) => ({ c: v1.clone().set(a.x + fx * L * k, a.y + fy * L * k, a.z + fz * L * k), r: rr, head }));
  }

  let scanT = 0, wasNear = false, nightK = 0, warmed = null;
  const api = {
    SEA_SPECIES,
    get list() { return list; },
    get schools() { return schools; },
    get pod() { return pod; },
    /** how long you have been out on the safe sea (s; the pod comes after POD.after) — settable as a testing aid */
    get podT() { return podT; }, set podT(v) { podT = v; },
    get whale() { return whale; },
    get rounds() { return rounds; },
    /** the dolphin at your side, near enough to climb on, or null */
    mateNear(px, py, pz, reach = 5) { const a = pod.find((q) => q.mate && q.state === 'roam'); return a && Math.hypot(a.x - px, (a.y - py) * 0.5, a.z - pz) < reach ? a : null; },
    /** take it, and up to n more of its pod, to move them oneself (their x, y, z, yaw, pitch, roll, speed): { mount, others }; then let them go */
    hold(a, n = 4) { a.state = 'held'; const others = pod.filter((q) => q !== a && q.state === 'roam').sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z)).slice(0, n); for (const q of others) q.state = 'held'; return { mount: a, others }; },
    release(as) { for (const a of as) if (a.state === 'held') { a.state = 'roam'; a.pitch = a.roll = 0; a.speed = Math.min(a.speed, 6); a.vy = 0; a.side = 0; } },
    /** a dolphin to stand in for one another player rides (moved like a held one), or null while there is none to show; and let go of again */
    stand(x, y, z) { return wasNear && models.has('dolphin') ? make('dolphin', x, y, z, { state: 'held', stand: true }) : null; },
    letGo(a) { if (list.includes(a)) drop(a); },
    /** what a harpoon from origin along dir (unit) strikes first: { a, head, dist, point } or null */
    hitTest(origin, dir, max = 60) {
      ray.set(origin, dir);
      let best = null;
      for (const a of list) {
        if (a.dead || a.sp.safe || a.jelly) continue;
        if (Math.hypot(a.x - origin.x, a.z - origin.z) > max + 3) continue;
        for (const s of spheres(a)) {
          const p = ray.intersectSphere(new THREE.Sphere(s.c, s.r), new THREE.Vector3());
          if (!p) continue;
          const dist = p.distanceTo(origin);
          if (dist > max) continue;
          if (!best || dist < best.dist - 0.05 || (Math.abs(dist - best.dist) < 0.2 && s.head && !best.head)) best = { a, head: s.head, dist, point: p };
        }
      }
      return best;
    },
    /** a hit: true if it is done for */
    hurt(a, dmg) {
      if (a.dead) return false;
      a.hp -= dmg;
      if (a.hp > 0) { if (a.sp.predator) { a.state = 'charge'; a.t = 0; } else { a.state = 'flee'; a.fleeT = 6; } return false; }
      a.dead = true; a.deadAt = performance.now(); a.speed = 0;
      if (a.key) gone.set(a.key, Date.now() + GONE_MS);
      return true;
    },
    /** a harpoon's thump: what is near takes fright */
    alarm(x, z, r = 30) { for (const a of list) if (!a.dead && !a.sp.predator && a.sp.floor === undefined && Math.hypot(a.x - x, a.z - z) < r) { a.state = 'flee'; a.fleeT = 3; a.yaw = Math.atan2(a.x - x, a.z - z); } },
    nearestCarcass(x, z, r = 2.6) {
      let best = null, bd = r;
      for (const a of list) { if (!a.dead || a.butchered) continue; const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; best = a; } }
      return best;
    },
    butcher(a) {
      if (!a || !a.dead || a.butchered) return null;
      a.butchered = true;
      setTimeout(() => drop(a), 400);
      return { ...a.sp.loot, xp: a.sp.xp, kind: a.kind };
    },
    threat(px, pz) {
      let best = null, bd = Infinity;
      for (const a of list) { if (a.dead || !a.sp.predator || (a.state !== 'stalk' && a.state !== 'charge')) continue; const d = Math.hypot(a.x - px, a.z - pz); if (d < bd) { bd = d; best = a; } }
      return best ? { a: best, d: bd } : null;
    },
    /** ctx: { py, swimming, diving, atSea (in or on the sea), inSeaZone (the dangerous water you are in, or null),
     *  harpoon (marks over what it may take), down, onBite(dmg, a), onNotice(a), onSting(a), night, markK (the marks'
     *  size: less through the scope's glass) } */
    update(dt, now, px, pz, ctx, on) {
      dt = Math.min(dt, 0.1);
      group.visible = on || list.some((a) => a.state === 'ashore' || a.state === 'toShore' || a.state === 'toSea');
      if (!on && !wasNear) return;
      wasNear = on;
      if (on) { models.want(); wantFish(); }
      look(ctx); tick++; meX = px; meZ = pz;
      const fast = !!ctx.fast; // (borne along at ten times a dolphin's pace: nothing new is put in the water, what is left behind goes)
      scanT += dt;
      if (scanT > 0.5 && models.ready) { scanT = 0; if (on && !fast) scan(px, pz); else if (on) leaveBehind(px, pz); else for (const a of list.slice()) if (a.state !== 'ashore' && a.state !== 'toShore' && a.state !== 'toSea' && !(a.dead && !a.butchered)) drop(a); }
      { const ey = ctx.swimming || ctx.diving || ctx.atSea ? ctx.py + 0.8 : 1e4; for (let i = 0; i < schools.length; i++) { // (a boat scatters them too)
          const s = schools[i]; if (reachOf && s.seen === false && Math.hypot(s.x - px, s.z - pz) > 14) { s.owed = (s.owed || 0) + dt; if ((tick + i) % 4) continue; schoolStep(s, Math.min(0.1, s.owed), px, ey, pz); s.owed = 0; continue; } // (out of sight: a step now and then does)
          s.owed = 0; schoolStep(s, dt, px, ey, pz);
        } }
      drawSchools(px, pz);
      podStep(dt, ctx, px, pz); roundStep(dt, px, pz, on, fast);
      whaleStep(dt, px, pz);
      let nj = 0;
      for (const a of list) {
        if (a.frozen) { /* testing aid: held still */ }
        else if (a.dead) {
          // done for: belly up, drifting up toward the light
          a.deadT += dt; a.roll += (Math.PI - (a.roll || 0)) * Math.min(1, dt * 2); a.speed = 0; a.pitch *= 0.95;
          if (a.y < -0.7) a.y = Math.min(-0.7, a.y + dt * 0.35);
        } else if (a.jelly) jellyStep(a, dt, ctx, px, pz, now);
        else if (a.state === 'leap') leapStep(a, dt);
        else if (a.state === 'held') { /* where its rider (or the race) has put it */ }
        else if (a.show) { const w = a.show, R = w.r; w.t += dt; w.a = (w.a || 0) + dt * w.w * Math.max(0.25, Math.min(2, (a.sp.speed || 0.5) * 0.8)) / R; a.t += dt; steer(a, w.x + Math.sin(w.a + w.w * 0.7) * R, w.y + Math.sin(w.t * 0.35) * 0.5, w.z + Math.cos(w.a + w.w * 0.7) * R, dt, Math.min(2, (a.sp.speed || 0.5) * 0.9), 1.4); } // (testing aid: on show)
        else if (a.sp.predator) sharkStep(a, dt, ctx, px, pz);
        else if (a.kind !== 'dolphin' && a !== whale) roamStep(a, dt, ctx, px, pz);
        if (a.jelly) {
          if (nj < 80) {
            dummy.position.set(a.x, a.y, a.z); dummy.rotation.set(Math.sin(now / 2700 + a.seed) * 0.28, a.seed, Math.cos(now / 3300 + a.seed) * 0.22); dummy.scale.setScalar(a.len);
            dummy.updateMatrix(); jellies.setMatrixAt(nj, dummy.matrix); jellies.setColorAt(nj, tmpC.set(a.col)); jellyBeat.setX(nj, a.beat ?? a.seed); nj++;
          }
          continue;
        }
        place(a, now, dt);
        if (reachOf) { // what cannot be made out from here is not drawn, and what is a way off is drawn plainer
          const d = Math.hypot(a.x - eye.x, a.y - eye.y, a.z - eye.z), up = a.y > -1.2;
          a.holder.visible = d - a.len < (up && !ctx.under ? 40 + a.len * 90 : reachOf) && (up || -a.y - a.len * 0.5 < seenBelow);
          if (a.lods && a.holder.visible) { const q = d / a.len * (a.level ? 0.94 : 1), lv = q < 4.5 ? 0 : q < 14 ? 1 : 2; if (lv !== a.level && (lv > a.level || q < (lv ? 13.2 : 4.2))) { a.level = lv; a.main.geometry = a.lods[lv]; } } // (finer the larger it looks)
        }
        if (a.mark) {
          const d = Math.hypot(a.x - px, a.z - pz);
          const show = !a.dead && (a.sp.predator ? d < MARK_M && (ctx.swimming || ctx.diving || ctx.atSea) : ctx.harpoon && d < 26 && (ctx.swimming || ctx.diving) && !noHunt(a.x, a.z));
          a.mark.visible = show;
          if (show) {
            const coming = a.sp.predator && (a.state === 'stalk' || a.state === 'charge');
            a.mark.position.set(a.x, a.y + a.len * 0.25 + 0.35 + Math.sin(now / 260 + a.seed) * 0.05, a.z);
            const k = coming ? 1.15 + Math.sin(now / 110) * 0.2 : a.sp.predator ? 0.9 : 0.65;
            const zk = ctx.markK || 1; // (through the harpoon's glass: as small on screen as without it, not three times over)
            a.mark.scale.set(0.055 * k * zk, 0.055 * k * zk, 1);
            a.mark.material.opacity = coming ? 1 : a.sp.predator ? 0.8 : 0.6;
          }
        }
      }
      jellies.count = nj; jellies.instanceMatrix.needsUpdate = jellyBeat.needsUpdate = true; if (jellies.instanceColor) jellies.instanceColor.needsUpdate = true;
      jellyMat.uniforms.uT.value = now / 1000;
      jellyMat.uniforms.uGlow.value = ctx.night || 0;
      nightK = ctx.night || 0;
    },
    /** the shaders of all that swims, built while nothing of it is in sight yet, and kept: build(group) → builds them (warm.js) */
    warm(build) {
      if (warmed || !wasNear || !models.ready || !fishMade('sardine')) return;
      warmed = new THREE.Group(); const seen = new Set();
      for (const kind in SEA_SPECIES) { if (kind === 'jellyfish') continue; const b = body(kind, 1); if (!b) continue; group.remove(b.holder); const k = [].concat(b.main.material).map((m) => m.type + JSON.stringify(m.defines) + m.customProgramCacheKey()).join(); if (seen.has(k)) continue; seen.add(k); warmed.add(b.holder); }
      const c = crowdOf('sardine'), d = crowdOf('wrasse'); for (const q of [c, d]) if (q) { const m = new THREE.InstancedMesh(q.levels[2].geometry, q.material, 1); warmed.add(m); }
      build(warmed);
    },
    /** testing aid (main.js ?see=shark,turtle,sardine): these before you, swimming round and round there; false: not all of them have come yet */
    parade(kinds, x, y, z, face) {
      if (!models.ready || !fishMade('sardine')) return false;
      const fl = floorY(x, z), sea = kinds.filter((k) => SEA_SPECIES[k] || SCHOOL_FISH[k]), big = sea.filter((k) => SEA_SPECIES[k] && SEA_SPECIES[k].floor === undefined), low = sea.filter((k) => SEA_SPECIES[k] && SEA_SPECIES[k].floor !== undefined), at = (off, far) => [x + Math.sin(face) * far + Math.cos(face) * off, z + Math.cos(face) * far - Math.sin(face) * off];
      let far = 1.5; big.forEach((k, i) => { const L = SEA_SPECIES[k].len[1], r = 1.2 + L * 0.9, [ax, az] = at((i & 1 ? 1 : -1) * Math.min(i, 1) * r * 0.5, far + r); far += r * 1.1; make(k, ax, Math.max(fl + 1 + L * 0.2, y + 0.3), az, { cellD: 99, show: { x: ax, z: az, y: Math.max(fl + 1 + L * 0.2, Math.min(-1 - L * 0.15, y + 0.5 + (i % 2) * 0.8)), r, w: i & 1 ? -1 : 1, t: i * 2 } }); });
      low.forEach((k, i) => { const [ax, az] = at((i - (low.length - 1) / 2) * 1.1, 2.2 + (i & 1) * 0.6); make(k, ax, floorY(ax, az), az, { cellD: 99, yaw: face + 2 }); });
      sea.filter((k) => SCHOOL_FISH[k]).forEach((k, i) => { const [ax, az] = at(i ? (i & 1 ? 5 : -5) : 0, 7 + i * 1.5); if (crowdOf(k)) { const q = spawnSchool('show:' + k, { school: k, x: ax, z: az }); q.home.x = ax; q.home.z = az; } });
      return true;
    },
    /** testing aid: one of a kind right here */
    spawnHere(kind, x, y, z, extra) { return make(kind, x, y, z, extra); },
  };
  return api;
}
