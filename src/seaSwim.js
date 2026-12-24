// How everything in the water moves. None of it has a skeleton: the vertex shader bends the body itself, along its own
// middle line, and turns the light's normals with it. What makes it read as alive is told apart here:
//   · the body is a curve: it bends into a turn (the whole of it, head and tail to the same side) and a wave runs down it
//     from a nearly still head to the tail, growing as it goes; a dolphin's and a whale's up and down, a fish's side to side
//   · the limbs move about their roots, by what the sculptor (tools/sea) wrote into each vertex (_rig: how far out along
//     its limb, the limb's own moment, what kind of limb it is, whether it goes with the lower jaw): a turtle's flippers
//     sweep and feather, a ray's wings roll, legs step one after another, arms trail and coil, feelers feel about, a
//     shark's jaw drops open as it comes
//   · poise(): the animal behind it: beats as fast as its pace asks, harder as it gains speed, glides in between, leans into its turns
// All of it in a body one unit long, nose at -X, back up +Y.
import * as THREE from 'three';
import { causticize } from './underwater.js';

export const STYLE = { still: 0, lateral: 1, vertical: 2, wing: 3, paddle: 4, jet: 5, eel: 6, walk: 7, upright: 8, scull: 9, arms: 10, creep: 11 };

const HEAD = (instanced) => /* glsl */ `
${instanced ? 'attribute vec4 aSwim; // its moment, bend, vigour, haste\nuniform float uSwimA;' : 'uniform float uSwimT, uSwimA;\nuniform vec4 uBody; // bend, arc (or a walker\'s idle time), jaw, haste'}
#ifdef SWIM_RIG
attribute vec4 _rig;
#endif
uniform float uSwK; uniform vec3 uHinge, uFore, uRear; uniform vec2 uPect; // what is this kind's own: waves down it; where the jaw and the limbs turn; its breast fins' way (kept out of the program, so one serves many kinds)
void swRot(inout vec2 q, float a) { float s = sin(a), c = cos(a); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c); }
/* bends the plane of q (x along the body, y across it): k the whole body's curve, w a wave across it here, dw how steep */
void swFlex(inout vec2 q, inout vec2 n, float k, float w, float dw) {
  float a = k * q.x, a2 = a * a, r = a + dw;
  vec2 c = vec2(q.x * (1. - a2 / 6.), q.x * a * (.5 - a2 / 24.));
  float y = q.y, s = sin(r), t = cos(r);
  q = c + vec2(-sin(a), cos(a)) * w + vec2(-s, t) * y;
  n = vec2(n.x * t - n.y * s, n.x * s + n.y * t);
}
/* a wave going down it, from a head that hardly moves: x: how far over, y: how steep */
vec2 swWave(float t, float w, float k) {
  float e = .2 - .82 * t + 1.62 * t * t, p = w - k * t;
  return vec2(e * sin(p), (-.82 + 3.24 * t) * sin(p) - e * k * cos(p));
}
void swim(inout vec3 p, inout vec3 n) {
  float sA = uSwimA${instanced ? ' * aSwim.z' : ''}, sBend = ${instanced ? 'aSwim.y' : 'uBody.x'}, sArc = ${instanced ? '0.' : 'uBody.y'}, sJaw = ${instanced ? '0.' : 'uBody.z'}, sGo = ${instanced ? 'aSwim.w' : 'uBody.w'};
  float w = ${instanced ? 'aSwim.x' : 'uSwimT'} * 6.2831853, t = clamp(p.x + .5, 0., 1.), sg = p.z < 0. ? -1. : 1.;
  #ifdef SWIM_RIG
    float al = _rig.x, ph = _rig.y * 6.2831853, kd = _rig.z;
  #else
    float al = 0., ph = 0., kd = 0.;
  #endif
  #ifdef SWIM_JAW // (modelled open: shut unless it opens)
  { float a = uHinge.z * (sJaw - 1.) * _rig.w; vec2 q = p.xy - uHinge.xy; swRot(q, a); p.xy = q + uHinge.xy; swRot(n.xy, a); }
  #endif
  #ifdef SWIM_PUFF // (frightened: blown up like a ball)
  { float k = sGo * .34 * smoothstep(.5, .28, abs(p.x + .06)); p.yz *= 1. + k; p.x *= 1. - sGo * .05; }
  #endif
  #ifdef SWIM_FINS // a fish's fins: the pair either side scull and hold it still; folded back when it hurries. The others ripple
  { float side = step(.2, _rig.y), b = sin(w * .83 + 1.), c = cos(w * .83 + 1.), k = al * side * (.4 + .6 * _rig.y);
    p += vec3(.035 * (c * (1. - sGo) * .8 + sGo), .024 * b * (1. - sGo), sg * (.034 * b * (1. - sGo) - .05 * sGo)) * k;
    p.z += al * al * (1. - side) * .03 * sin(w * 1.17 - p.x * 15.); }
  #endif
  #ifdef SWIM_BREAST // the breast fins of the big ones
  { float k = step(.3, kd) * step(kd, .5) * al; p.y += k * al * uPect.x * sin(w * uPect.y - al * 1.2) + k * uPect.x * .9 * sg * sBend; p.x += k * uPect.x * .7 * cos(w * uPect.y - al); n.z -= n.y * k * uPect.x * 9. * sg * sin(w * uPect.y - al * 1.2) * .5; }
  #endif
  #ifdef SWIM_ROD // the angler's rod nods
  { float k = al * step(.1, kd) * step(kd, .3); p.z += k * .07 * sin(w * .61); p.y += k * .05 * sin(w * .43 + 1.); }
  #endif

  #if SWIM_STYLE == 1
    { vec2 v = swWave(t, w, uSwK) * sA; swFlex(p.xz, n.xz, sBend, v.x, v.y); }
  #elif SWIM_STYLE == 2
    #ifdef SWIM_WHALE // (its long flippers wave slowly)
    { float o = max(abs(p.z) - .085, 0.) * smoothstep(.2, .05, p.x); p.y += o * .55 * sin(w * .5 - o * 9.); }
    #endif
    { vec2 v = swWave(t, w, 4.4) * sA; swFlex(p.xy, n.xy, sArc, v.x, v.y); swFlex(p.xz, n.xz, sBend, 0., 0.); }
  #elif SWIM_STYLE == 3 // a ray: the beat runs out along the wings and back over them
    { float s = abs(p.z) / .38, q = w - s * 1.15 - p.x * 2.6, e = sA * pow(s, 1.55), sn = sin(q), cs = cos(q), tl = step(.5, kd) * max(p.x + .07, 0.);
      vec2 g = vec2(-2.6 * e * cs, sg * (1.55 * sA * pow(max(s, .02), .55) * sn - 1.15 * e * cs) / .38);
      p.y += e * sn - sA * .16 * sin(w - .5); p.z *= 1. - .22 * min(1., g.y * g.y) * s; n -= vec3(g.x, 0., g.y) * n.y; n.y = abs(n.y) < 1e-4 ? 1e-4 : n.y;
      p.y += tl * tl * .16 * sin(w * .6 - p.x * 6.); p.z += tl * tl * (sBend * .9 + .14 * sin(w * .37 - p.x * 5.)); }
  #elif SWIM_STYLE == 4 // a turtle: the fore flippers beat like wings, feathering; ashore they haul it along (haste 1)
    if (al > 0.) {
      bool fore = kd < .5; vec3 pv = fore ? uFore : uRear, q = vec3(p.x, p.y, p.z * sg) - pv, m = vec3(n.xy, n.z * sg); float q0 = w - al * .75, sn = sin(q0), cs = cos(q0), lift, sweep, twist;
      if (fore) { lift = mix((.04 + .6 * sn) * sA * (.5 + .5 * al), .24 * max(0., cs) - .06, sGo); sweep = mix(.16 - .32 * cs * sA, .5 * sn, sGo); twist = mix(.55 * cs * sA * al, 0., sGo); }
      else { float o = sin(w * .5 + sg * 1.5708); lift = .1 * o; sweep = mix(.16 * o + sBend * sg * .9, .4 * sin(w + sg * 1.5708), sGo); twist = 0.; }
      swRot(q.xy, twist); swRot(m.xy, twist); swRot(q.zy, lift); swRot(m.zy, lift); swRot(q.xz, sweep); swRot(m.xz, sweep);
      p = (q + pv) * vec3(1., 1., sg); n = m * vec3(1., 1., sg);
    }
    p.y -= .02 * sA * sin(w - .3) * (1. - sGo); { float k = smoothstep(-.3, -.42, p.x); p.z += k * sBend * .14; p.y += k * .012 * sin(w * .5); }
  #elif SWIM_STYLE == 5 // squid and cuttlefish: a frill of fin that ripples, a mantle that breathes, arms that hang together (haste: jetting, the fins wrapped close)
    { float f = step(.1, kd) * step(kd, .3) * al, r = step(.3, kd) * al, q = w * 1.3 - p.x * 17.;
      p.y += f * (1. - .75 * sGo) * .042 * sin(q); n.x += n.y * f * (1. - .75 * sGo) * .7 * cos(q); p.z *= 1. - f * sGo * .45;
      float br = (1. - step(.1, kd)) * smoothstep(-.12, .12, p.x); p.yz *= 1. + br * sin(w * .7) * .05 * (1. + sGo * 1.6);
      p.yz *= 1. + r * (.14 * (1. - sGo) - .3 * sGo); vec2 o = p.yz; p.y += r * al * (.035 * sin(w * .45 + o.y * 16.) - .02); p.z += r * al * .035 * cos(w * .38 + o.x * 18.); swFlex(p.xz, n.xz, sBend, 0., 0.); }
  #elif SWIM_STYLE == 6
    { float e = .24 + .76 * t, q = w - t * 9.5; swFlex(p.xz, n.xz, sBend, sA * e * sin(q), sA * (.76 * sin(q) - 9.5 * e * cos(q))); }
  #elif SWIM_STYLE == 7 // legs: each foot is set down, stays put while the body goes over it, and is lifted on
    { float idle = sArc * 6.2831853, st = sin(w + ph), leg = step(.3, kd) * step(kd, .5) * al, claw = step(.5, kd) * step(kd, .7) * al, feel = step(.9, kd) * al;
      p.x += leg * .05 * cos(w + ph) * sGo; p.y += leg * .05 * max(st, 0.) * sGo;
      p.y += claw * .035 * sin(idle * .23 + ph) + .008 * sin(w * 2.) * sGo * (1. - al); p.z += sg * claw * .03 * sin(idle * .17 + ph); 
      p.y += feel * al * .3 * sin(idle * .21 + ph); p.z += feel * al * .3 * sin(idle * .29 + ph * 1.7 + al * 2.); p.x += feel * al * .12 * cos(idle * .19 + ph); swFlex(p.xz, n.xz, sBend * (1. - al), 0., 0.); }
  #elif SWIM_STYLE == 8
    { float q = w + t * 3.; swFlex(p.xz, n.xz, sBend, sA * t * sin(q), sA * (sin(q) + 3. * t * cos(q))); }
  #elif SWIM_STYLE == 9 // the ocean sunfish: its two tall fins go over together, first to one side, then to the other
    { float f = max(abs(p.y) - .22, 0.), q = w - f * 3.; p.z += sin(q) * sA * f * 5.; p.x += cos(q) * sA * f * .8; n.y -= sign(p.y) * n.z * sA * 5. * sin(q); n.x += n.z * .35 * cos(q) * f * 4.; float b = smoothstep(.25, .5, p.x); p.z += b * .02 * sin(w - 1.); }
  #elif SWIM_STYLE == 10 // an octopus: it feels its way on coiling arms; frightened, it shoots off mantle first with them streaming behind (haste)
    { vec2 r = uFore.xy; float arm = step(.3, kd) * al, body = 1. - smoothstep(0., .12, arm); vec2 o = vec2(p.x - r.x, p.z); float d = length(o); vec2 dir = o / max(d, 1e-3);
      float q = w - arm * 5. + ph, e = arm * arm * (1. - sGo); p.y += e * .05 * max(sin(q), -.2) + arm * .012 * sGo; p.xz += (vec2(-dir.y, dir.x) * .085 * cos(q * .8 + ph) - dir * .05 * (1. + sin(q))) * e;
      float br = body * smoothstep(.06, .2, p.y); p.xz = (p.xz - vec2(.06, 0.) * br) * (1. + br * .07 * sin(w * .9)) + vec2(.06, 0.) * br;
      if (sGo > 0.) {
        // each arm swung round, whole, to stream out behind (which arm: by its own moment; where it points at rest: rad from the tail, by side)
        float f = fract(_rig.y * 2.), az = f < .12 || f > .9 ? 2.5 : f < .5 ? 1.08 : f < .72 ? .61 : 2.18, tw = -sg * az * .93 * sGo * smoothstep(0., .3, arm);
        vec2 h = p.xz - vec2(r.x, 0.); swRot(h, tw); swRot(n.xz, tw); p.xz = h + vec2(r.x, 0.);
        p.y += arm * sGo * (.035 * sin(w - arm * 6. + az * 2.) + .05 * (az - 1.4)); p.z += arm * arm * sGo * .05 * cos(w - arm * 5. + az * 3.);
        vec2 m = p.xy - r; float a = sGo * 1.25 * body; swRot(m, a); swRot(n.xy, a); p.xy = m + r;
      } }
  #elif SWIM_STYLE == 11 // slugs and sea cucumbers: a squeeze runs along them
    { float q = w - p.x * 11., s = sin(q); p.yz *= vec2(1. + .07 * s, 1. - .05 * s); n.x -= n.y * .3 * cos(q) * .2; swFlex(p.xz, n.xz, sBend, sA * sin(w * .5 - t * 4.) * t, 0.); }
  #endif
  n = normalize(n);
}`;

/** base: the skin's material; style: how it swims; u: its uniforms (swimU()); look: { shine (a wet gloss; its strength), lift,
 *  k: how many waves down it, fins: a fish's, rig: the geometry has _rig, jaw, hinge, pect: [how far, how often], rod, puff, whale, front, rear, root; turned: its nose is at +Z } */
export function swimMaterial(base, style, u, instanced = false, look = {}) {
  let m;
  if (look.shine) { const s = look.shine === true ? 55 : look.shine; m = new THREE.MeshPhongMaterial({ map: base.map, color: base.color, side: base.side, shininess: s, specular: new THREE.Color(look.gloss ?? 0x3a4a50) }); m.name = base.name; } else m = base.clone();
  if (look.lift) m.color.multiplyScalar(look.lift);
  const D = { ...(m.defines || {}), SWIM_STYLE: STYLE[style] || 0 }, V = (a = [], z = 0) => new THREE.Vector3(a[0] || 0, a[1] || 0, a[2] ?? z), own = { uSwK: { value: look.k || 5.2 }, uHinge: { value: V(look.hinge, look.jaw || 0) }, uFore: { value: V(look.front || look.root) }, uRear: { value: V(look.rear) }, uPect: { value: new THREE.Vector2(...(look.pect || [0, 1])) } };
  if (look.rig) D.SWIM_RIG = 1;
  if (look.rig && look.jaw) D.SWIM_JAW = 1;
  if (look.rig && look.fins) D.SWIM_FINS = 1;
  if (look.rig && look.pect) D.SWIM_BREAST = 1;
  if (look.rig && look.rod) D.SWIM_ROD = 1;
  if (look.puff) D.SWIM_PUFF = 1; if (look.whale) D.SWIM_WHALE = 1;
  m.defines = D;
  const extra = (sh) => {
    Object.assign(sh.uniforms, u, own);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + HEAD(instanced))
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + (look.turned ? 'vec3 swP = vec3(-position.z, position.y, position.x), swN = vec3(-objectNormal.z, objectNormal.y, objectNormal.x); swim(swP, swN); swP = vec3(swP.z, swP.y, -swP.x); objectNormal = vec3(swN.z, swN.y, -swN.x);' : 'vec3 swP = position; swim(swP, objectNormal);'))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = swP;');
  };
  extra.key = 'swim' + (instanced ? 'i' : '') + (look.turned ? 't' : '');
  return causticize(m, extra, { rim: 0.6, min: 0.27 });
}
export const swimU = (amp = 0.05, t = Math.random() * 10) => ({ uSwimT: { value: t }, uSwimA: { value: amp }, uBody: { value: new THREE.Vector4(0, 0, 0, 0) } });

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), turned = (d) => Math.atan2(Math.sin(d), Math.cos(d));
/** what a kind can do. stride: body lengths a beat; beat: [slowest, fastest] a second; bend: the most it curves (rad, nose to tail); lean: into a turn (rad);
 *  arc: up and down; glide: how much of the time it coasts between beats (0 … 1) */
const WAY = {
  lateral: { stride: 0.62, beat: [0.35, 3.4], bend: 0.95, lean: 0.35 }, vertical: { stride: 0.72, beat: [0.3, 2.9], bend: 0.5, lean: 0.55, arc: 0.75, glide: 0.4 }, wing: { stride: 1.5, beat: [0.22, 1.3], bend: 0.5, lean: 0.7, glide: 0.35 },
  paddle: { stride: 1.3, beat: [0.24, 1], bend: 0.35, lean: 0.4, glide: 0.45 }, jet: { stride: 1, beat: [0.55, 2.6], bend: 0.4, lean: 0.25 }, eel: { stride: 0.55, beat: [0.3, 2.4], bend: 1.3, lean: 0 }, walk: { stride: 0.2, beat: [0, 4], bend: 0.25, lean: 0 },
  upright: { stride: 0.5, beat: [0.5, 1.5], bend: 0.2, lean: 0 }, scull: { stride: 0.55, beat: [0.3, 1.2], bend: 0, lean: 0.2 }, arms: { stride: 0.8, beat: [0.28, 2.2], bend: 0, lean: 0 }, creep: { stride: 0.35, beat: [0.12, 0.6], bend: 0.5, lean: 0 }, still: { stride: 1, beat: [0.3, 1], bend: 0, lean: 0 },
};
/** the animal's body, once a frame, from how it went: a: { yaw, pitch, speed, len, seed, dead, u: swimU(), sp: { swim, amp, … } }; sets its uniforms and a.bank.
 *  want: { jaw: 0 shut … 1 wide, go: haste } */
export function poise(a, dt, want = {}) {
  if (!a.u || !(dt > 0)) return;
  const sp = a.sp, W = WAY[sp.swim] || WAY.still, B = a.u.uBody.value, q = a.poise || (a.poise = { yaw: a.yaw, pitch: a.pitch, v: a.speed || 0, turn: 0, tip: 0, push: 0, coast: 0, t: a.seed || 0 }), v = a.speed || 0, L = a.len;
  const yr = turned(a.yaw - q.yaw) / dt, pr = turned(a.pitch - q.pitch) / dt, acc = (v - q.v) / dt; q.yaw = a.yaw; q.pitch = a.pitch; q.v = v; q.t += dt;
  const k = Math.min(1, dt * 5); q.turn += (clamp(yr, -4, 4) - q.turn) * k; q.tip += (clamp(pr, -4, 4) - q.tip) * k; q.push += (clamp(acc / 2.5, -0.6, 1) - q.push) * Math.min(1, dt * 3);
  const e = Math.min(1, dt * 4), over = Math.max(v, 0.45 * L + 0.25);
  if (a.dead) { a.bank = 0; B.x += (0.3 - B.x) * e * 0.3; B.z += (0.8 - B.z) * e * 0.3; B.w += (0 - B.w) * e; if (sp.swim !== 'walk') B.y += (0 - B.y) * e; a.u.uSwimA.value += (0 - a.u.uSwimA.value) * e * 0.5; return; }
  B.x += (clamp(q.turn * L / over, -W.bend, W.bend) - B.x) * e;
  a.bank = (a.bank || 0) + (clamp(q.turn * 0.55, -W.lean, W.lean) - (a.bank || 0)) * Math.min(1, dt * 3);
  if (sp.swim === 'walk') B.y += dt; else if (W.arc) B.y += (clamp(q.tip * L / over, -W.arc, W.arc) - B.y) * e;
  B.z += ((want.jaw || 0) - B.z) * Math.min(1, dt * 7);
  B.w += ((want.go ?? (sp.swim === 'walk' ? clamp(v / Math.max(0.02, sp.speed || 0.3) * 1.4, 0, 1) : 0)) - B.w) * Math.min(1, dt * 6);
  // a few beats, then a glide: never while it gains speed, climbs or hurries
  const lazy = W.glide ? W.glide * clamp(Math.sin(q.t * 0.62 + Math.sin(q.t * 0.23) * 1.7) * 2.2 - 0.4, 0, 1) * clamp(1 - q.push * 3 - Math.max(0, a.pitch) * 1.2, 0, 1) * (want.go ? 0 : 1) : 0; q.coast += (lazy - q.coast) * Math.min(1, dt * 2);
  a.u.uSwimT.value += dt * clamp(v / (L * W.stride), W.beat[0], W.beat[1]) * (1 + 0.35 * Math.max(0, q.push)) * (1 - q.coast * 0.9);
  a.u.uSwimA.value = (sp.amp ?? 0.05) * (0.62 + 0.3 * Math.min(1, v / Math.max(0.1, (sp.speed || 1) * 1.6)) + 0.4 * Math.max(0, q.push)) * (1 - q.coast * 1.6);
}
/** how far its back is lifted at x (body lengths from its middle, tailward) by the beat going down it, in body lengths: for whoever sits there (swim(), style 2) */
export function backLift(a, x) {
  if (!a.u || !a.u.uBody) return 0;
  const t = x + 0.5, A = a.u.uSwimA.value, B = a.u.uBody.value; return (0.2 - 0.82 * t + 1.62 * t * t) * Math.sin(a.u.uSwimT.value * 6.2831853 - 4.4 * t) * A + B.y * x * x * 0.5;
}
