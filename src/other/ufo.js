// The UFO (UFO): the one ride of the other side, from Lv.30. Two smooth cones of deep navy grown together at the waist, their
// ends cut off flat; in the waist a cockpit is let into it, a rim round its edge, and one sits down in that to the ribs, legs
// ahead under the nose, a little stick between the knees. Nothing on it turns or opens; all over it
// lie grains of light, very many and very small, that glint by turns, as if it had been through the stars.
//
// Called from Ride it comes down out of the sky to where you stand and takes you up. The stick, Up (Jump, Space) and Down
// (its neighbour, C) fly it (ufoFlight.js: how). Getting off, it sets you down first, wherever you are; over the sea, on the
// water, where it will not go itself. Then it is off again. Low over the water the air it stands on tears the sea up (spray.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { flyUfo, speedOf, topAt, HIGH, UFO_LVL, CLEAR, CLIMB, STEEP } from './ufoFlight.js';
import { noiseSource } from '../noiseLoop.js';
import { holdButton } from '../holdBtn.js';
import { createSpray } from './spray.js';
import { OU } from './ground.js';
import { hash2, sstep, mix, clamp } from '../noise.js';
import { SWIM_Y } from '../physics.js';

const MID = 0.05; // m: the hull's middle, from the rider's feet as they would stand (the hips come down into the cockpit)
const COME = 1.5, GO = 1.3; // s
const ENDS = 0.46, WAIST = 0.55, BROAD = 0.75, HALF = 1.68, RING = 0.84; // m: its measures
const PIT = { x: 0.255, z: 0.4, at: -0.03, floor: 0.12 }; // m: the cockpit: half its breadth, half its length, how far ahead its middle lies; its floor over the hull's middle

/* ---------- what it is made of ---------- */
/** r at z along the hull */
export function hullAt(z) { const a = Math.abs(z); if (a > RING) return mix(BROAD, ENDS, (a - RING) / (HALF - RING)); const t = a / RING, s = (Math.sqrt(t * t + 0.03) - 0.1732) / (Math.sqrt(1.03) - 0.1732); return mix(WAIST, BROAD, s); }
let SHAPE = null, WELL = null, STICK = null, CEMENT = null, RUBBER = null, LINING = null, SHADE = null;
function shapes() {
  if (SHAPE) return;
  const lathe = (pts, n = 72) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n); g.rotateX(Math.PI / 2); return g; }, run = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const z = mix(a, b, i / n); return [hullAt(z), z]; });
  const e = 0.02, parts = [lathe(run(-HALF + e, -RING, 6)), lathe(run(-RING, RING, 26)), lathe(run(RING, HALF - e, 6)), // (each its own: the edges between stay crisp)
    lathe([[0, -HALF], [ENDS - e, -HALF], [ENDS, -HALF + e]]), lathe([[ENDS, HALF - e], [ENDS - e, HALF], [0, HALF]])];
  // the rim of the cockpit, lying on the hull; and before it a low cowl the same as the rest
  const top = (x, z) => Math.sqrt(Math.max(0, hullAt(z) ** 2 - x * x)), round = (a, k) => [Math.sin(a) * PIT.x * k, PIT.at + Math.cos(a) * PIT.z * k], grid = (A, B, at) => { const p = [], ix = []; for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) p.push(...at(i / A, j / B)); for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  parts.push(grid(72, 12, (u, w) => { const a = u * Math.PI * 2, b = -w * Math.PI * 2, [x, z] = round(a, 1 + Math.cos(b) * 0.1), high = 0.018 + 0.03 * Math.max(0, Math.cos(a)) ** 2; return [x, top(x, z) + high * 0.5 + Math.sin(b) * (0.026 + high * 0.5), z]; }));
  const cowl = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2); cowl.scale(0.2, 0.1, 0.24); cowl.translate(0, hullAt(0.56) - 0.03, 0.56); parts.push(cowl);
  WELL = mergeGeometries([grid(48, 6, (u, w) => { const a = -u * Math.PI * 2, [x, z] = round(a, 0.985 - w * 0.06); return [x, mix(top(x, z) + 0.01, PIT.floor, w), z]; }), grid(48, 2, (u, w) => { const a = -u * Math.PI * 2, [x, z] = round(a, 0.925 * (1 - w)); return [x, PIT.floor, z]; }),
    grid(16, 8, (u, w) => { const a = Math.PI + (u - 0.5) * 1.9, [x, z] = round(a, 0.93 - 0.17 * Math.sin(w * Math.PI) ** 0.5); return [x, PIT.floor + 0.05 + w * 0.34, z]; })].map((g) => { const q = g.toNonIndexed(); q.deleteAttribute('uv'); return q; })); // (its walls, its floor, and a pad to lean on)
  // aR: how thick the hull is where this bit of it lies (−1: no part of the hull's own skin)
  SHAPE = mergeGeometries(parts.map((g, i) => { const q = g.toNonIndexed(), p = q.attributes.position, r = new Float32Array(p.count); for (let k = 0; k < p.count; k++) r[k] = i < 3 ? hullAt(p.getZ(k)) : -1; q.setAttribute('aR', new THREE.BufferAttribute(r, 1)); q.deleteAttribute('uv'); return q; }));
  const cyl = (r0, r1, h, y) => new THREE.CylinderGeometry(r1, r0, h, 14).translate(0, y, 0);
  STICK = mergeGeometries([cyl(0.075, 0.07, 0.03, 0.01), cyl(0.06, 0.058, 0.025, 0.035), cyl(0.048, 0.044, 0.025, 0.06), cyl(0.014, 0.014, 0.17, 0.14), cyl(0.026, 0.03, 0.095, 0.26), new THREE.SphereGeometry(0.031, 14, 10).translate(0, 0.31, 0)].map((g) => { const q = g.toNonIndexed(); q.deleteAttribute('uv'); return q; }));
  CEMENT = new THREE.MeshLambertMaterial({ color: 0x080d2b }); RUBBER = new THREE.MeshLambertMaterial({ color: 0x191a1d }); LINING = new THREE.MeshLambertMaterial({ color: 0x24252b, side: THREE.DoubleSide });
  // where the cockpit is the hull is open: that much of its skin is left out (and lets the light by)
  const OPEN = `{ vec2 q = vec2(vHull.x / ${PIT.x.toFixed(4)}, (vHull.z - ${PIT.at.toFixed(4)}) / ${PIT.z.toFixed(4)}); if (vHull.y > 0. && vHull.y < ${(WAIST + 0.12).toFixed(3)} && dot(q, q) < .97 && abs(length(vHull.xy) - vHullR) < .012) discard; }`, V_HULL = `attribute float aR; varying vec3 vHull; varying float vHullR;`;
  SHADE = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); SHADE.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + V_HULL).replace('#include <begin_vertex>', '#include <begin_vertex>\nvHull = position; vHullR = aR;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHull; varying float vHullR;').replace('#include <map_fragment>', OPEN + '\n#include <map_fragment>'); };
  CEMENT.onBeforeCompile = (sh) => { // smoothed by hand: broad faint clouds in the blue, and a grain one sees only close to
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + V_HULL).replace('#include <begin_vertex>', '#include <begin_vertex>\nvHull = position; vHullR = aR;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vHull; varying float vHullR;
float cH(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float cN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(cH(i), cH(i + vec3(1,0,0)), f.x), mix(cH(i + vec3(0,1,0)), cH(i + vec3(1,1,0)), f.x), f.y), mix(mix(cH(i + vec3(0,0,1)), cH(i + vec3(1,0,1)), f.x), mix(cH(i + vec3(0,1,1)), cH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
${OPEN}
{ vec3 q = vHull + 7.; float a = cN(q * vec3(1.7, 1.7, 2.6)) * .6 + cN(q * 5.3) * .4, g = cN(q * 46.) * .5 + cN(q * 90.) * .5, d = length(vViewPosition);
  diffuseColor.rgb *= (.85 + .3 * a) * (1. + (g - .5) * .12 * (1. - smoothstep(4., 16., d))); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float rim = pow(1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.); totalEmissiveRadiance += vec3(.07, .09, .3) * rim; }'); // (its edge drawn thinly against a dark sky)
  };
  CEMENT.customProgramCacheKey = () => 'ufo-navy'; strew();
}
/* the grains of light on it: strewn evenly over its skin, each with its own time to glint */
let GLINT = null, GLINTS = null; const PX = new THREE.Vector2();
const GLINT_V = /* glsl */ `
attribute vec4 aG; uniform float uT, uPx; varying float vA, vS; // aG: the way its bit of skin faces; a number of its own
void main(){
  vec4 mv = modelViewMatrix * vec4(position + aG.xyz * .004, 1.); vec3 n = normalize(normalMatrix * aG.xyz); float z = max(-mv.z, .1), face = dot(n, normalize(-mv.xyz)), h = aG.w, t = uT * (.5 + 1.7 * fract(h * 37.)) + h * 90.;
  float glint = pow(.5 + .5 * sin(t), 14.), big = step(.9, fract(h * 91.)); gl_Position = projectionMatrix * mv; float px = uPx * projectionMatrix[1][1] * .5 / z; // (screen dots to a metre there)
  gl_PointSize = clamp(px * (.0045 + .004 * fract(h * 53.) + .006 * big * glint), 1.15, 5.); vA = smoothstep(.02, .3, face) * (.3 + .3 * fract(h * 17.) + 1.3 * glint) * clamp(px / 55., .12, 1.); vS = big * glint;
}`, GLINT_F = 'varying float vA, vS; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float d = length(q); if (d > 1.) discard; float a = smoothstep(1., .25, d) + vS * smoothstep(.22, 0., min(abs(q.x), abs(q.y))) * (1. - d); gl_FragColor = vec4(vec3(1., 1., 1.06) * a * vA, 1.); }';
export const UFO_SHADERS = { glint: [GLINT_V, GLINT_F] }, GRAINS = 5200;
function strew() {
  const p = SHAPE.attributes.position, m = SHAPE.attributes.normal, n = p.count / 3, sum = new Float32Array(n), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), N = new THREE.Vector3(); let s = 0; for (let i = 0; i < n; i++) { a.fromBufferAttribute(p, i * 3); b.fromBufferAttribute(p, i * 3 + 1).sub(a); c.fromBufferAttribute(p, i * 3 + 2).sub(a); s += b.cross(c).length(); sum[i] = s; }
  const pos = [], att = []; for (let k = 0; pos.length < GRAINS * 3 && k < GRAINS * 2; k++) {
    const want = hash2(k, 3) * s; let lo = 0, hi = n - 1; while (lo < hi) { const q = (lo + hi) >> 1; if (sum[q] < want) lo = q + 1; else hi = q; } let u = hash2(k, 17), v = hash2(k, 29); if (u + v > 1) { u = 1 - u; v = 1 - v; } const i = lo * 3, w = 1 - u - v;
    a.fromBufferAttribute(p, i).multiplyScalar(w).addScaledVector(b.fromBufferAttribute(p, i + 1), u).addScaledVector(c.fromBufferAttribute(p, i + 2), v); N.fromBufferAttribute(m, i).multiplyScalar(w).addScaledVector(b.fromBufferAttribute(m, i + 1), u).addScaledVector(c.fromBufferAttribute(m, i + 2), v).normalize();
    if (a.y > 0 && (a.x / PIT.x) ** 2 + ((a.z - PIT.at) / PIT.z) ** 2 < 0.97) continue; pos.push(a.x, a.y, a.z); att.push(N.x, N.y, N.z, hash2(k, 41)); }
  GLINT = new THREE.BufferGeometry(); GLINT.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); GLINT.setAttribute('aG', new THREE.BufferAttribute(new Float32Array(att), 4));
  GLINTS = new THREE.ShaderMaterial({ uniforms: { uT: OU.uT, uPx: { value: 900 } }, vertexShader: GLINT_V, fragmentShader: GLINT_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
}
export function buildUfo() {
  shapes(); const g = new THREE.Group(); g.name = 'ufo'; g.rotation.order = 'YXZ';
  const hull = new THREE.Mesh(SHAPE, CEMENT), well = new THREE.Mesh(WELL, LINING), stick = new THREE.Mesh(STICK, RUBBER); stick.position.set(0, 0.33, 0.29); stick.scale.setScalar(0.92); hull.customDepthMaterial = SHADE;
  for (const m of [hull, well, stick]) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
  const dust = new THREE.Points(GLINT, GLINTS); dust.frustumCulled = false; dust.renderOrder = 4; dust.onBeforeRender = (r) => { GLINTS.uniforms.uPx.value = r.getDrawingBufferSize(PX).y; }; g.add(dust);
  return { g, stick };
}

/** down in it: legs ahead under the nose, a hand on the stick, the other on the rim */
export function ridePose(way = 0, climb = 0, now = 0) {
  const b = Math.sin(now * 0.0021) * 0.02;
  return { drop: 0, back: 0, lean: 0.1 + climb * 0.08, twist: -0.06, legL: -1.32, legR: -1.32, kneeL: 0.42, kneeR: 0.42, legLZ: -0.14, legRZ: 0.14, toeL: 0.2, toeR: 0.2,
    armLX: -1.0 + b, armLZ: 0.1, elbowL: -0.2, armRX: -1.34 - climb * 0.05, armRZ: -0.3 + way * 0.06, elbowR: -0.2, headX: -0.05 - climb * 0.12, headY: way * 0.18 };
}

/** going ahead, how much it climbs (> 0) or dives for the way one looks: pitch, the camera's (0.3 or so at rest, more: down from
 *  higher up, less than 0: up at the sky). A little either side of rest it keeps level; past that it soon goes steeply */
export function lookClimb(p) { const k = p > 0.42 ? -(p - 0.42) * 3.6 : p < 0.02 ? (0.02 - p) * 4.4 : 0; return clamp(k * (0.55 + 0.45 * Math.min(1, Math.abs(k))), -STEEP, STEEP); }

/** d: { P, hero, cam, tt, buzz, sfx, fx, scene, world (stand.js), sea(x, z), fleet, level(), toast, onOff() } */
export function createUfo(d) {
  const { P, tt, buzz, sfx } = d, $ = (id) => document.getElementById(id), body = document.body;
  let spray = null, built = null, mode = 'none', t = 0, up = false, down = false, label = null, from = null, way = 0, climb = 0, roll = 0, pitch = 0, spin = 0, voice = null, hush = 0, fell = 0, landing = false, last = 0;
  const v = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }, want = { x: 0, z: 0, up: 0 }, base = speedOf(d.fleet), top = base * HIGH, world = { groundAt: (x, z, y) => d.world.groundAt(x, z, y), ceilingAt: (x, z, y) => d.world.ceilingAt(x, z, y), sea: (x, z) => Math.max(0, d.sea(x, z)) };

  const hold = (el, set) => holdButton(el, () => mode === 'ride', set);
  if (typeof document !== 'undefined') {
    hold($('jumpBtn'), (q) => { up = q; }); hold($('diveDown'), (q) => { down = q; });
    addEventListener('keydown', (e) => { if (mode !== 'ride' || (e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) return; if (e.code === 'Space') { up = true; e.preventDefault(); } if (e.code === 'KeyC' || e.code === 'ControlLeft') { down = true; e.preventDefault(); } });
    addEventListener('keyup', (e) => { if (e.code === 'Space') up = false; if (e.code === 'KeyC' || e.code === 'ControlLeft') down = false; });
    addEventListener('blur', () => { up = down = false; });
  }
  function buttons(on) {
    body.classList.toggle('ufo', on); up = down = false; const b = $('jumpBtn'); if (!b) return;
    if (on) { label = b.textContent; b.textContent = tt('Up'); } else if (label !== null) { b.textContent = label; label = null; }
  }
  /** its voice: an engine turning over, low and even, the air it goes through, and the water it tears up. All of it goes round
   *  without a seam (noiseLoop.js), and what changes is told it ten times a second, gently, never in steps */
  function hum() {
    let stop = null, set = null, told = 0, tried = 0, gone = false;
    const go = () => sfx.make((ctx, out) => {
      const g = ctx.createGain(), T = ctx.currentTime, all = []; g.gain.value = 0; g.connect(out);
      const to = (p, x, s = 0.18) => p.setTargetAtTime(x, ctx.currentTime, s), gain = (x, q) => { const a = ctx.createGain(); a.gain.value = x; a.connect(q); return a; }, filter = (type, f, q, o) => { const a = ctx.createBiquadFilter(); a.type = type; a.frequency.value = f; a.Q.value = q; a.connect(o); return a; };
      // the engine: a few notes a hair apart, so that they breathe instead of standing still, their edge taken off
      const low = filter('lowpass', 210, 0.8, g), os = [['sawtooth', 41, 0.2], ['sawtooth', 41.37, 0.2], ['triangle', 82.3, 0.26], ['sine', 123.1, 0.16], ['sine', 61.6, 0.4]].map(([type, f, a]) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(gain(a, low)); o.start(T); all.push(o); return [o, f]; });
      const put = (secs, dull, o) => { const n = noiseSource(ctx, secs, dull); n.connect(o); n.start(T); all.push(n); };
      put(5.3, 0.93, filter('lowpass', 150, 0.5, gain(0.5, g))); // (a rumble under it)
      const wind = gain(0, g), wf = filter('bandpass', 300, 0.55, wind), wet = gain(0, g); put(4.1, 0, wf); put(3.7, 0.3, filter('bandpass', 2400, 0.4, wet));
      set = (k, c, w) => { to(g.gain, 0.15 + 0.06 * k, 0.3); for (const [o, f] of os) to(o.frequency, f * (1 + 0.85 * k + 0.12 * c)); to(low.frequency, 210 + 420 * k); to(wind.gain, 1.25 * k * k); to(wf.frequency, 260 + 1300 * k); to(wet.gain, 0.85 * w); };
      stop = () => { const u = ctx.currentTime; g.gain.cancelScheduledValues(u); g.gain.setTargetAtTime(0, u, 0.35); setTimeout(() => { for (const o of all) try { o.stop(); } catch { /* already */ } g.disconnect(); }, 2500); };
    });
    go();
    return { set(k, c, w = 0) { const now = performance.now(); if (!set) { if (!gone && now - tried > 800) { tried = now; go(); } return; } if (now - told < 100) return; told = now; set(k, c, w); }, stop() { gone = true; if (stop) stop(); } };
  }
  const deepAt = (x, z) => -d.world.drawn(x, z); // m of water there (< 0: land)
  const place = (x, y, z, face) => { built.g.position.set(x, y + MID, z); built.g.rotation.set(pitch, face, roll); };
  /** why it can't be called here, or '' */
  function why() {
    if (d.level() < UFO_LVL) return tt('Unlocks at Lv.{n}', { n: UFO_LVL });
    if (mode === 'come') return tt('On its way…');
    if (mode === 'none' || mode === 'away') { if (P.swim || P.dive) return tt('It will not go into the water · come ashore'); if (d.world.ceilingAt(P.x, P.z, P.y) < 1e6) return tt('Only under the open sky'); }
    return '';
  }
  function finish() { // you are down: it goes
    mode = 'away'; t = 0; buttons(false); from = { x: P.x, y: P.y, z: P.z, face: P.face }; P.tiltX = P.tiltZ = 0; P.tiltPivot = 0; P.vx = P.vz = 0; P.vy = 0; P.grounded = false; P.jumping = false; P.riding = false; landing = false;
    if (voice) { voice.stop(); voice = null; } d.onOff();
  }
  return {
    get riding() { return mode === 'ride' || mode === 'come'; }, get flying() { return mode === 'ride'; }, get landing() { return landing; },
    /** how fast, 0..1 (the camera) */
    get rush() { return mode === 'ride' ? Math.min(1, Math.hypot(v.vx, v.vz) / top) : 0; }, get kmh() { return Math.round(Math.hypot(v.vx, v.vy, v.vz) * 3.6); }, top, why,
    /** made while there is time (on the way over), so that the first call of it is no hitch */
    ready() { if (d.level() < UFO_LVL) return; if (!built) { built = buildUfo(); built.g.visible = false; d.scene.add(built.g); } if (!spray) spray = createSpray(d.scene); },
    call() {
      if (why() || this.riding) return false;
      if (!built) built = buildUfo(); if (!spray) spray = createSpray(d.scene); d.scene.add(built.g); built.g.visible = true; mode = 'come'; t = 0; P.vx = P.vy = P.vz = 0; P.riding = true; landing = false; hush = 0;
      const a = d.cam.yaw + 2.4; from = { x: P.x + Math.sin(a) * 70, z: P.z + Math.cos(a) * 70, y: P.y + 95, y0: P.y }; voice = hum(); buzz('light'); return true;
    },
    /** you want down: wherever that is */
    off() { if (mode === 'ride') landing = true; },
    /** at once, no goodbyes (taken by a lens, sent somewhere) */
    drop() { if (mode === 'none') return; const was = this.riding; if (was) { finish(); } mode = 'none'; if (built) { d.scene.remove(built.g); } if (spray) spray.clear(); },
    /** inp: the stick, with wx, wz the way it points; → the rider's pose, or null (not up on it) */
    update(dt, now, wx, wz, ahead, held) {
      if (mode === 'none') { if (spray && spray.living) spray.update(dt, false); return null; } t += dt;
      if (mode !== 'ride') spray.update(dt, false);
      if (mode === 'away') { const u = t / GO, k = u * u * u; roll *= 0.94; pitch = mix(pitch, -0.5, Math.min(1, dt * 4)); place(from.x + Math.sin(from.face) * 260 * k, from.y + 0.6 * u + 240 * k, from.z + Math.cos(from.face) * 260 * k, from.face + u * 0.4); if (u >= 1) { mode = 'none'; d.scene.remove(built.g); } return null; }
      if (mode === 'come') { // down out of the sky, round to you, and up under you
        const u = Math.min(1, t / COME), k = 1 - (1 - u) ** 3, y1 = Math.max(world.groundAt(P.x, P.z, P.y), world.sea(P.x, P.z)) + CLEAR + 0.25, up1 = sstep(0.55, 1, u); P.y = mix(from.y0, y1, up1); P.vy = 0; P.grounded = false;
        roll = -(1 - k) * 0.8; pitch = (1 - k) * 0.5; place(mix(from.x, P.x, k), Math.max(mix(from.y, y1, k), P.y - 0.05), mix(from.z, P.z, k), P.face + (1 - k) * 2.2);
        if (u >= 1) { mode = 'ride'; Object.assign(v, { x: P.x, y: P.y, z: P.z, vx: 0, vy: 0, vz: 0 }); buttons(true); buzz('medium'); if (!last) { last = 1; d.toast('UFO', tt('Fly anywhere'), tt('Stick to go · Up and Down to climb and sink')); } }
        return up1 > 0.15 ? ridePose(0, 0, now) : null;
      }
      // flying
      const p = d.cam.pitch; want.x = held || landing ? 0 : wx; want.z = held || landing ? 0 : wz; want.up = held ? 0 : ((up ? 1 : 0) - (down ? 1 : 0)) * 1.2; // (the buttons, held, with the stick or without)
      if (!held && !want.up) { want.up = lookClimb(p) * ahead; }
      const face0 = P.face, low = Math.max(world.groundAt(P.x, P.z, P.y), world.sea(P.x, P.z)) + CLEAR;
      if (landing) want.up = -clamp((P.y - low) / 48, 0.06, 1);
      v.x = P.x; v.y = P.y; v.z = P.z; const hit = flyUfo(v, dt, want, world, base);
      if (hit > 14 && now > hush) { hush = now + 500; buzz(hit > 45 ? 'heavy' : 'medium'); sfx.thud(Math.min(1, 0.25 + hit / 90)); for (let i = 0; i < 3; i++) d.fx.smoke(v.x, v.y, v.z, 3, 0x8d82cf); }
      P.x = v.x; P.y = v.y; P.z = v.z; P.vx = v.vx; P.vz = v.vz; P.vy = 0; P.grounded = false; P.swim = false; P.dive = false;
      const hs = Math.hypot(v.vx, v.vz), k = hs / top;
      if (hs > 1.5 || Math.hypot(want.x, want.z) > 0.1) { let q = (Math.hypot(want.x, want.z) > 0.1 ? Math.atan2(want.x, want.z) : Math.atan2(v.vx, v.vz)) - P.face; q = Math.atan2(Math.sin(q), Math.cos(q)); P.face += q * (1 - Math.exp(-dt * 9)); } // (its nose goes to where you point, ahead of its way)
      let turn = P.face - face0; turn = Math.atan2(Math.sin(turn), Math.cos(turn)) / Math.max(dt, 1e-3);
      spin += (clamp(turn, -4, 4) - spin) * (1 - Math.exp(-dt * 7)); /* (a thumb's moves reach us in fits: what it leans by is their run, not each of them) */ way += (clamp(spin / 2.6, -1, 1) - way) * (1 - Math.exp(-dt * 6)); climb += (clamp(Math.atan2(v.vy, Math.max(70, hs)) / 0.95, -1, 1) - climb) * (1 - Math.exp(-dt * 6));
      roll = -way * 0.62 * (0.4 + 0.6 * k) + Math.sin(now * 0.0011) * 0.012; pitch = -climb * 0.62 + k * 0.05 + Math.sin(now * 0.0015) * 0.01;
      P.tiltX = pitch; P.tiltZ = roll; P.tiltPivot = MID;
      place(P.x, P.y, P.z, P.face); built.stick.rotation.set(clamp(k * 0.3 + (ahead > 0 ? 0.12 : 0), 0, 0.4), 0, -way * 0.3);
      { const deep = deepAt(P.x, P.z), alt = P.y - low, wet = spray.update(dt, true, P.x, P.y, P.z, v.vx, v.vz, k, alt, deep); // the water under it, or the sand
        if (alt < 1.5 && fell < -9 && deep > 0.35 && now > hush) { hush = now + 900; spray.burst(P.x, world.sea(P.x, P.z), P.z, clamp(-fell / 60, 0.5, 1.2)); sfx.play('bigSplash', { vol: 0.7, jitter: 0.1 }); buzz('light'); } fell = alt < 1.5 ? 0 : v.vy;
        if (voice) voice.set(k, climb, wet); }
      if (landing && P.y - low < 0.2 && hs < 6) { const wet = d.world.groundAt(P.x, P.z, P.y) < SWIM_Y; finish(); buzz('light'); if (wet) d.toast('UFO', tt('It will not go into the water'), tt('From here you swim')); }
      return ridePose(way, climb, now);
    },
    /** another player's, drawn under them (net.js ghost) */
    ghost(scene) {
      const o = buildUfo(), water = createSpray(scene, true); scene.add(o.g); let px = null, pz = 0, wx = 0, wz = 0, f = null, y = null, roll_ = 0, pitch_ = 0, body_ = null;
      return {
        place(q, dt, who) {
          const e = Math.max(dt, 1e-3), df = f === null ? 0 : Math.atan2(Math.sin(q.f - f), Math.cos(q.f - f)), vy = y === null ? 0 : (q.y - y) / e; f = q.f; y = q.y;
          roll_ += (clamp((-df / e) * 0.2, -0.42, 0.42) - roll_) * Math.min(1, dt * 5); pitch_ += (clamp(-vy / 140, -0.34, 0.34) - pitch_) * Math.min(1, dt * 5);
          if (who) { body_ = who; who.tiltX = pitch_; who.tiltZ = roll_; who.tiltPivot = MID; }
          { const j = Math.min(1, dt * 6), low = Math.max(d.world.drawn(q.x, q.z), 0) + CLEAR; if (px !== null && Math.hypot(q.x - px, q.z - pz) < 60) { wx += ((q.x - px) / e - wx) * j; wz += ((q.z - pz) / e - wz) * j; } px = q.x; pz = q.z; water.update(dt, true, q.x, q.y, q.z, wx, wz, Math.min(1, Math.hypot(wx, wz) / top), q.y - low, deepAt(q.x, q.z)); }
          o.g.position.set(q.x, q.y + MID, q.z); o.g.rotation.set(pitch_, q.f, roll_); return ridePose(0, 0, performance.now());
        },
        show(on) { o.g.visible = on; if (!on) water.clear(); }, dispose() { scene.remove(o.g); water.dispose(); if (body_) { body_.tiltX = body_.tiltZ = body_.tiltPivot = 0; } },
      };
    },
  };
}
