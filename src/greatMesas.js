// The great mesas (거대 메사 지대): past the burning ring, out in the desert that lies round it (35–40 km from the
// plazas), four stretches of mesa country some four kilometres across, as in the canyonlands of the American West:
// flat-topped tablelands 120–180 m high standing in a wide valley floor, their walls in two or three sheer tiers with a
// bench between, a skirt of fallen rock at the foot, broken edges, alcoves and gullies; a few lone buttes where a
// tableland has worn away to a stump (broad, flat-topped: no thin pillars or rock towers); and a river winding through
// the valley floor in its own inner gorge.
//
//   MESA_FIELDS        where they are: { x, z, R, a } (R: the radius the mesas reach; the valley floor runs a little past)
//   greatMesaAt(x, z, h, out)  the ground there: out.k (0..1 how much of a field), out.h (the ground, given h as the land
//                      had it), out.rise (m the mesa stands over the valley floor: for the rock's beds), out.river
//                      (0..1 the river's bed), out.top (0..1 up on a flat top)
//
// Pure functions of (x, z), the same for everyone (world.js sample asks). No three.js here.
import { vnoise, fbm, sstep, mix } from './noise.js';

export const MESA_R = 37800; // m from the middle of the plazas: the middle of the desert past the ring
const FIELD_R = 2100; // m: the mesas reach this far from a field's middle; the floor fades back into the desert by 2500
const ANGLES = [0.42, 2.03, 3.71, 5.18]; // (four of them, unevenly round: whichever way one crosses the ring, one is not far)
export const MESA_FIELDS = ANGLES.map((a) => ({ a, x: Math.sin(a) * MESA_R, z: Math.cos(a) * MESA_R, R: FIELD_R }));
const OUT = FIELD_R + 400;

const GM = { k: 0, h: 0, rise: 0, river: 0, top: 0 };
/** the field (x, z) is in, or null */
export function mesaFieldAt(x, z) {
  const r2 = x * x + z * z;
  if (r2 < (MESA_R - OUT) ** 2 || r2 > (MESA_R + OUT) ** 2) return null;
  for (const f of MESA_FIELDS) if (Math.abs(x - f.x) < OUT && Math.abs(z - f.z) < OUT) return f;
  return null;
}
/** the ground of the mesa country at (x, z), the land there having been h */
export function greatMesaAt(x, z, h, out = GM) {
  out.k = 0; out.h = h; out.rise = 0; out.river = 0; out.top = 0;
  const f = mesaFieldAt(x, z);
  if (!f) return out;
  const dx = x - f.x, dz = z - f.z;
  // the field's edge wanders, so it is never a circle on the map
  const d = Math.hypot(dx, dz) + vnoise(x * 0.0012 + f.a * 9, z * 0.0012 - 4) * 260;
  const k = 1 - sstep(FIELD_R - 200, OUT, d);
  if (k <= 0) return out;
  out.k = k;
  // the valley floor: broad and level (the dunes die away into it), gently rolling, falling a little toward the river
  const floor = 16 + fbm(x * 0.0016 + 7, z * 0.0016 - 3, 2) * 5 + vnoise(x * 0.011, z * 0.011) * 0.8;
  // the tablelands: where a slow, warped noise runs high, and by how many metres in from its edge a place is (the noise
  // over its slope there: so a wall is as sheer where the noise rises slowly as where it rises fast, never a long ramp)
  const inner = 1 - sstep(FIELD_R - 900, FIELD_R, d); // (no mesa hard against the field's edge: they stand in the valley)
  const mS = (px, pz) => {
    const wx = px + vnoise(px * 0.0021 - 5, pz * 0.0021 + 2) * 180, wz = pz + vnoise(px * 0.0021 + 8, pz * 0.0021 - 6) * 180;
    return (vnoise(wx * 0.0015 + f.a * 3.7, wz * 0.0015 - f.a) * 0.5 + vnoise(wx * 0.003 - 9, wz * 0.003 + f.a) * 0.1) * 0.9;
  };
  const m0 = mS(x, z), gx = (mS(x + 3, z) - m0) / 3, gz = (mS(x, z + 3) - m0) / 3, grad = Math.max(Math.hypot(gx, gz), 0.0005); // (not less: by a low swell of the noise, barely over the level, a small top would stand full height, a pillar)
  const lvl = m0 + 0.03 * inner - 0.15 * (1 - inner) - 0.052;
  // its edge broken, inward only: alcoves and gullies cut back into it, never a piece standing out on its own (no pillars)
  const ragged = Math.abs(vnoise(x * 0.011 + 3, z * 0.011)) * 22 + Math.abs(vnoise(x * 0.045 - 7, z * 0.045 + 1)) * 6;
  const em = Math.max(-200, Math.min(400, lvl / grad)) - ragged; // m in from the foot of its wall (< 0: out on the valley floor)
  // its height: each tableland its own, 120–180 m
  const H = 120 + 60 * (vnoise(x * 0.0006 + f.a, z * 0.0006 - 11) * 0.5 + 0.5);
  // the wall: a skirt of fallen rock, a sheer lower cliff, a bench, a sheer upper cliff, a low caprock step on top. The
  // bench is not the same everywhere: here a broad ledge, there hardly any, where the two cliffs run into one
  const benchW = 0.5 + 0.5 * vnoise(x * 0.004 - 2, z * 0.004 + 5), b1 = 12 + 34 * benchW;
  const talus = sstep(-26, 4, em), lower = sstep(4, 8, em), bench = sstep(8, b1, em), upper = sstep(b1, b1 + 4, em), cap = sstep(b1 + 20, b1 + 22, em);
  let rise = H * (talus * 0.14 + lower * (0.4 - 0.12 * benchW) + bench * 0.04 + upper * (0.32 + 0.12 * benchW) + cap * 0.1);
  // the tops: slickrock, a little uneven, worn into shallow hollows; boulders and rubble along the foot
  const onTop = sstep(b1 + 24, b1 + 40, em);
  rise += (vnoise(x * 0.03 + 1, z * 0.03 - 2) * 1.2 + vnoise(x * 0.09, z * 0.09) * 0.35) * onTop;
  rise += Math.max(0, vnoise(x * 0.12 + 4, z * 0.12 - 9) - 0.25) * 3 * talus * (1 - lower);
  rise *= sstep(0, 0.35, k); // (the field's own edge: low ground)
  // the river: one, winding through the valley floor, never through a mesa; in a narrow inner gorge of its own
  const rv = Math.abs(vnoise(x * 0.0009 + f.a * 5, z * 0.0009 - f.a * 2) + vnoise(x * 0.004 - 1, z * 0.004 + 3) * 0.06);
  const river = (1 - sstep(0.012, 0.03, rv)) * (1 - talus) * sstep(0.3, 0.7, k);
  const gorge = (1 - sstep(0.022, 0.05, rv)) * (1 - talus) * sstep(0.3, 0.7, k); // (its banks: a step down to the water)
  let g = floor - gorge * 9;
  g = mix(g, -2.6, river);
  out.h = mix(h, g + rise, k);
  out.rise = rise * k;
  out.river = river * k;
  out.top = onTop * k; // (up on the flat top, off its rim)
  return out;
}
/** 0..1: in among the great mesas, where the view is the thing (the haze stands back, as round the great falls:
 *  sky.js setVista), fading out over `fade` m past the valley floor's edge */
export function mesaVista(x, z, fade = 500) {
  let best = 0;
  for (const f of MESA_FIELDS) {
    const d = Math.hypot(x - f.x, z - f.z);
    if (d < OUT + fade) best = Math.max(best, 1 - sstep(OUT - 200, OUT + fade, d));
  }
  return best;
}
