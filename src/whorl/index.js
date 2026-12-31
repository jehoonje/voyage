// The whorled meadow (휘감긴 초원), brought together: a scene of its own, as the rolled autumn is (../roll/index.js), and stepped by the same hand
// (../roll/side.js). land.js says how it lies, bend.js rolls it, groundView.js and grassView.js draw its grass, treeView.js its one tree.
import * as THREE from 'three';
import { AIR } from '../airlight.js';
import { SHADOW_ONLY } from '../layers.js';
import { Q } from '../quality.js';
import { bake, dayAt, SHEET, NZ } from './land.js';
import { setBend } from './bend.js';
import { createGround, WU } from './groundView.js';
import { createMeadowGrass } from './grassView.js';
import { createTree } from './treeView.js';
import { createMotes } from './motes.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
/** the light where one comes in; further in all of it is dimmed together (dayAt) */
const OWN = { hemi: new THREE.Color(0.4, 0.52, 0.62), hemiG: new THREE.Color(0.2, 0.31, 0.35), key: new THREE.Color(1.75, 1.6, 1.24), amb: new THREE.Color(0.3, 0.37, 0.38), sun: new THREE.Color(0.86, 0.79, 0.56), glow: new THREE.Color(1, 0.94, 0.76) };
const HAZE = new THREE.Color(0.075, 0.125, 0.165);

const SKY_V = 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }';
const SKY_F = 'varying vec3 vD; void main(){ vec3 d = normalize(vD); gl_FragColor = vec4(mix(vec3(.6, .72, .87), vec3(.72, .81, .91), smoothstep(.35, -.05, d.y)), 0.); }'; // (all one sees of it is what shows through the two openings)

export function createWhorlWorld({ renderer }) {
  const scene = new THREE.Scene(); scene.name = 'whorl'; scene.fog = new THREE.Fog(HAZE.clone(), 60, 3000);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, Math.PI), key = new THREE.DirectionalLight(0xffffff, Math.PI);
  const EXT = touch ? 36 : 50, BACK = 160; key.castShadow = true; key.shadow.camera.layers.enable(SHADOW_ONLY); key.shadow.mapSize.set(Q.shadowMap, Q.shadowMap);
  Object.assign(key.shadow.camera, { left: -EXT, right: EXT, top: EXT, bottom: -EXT, near: 1, far: BACK * 2 }); key.shadow.camera.updateProjectionMatrix(); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.5; scene.add(hemi, key, key.target);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({ vertexShader: SKY_V, fragmentShader: SKY_F, side: THREE.BackSide, depthWrite: false, blending: THREE.NoBlending })); dome.frustumCulled = false; dome.renderOrder = 5; scene.add(dome);
  const ground = createGround(scene), grass = createMeadowGrass(scene), tree = createTree(scene), motes = createMotes(scene, WU.uGlow.value);
  const skyLike = { uDir: WU.uSunW, uCover: { value: 0.3 }, uHalo: { value: new THREE.Color(0.8, 0.85, 0.8) } }, sunColor = OWN.glow.clone(), grade = { dusk: 0.12, night: 0, day: 0.8 };
  const v = new THREE.Vector3(), sunAt = WU.uSunW.value, rx = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sunAt).normalize(), ry = new THREE.Vector3().crossVectors(sunAt, rx), texel = (EXT * 2) / Q.shadowMap, f = new THREE.Vector3(), c1 = new THREE.Color(), c2 = new THREE.Color();
  const set = (o, x, y, z, w) => { o.x = x; o.y = y; o.z = z; o.w = w; };
  let day = -1;
  /** how light it is where one stands: the lamps by that; the eye gets used to the dark, half way */
  function lamps(z) {
    const d = dayAt(z), e = d ** 0.45; if (Math.abs(e - day) < 1e-3) return; day = e; WU.uDim.value = 1 / d;
    hemi.color.copy(OWN.hemi).multiplyScalar(e); hemi.groundColor.copy(OWN.hemiG).multiplyScalar(e); key.color.copy(OWN.key).multiplyScalar(e); sunColor.copy(OWN.glow).multiplyScalar(e * 0.8);
    grass.setLight(c1.copy(OWN.amb).multiplyScalar(e), c2.copy(OWN.sun).multiplyScalar(e));
  }
  return {
    scene, key, hemi, ground, grass, tree, motes, skyLike, sunColor, grade, view: 3200,
    take() {}, get settled() { return true; },
    /** make what is needed, ms milliseconds of it; true once it is all there */
    prepare(ms = 6) { if (!bake(ms)) return false; ground.show(); return true; },
    get baked() { return (SHEET.rows + SHEET.done) / (2 * NZ); },
    bend(x) { setBend(x); },
    glow(k) { tree.glow(k); }, get glowing() { return tree.glowing; },
    /** once a frame, the bend set and the camera placed */
    update(dt, now, x, y, z, camera) {
      const t = (now / 1000) % 20000; camera.updateMatrixWorld(); lamps(z);
      ground.update(x, z, t); grass.update(x, z, camera); tree.update(x, z); motes.update(t, 0.12 + 0.88 * tree.glowing, tree.at.x, tree.at.y, tree.at.z, renderer.domElement.height, camera.fov); motes.mesh.visible &&= Math.hypot(tree.at.x - x, tree.at.z - z) < 90;
      // the air: the same at every height (which way is up is not the same everywhere here), and dark: it lies in the shade of all that is overhead
      const L = v.copy(sunAt).transformDirection(camera.matrixWorldInverse);
      set(AIR.uAirSun.value, L.x, L.y, L.z, 0.25); L.set(0, 1, 0).transformDirection(camera.matrixWorldInverse); set(AIR.uAirUp.value, L.x, L.y, L.z, 0);
      set(AIR.uAirHalo.value, 0.1, 0.1, 0.08, 1); set(AIR.uAirBand.value, 0, 0, 0, 1e5); set(AIR.uAirFar.value, 1500, 1e9, 0.5, 0); AIR.uCloudA.value.w = 0; AIR.uLeaL.value.w = 0;
      // the shadow's box: about one, a little ahead, moved a whole texel at a time
      camera.getWorldDirection(f); f.y = 0; if (f.lengthSq() > 1e-4) f.normalize(); v.set(x, y, z).addScaledVector(f, EXT * 0.45);
      const a = v.dot(rx), b = v.dot(ry); v.addScaledVector(rx, Math.round(a / texel) * texel - a).addScaledVector(ry, Math.round(b / texel) * texel - b); key.target.position.copy(v); key.position.copy(v).addScaledVector(sunAt, BACK);
    },
  };
}
