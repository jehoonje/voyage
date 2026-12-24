// The sand blowing about on the wind (sandWind.js says when): not drawn on the ground but in the air, as the dust of
// the great storm is (tornadoView.js). It is a drift of soft bodies of dust, each a ball of billows with its own bright
// side toward the sun, that get up off the sand, run with the wind, grow, tear open and are gone:
//   · low ones, long and thin, smoking along over the ground;
//   · billows that roll up out of them, to twice a person's height;
//   · wide pale veils farther off, over the dunes.
// Each blows only as hard as its own place lets it (sandPlace.js): about the dunes and the cliffs, not by palms and water.
// Its light is the ground's own light (env.light), and its darkest fold is no darker than sunlit sand: dust in the air is
// paler than what it blows over, or it would read as a shadow lying there. One draw; nothing at all on a still day.
import * as THREE from 'three';
import { ATMOS } from './atmos.js';
import { noiseTexture } from './airlight.js';
import { sstep } from './noise.js';
import { sample, biome } from './world.js';
import { sandPlace, sandPlaceBudget } from './sandPlace.js';

const TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
export const PUFFS = TOUCH ? 84 : 140;
const SPEED = 9.5; // m/s
/** of each kind: its share of them, size as it gets up and as it goes (m, half its height), how much longer than high, how high it climbs (in its own size), s it lasts, how far off (m), how thick */
const KINDS = [
  { part: 0.42, s0: 0.6, s1: 2.1, long: 4.4, up: 0.7, life: [2.8, 4.8], near: 2, far: 34, thick: 0.8 },
  { part: 0.36, s0: 1.3, s1: 5, long: 2.2, up: 0.85, life: [3.8, 6.4], near: 5, far: 52, thick: 0.72 },
  { part: 0.22, s0: 6, s1: 13, long: 2.7, up: 0.5, life: [6, 10], near: 50, far: 150, thick: 0.5 },
];

export const SANDWIND_GLSL = /* glsl */ `
uniform sampler2D uAirNoise; uniform vec3 uWind, uSunD, uLit;
float n3(vec3 p){ // (a point in a volume from one look at the texture: airlight.js packs two slices)
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  vec2 rg = textureLod(uAirNoise, ((i.xz + vec2(37., 17.) * i.y) + f.xz + .5) / 256., 0.).gb;
  return mix(rg.x, rg.y, f.y);
}
float head(float n){ return 1. - abs(n * 2. - 1.) * 1.2; } // (round heads, sharp folds)
/** how deep in the dust p is (p: from its middle, in its own size), drawn out along the wind; fine: with its smallest billows */
float thickness(vec3 p, float seed, float age, float fine){
  vec3 q = vec3(dot(p, uWind) * .52, p.y, dot(p.xz, vec2(-uWind.z, uWind.x))) + vec3(seed * 91. - age * 1.3, seed * 47. - age * .9, seed * 23.);
  float b = n3(q * 1.05) * .56 + n3(q * 2.3 + 7.) * .3;
  return fine < .5 ? b + .07 : b + head(n3(q * 4.9 + 3.)) * .08 + n3(q * 11.) * .07;
}
/** the dust of one, at q (-1..1 across it), p that place from its middle in its own size, out: toward the eye. How far
 *  gone it is: age 0..1. Gives its colour and how much it hides */
vec4 dustAt(vec2 q, vec3 p, vec3 out_, float seed, float age){
  float r = dot(q, q); if (r > 1.) return vec4(0.);
  float ball = 1. - r, z = sqrt(ball); p += out_ * z * .8;
  float b = thickness(p, seed, age, 1.), torn = smoothstep(.35, 1., age);
  float d = ball * 1.1 + (b - .5) * (2.3 + 1.2 * torn) - .3 - .5 * torn;
  if (d <= 0.) return vec4(0.);
  float a = smoothstep(0., .95, d) * smoothstep(0., .35, ball);
  if (a < .03) return vec4(0.); // (hardly there: its light is not worth asking)
  float to = b - thickness(p + uSunD * .3, seed, age, 0.); // (it thins out toward the sun: its bright side)
  float l = smoothstep(-.2, .24, to + dot(vec3(p.x, p.y * 1.2, p.z), uSunD) * .16);
  vec3 c = mix(mix(vec3(.87, .73, .555), vec3(.985, .855, .685), smoothstep(0., .5, l)), vec3(1.13, 1.01, .85), smoothstep(.45, 1., l));
  return vec4(c * uLit, a);
}`;
export const SANDWIND_VERT = /* glsl */ `
attribute vec4 aAt; attribute vec4 aIs; attribute vec4 aGround; // xyz its middle, w its size; seed, age 0..1, how long, how thick; the ground there: its height, its slope (x, z)
uniform vec3 uWind;
varying vec2 vQ; varying vec3 vP, vOut; varying vec4 vIs; varying float vOver;
void main(){
  vec3 c = aAt.xyz, V = cameraPosition - c; float far = length(V); V /= max(far, .01);
  // it faces the eye, and lies along the wind as far as the wind goes across the view
  vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), w = uWind - V * dot(uWind, V); float across = length(w);
  w *= dot(w, cr) < 0. ? -1. : 1.; vec3 side = normalize(w + cr * .25), up = normalize(cross(V, side)); up *= up.y < 0. ? -1. : 1.;
  vec3 p = side * position.x * mix(1.25, aIs.z, across) + up * position.y;
  vec3 at = c + p * aAt.w; vP = p; vQ = position.xy; vOut = V; vIs = aIs;
  vOver = (at.y - aGround.x - dot(aGround.yz, at.xz - c.xz)) / min(aAt.w, 2.); // (over the ground under this corner, so it comes to it softly)
  vIs.w *= smoothstep(3.5, 9., far - aAt.w * .5);
  gl_Position = vIs.w < .03 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(at, 1.);
}`;
export const SANDWIND_FRAG = /* glsl */ `
varying vec2 vQ; varying vec3 vP, vOut; varying vec4 vIs; varying float vOver;
${SANDWIND_GLSL}
void main(){
  if (vOver < 0.) discard;
  vec4 c = dustAt(vQ, vP, vOut, vIs.x, vIs.y); c.a *= vIs.w * smoothstep(0., .55, vOver);
  if (c.a < .006) discard;
  gl_FragColor = c;
}`;
export const SANDWIND_SHADERS = { 'sandwind': [SANDWIND_VERT, SANDWIND_FRAG] };

export function createSandWindView(scene, { rnd = Math.random } = {}) {
  const quad = new THREE.PlaneGeometry(2, 2), geo = new THREE.InstancedBufferGeometry(); geo.index = quad.index; geo.setAttribute('position', quad.attributes.position);
  const at = new Float32Array(PUFFS * 4), is = new Float32Array(PUFFS * 4), gr = new Float32Array(PUFFS * 4);
  const attr = (n, a) => { const b = new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, b); return b; };
  const aAt = attr('aAt', at), aIs = attr('aIs', is), aGround = attr('aGround', gr);
  const U = { uAirNoise: { value: noiseTexture() }, uWind: { value: new THREE.Vector3(1, 0, 0) }, uSunD: ATMOS.sunDir, uLit: { value: new THREE.Color() } };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: SANDWIND_VERT, fragmentShader: SANDWIND_FRAG, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 6; mesh.name = 'sand-wind'; scene.add(mesh);
  const dir = new THREE.Vector2(1, 0), list = [];
  for (let i = 0, n = 0; n < KINDS.length; n++) for (const end = n === KINDS.length - 1 ? PUFFS : i + Math.round(PUFFS * KINDS[n].part); i < end; i++) list.push({ kind: n, life: 0, t: 1e9, k: 0, x: 0, z: 0, g: 0, gx: 0, gz: 0, to: 0, look: 0, sand: 0, slot: rnd(), seed: 0, big: 1, gait: 1, d: 0 });
  let k = 0, turn = 0, all = 0, here = 0; // (all: how much it blows over the open flats too: a great storm's last sand)
  const placeAt = (x, z) => sandPlace(x, z, all);

  /** the ground under it: a little ahead, so it rides over the dunes rather than into them (and is spent against a wall of rock) */
  function feel(p, first) {
    const v = SPEED * p.gait * 0.25, x = p.x + dir.x * v, z = p.z + dir.y * v, s = sample(x, z), e = 3;
    p.to = s.h; p.look = 0.22 + rnd() * 0.08; const dx = (sample(x + e, z).h - s.h) / e, dz = (sample(x, z + e).h - s.h) / e;
    p.sand = biome(s) === 'desert' && !s.wet ? placeAt(p.x, p.z) * (1 - sstep(0.6, 1.4, dx * dir.x + dz * dir.y)) : 0; if (first) { p.g = p.to; p.gx = dx; p.gz = dz; } p.tx = dx; p.tz = dz;
  }
  /** a new one gets up, mostly where you are looking, and so placed that it goes by you in its time */
  function rise(p, x, z, fx, fz) {
    const K = KINDS[p.kind]; p.life = K.life[0] + rnd() * (K.life[1] - K.life[0]); p.t = 0; p.seed = rnd(); p.big = 0.7 + rnd() * 0.6; p.gait = 0.8 + rnd() * 0.45;
    const back = SPEED * p.gait * p.life * 0.5; let w = 0;
    for (let tr = 0; tr < 4 && w < 0.05; tr++) { // (a few tries for a place where it blows: beside a dune, over a cliff)
      const a = rnd() < 0.62 ? Math.atan2(fx, fz) + (rnd() - 0.5) * 1.9 : rnd() * Math.PI * 2, r = K.near + (K.far - K.near) * rnd() ** 0.85, mx = x + Math.sin(a) * r, mz = z + Math.cos(a) * r;
      p.x = mx - dir.x * back; p.z = mz - dir.y * back; w = placeAt(mx, mz);
    }
    if (w < 0.05) { p.sand = p.k = 0; p.life *= 0.12; return; }
    feel(p, true); p.k = p.sand * k; if (!p.sand) p.life *= 0.25;
  }
  return {
    mesh, list, dir, get k() { return k; },
    /** how hard it blows where you stand (0..1): for the grains in the air and the sound of it */
    get here() { return k * here; },
    /** each frame: how hard it is to blow (0..1), which way, round (x, z); light: env.light; camera;
     *  everywhere: 0..1 how much it blows over the open flats too. It turns only when it has died down */
    update(dt, want, dx, dz, x, z, light = null, camera = null, everywhere = 0) {
      sandPlaceBudget(12);
      const turned = dir.x * dx + dir.y * dz < 0.96; if (turned && k < 0.02) { dir.set(dx, dz).normalize(); U.uWind.value.set(dir.x, 0, dir.y); }
      k += ((turned && k >= 0.02 ? 0 : want) - k) * Math.min(1, dt * (turned ? 2.5 : 0.9)); if (k < 0.004) k = 0;
      all = everywhere; if (k) here += (placeAt(x, z) - here) * Math.min(1, dt * 1.2); else here = 0;
      if (!k) { if (mesh.visible) { mesh.visible = false; for (const p of list) p.t = 1e9; } return; }
      if (light) U.uLit.value.copy(light.amb).multiplyScalar(1.25).add(_c.copy(light.sun).multiplyScalar(1.35)); else U.uLit.value.setRGB(0.9, 0.82, 0.69);
      let fx = dir.x, fz = dir.y; if (camera) { const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1; fx = -e[8] / l; fz = -e[10] / l; }
      const cam = camera ? camera.position : _v.set(x, 0, z); turn += dt;
      let n = 0; const wake = 2 + Math.ceil(PUFFS * dt * 0.6); let up = 0;
      for (const p of list) {
        p.t += dt;
        if (p.t >= p.life) { if (up >= wake || k < 0.05 || p.slot > 0.3 + 0.75 * k) { p.d = -1; continue; } up++; const fresh = p.t > 1e8; rise(p, x, z, fx, fz); if (fresh) p.t = p.life * rnd() * 0.5; }
        const v = SPEED * p.gait * (0.75 + 0.35 * k) * (0.86 + 0.14 * Math.sin(turn * 1.3 + p.seed * 40)); p.x += dir.x * v * dt; p.z += dir.y * v * dt; { const s = Math.sin(turn * 0.8 + p.seed * 60) * 0.9 * dt; p.x -= dir.y * s; p.z += dir.x * s; }
        if ((p.look -= dt) <= 0) feel(p, false);
        const e = Math.min(1, dt * 4.5); p.g += (p.to - p.g) * (p.to < p.g - 1.5 ? e * 0.3 : e); p.gx += (p.tx - p.gx) * e; p.gz += (p.tz - p.gz) * e; p.k += (p.sand * k - p.k) * Math.min(1, dt * 1.6);
        if (p.k < 0.01) { p.d = -1; continue; } p.d = (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2; n++;
      }
      list.sort(byFar); // (the farthest first)
      for (let i = 0; i < n; i++) {
        const p = list[i], K = KINDS[p.kind], a = p.t / p.life, s = (K.s0 + (K.s1 - K.s0) * Math.sqrt(a)) * p.big * (0.7 + 0.3 * p.k), j = i * 4;
        at[j] = p.x; at[j + 1] = p.g + s * (0.35 + K.up * a); at[j + 2] = p.z; at[j + 3] = s;
        is[j] = p.seed; is[j + 1] = a; is[j + 2] = K.long; is[j + 3] = K.thick * Math.min(1, 0.25 + 0.8 * p.k) * Math.min(1, p.k * 4) * Math.min(1, a * 6) * Math.min(1, (1 - a) * 3.2);
        gr[j] = p.g; gr[j + 1] = p.gx; gr[j + 2] = p.gz;
      }
      geo.instanceCount = n; mesh.visible = n > 0; aAt.needsUpdate = aIs.needsUpdate = aGround.needsUpdate = true;
    },
  };
}
const _c = new THREE.Color(), _v = new THREE.Vector3(), byFar = (a, b) => b.d - a.d;
