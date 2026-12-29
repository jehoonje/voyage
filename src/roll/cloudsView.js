// The great clouds standing in the rolled land (뭉게구름): vapour, not a shape with a skin. Each is a volume (assets/roll-clouds.bin, grown
// by tools/roll-cloud.py: how far each place in it is from its outside, and how open it is to each side), and light is followed into it as it
// is into the clouds of home's sky (../cloudSea.js): dimmed by the vapour that lies toward the sun, thrown mostly onward by the droplets, so an
// edge before the sun shines; its creases blue with what comes from round about; its rims frayed.
//
// Following light through a volume for every pixel of the screen would melt a phone. So each cloud's picture, as seen from where one is, is
// worked out into a tile of one sheet, a small piece a frame (WORK pixels of it), and drawn as one square. As one walks it is worked out anew
// for each cloud that has turned by more than a couple of degrees, and the new picture blends into the old. Standing still, nothing is worked out.
// The tile holds how much of each light comes from there, not a colour: the hour and the haze are put on as it is drawn.
import * as THREE from 'three';
import { noiseTexture } from '../airlight.js';
import { rolled } from './bend.js';
import { near } from './land.js';
import { GU } from './groundView.js';
import { Q } from '../quality.js';

/** where they stand: u, z, up (m), size, turn, which shape. None on the road (z about 906) or low over it */
export const CLOUDS = [
  [262, 1136, -26, 172, 0.5, 0], [430, 1236, -20, 120, 2.2, 1], [120, 1240, -18, 92, 4, 1], [-250, 1170, -22, 128, 2.6, 0], [-420, 610, 16, 74, 1.1, 1], [640, 480, 34, 58, 3.3, 2],
  [560, 1370, -20, 150, 1.7, 0], [40, 1500, 60, 84, 5.2, 1], [-560, 1560, -18, 140, 0.2, 0], [330, 1890, -10, 150, 2, 0], [-140, 2050, 20, 130, 3.4, 1], [-640, 1030, 70, 46, 0.7, 2],
  [90, 640, 150, 34, 2.4, 2], [-90, 786, 196, 44, 0.9, 2], [240, 430, 128, 24, 1.9, 2], [700, 1820, 10, 110, 4.4, 1],
  [-170, 660, -18, 118, 3, 1], [500, 700, -20, 104, 5.1, 0], [40, 420, -16, 140, 1.4, 0], [720, 930, 118, 62, 0.6, 1], [-300, 240, 20, 120, 2.2, 0],
];
export const SHEET_W = 2048, WORK = 256 * 256, TURNED = 0.042; // px; of a tile a frame; rad: past this a cloud's picture is out of date
/** each cloud's tile (px a side) by how large it can look from the road, and where its two (the one shown, the one worked on) lie in the sheet */
export function tiles(clouds = CLOUDS, k = 1) {
  const want = clouds.map(([, z, up, size]) => { const d = Math.max(size * 0.9, Math.hypot(z - 906, Math.max(0, up)) ), a = size / d; return (a > 0.72 ? 640 : a > 0.4 ? 448 : a > 0.24 ? 320 : 256) * k; });
  const list = []; want.forEach((s, i) => list.push({ i, s, n: 0 }, { i, s, n: 1 })); list.sort((a, b) => b.s - a.s);
  let x = 0, y = 0, row = 0; const at = clouds.map(() => []); for (const t of list) { if (x + t.s > SHEET_W) { x = 0; y += row; row = 0; } at[t.i][t.n] = { x, y, s: t.s }; x += t.s; row = Math.max(row, t.s); }
  return { at, w: SHEET_W, h: Math.ceil((y + row) / 64) * 64 };
}

/* ---------- light followed into one ---------- */
const WV = 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }';
const WF = /* glsl */ `precision highp float; precision highp sampler3D;
uniform sampler3D uBody, uOpen; uniform sampler2D uAirNoise; uniform vec3 uLo, uHi, uEye, uMid, uN, uR, uSun; uniform vec4 uTile; uniform float uHalf, uT, uPx;
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 rg = textureLod(uAirNoise, ((i.xz + vec2(37., 17.) * i.y) + f.xz + .5) / 256., 0.).gb; return mix(rg.x, rg.y, f.y); }
/** how far p is from the outside (minus: in it), its great heads only */
float body(vec3 p){ vec3 q = (p - uLo) / (uHi - uLo), c = clamp(q, 0., 1.); return (texture(uBody, c).r * 255. - 128.) / 127. * .1 + length((q - c) * (uHi - uLo)); }
/** with its curls: round heads with sharp creases between them, small ones on larger ones, and its rims frayed */
float curls(vec3 p, float d){
  vec3 q = p * 17. + vec3(0., -uT * .012, 0.); float a = 1. - abs(n3(q) * 2. - 1.), b = 1. - abs(n3(q * 2.3 + 5.) * 2. - 1.), c = uPx < .011 ? 1. - abs(n3(q * 5.1 - 3.) * 2. - 1.) : .5;
  float low = smoothstep(.16, -.02, p.y), wide = n3(p * 4.1 + 9.) - .5; // (at its foot no heads: level, and hanging in rags)
  d += (.5 - (a * .5 + b * .32 + c * .18)) * mix(.088, .1, low) + wide * .06; float foot = -.012 - p.y + wide * .13 + (.5 - a) * .05; float h = clamp(.5 + .5 * (foot - d) / .07, 0., 1.); return mix(d, foot, h) + .07 * h * (1. - h);
}
float thick(float d){ return smoothstep(.008, -.042, d); }
float hg(float c, float g){ float g2 = g * g; return (1. - g2) / pow(1. + g2 - 2. * g * c, 1.5); }
void main(){
  vec2 uv = (gl_FragCoord.xy - uTile.xy) / uTile.z * 2. - 1.; vec3 up = cross(uN, uR), at = uMid + (uR * uv.x + up * uv.y) * uHalf, rd = normalize(at - uEye);
  vec3 a = (uLo - .06 - uEye) / rd, b = (uHi + .06 - uEye) / rd, lo = min(a, b), hi = max(a, b); float t = max(max(lo.x, max(lo.y, lo.z)), 0.), end = min(hi.x, min(hi.y, hi.z));
  gl_FragColor = vec4(0.); if (end <= t) return;
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), c = dot(rd, uSun), phase = .62 + .5 * mix(hg(c, .55), hg(c, -.2), .5) * .5;
  float T = 1., step_ = .013; vec3 L = vec3(0.); t += jit * .012;
  for (int i = 0; i < 80; i++) {
    if (t > end || T < .02) break; vec3 p = uEye + rd * t; float d = body(p);
    if (d > .075) { t += d - .05; continue; }
    d = curls(p, d); if (d > .006) { t += max(d * .7, .009); continue; }
    float r = thick(d); if (r > .003) {
      // toward the sun: near by with every curl, further on the great heads
      vec3 s1 = p + uSun * .022, s2 = p + uSun * .06, s3 = p + uSun * .14, s4 = p + uSun * .3, s5 = p + uSun * .56;
      float d1 = curls(s1, body(s1)), o = thick(d1) * .03 + thick(body(s2)) * .06 + thick(body(s3)) * .11 + thick(body(s4)) * .2 + thick(body(s5)) * .3;
      float sun = exp(-o * 26.) * .62 + exp(-o * 7.) * .3 + exp(-o * 2.) * .08; sun *= .74 + .34 * clamp((d1 - d) / .02, -1., 1.); // (each curl brighter on the side it turns to the sun) (and what has been thrown about inside comes further than what comes straight)
      vec4 op = texture(uOpen, (p - uLo) / (uHi - uLo)); vec3 way = (op.xyz * 255. - 128.) / 127. * 2.; float fold = .5 + .5 * smoothstep(-.05, .004, d) ; // (deep in a crease less of it all)
      float over = clamp(op.w + way.y * .55, 0., 1.4), under = clamp(op.w - way.y * .55, 0., 1.) * .8;
      float al = 1. - exp(-r * step_ * 95.); L += vec3(sun * phase, over * fold, under * fold) * (al * T); T *= 1. - al;
    }
    t += step_;
  }
  float al = 1. - T; al = min(1., al * 1.021); gl_FragColor = vec4(L * vec3(.8, .8, 1.), al); // (light already dimmed by what lies before it)
}`;

/* ---------- its square, as it is drawn ---------- */
const V = /* glsl */ `
#include <common>
uniform vec3 uEye, uMid; uniform float uRad; varying vec3 vP; varying float vFog;
void main(){
  vec3 to = uEye - uMid; float d = max(length(to), uRad * 1.04), h = min(uRad / sqrt(max(1. - (uRad / d) * (uRad / d), .04)), uRad * 3.4), s = min(uRad * mix(.42, .8, smoothstep(1.5, 2.7, d / uRad)), d * .32); to = normalize(to);
  vec3 r = normalize(cross(abs(to.y) > .9 ? vec3(0., 0., 1.) : vec3(0., 1., 0.), to)), u = cross(to, r); vP = uMid + to * s + (r * position.x + u * position.y) * 2. * h * (d - s) / d; // (brought forward, so that the land about its foot, and behind it where that curls up, does not cut through it)
  vec4 mv = modelViewMatrix * vec4(vP, 1.); vFog = -mv.z; gl_Position = projectionMatrix * mv;
}`;
const F = /* glsl */ `
uniform sampler2D uSheet, uAirNoise; uniform vec3 uEye, uMid, uNa, uRa, uNb, uRb, uSunC, uShade, uBounce, fogColor; uniform vec4 uTa, uTb; uniform float uFine, uHa, uHb, uMix, uShow, fogNear, fogFar; varying vec3 vP; varying float vFog; float ruff = 1.;
vec4 look(vec3 rd, vec3 n, vec3 r, float h, vec4 tile){
  float t = dot(uMid - uEye, n) / dot(rd, n); vec3 q = uEye + rd * t - uMid; vec2 uv = vec2(dot(q, r), dot(q, cross(n, r))) / h * .5 + .5, e = min(uv, 1. - uv);
  float in_ = min(e.x, e.y); if (in_ <= 0. || h <= 0.) return vec4(0.); 
  // (finer than the picture is: its rims frayed and its heads ruffled by noise that stays with it)
  vec2 w = uv * uFine; vec3 f1 = texture2D(uAirNoise, w).rgb - .5, f2 = texture2D(uAirNoise, w.yx * 2.3 + .4).rgb - .5; uv += (f1.gb * .0024 + f2.gb * .0011) / uFine; ruff = 1. + (f1.r * .5 + f2.r * .4) * .3;
  return texture2D(uSheet, tile.xy + clamp(uv, .003, .997) * tile.zw) * smoothstep(0., .02, in_);
}
void main(){
  vec3 rd = vP - uEye; vec4 k = uMix < 1. ? look(rd, uNa, uRa, uHa, uTa) : vec4(0.); if (uMix > 0.) k = mix(k, look(rd, uNb, uRb, uHb, uTb), uMix);
  if (k.a < .004) discard; vec3 c = uSunC * k.r * 1.25 + uShade * k.g * 1.25 + uBounce * k.b; c *= ruff; float f = smoothstep(fogNear, fogFar, vFog); c = mix(c, fogColor * k.a, f); gl_FragColor = vec4(c, k.a) * uShow;
}`;

export function createClouds(scene, renderer) {
  const group = new THREE.Group(), list = [], bodies = []; group.name = 'roll-clouds'; scene.add(group); let ready = false, fetching = false, job = null, sheet = null;
  const base = { uSunC: { value: new THREE.Color(0.96, 0.9, 0.8) }, uShade: { value: new THREE.Color(0.55, 0.605, 0.7) }, uBounce: { value: new THREE.Color(0.4, 0.31, 0.27) } };
  const plan = tiles(CLOUDS), quad = new THREE.PlaneGeometry(1, 1);
  const wu = { uBody: { value: null }, uOpen: { value: null }, uAirNoise: { value: noiseTexture() }, uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3() }, uR: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() }, uTile: { value: new THREE.Vector4() }, uHalf: { value: 1 }, uT: GU.uT, uPx: { value: 0.01 } };
  const work = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: WV, fragmentShader: WF, uniforms: wu, depthTest: false, depthWrite: false, blending: THREE.NoBlending })), room = new THREE.Scene(), eyeCam = new THREE.Camera(); work.frustumCulled = false; room.add(work);
  function read(buf) {
    const d = new DataView(buf); let o = 0; const vol = (data, w, h, l, format) => { const t = new THREE.Data3DTexture(data, w, h, l); t.format = format; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
    while (o + 64 <= buf.byteLength) {
      const n = [0, 1, 2, 3, 4, 5].map((i) => d.getUint32(o + i * 4, true)), f = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => d.getFloat32(o + 24 + i * 4, true)); o += 64; const a = n[0] * n[1] * n[2], b = n[3] * n[4] * n[5] * 4;
      const lo = new THREE.Vector3(f[0], f[1], f[2]), hi = new THREE.Vector3(f[3], f[4], f[5]); bodies.push({ body: vol(new Uint8Array(buf, o, a), n[0], n[1], n[2], THREE.RedFormat), open: vol(new Uint8Array(buf, o + a, b), n[3], n[4], n[5], THREE.RGBAFormat), lo, hi, mid: new THREE.Vector3(f[6], f[7], f[8]), rad: f[9] + 0.03 }); o += a + b; o += (4 - (o % 4)) % 4;
    }
    sheet = new THREE.WebGLRenderTarget(plan.w, plan.h, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); sheet.texture.name = 'roll-clouds';
    CLOUDS.forEach(([u, z, up, size, turn, k], i) => {
      const B = bodies[k], slot = (n) => { const t = plan.at[i][n]; return { t, eye: new THREE.Vector3(), n: new THREE.Vector3(0, 0, 1), r: new THREE.Vector3(1, 0, 0), sun: new THREE.Vector3(), h: 0, d: 1, made: false }; };
      const own = { uSheet: { value: sheet.texture }, uEye: { value: new THREE.Vector3(0, 0, 9) }, uMid: { value: B.mid }, uRad: { value: B.rad }, uNa: { value: null }, uRa: { value: null }, uHa: { value: 0 }, uTa: { value: new THREE.Vector4() }, uNb: { value: null }, uRb: { value: null }, uHb: { value: 0 }, uTb: { value: new THREE.Vector4() }, uMix: { value: 0 }, uFine: { value: 0.32 }, uAirNoise: wu.uAirNoise, uShow: { value: 1 }, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 2 } };
      const mat = new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: F, fog: true, uniforms: { ...own, ...base }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }), mesh = new THREE.Mesh(quad, mat);
      mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.renderOrder = 950; mesh.visible = false; group.add(mesh); const c = { i, u, z, up, size, turn, k, B, mesh, own, a: slot(0), b: slot(1), mix: 0, sun: new THREE.Vector3(), d: 1, seen: true }; put(c); list.push(c);
    });
    ready = true;
  }
  /** a cloud's two pictures over to its square: a the one it had, b the new one (mix: how much of it) */
  function put(c) {
    const o = c.own, w = (v, s) => v.set(s.t.x / plan.w, s.t.y / plan.h, s.t.s / plan.w, s.t.s / plan.h); o.uNa.value = c.a.n; o.uRa.value = c.a.r; o.uHa.value = c.a.made ? c.a.h : 0; w(o.uTa.value, c.a); o.uNb.value = c.b.n; o.uRb.value = c.b.r; o.uHb.value = c.b.made ? c.b.h : 0; w(o.uTb.value, c.b);
  }
  /** how out of date a cloud's picture is: 1 = a new one is due */
  function stale(c) {
    const s = c.b.made ? c.b : null; if (!s) return 1e3 + c.size / c.d; const o = c.own.uEye.value, B = c.B.mid, x = o.x - B.x, y = o.y - B.y, z = o.z - B.z, l = Math.hypot(x, y, z) || 1;
    const turn = Math.acos(Math.min(1, (x * s.n.x + y * s.n.y + z * s.n.z) / l)), far = Math.abs(l - s.d) / s.d, light = Math.acos(Math.min(1, c.sun.dot(s.sun)));
    return Math.max(turn / TURNED, far / 0.07, light / 0.07) * (c.seen ? 1 : 0.4);
  }
  function begin(c) {
    const s = c.b.made ? c.a : c.b, B = c.B; s.made = false; s.eye.copy(c.own.uEye.value); s.n.subVectors(s.eye, B.mid); s.d = s.n.length(); s.n.divideScalar(s.d || 1); s.r.set(0, 1, 0); if (Math.abs(s.n.y) > 0.9) s.r.set(0, 0, 1); s.r.cross(s.n).normalize(); s.sun.copy(c.sun);
    const d = Math.max(s.d, B.rad * 1.04); s.h = Math.min(B.rad / Math.sqrt(Math.max(1 - (B.rad / d) ** 2, 0.04)), B.rad * 3.4) * 1.02; job = { c, s, y: 0, h: Math.max(16, Math.floor(WORK / s.t.s)) };
  }
  const vp = new THREE.Vector4();
  /** the next piece of the picture under way */
  function piece() {
    const { c, s } = job, t = s.t, h = Math.min(job.h, t.s - job.y), B = c.B; wu.uBody.value = B.body; wu.uOpen.value = B.open; wu.uLo.value.copy(B.lo); wu.uHi.value.copy(B.hi); wu.uEye.value.copy(s.eye); wu.uMid.value.copy(B.mid); wu.uN.value.copy(s.n); wu.uR.value.copy(s.r); wu.uSun.value.copy(s.sun); wu.uTile.value.set(t.x, t.y, t.s, 0); wu.uHalf.value = s.h; wu.uPx.value = (2 * s.h) / t.s;
    const was = renderer.getRenderTarget(), auto = renderer.autoClear, sh = renderer.shadowMap.autoUpdate; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; sheet.viewport.set(0, 0, plan.w, plan.h); sheet.scissor.set(t.x, t.y + job.y, t.s, h); sheet.scissorTest = true; renderer.setRenderTarget(sheet); renderer.render(room, eyeCam); renderer.setRenderTarget(was); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = sh;
    job.y += h; if (job.y < t.s) return; s.made = true; if (s === c.a) { c.a = c.b; c.b = s; } c.mix = 0; put(c); job = null; // (the new one comes in over the old)
  }
  const e = new THREE.Euler(0, 0, 0, 'ZYX'), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), inv = new THREE.Matrix4(), fwd = new THREE.Vector3();
  return {
    group, list, base, plan, get ready() { return ready; }, get sheet() { return sheet; }, get job() { return job; }, work,
    fetch() { if (fetching) return; fetching = true; Promise.all([fetch('assets/roll-clouds.bin').then((r) => r.arrayBuffer()), import('three/addons/libs/fflate.module.js')]).then(([b, z]) => { const u = z.gunzipSync(new Uint8Array(b)); read(u.byteOffset || u.byteLength !== u.buffer.byteLength ? u.slice().buffer : u.buffer); }).catch(() => { fetching = false; }); },
    /** turned with the land to where they are for one at x, seen by `camera`; returns how much one is in the midst of one (0..1). k: how far it has
     *  curled up: they gather as it does, and over the flat land there are none */
    update(x, camera, k = 1, dt = 0.016) {
      let inside = 0; const g = Math.min(1, Math.max(0, (k - 0.08) / 0.6)), grown = g * g * (3 - 2 * g), eye = camera.position; group.visible = grown > 0.01 && ready; if (!ready) return 0; fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
      let due = null, most = 1, blank = 0;
      for (const c of list) {
        const a = rolled(x + near(c.u - x), c.up, c.z, v); e.set(0, c.turn, a); q.setFromEuler(e); c.mesh.matrix.compose(v, q, s.setScalar(c.size * Math.max(grown, 0.3))); c.mesh.matrixWorld.copy(c.mesh.matrix);
        c.own.uEye.value.copy(eye).applyMatrix4(inv.copy(c.mesh.matrix).invert()); c.sun.copy(GU.uSunW.value).applyQuaternion(q.invert());
        v.copy(c.B.mid).applyMatrix4(c.mesh.matrix).sub(eye); const d = v.length(), w = d / (c.size * c.B.rad); c.d = d; c.seen = v.dot(fwd) > -c.size; c.mix = Math.min(1, c.mix + dt * 2.2); c.own.uMix.value = c.a.made ? c.mix * c.mix * (3 - 2 * c.mix) : c.mix; c.own.uShow.value = grown * Math.min(1, Math.max(0, (w - 0.45) / 0.5)); c.mesh.visible = c.b.made && c.own.uShow.value > 0.003; c.far = d;
        inside = Math.max(inside, 1 - Math.min(1, Math.max(0, (w - 0.42) / 0.5)) ); if (!c.b.made) blank++;
        if (!job && (c.mix >= 1 || !c.b.made)) { const o = stale(c); if (o > most) { most = o; due = c; } }
      }
      list.slice().sort((a, b) => b.far - a.far).forEach((c, i) => { c.mesh.renderOrder = 950 + i * 0.01; });
      // (till there is a picture of each: more at once)
      if (!job && due) begin(due); for (let n = blank ? 3 : 1; n > 0 && job; n--) piece();
      return grown > 0.01 ? inside * grown : 0;
    },
  };
}
