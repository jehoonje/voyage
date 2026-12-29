// The rolled land (말려 올라간 단풍 세계), brought together: a scene of its own, as the other side is (../other/index.js), made the
// first time one comes near its way in. land.js says where everything is, bend.js rolls it, groundView.js, treesView.js and
// cloudsView.js draw it; side.js is being there. main.js steps this one or home, never both.
import * as THREE from 'three';
import { AIR } from '../airlight.js';
import { SHADOW_ONLY } from '../layers.js';
import { SKY_SHADERS } from '../sky.js';
import { Q } from '../quality.js';
import { sstep } from '../noise.js';
import { bake, R, SHEET, Z0, Z1 } from './land.js';
import { setBend, BEND } from './bend.js';
import { createGround, GU } from './groundView.js';
import { createTrees } from './treesView.js';
import { createClouds } from './cloudsView.js';
import { createDrift } from './driftView.js';
import { createVerge } from './verge.js';
import { TURN } from './gate.js';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
/** toward the light in here: low, from behind one who has just come in and to the side home's sun was on (z), so that the land that goes up ahead
 *  is lit. It does not turn with the land. LOW, HIGH: how high home's may stand as one comes in (its y) */
export const LIGHT = new THREE.Vector3(-0.56, 0.5, -0.6).normalize(), LOW = 0.36, HIGH = 0.86;
const OPEN_AIR = new THREE.Color(0.66, 0.68, 0.7), IN_AIR = new THREE.Color(0.35, 0.35, 0.37);
const OWN = { hemi: new THREE.Color(0x9db4cc).multiplyScalar(0.76), hemiG: new THREE.Color(0.6, 0.43, 0.34).multiplyScalar(0.95), key: new THREE.Color(0xffe2b8).multiplyScalar(1.75), amb: new THREE.Color(0.5, 0.48, 0.47), sun: new THREE.Color(0.58, 0.49, 0.36), glow: new THREE.Color(1.1, 0.9, 0.66), halo: [0.34, 0.25, 0.15] };

const SKY_V = 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }';
const SKY_F = /* glsl */ `varying vec3 vD; uniform vec3 uSunW, uAirC; uniform float uK, uT; uniform sampler2D uAirNoise;
float nN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.); vec3 far = vec3(.36, .56, .8), c = mix(vec3(.62, .74, .84), far, smoothstep(0., .5, h));
  vec2 q = d.xz / (h + .22) * 1.7 + uT * .004; float n = nN(q) * .5 + nN(q * 2.1 + 3.) * .28 + nN(q * 4.7) * .15 + nN(q * 10.) * .07; c = mix(c, vec3(.96, .95, .93), smoothstep(.5, .74, n) * .85 * smoothstep(.0, .2, h));
  c = mix(uAirC, c, smoothstep(-.02, .16, d.y)); c += vec3(1., .85, .6) * pow(max(dot(d, uSunW), 0.), 24.) * .4; c = mix(c, vec3(.4, .6, .84) * (.94 + .2 * n), uK); gl_FragColor = vec4(c, 0.); }`;

export function createRollWorld({ renderer, env }) {
  const scene = new THREE.Scene(); scene.name = 'roll'; scene.fog = new THREE.Fog(IN_AIR.clone(), 40, 5200);
  const hemi = new THREE.HemisphereLight(0x9db4cc, 0x6b4a3a, 0.62 * Math.PI), key = new THREE.DirectionalLight(0xffe2b8, Math.PI);
  const EXT = touch ? 36 : 50, BACK = 160; key.castShadow = true; key.shadow.camera.layers.enable(SHADOW_ONLY); key.shadow.mapSize.set(Q.shadowMap, Q.shadowMap);
  Object.assign(key.shadow.camera, { left: -EXT, right: EXT, top: EXT, bottom: -EXT, near: 1, far: BACK * 2 }); key.shadow.camera.updateProjectionMatrix(); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.5;
  scene.add(hemi, key, key.target); GU.uSunW.value.copy(LIGHT); GU.uSunC.value.setRGB(1.3, 1.1, 0.85);

  const load = (n) => { const t = new THREE.TextureLoader().load('assets/textures/roll/' + n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = touch ? 4 : 8; return t; };
  GU.uLitter.value = load('litter.webp'); GU.uLitterN.value = load('litter-n.webp');
  const skyU = { uSunW: GU.uSunW, uAirC: { value: scene.fog.color }, uK: { value: 1 }, uT: GU.uT, uAirNoise: GU.uAirNoise };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({ vertexShader: SKY_V, fragmentShader: SKY_F, uniforms: skyU, side: THREE.BackSide, depthWrite: false, blending: THREE.NoBlending })); dome.frustumCulled = false; dome.renderOrder = 5; scene.add(dome);
  // home's own sky, just as one left it, turned with the road: over that one, as long as the land lies open
  const skyMat = new THREE.ShaderMaterial({ uniforms: env.skyUniforms, vertexShader: SKY_SHADERS.vert(), fragmentShader: SKY_SHADERS.frag(), side: THREE.BackSide, depthWrite: false, fog: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor, blendAlpha: 1 });
  const homeSky = new THREE.Mesh(new THREE.SphereGeometry(280, 48, 24), skyMat); homeSky.frustumCulled = false; homeSky.renderOrder = 900; homeSky.name = 'roll-home-sky'; scene.add(homeSky);
  const ground = createGround(scene), trees = createTrees(scene, renderer), clouds = createClouds(scene, renderer), drift = createDrift(scene), verge = createVerge(scene);

  // (for post.js: where the light stands, and how open the sky is)
  const skyLike = { uDir: GU.uSunW, uCover: { value: 0.3 }, uHalo: { value: new THREE.Color(1, 0.8, 0.55) } };
  const v = new THREE.Vector3(), sunAt = GU.uSunW.value, UP = new THREE.Vector3(0, 1, 0), rx = new THREE.Vector3(), ry = new THREE.Vector3(), texel = (EXT * 2) / Q.shadowMap, f = new THREE.Vector3();
  let pictured = false, mist = 0, k = 1;
  const aim = () => { rx.crossVectors(UP, sunAt).normalize(); ry.crossVectors(sunAt, rx); }; aim();
  // home as one left it: its light, its air and the hour of it. With the land still flat it is all like that in here; as it curls up it turns into
  // the light in here, which is always day
  const H = { hemi: new THREE.Color(), hemiG: new THREE.Color(), key: new THREE.Color(), amb: new THREE.Color(), sun: new THREE.Color(), glow: new THREE.Color(), fog: new THREE.Color(), near: 55, far: 190, halo: [0, 0, 0], band: [0, 0, 0], sunK: 0.5, blue: 1, seen: 2900, dusk: 0, night: 0, day: 1, dir: LIGHT.clone() }, own = LIGHT.clone(); let aimed = 1;
  const amb = new THREE.Color(), sun = new THREE.Color(), sunColor = new THREE.Color(1.1, 0.9, 0.66), grade = { dusk: 0.3, night: 0, day: 0.7 };
  /** just before one comes in: take it all down (homeFog: home's scene.fog) */
  function take(homeFog) {
    const l = env.light, s = env.skyUniforms, A = AIR; H.hemi.copy(l.hemiSky); H.hemiG.copy(l.hemiGround); H.key.copy(l.sunLin); H.amb.copy(l.amb); H.sun.copy(l.sun); H.glow.copy(env.waterUniforms.uSunCol.value); H.fog.copy(homeFog.color); H.near = homeFog.near; H.far = homeFog.far;
    const h = A.uAirHalo.value, b = A.uAirBand.value, f = A.uAirFar.value; H.halo = [h.x, h.y, h.z]; H.band = [b.x, b.y, b.z]; H.sunK = A.uAirSun.value.w; H.blue = f.z; H.seen = f.x; H.dusk = l.dusk; H.night = l.night; H.day = l.day;
    // (the light comes from where home's does, and goes round to where this land's is as that curls up)
    const d = s.uDir.value, a = Math.atan2(d.x, d.z) + TURN(), y = Math.min(HIGH, Math.max(LOW, d.y)), w = Math.sqrt(1 - y * y); H.dir.set(Math.sin(a) * w, y, Math.cos(a) * w); own.copy(LIGHT); if (H.dir.z > 0) own.z *= -1; aimed = -1; homeSky.rotation.y = TURN(); homeSky.updateMatrix();
  }
  /** what the lakes mirror of the sky: the clouds that look largest from here, as balls of light (lakes.js) */
  function lakes() {
    const l = clouds.list, P = ground.puffs; if (!l.length) return; if (!lakes.by) lakes.by = l.slice(); lakes.by.sort((a, b) => b.size / b.d - a.size / a.d);
    P.forEach((o, i) => { const c = lakes.by[i], q = c.mesh.matrix.elements, m = c.B.mid, r = clouds.group.visible ? c.size * c.B.rad * 0.72 * c.own.uShow.value : 0; o.set(q[0] * m.x + q[4] * m.y + q[8] * m.z + q[12], q[1] * m.x + q[5] * m.y + q[9] * m.z + q[13], q[2] * m.x + q[6] * m.y + q[10] * m.z + q[14], r); });
    const u = ground.waterMat.uniforms; u.uSunCol.value.copy(sunColor); u.uOver.value.lerpColors(LAKE.open, LAKE.over, k); u.uUnder_.value.copy(scene.fog.color);
  }
  const LAKE = { open: new THREE.Color(0.4, 0.58, 0.82), over: new THREE.Color(0.42, 0.52, 0.66) };
  const set = (o, x, y, z, w) => { o.x = x; o.y = y; o.z = z; o.w = w; };
  return {
    scene, key, hemi, ground, trees, clouds, drift, verge, skyLike, sunColor, grade, take, view: 4200,
    /** make what is needed, ms milliseconds of it; true once it is all there */
    prepare(ms = 6) {
      trees.fetch(); clouds.fetch(); if (!bake(ms)) return false; ground.show();
      if (!pictured && GU.uLitter.value.image) { trees.picture(); pictured = true; }
      return pictured && trees.ready && clouds.ready;
    },
    get baked() { return SHEET.rows / ((Z1 - Z0) / 3); },
    /** how closed it is (q: 0..1), and the bend set for one at x: before anything is placed by it (rolled, unrolled) */
    bend(x, q) { k = q; setBend(x, Math.max(1e-7, k / R)); return k; },
    /** once a frame, the bend set and the camera placed */
    update(dt, now, x, y, z, camera) {
      const t = (now / 1000) % 20000, open = 1 - k; camera.updateMatrixWorld();
      ground.update(x, z, t); trees.update(x, z, camera); mist += (clouds.update(x, camera, k, dt) - mist) * Math.min(1, dt * 3); drift.update(dt, x, z, camera, t);
      lakes(); skyU.uK.value = k; homeSky.visible = open > 0.01; skyMat.blendAlpha = 1 - sstep(0.1, 0.8, k); homeSky.position.copy(camera.position); homeSky.updateMatrix(); homeSky.updateMatrixWorld();
      if (Math.abs(k - aimed) > 0.002) { aimed = k; sunAt.lerpVectors(H.dir, own, sstep(0.05, 0.9, k)).normalize(); aim(); }
      // the light: home's, turning into this land's own
      hemi.intensity = key.intensity = Math.PI; hemi.color.lerpColors(H.hemi, OWN.hemi, k); hemi.groundColor.lerpColors(H.hemiG, OWN.hemiG, k); key.color.lerpColors(H.key, OWN.key, k); sunColor.lerpColors(H.glow, OWN.glow, k); verge.setLight(amb.lerpColors(H.amb, OWN.amb, k), sun.lerpColors(H.sun, OWN.sun, k)); verge.update(x, z, camera);
      grade.dusk = H.dusk + (0.3 - H.dusk) * k; grade.night = H.night * open; grade.day = H.day + (0.7 - H.day) * k;
      // the air: home's haze, lifting as the land curls up out of it. The same at every height (which way is up is not the same everywhere here)
      const clear = sstep(0, 0.55, k), w = mist * 0.92, L = v.copy(sunAt).transformDirection(camera.matrixWorldInverse), far = Math.exp(Math.log(H.far * 1.25) + (Math.log(5200) - Math.log(H.far * 1.25)) * clear);
      scene.fog.color.copy(H.fog).lerp(OPEN_AIR, sstep(0, 0.4, k) * H.day).lerp(IN_AIR, sstep(0.25, 1, k)); scene.fog.near = (H.near * 1.25 * (1 - clear) + 40 * clear) * (1 - w); scene.fog.far = far * (1 - w) ** 2 + 26 * w;
      set(AIR.uAirSun.value, L.x, L.y, L.z, H.sunK + (0.5 - H.sunK) * k); L.set(0, 1, 0).transformDirection(camera.matrixWorldInverse); set(AIR.uAirUp.value, L.x, L.y, L.z, 0);
      const q = (i) => H.halo[i] + (OWN.halo[i] - H.halo[i]) * k; set(AIR.uAirHalo.value, q(0), q(1), q(2), 1); set(AIR.uAirBand.value, H.band[0] * open, H.band[1] * open, H.band[2] * open, 1e5); set(AIR.uAirFar.value, (H.seen + (860 - H.seen) * clear) * (1 - w) ** 2 + 14, 1e9, H.blue + (0.8 - H.blue) * k, 0); AIR.uCloudA.value.w = 0;
      // the shadow's box: about one, a little ahead, moved a whole texel at a time
      camera.getWorldDirection(f); f.y = 0; if (f.lengthSq() > 1e-4) f.normalize(); v.set(x, y, z).addScaledVector(f, EXT * 0.45);
      const a = v.dot(rx), b = v.dot(ry); v.addScaledVector(rx, Math.round(a / texel) * texel - a).addScaledVector(ry, Math.round(b / texel) * texel - b); key.target.position.copy(v); key.position.copy(v).addScaledVector(sunAt, BACK);
    },
  };
}
