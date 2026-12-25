// How one sits on a piece of furniture (앉는 자세): where on it, and how the body is held, worked out from the piece's
// own measures and the body's own height, so that the hips rest on the seat and the legs go over its front edge and not
// through it. Shared by whoever is drawn sitting: you (cabin.js) and the players about you (net.js, by way of main.js).
//
// A figure's thigh is 0.26 m long and its hips stand 0.55 to 0.57 m up, so on a chair made for a grown person the feet
// hang clear of the floor; on a deep seat one sits toward its front. A pose's drop and back are in the units the poses
// were made in, not metres: fit (a figure's own: character.js) = { hip, unit, skirt } turns one into the other.

export const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };
/** what comes off the back when one sits down (character.js hideParts): it would stand through the chair's back */
export const BAG_PARTS = ['pack', 'straps', 'vest', 'sling', 'slingStrap'];
const BODY = { hip: 0.567, unit: 0.61, skirt: false };
/** m: how far the hip joints ride over a seat: the thighs' and the trousers' own thickness (a soft seat gives a little) */
const RIDE = 0.092, SOFT = 0.012, THIGH = 0.25, CALF = 0.082;
/** the shins' angle before the vertical: hanging from a plain chair; let out before one on a soft one */
const SHIN = 0.32, SHIN_COZY = 0.6;

/** how high the seat is for the one on it, and where its hips go on the piece's own z (front: the seat's front edge) */
const shinOf = (c) => c.shin ?? (c.cozy ? SHIN_COZY : SHIN);
const hipZ = (c) => { const a = shinOf(c); return c.front - THIGH + CALF / Math.cos(a) - RIDE * Math.tan(a); };

/** the places on a piece, side by side: [{ x, z }] on its own x and z (its front toward +z), the hips over them */
export function seatSpots(c) {
  const n = c.seats || 1, w = c.span || c.w, z = c.use === 'floorSit' ? c.inset || 0 : hipZ(c), out = [];
  for (let k = 0; k < n; k++) out.push({ x: n > 1 ? (k - (n - 1) / 2) * (w / n) : 0, z });
  return out;
}

/** sitting on a chair, a bench, a sofa: the thighs along the seat, the shins over its edge, the hands on the lap */
function chair(c, fit) {
  const a = shinOf(c), cozy = !!c.cozy;
  return { ...STAND, drop: (c.seat + RIDE - (cozy ? SOFT : 0) + (fit.skirt ? 0.018 : 0) - fit.hip) / fit.unit, lean: cozy ? -0.27 : -0.07,
    legL: -1.55, legR: -1.51, kneeL: 1.55 - a, kneeR: 1.51 - a - 0.09, toeL: 0.12, toeR: 0.2,
    armLX: -0.12, armRX: -0.08, armLZ: 0.02, armRZ: -0.02, armLY: 0.42, armRY: -0.42, elbowL: -0.98, elbowR: -1.0, headX: cozy ? 0.1 : 0.04 };
}
/** cross-legged on a cushion on the floor (the cushion's own height is in where one is put, spotsOf); in a skirt the legs
 *  side by side, out before one */
function floor(c, fit) {
  if (fit.skirt) return { ...STAND, drop: (0.11 - fit.hip) / fit.unit, lean: -0.05, legL: -1.6, legR: -1.56, kneeL: 0.14, kneeR: 0.08, toeL: -0.85, toeR: -0.9,
    armLX: -0.35, armRX: -0.35, armLZ: -0.02, armRZ: 0.02, armLY: 0.3, armRY: -0.3, elbowL: -0.62, elbowR: -0.62, headX: 0.02 };
  return { ...STAND, drop: (0.096 - fit.hip) / fit.unit, lean: 0.02,
    legL: -3.17, legLY: -0.74, legLZ: -1.56, kneeL: 2.27, toeL: -0.2, legR: -3.13, legRY: 0.8, legRZ: 1.53, kneeR: 1.97, toeR: -0.4,
    armLX: -0.42, armRX: -0.42, armLZ: -0.12, armRZ: 0.12, armLY: 0.2, armRY: -0.2, elbowL: -0.62, elbowR: -0.62, headX: 0.02 };
}
/** the pose on a piece (c: its line in cabin.js CATALOG) for a body of this fit */
export const seatPose = (c, fit = BODY) => (c.use === 'floorSit' ? floor(c, fit) : chair(c, fit));

/* ---------- getting onto it ---------- */
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const blend = (a, b, k) => { const o = {}; for (const c in b) o[c] = (a[c] || 0) + (b[c] - (a[c] || 0)) * k; return o; };
const LAG = 0.1; // s: the body comes into a pose this much after it is asked for (character.js eases it), so the place waits for it
export const SIT_TIME = 0.75, WALK = 2.3; // s from standing before it to seated; m/s on the few steps there
/** where one stands before a chair with one's back to it, before sitting down: so far ahead of the seated hips */
export const stepOff = (c) => (c.use === 'floorSit' ? 0 : c.front + 0.19 - hipZ(c));

/** t seconds into sitting down: { k: how far of the way from standing there back to the seat, pose }.
 *  Off the toes and up a little, the knees coming up first, then back and down onto it: nothing goes through its edge */
export function sitDown(c, t, fit = BODY) {
  const to = seatPose(c, fit), u = t / SIT_TIME;
  if (c.use === 'floorSit') return { k: 1, pose: blend(STAND, to, ease(u)) };
  const legs = ease(u / 0.55), down = ease((u - 0.3) / 0.7), pose = blend(STAND, to, legs);
  const up = Math.max(0, c.seat + 0.2 - fit.hip) * 0.9 + 0.03; // (the higher the seat, the more of a hop)
  pose.drop = to.drop * down + (Math.sin(Math.PI * Math.min(1, u / 0.95)) * up) / fit.unit;
  pose.lean = to.lean * down + 0.16 * Math.sin(Math.PI * Math.min(1, u)); pose.headX = (to.headX || 0) * down;
  return { k: ease((t - LAG - 0.12 * SIT_TIME) / (SIT_TIME * 0.75)), pose };
}

/** the few steps there: the points to walk by, on the piece's own x and z, from (x, z) to where one sits down from;
 *  from behind or beside it, round its corner and not through its back. ok(x, z): the point lies in the room */
export function wayTo(c, x, z, spot, ok = () => true) {
  const at = { x: spot.x, z: spot.z + stepOff(c) }, out = [];
  if (c.use !== 'floorSit' && z < c.front + 0.1) {
    const w = c.w / 2 + 0.26, f = Math.max(c.d / 2, c.front) + 0.16;
    let s = x < 0 ? -1 : 1; if (!ok(s * w, f) || (Math.abs(x) < w && !ok(s * w, z))) s = ok(-s * w, f) ? -s : s;
    if (x * s < w - 0.05) out.push({ x: s * w, z }); // (out from behind it first)
    out.push({ x: s * w, z: f });
  }
  out.push(at); return out;
}
/** a step's swing, d metres along the way */
export function stepping(d) {
  const a = Math.sin(d * 7.5), b = Math.cos(d * 7.5);
  return { ...STAND, legL: 0.5 * a, legR: -0.5 * a, kneeL: 0.1 + 0.7 * Math.max(0, -b), kneeR: 0.1 + 0.7 * Math.max(0, b), armLX: -0.3 * a, armRX: 0.3 * a, lean: 0.05 };
}
