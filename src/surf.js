// The surf (파도와 백사장): the swell comes in toward the beach, slows and heaps up in the shallows (a wave in shallow
// water goes as fast as √(g·depth), so its crest lines bend round to the shore and crowd together), breaks once the
// water is not much deeper than the wave is high, and runs on as a white bore. At the waterline it rushes up the
// sand as a thin sheet — quick, slowing, a lace of foam at its edge — stops, and slides back down more slowly,
// leaving the sand dark and shining behind it. Then the sand dries: lighter again, from the top down, over the next
// half-minute, unless the next wave reaches it first. The waves come in sets: every few, a bigger one runs higher up
// the beach, and leaves a dark band that takes a while to fade.
//
// One clock for all of it, from the shared time, so the wave you see break in the shallows is the one that then runs
// up the sand: ocean.js lifts and whitens the water with it, terrainMaterial.js wets the sand and lays the sheet and
// its foam over it. The sea mask (ocean.js) says where the sea is near (g: the shore, b: how deep).

export const SURF_T = 9; // s between waves at the shore
export const UP = 0.28; // of each cycle: the uprush (then the slower backwash)
export const SURF_FAR = [80, 105]; // m from the eye: the surf fades out here (the fine depth map, ocean.js, reaches ~110 m)
export const SURF_T2 = 4.3; // s between the little waves that wash in between the big ones
export const SURF_HOLD = 3; // s the sand stays soaked after the water leaves, while the foam left on it melts; then it dries
export const DRY_S = 13; // s: how fast wet sand dries back (the time it takes to lose two thirds of its darkness)

/** GLSL shared by the water and the sand. Uniforms: uSurfT (s, the shared clock), uSurfA (the sea's state: ~0.75
 *  calm, ~1.5 a storm), tSea / uSea (the fine depth map round the eye, ocean.js: metres below the sea's level, so the
 *  beach beside it is negative; −2 for all else, and outside it) */
export const SURF_GLSL = /* glsl */ `
uniform float uSurfT, uSurfA;
uniform sampler2D tSea; uniform vec4 uSea;
uniform sampler2D tFoam; // (the foam's own pattern: tools/foam-texture.py)
float sf_h(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float sf_n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(sf_h(i), sf_h(i + vec2(1., 0.)), f.x), mix(sf_h(i + vec2(0., 1.)), sf_h(i + 1.), f.x), f.y); }
// how deep the sea is at xz (m; the beach beside it below 0; −2 far inland or out of the map), smooth across texels,
// and how long a wave takes from there to the shore (s; seaMap.js travelTime)
vec2 seaDT(vec2 xz){
  vec2 m = (xz - uSea.xy) / uSea.z;
  if (m.x < .01 || m.y < .01 || m.x > .99 || m.y > .99) return vec2(-2., 0.);
  return texture2D(tSea, m).rg;
}
float seaD(vec2 xz){ return seaDT(xz).x; }
// how much surf there is at xz (0..1: none up a river, easing out over the river mouth)
float seaW(vec2 xz){
  vec2 m = (xz - uSea.xy) / uSea.z;
  if (m.x < .01 || m.y < .01 || m.x > .99 || m.y > .99) return 0.;
  return texture2D(tSea, m).b;
}
// the depth as the eye takes in the water's colour: averaged over a few metres round xz, so where a sand flat drops
// off into deep water the blue comes in over metres, not at a line (the water between scatters the light sideways)
float seaDSoft(vec2 xz){
  float c = seaD(xz);
  if (c < -1.9) return c;
  float s = c * 2.;
  s += max(seaD(xz + vec2(3.5, 1.2)), c - 1.) + max(seaD(xz + vec2(-1.2, 3.5)), c - 1.);
  s += max(seaD(xz + vec2(-3.5, -1.2)), c - 1.) + max(seaD(xz + vec2(1.2, -3.5)), c - 1.);
  s += max(seaD(xz + vec2(6.5, -4.)), c - 2.) + max(seaD(xz + vec2(-6.5, 4.)), c - 2.);
  return s / 8.;
}
// The froth at p: the foam picture (r lace, g small bubbles, b thick patches) read at two scales drifting apart, so it
// never shows a repeat; amount 0..1 how much foam is there. Thin foam is only its lace and a few bubbles, torn open
// where the froth is thin; thick foam fills in. Returns 0..1 how white it is.
// The picture is never read straight: a broad, slow read of its soft patches bends the fine one, so its bubble walls
// never line up into a regular net, and a second fine read at another scale tears the lace open in patches; thin
// foam is only a faint, broken lace, and it all fades in from nothing as the amount grows (no edge to it).
float froth(vec2 p, float amount){
  if (amount < .003) return 0.;
  vec3 big = texture2D(tFoam, p * .043 + vec2(uSurfT * .004, -uSurfT * .003)).rgb;
  vec2 w = (vec2(big.b, texture2D(tFoam, p * .031 + vec2(.61, .29) - vec2(uSurfT * .003, uSurfT * .002)).b) - .5) * 1.4; // (bent by the smooth patches only: no streaks)
  vec3 a = texture2D(tFoam, p * .23 + w + vec2(uSurfT * .013, uSurfT * .007)).rgb;
  vec3 b = texture2D(tFoam, p * .37 - w * .7 + .37 - vec2(uSurfT * .009, -uSurfT * .006)).rgb;
  float lace = a.r * smoothstep(.25, .75, b.b + amount * .35);
  float bub = a.g * smoothstep(.3, .8, big.b + amount * .3) * .7;
  float body = smoothstep(.2, .85, big.b * .5 + amount * .8);
  float f = max(lace, bub) * body * (.3 + .7 * amount) + big.b * amount * amount * .65;
  return clamp(f * smoothstep(0., .3, amount), 0., 1.);
}
// which wave it is at p, in cycles: the fronts reach the shore a little earlier or later along it, bending slowly,
// and wobbling a little over a few metres, so a wave's edge comes up the sand ragged rather than as one straight line
float surfCycle(vec2 p){ return uSurfT / ${SURF_T}. + sf_n(p * .011) * 2.4 + sf_n(p * .0031 + 7.) * 3. + (sf_n(p * .06 + 3.) - .5) * .22 + (sf_n(p * .21 - 8.) - .5) * .07; }
// how far up the beach wave k runs (m above the sea's level): sets, with a bigger one every few; and along the beach
// each wave runs up unevenly, in its own way — long tongues of water here, falling short there, a few metres apart,
// different every wave — so the water's edge is never the same line twice
float surfR(float k, vec2 p){
  float big = smoothstep(.62, 1., sin(k * 2.1 + 1.) * .5 + .5);
  float lobes = (sf_n(p * .085 + vec2(k * 3.1, -k * 2.3)) - .5) * .95 + (sf_n(p * .24 + vec2(-k * 5.7, k * 4.1)) - .5) * .45 + (sf_n(p * .62 + vec2(k * 7.3, -k * 3.7)) - .5) * .16;
  return max(.06, (.24 + .28 * sf_n(p * .025 + vec2(k * 1.7, -k * .9)) + .32 * big) * (1. + lobes)) * uSurfA;
}
// the little waves between the big ones: a smaller swash on its own beat, running up a short way, so the edge of the
// water is always moving a little even between the waves
float surfR2(float k, vec2 p){ return (.07 + .1 * sf_n(p * .11 + vec2(k * 2.9, k * 1.3))) * uSurfA; }
float surfCycle2(vec2 p){ return uSurfT / ${SURF_T2.toFixed(2)} + sf_n(p * .018 + 11.) * 3.1 + (sf_n(p * .07 - 5.) - .5) * .2; }
// the sheet's height through a cycle (0..1): a quick rush up, then the slower slide back
float runUp(float ph){ return ph < ${UP} ? 1. - pow(1. - ph / ${UP}, 2.) : 1. - pow((ph - ${UP}) / ${(1 - UP).toFixed(2)}, 1.4); }
// The wave in the shallows at p, depth d (m), t s from the shore (seaMap.js travelTime: so the crests always run in
// and follow the coast, never a sandbar lifting all at once). Out at sea it is a low swell; coming in it slows (the
// crests crowd together), heaps up and steepens at the front, breaks where the water is about as deep as it is high, then
// runs on lower as a bore and reaches the waterline just as its run-up begins. e: the crest's phase at p (0 at the
// crest, small just behind it, near 1 just in front); returns the water's lift there (m)
float shoalWave(vec2 p, float d, float t, out float e){
  float dd = max(d, 0.);
  float c = fract(surfCycle(p) + t / ${SURF_T}.);
  e = c;
  float x = c > .5 ? c - 1. : c; // (−: still to come, +: gone by)
  float steep = 1. - smoothstep(1.2, 5., dd); // fronts steepen as it shoals
  float front = exp(-pow(x * mix(4., 10., steep), 2.)), back = exp(-pow(x * mix(4., 3.2, steep), 2.));
  float crest = (x < 0. ? front : back) - mix(exp(-pow(.5 * mix(4., 10., steep), 2.)), exp(-pow(.5 * mix(4., 3.2, steep), 2.)), smoothstep(-.5, .5, x)) - .2; // (the trough level eased from one side to the other: no step where one wave hands over to the next)
  float hgt = (.16 + .3 * (1. - smoothstep(1., 7., dd))) * uSurfA; // growing as it comes in
  float broken = smoothstep(.1, .85 * uSurfA, dd); // (broken: the bore runs on lower)
  float fromSea = 1. - smoothstep(7., 11., dd); // (out past here the open swell carries it)
  return crest * hgt * mix(.4, 1., broken) * fromSea * smoothstep(-.05, .25, d) * seaW(p);
}
`;

/** JS mirror of the GLSL, for the checks (tools/surf-test.mjs) */
export function runUp(ph) { return ph < UP ? 1 - (1 - ph / UP) ** 2 : 1 - ((ph - UP) / (1 - UP)) ** 1.4; }
/** when, in a cycle, the uprush first reaches sand at height q (0..1 of the wave's run-up) */
export const arrives = (q) => UP * (1 - Math.sqrt(1 - Math.max(0, q)));
/** when, in a cycle, the backwash leaves sand at height q (0..1 of the wave's run-up) */
export const leaves = (q) => UP + (1 - UP) * (1 - Math.max(0, q)) ** (1 / 1.4);
