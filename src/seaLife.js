// What lives in the sea, from the scanned animals of forbiddenlink/ocean-simulator (seaModels.js) and a few made here.
//
//   · schools of reef fish (parrotfish, wrasse, angelfish, grouper) wheeling over the floor, scattering from a diver
//   · hammerhead sharks — only in the sea's dangerous waters (zones.js, kind 'sea', Lv.6 like any hunting ground):
//     they patrol, and come for anyone in the water there: circling in, a rush, a bite, off again (a red mark rides over
//     each, throbbing when it comes)
//   · dolphins: out in the safe sea a pod comes to whoever is in it or on it, circling round them, and now and then
//     one leaps clear of the water in a burst of spray; into the dangerous waters they do not follow
//   · jellyfish drifting and pulsing, glowing (a sting, close to); eagle rays gliding over the sand; sea turtles;
//     a humpback whale now and then out in the deep, coming up to blow; octopus and squid; seahorses by the kelp and
//     corals; moray eels in the reefs; lobsters and hermit crabs on the floor; anglerfish in the deep dark, their
//     lures glowing; and cuttlefish, pufferfish, cowfish, sea slugs, sea cucumbers and nautilus about
//   · lobsters, hermit crabs and sea turtles come up onto the beach now and then, sit a while, and go back in
// The scans have no skeleton: a vertex shader swims them (a tail beat, flukes, wings, flippers, a mantle's pulse) as
// the simulator does. The harpoon (hunting.js) hits the same as the rifle does on land: sharks, rays, octopus, squid,
// morays, lobsters, crabs and anglerfish, for seafood (and a shark's tooth); dolphins, turtles, whales, seahorses
// and jellyfish are left alone.
import * as THREE from 'three';
import { sample, biome } from './world.js';
import { hash2 } from './noise.js';
import { zoneAt, zonesNear } from './zones.js';
import { causticize } from './underwater.js';
import { seaCell, FLORA_CELL, reefField, reefDepth } from './seaFlora.js';
import { nearestLand } from './dive.js';

const STYLE = { lateral: 1, vertical: 2, wing: 3, paddle: 4, jet: 5, eel: 6, walk: 7, upright: 8 };
/** every animal: its scan, length (m), how it swims, and for the harpoon its hit points, what it gives, XP */
export const SEA_SPECIES = {
  shark: { name: 'Hammerhead shark', model: 'shark', len: [2.6, 3.3], swim: 'lateral', amp: 0.05, speed: 2.2, hp: 6, predator: true, loot: { seafood: 2, sharkTooth: 1 }, xp: 90, thick: 0.13 },
  dolphin: { name: 'Dolphin', model: 'dolphin', len: [2.0, 2.4], swim: 'vertical', amp: 0.05, speed: 4, safe: true, thick: 0.12, look: { lift: 1.35, twoTone: true, shine: true, rim: 0.7, min: 0.3 } },
  ray: { name: 'Eagle ray', model: 'ray', len: [1.6, 2.3], swim: 'wing', amp: 0.13, speed: 1.1, hp: 3, loot: { seafood: 2 }, xp: 30, thick: 0.3 },
  turtle: { name: 'Sea turtle', model: 'turtle', len: [1.5, 1.9], swim: 'paddle', amp: 0.14, speed: 0.8, safe: true, ashore: 0.25, thick: 0.3, look: { lift: 1.3, rim: 0.65, min: 0.28 } },
  whale: { name: 'Humpback whale', model: 'whale', len: [11, 14], swim: 'vertical', amp: 0.035, speed: 1.6, safe: true, thick: 0.12 },
  octopus: { name: 'Octopus', model: 'octopus', len: [0.8, 1.1], swim: 'jet', amp: 0.06, speed: 0.4, floor: 0.25, hp: 2, loot: { seafood: 1 }, xp: 18, thick: 0.25 },
  squid: { name: 'Squid', model: 'squid', len: [0.45, 0.65], swim: 'jet', amp: 0.05, speed: 0.9, hp: 1, loot: { seafood: 1 }, xp: 12, thick: 0.15 },
  seahorse: { name: 'Seahorse', model: 'seahorse', len: [0.22, 0.3], swim: 'upright', amp: 0.04, speed: 0.1, safe: true, thick: 0.2 },
  moray: { name: 'Moray eel', model: 'moray', len: [1.2, 1.6], swim: 'eel', amp: 0.06, speed: 0.5, floor: 0.08, hp: 2, loot: { seafood: 1 }, xp: 20, thick: 0.08 },
  lobster: { name: 'Lobster', model: 'lobster', len: [0.55, 0.75], swim: 'walk', amp: 0.02, speed: 0.3, floor: 0, hp: 1, loot: { seafood: 1 }, xp: 10, ashore: 0.3, thick: 0.18, look: { lift: 1.25, rim: 0.6, min: 0.25 } },
  hermitcrab: { name: 'Hermit crab', model: 'hermitcrab', len: [0.48, 0.6], swim: 'walk', amp: 0.02, speed: 0.3, floor: 0, hp: 1, loot: { seafood: 1 }, xp: 6, ashore: 0.45, thick: 0.35, look: { lift: 1.35, rim: 0.65, min: 0.28 } },
  anglerfish: { name: 'Anglerfish', model: null, len: [0.7, 1.0], swim: 'lateral', amp: 0.04, speed: 0.35, floor: 0.6, hp: 1, loot: { seafood: 1 }, xp: 25, thick: 0.3 },
  jellyfish: { name: 'Jellyfish', model: null, len: [0.4, 0.7], safe: true, thick: 0.4 },
  cuttlefish: { name: 'Cuttlefish', model: 'cuttlefish', len: [0.35, 0.5], swim: 'jet', amp: 0.04, speed: 0.5, safe: true, thick: 0.2 },
  pufferfish: { name: 'Pufferfish', model: 'pufferfish', len: [0.3, 0.4], swim: 'lateral', amp: 0.03, speed: 0.4, safe: true, thick: 0.35 },
  cowfish: { name: 'Cowfish', model: 'cowfish', len: [0.25, 0.35], swim: 'lateral', amp: 0.03, speed: 0.4, safe: true, thick: 0.3 },
  nudibranch: { name: 'Sea slug', model: 'nudibranch', len: [0.12, 0.16], swim: 'walk', amp: 0.01, speed: 0.03, floor: 0, safe: true, thick: 0.3 },
  seacucumber: { name: 'Sea cucumber', model: 'seacucumber', len: [0.3, 0.4], swim: 'walk', amp: 0.005, speed: 0.02, floor: 0, safe: true, thick: 0.3 },
  nautilus: { name: 'Nautilus', model: 'nautilus', len: [0.22, 0.3], swim: 'jet', amp: 0.03, speed: 0.3, safe: true, thick: 0.4 },
};
/** the school fish: scan, length (m) */
export const SCHOOL_FISH = { parrotfish: 0.5, wrasse: 0.36, angelfish: 0.3, grouper: 0.65 };
export const FISH_NAMES = { parrotfish: 'Parrotfish', wrasse: 'Wrasse', angelfish: 'Angelfish', grouper: 'Grouper' };

const LIFE_CELL = 48, REACH = 105, GONE_MS = 8 * 60 * 1000;
const SHARK = { n: 3, sight: 60, bite: 22, reach: 2.2, charge: 6.2, back: 4.5 };
const POD = { n: 4, after: 6, ring: [6.5, 10] };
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
  if (d > 2 && d < 18 && r(2) < 0.55) put('school', 20, { school: Object.keys(SCHOOL_FISH)[Math.floor(r(3) * 4)] });
  if (d > 5 && d < 22 && r(4) < 0.4) put('school', 21, { school: Object.keys(SCHOOL_FISH)[Math.floor(r(5) * 4)] });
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
  return out;
}

/* ---------- the swimming shader: the scans have no bones ---------- */
const SWIM_GLSL = (instanced) => /* glsl */ `
  {
    float sT = uSwimT${instanced ? ' + dot(instanceMatrix[3].xz, vec2(.31, .17))' : ''};
    float tb = clamp(position.x + .5, 0., 1.);
    float w = sT * 6.2832;
    #if SWIM_STYLE == 1
      transformed.z += sin(w - tb * 4.5) * uSwimA * tb * tb;
    #elif SWIM_STYLE == 2
      transformed.y += sin(w - tb * 3.5) * uSwimA * tb * tb;
    #elif SWIM_STYLE == 3
      float sp = abs(position.z); transformed.y += sin(w - tb * 2.) * uSwimA * sp * sp * 4.;
    #elif SWIM_STYLE == 4
      float fz = max(abs(position.z) - .16, 0.); transformed.y += sin(w + sign(position.x) * 1.4) * uSwimA * fz * 3.;
      transformed.x += cos(w + sign(position.x) * 1.4) * uSwimA * fz * 1.5;
    #elif SWIM_STYLE == 5
      transformed.yz *= 1. + sin(w) * uSwimA * (1. - tb);
      transformed.y += sin(w - tb * 6.) * uSwimA * tb * .8;
      transformed.z += cos(w * .7 - tb * 5.) * uSwimA * tb * .6;
    #elif SWIM_STYLE == 6
      transformed.z += sin(w - tb * 9.) * uSwimA * (.3 + tb);
    #elif SWIM_STYLE == 7
      transformed.y += abs(sin(w * 2. + position.z * 30. + position.x * 20.)) * uSwimA;
    #elif SWIM_STYLE == 8
      transformed.z += sin(w + tb * 3.) * uSwimA * tb;
    #endif
  }`;
/** look: lift (brighter), twoTone (a dark back over a pale belly, as a dolphin's), shine (a wet gloss: Phong) */
function swimMaterial(base, style, u, instanced = false, look = {}) {
  let m = base.clone();
  if (look.shine) { // a wet sheen catching the light from the surface
    const ph = new THREE.MeshPhongMaterial({ map: m.map, color: m.color, side: m.side, shininess: 55, specular: new THREE.Color(0x3a4a50) });
    m.dispose(); m = ph;
  }
  if (look.lift) m.color.multiplyScalar(look.lift);
  m.defines = { ...(m.defines || {}), SWIM_STYLE: STYLE[style] || 0 };
  const extra = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uSwimT, uSwimA;\nvarying float vBodyY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBodyY = position.y;\n' + SWIM_GLSL(instanced));
    if (look.twoTone) sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBodyY;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb *= mix(1.5, .78, smoothstep(-.05, .06, vBodyY)); // (pale belly, dark back)');
  };
  extra.key = 'swim' + style + (instanced ? 'i' : '') + (look.twoTone ? 't' : '') + (look.shine ? 's' : '');
  return causticize(m, extra, { rim: look.rim ?? 0.55, min: look.min ?? 0.22 });
}

/* ---------- made here: the jellyfish and the anglerfish ---------- */
function jellyGeometry() {
  const bell = new THREE.SphereGeometry(0.5, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const parts = [bell];
  for (let k = 0; k < 10; k++) {
    const a = k / 10 * Math.PI * 2, len = 0.9 + (k % 3) * 0.35;
    const t = new THREE.CylinderGeometry(0.012, 0.004, len, 3, 8, true);
    t.translate(Math.cos(a) * 0.36, -len / 2, Math.sin(a) * 0.36);
    parts.push(t);
  }
  const arms = new THREE.CylinderGeometry(0.06, 0.02, 0.7, 6, 6, true); arms.translate(0, -0.35, 0); parts.push(arms);
  let nv = 0; for (const g of parts) nv += g.getAttribute('position').count;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = [];
  let o = 0;
  for (const g0 of parts) {
    const g = g0.index ? g0 : g0;
    pos.set(g.getAttribute('position').array, o * 3); nor.set(g.getAttribute('normal').array, o * 3);
    const ia = g.index.array; for (let i = 0; i < ia.length; i++) idx.push(ia[i] + o);
    o += g.getAttribute('position').count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(idx);
  return geo;
}
function jellyMaterial() {
  const u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uGlow: { value: 0 } }]);
  return new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    vertexShader: /* glsl */ `
      #include <common>
      #include <fog_pars_vertex>
      uniform float uT; varying vec3 vC; varying float vRim, vY;
      void main(){
        vec3 p = position;
        vec3 ip = instanceMatrix[3].xyz;
        float ph = ip.x * .7 + ip.z * .3, pulse = sin(uT * 2.2 + ph);
        if (p.y > -.01) p.xz *= 1. - .14 * pulse * (1. - p.y * 1.4);
        else { float k = -p.y; p.x += sin(uT * 1.3 + ph + k * 3.) * .12 * k; p.z += cos(uT * 1.1 + ph + k * 2.6) * .12 * k; p.y *= 1. + .08 * pulse; }
        vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.);
        vec4 mvPosition = viewMatrix * wp;
        vec3 n = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        vRim = 1. - abs(dot(n, normalize(-mvPosition.xyz)));
        vC = instanceColor; vY = position.y;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      uniform float uGlow;
      varying vec3 vC; varying float vRim, vY;
      void main(){
        float bell = step(-.01, vY);
        float a = (bell > .5 ? .3 + .6 * pow(max(vRim, 0.), 2.) : .6) * (1. + uGlow * .4);
        vec3 c = vC * (bell > .5 ? .7 + 1.2 * pow(max(vRim, 0.), 2.5) : 1.2) * (1. + uGlow * 1.6); // (by night they glow: bioluminescence)
        gl_FragColor = vec4(c, a);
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
/** an anglerfish one unit long, nose at -X: a dark lumpy body, a wide jaw, a fin tail and its glowing lure */
function anglerParts(lureTex) {
  const body = new THREE.SphereGeometry(0.5, 18, 12); body.scale(0.52, 0.42, 0.4); body.translate(-0.05, 0, 0);
  const jaw = new THREE.SphereGeometry(0.5, 14, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5); jaw.scale(0.34, 0.3, 0.34); jaw.translate(-0.3, -0.06, 0);
  const tail = new THREE.ConeGeometry(0.17, 0.36, 8); tail.rotateZ(Math.PI / 2); tail.scale(1, 1, 0.25); tail.translate(0.36, 0, 0);
  const stalk = new THREE.CylinderGeometry(0.012, 0.016, 0.42, 5); stalk.rotateZ(0.7); stalk.translate(-0.3, 0.3, 0);
  const skin = new THREE.MeshLambertMaterial({ color: 0x3a2a24 }), mouth = new THREE.MeshLambertMaterial({ color: 0x1a0f0c });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ color: 0xeaffb0, fog: false }));
  bulb.position.set(-0.47, 0.44, 0);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: lureTex, color: 0xd8ffb0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  halo.scale.setScalar(0.5); halo.position.copy(bulb.position);
  return { parts: [{ geometry: body, material: skin }, { geometry: jaw, material: mouth }, { geometry: tail, material: skin }, { geometry: stalk, material: skin }], bulb, halo };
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
  group.add(jellies);
  const dummy = new THREE.Object3D(), tmpC = new THREE.Color(), v1 = new THREE.Vector3(), ray = new THREE.Ray();
  const JELLY_COLS = [0x8fd8ff, 0xff9fd8, 0xc8a8ff, 0xa8ffe0, 0xffc890];

  /* ---------- school fish: one instanced mesh per kind ---------- */
  const SCHOOL_CAP = 360;
  let fishMesh = null; // kind → [InstancedMesh per part]
  const fishU = { uSwimT: { value: 0 }, uSwimA: { value: 0.07 } };
  function makeFish() {
    fishMesh = {};
    for (const kind of Object.keys(SCHOOL_FISH)) {
      const b = models.get(kind); if (!b) continue;
      fishMesh[kind] = b.parts.map((p) => {
        const mats = (Array.isArray(p.material) ? p.material : [p.material]).map((m) => swimMaterial(m, 'lateral', fishU, true));
        const im = new THREE.InstancedMesh(p.geometry, mats.length > 1 ? mats : mats[0], SCHOOL_CAP);
        im.count = 0; im.frustumCulled = false; group.add(im); return im;
      });
    }
  }
  const schools = [];

  /* ---------- one animal ---------- */
  function body(kind, len) {
    const sp = SEA_SPECIES[kind];
    const holder = new THREE.Group();
    holder.rotation.order = 'YZX';
    const u = { uSwimT: { value: Math.random() * 10 }, uSwimA: { value: sp.amp || 0.03 } };
    let box = new THREE.Box3(new THREE.Vector3(-0.5, -0.2, -0.2), new THREE.Vector3(0.5, 0.2, 0.2)), glow = null;
    if (kind === 'anglerfish') {
      const a = anglerParts(lureTex);
      for (const p of a.parts) holder.add(new THREE.Mesh(p.geometry, swimMaterial(p.material, 'lateral', u)));
      holder.add(a.bulb, a.halo); glow = a;
    } else {
      const b = models.get(sp.model); if (!b) return null;
      box = b.box;
      for (const p of b.parts) {
        const mats = (Array.isArray(p.material) ? p.material : [p.material]).map((m) => swimMaterial(m, sp.swim, u, false, sp.look));
        holder.add(new THREE.Mesh(p.geometry, mats.length > 1 ? mats : mats[0]));
      }
    }
    holder.scale.setScalar(len);
    for (const m of holder.children) { m.castShadow = false; m.receiveShadow = false; }
    group.add(holder);
    return { holder, u, box, glow };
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
        if (e.kind === 'school') { if (fishMesh && fishMesh[e.school]) live.set(key, spawnSchool(key, e)); continue; }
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
      if (a.kind === 'shark' && a.zone) continue; // (a dangerous water's sharks: theirs is the reach of their water, below)
      drop(a);
    }
    // the sharks of a dangerous water you are near
    for (const zn of zonesNear(px, pz, 110)) {
      if (zn.kind !== 'sea') continue;
      for (let k = 0; k < SHARK.n; k++) {
        const key = `shark:${zn.key}:${k}`;
        if (live.has(key) || (gone.get(key) || 0) > now) continue;
        const a0 = k / SHARK.n * Math.PI * 2, rr = zn.r * (0.3 + 0.15 * k);
        const x = zn.x + Math.cos(a0) * rr, z = zn.z + Math.sin(a0) * rr, d = depthAt(x, z);
        if (d < 3) continue;
        const a = make('shark', x, -Math.min(d - 1.2, 3 + k * 1.5), z, { key, zone: zn, ring: rr, ang: a0 });
        if (a) live.set(key, a);
      }
    }
    for (const a of list.slice()) if (a.kind === 'shark' && a.zone && (!a.dead || at - a.deadAt > 90000) && Math.hypot(a.x - px, a.z - pz) > a.zone.r + 220) drop(a);
  }

  /* ---------- school fish: boids (after the classic flocking rules, and oryn-dev's and the simulator's fish) ----------
   * Every fish steers for itself: away from those too close (separation), the way its neighbours go (alignment),
   * toward the middle of them (cohesion), and after the school's leader, which circles the heart of the nearest reef.
   * A swimmer, a diver or a boat close by scatters them; once it has gone they gather again. A fish banks into its
   * turns and tips its nose up and down as it climbs and dives. */
  const BOID = { sight: 3, close: 1.15, sep: 4, ali: 0.9, coh: 0.3, lead: 0.35, top: 2.1, low: 0.55, flee: 5.5, bolt: 4.6 };
  function spawnSchool(key, e) {
    const n = 12 + Math.floor(hash2(e.x | 0, e.z | 0) * 18);
    // home: the richest reef within reach of where the school was put
    let hx = e.x, hz = e.z, best = -1;
    for (let k = 0; k < 12; k++) {
      const a = k * 2.4, r = 3 + k * 2.6, x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r, d = depthAt(x, z);
      if (d < 2.5) continue;
      const v = reefField(x, z) * reefDepth(d) + 0.01;
      if (v > best) { best = v; hx = x; hz = z; }
    }
    const d = depthAt(hx, hz), y0 = -Math.min(d - 1.2, 1.5 + Math.random() * Math.max(0.5, Math.min(6, d - 3)));
    const s = { key, kind: e.school, len: SCHOOL_FISH[e.school], home: { x: hx, z: hz }, orbit: 4 + Math.random() * 7, ang: Math.random() * 6.28, dir: Math.random() < 0.5 ? 1 : -1,
      lead: { x: hx, y: y0, z: hz }, t: Math.random() * 9, scare: 0, members: [] };
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28, r = Math.random() * 2;
      s.members.push({ x: hx + Math.cos(a) * r, y: y0 + (Math.random() - 0.5), z: hz + Math.sin(a) * r, vx: Math.cos(a) * 0.5, vy: 0, vz: Math.sin(a) * 0.5,
        yaw: a, pitch: 0, roll: 0, sc: 0.8 + Math.random() * 0.4 });
    }
    // where the school is as a whole (the scan's reach and the marks go by it)
    s.x = hx; s.z = hz; s.y = y0;
    schools.push(s);
    return s;
  }
  function schoolStep(s, dt, px, py, pz) {
    s.t += dt;
    // the leader goes round the reef's heart, rising and falling a little; slower while the school is scattered
    s.ang += dt * s.dir * (s.scare > 0 ? 0.3 : 1) * 0.95 / s.orbit;
    const lx = s.home.x + Math.cos(s.ang) * s.orbit, lz = s.home.z + Math.sin(s.ang) * s.orbit, fl = floorY(lx, lz);
    s.lead.x = lx; s.lead.z = lz; s.lead.y = Math.min(-1, Math.max(fl + 1.4, fl + 2.2 + Math.sin(s.t * 0.27) * 1.1));
    const M = s.members, n = M.length;
    let cx = 0, cy = 0, cz = 0, scared = false;
    for (let i = 0; i < n; i++) {
      const m = M[i];
      let sx = 0, sy = 0, sz = 0, ax = 0, ay = 0, az = 0, hx = 0, hy = 0, hz = 0, k = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const o = M[j], dx = m.x - o.x, dy = m.y - o.y, dz = m.z - o.z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > BOID.sight * BOID.sight) continue;
        k++; ax += o.vx; ay += o.vy; az += o.vz; hx += o.x; hy += o.y; hz += o.z;
        if (d2 < BOID.close * BOID.close) { const d = Math.sqrt(d2) || 1e-3, f = (BOID.close - d) / d; sx += dx * f; sy += dy * f; sz += dz * f; }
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
      let top = BOID.top;
      if (de < BOID.flee) { const f = (BOID.flee - de) / BOID.flee * 9 / (de || 1); fx += ex * f; fy += ey * f * 0.5; fz += ez * f; top = BOID.bolt; scared = true; }
      // off the floor and below the surface; back from water too shallow
      const ff = floorY(m.x, m.z);
      if (m.y < ff + 0.6) fy += (ff + 0.6 - m.y) * 6;
      if (m.y > -0.7) fy -= (m.y + 0.7) * 6;
      if (-ff < 1.4) { fx += (s.home.x - m.x) * 0.8; fz += (s.home.z - m.z) * 0.8; }
      m.vx += fx * dt; m.vy += fy * dt * 0.6; m.vz += fz * dt;
      const sp = Math.hypot(m.vx, m.vy, m.vz), lim = Math.min(top, Math.max(BOID.low, sp));
      if (sp > 1e-4) { m.vx *= lim / sp; m.vy *= lim / sp; m.vz *= lim / sp; }
      m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
      // bank into the turn, nose with the climb
      const yaw = Math.atan2(m.vx, m.vz), turn = Math.atan2(Math.sin(yaw - m.yaw), Math.cos(yaw - m.yaw));
      m.yaw = yaw;
      m.roll += (Math.max(-0.75, Math.min(0.75, -turn / Math.max(dt, 1e-3) * 0.22)) - m.roll) * Math.min(1, dt * 5);
      m.pitch += (Math.atan2(m.vy, Math.hypot(m.vx, m.vz)) - m.pitch) * Math.min(1, dt * 5);
      cx += m.x; cy += m.y; cz += m.z;
    }
    s.scare = scared ? 2 : Math.max(0, s.scare - dt);
    s.x = cx / n; s.y = cy / n; s.z = cz / n;
  }
  const fishDummy = new THREE.Object3D();
  fishDummy.rotation.order = 'YZX';
  function drawSchools(px, pz) {
    if (!fishMesh) return;
    const counts = {};
    for (const k of Object.keys(fishMesh)) counts[k] = 0;
    for (const s of schools) {
      const ims = fishMesh[s.kind]; if (!ims) continue;
      if (Math.hypot(s.x - px, s.z - pz) > REACH + 30) continue;
      for (const m of s.members) {
        if (counts[s.kind] >= SCHOOL_CAP) break;
        fishDummy.position.set(m.x, m.y, m.z);
        fishDummy.rotation.set(m.roll, m.yaw + Math.PI / 2, -m.pitch);
        fishDummy.scale.setScalar(s.len * m.sc);
        fishDummy.updateMatrix();
        for (const im of ims) im.setMatrixAt(counts[s.kind], fishDummy.matrix);
        counts[s.kind]++;
      }
    }
    for (const [k, ims] of Object.entries(fishMesh)) for (const im of ims) { im.count = counts[k]; im.instanceMatrix.needsUpdate = true; }
  }

  /* ---------- the pod of dolphins round whoever is out on the safe sea ---------- */
  let podT = 0, pod = [], podAng = 0;
  function podStep(dt, ctx, px, pz) {
    const atSea = ctx.atSea && !ctx.inSeaZone && depthAt(px, pz) > 3;
    podT = atSea ? podT + dt : 0;
    if (atSea && podT > POD.after && pod.length === 0 && models.has('dolphin')) {
      const a0 = Math.random() * 6.28;
      for (let k = 0; k < POD.n; k++) {
        const r = 40 + k * 4, x = px + Math.cos(a0) * r, z = pz + Math.sin(a0) * r;
        if (depthAt(x, z) < 2.5) continue;
        const a = make('dolphin', x, -1.2, z, { ring: POD.ring[0] + Math.random() * (POD.ring[1] - POD.ring[0]), lag: k * (Math.PI * 2 / POD.n), leapT: 4 + Math.random() * 9, bob: Math.random() * 6 });
        if (a) pod.push(a);
      }
    }
    if (!pod.length) return;
    podAng += dt * 0.42;
    for (const a of pod.slice()) {
      if (a.state === 'leap') continue; // (flying: leapStep)
      const leaving = !atSea || Math.hypot(a.x - px, a.z - pz) > 160;
      let tx, ty, tz;
      if (leaving) { // off out to sea, and gone
        const ax = a.x - px, az = a.z - pz, d = Math.hypot(ax, az) || 1;
        tx = a.x + ax / d * 10; tz = a.z + az / d * 10; ty = -2;
        if (d > 120) { pod.splice(pod.indexOf(a), 1); drop(a); continue; }
      } else {
        const an = podAng + a.lag;
        tx = px + Math.cos(an) * a.ring; tz = pz + Math.sin(an) * a.ring;
        ty = ctx.diving ? Math.max(ctx.py + 0.6, floorY(tx, tz) + 1) : -0.9 + Math.sin(a.t * 0.8 + a.bob) * 0.35;
        if (depthAt(tx, tz) < 2) { tx = a.x; tz = a.z; }
      }
      a.t += dt;
      steer(a, tx, ty, tz, dt, leaving ? 5 : 4.2, 2.2);
      // now and then one leaps clear (only in water deep enough, near the surface)
      a.leapT -= dt;
      if (!leaving && a.leapT <= 0 && a.y > -2.2 && depthAt(a.x, a.z) > 3) {
        a.leapT = 6 + Math.random() * 10;
        a.state = 'leap'; a.vy = 6 + Math.random() * 1.5; a.speed = 5.5;
        ocean && ocean.spray(a.x, 0.1, a.z, 14, 3.5, 0.6);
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
  function sharkStep(a, dt, ctx, px, pz) {
    const zn = a.zone || (a.zone = { x: a.home.x, z: a.home.z, r: 40, key: 'here' });
    if (a.ring === undefined) { a.ring = 12; a.ang = 0; }
    const inWater = ctx.swimming || ctx.diving;
    const near = Math.hypot(a.x - px, a.y - ctx.py, a.z - pz);
    const hunting = inWater && !ctx.down && ctx.inSeaZone === zn && near < SHARK.sight;
    a.t += dt;
    if (!hunting && a.state !== 'patrol' && a.state !== 'roam') a.state = 'patrol';
    if (hunting && (a.state === 'patrol' || a.state === 'roam')) { a.state = 'stalk'; a.t = 0; ctx.onNotice && ctx.onNotice(a); }
    const py = ctx.py + 0.6;
    if (a.state === 'stalk') { // circling in
      const an = Math.atan2(a.z - pz, a.x - px) + dt * 0.5, r = Math.max(5, 12 - a.t * 1.2);
      steer(a, px + Math.cos(an) * r, py, pz + Math.sin(an) * r, dt, 3.2, 1.6);
      if (a.t > 4 + a.seed % 3) { a.state = 'charge'; a.t = 0; }
    } else if (a.state === 'charge') {
      steer(a, px, py, pz, dt, SHARK.charge, 2.6);
      if (near < SHARK.reach) { ctx.onBite && ctx.onBite(SHARK.bite, a); a.state = 'back'; a.t = 0; a.away = a.yaw + Math.PI * (Math.random() < 0.5 ? 0.8 : -0.8); ocean && a.y > -1.5 && ocean.spray(a.x, 0.1, a.z, 10, 2.5); }
      if (a.t > 6) { a.state = 'stalk'; a.t = 0; }
    } else if (a.state === 'back') {
      const w = a.away === undefined ? a.yaw : a.away; // off again: a hard turn away (swung round, not snapped round)
      steer(a, a.x + Math.sin(w) * 8, a.y - 0.5, a.z + Math.cos(w) * 8, dt, SHARK.back, 3.2);
      if (a.t > 4) { a.state = 'stalk'; a.t = 0; }
    } else { // patrol the ring
      a.ang += dt * 0.08;
      const tx = zn.x + Math.cos(a.ang) * a.ring, tz = zn.z + Math.sin(a.ang) * a.ring, d = depthAt(tx, tz);
      steer(a, tx, -Math.min(Math.max(1.5, d - 1.5), 4 + Math.sin(a.ang * 3) * 1.5), tz, dt, 2, 0.6);
    }
    const fl = floorY(a.x, a.z);
    if (a.y < fl + 0.6) a.y = fl + 0.6;
    if (a.y > -0.55) a.y = -0.55; // the fin may cut the surface
    if (a.y > -0.9 && a.speed > 1.5 && Math.random() < dt * 4) ocean && ocean.spray(a.x, 0.05, a.z, 2, 1.2, 0.3);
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
      a.y = floorY(a.x, a.z) - a.box.min.y * a.len * 0.9 + (sp.floor || 0) * (a.kind === 'octopus' ? 0.3 : 1);
      a.pitch = 0;
    } else if (a.kind === 'seahorse') {
      a.y += Math.sin(a.t * 0.8 + a.seed) * dt * 0.05; a.pitch = Math.PI / 2 - 0.15; a.yaw += dt * 0.1;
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
    a.y += Math.sin(now / 1000 * 1.1 + a.seed) * dt * 0.12;
    a.x += Math.sin(now / 9000 + a.seed) * dt * 0.08; a.z += Math.cos(now / 11000 + a.seed) * dt * 0.08;
    const fl = floorY(a.x, a.z);
    a.y = Math.max(fl + 1.4, Math.min(-1, a.y));
    if ((ctx.diving || ctx.swimming) && Math.hypot(a.x - px, a.y - (ctx.py + 0.8), a.z - pz) < 0.9 && now - stingSaid > 9000) {
      stingSaid = now;
      ctx.onSting && ctx.onSting(a);
    }
  }

  function place(a, now, dt) {
    if (!a.holder) return;
    a.holder.position.set(a.x, a.y, a.z);
    a.holder.rotation.set(a.roll || 0, a.yaw + Math.PI / 2, -a.pitch);
    // the beat follows the pace (a turtle's lazy stroke, a shark's rush)
    a.u.uSwimT.value += dt * (0.5 + Math.min(3, (a.speed || 0) * 0.9));
    if (a.glow) { const k = 0.75 + Math.sin(now / 500 + a.seed) * 0.25; a.glow.halo.material.opacity = k; a.glow.halo.scale.setScalar((0.5 + k * 0.25) * (1 + nightK * 1.2)); }
  }

  /** the points along the body a harpoon can strike */
  function spheres(a) {
    const fx = Math.sin(a.yaw) * Math.cos(a.pitch), fy = Math.sin(a.pitch), fz = Math.cos(a.yaw) * Math.cos(a.pitch);
    const L = a.len, r = Math.max(0.12, L * (a.sp.thick || 0.15));
    return [[0.33, r * 0.9, true], [0, r, false], [-0.3, r * 0.8, false]].map(([k, rr, head]) => ({ c: v1.clone().set(a.x + fx * L * k, a.y + fy * L * k, a.z + fz * L * k), r: rr, head }));
  }

  let scanT = 0, wasNear = false, nightK = 0;
  const api = {
    SEA_SPECIES,
    get list() { return list; },
    get schools() { return schools; },
    get pod() { return pod; },
    /** how long you have been out on the safe sea (s; the pod comes after POD.after) — settable as a testing aid */
    get podT() { return podT; }, set podT(v) { podT = v; },
    get whale() { return whale; },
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
      if (on) models.want();
      if (!fishMesh && models.ready) makeFish();
      scanT += dt;
      if (scanT > 0.5 && models.ready) { scanT = 0; if (on) scan(px, pz); else for (const a of list.slice()) if (a.state !== 'ashore' && a.state !== 'toShore' && a.state !== 'toSea' && !(a.dead && !a.butchered)) drop(a); }
      fishU.uSwimT.value += dt * 1.6;
      { const ey = ctx.swimming || ctx.diving || ctx.atSea ? ctx.py + 0.8 : 1e4; for (const s of schools) schoolStep(s, dt, px, ey, pz); } // (a boat scatters them too)
      drawSchools(px, pz);
      podStep(dt, ctx, px, pz);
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
        else if (a.kind === 'shark') sharkStep(a, dt, ctx, px, pz);
        else if (a.kind !== 'dolphin' && a !== whale) roamStep(a, dt, ctx, px, pz);
        if (a.jelly) {
          if (nj < 80) {
            dummy.position.set(a.x, a.y, a.z); dummy.rotation.set(Math.sin(now / 2000 + a.seed) * 0.15, a.seed, 0); dummy.scale.setScalar(a.len);
            dummy.updateMatrix(); jellies.setMatrixAt(nj, dummy.matrix); jellies.setColorAt(nj, tmpC.set(a.col)); nj++;
          }
          continue;
        }
        place(a, now, dt);
        if (a.mark) {
          const d = Math.hypot(a.x - px, a.z - pz);
          const show = !a.dead && (a.sp.predator ? d < MARK_M && (ctx.swimming || ctx.diving || ctx.atSea) : ctx.harpoon && d < 26 && (ctx.swimming || ctx.diving));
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
      jellies.count = nj; jellies.instanceMatrix.needsUpdate = true; if (jellies.instanceColor) jellies.instanceColor.needsUpdate = true;
      jellyMat.uniforms.uT.value = now / 1000;
      jellyMat.uniforms.uGlow.value = ctx.night || 0;
      nightK = ctx.night || 0;
    },
    /** testing aid: one of a kind right here */
    spawnHere(kind, x, y, z, extra) { return make(kind, x, y, z, extra); },
  };
  return api;
}
