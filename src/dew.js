// Morning dew and hoarfrost (아침 이슬과 서리): on a clear, still night the ground and the grass give their warmth up
// to the cold sky (nothing overhead to give it back: a cloud blanket keeps the ground warm, so cloudy nights stay dry)
// and cool below the dew point of the air on them, which leaves its water behind as beads on every blade, most of all
// by the end of the night. Where it is cold enough the beads freeze as they form: white rime on the grass and the
// ground. Then the sun comes up and, in this world, the dew doesn't simply dry: it rises, the whole morning's dew
// lifting off the meadows into the sky lenses (lens.js DEW), and the grass is dry again by the time the lenses have
// drunk it. Up close the beads glint, each a tiny ball lens throwing the sun back; and on dewy grass the light
// thrown straight back makes a bright glow round the shadow of your own head (the heiligenschein, "holy light").
// No three.js here: main.js puts these into ATMOS.dew / ATMOS.frost, which the grass and terrain shaders read.
import { sstep } from './noise.js';
import { DEW } from './lens.js';

/** 0..1 through the shared day t: how much dew the night has laid down (none by day; it builds through the night,
 *  most at first light, and is gone as the lenses finish drawing it up) */
export function dewCurve(t) {
  if (t > 0.6) return 0.85 * sstep(0.78, 1, t);
  return (0.85 + 0.15 * sstep(0, DEW[1], t)) * (1 - sstep(DEW[1], DEW[3], t));
}

/** 0..1: the dew on the grass now, at time t, under cloud cover (0..1) and rain (0..1 falling now) */
export function dewAmount(t, cover = 0, rain = 0) {
  const clear = 1 - sstep(0.45, 0.85, cover); // a cloud blanket keeps the ground from cooling
  return dewCurve(t) * clear * (1 - sstep(0.05, 0.3, rain));
}

/** 0..1: how much of it has frozen to rime, from how cold the land is (main.js bio: cold and snow, 0..1 each) */
export const frostOf = (cold = 0, snow = 0) => sstep(0.25, 0.75, cold + snow);

/** the shader lines: a bead of dew glinting and, on dewy grass, the glow round your shadow's head. In: world
 *  position wp, the way to the sun sunD, its colour, the amount of dew; out: light to add */
export const DEW_HEAD = /* glsl */ `
uniform float uDew, uFrost;
float dw_h(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
vec3 dewLight(vec3 wp, vec3 sunD, vec3 sunCol, float lit){
  if (uDew < .01) return vec3(0.);
  vec3 toP = normalize(wp - cameraPosition);
  float far = 1. - smoothstep(18., 45., distance(wp, cameraPosition));
  // beads: a few in every few centimetres, each a ball showing a pinpoint sun from where you stand
  // (counted round and round, every 18 m: some km from the middle of the world the counts grew too big for the sum above,
  //  which then went by the height alone, and whole level layers of beads lit up as pale lines across the grass: jehoon, Dec 30)
  vec3 cell = mod(floor(wp * 28.), 512.);
  float h = dw_h(cell);
  float bead = step(1. - .05 * uDew, h);
  vec3 n = normalize(vec3(dw_h(cell + 1.7), dw_h(cell + 3.1), dw_h(cell + 5.3)) - .5 + vec3(0., .35, 0.));
  float spec = pow(max(dot(n, normalize(sunD - toP)), 0.), 60.);
  vec3 c = sunCol * bead * spec * 6. * far * lit;
  // the heiligenschein: light thrown straight back round the point opposite the sun (your own shadow's head)
  float anti = dot(toP, -sunD);
  c += sunCol * smoothstep(.975, .9993, anti) * .35 * lit * (1. - uFrost * .6);
  return c * uDew;
}`;
