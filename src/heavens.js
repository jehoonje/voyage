// The planet's ring (고리), and the hour of echoes.
//
// The world has a ring, as Saturn has: a disc of ice and dust round its equator, very wide and thinner than a hill is
// tall. The old people said it listens: what is said and done down here is pressed into it as grooves, the way a
// record is cut, and when the sun lies low and its light grazes the grooves, the ring plays them back. That is what
// an echo is, here. (The story in full: saga.js. What comes back: echoes.js, whales.js, echoCall.js.)
//
// Everything about it is worked out as it would really look, from the ground of a round planet:
//
//   where    the eye stands on a sphere of radius 1 at latitude φ; a line of sight meets the plane of the equator at
//            one point, and how far that is from the planet's middle says which groove is seen (RING_IN … RING_OUT).
//            So the arc keeps its place in the sky all day and night, low in the south, as a real ring would.
//   far      the land lies flat but the sky does not: walking north the arc sinks toward the horizon, walking south
//            it climbs, till near the equator it stands edge-on, a bright thread straight overhead. The sky is the
//            one thing that tells how far you have come (about a degree in 1.5 km).
//   night    the planet's own shadow falls across the ring: at dusk it stands in the east, at midnight due south, at
//            dawn in the west. A clock for anyone who looks up. Its edge is red, as the moon is in an eclipse: the
//            light of every sunset round the planet's rim, bent into the shadow.
//
// No three.js here (the tests read it bare); the same sums again in GLSL for the sky (sky.js), its mirrors and the sea.

export const RING_IN = 1.36, RING_OUT = 2.36; // in planet radii
const DEG = Math.PI / 180;
const LAT0 = 28, LAT_SWING = 22, LAT_M = 1 / 33000; // degrees at the plazas; the most it swings either way; per metre
const DECL = 7 * DEG; // the sun stands this far off the ring's plane, so its light grazes the grooves

/** the latitude (radians) you stand at, z metres south of the start (it swings back again: the land has no end) */
export const latitude = (z) => (LAT0 + LAT_SWING * Math.sin(-z * LAT_M)) * DEG;

/** the planet's axis as seen from latitude φ (toward the north, −z, and up) */
export const axisAt = (phi) => [0, Math.sin(phi), -Math.cos(phi)];

/** where the sun really is round the planet at time t (0 = midnight, .5 = noon), above or below the horizon */
export function sunRound(t, phi) {
  const H = (t - 0.5) * Math.PI * 2, c = Math.cos(DECL), s = Math.sin(DECL), n = axisAt(phi);
  // noon stands over the meridian (the equator's own direction there is up and south); before it, in the east (+x)
  return [-Math.sin(H) * c, Math.cos(phi) * Math.cos(H) * c + n[1] * s, Math.sin(phi) * Math.cos(H) * c + n[2] * s];
}

/** the ring along a line of sight d (unit): { r: planet radii out, 0 where there is none; lit: 0..1 sun on it there } */
export function ringAt(d, phi, sun) {
  const n = axisAt(phi), dn = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
  if (dn > -1e-4 || d[1] < -0.02) return { r: 0, lit: 0 };
  const t = -n[1] / dn, p = [d[0] * t, 1 + d[1] * t, d[2] * t], r = Math.hypot(p[0], p[1], p[2]);
  if (r < RING_IN || r > RING_OUT) return { r: 0, lit: 0 };
  const along = p[0] * sun[0] + p[1] * sun[1] + p[2] * sun[2];
  const off = Math.hypot(p[0] - sun[0] * along, p[1] - sun[1] * along, p[2] - sun[2] * along);
  const lit = along > 0 ? 1 : Math.min(1, Math.max(0, (off - 0.985) / 0.05));
  return { r, lit };
}

/** how high (degrees) the ring's outer edge stands, due south, at latitude φ */
export const ringHeight = (phi) => Math.atan2(RING_OUT * Math.cos(phi) - 1, RING_OUT * Math.sin(phi)) / DEG;

const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The hour of echoes, 0..1: full while the sun lies along the ring just after it sets and just before it rises
 *  (about two real minutes each), a murmur through the night between, none by day. t: the world's time of day */
export function echoHour(t) {
  const u = ((t % 1) + 1) % 1;
  const eve = sstep(0.765, 0.8, u) * (1 - sstep(0.89, 0.93, u));
  const morn = sstep(0.09, 0.12, u) * (1 - sstep(0.2, 0.232, u));
  const night = 0.3 * (u > 0.5 ? sstep(0.8, 0.86, u) : 1 - sstep(0.16, 0.225, u));
  return Math.max(eve, morn, night);
}

/** The ring in the sky, as a function of the direction looked in. Uniforms: uRing (x: sin φ, y: cos φ, z: how much of
 *  it shows, w: how hard it is playing, echoHour), uSunP (sunRound). Needs h21 (sky.js NOISE). */
export const RING_GLSL = /* glsl */ `
uniform vec4 uRing; uniform vec3 uSunP;
float ringN(float x){ float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h21(vec2(i, 3.7)), h21(vec2(i + 1., 3.7)), f); }
// its grooves: how thick the ice lies r planet radii out (wide lanes, fine tracks in them, two clean gaps)
float ringTau(float r){
  float fw = fwidth(r) * 1.2; // (tracks finer than a pixel are smoothed away, not left to flicker)
  float x = (r - ${RING_IN.toFixed(2)}) / ${(RING_OUT - RING_IN).toFixed(2)};
  if (x < 0. || x > 1.) return 0.;
  float k = .34 + .5 * ringN(x * 9. + 2.) + .3 * mix(ringN(x * 34.), .5, smoothstep(.01, .03, fw)) + .3 * (ringN(x * 130.) - .5) * (1. - smoothstep(.002, .008, fw));
  k *= smoothstep(0., .22, x) * smoothstep(1., .965, x);
  k *= 1. - .93 * smoothstep(.018, .008, abs(x - .62)) - .6 * smoothstep(.009, .003, abs(x - .87)); // the two gaps
  return clamp(k * mix(.55, 1., smoothstep(.12, .3, x)), 0., 1.);
}
/** adds the ring to the sky's colour c, looking along d; day 0..1; veil 0..1 (cloud and dust before it) */
vec3 ringOver(vec3 c, vec3 d, float day, float veil){
  vec3 n = vec3(0., uRing.x, -uRing.y);
  float dn = dot(d, n);
  if (uRing.z < .01 || dn > -1e-3 || d.y < -.01) return c;
  float t = -n.y / dn;
  vec3 p = vec3(0., 1., 0.) + d * t;
  float r = length(p);
  if (r < ${(RING_IN - 0.02).toFixed(2)} || r > ${(RING_OUT + 0.02).toFixed(2)}) return c;
  float tau = ringTau(r);
  // where the planet's shadow lies across it, its edge red with every sunset round the rim
  float along = dot(p, uSunP), off = length(p - uSunP * along);
  float lit = along > 0. ? 1. : smoothstep(.985, 1.035, off);
  float red = along > 0. ? 0. : smoothstep(.95, 1., off) * (1. - smoothstep(1., 1.07, off));
  // ice throws the light on ahead: brighter where it stands toward the sun
  float ph = .75 + .8 * pow(max(dot(normalize(p - vec3(0., 1., 0.)), uSunP), 0.), 3.);
  vec3 ice = mix(vec3(1., .9, .78), vec3(.86, .93, 1.), smoothstep(1.4, 2.1, r));
  // the hour of echoes: the grooves are played, light running out along them track by track
  float play = 0.;
  if (uRing.w > .01) {
    float w = fract(r * 2.6 - uTime * .045), w2 = fract(r * 4.1 - uTime * .031 + .4);
    play = uRing.w * (exp(-w * 9.) + .6 * exp(-w2 * 13.)) * (.5 + .5 * ringN(r * 60. + 9.));
    ice = mix(ice, vec3(1., .82, .62), play * .35);
  }
  float low = smoothstep(0., .13, d.y); // low down the air swallows it
  float k = tau * uRing.z * low * (1. - veil);
  vec3 glow = ice * ph * lit * (1. + play * 1.5) + vec3(.62, .17, .08) * red;
  // by day a pale arc in the blue; by night the brightest thing in the sky, and dark against the stars where shadowed
  c *= 1. - k * (1. - lit) * .55 * (1. - day);
  return c + glow * k * mix(.5, .19, day);
}
`;
