// The burning ring's fire and smoke (volcano.js has the land; volcanoGround.js its surface; sky.js its red sky):
//
//   plumes     black smoke out of each great volcano near by, lit from below where it leaves the crater, bent over by the
//              wind and spreading till the sky is full of it
//   fountains  molten rock thrown up out of the crater in bursts, two jets of it, falling back over the rim
//   mountains  each one's own shape under all that, from further off than the far land is laid (volcanoFar.js); no fire is
//              shown before its mountain is
//   streams    the lava running down its flanks, as it is seen from further off than the ground itself is drawn (nearer than
//              that the ground shows it, and this fades out)
//   steam      wisps rising off the ground along the lava
//   motes      ash sifting down about one, embers going up where lava is near
//   its sound  the mountain's rumble, felt as much as heard, and the lava's low boiling by it
//
// All of it runs on the graphics chip from the clock alone (nothing is moved by hand), and none of it is there at all
// away from the ring.
import * as THREE from 'three';
import { AIR, noiseTexture } from './airlight.js';
import { sample } from './world.js';
import { volcanoesNear, streamAngle, streamHalf, fireNear } from './volcano.js';
import { farCone, showAt, CONE_SHOW, FIRE_SHOW } from './volcanoFar.js';
import { hash2 } from './noise.js';
import { sfx } from './sfx.js';
import { noiseSource } from './noiseLoop.js';
import { Q, QUALITY } from './quality.js';

const low = QUALITY === 'low', touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const SEE = 3700, MANY = 3, PUFFS = low ? 40 : touch ? 60 : 90, BITS = low ? 260 : touch ? 460 : 800, MOTES = low ? 160 : touch ? 260 : 460, WISPS = low ? 10 : 22, WISP_CELL = 26;
const WIND = [0.83, 0.56];
const NOISE = 'uniform sampler2D uAirNoise; float mN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }\n';
const FAR = 'gl_Position.z = min(gl_Position.z, gl_Position.w * .99999);'; // (what is past the far plane is drawn all the same: how far off it shows is uShow's, volcanoFar.js, not where one happens to look)
const HAZE = 'uniform vec3 uHaze; uniform float uSee, uShow; float hazeAt(float d){ return 1. - exp(-pow(d / uSee, 1.5)); }\n';

/* ---------- smoke ---------- */
const PLUME_V = /* glsl */ `
attribute vec2 aQ; attribute vec4 iS; uniform vec4 uVent; uniform float uT, uHard; varying vec2 vQ; varying float vAge, vSeed, vD;
void main(){
  float t = fract(uT * (.011 + .004 * iS.y) + iS.x), up = 1. - pow(1. - t, 1.75), h = up * (620. + 520. * iS.z) * (.75 + .5 * uHard), w = uVent.w;
  float blow = h * h * .00055 + t * t * 620., wide = w * .28 + h * .17; float a = iS.w * 6.2832 + t * 2.2;
  vec3 c = uVent.xyz + vec3(${WIND[0]} * blow + cos(a) * wide * .62 * sqrt(iS.y), h - 18., ${WIND[1]} * blow + sin(a) * wide * .62 * sqrt(iS.y));
  float s = (w * .8 + h * .3 + t * 230. * iS.y + 34. * iS.y) * (.85 + .5 * iS.z), r = iS.w * 40. + t * (iS.z - .5) * 3.; vec2 q = mat2(cos(r), -sin(r), sin(r), cos(r)) * aQ;
  vec4 mv = viewMatrix * vec4(c, 1.); mv.xy += q * s; gl_Position = projectionMatrix * mv; ${FAR} vQ = aQ; vAge = t; vSeed = iS.x * 61. + iS.w * 17.; vD = -mv.z;
}`;
const PLUME_F = /* glsl */ `
varying vec2 vQ; varying float vAge, vSeed, vD; uniform float uT, uHard; uniform vec3 uLit, uDark; ${NOISE}${HAZE}
float puff(vec2 q){ float r = length(q), n = mN(q * 2.1 + vSeed) * .52 + mN(q * 4.9 + vSeed * 1.7 + uT * .05) * .3 + mN(q * 11. - vSeed) * .18; return smoothstep(1., .5, r + (n - .5) * 1.15); }
void main(){
  float d = puff(vQ); if (d < .01) discard;
  float up = puff(vQ + vec2(-.05, .11)), rim = clamp((d - up) * 1.6 + .5, 0., 1.); // (thicker below than above here: its upper side, in the light)
  float hot = exp(-vAge * 17.) * (.55 + .6 * uHard);
  vec3 c = mix(uDark, uLit, rim * rim * rim * (.25 + .6 * vAge) * .8) + vec3(1.1, .28, .035) * hot * (.4 + 1.1 * (1. - rim)) ;
  c = mix(c, uHaze, hazeAt(vD) * .6); float a = d * smoothstep(0., .015, vAge) * pow(max(1. - vAge, 0.), .8) * mix(1., .8, vAge);
  gl_FragColor = vec4(c, a * uShow);
}`;

/* ---------- the fountains ---------- */
const BIT_V = /* glsl */ `
attribute vec4 iS; attribute vec2 iP; uniform vec4 uVent; uniform float uT, uHard, uPx; varying float vK, vD, vB;
void main(){
  float life = 5.2 + 3.6 * iS.y, t = uT / life + iS.x, k = fract(t), n = floor(t), rnd = fract(sin((n + iS.z * 57.) * 12.9898) * 43758.5453), s = k * life;
  float burst = .45 + .55 * smoothstep(-.2, .9, sin(n * 1.7 + uT * 0. + iS.z * .8)); // (a throw is harder or softer as a whole)
  float side = step(.5, iP.x) * 2. - 1., v = (34. + 40. * iP.y * rnd) * (.72 + .42 * uHard) * burst, a = iS.w * 6.2832, out_ = (4. + 19. * rnd * iP.y);
  vec3 dir = vec3(cos(a) * out_ + side * 11. * ${WIND[1].toFixed(2)}, v, sin(a) * out_ - side * 11. * ${WIND[0].toFixed(2)});
  vec3 p = uVent.xyz + vec3(side * uVent.w * .16 * ${WIND[1].toFixed(2)}, 0., -side * uVent.w * .16 * ${WIND[0].toFixed(2)}) + dir * s + vec3(0., -4.9 * 1.7 * s * s, 0.);
  float dead = step(p.y, uVent.y - 60.); vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; ${FAR} if (dead > .5) gl_Position = vec4(2., 2., 2., 1.);
  float size = (1.6 + 5.6 * iP.y * iP.y) * (1. - .55 * k); vB = clamp(uPx * size / max(-mv.z, 1.) / 1.6, 0., 1.); gl_PointSize = clamp(uPx * size / max(-mv.z, 1.), 1.6, 60.); vK = k; vD = -mv.z;
}`;
const BIT_F = /* glsl */ `
varying float vK, vD, vB; ${HAZE}
void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (r > 1.) discard; vec3 c = mix(vec3(1.6, .95, .3), vec3(1.15, .24, .02), smoothstep(.05, .5, vK)); c = mix(c, vec3(.4, .03, .01), smoothstep(.55, 1., vK)); gl_FragColor = vec4(c * (1. - hazeAt(vD) * .7), (1. - r * r) * (.35 + .65 * vB) * smoothstep(1., .85, vK) * uShow); }`;
/** the light over the crater, and of the jets themselves */
const GLOW_V = 'attribute vec2 aQ; uniform vec4 uVent; uniform vec2 uSize; varying vec2 vQ; varying float vD; void main(){ vec4 mv = viewMatrix * vec4(uVent.xyz + vec3(0., uSize.y * .42, 0.), 1.); mv.xy += aQ * uSize; gl_Position = projectionMatrix * mv; ' + FAR + ' vQ = aQ; vD = -mv.z; }';
const GLOW_F = `varying vec2 vQ; varying float vD; uniform float uT, uHard; ${NOISE}${HAZE}
void main(){ float y = vQ.y * .5 + .5, x = vQ.x; float e = exp(-dot(vQ, vQ) * 3.6) * (1. - smoothstep(.75, 1., length(vQ))); float j = 0.; for (int i = 0; i < 2; i++) { float s = float(i) * 2. - 1., w = .035 + .2 * y, n = mN(vec2(x * 9. + s * 3., y * 7. - uT * 1.9)) * .6 + mN(vec2(x * 23., y * 15. - uT * 3.4 + s)) * .4; j += smoothstep(w, 0., abs(x - s * (.04 + .46 * y * y)) + (n - .5) * .16) * smoothstep(.95, .2, y / (.62 + .38 * uHard) + (n - .5) * .5) * smoothstep(.16, .24, y) * (.25 + .75 * smoothstep(.35, .75, mN(vec2((x - s * .05) / (.12 + y) * 9., y * 5. - uT * 2.6)))); }
  vec3 c = vec3(1.1, .27, .04) * e * (.5 + .35 * uHard + .06 * sin(uT * 5.)) + mix(vec3(1.1, .2, .02), vec3(1.5, .8, .2), smoothstep(.75, .25, y)) * j * (.3 + .55 * uHard); gl_FragColor = vec4(c * (1. - hazeAt(vD) * .6), uShow); }`;

/* ---------- the lava on its flanks, from afar ---------- */
const RUN_V = /* glsl */ `
attribute vec3 aL; varying vec3 vL, vW; varying float vD;
void main(){ vL = aL; vW = position; vec4 mv = viewMatrix * vec4(position, 1.); vD = -mv.z; gl_Position = projectionMatrix * mv; ${FAR} gl_Position.z -= .013; } // (some three hundredths of the way nearer: over the coarser ground it is seen on from afar)`;
const RUN_F = /* glsl */ `
varying vec3 vL, vW; varying float vD; uniform float uT; ${NOISE}${HAZE}
void main(){
  float e = abs(vL.x), w = vL.z, u = vL.y; vec2 q = vec2(vL.x * w * .16, (u - uT * 2.6) * .045);
  float n = mN(q * 2.) * .5 + mN(q * 5.3 + 7.) * .32 + mN(q * 12. - 3.) * .18, edge = 1. - smoothstep(.62, 1., e + (n - .5) * .55); if (edge < .01) discard;
  float h = .5 + (n - .5) * 1.5 + .22 * (1. - e); vec3 c = mix(vec3(.2, .02, .008), vec3(1.05, .26, .02), smoothstep(.2, .55, h)); c = mix(c, vec3(1.3, .72, .16), smoothstep(.62, .95, h));
  float in_ = smoothstep(95., 185., vD) * mix(1., smoothstep(12., 90., vW.y), smoothstep(1300., 2200., vD)); // (its last reaches, out on the plain, are lost in the haze with the mountain's foot)
  gl_FragColor = vec4(mix(c, uHaze * 1.2, hazeAt(vD) * .7), edge * in_ * uShow * (1. - hazeAt(vD) * .5)); if (gl_FragColor.a < .01) discard;
}`;

/* ---------- steam off the ground ---------- */
const WISP_V = /* glsl */ `
attribute vec2 aQ; attribute vec4 iA, iB; uniform float uT; varying vec2 vQ; varying float vT, vK, vD, vS_, vUp;
void main(){
  vUp = 1. - smoothstep(9., 34., cameraPosition.y - iA.y); // (from the air they would only veil the ground right under one)
  float t = fract(uT * .055 * (.8 + .4 * iB.x) + iB.y), s = iA.w * (.55 + 1.25 * t); vec3 c = iA.xyz + vec3(${WIND[0]} * t * t * 7., t * iA.w * 1.9 + s * .4, ${WIND[1]} * t * t * 7.);
  vec4 mv = viewMatrix * vec4(c, 1.); float r = iB.y * 30. + t * (iB.x - .5) * 2.; mv.xy += mat2(cos(r), -sin(r), sin(r), cos(r)) * aQ * s; gl_Position = projectionMatrix * mv; vQ = aQ; vT = t; vK = iB.z; vD = -mv.z; vS_ = iB.y * 70. + iB.x * 9.;
}`;
const WISP_F = /* glsl */ `
varying vec2 vQ; varying float vT, vK, vD, vS_, vUp; uniform float uT; uniform vec3 uLit; ${NOISE}${HAZE}
void main(){ float n = mN(vQ * 1.6 + vS_) * .55 + mN(vQ * 4.1 - vS_ - uT * .1) * .3 + mN(vQ * 9. + vS_) * .15, a = smoothstep(1., .1, length(vQ) + (n - .5) * 1.5) * smoothstep(0., .12, vT) * (1. - smoothstep(.35, 1., vT)) * .3 * smoothstep(2.5, 9., vD) * (1. - smoothstep(110., 170., vD)) * vUp; if (a < .004) discard;
  gl_FragColor = vec4(mix(uHaze * .85, uLit, .35) + vec3(.8, .16, .02) * vK * exp(-vT * 6.), a); }`;

/* ---------- ash and embers about one ---------- */
const MOTE_V = /* glsl */ `
attribute vec4 iS; uniform vec3 uCam; uniform float uT, uPx, uHot; varying float vE, vA;
void main(){
  float e = step(iS.w, .3 + .3 * uHot); vec3 box = vec3(38., 20., 38.), v = e > .5 ? vec3(1.1, 1.5 + iS.y, .7) : vec3(1.6, -.75 - .5 * iS.y, 1.);
  vec3 p = iS.xyz * box + v * uT * (.7 + .6 * iS.w) + vec3(sin(uT * 1.1 + iS.w * 40.), sin(uT * .7 + iS.x * 30.) * .4, cos(uT * .9 + iS.z * 50.)) * (e > .5 ? .7 : .5); p = mod(p - uCam + box * .5, box) - box * .5; float d = length(p);
  vec4 mv = viewMatrix * vec4(p + uCam, 1.); gl_Position = projectionMatrix * mv; vE = e * step(fract(iS.w * 7.3), uHot); vA = (1. - smoothstep(10., 18.5, d)) * smoothstep(.6, 1.6, d) * (e > .5 ? vE * (.55 + .45 * sin(uT * 9. + iS.x * 90.)) : .75);
  gl_PointSize = clamp(uPx * (e > .5 ? .02 + .022 * iS.y : .022 + .05 * iS.y * iS.y) / max(-mv.z, .3), 1.2, 22.);
}`;
const MOTE_F = 'varying float vE, vA; uniform vec3 uLit; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (r > 1. || vA < .01) discard; gl_FragColor = vE > .5 ? vec4(mix(vec3(1.2, .3, .03), vec3(1.6, .9, .3), 1. - r), vA * (1. - r)) : vec4(uLit * .5 + .05, vA * (1. - r * r) * .7); }';
export const VOLCANO_SHADERS = { 'volcano-plume': [PLUME_V, PLUME_F], 'volcano-bits': [BIT_V, BIT_F], 'volcano-glow': [GLOW_V, GLOW_F], 'volcano-run': [RUN_V, RUN_F], 'volcano-wisp': [WISP_V, WISP_F], 'volcano-mote': [MOTE_V, MOTE_F] };

/** the ribbons of one volcano's streams: each across from bank to bank, lying on the land (aL: −1..1 across, m along, half its width). A generator: a little at a time */
export function* streamRibbons(v) {
  const pos = [], att = [], ix = [];
  for (const q of v.streams) {
    let first = true;
    for (let r = v.rc * 0.72; r <= q.end; r += 15) {
      const a = streamAngle(q, r), w = streamHalf(q, r) + 2.4, cx = v.x + Math.sin(a) * r, cz = v.z + Math.cos(a) * r, b = streamAngle(q, r + 5), dx = v.x + Math.sin(b) * (r + 5) - cx, dz = v.z + Math.cos(b) * (r + 5) - cz, l = Math.hypot(dx, dz), nx = dz / l, nz = -dx / l, o = pos.length / 3;
      for (const s of [-1, 0, 1]) { const x = cx + nx * w * s, z = cz + nz * w * s; pos.push(x, sample(x, z).h + 1.4, z); att.push(s, r, w); }
      if (!first) for (const k of [0, 1]) ix.push(o - 3 + k, o + k, o - 2 + k, o - 2 + k, o + k, o + 1 + k);
      first = false;
      if (o % 24 === 0) yield;
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(att, 3)); g.setIndex(ix); g.computeBoundingSphere(); return g;
}

/** warm(group): its shaders built ahead (warm.js compileFor); nothing shows till they are */
export function createVolcanoView(scene, env, farland, { warm = null } = {}) {
  const group = new THREE.Group(); group.name = 'volcanoes'; group.visible = false; scene.add(group);
  const U = { uT: { value: 0 }, uAirNoise: { value: noiseTexture() }, uHaze: { value: new THREE.Color() }, uSee: { value: 2600 }, uShow: { value: 1 }, uLit: { value: new THREE.Color() }, uDark: { value: new THREE.Color() }, uPx: { value: 900 }, uCam: { value: new THREE.Vector3() }, uHot: { value: 0 } };
  const quad = (n, extra) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); g.setAttribute('aQ', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; for (const k in extra) g.setAttribute(k, new THREE.InstancedBufferAttribute(extra[k], 4)); return g; };
  const rnds = (n, w = 4) => { const a = new Float32Array(n * w); for (let i = 0; i < a.length; i++) a[i] = hash2(i * 3 + w, i * 7 - 5); return a; };
  const make = (cls, geo, [v, f], uniforms, o = {}) => { const m = new cls(geo, new THREE.ShaderMaterial({ uniforms: { ...U, ...uniforms }, vertexShader: v, fragmentShader: f, transparent: true, depthWrite: false, ...o })); m.frustumCulled = false; return m; };
  const S = VOLCANO_SHADERS;
  let built = false, warmed = !warm; const seats = []; let wisps = null, motes = null, wa = null, wb = null, wt = 0, wx = 1e9, wz = 1e9;
  function build() {
    built = true;
    const pq = quad(PUFFS, { iS: rnds(PUFFS) }); { const a = pq.attributes.iS.array; for (let i = 0; i < PUFFS; i++) a[i * 4] = i / PUFFS; } // (one after another)
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BITS * 3), 3)); bg.setAttribute('iS', new THREE.BufferAttribute(rnds(BITS), 4)); bg.setAttribute('iP', new THREE.BufferAttribute(rnds(BITS, 2), 2));
    for (let i = 0; i < MANY; i++) {
      const own = { uVent: { value: new THREE.Vector4() }, uHard: { value: 0.5 }, uSize: { value: new THREE.Vector2(240, 300) }, uShow: { value: 0 } }, g = new THREE.Group(); g.visible = false; group.add(g);
      const plume = make(THREE.Mesh, pq, S['volcano-plume'], own), bits = make(THREE.Points, bg, S['volcano-bits'], own, { blending: THREE.AdditiveBlending }), glow = make(THREE.Mesh, quad(1, {}), S['volcano-glow'], own, { blending: THREE.AdditiveBlending });
      const run = make(THREE.Mesh, new THREE.BufferGeometry(), S['volcano-run'], own), cone = new THREE.Mesh(new THREE.BufferGeometry(), farland.coneMaterial()); cone.renderOrder = 4; plume.renderOrder = 6; glow.renderOrder = 7; bits.renderOrder = 8; run.renderOrder = 5; g.add(cone, plume, glow, bits, run); seats.push({ g, own, run, cone, fire: [plume, glow, bits, run], v: null });
    }
    wa = new Float32Array(WISPS * 4); wb = new Float32Array(WISPS * 4); const wg = quad(WISPS, { iA: wa, iB: wb }); wisps = make(THREE.Mesh, wg, S['volcano-wisp'], {}); wisps.renderOrder = 9; group.add(wisps);
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3)); mg.setAttribute('iS', new THREE.BufferAttribute(rnds(MOTES), 4)); motes = make(THREE.Points, mg, S['volcano-mote'], {}); motes.renderOrder = 10; group.add(motes);
    if (warm) { const done = () => { warmed = true; }; try { warm(group).then(done, done); } catch { done(); } }
  }
  // what stands still of each volcano near by (its mountain from afar, its streams' ribbons): made once, the nearest first, about a
  // millisecond a frame (all at once it was a stutter as one came near), and kept while it is of use
  const stands = new Map(), found = []; let job = null;
  function* standOf(v) {
    const run = yield* streamRibbons(v), c = yield* low ? farCone(v, 64, 12) : farCone(v);
    const g = new THREE.BufferGeometry(), n = c.pos.length / 3; g.setAttribute('position', new THREE.BufferAttribute(c.pos, 3)); g.setAttribute('aLand', new THREE.BufferAttribute(c.land, 4)); g.setAttribute('aLift', new THREE.BufferAttribute(new Float32Array(n), 1)); g.setAttribute('aHot', new THREE.BufferAttribute(c.hot, 1)); g.setIndex(new THREE.BufferAttribute(c.ix, 1)); g.computeVertexNormals(); g.computeBoundingSphere();
    return { run, cone: g };
  }
  function makeStands(ms) {
    if (job && !found.some((v) => v.k === job.k)) job = null; // (gone past before it was done)
    const t0 = performance.now();
    do {
      if (!job) { const v = found.slice(0, MANY).find((q) => !stands.has(q.k)); if (!v) return; job = { k: v.k, it: standOf(v) }; }
      const r = job.it.next(); if (!r.done) continue;
      stands.set(job.k, r.value); job = null;
      for (const [k, old] of stands) { if (stands.size <= 7) break; if (found.some((v) => v.k === k)) continue; stands.delete(k); old.run.dispose(); old.cone.dispose(); }
    } while (performance.now() - t0 < ms);
  }

  /** the steam: out of the ground by the lava nearest one, looked for anew as one goes */
  function seekWisps(px, pz) {
    wx = px; wz = pz; const l = [], ci = Math.floor(px / WISP_CELL), cj = Math.floor(pz / WISP_CELL);
    for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
      const a = ci + i, b = cj + j, x = (a + hash2(a * 5 + 1, b * 3)) * WISP_CELL, z = (b + hash2(a * 7, b * 9 + 2)) * WISP_CELL, s = sample(x, z); if (s.fire < 0.7 || s.lava > 5) continue;
      const by = Math.max(0, 1 - Math.abs(s.lava + 1) / 16); if (by < 0.05 && hash2(a - 3, b + 11) > 0.16) continue;
      l.push([Math.hypot(x - px, z - pz) - by * 40, x, s.h - 0.3, z, 3 + 3.5 * hash2(a + 2, b - 6) + by * 2.5, hash2(a, b + 40), hash2(a + 40, b), by]);
    }
    l.sort((p, q) => p[0] - q[0]);
    for (let i = 0; i < WISPS; i++) { const q = l[i]; wa.set(q ? [q[1], q[2], q[3], q[4]] : [0, -900, 0, 0.01], i * 4); wb.set(q ? [q[5], q[6], q[7], 0] : [0, 0, 0, 0], i * 4); }
    wisps.geometry.attributes.iA.needsUpdate = wisps.geometry.attributes.iB.needsUpdate = true;
  }

  /* ---------- its sound ---------- */
  let set = null, stop = null, tried = -1e9, told = 0;
  function voice() {
    tried = performance.now();
    sfx.make((ctx, out) => {
      const g = ctx.createGain(), T = ctx.currentTime, all = []; g.gain.value = 1; g.connect(out);
      const line = (secs, dull, type, f, q) => { const n = noiseSource(ctx, secs, dull), b = ctx.createBiquadFilter(), a = ctx.createGain(); b.type = type; b.frequency.value = f; b.Q.value = q; a.gain.value = 0; n.connect(b); b.connect(a); a.connect(g); n.start(T); all.push(n); return a; };
      const deep = line(7.1, 0.97, 'lowpass', 74, 0.8), roar = line(5.3, 0.9, 'lowpass', 240, 0.4), boil = line(3.7, 0.7, 'bandpass', 190, 1.6), hiss = line(4.4, 0.1, 'highpass', 3200, 0.3);
      set = (near, burst, lava) => { const t = ctx.currentTime, to = (p, v, s) => p.setTargetAtTime(v, t, s); to(deep.gain, 1.5 * near * (0.6 + 0.7 * burst), 0.5); to(roar.gain, 0.5 * near * near * burst, 0.35); to(boil.gain, 0.75 * lava, 0.3); to(hiss.gain, 0.028 * lava, 0.3); };
      stop = () => { const u = ctx.currentTime; g.gain.setTargetAtTime(0, u, 0.4); setTimeout(() => { for (const n of all) try { n.stop(); } catch { /* already */ } g.disconnect(); }, 2500); };
    });
  }
  const hush = () => { if (stop) stop(); stop = set = null; };

  let hardNow = 0;
  return {
    group,
    /** 0..1: how hard the nearest one throws just now */
    get burst() { return hardNow; },
    /** once a frame: bio.fire says how much of the ring one is in */
    update(dt, now, camera, px, py, pz, bio, height, muted = false) {
      if (!fireNear(px, pz, SEE)) { if (group.visible) { group.visible = false; hush(); } hardNow = 0; return; }
      if (!built) build(); group.visible = true; const t = (now / 1000) % 40000, L = env.light, K = env.skyUniforms; U.uT.value = t; U.uCam.value.copy(camera.position); U.uPx.value = (height / 2) / Math.tan((camera.fov * Math.PI) / 360);
      U.uHaze.value.copy(K.uFogC.value).lerp(K.uHorizon.value, 0.5); U.uLit.value.copy(K.uHorizon.value).multiplyScalar(0.62); U.uDark.value.setRGB(0.034, 0.024, 0.025).multiplyScalar(0.35 + 0.65 * L.day); U.uSee.value = 1500 + 1300 * bio.fire; if (bio.fire < 0.5) { U.uLit.value.multiplyScalar(0.8); }
      volcanoesNear(px, pz, SEE, found); found.sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
      makeStands(1.2);
      let near = 0; hardNow = 0;
      for (let i = 0; i < MANY; i++) {
        const s = seats[i], v = found[i], st = v && stands.get(v.k), far = v ? Math.hypot(v.x - camera.position.x, v.z - camera.position.z) : 0; s.g.visible = !!st && warmed && far < CONE_SHOW[0]; if (!v) { s.v = null; continue; }
        if (st) { const k = s.own.uShow.value = showAt(FIRE_SHOW, far); for (const m of s.fire) m.visible = k > 0.002; s.cone.material.uniforms.uShow.value = showAt(CONE_SHOW, far); s.cone.visible = farland.group.visible; }
        if (st && s.v !== v) { s.v = v; s.run.geometry = st.run; s.cone.geometry = st.cone; s.cone.position.set(v.x, 0, v.z); s.own.uVent.value.set(v.x, sample(v.x, v.z).h, v.z, v.rc); }
        const p = Math.max(0, Math.sin(t * 0.21 + v.seed) * 0.6 + Math.sin(t * 0.083 + v.seed * 2.3) * 0.5), hard = Math.min(1, 0.42 + 0.22 * v.big + 0.6 * p); s.own.uHard.value = hard; s.own.uSize.value.set(v.rc * (3.2 + 1.2 * hard), v.rc * (3.4 + 2.6 * hard));
        const d = Math.hypot(v.x - px, v.z - pz), k = Math.max(0, 1 - d / 2600) ** 1.5; if (k > near) { near = k; hardNow = hard; }
      }
      const here = sample(px, pz), lava = bio.fire > 0.2 ? Math.max(0, 1 + Math.min(0, here.lava) / 34) : 0; U.uHot.value += (Math.min(1, 0.15 + lava * 1.2 + near * 0.3) - U.uHot.value) * Math.min(1, dt * 0.8);
      motes.visible = bio.fire > 0.25; wisps.visible = bio.fire > 0.25; if (wisps.visible && ((wt -= dt) <= 0 || Math.hypot(px - wx, pz - wz) > 60) && Math.hypot(px - wx, pz - wz) > 9) { wt = 0.7; seekWisps(px, pz); }
      if (muted) hush(); else if (!set) { if (performance.now() - tried > 1500) voice(); } else if (performance.now() - told > 120) { told = performance.now(); set(near, hardNow, lava * lava * Math.min(1, Math.max(0, 1 - (py - here.h) / 40))); }
    },
    hush,
  };
}
