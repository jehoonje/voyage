// How the wild animals move: every pose is worked out here, from the speed they go at and what they are about.
//
//   · Feet stand on the ground. A foot is put down at a spot in the world and stays there until it is lifted, whatever
//     the body does over it: through turns, starts and stops nothing slides, and on a slope each foot finds its own
//     height. The leg is then bent to reach it (two bones and a third that folds with them, as a horse's or a wolf's
//     does), the hoof rolling off its tip at the end of the step.
//   · The order the feet fall in goes by the speed: a walk (hind, fore, other hind, other fore), a trot (the diagonal
//     pairs), a gallop (hinds, then fores, the back bending and stretching); a hare bounds at any speed.
//   · Standing still, a foot left behind by a turn is stepped back under the body, one at a time.
//   · Over that: breath (harder after a run), the neck carrying the head level while the body pitches, looking where
//     it is about to turn, ears that swivel and flick and lie back in a charge, a tail on springs, chewing, sniffing,
//     a bite with the jaws open, a bear's swipe, a hare up on its haunches; and going down when shot.
//
// Everything is in the animal's own space (metres at scale 1, x to its left, y up, z forward); every bone rests
// unturned (tools/animals), so an angle is always about the body's own axes: x tips the front down, y turns it to
// its left, z rolls it.
import * as THREE from 'three';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const frac = (x) => x - Math.floor(x);
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const TAU = Math.PI * 2;

/* Each gait by speed (m/s at scale 1). stride: ground covered by one round of the four feet (m); down: the share of it a foot is
   on the ground; when each foot comes down, as a share of the round after the left hind (rh, lf, rf); lift (m);
   b2/b1: the body's rise and fall, twice or once a round; pitch, flex (rad): the body's rocking, the back's bending */
const K = (v, stride, down, rh, lf, rf, lift, b2, b1, pitch, flex) => ({ v, stride, down, rh, lf, rf, lift, b2, b1, pitch, flex });
const GAITS = {
  deer: [K(0.25, 0.62, 0.72, 0.5, 0.22, 0.72, 0.08, 0.004, 0, 0, 0), K(1.15, 1.32, 0.63, 0.5, 0.23, 0.73, 0.12, 0.012, 0, 0, 0), K(3.6, 2.15, 0.39, 0.5, 0.5, 1.0, 0.2, 0.034, 0, 0, 0),
    K(6, 3.2, 0.3, 0.14, 0.48, 0.62, 0.26, 0, 0.07, 0.09, 0.1), K(9.4, 4.2, 0.22, 0.09, 0.46, 0.57, 0.3, 0, 0.13, 0.13, 0.17)],
  wolf: [K(0.25, 0.5, 0.7, 0.5, 0.22, 0.72, 0.05, 0.003, 0, 0, 0), K(1.4, 1.12, 0.6, 0.5, 0.22, 0.72, 0.075, 0.009, 0, 0, 0), K(3.6, 1.65, 0.41, 0.5, 0.5, 1.0, 0.11, 0.022, 0, 0, 0),
    K(6, 2.6, 0.32, 0.14, 0.48, 0.62, 0.15, 0, 0.04, 0.08, 0.16), K(10, 3.6, 0.19, 0.1, 0.46, 0.58, 0.2, 0, 0.075, 0.1, 0.25)],
  bear: [K(0.25, 0.7, 0.74, 0.5, 0.2, 0.7, 0.07, 0.004, 0, 0, 0), K(1, 1.2, 0.66, 0.5, 0.2, 0.7, 0.1, 0.014, 0, 0, 0), K(3.2, 1.65, 0.45, 0.5, 0.3, 0.8, 0.14, 0.03, 0, 0, 0),
    K(5, 2.3, 0.32, 0.16, 0.44, 0.6, 0.18, 0, 0.05, 0.1, 0.14), K(8, 3.0, 0.225, 0.13, 0.44, 0.58, 0.22, 0, 0.085, 0.13, 0.25)],
  boar: [K(0.25, 0.42, 0.7, 0.5, 0.22, 0.72, 0.045, 0.003, 0, 0, 0), K(0.9, 0.8, 0.62, 0.5, 0.23, 0.73, 0.06, 0.008, 0, 0, 0), K(3, 1.25, 0.42, 0.5, 0.5, 1.0, 0.095, 0.02, 0, 0, 0),
    K(5, 1.95, 0.34, 0.14, 0.46, 0.6, 0.12, 0, 0.035, 0.08, 0.08), K(7.5, 2.4, 0.26, 0.1, 0.45, 0.57, 0.14, 0, 0.055, 0.1, 0.16)],
  rabbit: [K(0.15, 0.22, 0.56, 0.03, 0.48, 0.56, 0.02, 0, 0.01, 0.08, 0.08), K(0.6, 0.38, 0.42, 0.03, 0.45, 0.55, 0.035, 0, 0.034, 0.16, 0.16), K(3, 0.95, 0.3, 0.04, 0.44, 0.56, 0.05, 0, 0.08, 0.17, 0.3),
    K(8, 1.75, 0.13, 0.05, 0.42, 0.55, 0.07, 0, 0.1, 0.17, 0.46)],
};
const KEYS = Object.keys(GAITS.deer[0]);
/** rounds a second a run eases off to: legs that go quicker than this only flutter */
const CALM = { deer: 1.5, wolf: 1.6, bear: 1.42, boar: 1.7, rabbit: 1.85 };
/** the gait at speed v, eased between the ones above */
export function gaitAt(kind, v, out = {}) {
  const G = GAITS[kind]; let i = 0;
  while (i < G.length - 2 && v > G[i + 1].v) i++;
  const a = G[i], b = G[i + 1], t = clamp((v - a.v) / (b.v - a.v), 0, 1.25);
  for (const k of KEYS) out[k] = a[k] + (b[k] - a[k]) * (k === 'stride' ? t : Math.min(t, 1));
  if (v < a.v) out.stride = a.stride * Math.max(0.4, v / a.v);
  // quicker than any of them (a mask's wearer): the bounds grow longer, and only a little more often; the feet reach as
  // far as ever, so they are on the ground for less of it, and the body is thrown further and bends more
  const f = v / b.v;
  if (f > 1) {
    const far = f ** 0.72, big = Math.min(1.45, 1 + (f - 1) * 0.5);
    out.stride = b.stride * far; out.down = Math.max(0.07, b.down / far); for (const k of ['lift', 'b1', 'pitch', 'flex']) out[k] = b[k] * big;
  }
  // at a run: fewer, longer bounds. The feet reach as far as before (so nothing slides), the time in the air is what
  // grows; hinds come down nearly together, then the fores, and the legs fold less on their way
  const run = kind === 'rabbit' ? ss(1, 2.6, v) : ss(1.8, 4, v), pair = kind === 'rabbit' ? 0 : ss(4, 6, v);
  if (run > 0) {
    const cad = v / out.stride, C = CALM[kind], far = 1 + (cad / (C * Math.tanh(cad / C)) - 1) * run, big = 1 + (far - 1) * 0.45;
    out.stride *= far; out.down = Math.max(0.06, out.down / far); out.b1 *= 1 + (far - 1) * 0.8; out.flex *= big; out.pitch *= 1 - 0.15 * run;
    const near = 1 - 0.5 * pair, gap = out.rf - out.lf; out.rh *= near; out.rf = out.lf + gap * near; out.lift *= 1 - 0.1 * run; out.fold = 1 - 0.4 * run;
  } else out.fold = 1;
  return out;
}

/** worn by someone who runs at twenty metres a second (folk/beasts.js), a hare two and a half times its size was thrown up and down by 60 cm, more than it
 *  stands high, and half of that into the ground, twice a second: on a phone with few pictures a second it flickered up and down (jehoon, Jan 1).
 *  So worn it goes low and long: k: [how much it rises at most, how much its back bends, how much longer each bound] */
export function lower(g, [up, bend, long]) {
  const q = ss(0.06, 0.16, g.b1); g.b1 = Math.min(g.b1, up); g.flex = Math.min(g.flex, bend); const f = 1 + (long - 1) * q; g.stride *= f; g.down = Math.max(0.05, g.down / f); return g;
}

/* what is each one's own. low: how it goes worn as a mask (lower, above); shank: how far the hind shank leans over the hoof;
   mouth: where it bites the grass (rest pose); planti: walks on the whole hind foot;
   air: when in the round the body is highest; graze: [how far the chest dips, how much the legs give, the face's tip];
   heads: [neck, upper neck, head] angles going about; tail: [resting, running, flourish] pitch (up +), how loosely it
   hangs; side: half its width lying down; lie: how high its middle is standing */
const OWN = {
  deer: { shank: 1.15, mouth: [0, 1.435, 0.985], air: 0.36, graze: [0.21, 0.08, 0.72], walk: [0.14, 0.04, 0.04], run: [0.3, 0.06, -0.05], alert: [-0.2, -0.1, 0.02], stalk: [0, 0, 0], tail: [0, 1.5, 0.35], ear: 1, side: 0.15, mid: 0.98, droop: -0.04 },
  wolf: { shank: 1.1, mouth: [0, 0.872, 0.745], air: 0.88, graze: [0.1, 0.05, 0.45], walk: [0.3, 0.16, 0.08], run: [0.42, 0.2, 0.0], alert: [-0.04, -0.06, 0.02], stalk: [0.62, 0.2, 0.02], tail: [0.12, 0.72, 0.16], ear: 0.8, side: 0.1, mid: 0.66, droop: 0.12 },
  bear: { mouth: [0, 0.752, 1.075], planti: true, air: 0.9, graze: [0.12, 0.08, 0.35], walk: [0.14, 0.06, 0.1], run: [0.12, 0.08, 0.06], alert: [-0.22, -0.18, -0.02], stalk: [0.26, 0.1, 0.12], tail: [0, 0, 0.05], ear: 0.4, side: 0.25, mid: 0.79, droop: 0.2 },
  boar: { shank: 1.05, mouth: [0, 0.415, 0.93], air: 0.9, graze: [0.2, 0.07, 0.28], walk: [0.08, 0.04, 0.06], run: [0.0, 0.0, 0.1], alert: [-0.16, -0.1, -0.1], stalk: [0, 0, 0], tail: [0, 1.7, 0.5], ear: 0.6, side: 0.145, mid: 0.56, droop: 0.08 },
  rabbit: { low: [0.085, 0.42, 1.25], mouth: [0, 0.208, 0.208], planti: true, air: 0.34, graze: [0.24, 0.02, 0.35], walk: [0.06, 0, 0.02], run: [0.32, 0.12, -0.05], alert: [-0.1, -0.05, 0.1], stalk: [0, 0, 0], tail: [0.3, 0.9, 0.2], ear: 0.7, side: 0.045, mid: 0.145, droop: 0.02, sits: true },
};
/* in the air: where the feet are carried, by how it goes (rising, over the top, coming down): [behind (−) or ahead, off the
   ground it would stand on] in leg lengths, how far the leg is folded, how far the hoof is tipped */
const LEAP = {
  hind: [[-0.9, 0.22, 0.02, 0.85], [-0.82, 0.42, 0.12, 1.0], [0.2, 0.34, 0.5, 0.25]],
  fore: [[0.3, 0.5, 1.1, 0.9], [0.78, 0.46, 0.25, 0.4], [0.5, 0.12, 0.08, -0.1]],
};
/** the leap's pose for a leg at k (1 rising … 0 over the top … −1 coming down) */
function leapAt(hind, k, out) { const L = hind ? LEAP.hind : LEAP.fore, u = clamp(1 - k, 0, 2), i = u < 1 ? 0 : 1, t = u - i, e = t * t * (3 - 2 * t); for (let j = 0; j < 4; j++) out[j] = mix(L[i][j], L[i + 1][j], e); return out; }
const LEGS = [['_L', true], ['_R', true], ['_L', false], ['_R', false]]; // left hind, right hind, left fore, right fore

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const eu = new THREE.Euler(0, 0, 0, 'YXZ');
/** b.q = turned to its left by y, tipped front down by x, rolled by z */
const setE = (q, x, y = 0, z = 0) => q.setFromEuler(eu.set(x, y, z));
/** a spring: state { x, v } drawn to `to` */
function spring(s, to, dt, k, damp) { // (kept steady at any frame rate: in small steps)
  const n = Math.ceil(dt / 0.02), h = dt / n;
  for (let i = 0; i < n; i++) { s.v += ((to - s.x) * k - s.v * damp) * h; s.x += s.v * h; }
  return s.x;
}

/** the shape of one kind's legs, worked out once from its bones: { rest, legs, grazeNeck } */
const SHAPES = new Map();
export function shapeOf(kind, at) { // at(name) → [x, y, z] of a bone at rest
  if (SHAPES.has(kind)) return SHAPES.get(kind);
  const own = OWN[kind], P = (n) => new THREE.Vector3(...at(n)), legs = [];
  for (const [side, hind] of LEGS) {
    const n = hind ? ['thigh', 'shin', 'foot', 'toe'] : ['arm', 'fore', 'hand', 'fing'], p = n.map((k) => P(k + side));
    const tip = p[3].clone(); tip.y = 0; tip.z += (own.planti && hind ? 0.35 : 0.75) * p[3].y; // (what it stands on)
    const seg = [p[1].clone().sub(p[0]), p[2].clone().sub(p[1]), p[3].clone().sub(p[2])], fet = p[3].clone().sub(tip);
    const planti = !!(own.planti && hind);
    const L = { side, hind, names: n.map((k) => k + side), root: p[0], tip, fet, seg, planti, heel: p[2].clone().sub(tip), cannon: p[2].clone().sub(p[3]), foldK: hind ? 1 : -1 };
    // how the reach goes with the fold
    const len = (d) => foldVec(L, d, 0, v4).length();
    let lo = 0, best = len(0); for (let d = -0.05; d > -1.6; d -= 0.05) { const l = len(d); if (l <= best) break; best = l; lo = d; }
    let hi = 0, low = best; for (let d = 0.05; d < 3; d += 0.05) { const l = len(d); if (l >= low) break; low = l; hi = d; }
    L.lo = lo; L.max = best; L.hi = hi; L.snug = (len(0) * 0.86) ** 2;
    legs.push(L);
  }
  const S = { own, legs, hips: P('hips'), chest: P('chest'), neck: P('neck'), neck2: P('neck2'), head: P('head') };
  S.long = S.chest.z - S.hips.z; S.legH = legs[0].root.y; S.foreZ = legs[2].tip.z; S.hindZ = legs[0].tip.z;
  // grazing: how far the neck must bend for the mouth to come to the ground, the chest dipped a little
  const M = new THREE.Vector3(...own.mouth), [dip, give, face] = own.graze, mid = new THREE.Vector3(0, S.hips.y, (S.hips.z + S.chest.z) / 2);
  const mouthY = (g) => {
    const B = setE(q1, dip), n = v1.copy(S.neck).sub(mid).applyQuaternion(B).add(mid); n.y -= give;
    const Q1 = q2.copy(B).multiply(setE(q3, g * 0.62)), a = v2.copy(S.neck2).sub(S.neck).applyQuaternion(Q1); n.add(a);
    const Q2 = Q1.multiply(setE(q3, g * 0.38)); n.add(v2.copy(S.head).sub(S.neck2).applyQuaternion(Q2));
    return n.add(v2.copy(M).sub(S.head).applyQuaternion(setE(q3, face))).y;
  };
  let a = 0, b = 2.6; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (mouthY(m) > 0.02 * own.mid) a = m; else b = m; }
  S.grazeNeck = Math.min(b, 2.4); S.grazeMouth = mouthY(S.grazeNeck);
  SHAPES.set(kind, S);
  return S;
}
/** the way from a leg's top joint to where it must reach, folded by d: a hind leg to its hock (the shank below it is set by
 *  itself), a foreleg to its fetlock (its knee bent by k besides) */
function foldVec(L, d, k, out) {
  const [a, b, c] = L.seg, r1 = d * L.foldK, r2 = r1 + k;
  let y = a.y + b.y * Math.cos(r1) - b.z * Math.sin(r1), z = a.z + b.y * Math.sin(r1) + b.z * Math.cos(r1), x = a.x + b.x;
  if (!L.hind) { y += c.y * Math.cos(r2) - c.z * Math.sin(r2); z += c.y * Math.sin(r2) + c.z * Math.cos(r2); x += c.x; }
  return out.set(x, y, z);
}
/** how far to fold for the reach to be r */
function foldFor(L, r, k) {
  let a = L.lo, b = L.hi;
  for (let i = 0; i < 13; i++) { const m = (a + b) / 2; if (foldVec(L, m, k, v4).lengthSq() > r * r) a = m; else b = m; }
  return (a + b) / 2;
}

/**
 * One animal's body in motion.
 * bones: { name: Bone } (their rest is where they stand now: unturned). update() sets each bone's matrixWorld in the
 * animal's own space (its holder places it in the world).
 */
export function createRig(kind, bones) {
  const order = Object.keys(bones), rest = {}, par = {}, model = {};
  for (const n of order) rest[n] = bones[n].position.clone();
  const up = (n) => { let p = [0, 0, 0]; for (let b = bones[n]; b && b.isBone; b = b.parent) p = [p[0] + b.position.x, p[1] + b.position.y, p[2] + b.position.z]; return p; };
  for (const n of order) { par[n] = order.find((m) => bones[m] === bones[n].parent) || null; model[n] = { q: new THREE.Quaternion(), p: new THREE.Vector3() }; }
  const S = shapeOf(kind, up), own = S.own, G = {};
  const feet = S.legs.map(() => ({ down: true, x: 0, y: 0, z: 0, hdg: 0, fx: 0, fy: 0, fz: 0, lx: 0, ly: 0, lz: 0, ty: 0, s0: 0, step: 0, roll: 0, k: 0, tx: 0, tz: 0, sampled: false }));
  const st = {
    phase: Math.random(), placed: false, x: 0, z: 0, hdg: 0, yaw: 0, vx: 0, vz: 0, v: 0, y: 0, pitch: 0, roll: 0, puff: 0, breath: Math.random() * 6,
    n1: { x: 0, v: 0 }, n2: { x: 0, v: 0 }, hp: { x: 0, v: 0 }, ly: { x: 0, v: 0 }, drop: { x: 0, v: 0 }, bp: { x: 0, v: 0 }, rear: { x: 0, v: 0 }, jaw: { x: 0, v: 0 },
    t1: { x: 0, v: 0 }, t2: { x: 0, v: 0 }, t3: { x: 0, v: 0 }, y1: { x: 0, v: 0 }, y2: { x: 0, v: 0 }, y3: { x: 0, v: 0 },
    eL: { x: 0, v: 0 }, eR: { x: 0, v: 0 }, eyL: 0, eyR: 0, flick: 0, flickS: 1, nextFlick: 1 + Math.random() * 3, eyw: [0, 0], nextLook: 1, look: 0, nib: Math.random() * 6, sit: 0, sag: 0, snap: null, air: 0, flying: false, wayUp: 0, hang: 0, under: null,
  };
  const has = (n) => !!bones[n];

  /** joint n turned by q about its own place on its parent, and where that leaves it in the animal's space */
  function put(n, q, pos = null) {
    const b = bones[n], m = model[n], p = par[n]; if (!b) return;
    b.quaternion.copy(q); if (pos) b.position.copy(pos);
    if (p) { const P = model[p]; m.p.copy(b.position).applyQuaternion(P.q).add(P.p); m.q.multiplyQuaternions(P.q, b.quaternion); } else { m.p.copy(b.position); m.q.copy(b.quaternion); }
  }
  const A = new THREE.Quaternion();

  function plant(f, x, y, z, hdg) { f.down = true; f.x = f.fx = x; f.y = f.fy = y; f.z = f.fz = z; f.hdg = f.lh = hdg; f.step = 0; f.sampled = f.early = false; }
  /** where leg i would stand under the body at (x, z) facing hdg */
  function neutral(L, s, x, z, hdg, out, shift = 0) { const c = Math.cos(hdg), n = Math.sin(hdg), lz = L.tip.z + shift; out.x = x + (L.tip.x * c + lz * n) * s; out.z = z + (lz * c - L.tip.x * n) * s; return out; }

  const lp = [0, 0, 0, 0];
  /** where a foot is under the body as it leaves the ground */
  function carry(f, a, s) { const c = Math.cos(a.hdg), n = Math.sin(a.hdg), wx = (f.fx - a.x) / s, wz = (f.fz - a.z) / s; f.bx = wx * c - wz * n; f.bz = wx * n + wz * c; f.by = (f.fy - st.y) / s; }
  /** off the ground (a.air): no foot looks for the land; each is carried under the body, stretched or gathered as the leap goes */
  function leap(a, dt, s) {
    const ch = Math.cos(a.hdg), sh = Math.sin(a.hdg), r = 1 - Math.exp(-dt * 13);
    st.wayUp += (clamp((a.vy || 0) / 7, -1, 1) - st.wayUp) * (st.flying ? 1 - Math.exp(-dt * 9) : 1);
    S.legs.forEach((L, i) => {
      const f = feet[i];
      if (!st.flying) carry(f, a, s);
      leapAt(L.hind, st.wayUp + (i % 2 ? 0.16 : -0.16), lp);
      f.bx += (L.tip.x * 0.9 - f.bx) * r; f.bz += (L.tip.z + lp[0] * L.max - f.bz) * r; f.by += (lp[1] * L.max - f.by) * r; f.k += (lp[2] - f.k) * r; f.roll += (lp[3] - f.roll) * r;
      f.down = false; f.early = false; f.along = true; f.step = 0; f.hdg = f.lh = a.hdg; f.sampled = false;
      f.fx = f.lx = a.x + (f.bx * ch + f.bz * sh) * s; f.fz = f.lz = a.z + (f.bz * ch - f.bx * sh) * s; f.fy = f.ly = st.y + f.by * s;
    });
    st.flying = true;
  }
  /** down again: the forefeet come to the ground first, the hinds swing on under it, and the run goes on from there */
  function touch(a, g, ground) {
    st.flying = false; st.phase = frac(g.lf + 0.01); st.drop.v += clamp(-(a.fell || 0) * 0.055, 0, 0.9) * S.hips.y;
    const off = [0, g.rh, g.lf, g.rf];
    feet.forEach((f, i) => { f.s0 = Math.min(0.98, frac(st.phase - off[i])); f.r0 = f.roll; f.ty = ground(f.fx, f.fz); f.sampled = 1; });
  }
  /** the ground under it is another now (on to a bridge, off a roof): the feet that are down stand on that */
  function reground(ground) { st.under = null; for (const f of feet) { if (f.down) f.y = f.fy = ground(f.x, f.z); else { f.ly += clamp(ground(f.fx, f.fz) - f.ly, -0.5, 0.5); f.sampled = false; } } }

  /** dt since the last call (s), t: the clock (s), ground(x, z): the ground's height there */
  function update(a, dt, t, ground) {
    const s = a.scale, N = v3;
    if (!st.placed || Math.hypot(a.x - st.x, a.z - st.z) > 6 * s + a.speed * dt * 2) { // just come in, or put somewhere else
      st.placed = true; st.under = null; st.x = a.x; st.z = a.z; st.hdg = a.hdg; st.vx = st.vz = 0; st.v = 0;
      S.legs.forEach((L, i) => { neutral(L, s, a.x, a.z, a.hdg, N); plant(feet[i], N.x, ground(N.x, N.z), N.z, a.hdg); });
      st.y = (feet[0].y + feet[1].y + feet[2].y + feet[3].y) / 4; st.pitch = Math.atan2((feet[0].y + feet[1].y - feet[2].y - feet[3].y) / 2, (S.foreZ - S.hindZ) * s); st.roll = 0;
    }
    if (a.dead) { fall(a, dt, ground); return; }
    dt = Math.max(dt, 1e-4);
    const r = Math.min(1, dt * 14), vx = (a.x - st.x) / dt, vz = (a.z - st.z) / dt;
    st.vx += (vx - st.vx) * r; st.vz += (vz - st.vz) * r;
    const yr = clamp(wrap(a.hdg - st.hdg) / dt, -7, 7); st.yaw += (yr - st.yaw) * Math.min(1, dt * 9);
    st.x = a.x; st.z = a.z; st.hdg = a.hdg;
    const v = Math.min(a.speed, Math.hypot(st.vx, st.vz) * 1.05 + 0.02) / s; st.v = v;
    const g = gaitAt(kind, v, G); if (a.py !== undefined && own.low) lower(g, own.low);
    const going = v > (own.sits ? 0.08 : 0.16), T = g.stride / Math.max(v, 0.05); // (seconds a round)
    const runK = ss(own.sits ? 2 : 3.5, own.sits ? 6 : 8, v), walkK = ss(0.05, 0.5, v) * (1 - runK);
    const flying = !!a.air; st.air += ((flying ? 1 : 0) - st.air) * (1 - Math.exp(-dt * (flying ? 14 : 10)));
    const under = ground(a.x, a.z); // (going over a rise the body goes with the land at once, and settles over its feet from there)
    if (a.py !== undefined && !flying && !st.flying && st.under !== null) st.y += clamp(under - st.under, -0.6, 0.6); st.under = flying ? null : under;
    if (flying) { if (!st.flying) st.hang = st.y - a.py; st.hang *= Math.exp(-dt * 7); st.y = a.py + st.hang; a.fell = a.vy; leap(a, dt, s); } else if (st.flying) { touch(a, g, ground); }
    const gnd = 1 - st.air;
    if (going && !flying) st.phase = frac(st.phase + dt / T);
    st.puff += ((runK > 0.4 ? 1 : 0) - st.puff) * Math.min(1, dt * (runK > 0.4 ? 0.5 : 0.09)); // (out of breath: soon, and for a while)

    /* the feet */
    const rear = st.rear.x, off = [0, g.rh, g.lf, g.rf], ch = Math.cos(a.hdg), sh = Math.sin(a.hdg);
    let busy = 0; for (const f of feet) if (!f.down && f.step) busy++;
    if (!flying) for (let i = 0; i < 4; i++) {
      const L = S.legs[i], f = feet[i], ph = frac(st.phase - off[i]);
      const dx = f.x - a.x, dz = f.z - a.z; // how far the foot is from where it belongs
      neutral(L, s, a.x, a.z, a.hdg, N);
      const far = Math.hypot(f.x - N.x, f.z - N.z);
      if (far > L.max * s * 1.7 && (f.down || !f.along)) { plant(f, N.x, ground(N.x, N.z), N.z, a.hdg); } // (lost: put it back)
      if (going) {
        const out = f.down && ph > 0.25 * g.down && ph <= g.down && (far > Math.max(L.max * s * 0.55, g.stride * g.down * s * 0.72) || Math.abs(dx * ch - dz * sh - L.tip.x * s) > L.max * s * 0.3); // (a turn has carried the body off it: it is lifted before its time)
        if (f.down && (ph > g.down || out)) { f.early = out; f.down = false; f.step = 0; f.lx = f.x; f.ly = f.y; f.lz = f.z; f.lh = f.hdg; f.s0 = ph; f.sampled = false; f.r0 = f.roll; carry(f, a, s); }
        else if (!f.down && f.step) { f.step = 0; f.lx = f.fx; f.ly = f.fy; f.lz = f.fz; f.lh = f.hdg; f.s0 = Math.min(ph, 0.98); f.r0 = f.roll; carry(f, a, s); }
        if (!f.down) {
          const landed = ph < g.down && !(f.early && ph >= f.s0);
          // in the air: on to where it will come down, half a stance ahead of where the body will be by then
          const left = landed ? 0 : (1 - ph) * T, u = landed ? 1 : clamp((ph - f.s0) / Math.max(1 - f.s0, 0.02), 0, 1), hd = a.hdg + clamp(st.yaw, -3, 3) * (left + g.down * T * 0.25), ahead = left + g.down * T * 0.5;
          const bx = a.x + st.vx * left, bz = a.z + st.vz * left; neutral(L, s, bx, bz, hd, N, (L.hind ? 0.03 : -0.13) * L.max * ss(0.1, 1, v));
          const turnV = Math.hypot(st.vx, st.vz) * g.down * T * 0.5; f.tx = N.x + Math.sin(hd) * turnV; f.tz = N.z + Math.cos(hd) * turnV;
          if (!f.sampled || (u > 0.6 && f.sampled === 1)) { f.ty = ground(f.tx, f.tz); f.sampled = u > 0.6 ? 2 : 1; }
          const e = u * u * (3 - 2 * u); f.fx = mix(f.lx, f.tx, e); f.fz = mix(f.lz, f.tz, e);
          const fy0 = mix(f.ly, f.ty, e);
          const arch = Math.sin(Math.PI * Math.pow(u, 0.8)) * g.lift * s * (L.hind ? 0.85 : 1); f.fy = fy0 + arch; f.hdg = hd;
          // at a run the leg swings with the body, not after a spot on the land it left long ago: back a little as it lets go,
          // through under the body, out ahead, and drawn back again as it comes down
          f.along = v > 2;
          if (f.along) {
            const zt = L.tip.z + (L.hind ? 0.03 : -0.13) * L.max + g.stride * g.down * 0.5, m = -0.8 * L.max, u2 = u * u, u3 = u2 * u, k = ss(2, 3.2, v);
            const z = f.bz * (2 * u3 - 3 * u2 + 1) + m * (u3 - 2 * u2 + u) + zt * (3 * u2 - 2 * u3) + m * (u3 - u2), x = mix(f.bx, L.tip.x, e);
            f.fx = mix(f.fx, a.x + (x * ch + z * sh) * s, k); f.fz = mix(f.fz, a.z + (z * ch - x * sh) * s, k);
            f.fy = mix(f.fy, mix(st.y + mix(f.by * s, -Math.tan(st.pitch) * z * s, Math.min(1, e * 1.5)), f.ty, ss(0.75, 1, u)) + arch, k);
          }
          f.k = Math.sin(Math.PI * Math.min(1, u * 1.15)) * mix(L.hind ? 0.3 : 0.75, L.hind ? 0.7 : 1.7, clamp(v / 8, 0, 1)) * g.fold; // the knee and the hock folded
          f.roll = mix(f.r0 || 0, -0.12, ss(0, 0.9, u)) + Math.sin(Math.PI * Math.min(1, u * 1.3)) * (L.planti ? 0.25 : 0.55);
          if (landed) { if (f.s0 < g.down && !f.early) plant(f, f.fx, ground(f.fx, f.fz), f.fz, hd); else plant(f, f.tx, f.ty, f.tz, hd); }
        }
        if (f.down) { const u = clamp(ph / g.down, 0, 1); f.roll = (L.planti ? 0.95 : 0.75) * ss(L.planti ? 0.5 : 0.62, 1, u) * mix(0.75, 1.15, runK) - 0.12 * (1 - ss(0, 0.12, u)); f.k = 0; }
      } else {
        // standing: a foot in the air comes down where it belongs; one left out of place by a turn steps back under
        if (!f.down && !f.step) { f.step = 1e-3; f.lx = f.fx; f.ly = f.fy; f.lz = f.fz; f.r0 = f.roll; f.lh = f.hdg; f.sampled = false; busy++; }
        else if (f.down && !f.step && rear < 0.2 && busy < (Math.abs(st.yaw) > 0.8 ? 2 : 1) && (far > L.max * s * 0.17 || Math.abs(wrap(a.hdg - f.hdg)) > 0.6)) { f.down = false; f.step = 1e-3; f.lx = f.x; f.ly = f.y; f.lz = f.z; f.r0 = f.roll; f.lh = f.hdg; f.sampled = false; busy++; }
        if (f.step) {
          f.step = Math.min(1, f.step + dt / 0.3); const u = f.step, e = u * u * (3 - 2 * u), hd = a.hdg + clamp(st.yaw, -2, 2) * 0.12; neutral(L, s, a.x, a.z, hd, N); f.tx = N.x; f.tz = N.z;
          if (!f.sampled) { f.ty = ground(f.tx, f.tz); f.sampled = 1; }
          f.fx = mix(f.lx, f.tx, e); f.fz = mix(f.lz, f.tz, e); f.fy = mix(f.ly, f.ty, e) + Math.sin(Math.PI * u) * GAITS[kind][1].lift * s * 0.7; f.k = Math.sin(Math.PI * u) * (L.hind ? 0.35 : 0.7); f.roll = mix(f.r0 || 0, 0, e) + Math.sin(Math.PI * u) * 0.3; f.hdg = mix(f.lh || 0, f.lh + wrap(hd - f.lh), e);
          if (u >= 1) { plant(f, f.tx, ground(f.tx, f.tz), f.tz, hd); busy--; }
        } else if (f.down) { f.roll += (0 - f.roll) * Math.min(1, dt * 8); f.k = 0; }
      }
    }
    // the ground under it, from where the feet are or will be
    const gy = (f) => (f.down ? f.y : f.sampled ? f.ty : f.ly), hy = (gy(feet[0]) + gy(feet[1])) / 2, fy = (gy(feet[2]) + gy(feet[3])) / 2, e0 = Math.min(1, dt * (6 + v * 1.6));
    // (a mask's wearer goes quicker than its feet can tell of a hillside: the land right under it says how high and how steep)
    const worn = a.py !== undefined && !flying, half = (S.foreZ - S.hindZ) * s * 0.5; let tilt = Math.atan2(hy - fy, (S.foreZ - S.hindZ) * s);
    if (worn) {
      const gf = ground(a.x + sh * half, a.z + ch * half), gh = ground(a.x - sh * half, a.z - ch * half), fast = ss(2, 6, v), own_ = (hy + fy) / 2, land = (gf + gh) * 0.25 + under * 0.5;
      st.y += (mix(own_, land, fast) - st.y) * Math.min(1, dt * mix(8, 20, fast)); tilt = mix(tilt, Math.atan2(gh - gf, half * 2), fast);
    } else if (!flying) st.y += ((hy + fy) / 2 - st.y) * e0;
    st.pitch += ((flying ? 0 : clamp(tilt, -0.9, 0.9)) - st.pitch) * (flying ? Math.min(1, dt * 5) : worn ? Math.min(1, dt * 12) : e0);
    st.roll += (flying ? -st.roll * Math.min(1, dt * 5) : (clamp(Math.atan2((gy(feet[0]) + gy(feet[2]) - gy(feet[1]) - gy(feet[3])) / 2, (S.legs[0].tip.x - S.legs[1].tip.x) * s), -0.35, 0.35) * 0.5 - st.roll) * e0);
    a.y = st.y;

    /* what it is about: how it carries itself */
    const mood = a.state, still = v < 0.12, bite = a.biteT > 0 ? 1 - a.biteT / 0.45 : -1, bearish = kind === 'bear';
    let want = own.walk, dip = 0, drop = 0, back = 0, jaw = 0, headK = 60, rise = 0, tuck = 0, tailUp = own.tail[0], look = clamp(wrap(a.want - a.hdg), -1.1, 1.1) * (still ? 1 : 0.8);
    st.nib += dt;
    let grazing = 0;
    if (mood === 'graze') {
      // down for a while, cropping and stepping on; up now and then, chewing and looking about
      const cyc = (st.nib + a.seed) % 13; grazing = still ? ss(0.2, 1.6, cyc) * (1 - ss(9.6, 10.6, cyc)) : 0.35;
      const [gd, gg, face] = own.graze, up = own.alert; want = null;
      const gn = S.grazeNeck, tug = grazing > 0.9 ? Math.max(0, Math.sin(t * 5.1 + a.seed)) * 0.05 : 0;
      dip = gd * grazing; drop = gg * grazing; st.want1 = mix(up[0] * 0.4, gn * 0.62 - tug, grazing); st.want2 = mix(up[1] * 0.4, gn * 0.38, grazing); st.wantH = mix(0.08, face + tug, grazing); headK = 26;
      jaw = (grazing > 0.5 ? 0.1 : 0.05) * Math.max(0, Math.sin(t * (grazing > 0.5 ? 7 : 6) + a.seed)) * (cyc > 10.4 || grazing > 0.8 ? 1 : 0.3);
      look = grazing > 0.4 ? Math.sin(t * 0.55 + a.seed) * 0.35 : st.look;
    } else if (mood === 'alert') { want = own.alert; back = 0; look = clamp(wrap(a.want - a.hdg), -1.2, 1.2); }
    else if (mood === 'rest') { want = own.alert; look = st.look; }
    else if (mood === 'stalk') { want = own.stalk; drop = kind === 'wolf' ? 0.09 : 0.03; tailUp = own.tail[0] * 0.5 + 0.35; back = 0.75; }
    else if (mood === 'charge' || mood === 'back') { want = runK > 0.3 ? own.run : own.stalk; back = 1; tailUp = own.tail[1]; jaw = 0.12 + 0.05 * Math.sin(t * 13); }
    else if (mood === 'flee' || mood === 'shy') { want = runK > 0.1 ? own.run : own.walk; back = 0.55; tailUp = mood === 'shy' ? -0.5 : own.tail[1]; if (kind === 'wolf') tuck = 1; }
    else { look += st.look * 0.5; if (runK > 0.2) want = own.run; }
    if (own.sits) { const calm = mood === 'alert' && still; st.sit = calm ? Math.min(1, st.sit + dt) : 0; if (st.sit > 0.25) rise = 0.92; }
    if (bearish && mood === 'rest' && still && ((a.seed * 7) % 1) < 0.5) rise = ss(0.3, 1, a.t) * 0.95; // a bear up on its hind legs for a look round, some of the time
    if (st.puff > 0.35 && still && (kind === 'wolf' || bearish)) jaw = Math.max(jaw, 0.16 + 0.07 * Math.sin(t * 15)); // panting
    if (want) { st.want1 = want[0]; st.want2 = want[1]; st.wantH = want[2]; }
    // now and then it looks some other way
    if ((st.nextLook -= dt) < 0) { st.nextLook = 1.2 + Math.random() * 3.5; st.look = Math.random() < 0.35 ? 0 : (Math.random() - 0.5) * 1.5; }

    /* the bite: the wolf springs in and snaps; the bear swings a paw, roaring */
    let paw = 0, lunge = 0;
    if (a.biteT > 0) a.biteT -= dt;
    if (bite >= 0) {
      const k = Math.sin(Math.min(1, bite) * Math.PI); lunge = k;
      if (bearish) { paw = 1; rise = Math.max(rise, 0.32 * k); jaw = 0.62 * k; st.wantH = -0.12; }
      else { jaw = bite < 0.55 ? 0.72 * ss(0, 0.25, bite) : 0; st.want1 = -0.25 * k + 0.2; st.want2 = 0.05; st.wantH = -0.1 * k; dip = -0.16 * k; headK = 260; }
    }
    if (a.flinch > 0) { a.flinch -= dt; const k = ss(0, 0.12, a.flinch) * Math.min(1, a.flinch / 0.4); dip += 0.1 * k; drop += 0.06 * own.mid * k; st.wantH += 0.35 * k; jaw = Math.max(jaw, 0.4 * k); back = 1; }

    /* the trunk */
    const w = TAU * st.phase, air = TAU * own.air;
    const rockP = g.pitch * Math.cos(w - TAU * 0.58) * gnd, flex = g.flex * Math.cos(w - TAU * 0.96) * gnd + st.air * GAITS[kind][4 < GAITS[kind].length ? 4 : 3].flex * (st.wayUp > -0.2 ? -0.75 : 0.45 * Math.min(1, (-0.2 - st.wayUp) * 2) - 0.75 * (1 - Math.min(1, (-0.2 - st.wayUp) * 2))), bob = going ? gnd * (g.b1 * (Math.cos(w - air) * 0.5 + 0.12) + g.b2 * Math.cos(2 * w - TAU * (g.down > 0.5 ? 0.28 : 0.98))) : 0;
    const R = clamp(spring(st.rear, rise, dt, own.sits ? 90 : 26, own.sits ? 15 : 9), 0, 1.1), dp = spring(st.drop, drop, dt, 60, 14), bp = spring(st.bp, dip, dt, bite >= 0 ? 300 : 40, bite >= 0 ? 30 : 11);
    const bank = clamp(st.yaw * v * 0.035, -0.3, 0.3), bend = clamp(st.yaw * 0.16, -0.32, 0.32);
    const pitch = st.pitch * (1 - R * 0.8) + (going ? rockP : 0) + bp - 1.18 * R, sway = walkK * (bearish ? 0.075 : 0.035) * Math.sin(w);
    const breath = (st.breath += dt * mix(1.6, own.sits ? 14 : 8.5, st.puff)), puff = Math.sin(breath) * mix(0.016, 0.04, st.puff);
    setE(A, pitch, 0, -bank * 0.8 + st.roll * (1 - R) + sway * 0.5);
    // the body turns about its middle; rearing, about its hips, brought back over the hind feet
    const mid = v1.set(0, S.hips.y, mix((S.hips.z + S.chest.z) / 2, S.hips.z, clamp(R * 1.6, 0, 1)));
    const pos = v2.copy(S.hips).sub(mid).applyQuaternion(A).add(mid); pos.y += (going ? bob : 0) - dp - st.sag - R * S.hips.y * (own.sits ? 0.34 : 0.07); pos.z += R * (S.hindZ - S.hips.z) * (own.sits ? 0.1 : 0.55) + lunge * (bearish ? 0.08 : 0.2);
    q1.copy(A).multiply(setE(q2, -flex, bend * -0.5 - sway * 0.6, 0));
    put('hips', q1, pos);
    put('spine', setE(q1, flex * 1.7 + R * 0.15, bend * 0.8 + sway * 0.6, 0));
    put('chest', setE(q1, -flex * 0.7 + R * 0.1, bend * 0.7 + sway * 0.5, sway * -0.4));
    if (has('belly')) { const b = bones.belly; b.scale.set(1 + puff * 1.6, 1 + puff, 1); put('belly', setE(q1, 0)); }

    /* the legs */
    let short = 0;
    for (let i = 0; i < 4; i++) {
      const L = S.legs[i], f = feet[i], hind = L.hind; let tx, ty, tz, roll = f.roll, fold = f.k, toe = 0;
      const wx = (f.fx - a.x) / s, wz = (f.fz - a.z) / s;
      tx = wx * ch - wz * sh; tz = wx * sh + wz * ch; ty = (f.fy - st.y) / s; const dh = wrap(f.hdg - a.hdg);
      const free = hind ? 0 : clamp((R - 0.12) / 0.4, 0, 1);
      if (!hind) { // the shoulder blade goes with the leg
        const fwd = clamp((tz - L.tip.z) / L.max, -0.7, 0.7) * (1 - free) + 0.25 * free;
        put('blade' + L.side, setE(q1, -fwd * 0.34));
      }
      const P = model[hind ? 'hips' : 'blade' + L.side], j = v1.copy(rest[L.names[0]]).applyQuaternion(P.q).add(P.p);
      // where the fetlock must be: over the hoof, tipped as the hoof rolls
      const back = clamp((L.tip.z - tz) / L.max, -0.8, 0.9); let shank = hind && !L.planti ? back * (back > 0 ? own.shank : own.shank * 0.6) + fold + st.pitch * 0.4 : 0; // (the shank leans over the hoof as the body goes on past it)
      const o = v2.copy(L.planti ? L.heel : L.fet).applyQuaternion(setE(q2, roll, dh, 0)); o.x += tx; o.y += ty; o.z += tz;
      if (hind && !L.planti) { // the hock over it: if that folds the leg up too tight, the shank leans less
        for (let k = 0; ; k++) { v4.copy(L.cannon).applyQuaternion(setE(q2, shank, dh, 0)).add(o); if (k > 5 || v4.distanceToSquared(j) > L.snug) { // (just as much less as it takes: by whole steps the hock would twitch)
          if (k > 0 && k <= 5) { let lo = shank, hi = shank + 0.16; for (let n = 0; n < 6; n++) { const m = (lo + hi) / 2; if (v4.copy(L.cannon).applyQuaternion(setE(q2, m, dh, 0)).add(o).distanceToSquared(j) > L.snug) lo = m; else hi = m; } shank = lo; v4.copy(L.cannon).applyQuaternion(setE(q2, shank, dh, 0)).add(o); }
          break;
        } shank -= 0.16; }
        o.copy(v4);
      }
      if (free > 0) { // forelegs off the ground (up on its hind legs): they hang, bent, before the chest
        foldVec(L, 0.75, 0.6, v4).applyQuaternion(q3.identity().slerp(P.q, 0.42)); v4.add(j);
        if (paw && L.side === (a.side > 0 ? '_L' : '_R')) { // the swipe
          const u = clamp(bite, 0, 1), c = L.side === '_L' ? 1 : -1, sw = ss(0.25, 0.7, u); v4.set(j.x + c * mix(0.42, -0.4, sw), j.y + mix(0.25, -0.35, sw) * L.max, j.z + mix(0.35, 0.8, Math.sin(u * Math.PI)) * L.max);
        }
        o.lerp(v4, free); if (free > 0.5 && f.down) { f.down = false; f.step = 1e-3; } if (free > 0.5) { f.fx = f.lx = a.x + (o.x * ch + o.z * sh) * s; f.fz = f.lz = a.z + (o.z * ch - o.x * sh) * s; f.fy = f.ly = st.y + o.y * s; f.step = 1e-3; f.r0 = 0; f.sampled = false; fold = mix(fold, 0.6, free); roll = mix(roll, 0.9, free); }
      } else if (paw && !hind && L.side === (a.side > 0 ? '_L' : '_R')) { const u = clamp(bite, 0, 1), c = L.side === '_L' ? 1 : -1, sw = ss(0.2, 0.7, u), k = Math.sin(u * Math.PI); o.lerp(v4.set(j.x + c * mix(0.4, -0.35, sw), j.y - L.max * mix(0.1, 0.6, sw), j.z + L.max * 0.75), k); roll = k * 0.5; }
      q1.copy(P.q).invert(); const want_ = o.sub(j).applyQuaternion(q1), len = want_.length(); if (f.down && !free) short = Math.max(short, len - L.max);
      const d = foldFor(L, Math.min(len, L.max * 0.998), fold), F = foldVec(L, d, fold, v3).normalize(), dir = want_.normalize();
      q2.setFromUnitVectors(F, dir);
      const r1 = d * L.foldK; put(L.names[0], q2); put(L.names[1], setE(q1, r1));
      if (L.planti) { const M = model[L.names[1]]; q1.copy(M.q).invert().multiply(setE(q2, roll, dh, 0)); put(L.names[2], q1); put(L.names[3], setE(q1, -Math.max(0, roll) * 0.8)); } // the sole flat, then up on its toes
      else { if (hind) put(L.names[2], q1.copy(model[L.names[1]].q).invert().multiply(setE(q2, shank, dh, 0))); else put(L.names[2], setE(q1, fold)); const M = model[L.names[2]]; toe = st.pitch * 0.8; q1.copy(M.q).invert().multiply(setE(q2, roll + (f.down ? toe : 0), dh, 0)); put(L.names[3], q1); }
    }

    // a foot it could not quite reach: the body goes a little lower, and comes back up in its own time
    st.sag = short > 0 ? Math.min(st.sag + short * Math.min(1, dt * 14), 0.16 * S.legH) : st.sag * (1 - Math.min(1, dt * (flying ? 9 : 1.4)));

    /* neck and head: the neck gives as the body rocks, so the head goes on level */
    const lookY = spring(st.ly, clamp(look, -1.2, 1.2) * (1 - 0.6 * runK) + bend * 0.6, dt, bite >= 0 ? 160 : 34, bite >= 0 ? 22 : 10);
    const nod = walkK * (kind === 'deer' ? 0.05 : 0.03) * Math.sin(2 * w + 0.6), kk = headK, cc = Math.sqrt(kk) * 1.75;
    const n1 = spring(st.n1, st.want1, dt, kk, cc) + nod - (pitch - st.pitch) * 0.45, n2_ = spring(st.n2, st.want2, dt, kk, cc) - (pitch - st.pitch) * 0.33, hp = spring(st.hp, st.wantH, dt, kk * 1.3, cc * 1.1);
    put('neck', setE(q1, n1, lookY * 0.36)); put('neck2', setE(q1, n2_, lookY * 0.3));
    // (the head's own tip is held to the world, not to the neck; tilted a little as it looks aside)
    q1.copy(model.neck2.q).invert().multiply(setE(q2, hp + st.pitch * 0.35 - nod * 0.4, bend * 0.8 + lookY, Math.sin(lookY * 0.8) * -0.1 + (mood === 'alert' ? Math.sin(t * 0.6 + a.seed) * 0.05 : 0))); put('head', q1);
    put('jaw', setE(q1, spring(st.jaw, jaw, dt, 420, 34)));
    if (has('antler')) { const b = bones.antler, k = a.antler || 1; b.scale.setScalar(k); put('antler', setE(q1, 0)); }

    /* ears: pricked, turned to what it hears, flicked at a fly, laid back in a charge or a run */
    if ((st.nextFlick -= dt) < 0) { st.nextFlick = 0.6 + Math.random() * 4; st.flick = 1; st.flickS = Math.random() < 0.5 ? 1 : -1; if (Math.random() < 0.6) st.eyw[Math.random() < 0.5 ? 0 : 1] = (Math.random() - 0.4) * 0.9; }
    st.flick = Math.max(0, st.flick - dt * 3.2);
    const lay = Math.max(back * (kind === 'wolf' ? 1.0 : 0.8), runK * 0.7) * (0.55 + own.ear * 0.35), prick = mood === 'alert' ? 0.14 : 0;
    for (const c of [1, -1]) {
      const e = c > 0 ? st.eL : st.eR, i = c > 0 ? 0 : 1, fl = st.flickS === c ? Math.sin(st.flick * 22) * st.flick * 0.45 * own.ear : 0; if (mood === 'alert') st.eyw[i] *= 1 - Math.min(1, dt * 4);
      spring(e, -lay * 1.05 + prick - (own.sits ? 0.12 : 0) * walkK, dt, 90, 13); const y = c > 0 ? 'eyL' : 'eyR'; st[y] += (st.eyw[i] - st[y]) * Math.min(1, dt * 7);
      // (laid back, its hollow turns out to the side)
      put(c > 0 ? 'ear_L' : 'ear_R', setE(q1, e.x + fl * 0.5, 0, c * (lay * 0.1 + fl)).multiply(setE(q2, 0, c * (lay * 1.5 - st[y] * own.ear * 0.7))));
    }

    /* the tail, on springs: each joint follows the one before */
    const wag = kind === 'wolf' ? (mood === 'roam' || mood === 'rest' ? 0.12 : 0.05) : own.tail[2], beat = runK > 0.3 ? w : t * (kind === 'deer' ? 2.2 : 1.7) + a.seed, sw = Math.sin(beat) * wag * (kind === 'boar' ? 1 + (Math.sin(t * 0.8 + a.seed) > 0.3 ? 1 : 0) : 1);
    const flag = tuck ? -0.55 : tailUp, tP = mix(own.tail[0], flag, Math.max(runK, mood === 'stalk' || mood === 'charge' ? 0.8 : 0, tuck, mood === 'alert' && kind === 'deer' ? 0.35 : 0));
    spring(st.t1, tP - pitch * 0.6 + (going ? bob * 1.2 / own.mid : 0) * 0.4, dt, 60, 9); spring(st.t2, kind === 'wolf' ? tP * 0.35 + st.t1.v * -0.03 : tP * 0.2, dt, 46, 7); spring(st.t3, kind === 'wolf' ? tP * 0.3 - st.t2.v * 0.04 : 0, dt, 38, 6);
    spring(st.y1, sw - bend, dt, 60, 8); spring(st.y2, st.y1.x * 0.7 - st.yaw * 0.05, dt, 44, 6); spring(st.y3, st.y2.x * 0.8, dt, 36, 5);
    put('tail', setE(q1, st.t1.x, st.y1.x)); put('tail2', setE(q1, st.t2.x, st.y2.x)); put('tail3', setE(q1, st.t3.x, st.y3.x));
    write();
    a.top = 0; a.lie = null;
  }

  /* ---------- going down ---------- */
  // Shot: the legs give, it slides on a little if it was running, comes over on its side, the head last; the legs
  // settle, one kick, and it lies still.
  const loose = { thigh: 0.35, shin: 0.35, foot: -0.3, toe: 0.5, arm: 0.25, fore: -0.35, hand: 0.55, fing: 0.6, spine: 0.06, chest: 0.05, neck: 0.12, neck2: 0.1, head: 0.12, jaw: 0.16, ear_L: -0.25, ear_R: -0.35, tail: -0.1, tail2: 0, tail3: 0 };
  function fall(a, dt, ground) {
    const s = a.scale;
    if (!st.snap) {
      st.snap = {}; for (const n of order) st.snap[n] = bones[n].quaternion.clone(); st.snapP = bones[order[0]].position.clone();
      st.slide = clamp(st.v, 0, 8) * 0.55; a.lie = { roll: 0, y: st.y, x: 0 };
    }
    if (!a.deadT) a.deadT = 0; a.deadT += dt;
    const T = a.deadT, side = a.side;
    if (st.slide > 0.05) { a.x += Math.sin(a.hdg) * st.slide * dt * s; a.z += Math.cos(a.hdg) * st.slide * dt * s; st.slide *= Math.exp(-dt * 4.5); if (a.keep) a.keep(a); }
    if (T < 1.6 || !st.lain) { st.y = ground(a.x, a.z); const h = 0.5 * s * (S.foreZ - S.hindZ); st.pitch = Math.atan2(ground(a.x - Math.sin(a.hdg) * h, a.z - Math.cos(a.hdg) * h) - ground(a.x + Math.sin(a.hdg) * h, a.z + Math.cos(a.hdg) * h), 2 * h); st.lain = T >= 1.6; }
    a.y = st.y;
    // down: falling, a small bounce as the flank lands
    const k = clamp(T / 0.62, 0, 1), down = k * k, over = ss(0.12, 0.95, T / 0.68), bump = T > 0.62 ? Math.exp(-(T - 0.62) * 9) * Math.abs(Math.sin((T - 0.62) * 13)) * 0.12 : 0;
    const limp = ss(0, 0.5, T), kick = T > 0.7 && T < 1.5 ? Math.sin((T - 0.7) * 16) * Math.exp(-(T - 0.7) * 3.4) * 0.22 : 0;
    a.lie = { roll: side * (Math.PI / 2) * over, y: mix(own.mid, own.side * 1.08, down) + bump * own.mid, x: -side * own.mid * 0.32 * over, pitch: st.pitch, mid: own.mid };
    const lean = -side; // (the way down is toward its other side)
    for (const n of order) {
      const base = n.replace(/_[LR]$/, ''), c = n.endsWith('_L') ? 1 : n.endsWith('_R') ? -1 : 0, kk = /neck|head|jaw|ear/.test(n) ? ss(0.12, 0.85, T) : limp;
      let x = loose[base] ?? loose[n] ?? 0, y = 0, z = 0;
      if (c && /thigh|arm$/.test(base)) { const upper = c === side ? 1 : 0; z = upper ? lean * -0.12 : 0; z = (upper ? 0.16 : 0.02) * lean; x += (upper ? 0.12 : -0.1) + kick * (upper ? 1 : 0.4); }
      if (/shin|fore/.test(base)) x += kick * 0.6;
      if (base === 'neck' || base === 'neck2') { y = lean * own.droop * 0.55; z = lean * own.droop * -0.35; } if (base === 'head') { y = lean * own.droop * 0.25; z = lean * -0.12; }
      if (n === 'hips') { q1.copy(st.snap[n]).slerp(setE(q2, 0), limp); put(n, q1, v1.copy(st.snapP).lerp(S.hips, limp)); continue; }
      q1.copy(st.snap[n]).slerp(setE(q2, x, y, z), kk); if (n === 'belly') bones.belly.scale.setScalar(1);
      put(n, q1);
    }
    write();
  }

  const one = new THREE.Vector3(1, 1, 1);
  function write() { for (const n of order) { const b = bones[n], m = model[n]; b.matrixWorld.compose(m.p, m.q, b.scale); } }
  /** back to how it was made (a body used again) */
  function reset() { st.placed = false; st.snap = null; st.lain = false; st.phase = Math.random(); st.puff = 0; st.sit = 0; st.air = 0; st.flying = false; st.sag = 0; st.under = null; for (const k in st) if (st[k] && typeof st[k] === 'object' && 'v' in st[k] && 'x' in st[k]) st[k].x = st[k].v = 0; for (const n of order) { bones[n].position.copy(rest[n]); bones[n].quaternion.identity(); bones[n].scale.copy(one); } }
  return { update, reset, reground, feet, state: st, shape: S, model };
}
