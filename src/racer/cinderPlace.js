// CINDER PULSE as it is seen (활화산): dusk over the burning ring, smoke before the last of the light; lava on both hands where the way is narrowest, and the
// vents, whose fire comes up through the way itself on the beat (drive.js ventIn: what is seen here is when it burns).
import * as THREE from 'three';
import { landscape, seeded, rough } from './landscape.js';
import { earthMaterial } from './earth.js';
import { BEAT, BLOW } from './drive.js';
import * as LAND from './cinderLand.js';
import { TYPES } from '../vegetation.js';

/** lava laid beside the way: from, to, on which side (1: the left), how wide (m) */
const SIDES = [[[-470, 480], [-100, 470], 1, 16], [[-290, 260], [-90, -190], -1, 15], [[960, -280], [950, 260], 1, 18], [[330, 940], [-210, 1000], -1, 18], [[790, 620], [520, 730], 1, 15]];
const ease = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
const cinder = (x, y, z) => { const k = 0.8 + 0.3 * rough(x * 0.35 + z * 0.2, y * 0.5); return [0.16 * k, 0.125 * k, 0.125 * k]; };

export function createCinderPlace({ renderer, C, Q }) {
  const sides = SIDES.map(([a, b, s, w]) => [C.find(...a), C.find(...b), s, w]).concat(C.alleys.map((q) => [q.i0 + Math.round(q.m * 0.2), q.i0 + Math.round(q.m * 0.8), q.side, 16])), burning = (i, side) => { let m = 0; for (const [a, b, s, w] of sides) if (i >= a && i <= b && (!side || s === side)) { const u = (i - a) / (b - a); m = Math.max(m, w * ease(0, 0.15, u) * ease(1, 0.85, u)); } return m; }, EMBER = new THREE.Color(0xff6a1c);
  const P = landscape({ renderer, C, Q, LAND, time: 0.776, cover: 0.6, bio: { fire: 1 }, stuff: 'ash', heap: 2.5, ground: (way) => earthMaterial({ kind: 'ash', way, U: P0.U }),
    lift(o) { // what lava lies there of itself, and what has been let in beside the way
      let l = o.s ? o.s.lava : -99; if (o.d < 1e3) { if (o.d < 6) l = -99; const m = o.d > 2.5 ? burning(o.i, Math.sign(o.w)) : 0; if (m > 0) { const u = Math.min(o.d - 2.5, 2.5 + m - o.d); if (u > 0) { o.h -= 1.3 * ease(0, 3, u); l = Math.max(l, u); } } } o.kind = Math.max(0, Math.min(1, l / 7)); },
    hue: (s, c) => { c.set(C.sectors[C.sectorAt(s)].tint); const m = burning(Math.round(s / C.step) % C.n, 0); if (m > 0) c.lerp(EMBER, Math.min(0.85, m / 14)); },
    sky(x, z, o) { o.meadow = 0; o.near = 130; o.far = 1900; o.clear = 1300; o.end = 2000; } }), P0 = P, rnd = seeded(91), W = {};
  P.ridges((s, v) => 8.5 + 4 * rough(s * 0.045, 2) + 3 * rough(s * 0.16, v * 3), cinder); P.stones(0x4a3c3e, 1.5, 'float a = gN(vP.xz * 1.9 + vP.y), b = gN(vP.xy * 2.3 + 7.); float k = smoothstep(.1, .0, abs(a - b)) * (.7 + .3 * sin(uT * 1.7 + vP.x * 3.)); outgoingLight += vec3(1.5, .36, .03) * k;');

  /* ---------- the fire in the vents ---------- */
  const F = { uR: { value: 0 }, uT: P.U.uT }, CLOCK = `uniform float uR, uT; attribute float aPh; varying float vOn, vWarn; void clock(){ float u = mod(uR + aPh, ${BEAT.toFixed(2)}); vOn = smoothstep(0., .16, u) * (1. - smoothstep(${(BLOW - 0.15).toFixed(2)}, ${(BLOW + 0.45).toFixed(2)}, u)); vWarn = smoothstep(${(BEAT - 1.7).toFixed(2)}, ${BEAT.toFixed(2)}, u); }`, N_ = 'float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1., 1.)), f.x), f.y); }';
  P.add(function* () {
    const ph = new Float32Array(C.jets.map((j) => j.ph)), M = new THREE.Matrix4(), many = (g, m, up, name) => { g.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1)); const o = new THREE.InstancedMesh(g, m, C.jets.length); C.jets.forEach((j, i) => o.setMatrixAt(i, M.makeTranslation(j.x, C.stillAt(j.s, j.w) + up, j.z))); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 5; o.name = name; P.scene.add(o); return o; };
    /* the mouth: cracked and glowing, brighter as it is about to blow; a ring that runs in to it then */
    const mouth = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2); many(mouth, new THREE.ShaderMaterial({ uniforms: F, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, vertexShader: `${CLOCK} varying vec2 vP; void main(){ clock(); vP = position.xz * 7.6; vec4 w = instanceMatrix * vec4(position.x * 7.6, 0., position.z * 7.6, 1.); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `${N_} uniform float uT; varying float vOn, vWarn; varying vec2 vP; void main(){ float r = length(vP), a = atan(vP.y, vP.x), n = n2(vP * 1.3) * .6 + n2(vP * 3.1) * .4, c = 1. - smoothstep(.0, .13, abs(n - .5)), in_ = smoothstep(5.6, 4.6, r + (n - .5)); vec3 hot = mix(vec3(1.3, .17, .01), vec3(1.9, .85, .12), max(vWarn, vOn)); vec3 col = mix(vec3(.02, .012, .012), hot, clamp(c * (.5 + vWarn) + vOn + vWarn * vWarn * .5 * smoothstep(5., 0., r), 0., 1.)); float ring = smoothstep(.35, .0, abs(r - 5.9)) * (.35 + .65 * max(vWarn, vOn)), run = smoothstep(.3, 0., abs(r - mix(7.4, 1., fract(vWarn * 3.)))) * step(.02, vWarn) * .9; col = mix(col, vec3(1.9, .62, .06), clamp(ring + run, 0., 1.)); gl_FragColor = vec4(col, max(in_ * .92, max(ring, run))); }` }), 0.34, 'vents');
    /* the column: an outside that is torn at the edge, and a core */
    for (const [r0, r1, H, core] of [[3.5, 6.6, 62, 0], [1.9, 3.1, 56, 1]]) { const g = new THREE.CylinderGeometry(1, 1, 1, 26, 22, true).translate(0, 0.5, 0);
      many(g, new THREE.ShaderMaterial({ uniforms: F, transparent: true, depthWrite: false, side: core ? THREE.FrontSide : THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: `${CLOCK} varying vec2 vU; varying float vE; void main(){ clock(); vU = uv; float y = uv.y, tall = ${H.toFixed(1)} * (.15 + .85 * vOn), r = mix(${r0.toFixed(2)}, ${r1.toFixed(2)}, y) * (.5 + .5 * vOn) * (1. + .1 * sin(y * 17. - uT * 21. + aPh) * y); vec4 w = instanceMatrix * vec4(position.x * r + sin(y * 6. - uT * 9.) * y * 1.1, y * tall, position.z * r + cos(y * 5. - uT * 8.) * y * .9, 1.); vec3 n = normalize(vec3(position.x, 0., position.z)), e = normalize(cameraPosition - w.xyz); vE = abs(dot(n, normalize(vec3(e.x, 0., e.z)))); gl_Position = projectionMatrix * viewMatrix * (vOn < .01 ? vec4(0., -1e5, 0., 1.) : w); }`,
        fragmentShader: `${N_} uniform float uT; varying float vOn, vWarn; varying vec2 vU; varying float vE; void main(){ float y = vU.y, n = n2(vec2(vU.x * 14., y * 5. - uT * 7.)) * .6 + n2(vec2(vU.x * 31., y * 13. - uT * 15.)) * .4, a = smoothstep(.0, .55, vE) * smoothstep(1., .35, y + (n - .5) * .5) * (.35 + .9 * smoothstep(.3, .75, n)); vec3 c = ${core ? 'mix(vec3(1.5, .72, .14), vec3(1.2, .34, .03), y)' : 'mix(vec3(1.05, .3, .03), vec3(.55, .06, .015), smoothstep(.1, .9, y))'}; gl_FragColor = vec4(c * a * vOn, 1.); }` }), 0, 'fire'); }
    /* its light on the ground round it */
    const pool = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2); many(pool, new THREE.ShaderMaterial({ uniforms: F, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10, vertexShader: `${CLOCK} varying float vR; void main(){ clock(); vR = length(position.xz); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position.x * 30., 0., position.z * 30., 1.); }`, fragmentShader: 'varying float vOn, vWarn, vR; void main(){ float k = (1. - vR); gl_FragColor = vec4(vec3(1., .32, .06) * k * k * (vOn * .9 + vWarn * .16), 1.); }' }), 0.5, 'firelight'); yield;
  }, 0.3);

  /* ---------- sparks in the air, which go by as one drives ---------- */
  P.add(function* () {
    const N = Q.light ? 420 : 240, S = 130, a = new Float32Array(N * 3), g = new THREE.BufferGeometry(); for (let i = 0; i < N * 3; i++) a[i] = rnd(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const o = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uT: P.U.uT, uPx: { value: Math.min(devicePixelRatio, 2) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `uniform float uT, uPx; varying float vA; void main(){ vec3 s = position * ${S}., d = vec3(uT * 3. + sin(uT * .7 + position.y * 40.) * 2., uT * (2. + 3. * position.x), uT * 1.4); vec3 p = mod(s + d - cameraPosition, ${S}.) - ${S / 2}. + cameraPosition; vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; vA = smoothstep(${S / 2}., 30., -mv.z) * (.5 + .5 * sin(uT * (3. + 6. * position.z) + position.x * 60.)); gl_PointSize = clamp(150. / max(1., -mv.z), 1.5, 7.) * uPx * .6; }`, fragmentShader: 'varying float vA; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(2.2, .75, .16) * (1. - smoothstep(.2, 1., r)) * vA, 1.); }' })); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 5; o.name = 'embers'; P.scene.add(o); P.hide.push(o); yield;
  }, 0.2);

  /* ---------- what stands there: burnt stems, black pillars of cooled rock, cinders ---------- */
  P.add(function* () {
    const dead = [], blocks = [], o = {}; let n = 0, pins = 0; for (let q = 0; q < 3600; q++) {
      const i = Math.floor(rnd() * C.n), sd = rnd() < 0.5 ? 1 : -1, d = 7 + 150 * rnd() ** 1.5, w = sd * ((sd > 0 ? C.L[i] : C.R[i]) + d); o.x = C.x[i] + C.nx[i] * w; o.z = C.z[i] + C.nz[i] * w; if ((++n & 63) === 0) yield; const way = P.lay().way(o.x, o.z, W); if (way && way.d < 6) continue;
      const at = P.lay().lay(o.x, o.z), h = at.h; if (at.kind > 0.02) continue; const sl = Math.hypot(P.lay().lay(o.x + 3, o.z).h - h, P.lay().lay(o.x, o.z + 3).h - h) / 3; if (sl > 0.7) continue; const r = rnd(), v = 0.65 + 0.35 * rnd();
      if (r < 0.1) { if (dead.length < 130) { const k = 1.3 + rnd() * 1.1; dead.push({ x: o.x, y: h - 0.2, z: o.z, a: rnd() * 6.28, sx: k, sy: k * (1 + rnd() * 0.4), c: [v * 0.6, v * 0.5, v * 0.5] }); } }
      else if (r < 0.85) { const k = 0.6 + rnd() ** 3 * 4; blocks.push({ x: o.x, y: h + k * 0.05, z: o.z, a: rnd() * 6.28, sx: k, sy: k * (0.6 + rnd() * 1.1), c: [v, v * 0.9, v * 0.9] }); }
      else if (pins < 46 && d > 16) { pins++; const H = 9 + rnd() * 30, R = 3 + rnd() * 5, ph = rnd() * 40, x0 = o.x, z0 = o.z, lx = (rnd() - 0.5) * 0.3, lz = (rnd() - 0.5) * 0.3; P.rock((u, t) => { const a = u * Math.PI * 2, rr = t > 0.985 ? 0 : R * (1 - 0.75 * t ** 1.3) * (1 + 0.28 * rough(a * 1.5 + ph, t * 5)); return [x0 + Math.cos(a) * rr + lx * H * t, h - 3 + (H + 3) * t, z0 + Math.sin(a) * rr + lz * H * t]; }, 15, 12, cinder, 'spike'); }
    }
    yield* P.plant(TYPES.charred3, dead, { see: 330 }); yield* P.plant(TYPES.basalt, blocks, { see: 380 });
  }, 2);

  let race = null; P.raced = (r) => { race = r; }; P.ticked = () => { if (race) F.uR.value = race.t; };
  P.leave(); return P;
}
