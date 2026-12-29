// The rolled land (말려 올라간 단풍 세계), brought together: a scene of its own, as the other side is (../other/index.js), made the
// first time one comes near its way in. land.js says where everything is, bend.js rolls it, groundView.js, treesView.js and
// cloudsView.js draw it; side.js is being there. main.js steps this one or home, never both.
import * as THREE from 'three';
import { AIR } from '../airlight.js';
import { SHADOW_ONLY } from '../layers.js';
import { Q } from '../quality.js';
import { bake, curl, R, C, SHEET, Z0, Z1 } from './land.js';
import { setBend, BEND } from './bend.js';
import { createGround, GU } from './groundView.js';
import { createTrees } from './treesView.js';
import { createClouds } from './cloudsView.js';
import { createDrift } from './driftView.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
/** toward the light: always from one's left and a little ahead as one goes in, low. It does not turn with the land */
export const LIGHT = new THREE.Vector3(0.74, 0.5, 0.22).normalize();
const OPEN_AIR = new THREE.Color(0.66, 0.68, 0.7), IN_AIR = new THREE.Color(0.2, 0.26, 0.31), WHITE_AIR = new THREE.Color(0.86, 0.87, 0.88);

const SKY_V = 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }';
const SKY_F = /* glsl */ `varying vec3 vD; uniform vec3 uSunW, uAirC; uniform float uK, uT, uW; uniform sampler2D uAirNoise;
float nN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.); vec3 far = vec3(.36, .56, .8), c = mix(vec3(.62, .74, .84), far, smoothstep(0., .5, h));
  vec2 q = d.xz / (h + .22) * 1.7 + uT * .004; float n = nN(q) * .5 + nN(q * 2.1 + 3.) * .28 + nN(q * 4.7) * .15 + nN(q * 10.) * .07; c = mix(c, vec3(.96, .95, .93), smoothstep(.5, .74, n) * .85 * smoothstep(.0, .2, h));
  c = mix(uAirC, c, smoothstep(-.02, .16, d.y)); c += vec3(1., .85, .6) * pow(max(dot(d, uSunW), 0.), 24.) * .4; c = mix(c, vec3(.4, .6, .84) * (.94 + .2 * n), uK); c = mix(c, uAirC, uW * (1. - .55 * smoothstep(.1, .9, d.y))); gl_FragColor = vec4(c, 0.); }`;

export function createRollWorld({ renderer }) {
  const scene = new THREE.Scene(); scene.name = 'roll'; scene.fog = new THREE.Fog(IN_AIR.clone(), 40, 5200);
  const hemi = new THREE.HemisphereLight(0x9db4cc, 0x6b4a3a, 0.62 * Math.PI), key = new THREE.DirectionalLight(0xffe2b8, 1.75 * Math.PI);
  const EXT = touch ? 36 : 50, BACK = 160; key.castShadow = true; key.shadow.camera.layers.enable(SHADOW_ONLY); key.shadow.mapSize.set(Q.shadowMap, Q.shadowMap);
  Object.assign(key.shadow.camera, { left: -EXT, right: EXT, top: EXT, bottom: -EXT, near: 1, far: BACK * 2 }); key.shadow.camera.updateProjectionMatrix(); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.5;
  scene.add(hemi, key, key.target); GU.uSunW.value.copy(LIGHT); GU.uSunC.value.setRGB(1.3, 1.1, 0.85);

  const load = (n) => { const t = new THREE.TextureLoader().load('assets/textures/roll/' + n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = touch ? 4 : 8; return t; };
  GU.uLitter.value = load('litter.webp'); GU.uLitterN.value = load('litter-n.webp');
  const skyU = { uSunW: GU.uSunW, uAirC: { value: scene.fog.color }, uK: { value: 1 }, uW: { value: 0 }, uT: GU.uT, uAirNoise: GU.uAirNoise };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({ vertexShader: SKY_V, fragmentShader: SKY_F, uniforms: skyU, side: THREE.BackSide, depthWrite: false, blending: THREE.NoBlending })); dome.frustumCulled = false; dome.renderOrder = 5; scene.add(dome);
  const ground = createGround(scene), trees = createTrees(scene, renderer), clouds = createClouds(scene), drift = createDrift(scene);

  // (for post.js: where the light stands, and how open the sky is)
  const skyLike = { uDir: { value: LIGHT.clone() }, uCover: { value: 0.3 }, uHalo: { value: new THREE.Color(1, 0.8, 0.55) } };
  const v = new THREE.Vector3(), rx = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), LIGHT).normalize(), ry = new THREE.Vector3().crossVectors(LIGHT, rx), texel = (EXT * 2) / Q.shadowMap, f = new THREE.Vector3();
  let pictured = false, mist = 0;
  const set = (o, x, y, z, w) => { o.x = x; o.y = y; o.z = z; o.w = w; };
  return {
    scene, key, hemi, ground, trees, clouds, drift, skyLike, sunColor: new THREE.Color(1.1, 0.9, 0.66), view: 4200,
    /** make what is needed, ms milliseconds of it; true once it is all there */
    prepare(ms = 6) {
      trees.fetch(); clouds.fetch(); if (!bake(ms)) return false; ground.show();
      if (!pictured && GU.uLitter.value.image) { trees.picture(); pictured = true; }
      return pictured && trees.ready && clouds.ready;
    },
    get baked() { return SHEET.rows / ((Z1 - Z0) / 3); },
    /** how closed it is for one at z, and the bend set for them: before anything is placed by it (rolled, unrolled) */
    bend(x, z) { const k = curl(z); setBend(x, Math.max(1e-7, k / R)); return k; },
    /** once a frame, the bend set and the camera placed */
    update(dt, now, x, y, z, camera, whiteout = 0) {
      const k = curl(z), t = (now / 1000) % 20000; camera.updateMatrixWorld();
      ground.update(x, z, t); trees.update(x, z, camera); mist += (clouds.update(x, camera.position) - mist) * Math.min(1, dt * 3); drift.update(dt, x, z, camera, t);
      skyU.uK.value = k;
      const w = Math.max(whiteout, mist * 0.92); skyU.uW.value = w; scene.fog.color.copy(OPEN_AIR).lerp(IN_AIR, k).lerp(WHITE_AIR, w * 0.9); scene.fog.near = 40 * (1 - w); scene.fog.far = (5200 - (1 - k) * 3400) * (1 - w) ** 2 + 26 * w;
      hemi.intensity = (0.62 + (1 - k) * 0.3) * Math.PI;
      // the air: the same at every height (which way is up is not the same everywhere here)
      const L = v.copy(LIGHT).transformDirection(camera.matrixWorldInverse); set(AIR.uAirSun.value, L.x, L.y, L.z, 0.5); L.set(0, 1, 0).transformDirection(camera.matrixWorldInverse); set(AIR.uAirUp.value, L.x, L.y, L.z, 0);
      set(AIR.uAirHalo.value, 0.34, 0.25, 0.15, 1); set(AIR.uAirBand.value, 0.05 * (1 - k), 0.04 * (1 - k), 0.03 * (1 - k), 1e5); set(AIR.uAirFar.value, (860 - 300 * (1 - k)) * (1 - w) ** 2 + 14, 1e9, 0.8, 0); AIR.uCloudA.value.w = 0;
      // the shadow's box: about one, a little ahead, moved a whole texel at a time
      camera.getWorldDirection(f); f.y = 0; if (f.lengthSq() > 1e-4) f.normalize(); v.set(x, y, z).addScaledVector(f, EXT * 0.45);
      const a = v.dot(rx), b = v.dot(ry); v.addScaledVector(rx, Math.round(a / texel) * texel - a).addScaledVector(ry, Math.round(b / texel) * texel - b); key.target.position.copy(v); key.position.copy(v).addScaledVector(LIGHT, BACK);
    },
  };
}
