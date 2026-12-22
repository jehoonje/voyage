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
export const DRY_S = 13; // s: how fast wet sand dries back (the time it takes to lose two thirds of its darkness)

/** GLSL shared by the water and the sand. Uniforms: uSurfT (s, the shared clock), uSurfA (the sea's state: ~0.75
 *  calm, ~1.5 a storm), tMask / uMask (the sea mask round the eye) */
export const SURF_GLSL = /* glsl */ `
uniform float uSurfT, uSurfA;
uniform sampler2D tMask; uniform vec4 uMask;
float sf_h(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float sf_n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(sf_h(i), sf_h(i + vec2(1., 0.)), f.x), mix(sf_h(i + vec2(0., 1.)), sf_h(i + 1.), f.x), f.y); }
// the sea mask here: r how open, g how near the shore of the sea, b how deep (/8 m); nothing outside it
vec4 seaMask(vec2 xz){
  vec2 m = (xz - uMask.xy) / uMask.z;
  if (m.x < 0. || m.y < 0. || m.x > 1. || m.y > 1.) return vec4(0.);
  return texture2D(tMask, m);
}
// which wave it is at p, in cycles: the fronts reach the shore a little earlier or later along it, bending slowly
float surfCycle(vec2 p){ return uSurfT / ${SURF_T}. + sf_n(p * .011) * 2.4 + sf_n(p * .0031 + 7.) * 3.; }
// how far up the beach wave k runs (m above the sea's level): sets, with a bigger one every few
float surfR(float k, vec2 p){
  float big = smoothstep(.62, 1., sin(k * 2.1 + 1.) * .5 + .5);
  return (.24 + .28 * sf_n(p * .025 + vec2(k * 1.7, -k * .9)) + .32 * big) * uSurfA;
}
// the sheet's height through a cycle (0..1): a quick rush up, then the slower slide back
float runUp(float ph){ return ph < ${UP} ? 1. - pow(1. - ph / ${UP}, 2.) : 1. - pow((ph - ${UP}) / ${1 - UP}, 1.4); }
// the wave in the shallows at p, depth d (m): the crest reaches the shore as its wave's run-up begins. e: how far
// behind the crest p is, in cycles (0 at the crest, growing seaward... it has passed); returns the crest's height there
float shoalWave(vec2 p, float d, out float e){
  float c = fract(surfCycle(p) + 1.7 * sqrt(max(d, 0.)) / ${SURF_T}.);
  e = c;
  float lift = .1 + .16 * min(1.6, pow(max(d, .3), -.25)); // heaping up as it comes in
  float breakK = smoothstep(.15, .9 * uSurfA, d); // (broken: the bore runs on lower)
  float out_ = 1. - smoothstep(4., 8., d); // (out deep it is just swell)
  float crest = exp(-pow((c > .5 ? c - 1. : c) * 7.5, 2.)) - .18;
  return crest * lift * uSurfA * mix(.45, 1., breakK) * out_;
}
`;

/** JS mirror of the GLSL, for the checks (tools/surf-test.mjs) */
export function runUp(ph) { return ph < UP ? 1 - (1 - ph / UP) ** 2 : 1 - ((ph - UP) / (1 - UP)) ** 1.4; }
/** when, in a cycle, the backwash leaves sand at height q (0..1 of the wave's run-up) */
export const leaves = (q) => UP + (1 - UP) * (1 - Math.max(0, q)) ** (1 / 1.4);
