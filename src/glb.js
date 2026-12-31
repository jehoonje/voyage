// One loader for the downloaded CC0 models (public/assets/models, see LICENSES.md): it fetches each
// .glb once, gives it the same matte Lambert shading as the rest of the world, and hands out copies
// scaled to the size the game wants, standing on the ground.
//
//   models.make('scooter', { fit: 'z', size: 1.15 })   // a group 1.15 m long, wheels on y = 0
//   models.make('domeTent', { pick: 'dome-tent-large-azure' })  // one of several takes in one file
//
// Everything is loaded in the background; while a model is still on its way `make` returns null and
// the caller can simply try again next frame (the features that use them rescan anyway).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/** a loader for the game's .glb files: they are packed with meshopt (tools/pack-models.mjs), which this unpacks
 *  (a small WebAssembly decoder: the site's CSP allows it with 'wasm-unsafe-eval', vercel.json) */
export function gltfLoader() {
  const l = new GLTFLoader();
  l.setMeshoptDecoder(MeshoptDecoder);
  return l;
}

/** every model the game draws from a file, and where it comes from */
export const MODEL_FILES = {
  scooter: 'assets/models/scooter.glb',
  quadBike: 'assets/models/quad-bike.glb',
  hovercraft: 'assets/models/hovercraft.glb',
  rowboat: 'assets/models/rowboat.glb',
  motorboat: 'assets/models/motorboat.glb',
  fern: 'assets/models/fern.glb', // the jungle's ferns (grass.js): Poly Haven Fern 02, made into one light rosette by tools/fern.blend.py
  paraglider: 'assets/models/paraglider.glb',
  fishStick: 'assets/models/fish-stick.glb',
  grappleHook: 'assets/models/grapple-hook.glb', // the grapple launcher, in the right hand's space (tools/grapple.blend.py)
  mineEntrance: 'assets/models/mine-entrance.glb',
  oreCart: 'assets/models/ore-cart.glb',
  trackPanel: 'assets/models/track-panel.glb',
  oreMetal: 'assets/models/ore-metal.glb',
  oreStone: 'assets/models/ore-stone.glb',
  oreSulfur: 'assets/models/ore-sulfur.glb',
  crystalCluster: 'assets/models/crystal-cluster.glb',
  pickaxe: 'assets/models/pickaxe.glb',
  lantern: 'assets/models/lantern-storm.glb',
  boulderLarge: 'assets/models/boulder-large.glb',
  rockLichen: 'assets/models/rock-lichen.glb',
  caveMouth: 'assets/models/cave-mouth.glb',
  mineTimber: 'assets/models/mine-timber.glb',
  bellTent: 'assets/models/bell-tent.glb',
  sleepingBag: 'assets/models/sleeping-bag.glb',
  campChair: 'assets/models/camp-chair.glb',
  campLantern: 'assets/models/camp-lantern.glb',
  telescope: 'assets/models/telescope.glb',
  column: 'assets/models/column.glb',
  altarStone: 'assets/models/altar-stone.glb',
  glyphPanel: 'assets/models/glyph-panel.glb',
  rubblePile: 'assets/models/rubble-pile.glb',
  lintel: 'assets/models/lintel.glb',
  brazier: 'assets/models/brazier.glb',
  standingStone: 'assets/models/standing-stone.glb',
  shellScatter: 'assets/models/shell-scatter.glb',
  bottle: 'assets/models/bottle.glb',
  flowersRed: 'assets/models/flowers-red.glb',
  flowersWhite: 'assets/models/flowers-white.glb',
  tulipClump: 'assets/models/tulip-clump.glb',
  clover: 'assets/models/clover.glb',
  berryBush: 'assets/models/berry-bush.glb',
  mushroomGroup: 'assets/models/mushroom-group.glb',
  fruitCactus: 'assets/models/fruit-cactus.glb', // an organ pipe cactus in fruit (tools/flora-bake/fruit-cactus.mjs)
  cairn: 'assets/models/cairn.glb',
  iceCrystal: 'assets/models/ice-crystal.glb',
  stela: 'assets/models/stela.glb',
  grassPatch: 'assets/models/grass-patch.glb',
  treehouse: 'assets/models/treehouse.glb',
  hammock: 'assets/models/hammock.glb',
  spyglass: 'assets/models/spyglass.glb',
  house: 'assets/models/house.glb', // tools/house.blend.py: a log house in three tiers of five steps (homes.js)
};

// the oaks' own bark and leaf materials (vegetation.js TREE_MAT), handed over by chunks.js: models made to stand
// among the trees (materials named bark_vc / leaf_vc) wear them
let TREE_MAT = null;
export function useTreeMaterials(m) { TREE_MAT = m; }

/** the file's own standard materials → the game's matte Lambert, keeping colour and painted texture */
function shade(m) {
  const lam = new THREE.MeshLambertMaterial({
    map: m.map || null,
    color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
    transparent: !!m.transparent, opacity: m.opacity === undefined ? 1 : m.opacity,
    alphaTest: m.alphaTest || 0, side: m.side || THREE.FrontSide,
    emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0x000000),
    emissiveMap: m.emissiveMap || null, emissiveIntensity: m.emissiveIntensity === undefined ? 1 : m.emissiveIntensity,
  });
  lam.name = m.name || '';
  // models restyled to the trees (tools/treehouse.blend.py) carry their shading in vertex colours: keep it
  if (/_vc$/.test(lam.name)) lam.vertexColors = true;
  // the fruiting cactus: its own picture (read as painted, like the land's plants: plantModels.js) and relief
  if (lam.name === 'cactus_vc' && lam.map) { lam.map.colorSpace = THREE.NoColorSpace; lam.map.anisotropy = 4; lam.map.needsUpdate = true; if (m.normalMap) { lam.normalMap = m.normalMap; lam.normalScale.copy(m.normalScale); } }
  return lam;
}

export function createModels(files = MODEL_FILES) {
  const templates = new Map(); // key → { scene, box, size, center }
  const waiting = [];
  let pending = 0, failed = 0;
  const loader = gltfLoader();
  const KEY_OF = Object.fromEntries(Object.keys(files).map((k) => [files[k].split('/').pop().replace('.glb', ''), k]));

  /* Not all at once: a few files at a time, the ones the first minutes need first (rides, the camp, rocks and
     flowers about you), the big ones of rarer places last; and any model the game asks for before its turn
     (make, has, size) jumps the queue. As more models come, this keeps the start quick on a slow phone. */
  const LATE = ['treehouse', 'hammock', 'spyglass', 'stela', 'rowboat', 'motorboat', 'hovercraft', 'glyphPanel', 'altarStone', 'lintel', 'brazier', 'column', 'rubblePile', 'standingStone', 'mineEntrance', 'oreCart', 'trackPanel', 'iceCrystal', 'cairn', 'house'];
  const AT_ONCE = 4;
  let queue = [], active = 0;
  function start() {
    const keys = Object.keys(files).filter((k) => !templates.has(k) && !queue.includes(k));
    keys.sort((a, b) => LATE.indexOf(a) - LATE.indexOf(b)); // (not late: -1, first)
    pending += keys.length;
    queue.push(...keys);
    pump();
  }
  /** the game wants this one now: to the front of the queue */
  const wanted = new Set(), lost = new Set(); let onWait = null; // models the game asked for and is waiting on (a little "loading" note)
  function hurry(key) {
    if (files[key] && !wanted.has(key) && !lost.has(key)) { // (one that would not come is not waited for)
      wanted.add(key); if (onWait) onWait(wanted.size); }
    const i = queue.indexOf(key);
    if (i > 0) { queue.splice(i, 1); queue.unshift(key); }
  }
  function pump() {
    while (active < AT_ONCE && queue.length) {
      const key = queue.shift(), url = files[key];
      active++;
      loader.load(url, (gltf) => { active--; pending--; onLoad(key, gltf); pump(); },
        undefined, () => { active--; pending--; failed++; lost.add(key); if (wanted.delete(key) && onWait) onWait(wanted.size); if (pending === 0) while (waiting.length) waiting.shift()(); pump(); });
    }
  }
  function onLoad(key, gltf) {
      const root = gltf.scene;
      const mats = new Map(); // the same file material used by several meshes stays one material
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
        const swap = (m) => {
          // bark and leaves made to match the forest wear the forest's very materials (wind, rim light, snow)
          if (TREE_MAT && (m.name === 'bark_vc' || m.name === 'leaf_vc')) {
            // those materials fade trees the camera looks through by a per-tree value; this one is always whole
            const g = o.geometry;
            if (!g.attributes.aFade) g.setAttribute('aFade', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
            if (m.name === 'bark_vc') return TREE_MAT.bark;
            o.customDepthMaterial = TREE_MAT.leaf.userData.depth; // leaf-shaped shadows
            return TREE_MAT.leaf;
          }
          if (!mats.has(m)) mats.set(m, shade(m));
          return mats.get(m);
        };
        o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
        if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      });
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      templates.set(key, { scene: root, box, size, center, clips: gltf.animations || [] });
      if (wanted.delete(key) && onWait) onWait(wanted.size);
      if (pending === 0) while (waiting.length) waiting.shift()(); // everyone is in: hand out the callbacks
  }

  const size = (key) => {
    const t = templates.get(key);
    if (!t) hurry(key);
    return t ? { x: t.size.x, y: t.size.y, z: t.size.z } : null;
  };

  /**
   * A fresh copy of a model, standing on y = 0 and centred on its own footprint.
   * fit: 'x' | 'y' | 'z'  the axis whose size is set;  size: metres.
   * yaw: radians about y.  sink: metres to drop it into the ground (rocks, tufts).
   */
  function make(key, { fit = 'y', size: to = 1, yaw = 0, sink = 0, center = true, ground = true, only = null, pick = null, tint = 0, paint = 0, raw = false } = {}) {
    const t = templates.get(key);
    if (!t) { hurry(key); return null; }
    const g = new THREE.Group();
    const inst = t.scene.clone(true);
    // a file that holds several takes of one thing (four colourways of a tent): keep the named one
    let box = t.box, mid = t.center;
    if (pick) {
      const drop = [];
      inst.traverse((o) => { if (o.isMesh && !(o.name || '').startsWith(pick)) drop.push(o); });
      if (drop.length) {
        for (const o of drop) o.removeFromParent();
        box = new THREE.Box3().setFromObject(inst);
        mid = box.getCenter(new THREE.Vector3());
      }
    }
    const span = box.getSize(new THREE.Vector3());
    inst.position.set(center ? -mid.x : 0, ground ? -box.min.y : -mid.y, center ? -mid.z : 0);
    const k = to / Math.max(1e-6, fit === 'x' ? span.x : fit === 'z' ? span.z : span.y);
    inst.scale.setScalar(k);
    if (raw) { inst.position.set(0, 0, 0); inst.scale.setScalar(1); } // modelled in place, at its own size
    g.add(inst);
    g.rotation.y = yaw;
    if (sink) g.position.y = -sink;
    if (tint) { // this copy gets its own materials, brightened (the same file elsewhere stays as it is)
      inst.traverse((o) => {
        if (!o.isMesh) return;
        const swap = (m) => { const c = m.clone(); c.color.multiplyScalar(tint); return c; };
        o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
      });
    }
    if (paint) { // …or weathered: the whole copy's colour multiplied toward a stone/rust tone, keeping its pattern
      const tone = new THREE.Color(paint);
      inst.traverse((o) => {
        if (!o.isMesh) return;
        const swap = (m) => { const c = m.clone(); c.color = c.color.clone().multiply(tone); return c; };
        o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
      });
    }
    if (only) { // keep just the parts whose material is named here (a model's timber, without its rock)
      inst.traverse((o) => {
        if (!o.isMesh) return;
        const name = (o.material && o.material.name) || '';
        o.visible = only.includes(name);
      });
    }
    g.userData.model = key;
    g.userData.size = { x: span.x * k, y: span.y * k, z: span.z * k };
    return g;
  }

  /** every node under a made model whose name starts with one of the given words (wheels, fans) */
  function parts(group, ...prefixes) {
    const out = [];
    group.traverse((o) => {
      if (o === group || !o.name) return;
      if (prefixes.some((p) => o.name.toLowerCase().startsWith(p))) out.push(o);
    });
    return out;
  }

  /** the world box of a made model, once it is where it will be */
  function boxOf(group) {
    group.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(group);
  }

  /** testing aid: register a stand-in template so a test can build objects without the network */
  function install(key, group, clips = []) {
    const box = new THREE.Box3().setFromObject(group);
    templates.set(key, { scene: group, box, size: box.getSize(new THREE.Vector3()), center: box.getCenter(new THREE.Vector3()), clips });
  }

  return {
    install, start,
    /** f(n): how many models the game is waiting on now (0: none) */
    onWaiting(f) { onWait = f; },
    get ready() { return templates.size > 0 && pending === 0; },
    get loaded() { return templates.size; },
    /** how many the game has asked for and not had yet */
    get wanted() { return wanted.size; },
    get failed() { return failed; },
    size, make, parts, boxOf,
    has: (key) => { if (templates.has(key)) return true; hurry(key); return false; },
    /** the animation clips that came with a model (an animated barrel, a swinging lantern) */
    clips: (key) => { const t = templates.get(key); return (t && t.clips) || []; },
    /** call when every model is in (or has failed) */
    whenReady(fn) {
      if (pending === 0) fn();
      else waiting.push(fn);
    },
    keys: () => [...templates.keys()],
  };
}

/** the one shared instance the game uses (it starts loading only in a browser: tests install stand-ins) */
export const models = createModels();
if (typeof window !== 'undefined' && typeof document !== 'undefined') models.start();
