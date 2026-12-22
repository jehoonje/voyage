// Drawing the dust devils (dustDevils.js has where, how big and how strong): each a column of sand grains spinning
// up — the Rankine vortex's own speeds, so the grains at the core's edge whip round fastest and the ones flung out
// wider drift slower — rising as the updraft carries them, the column widening as it goes up and snaking with the
// wind, with a low wide skirt of sand churned along the ground at its foot. Lit as dust is: bright where the sun
// comes through from behind it (dust throws light forward, like haze), shaded on the far side, fading into the air
// with distance. A lens's devil carries glass grit that flashes in the sun.
// Up to 6 at once, one draw call; the grains move on the GPU.
import * as THREE from 'three';
import { devilsNear, devilAt, windOf, DAY_SECS } from './dustDevils.js';
import { sample } from './world.js';
import { ATMOS } from './atmos.js';

const MAX = 6;
export const DEVIL_VERT = /* glsl */ `
attribute float aDev;
attribute vec4 aSeed;          // x: where round it starts, y: how far up, z: how far out, w: skirt (< .28) or column
uniform vec4 uDev[${MAX}];     // x, ground y, z, k (0..1: how strong)
uniform vec4 uDim[${MAX}];     // R (core radius), H (dust height), V (spin at the core's edge, signed m/s), glint
uniform vec4 uMove[${MAX}];    // lean (x, z: m sideways per m up), its own phase, the updraft
uniform float uTime, uScale, uFog;
uniform vec3 uSunDir, uSunCol, uSkyHor;
varying vec3 vC;
varying float vA, vGlint;
void main(){
  int i = int(aDev + .5);
  vec4 D = uDev[i], M = uDim[i], W = uMove[i];
  if (D.w < .01) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; vA = 0.; vC = vec3(0.); vGlint = 0.; return; }
  float R = M.x, H = M.y, V = M.z;
  bool skirt = aSeed.w < .28;
  // up the column: each grain rides the updraft and is let go at the top, its place taken by one from below
  float rise = W.w * (.55 + .5 * aSeed.z);
  float hf = fract(aSeed.y + uTime * rise / (skirt ? 9. : H));
  float h = skirt ? hf * hf * 5. : pow(hf, 1.5) * H;
  float Rh = R * (1. + 1.5 * h / H);                             // the funnel widens as it climbs
  float r = skirt ? R * (.9 + aSeed.z * 2.4) : Rh * (.45 + .75 * aSeed.z);
  float om = V * (r < Rh ? 1. / Rh : Rh / (r * r));              // Rankine: one body inside, 1/r outside
  float a = aSeed.x * 6.2832 + om * uTime;
  // the column's spine: leaning with the wind and snaking
  vec2 spine = W.xy * h + vec2(sin(h * .045 + uTime * .31 + W.z), cos(h * .037 - uTime * .23 + W.z)) * h * .07;
  vec3 p = vec3(D.x + spine.x + cos(a) * r, D.y + h + (skirt ? 0. : sin(a * 3. + aSeed.y * 40.) * .4), D.z + spine.y + sin(a) * r);
  vec4 mv = viewMatrix * vec4(p, 1.);
  float dist = -mv.z;
  // how much dust: thick low down, thinning up the column and toward its top; the skirt thickest of all
  float dens = skirt ? 1.25 * (1. - hf) : exp(-2.6 * h / H) * smoothstep(1., .75, hf) * (.55 + .45 * smoothstep(0., .08, hf));
  vA = clamp(dens * D.w * (skirt ? .5 : .42), 0., 1.) * (1. - smoothstep(uFog * .7, uFog, dist));
  // lit as dust is: forward scattering toward a viewer looking into the sun through it
  vec3 toCam = normalize(cameraPosition - p);
  float fwd = pow(max(0., dot(-toCam, uSunDir)), 6.);
  float side = .5 + .5 * dot(normalize(vec3(cos(a), .3, sin(a))), uSunDir);
  vec3 sand = vec3(.8, .66, .47);
  vC = sand * (uSkyHor * .55 + uSunCol * (.35 + .55 * side)) + uSunCol * fwd * .9;
  vC = mix(vC, uSkyHor, 1. - exp(-dist / (uFog * .55)));         // into the air with distance
  // glass grit: now and then a grain catches the sun
  vGlint = M.w * step(.985, fract(sin(aSeed.x * 91.7 + aSeed.y * 37.1) * 4375.5 + uTime * (1.3 + aSeed.z))) * (skirt ? .4 : 1.);
  float size = (skirt ? 1.7 : 1.) * (.6 + R * .22) * (1. + 1.2 * h / H);
  gl_PointSize = clamp(size * uScale / max(dist, 1.), 1., 64.);
  gl_Position = projectionMatrix * mv;
}`;
export const DEVIL_FRAG = /* glsl */ `
varying vec3 vC;
varying float vA, vGlint;
void main(){
  vec2 q = gl_PointCoord - .5;
  float d = dot(q, q) * 4.;
  if (d > 1.) discard;
  float a = vA * (1. - d) * (1. - d);
  vec3 c = vC + vec3(1.6, 1.5, 1.3) * vGlint * (1. - d);
  gl_FragColor = vec4(c, max(a, vGlint * (1. - d) * .9));
}`;

export function createDustDevils(scene, { touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches } = {}) {
  const PER = touch ? 380 : 900, n = PER * MAX;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), dev = new Float32Array(n), seed = new Float32Array(n * 4);
  let s = 12345;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) {
    dev[i] = Math.floor(i / PER);
    seed[i * 4] = rnd(); seed[i * 4 + 1] = rnd(); seed[i * 4 + 2] = rnd(); seed[i * 4 + 3] = rnd();
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aDev', new THREE.BufferAttribute(dev, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const U = {
    uDev: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) },
    uDim: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) },
    uMove: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) },
    uTime: { value: 0 }, uScale: { value: 600 }, uFog: { value: 1400 },
    uSunDir: ATMOS.sunDir, uSunCol: ATMOS.sunCol, uSkyHor: ATMOS.skyHor, // (shared: atmos.js keeps them up to date)
  };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: DEVIL_VERT, fragmentShader: DEVIL_FRAG, transparent: true, depthWrite: false, fog: false });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  pts.visible = false;
  scene.add(pts);

  let list = [], live = [], refresh = 0, clock = 0;
  const tmp = [];
  return {
    get list() { return live; },
    /** call every frame: day = clock.js worldDay(), x, z the player, camera for the grains' size; clear 0..1 (rain
     *  and cloud lay the dust) */
    update(dt, day, x, z, camera, clear = 1) {
      clock = (clock + dt) % 3000;
      refresh -= dt;
      if (refresh <= 0) { refresh = 1; list = devilsNear(x, z, day, 1600, tmp).slice(0, MAX).map((d) => ({ ...d })); }
      const secs = day * DAY_SECS;
      live = [];
      for (const dv of list) { const at = devilAt(dv, secs, day); if (at) { Object.assign(dv, at); dv.d = Math.hypot(dv.x - x, dv.z - z); dv.k *= clear; if (dv.k > 0.003) live.push(dv); } }
      live.sort((a, b) => a.d - b.d);
      pts.visible = live.length > 0;
      if (!pts.visible) return;
      U.uTime.value = clock;
      if (camera) { U.uScale.value = (innerHeight * Math.min(devicePixelRatio || 1, 2)) / (2 * Math.tan((camera.fov * Math.PI) / 360)); U.uFog.value = Math.min(2200, camera.far * 0.9); }
      const w = windOf(day), ux = Math.sin(w.a), uz = Math.cos(w.a); // (they lean the way the wind blows)
      for (let i = 0; i < MAX; i++) {
        const dv = live[i];
        if (!dv) { U.uDev.value[i].w = 0; continue; }
        U.uDev.value[i].set(dv.x, sample(dv.x, dv.z).h, dv.z, dv.k);
        U.uDim.value[i].set(dv.R, dv.H, dv.V, dv.glint);
        U.uMove.value[i].set(ux * dv.lean, uz * dv.lean, dv.ph, dv.w);
      }
    },
  };
}
export const DEVIL_SHADERS = { 'dust-devils': [DEVIL_VERT, DEVIL_FRAG] };
