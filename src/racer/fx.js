// What flies off the racers (불꽃, 먼지, 물보라): two clouds of points, one that shines and one that hangs, each moved on by the
// graphics card alone from where and when it was thrown. And the ribbon of light each craft draws behind it.
import * as THREE from 'three';

const VERT = /* glsl */ `attribute vec3 aV; attribute vec4 aC; attribute vec4 aL; uniform float uT, uPx; varying vec4 vC; varying float vK; // aV: its way; aC: colour, and how big (m); aL: born, lives, how the air holds it, weight
void main(){ float a = uT - aL.x, k = a / aL.y; if (a < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; vC = vec4(0.); vK = 1.; return; }
  float d = (1. - exp(-aL.z * a)) / aL.z; vec3 p = position + aV * d + vec3(0., -.5 * aL.w * a * a, 0.); vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uPx * projectionMatrix[1][1] * .5 * aC.w * GROW / max(-mv.z, .1), 1., 220.); vC = vec4(aC.rgb, 1.); vK = k; }`;
const SHINE = 'varying vec4 vC; varying float vK; void main(){ float d = length(gl_PointCoord * 2. - 1.); if (d > 1.) discard; float a = pow(1. - d, 1.6) * (1. - vK) * (1. - vK); gl_FragColor = vec4(vC.rgb * a * 2.2, 1.); }';
const HANG = 'varying vec4 vC; varying float vK; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float d = length(q); if (d > 1.) discard; float a = smoothstep(1., .1, d) * (1. - vK) * smoothstep(0., .12, vK); gl_FragColor = vec4(vC.rgb * (.9 + .25 * -q.y), a * .34); }';
function cloud(n, frag, shine) {
  const g = new THREE.BufferGeometry(), A = { position: 3, aV: 3, aC: 4, aL: 4 }, B = {}; for (const [k, s] of Object.entries(A)) { B[k] = new THREE.BufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, B[k]); } B.aL.array.fill(-99); for (let i = 0; i < n; i++) B.aL.array[i * 4 + 1] = 0.01;
  const m = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uPx: { value: 600 } }, vertexShader: VERT.replace('GROW', shine ? '(1. - .5 * k)' : '(1. + 2.6 * k)'), fragmentShader: frag, transparent: true, depthWrite: false, blending: shine ? THREE.AdditiveBlending : THREE.NormalBlending }), o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = shine ? 6 : 5; let at = 0, lo = n, hi = 0;
  return { o, m, put(x, y, z, vx, vy, vz, r, gg, b, size, life, drag, weight, t) { const i = at; at = (at + 1) % n; const P = B.position.array, V = B.aV.array, C = B.aC.array, L = B.aL.array; P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; V[i * 3] = vx; V[i * 3 + 1] = vy; V[i * 3 + 2] = vz; C[i * 4] = r; C[i * 4 + 1] = gg; C[i * 4 + 2] = b; C[i * 4 + 3] = size; L[i * 4] = t; L[i * 4 + 1] = life; L[i * 4 + 2] = drag; L[i * 4 + 3] = weight; lo = Math.min(lo, i); hi = Math.max(hi, i + 1); },
    send(t, px) { m.uniforms.uT.value = t; m.uniforms.uPx.value = px; if (hi > lo) { for (const [k, s] of Object.entries(A)) { B[k].clearUpdateRanges(); B[k].addUpdateRange(lo * s, (hi - lo) * s); B[k].needsUpdate = true; } lo = n; hi = 0; } }, dispose() { g.dispose(); m.dispose(); } };
}
export function createSparks(scene) {
  const A = cloud(1400, SHINE, true), B = cloud(900, HANG, false); scene.add(A.o, B.o); let t = 0; const R = () => Math.random() - 0.5, c = new THREE.Color();
  return {
    get t() { return t; },
    update(dt, px) { t += dt; A.send(t, px); B.send(t, px); },
    /** n sparks of colour hex out of (x, y, z), carried along at v */
    sparks(x, y, z, v, n, hex, k = 1) { c.set(hex); for (let i = 0; i < n; i++) A.put(x + R(), y + R() * 0.6, z + R(), v.x * 0.7 + R() * 30 * k, v.y * 0.5 + Math.random() * 16 * k, v.z * 0.7 + R() * 30 * k, c.r, c.g, c.b, 0.22 + Math.random() * 0.25, 0.35 + Math.random() * 0.45, 1.6, 22, t); },
    /** the ground, or the sea, torn up behind a craft */
    dust(x, y, z, vx, vz, n, hex, size = 2, up = 5) { c.set(hex); for (let i = 0; i < n; i++) B.put(x + R() * 2.4, y + Math.random() * 0.4, z + R() * 2.4, vx * 0.28 + R() * 9, Math.random() * up, vz * 0.28 + R() * 9, c.r, c.g, c.b, size * (0.6 + Math.random() * 0.8), 0.7 + Math.random() * 0.7, 1.3, 3, t); },
    spray(x, y, z, vx, vz, n) { for (let i = 0; i < n; i++) { const s = i & 1 ? 1 : -1, l = Math.hypot(vx, vz) || 1, nx = vz / l, nz = -vx / l, k = 8 + Math.random() * 16; B.put(x + nx * s, y, z + nz * s, vx * 0.42 + nx * s * k, 5 + Math.random() * 11, vz * 0.42 + nz * s * k, 1.15, 1.35, 1.4, 0.8 + Math.random() * 1.2, 0.6 + Math.random() * 0.55, 0.9, 24, t); } },
    boom(x, y, z, v, a, b) { for (let i = 0; i < 90; i++) { c.set(i & 1 ? a : b); const q = Math.random() * 6.283, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u), k = 14 + Math.random() * 46; A.put(x, y, z, v.x * 0.35 + Math.cos(q) * s * k, Math.abs(u) * k, v.z * 0.35 + Math.sin(q) * s * k, c.r, c.g, c.b, 0.5 + Math.random() * 1.1, 0.6 + Math.random() * 0.9, 1.5, 20, t); } for (let i = 0; i < 26; i++) B.put(x + R() * 3, y + R() * 2, z + R() * 3, v.x * 0.2 + R() * 22, 3 + Math.random() * 12, v.z * 0.2 + R() * 22, 0.3, 0.24, 0.5, 3 + Math.random() * 3, 1 + Math.random(), 1.4, 0, t); },
    /** spores shaken out of a cap */
    spores(x, y, z, v) { for (let i = 0; i < 40; i++) A.put(x + R() * 3, y + Math.random() * 5, z + R() * 3, v.x * 0.15 + R() * 20, Math.random() * 12, v.z * 0.15 + R() * 20, 0.55, 1, 0.8, 0.3 + Math.random() * 0.3, 1 + Math.random() * 1.2, 1.1, 2, t); },
    cell(x, y, z, v, hex) { c.set(hex); for (let i = 0; i < 12; i++) { const q = (i / 12) * 6.283; A.put(x, y, z, v.x * 0.92 + Math.cos(q) * 9, Math.sin(q) * 9, v.z * 0.92 + Math.sin(q) * 5, c.r, c.g, c.b, 0.34, 0.4, 2, 0, t); } },
    dispose() { scene.remove(A.o, B.o); A.dispose(); B.dispose(); },
  };
}

/* ---------- the ribbon behind a craft ---------- */
const SEG = 26;
const RV = /* glsl */ `attribute vec3 aN; attribute vec2 aS; uniform float uW; varying vec2 vS; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); vec3 d = (modelViewMatrix * vec4(aN, 0.)).xyz; vec3 s = cross(normalize(d + vec3(1e-5)), normalize(-mv.xyz)); mv.xyz += normalize(s + vec3(1e-5)) * aS.x * uW * (1. - aS.y * .75); gl_Position = projectionMatrix * mv; vS = aS; }`;
const RF = 'varying vec2 vS; uniform vec3 uC; uniform float uK; void main(){ float e = 1. - abs(vS.x); gl_FragColor = vec4(uC * (pow(e, 2.) * .3 + pow(e, 12.) * .95) * pow(1. - vS.y, 2.) * uK, 1.); }';
export function createRibbon(scene, hex) {
  const n = SEG + 1, pos = new Float32Array(n * 6), way = new Float32Array(n * 6), at = new Float32Array(n * 4), idx = [], P = []; for (let i = 0; i < n; i++) { at[i * 4] = -1; at[i * 4 + 1] = i / SEG; at[i * 4 + 2] = 1; at[i * 4 + 3] = i / SEG; if (i < SEG) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(), a0 = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), a1 = new THREE.BufferAttribute(way, 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', a0); g.setAttribute('aN', a1); g.setAttribute('aS', new THREE.BufferAttribute(at, 2)); g.setIndex(idx);
  const U = { uC: { value: new THREE.Color(hex) }, uK: { value: 0 }, uW: { value: 0.5 } }, m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: RV, fragmentShader: RF, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 4; scene.add(o); let acc = 0;
  return {
    o, set(hex2) { U.uC.value.set(hex2); },
    /** its head at p now; k: how bright; w: how wide */
    update(dt, p, k, w) { U.uK.value += (k - U.uK.value) * Math.min(1, dt * 6); U.uW.value = w; if (!P.length || P[0].distanceToSquared(p) > 3600) { P.length = 0; for (let i = 0; i < n; i++) P.push(p.clone()); } acc += dt; if (acc > 0.016) { acc = 0; const q = P.pop(); q.copy(p); P.unshift(q); } else P[0].copy(p); for (let i = 0; i < n; i++) { const q = P[i], a = P[Math.max(0, i - 1)], b = P[Math.min(SEG, i + 1)]; for (let s = 0; s < 2; s++) { const j = (i * 2 + s) * 3; pos[j] = q.x; pos[j + 1] = q.y; pos[j + 2] = q.z; way[j] = a.x - b.x; way[j + 1] = a.y - b.y; way[j + 2] = a.z - b.z; } } a0.needsUpdate = a1.needsUpdate = true; o.visible = U.uK.value > 0.01; },
    clear() { P.length = 0; U.uK.value = 0; o.visible = false; }, dispose() { scene.remove(o); g.dispose(); m.dispose(); },
  };
}
