// The old survey automaton: a CC0 model (RobotExpressive by Tomás Laulhé, see
// public/assets/LICENSES.md) loaded with GLTFLoader and put to work standing by a mine mouth.
// It idles on its own clips, turns to watch you, and waves when you come up the road — the first
// moving, textured thing in a world of hand-built low-poly, so its scale, materials, shadows and
// collision circle are all fitted to the game rather than left as the file came.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { sample } from './world.js';

const HEIGHT = 1.78; // metres, hat to heel, a head taller than the hiker
const WAVE_AT = 7.5; // how close you have to come before it lifts a hand
const REACH = 220; // metres: a mine further off than this keeps its automaton unloaded

export function createAutomaton({ scene, P, mines }) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group); group.name ||= 'automaton'; // (?perf names it)
  let mixer = null, clips = {}, model = null, active = null, stand = null, waveCool = 0, ready = false;
  let placeT = 0;

  new GLTFLoader().load('assets/RobotExpressive.glb', (gltf) => {
    const root = gltf.scene;
    // fit it to the world: the file is authored in its own units
    const box = new THREE.Box3().setFromObject(root);
    const h = Math.max(0.001, box.max.y - box.min.y);
    const k = HEIGHT / h;
    root.scale.setScalar(k);
    root.position.y = -box.min.y * k;
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false; // a skinned mesh's own bounds are the rest pose
      // this world is matte and hand-painted: the file's standard materials are swapped for the
      // same Lambert shading every other thing in the game uses, keeping the painted texture
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const lam = mats.map((m) => new THREE.MeshLambertMaterial({
        map: m.map || null, color: m.color ? m.color.clone() : 0xffffff,
        transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest || 0, side: m.side,
      }));
      o.material = Array.isArray(o.material) ? lam : lam[0];
    });
    group.add(root);
    model = root;
    mixer = new THREE.AnimationMixer(root);
    for (const c of gltf.animations) clips[c.name] = mixer.clipAction(c);
    play('Idle');
    ready = true;
  }, undefined, () => { ready = false; }); // a missing asset just means no automaton

  function play(name, { once = false, fade = 0.3 } = {}) {
    const a = clips[name];
    if (!a) return false;
    if (active && active !== a) active.fadeOut(fade);
    a.reset();
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    a.clampWhenFinished = once;
    a.fadeIn(fade).play();
    active = a;
    return true;
  }

  /** stand beside the nearest mine's mouth, on the ground, facing the road */
  function pickSpot() {
    let best = null, bd = REACH;
    for (const m of mines.list) {
      const d = Math.hypot(m.x - P.x, m.z - P.z);
      if (d < bd) { bd = d; best = m; }
    }
    if (!best) return null;
    const side = best.face + Math.PI * 0.66; // off the mouth, and outside the skirt of boulders
    const r = 9.0;
    const x = best.x + Math.sin(side) * r, z = best.z + Math.cos(side) * r;
    return { x, z, y: sample(x, z).h, face: Math.atan2(best.x - x, best.z - z) };
  }

  return {
    get ready() { return ready; },
    /** solid circle for the walker, or none */
    colliders() {
      if (!ready || !stand || !group.visible) return [];
      return [{ x: stand.x, z: stand.z, r: 0.55, top: Infinity }];
    },
    /** the scene object, for tests that need to project or raycast it */
    get object() { return group; },
    /** testing aid */
    debug() {
      let box = null;
      if (ready && model) {
        const b = new THREE.Box3().setFromObject(model);
        box = { min: b.min.toArray().map((v) => +v.toFixed(2)), max: b.max.toArray().map((v) => +v.toFixed(2)) };
      }
      let bone = null, meshPos = null, skinned = 0;
      if (ready && model) {
        const sm = [];
        model.traverse((o) => { if (o.isSkinnedMesh) sm.push(o); });
        skinned = sm.length;
        if (sm[0]) {
          meshPos = sm[0].getWorldPosition(sm[0].position.clone()).toArray().map((v) => +v.toFixed(2));
          const b = sm[0].skeleton && sm[0].skeleton.bones[0];
          if (b) bone = b.getWorldPosition(b.position.clone()).toArray().map((v) => +v.toFixed(2));
        }
      }
      return { ready, visible: group.visible, stand: stand ? { x: +stand.x.toFixed(1), z: +stand.z.toFixed(1), y: +stand.y.toFixed(2), face: +stand.face.toFixed(2) } : null, clip: active ? active.getClip().name : null, box, groupPos: group.position.toArray().map((v) => +v.toFixed(2)), skinned, meshPos, bone };
    },
    update(dt) {
      if (!ready) return;
      if ((placeT -= dt) <= 0) {
        placeT = 1.5;
        const s = pickSpot();
        if (!s) { group.visible = false; stand = null; }
        else {
          stand = s;
          group.visible = true;
          group.position.set(s.x, s.y, s.z);
          group.rotation.y = s.face;
        }
      }
      if (!group.visible) return;
      if (mixer) mixer.update(dt);
      // turn to watch the hiker, and wave the first time they come close
      if (stand) {
        const dx = P.x - stand.x, dz = P.z - stand.z, d = Math.hypot(dx, dz);
        const want = Math.atan2(dx, dz);
        let diff = Math.atan2(Math.sin(want - group.rotation.y), Math.cos(want - group.rotation.y));
        if (d < 14) group.rotation.y += diff * Math.min(1, dt * 2.2);
        waveCool = Math.max(0, waveCool - dt);
        if (d < WAVE_AT && waveCool === 0) {
          waveCool = 14;
          play('Wave', { once: true });
          setTimeout(() => { if (ready) play('Idle'); }, 2400);
        }
      }
    },
  };
}
