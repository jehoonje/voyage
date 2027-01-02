// The sea of a map, to be raced over (맵의 바다): the sky in it, its own colour under that, pale over the sand and dark where it is deep, white along the
// shore, and streaks of foam lying on it, which are what runs by. Level, as the racers feel it. Each craft draws a wake.
import * as THREE from 'three';
import { SKY_COLOR } from '../sky.js';
import { AIR } from '../airlight.js';
import { WAKES, WAKE_U, WAKE_GLSL, tellWakes } from './saltMirror.js';

const VERT = `#include <common>
#include <fog_pars_vertex>
attribute float aDeep; varying vec3 vW; varying float vDeep;
void main(){ vW = position; vDeep = aDeep; vec4 mvPosition = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const FRAG = `#include <common>
#include <fog_pars_fragment>
uniform float uT; uniform vec3 uSky, uSun, uSunDir, uDeepC, uPaleC, uGlass; uniform sampler2D uAirNoise; ${WAKE_U} varying vec3 vW; varying float vDeep;
${SKY_COLOR}
float gN(vec2 p){ vec2 i = mod(floor(p), 256.), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
void main(){
  vec2 p = vW.xz; vec3 e = vW - cameraPosition; float d = length(e); vec3 v = -e / d, lit = uSky * .9 + uSun * max(uSunDir.y, 0.); float t = uT, px = max(length(dFdx(p)), length(dFdy(p))) * .6;
  // how it stands: three winds' worth of waves, each left out where it is finer than a dot
  vec2 g = vec2(0.), q0 = p + 7. * vec2(sin(p.y * .021 + t * .1), cos(p.x * .018 - t * .08)); for (int i = 0; i < 6; i++) { float fi = float(i), f = .09 * pow(1.62, fi), a = fi * 2.4 + .6, k = .34 * pow(.9, fi) * (1. - smoothstep(.16, .5, px * f)); vec2 w = vec2(cos(a), sin(a) * .8); if (k > .01) g += w * k * cos(dot(q0, w) * f - t * sqrt(f * 9.8) * .5); }
  { float k = 1. - smoothstep(.15, .6, px); if (k > .01) { vec2 q = p * .9 + t * vec2(.5, .3); float a = gN(q); g += k * vec2(gN(q + vec2(.3, 0.)) - a, gN(q + vec2(0., .3)) - a) * 1.6; } }
  float foam = 0.;
${WAKE_GLSL}
  vec3 n = normalize(vec3(-g.x * .16, 1., -g.y * .16)), r = reflect(-v, n); r.y = abs(r.y) + .01; float see = 1. - clamp(dot(n, v), 0., 1.), fres = .03 + .97 * see * see * see * see * see; fres = min(fres, .82);
  float deep = max(vDeep, 0.) * 12.; vec3 body = mix(uPaleC, uDeepC, 1. - exp(-deep * .3)) * lit * (.86 + .9 * (g.x + g.y) * .12);
  vec3 c = mix(body, skyColor(normalize(r)) * uGlass, fres); c += uSun * pow(max(dot(r, uSunDir), 0.), 260.) * 1.6;
  // streaks of it lying along the wind, and the white of the shore, which comes and goes
  float st = gN(vec2(p.x * .05 + p.y * .012, p.y * .016) + 3.), fl = gN(vec2(p.x * .55 + p.y * .13, p.y * .17)) * .6 + gN(p * 1.3 + t * .05) * .4, near = 1. - smoothstep(.2, 1.2, px); foam += smoothstep(.56, .74, st) * smoothstep(.55, .78, fl) * .55 * mix(.35, 1., near);
  float lap = deep + (gN(p * .07) - .5) * 1.1 + sin(t * .7 + gN(p * .02) * 12.) * .25; foam += (1. - smoothstep(.1, .5, lap)) * (.25 + .6 * smoothstep(.4, .65, fl)) + (1. - smoothstep(.0, .18, abs(lap - 1.5))) * .35 * smoothstep(.45, .6, fl);
  c = mix(c, vec3(.9, .95, .96) * lit, clamp(foam, 0., .92)); gl_FragColor = vec4(c, clamp(smoothstep(-.05, .1, deep + .1) + foam, 0., 1.));
#include <fog_fragment>
}`;
/** lie(x, z): { h }; box: [x0, z0, x1, z1]; reach: m past it; deep, pale: its colour where it is deep and over the sand */
export function createSea({ env, lie, box, reach = 1700, U, deep = [0.01, 0.13, 0.2], pale = [0.2, 0.55, 0.5], glass = [1, 1, 1], step = 18 }) {
  const wake = Array.from({ length: WAKES }, () => new THREE.Vector4(0, 0, 0, 1)), wakeK = Array.from({ length: WAKES }, () => new THREE.Vector2()), meshes = [];
  const mat = new THREE.ShaderMaterial({ uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...AIR, ...env.skyUniforms, ...U, uDeepC: { value: new THREE.Color(...deep) }, uPaleC: { value: new THREE.Color(...pale) }, uGlass: { value: new THREE.Color(...glass) }, uWake: { value: wake }, uWakeK: { value: wakeK } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, fog: true });
  return {
    meshes, mat, tell: (all, me, cam) => tellWakes(wake, wakeK, all, me, cam),
    /** in squares, so that only what is before one is drawn */
    *build(scene, N = 28) {
      const S = N * step; for (let z0 = box[1] - reach; z0 < box[3] + reach; z0 += S) for (let x0 = box[0] - reach; x0 < box[2] + reach; x0 += S) {
        const pos = [], dp = [], ix = [], n = N + 1; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = x0 + i * step, z = z0 + j * step, h = lie(x, z).h; pos.push(x, 0.04, z); dp.push(Math.max(-1, Math.min(1, -h / 12))); } yield;
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * n + i; if (Math.max(dp[a], dp[a + 1], dp[a + n], dp[a + n + 1]) < -0.02) continue; ix.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); } if (!ix.length) continue;
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aDeep', new THREE.Float32BufferAttribute(dp, 1)); g.setIndex(ix); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.renderOrder = -1; m.name = 'sea'; m.matrixAutoUpdate = false; scene.add(m); meshes.push(m);
      }
    },
  };
}
/** the way over water: nothing but its border's lights, and a faint bar across now and then */
export const laneMaterial = (U) => new THREE.ShaderMaterial({ uniforms: { uT: U.uT }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, vertexShader: 'attribute vec3 aWay; attribute vec2 aIsl; attribute vec4 aGlow; varying vec3 vWay, vGlow; varying vec2 vIsl; varying float vD; void main(){ vWay = aWay; vIsl = aIsl; vGlow = aGlow.rgb; vec4 mv = viewMatrix * vec4(position, 1.); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'varying vec3 vWay, vGlow; varying vec2 vIsl; varying float vD; void main(){ float o = max(max(vWay.y, vWay.z), min(vIsl.x, vIsl.y)); if (o > .5) discard; float k = fwidth(vWay.x) / 16., rim = smoothstep(-2.9, -2.5, o) * smoothstep(-.3, -.6, o), dash = smoothstep(.5 - k * 1.4 - .01, .5 + k * 1.4 + .01, abs(fract(vWay.x / 24. + .25) * 2. - 1.)), bar = smoothstep(.93, 1., abs(fract(vWay.x / 64.) * 2. - 1.)) * smoothstep(.9, .2, k * 4.); gl_FragColor = vec4(vGlow * (rim * dash * .55 + bar * .07 + exp(-abs(o + .2) * .5) * .18) * (1. - smoothstep(200., 560., vD)), 1.); }' });
