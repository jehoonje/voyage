// The silver lens (은빛 렌즈): the same drop, seen from the other side. Here it is not water but liquid silver, and what
// lies on it is not this place but the one you came from: the land round the lens you went in by, as it stood when
// you left it (a picture of it all round, taken on the way: main.js homeView), swimming in the metal's slow waves.
// Only at its rim, where silver looks past you, does it pick up the violet sky it hangs in.
import * as THREE from 'three';
import { OU } from './ground.js';
import { SILVER, LIGHT } from './land.js';
import { CLOUDS_LOOK, NOISE_LOOK } from './sky.js';

const L3 = `vec3(${LIGHT.map((v) => v.toFixed(4)).join(', ')})`;
const VERT = /* glsl */ `
attribute vec4 aDrop; varying vec3 vW, vN, vMid; varying float vSmall; uniform float uT, uFlash, uPulse;
float wob(vec3 n, float t){ return sin(dot(n, vec3(3.1, 1.7, -2.3)) + t * .7) * .5 + sin(dot(n, vec3(-1.3, 4.1, 2.2)) - t * .53) * .32 + sin(dot(n, vec3(5.7, -2.9, 1.1)) + t * 1.1) * .16; }
void main(){
  vec3 n = normalize(position); vSmall = aDrop.w < .5 ? 1. : 0.; vec3 mid = (modelMatrix * vec4(aDrop.xyz, 1.)).xyz;
  // slow swells over it; and when it is called to, a shiver running round
  float w = wob(n + aDrop.w, uT) * .02 + sin(n.y * 26. - uT * 21.) * .012 * uPulse;
  w *= mix(1., 2.2, vSmall);
  vW = mid + n * ${SILVER.r.toFixed(1)} * aDrop.w * (1. + w); vN = n; vMid = mid; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`;
const FRAG = /* glsl */ `
varying vec3 vW, vN, vMid; varying float vSmall; uniform float uT, uFlash, uPulse, uHomeK; uniform vec2 uTurn; uniform samplerCube uHome, uStill;
${NOISE_LOOK}${CLOUDS_LOOK}
void main(){
  vec3 v = normalize(vW - cameraPosition), n = normalize(vN);
  // the metal's skin: broad folds sliding over one another, and finer ones riding them
  vec3 q = n * 1.7 + vec3(0., -uT * .035, 0.); q += .55 * vec3(n3(q * 1.3 + uT * .05), n3(q * 1.3 + 9. - uT * .04), n3(q * 1.3 + 21.));
  float e = .07; float f0 = f3(q), fx = f3(q + vec3(e, 0., 0.)), fy = f3(q + vec3(0., e, 0.)), fz = f3(q + vec3(0., 0., e));
  vec3 g = vec3(fx - f0, fy - f0, fz - f0) / e;
  vec3 N = normalize(n - (g - n * dot(g, n)) * mix(.115, .05, vSmall) * (1. + uPulse * .8)), Nh = normalize(mix(n, N, .42));
  float ci = clamp(dot(-v, N), 0., 1.), edge = 1. - clamp(dot(-v, n), 0., 1.);
  vec3 r = reflect(v, N);
  // home, lying on it: the middle of the drop shows it wide and nearly upright, its edges bend it round
  vec3 rh = reflect(v, normalize(mix(Nh, -v, .5))); rh = normalize(vec3(rh.x, rh.y * .8 + .06, rh.z));
  rh.xz = vec2(rh.x * uTurn.x + rh.z * uTurn.y, rh.z * uTurn.x - rh.x * uTurn.y); // (turned so its finest side looks at who has just landed)
  vec3 home = textureCube(uHome, rh, -.8).rgb; home = pow(max(home, 0.), vec3(1.12)) * 1.22;
  float lum = dot(home, vec3(.3, .58, .12));
  home = mix(home, vec3(lum) * vec3(.95, .97, 1.08), .26);
  // the sky it hangs in, and the sand under it
  vec3 sky = textureCube(uStill, vec3(r.x, abs(r.y) * .96 + .02, r.z)).rgb; vec4 k = cloudsIn(normalize(vec3(r.x, abs(r.y) + .02, r.z))); sky = sky * (1. - k.a) + k.rgb;
  vec3 here = r.y > 0. ? sky : mix(sky * .5, vec3(.12, .1, .3), smoothstep(0., -.35, r.y));
  // silver: bright bands where the folds turn up to the light, dark ones where they turn from it
  float band = smoothstep(.36, .7, f0 + r.y * .1), sh = smoothstep(.62, .38, f0);
  vec3 silver = vec3(.9, .92, 1.04);
  float F = smoothstep(.34, .97, edge);
  vec3 c = mix(home, here * 1.25 + silver * .1, mix(1., F * .9, uHomeK));
  // the metal itself: pale where a fold turns up, near black where it turns under, running round and round the drop; the
  // picture lies clearest in the middle and gives way to it outward
  float fold = f0 + (r.y * .5 + .5) * .22 + .5 * (n3(q * 2.6 + 3.) - .5) * edge;
  vec3 chrome = silver * mix(.13, 1.12, smoothstep(.47, .63, fold)) + here * .22;
  c = mix(c, chrome, smoothstep(.14, .78, edge) * .74);
  c = c * mix(1., .62, sh * .75) + silver * (band * band * .26 + pow(band, 6.) * .34);
  // the light itself in it, and the long gleams liquid metal has
  float s = max(dot(r, ${L3}), 0.); c += vec3(1.05, .92, 1.15) * (pow(s, 160.) * 3.4 + pow(s, 22.) * .5);
  float s2 = max(dot(r, normalize(vec3(.75, .55, .25))), 0.); c += silver * pow(s2, 60.) * .9;
  // its rim: a hard bright line, and a softer glow within it
  c += vec3(.86, .74, 1.12) * (pow(edge, 5.) * .75 + smoothstep(.86, .99, edge) * .9);
  float fl = uFlash * uFlash; c = mix(c, vec3(1.15, 1.02, 1.3), min(fl * (.3 + .7 * pow(edge, 1.5)) + uFlash * .3 * pow(edge, 2.), 1.)); c += vec3(.6, .5, .85) * fl * .45;
  gl_FragColor = vec4(c, 1.);
}`;
const GLOW_V = 'varying vec2 vQ; uniform float uS; void main(){ vQ = position.xy; vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.); mv.xy += position.xy * uS; gl_Position = projectionMatrix * mv; }';
const GLOW_F = 'varying vec2 vQ; uniform float uFlash; void main(){ float d = length(vQ) * 2.6; float a = d < 1. ? 0. : exp(-(d - 1.) * 4.2) * .42 + exp(-(d - 1.) * 15.) * .3; a *= smoothstep(1., .8, length(vQ)); gl_FragColor = vec4(vec3(.72, .56, 1.) * a * (.55 + uFlash * 2.4), 1.); }';
export const SILVER_SHADERS = { silver: [VERT, FRAG], glow: [GLOW_V, GLOW_F] };

export function createSilver(scene, sky, home) {
  const N = 9, g = new THREE.InstancedBufferGeometry(), s = new THREE.IcosahedronGeometry(1, 24);
  g.setAttribute('position', s.attributes.position); if (s.index) g.setIndex(s.index); g.instanceCount = N;
  const drops = new Float32Array(N * 4); drops[3] = 1;
  const att = new THREE.InstancedBufferAttribute(drops, 4); att.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aDrop', att);
  const U = { ...OU, uHome: { value: home }, uHomeK: { value: 1 }, uTurn: { value: new THREE.Vector2(1, 0) }, uStill: sky.uniforms.uStill, uStrip: sky.uniforms.uStrip, uSwing: sky.uniforms.uSwing, uFlash: { value: 0 }, uPulse: { value: 0 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, fog: false }));
  mesh.position.set(SILVER.x, SILVER.cy, SILVER.z); mesh.frustumCulled = false; mesh.name = 'silver-lens'; scene.add(mesh);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uS: { value: SILVER.r * 2.6 }, uFlash: U.uFlash }, vertexShader: GLOW_V, fragmentShader: GLOW_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  glow.position.copy(mesh.position); glow.frustumCulled = false; glow.renderOrder = 3; scene.add(glow);
  // beads of it that have come loose, going slowly round below, drawn out and taken back
  const bead = (i, t) => { const a = i * 2.4 + t * (0.05 + 0.02 * (i % 3)), out = 0.35 + 0.4 * (Math.sin(t * 0.13 + i * 1.7) * 0.5 + 0.5), y = -0.92 - 0.24 * (Math.sin(t * 0.17 + i * 2.9) * 0.5 + 0.5); return [Math.cos(a) * out, y, Math.sin(a) * out, 0.018 + 0.034 * ((i * 0.37) % 1)]; };
  return {
    mesh, uniforms: U,
    /** the picture of home it shows (a cube texture), k: how much of one there is (0: none yet, it shows only this sky);
     *  best: the way (atan2(x, z)) its finest view lay, turned here to face the landing (+z) */
    setHome(tex, k = 1, best = 0) { U.uHome.value = tex; U.uHomeK.value = k; U.uTurn.value.set(Math.cos(best), Math.sin(best)); },
    update(now, flash, pulse) {
      const t = now / 1000; U.uFlash.value = flash; U.uPulse.value = pulse;
      for (let i = 1; i < N; i++) { const b = bead(i, t); drops[i * 4] = b[0] * SILVER.r; drops[i * 4 + 1] = b[1] * SILVER.r; drops[i * 4 + 2] = b[2] * SILVER.r; drops[i * 4 + 3] = b[3]; }
      att.needsUpdate = true;
    },
  };
}
