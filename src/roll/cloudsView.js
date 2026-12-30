// The great clouds standing in the rolled land (뭉게구름): vapour, as home's sky has it (../cloudSea.js), and lit by the same sum: dimmed by the
// vapour that lies toward the sun, scattered about inside so that they are white and pale grey and never dark, their edges melting away. Each
// is a small volume (assets/roll-clouds.bin, grown by tools/roll-cloud.py: how far each place in it is from its outside, and how open it is).
//
// Following light through a volume for every pixel of the screen would melt a phone. So each cloud's picture, as seen from where the eye is, is
// worked out into a small tile and drawn as one square; as soft as they are, a coarse one does. The picture must never be told from the cloud itself: it is made anew
// before what is off in it comes to a third of a pixel of the screen (SLIP), the most off first, WORK pixels a frame at most, and it is of the
// volume alone: nothing in it hangs on the tile or on the hour, or it would crawl over the cloud as one walks. Standing still, nothing is worked out.
// The tile holds how much of each light comes from there, not a colour: the hour and the haze are put on as it is drawn.
import * as THREE from 'three';
import { noiseTexture } from '../airlight.js';
import { rolled } from './bend.js';
import { near } from './land.js';
import { GU } from './groundView.js';

/** where they stand: u, z, up (m), size, turn, which shape. None on the road (z about 906) or low over it */
export const CLOUDS = [
  [262, 1136, -26, 172, 0.5, 0], [430, 1236, -20, 120, 2.2, 1], [120, 1240, -18, 92, 4, 1], [-250, 1170, -22, 128, 2.6, 0], [-420, 610, 16, 74, 1.1, 1], [640, 480, 34, 58, 3.3, 2],
  [560, 1370, -20, 150, 1.7, 0], [40, 1500, 60, 84, 5.2, 1], [-560, 1560, -18, 140, 0.2, 0], [330, 1890, -10, 150, 2, 0], [-140, 2050, 20, 130, 3.4, 1], [-640, 1030, 70, 46, 0.7, 2],
  [90, 640, 150, 34, 2.4, 2], [-90, 786, 196, 44, 0.9, 2], [240, 430, 128, 24, 1.9, 2], [700, 1820, 10, 110, 4.4, 1],
  [-170, 660, -18, 118, 3, 1], [500, 700, -20, 104, 5.1, 0], [40, 420, -16, 140, 1.4, 0], [720, 930, 118, 62, 0.6, 1], [-300, 240, 20, 120, 2.2, 0],
];
export const SHEET_W = 1024, WORK = 112000, SLIP = 0.3; // px; px of tiles a frame at most; px of the screen
/** each cloud's tile (px a side) by how large it can look from the road, and where that lies in the sheet */
export function tiles(clouds = CLOUDS, k = 1) {
  const want = clouds.map(([, z, up, size]) => { const d = Math.max(size * 0.9, Math.hypot(z - 906, Math.max(0, up)) ), a = size / d; return (a > 0.72 ? 256 : a > 0.4 ? 192 : a > 0.24 ? 160 : 128) * k; });
  const list = []; want.forEach((s, i) => list.push({ i, s })); list.sort((a, b) => b.s - a.s);
  let x = 0, y = 0, row = 0; const at = []; for (const t of list) { if (x + t.s > SHEET_W) { x = 0; y += row; row = 0; } at[t.i] = { x, y, s: t.s }; x += t.s; row = Math.max(row, t.s); }
  return { at, w: SHEET_W, h: Math.ceil((y + row) / 64) * 64 };
}

/* ---------- light followed into one ---------- */
const WV = 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }';
const WF = /* glsl */ `precision highp float; precision highp sampler3D;
uniform sampler3D uBody, uOpen; uniform sampler2D uAirNoise; uniform vec3 uLo, uHi, uEye, uMid, uN, uR, uSun; uniform vec4 uTile; uniform float uHalf;
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); vec2 rg = textureLod(uAirNoise, ((i.xz + vec2(37., 17.) * i.y) + f.xz + .5) / 256., 0.).gb; return mix(rg.x, rg.y, f.y); }
/** how far p is from the outside (minus: in it), its great heads only */
float body(vec3 p){ vec3 q = (p - uLo) / (uHi - uLo), c = clamp(q, 0., 1.); return (texture(uBody, c).r * 255. - 128.) / 127. * .2 + length((q - c) * (uHi - uLo)); }
/** with its billows: wide ones wearing smaller ones, all of them round and soft; level at its foot */
float billows(vec3 p, float d){
  float a = n3(p * 5.2 + 3.), b = n3(p * 11.5 - 7.); d += (.5 - a) * .2 + (.5 - b) * .12 + (.5 - n3(p * 24. + 1.)) * .02; float foot = -.005 - p.y + (.5 - a) * .16, h = clamp(.5 + .5 * (foot - d) / .1, 0., 1.); return mix(d, foot, h) + .1 * h * (1. - h);
}
float thick(float d){ float k = clamp((.035 - d) / .145, 0., 1.); return k * k * (3. - 2. * k); }
float hg(float c, float g){ float g2 = g * g; return (1. - g2) / pow(1. + g2 - 2. * g * c, 1.5); }
const float DT = .04; // (its steps lie on planes that stay with it as one comes nearer: no grain is needed, and nothing shifts)
void main(){
  vec2 uv = (gl_FragCoord.xy - uTile.xy) / uTile.z * 2. - 1.; vec3 up = cross(uN, uR), at = uMid + (uR * uv.x + up * uv.y) * uHalf, rd = normalize(at - uEye);
  vec3 a = (uLo - .1 - uEye) / rd, b = (uHi + .1 - uEye) / rd, lo = min(a, b), hi = max(a, b); float t0 = max(max(lo.x, max(lo.y, lo.z)), 0.), end = min(hi.x, min(hi.y, hi.z));
  gl_FragColor = vec4(0.); if (end <= t0) return; float far = distance(at, uEye), i0 = ceil((t0 - far) / DT), t = far + i0 * DT;
  float c = dot(rd, uSun), phase = mix(hg(c, .5), hg(c, -.2), .5) * .4 + .6, T = 1.; vec3 L = vec3(0.);
  for (int i = 0; i < 72; i++) {
    if (t > end || T < .02) break; vec3 p = uEye + rd * t; float d = body(p);
    if (d > .19) { t += DT * max(1., floor((d - .17) / DT)); continue; }
    float r = thick(billows(p, d));
    if (r > .004) {
      // toward the sun: how much vapour is in the light's way; once, a few times, many times scattered (as cloudSea.js has it)
      float o = 0., s = .05; for (int j = 0; j < 4; j++) { vec3 q = p + uSun * s; o += thick(j < 2 ? billows(q, body(q)) : body(q) + .02) * s * .62; s *= 1.85; }
      float tau = o * 13., beam = (exp(-tau) + .5 * exp(-tau * .28) + .3 * exp(-tau * .07)) / 1.8;
      vec4 op = texture(uOpen, (p - uLo) / (uHi - uLo)); float way = ((op.y * 255. - 128.) / 127.) * 2., over = clamp(op.w * .55 + .45 + way * .3, 0., 1.2), under = clamp(1. - op.w * .6 - way * .5, 0., 1.);
      float al = 1. - exp(-r * DT * 24.); L += vec3(beam * phase, over, under) * (al * T); T *= 1. - al;
    }
    t += DT;
  }
  gl_FragColor = vec4(L * .8, 1.) * vec4(1., 1., 1., 0.) + vec4(0., 0., 0., 1. - T); // (light already dimmed by what lies before it)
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
uniform sampler2D uSheet; uniform vec3 uEye, uMid, uNa, uRa, uSunC, uShade, uBounce, fogColor; uniform vec4 uTa; uniform vec2 uSheetPx; uniform float uHa, uShow, fogNear, fogFar; varying vec3 vP; varying float vFog;
// (a tile's pixel covers several of the screen's: read as one smooth surface, not as squares)
vec4 smoothly(vec2 uv){
  vec2 p = uv * uSheetPx - .5, i = floor(p), f = p - i, g = 1. - f, w0 = g * g * g / 6., w1 = (4. - 6. * f * f + 3. * f * f * f) / 6., w3 = f * f * f / 6., w2 = 1. - w0 - w1 - w3, a = w0 + w1, b = w2 + w3, x = (i - .5 + w1 / a) / uSheetPx + .0, y = (i + 1.5 + w3 / b) / uSheetPx;
  return (texture2D(uSheet, vec2(x.x, x.y)) * a.x + texture2D(uSheet, vec2(y.x, x.y)) * b.x) * a.y + (texture2D(uSheet, vec2(x.x, y.y)) * a.x + texture2D(uSheet, vec2(y.x, y.y)) * b.x) * b.y;
}
void main(){
  vec3 rd = vP - uEye; float t = dot(uMid - uEye, uNa) / dot(rd, uNa); vec3 q = uEye + rd * t - uMid; vec2 uv = vec2(dot(q, uRa), dot(q, cross(uNa, uRa))) / uHa * .5 + .5, e = min(uv, 1. - uv); float in_ = min(e.x, e.y); if (in_ <= .01) discard;
  vec4 k = smoothly(uTa.xy + uv * uTa.zw) * smoothstep(.01, .05, in_);
  if (k.a < .003) discard; vec3 c = (uSunC * k.r + uShade * k.g + uBounce * k.b) * 1.25; float f = smoothstep(fogNear, fogFar, vFog); c = mix(c, fogColor * k.a, f); gl_FragColor = vec4(c, k.a) * uShow;
}`;

export function createClouds(scene, renderer) {
  const group = new THREE.Group(), list = [], bodies = []; group.name = 'roll-clouds'; scene.add(group); let ready = false, fetching = false, sheet = null, done = 0;
  const base = { uSunC: { value: new THREE.Color(0.84, 0.8, 0.735) }, uShade: { value: new THREE.Color(0.29, 0.315, 0.36) }, uBounce: { value: new THREE.Color(0.1, 0.075, 0.06) } };
  const plan = tiles(CLOUDS), quad = new THREE.PlaneGeometry(1, 1);
  const wu = { uBody: { value: null }, uOpen: { value: null }, uAirNoise: { value: noiseTexture() }, uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3() }, uR: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() }, uTile: { value: new THREE.Vector4() }, uHalf: { value: 1 } };
  const work = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: WV, fragmentShader: WF, uniforms: wu, depthTest: false, depthWrite: false, blending: THREE.NoBlending })), room = new THREE.Scene(), eyeCam = new THREE.Camera(); work.frustumCulled = false; room.add(work);
  function read(buf) {
    const d = new DataView(buf); let o = 0; const vol = (data, w, h, l, format) => { const t = new THREE.Data3DTexture(data, w, h, l); t.format = format; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
    while (o + 64 <= buf.byteLength) {
      const n = [0, 1, 2, 3, 4, 5].map((i) => d.getUint32(o + i * 4, true)), f = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => d.getFloat32(o + 24 + i * 4, true)); o += 64; const a = n[0] * n[1] * n[2], b = n[3] * n[4] * n[5] * 4;
      bodies.push({ body: vol(new Uint8Array(buf, o, a), n[0], n[1], n[2], THREE.RedFormat), open: vol(new Uint8Array(buf, o + a, b), n[3], n[4], n[5], THREE.RGBAFormat), lo: new THREE.Vector3(f[0], f[1], f[2]), hi: new THREE.Vector3(f[3], f[4], f[5]), mid: new THREE.Vector3(f[6], f[7], f[8]), rad: f[9] + 0.08 }); o += a + b; o += (4 - (o % 4)) % 4;
    }
    sheet = new THREE.WebGLRenderTarget(plan.w, plan.h, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); sheet.texture.name = 'roll-clouds';
    CLOUDS.forEach(([u, z, up, size, turn, k], i) => {
      const B = bodies[k], t = plan.at[i], n = new THREE.Vector3(0, 0, 1), r = new THREE.Vector3(1, 0, 0);
      const own = { uSheet: { value: sheet.texture }, uSheetPx: { value: new THREE.Vector2(plan.w, plan.h) }, uEye: { value: new THREE.Vector3(0, 0, 9) }, uMid: { value: B.mid }, uRad: { value: B.rad }, uNa: { value: n }, uRa: { value: r }, uHa: { value: 1 }, uTa: { value: new THREE.Vector4(t.x / plan.w, t.y / plan.h, t.s / plan.w, t.s / plan.h) }, uShow: { value: 1 }, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 2 } };
      const mat = new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: F, fog: true, uniforms: { ...own, ...base }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }), mesh = new THREE.Mesh(quad, mat);
      mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.renderOrder = 950; mesh.visible = false; group.add(mesh); list.push({ i, u, z, up, size, turn, k, B, mesh, own, t, n, r, eye: new THREE.Vector3(), lit: new THREE.Vector3(), sun: new THREE.Vector3(), made: false, d: 1, off: 0, seen: true });
    });
    ready = true;
  }
  /** how far off a cloud's picture is by now, in pixels of the screen (px: how many of them a radian is): what is nearer than its middle has slid
   *  one way and what is further the other */
  function slip(c, px) {
    if (!c.made) return 1e6 + c.size / c.d; const o = c.own.uEye.value, B = c.B, e = c.eye, a = o.distanceTo(B.mid), b = e.distanceTo(B.mid); if (a < 1e-6 || b < 1e-6) return 0;
    const turn = Math.acos(Math.min(1, ((o.x - B.mid.x) * (e.x - B.mid.x) + (o.y - B.mid.y) * (e.y - B.mid.y) + (o.z - B.mid.z) * (e.z - B.mid.z)) / (a * b))), wide = (B.rad / Math.max(a, B.rad * 0.6)) * px;
    return wide * (turn * 0.45 + (Math.abs(a - b) / b) * 0.3 + Math.acos(Math.min(1, c.sun.dot(c.lit))) * 0.05) * (c.seen ? 1 : 0.04);
  }
  /** a cloud's picture, from where the eye is now */
  function draw(c) {
    const B = c.B, t = c.t; c.eye.copy(c.own.uEye.value); c.lit.copy(c.sun); c.n.subVectors(c.eye, B.mid); const l = c.n.length(); c.n.divideScalar(l || 1); c.r.set(0, 1, 0); if (Math.abs(c.n.y) > 0.9) c.r.set(0, 0, 1); c.r.cross(c.n).normalize();
    const d = Math.max(l, B.rad * 1.04), h = Math.min(B.rad / Math.sqrt(Math.max(1 - (B.rad / d) ** 2, 0.04)), B.rad * 3.4) * 1.06; c.own.uHa.value = h; c.made = true;
    wu.uBody.value = B.body; wu.uOpen.value = B.open; wu.uLo.value.copy(B.lo); wu.uHi.value.copy(B.hi); wu.uEye.value.copy(c.eye); wu.uMid.value.copy(B.mid); wu.uN.value.copy(c.n); wu.uR.value.copy(c.r); wu.uSun.value.copy(c.sun); wu.uTile.value.set(t.x, t.y, t.s, 0); wu.uHalf.value = h;
    sheet.scissor.set(t.x, t.y, t.s, t.s); renderer.setRenderTarget(sheet); renderer.render(room, eyeCam); done += t.s * t.s;
  }
  /** the pictures most off made anew, `most` pixels of them; those off by less than SLIP stay */
  const byOff = (a, b) => b.off - a.off; let order = null;
  function refresh(most) {
    if (!order) order = list.slice(); order.sort(byOff); if (order[0].off < SLIP) return;
    const was = renderer.getRenderTarget(), auto = renderer.autoClear, sh = renderer.shadowMap.autoUpdate; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; sheet.viewport.set(0, 0, plan.w, plan.h); sheet.scissorTest = true;
    let left = most; for (const c of order) { if (c.off < SLIP || (left < most && c.t.s * c.t.s > left)) break; draw(c); left -= c.t.s * c.t.s; if (left <= 0) break; }
    renderer.setRenderTarget(was); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = sh;
  }
  const e = new THREE.Euler(0, 0, 0, 'ZYX'), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), inv = new THREE.Matrix4(), fwd = new THREE.Vector3(), size = new THREE.Vector2(); let far = null;
  return {
    group, list, base, plan, get ready() { return ready; }, get sheet() { return sheet; }, get done() { return done; }, work,
    /** (testing) every picture as it should be this very frame */
    all() { for (const c of list) c.off = 1e6; refresh(1e9); },
    fetch() { if (fetching) return; fetching = true; Promise.all([fetch('assets/roll-clouds.bin').then((r) => r.arrayBuffer()), import('three/addons/libs/fflate.module.js')]).then(([b, z]) => { const u = z.gunzipSync(new Uint8Array(b)); read(u.byteOffset || u.byteLength !== u.buffer.byteLength ? u.slice().buffer : u.buffer); }).catch(() => { fetching = false; }); },
    /** turned with the land to where they are for one at x, seen by `camera`; returns how much one is in the midst of one (0..1). k: how far it has
     *  curled up: they gather as it does, and over the flat land there are none */
    update(x, camera, k = 1) {
      let inside = 0, blank = false; const g = Math.min(1, Math.max(0, (k - 0.08) / 0.6)), grown = g * g * (3 - 2 * g), eye = camera.position; group.visible = grown > 0.01 && ready; if (!ready) return 0; fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
      const px = renderer.getDrawingBufferSize(size).y / (2 * Math.tan((camera.fov * Math.PI) / 360));
      for (const c of list) {
        const a = rolled(x + near(c.u - x), c.up, c.z, v); e.set(0, c.turn, a); q.setFromEuler(e); c.mesh.matrix.compose(v, q, s.setScalar(c.size * Math.max(grown, 0.3))); c.mesh.matrixWorld.copy(c.mesh.matrix);
        c.own.uEye.value.copy(eye).applyMatrix4(inv.copy(c.mesh.matrix).invert()); c.sun.copy(GU.uSunW.value).applyQuaternion(q.invert());
        v.copy(c.B.mid).applyMatrix4(c.mesh.matrix).sub(eye); const d = v.length(), w = d / (c.size * c.B.rad); c.d = d; c.seen = v.dot(fwd) > -c.size; c.own.uShow.value = grown * Math.min(1, Math.max(0, (w - 0.45) / 0.5));
        inside = Math.max(inside, 1 - Math.min(1, Math.max(0, (w - 0.42) / 0.5))); if (!c.made) blank = true; c.off = slip(c, px);
      }
      if (!far) far = list.slice(); far.sort((a, b) => b.d - a.d); far.forEach((c, i) => { c.mesh.renderOrder = 950 + i * 0.01; });
      refresh(blank ? WORK * 3 : WORK); // (till there is a picture of each: more at once)
      for (const c of list) c.mesh.visible = c.made && c.own.uShow.value > 0.003;
      return grown > 0.01 ? inside * grown : 0;
    },
  };
}
