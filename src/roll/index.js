// The rolled land (말려 올라간 단풍 세계), brought together: a scene of its own, as the other side is (../other/index.js), made the
// first time one comes near its way in. land.js says where everything is, bend.js rolls it, groundView.js, treesView.js and
// cloudsView.js draw it; side.js is being there. main.js steps this one or home, never both.
import * as THREE from 'three';
import { AIR } from '../airlight.js';
import { SHADOW_ONLY } from '../layers.js';
import { Q } from '../quality.js';
import { bake, R, SHEET, Z0, Z1 } from './land.js';
import { setBend } from './bend.js';
import { createGround, GU } from './groundView.js';
import { createTrees } from './treesView.js';
import { createClouds } from './cloudsView.js';
import { createDrift } from './driftView.js';
import { createVerge } from './verge.js';
import { TURN } from './gate.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
/** toward the light in here: low, from behind one who has just come in and to the side home's sun was on (z), so that the land that goes up ahead
 *  is lit. It does not turn with the land. */
export const LIGHT = new THREE.Vector3(-0.56, 0.5, -0.6).normalize();
const IN_AIR = new THREE.Color(0.35, 0.35, 0.37);
const OWN = { hemi: new THREE.Color(0x9db4cc).multiplyScalar(0.76), hemiG: new THREE.Color(0.6, 0.43, 0.34).multiplyScalar(0.95), key: new THREE.Color(0xffe2b8).multiplyScalar(1.75), amb: new THREE.Color(0.5, 0.48, 0.47), sun: new THREE.Color(0.58, 0.49, 0.36), glow: new THREE.Color(1.1, 0.9, 0.66), halo: [0.34, 0.25, 0.15] };

const SKY_V = 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }';
const SKY_F = /* glsl */ `varying vec3 vD; uniform float uT; uniform sampler2D uAirNoise;
float nN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
void main(){ vec3 d = normalize(vD); vec2 q = d.xz / (max(d.y, 0.) + .22) * 1.7 + uT * .004; float n = nN(q) * .5 + nN(q * 2.1 + 3.) * .28 + nN(q * 4.7) * .15 + nN(q * 10.) * .07; gl_FragColor = vec4(vec3(.4, .6, .84) * (.94 + .2 * n), 0.); }`; // (all one sees of it is what shows through the two openings)

export function createRollWorld({ renderer, env }) {
  const scene = new THREE.Scene(); scene.name = 'roll'; scene.fog = new THREE.Fog(IN_AIR.clone(), 40, 5200);
  const hemi = new THREE.HemisphereLight(0x9db4cc, 0x6b4a3a, 0.62 * Math.PI), key = new THREE.DirectionalLight(0xffe2b8, Math.PI);
  const EXT = touch ? 36 : 50, BACK = 160; key.castShadow = true; key.shadow.camera.layers.enable(SHADOW_ONLY); key.shadow.mapSize.set(Q.shadowMap, Q.shadowMap);
  Object.assign(key.shadow.camera, { left: -EXT, right: EXT, top: EXT, bottom: -EXT, near: 1, far: BACK * 2 }); key.shadow.camera.updateProjectionMatrix(); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.5;
  hemi.intensity = key.intensity = Math.PI; hemi.color.copy(OWN.hemi); hemi.groundColor.copy(OWN.hemiG); key.color.copy(OWN.key); scene.add(hemi, key, key.target); GU.uSunW.value.copy(LIGHT); GU.uSunC.value.setRGB(1.3, 1.1, 0.85);

  const load = (n) => { const t = new THREE.TextureLoader().load('assets/textures/roll/' + n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = touch ? 4 : 8; return t; };
  GU.uLitter.value = load('litter.webp'); GU.uLitterN.value = load('litter-n.webp');
  const skyU = { uT: GU.uT, uAirNoise: GU.uAirNoise };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({ vertexShader: SKY_V, fragmentShader: SKY_F, uniforms: skyU, side: THREE.BackSide, depthWrite: false, blending: THREE.NoBlending })); dome.frustumCulled = false; dome.renderOrder = 5; scene.add(dome);
  const ground = createGround(scene), trees = createTrees(scene, renderer), clouds = createClouds(scene, renderer), drift = createDrift(scene), verge = createVerge(scene); verge.setLight(OWN.amb, OWN.sun);

  // (for post.js: where the light stands, and how open the sky is)
  const skyLike = { uDir: GU.uSunW, uCover: { value: 0.3 }, uHalo: { value: new THREE.Color(1, 0.8, 0.55) } };
  const v = new THREE.Vector3(), sunAt = GU.uSunW.value, UP = new THREE.Vector3(0, 1, 0), rx = new THREE.Vector3(), ry = new THREE.Vector3(), texel = (EXT * 2) / Q.shadowMap, f = new THREE.Vector3();
  let pictured = false, mist = 0;
  const aim = () => { rx.crossVectors(UP, sunAt).normalize(); ry.crossVectors(sunAt, rx); }; aim();
  // its own light, always day, whatever the hour at home
  const sunColor = OWN.glow, grade = { dusk: 0.3, night: 0, day: 0.7 };
  /** just before one comes in: the light falls from the side home's sun was on */
  function take() { const d = env.skyUniforms.uDir.value; sunAt.copy(LIGHT); if (Math.cos(Math.atan2(d.x, d.z) + TURN()) > 0) sunAt.z *= -1; aim(); }
  /** what the lakes mirror of the sky: the clouds that look largest from here, as balls of light (lakes.js) */
  function lakes() {
    const l = clouds.list, P = ground.puffs; if (!l.length) return; if (!lakes.by) lakes.by = l.slice(); lakes.by.sort((a, b) => b.size / b.d - a.size / a.d);
    P.forEach((o, i) => { const c = lakes.by[i], q = c.mesh.matrix.elements, m = c.B.mid, r = clouds.group.visible ? c.size * c.B.rad * 0.72 * c.own.uShow.value : 0; o.set(q[0] * m.x + q[4] * m.y + q[8] * m.z + q[12], q[1] * m.x + q[5] * m.y + q[9] * m.z + q[13], q[2] * m.x + q[6] * m.y + q[10] * m.z + q[14], r); });
    const u = ground.waterMat.uniforms; u.uSunCol.value.copy(sunColor); u.uOver.value.copy(OVER); u.uUnder_.value.copy(scene.fog.color);
  }
  const OVER = new THREE.Color(0.42, 0.52, 0.66);
  const set = (o, x, y, z, w) => { o.x = x; o.y = y; o.z = z; o.w = w; };
  return {
    scene, key, hemi, ground, trees, clouds, drift, verge, skyLike, sunColor, grade, take, view: 4200,
    /** make what is needed, ms milliseconds of it; true once it is all there */
    prepare(ms = 6) {
      trees.fetch(); clouds.fetch(); if (!bake(ms)) return false; ground.show();
      if (!pictured && GU.uLitter.value.image && GU.uLitterN.value.image) { trees.picture(); pictured = true; }
      return pictured && trees.ready && clouds.ready;
    },
    get baked() { return SHEET.rows / ((Z1 - Z0) / 3); },
    /** the bend set for one at x: before anything is placed by it (rolled, unrolled) */
    bend(x) { setBend(x, 1 / R); },
    /** all of it is there to be seen from where one stands (its clouds' pictures are the last) */
    get settled() { return trees.ready && clouds.settled; },
    /** once a frame, the bend set and the camera placed */
    update(dt, now, x, y, z, camera) {
      const t = (now / 1000) % 20000; camera.updateMatrixWorld();
      ground.update(x, z, t); trees.update(x, z, camera); mist += (clouds.update(x, camera) - mist) * Math.min(1, dt * 3); drift.update(dt, x, z, camera, t); lakes(); verge.update(x, z, camera);
      // the air: the same at every height (which way is up is not the same everywhere here)
      const w = mist * 0.92, L = v.copy(sunAt).transformDirection(camera.matrixWorldInverse); scene.fog.near = 40 * (1 - w); scene.fog.far = 5200 * (1 - w) ** 2 + 26 * w;
      set(AIR.uAirSun.value, L.x, L.y, L.z, 0.5); L.set(0, 1, 0).transformDirection(camera.matrixWorldInverse); set(AIR.uAirUp.value, L.x, L.y, L.z, 0);
      set(AIR.uAirHalo.value, ...OWN.halo, 1); set(AIR.uAirBand.value, 0, 0, 0, 1e5); set(AIR.uAirFar.value, 860 * (1 - w) ** 2 + 14, 1e9, 0.8, 0); AIR.uCloudA.value.w = 0;
      // the shadow's box: about one, a little ahead, moved a whole texel at a time
      camera.getWorldDirection(f); f.y = 0; if (f.lengthSq() > 1e-4) f.normalize(); v.set(x, y, z).addScaledVector(f, EXT * 0.45);
      const a = v.dot(rx), b = v.dot(ry); v.addScaledVector(rx, Math.round(a / texel) * texel - a).addScaledVector(ry, Math.round(b / texel) * texel - b); key.target.position.copy(v); key.position.copy(v).addScaledVector(sunAt, BACK);
    },
  };
}
