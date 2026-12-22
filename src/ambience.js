// Small touches of life and light that depend on place, time and weather:
// sunbeams slanting through forest canopies, fireflies at night (and drifting motes in
// misty jungle by day), gulls wheeling over the sea, and dust skating over desert sand.
import * as THREE from 'three';
import { sample } from './world.js';
import { mix, sstep } from './noise.js';
import { worldTime } from './clock.js';
import { Q } from './quality.js';

const SHAFTS = 18, MOTES = 240, GULLS = 6;

const SHAFT_VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
// light through the leaves, as it looks in hazy air: not a solid bar but a sheaf of fine rays of uneven brightness,
// soft at the sides, brightest where it meets the ground and thinning out as it climbs toward the sun, with dust
// drifting through it
const SHAFT_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uAlpha, uTime, uSeed;
varying vec2 vUv;
float h1(float x){ return fract(sin(x * 127.1) * 43758.5453); }
float n1(float x){ float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h1(i), h1(i + 1.), f); }
void main(){
  float x = vUv.x, y = vUv.y;
  float edge = smoothstep(0., .5, x) * smoothstep(1., .5, x);
  edge *= edge;
  float rays = n1(x * 5. + uSeed * 13. + uTime * .04) * .7 + n1(x * 12. + uSeed * 5. - uTime * .07) * .3;
  rays = smoothstep(.15, 1., rays);
  float along = smoothstep(0., .08, y) * pow(clamp(1. - y, 0., 1.), 1.8) * smoothstep(1., .55, y); // (clamped: along the far edge y comes in a hair past 1, and the root of less than nothing is no colour at all but a black pixel)
  float dust = .8 + .2 * n1(y * 18. - uTime * .5 + uSeed * 3.);
  float breathe = .75 + .25 * n1(uTime * .15 + uSeed * 9.); // leaves moving overhead
  gl_FragColor = vec4(uColor, edge * rays * along * dust * breathe * uAlpha);
}`;

const MOTE_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform vec3 uCam; uniform float uTime, uSize, uBox, uShare, uSpan, uLift, uFlash;
varying float vGlow;
void main(){
  // only a share of the motes are out (fireflies are few; dust is many); the rest sit off screen
  if (aSeed.w > uShare) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; vGlow = 0.; return; }
  vec3 p = (aSeed.xyz - .5) * vec3(uBox, uSpan, uBox);
  float t = uTime * (.15 + aSeed.w * .2);
  p += vec3(sin(t * 1.7 + aSeed.w * 20.), sin(t * 2.3 + aSeed.x * 9.) * .4, cos(t * 1.3 + aSeed.z * 13.)) * 1.6;
  p.xz = mod(p.xz - uCam.xz + uBox * .5, uBox) - uBox * .5 + uCam.xz;
  p.y += uCam.y + uLift;
  float s = .5 + .5 * sin(uTime * (.9 + aSeed.w * 1.6) + aSeed.x * 50.);
  // fireflies flash now and then (dark most of the time); specks of dust just shimmer
  vGlow = mix(.5 + .5 * s, smoothstep(.55, 1., s), uFlash);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize / max(1., -mv.z);
}`;
const MOTE_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uAlpha;
varying float vGlow;
void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard;
  gl_FragColor = vec4(uColor, uAlpha * vGlow * (1. - smoothstep(0., .5, d))); }`;

export function createAmbience(scene) {
  /* sunbeams: soft additive planes leaning along the sun, scattered under trees */
  const beams = [];
  const beamGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  for (let i = 0; i < SHAFTS; i++) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(1, 0.94, 0.78) }, uAlpha: { value: 0 }, uTime: { value: 0 }, uSeed: { value: Math.random() * 10 } },
      vertexShader: SHAFT_VERT, fragmentShader: SHAFT_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    });
    const m = new THREE.Mesh(beamGeo, mat);
    m.frustumCulled = false; m.visible = false; m.renderOrder = 5; m.matrixAutoUpdate = false;
    scene.add(m);
    beams.push({ m, life: 0, max: 1, w: 2, h: 14 });
  }

  /* motes: fireflies at night, pale floating specks in misty daylight, sand grains in the desert */
  const mg = new THREE.BufferGeometry(), seeds = new Float32Array(MOTES * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3));
  mg.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  const moteU = { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uSize: { value: 30 }, uBox: { value: 24 }, uShare: { value: 1 }, uSpan: { value: 6 }, uLift: { value: 0 }, uFlash: { value: 0 }, uColor: { value: new THREE.Color() }, uAlpha: { value: 0 } };
  const motes = new THREE.Points(mg, new THREE.ShaderMaterial({ uniforms: moteU, vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  motes.frustumCulled = false;
  scene.add(motes);

  /* gulls: two-triangle birds circling and gliding above the shore */
  const gullMat = new THREE.MeshLambertMaterial({ color: 0xf4f4f0, side: THREE.DoubleSide });
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.18, 0, 0, -0.12, 0.75, 0.02, -0.05], 3));
  wingGeo.computeVertexNormals();
  const bodyGeo = new THREE.ConeGeometry(0.07, 0.5, 5).rotateX(Math.PI / 2);
  const gulls = [];
  for (let i = 0; i < GULLS; i++) {
    const g = new THREE.Group(), L = new THREE.Mesh(wingGeo, gullMat), R = new THREE.Mesh(wingGeo, gullMat);
    R.scale.x = -1;
    g.add(L, R, new THREE.Mesh(bodyGeo, gullMat));
    g.visible = false;
    scene.add(g);
    gulls.push({ g, L, R, a: Math.random() * 6.28, r: 14 + Math.random() * 18, h: 11 + Math.random() * 8, sp: 0.25 + Math.random() * 0.2, ph: Math.random() * 10, cx: 0, cz: 0 });
  }
  let gullVis = 0;
  const sunDir = new THREE.Vector3(), bx = new THREE.Vector3(), bz = new THREE.Vector3(), scl = new THREE.Vector3(), rel = new THREE.Vector3();

  function placeBeam(b, px, pz, fresh) {
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * 6.283, r = 5 + Math.random() * 18, x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
      const s = sample(x, z);
      if (s.h < 1) continue;
      b.w = 1.2 + Math.random() * 2.4; b.h = 18 + Math.random() * 12;
      b.m.position.set(x, s.h - 0.5, z);
      b.max = 6 + Math.random() * 8;
      b.life = fresh ? Math.random() * b.max * 0.7 : 0; // first time on: start out of step, not all at once
      return true;
    }
    return false;
  }

  return {
    /** bio: biome weights near the player; light: env.light; wx: weather; sun: the sun light */
    update(dt, now, camera, px, py, pz, bio, light, wx, sun) {
      const t = now / 1000;
      const clear = 1 - sstep(0.45, 0.85, wx.cover);
      // sunbeams: daytime, under canopy, when the sun gets through
      const woods = Math.min(1, bio.forest + bio.jungle * 1.2);
      sunDir.copy(sun.position).sub(sun.target.position).normalize();
      // shafts show when you look toward the sun (light scattered forward by the haze) and hardly at all with it
      // behind you; a low sun lays them long and slanting, but they are fainter then, not stronger
      camera.getWorldDirection(bz);
      const toward = sstep(-0.3, 0.85, bz.dot(sunDir));
      const beamK = woods * light.day * clear * (1 - wx.rain) * (0.5 + 0.1 * light.dusk) * (0.2 + 0.8 * toward);
      if (sunDir.y < 0.2) { sunDir.y = 0.2; sunDir.normalize(); } // not quite flat at dawn
      for (const b of beams) {
        if (beamK < 0.02) { b.m.visible = false; b.life = b.max; continue; }
        b.life += dt;
        if (b.life >= b.max || Math.hypot(b.m.position.x - px, b.m.position.z - pz) > 30) {
          if (!placeBeam(b, px, pz, !b.m.visible)) { b.m.visible = false; continue; }
        }
        const f = sstep(0, 2, b.life) * (1 - sstep(b.max - 2, b.max, b.life));
        const u = b.m.material.uniforms;
        // an eye right in a beam (the buggy's driver's seat sits low among them) would see a flat pane of light, edges
        // and all: a beam fades as the camera comes within a few metres of it
        rel.copy(camera.position).sub(b.m.position);
        const dAxis = rel.addScaledVector(sunDir, -Math.min(b.h, Math.max(0, rel.dot(sunDir)))).length();
        u.uAlpha.value = f * beamK * 0.5 * sstep(1.5, 4 + b.w, dAxis);
        u.uTime.value = t;
        u.uColor.value.setRGB(1, mix(0.93, 0.7, light.dusk), mix(0.78, 0.45, light.dusk)); // warm gold, deepening toward evening
        // stand the beam along the sun direction and turn its face to the camera around that axis
        b.m.visible = true;
        bx.copy(camera.position).sub(b.m.position);
        bz.copy(bx).addScaledVector(sunDir, -bx.dot(sunDir)).normalize();
        bx.crossVectors(sunDir, bz);
        b.m.matrix.makeBasis(bx, sunDir, bz).scale(scl.set(b.w, b.h, 1)).setPosition(b.m.position);
        b.m.matrixWorldNeedsUpdate = true;
      }

      // motes: fireflies love warm, wet, wooded places at night; pale specks drift in misty jungle by day
      const nightGlow = light.night * (bio.forest + bio.jungle + bio.meadow * 0.6) * (1 - bio.cold) * (1 - wx.rain * 0.8);
      const dayMist = light.day * bio.jungle * 0.6 + light.day * wx.fog * 0.3 * (1 - bio.desert);
      const desertDust = light.day * bio.desert * 0.5 * (1 - wx.dust);
      moteU.uCam.value.set(px, py + 1.6, pz); // py: the player's feet moteU.uTime.value = t;
      if (nightGlow > Math.max(dayMist, desertDust)) {
        // fireflies: a handful at a time, low over the grass, most in the first hours of night and few by dawn
        const tod = worldTime(), lateNight = tod > 0.05 && tod < 0.5; // after midnight, toward dawn
        moteU.uColor.value.setRGB(0.9, 1, 0.5); moteU.uAlpha.value = Math.min(1, nightGlow * 1.4); moteU.uSize.value = 60;
        moteU.uShare.value = lateNight ? 0.15 : 0.4; moteU.uSpan.value = 2.2; moteU.uLift.value = -0.4; moteU.uFlash.value = 1;
      } else {
        moteU.uShare.value = 1; moteU.uSpan.value = 6; moteU.uLift.value = 0; moteU.uFlash.value = 0;
        if (dayMist > desertDust) { moteU.uColor.value.setRGB(0.85, 0.95, 0.9); moteU.uAlpha.value = dayMist * 0.35; moteU.uSize.value = 26; }
        else { moteU.uColor.value.setRGB(1, 0.85, 0.6); moteU.uAlpha.value = desertDust * 0.3; moteU.uSize.value = 18; }
      }
      moteU.uSize.value *= Math.min(devicePixelRatio, Q.pixelRatio);
      motes.visible = moteU.uAlpha.value > 0.01;

      // gulls over the sea by day
      gullVis += ((bio.sea > 0.15 && light.day > 0.5 && wx.storm < 0.5 ? 1 : 0) - gullVis) * Math.min(1, dt * 0.5);
      for (const gl of gulls) {
        gl.g.visible = gullVis > 0.05;
        if (!gl.g.visible) { gl.cx = px; gl.cz = pz; continue; }
        gl.cx += (px - gl.cx) * dt * 0.05; gl.cz += (pz - gl.cz) * dt * 0.05;
        gl.a += dt * gl.sp;
        const x = gl.cx + Math.cos(gl.a) * gl.r, z = gl.cz + Math.sin(gl.a) * gl.r;
        gl.g.position.set(x, Math.max(sample(x, z).h, 0) + gl.h + Math.sin(t * 0.5 + gl.ph) * 1.5, z);
        gl.g.rotation.set(0, -gl.a, 0.35); // banking into the circle
        const flap = Math.sin(t * 7 + gl.ph) * (Math.sin(t * 0.4 + gl.ph) > 0.2 ? 0.55 : 0.08); // flap, then glide
        gl.L.rotation.z = flap; gl.R.rotation.z = -flap;
        gl.g.scale.setScalar(gullVis);
      }
    },
  };
}
