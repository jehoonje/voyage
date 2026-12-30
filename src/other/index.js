// The other side (다른 세계), brought together: a scene of its own, apart from the one at home, made the first time a
// lens begins to open and kept after that. land.js says where everything is; sky.js, ground.js, rocks.js, whirls.js and
// silver.js draw it, growthView.js what grows there, driftView.js what is up in its air, wildView.js what lives low on it; gate.js is how one comes and goes. main.js steps this one or home, never both.
import * as THREE from 'three';
import { AIR } from '../airlight.js';
import { SHADOW_ONLY } from '../layers.js';
import { Q } from '../quality.js';
import { createOtherSky, SKY } from './sky.js';
import { createGround, OU, VIEW, SMALL, SEG } from './ground.js';
import { createRocks } from './rocks.js';
import { createStand } from './stand.js';
import { createWhirls } from './whirls.js';
import { createSilver } from './silver.js';
import { createCave } from './caveView.js';
import { createGrowth } from './growthView.js';
import { createDrift } from './driftView.js';
import { createWild } from './wildView.js';
import { createVale } from './valeView.js';
import { giftSuit } from '../wingsuit.js';
import { land, keepIn, LIGHT, SILVER, LANDING } from './land.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const HERE = {};
export const FOG = { near: 90, far: 2300 };

export function createOtherWorld({ renderer, models = null, warm = null }) {
  const scene = new THREE.Scene(); scene.name = 'other';
  scene.background = new THREE.Color(...SKY.haze); scene.fog = new THREE.Fog(new THREE.Color(...SKY.haze), FOG.near, FOG.far);
  const hemi = new THREE.HemisphereLight(0xa08be8, 0x4a3a86, 0.92 * Math.PI);
  const key = new THREE.DirectionalLight(0xffdcf2, 2.1 * Math.PI), fill = new THREE.DirectionalLight(0x9f8cff, 0.32 * Math.PI);
  const EXT = touch ? 34 : 48, BACK = 260;
  key.castShadow = true; key.shadow.camera.layers.enable(SHADOW_ONLY); key.shadow.mapSize.set(Q.shadowMap, Q.shadowMap);
  Object.assign(key.shadow.camera, { left: -EXT, right: EXT, top: EXT, bottom: -EXT, near: 1, far: BACK * 2 }); key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0005; key.shadow.normalBias = 0.4; fill.position.set(0.3, 0.6, 1);
  scene.add(hemi, key, key.target, fill, fill.target);

  const sky = createOtherSky(renderer); scene.add(sky.dome);
  const blank = new THREE.WebGLCubeRenderTarget(4).texture; // (until there is a picture of home)
  const ground = createGround(scene, sky), rocks = createRocks(scene, models), whirls = createWhirls(scene), silver = createSilver(scene, sky, blank), cave = createCave(scene, sky), growth = createGrowth(scene, sky), drift = createDrift(scene, sky), wild = createWild(scene, sky), vale = createVale(scene, sky, { light: cave.light, gift: giftSuit, warm });
  silver.setHome(blank, 0);

  const L = new THREE.Vector3(...LIGHT), v = new THREE.Vector3(), rx = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), L).normalize(), ry = new THREE.Vector3().crossVectors(L, rx), f = new THREE.Vector3();
  const sun = new THREE.Color(1, 0.84, 1.02), texel = (EXT * 2) / Q.shadowMap;
  let flash = 0;

  /** the air everything is seen through (airlight.js: shared with home, so set each frame by whoever is on) */
  function air(camera) {
    const set = (o, x, y, z, w) => { o.x = x; o.y = y; o.z = z; o.w = w; };
    v.copy(L).transformDirection(camera.matrixWorldInverse); set(AIR.uAirSun.value, v.x, v.y, v.z, 0.75);
    v.set(0, 1, 0).transformDirection(camera.matrixWorldInverse); set(AIR.uAirUp.value, v.x, v.y, v.z, camera.position.y);
    set(AIR.uAirHalo.value, 0.62 + flash, 0.44 + flash, 0.7 + flash, 1); set(AIR.uAirBand.value, 0.1, 0.05, 0.1, 6); set(AIR.uAirFar.value, 7400, 58, 0.12, 0);
    AIR.uCloudA.value.w = 0; // (no cloud's shadow comes this far)
  }
  const inv = new THREE.Matrix4();
  return {
    scene, sky, blank, key, ground, rocks, whirls, silver, cave, growth, drift, wild, vale, light: { day: 0.75, night: 0.25, dusk: 0.4 }, sunColor: sun, view: VIEW,
    /** for physics.js: the ground, and the rock on it (stand.js) */
    world: createStand(SMALL / SEG),
    /** make what is needed to stand at (x, z), ms milliseconds of it; true once it is all there */
    prepare(x, z, ms = 8, sky_ = 1) {
      if (!rocks.make(ms) || !growth.make(ms) || !drift.make(ms) || !wild.make(ms) || !vale.make(x, z, ms)) return false; const a = sky.bake(sky_); rocks.update(x, z); growth.update(x, z); drift.place(x, z); wild.place(x, z); const b = ground.update(x, z, ms); whirls.update(0, x, z, 900); return a && b;
    },
    get ready() { return sky.ready && ground.shown > 0; },
    /** once a frame, before it is drawn. fl: how bright the lens flashes; pulse: how it shivers; rush: 0..1, how fast one goes by
     *  (the land has to be made that much sooner) */
    update(dt, now, x, y, z, camera, fl = 0, pulse = 0, fast = false, rush = 0) {
      flash = fl * 0.3; OU.uT.value = (now / 1000) % 20000; OU.uEye.value.copy(camera.position); OU.uFlash.value = fl * 0.35; sky.uniforms.uFlash.value = fl * 0.12;
      if (!sky.ready) sky.bake(1);
      camera.updateMatrixWorld(); inv.copy(camera.matrixWorld).invert(); camera.matrixWorldInverse.copy(inv);
      scene.fog.color.setRGB(...SKY.haze); scene.fog.near = FOG.near; scene.fog.far = FOG.far; // (under its sea the water has its own: side.js)
      sky.update(now, camera); { const c = camera.position; ground.update(x, z, 4 + 3 * rush, y - Math.max(0, land(x, z, HERE).h, land(c.x, c.z, HERE).h)); } rocks.update(x, z, fast); growth.update(x, z, renderer.domElement.height, fast, rush); drift.place(x, z); if (!fast) wild.place(x, z);
      if (!fast) whirls.update(dt, x, z, renderer.domElement.height * 0.9); silver.update(now, fl, pulse); cave.update(dt, x, z, renderer.domElement.height); vale.update(dt, x, z, camera, renderer.domElement.height * 0.9); air(camera);
      hemi.intensity = (0.92 + fl * 0.9) * Math.PI;
      // the shadow's box: about you, a little ahead, moved a whole texel at a time
      camera.getWorldDirection(f); f.y = 0; if (f.lengthSq() > 1e-4) f.normalize(); v.set(x, y, z).addScaledVector(f, EXT * 0.4);
      const a = v.dot(rx), b = v.dot(ry); v.addScaledVector(rx, Math.round(a / texel) * texel - a).addScaledVector(ry, Math.round(b / texel) * texel - b);
      key.target.position.copy(v); key.position.copy(v).addScaledVector(L, BACK);
    },
    /** the eye is under its sea: what lies on the land and the water's top is not seen from there */
    submerged(on) { ground.mist.visible = !on; whirls.group.visible = !on; },
    /** where one may go (land.js keepIn) */
    hold: keepIn,
    landing: { ...LANDING, y: land(LANDING.x, LANDING.z).h }, lens: { x: SILVER.x, z: SILVER.z, cy: SILVER.cy, r: SILVER.r },
  };
}
