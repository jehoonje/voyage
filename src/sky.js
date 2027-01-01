// Sky dome (painted clouds, sun / moon, dusk band, rainbow, aurora), fog, lights and
// reflective water, driven by the day–night clock, the weather and the biome you stand in.
// time: 0 = midnight, 0.25 ≈ sunrise, 0.5 = noon, 0.75 ≈ sunset.
import { isKo } from './i18n.js';
import { AIR, AIR_END } from './airlight.js'; // (first: it patches three's fog and shadows before anything is made with them)
import './shadowSkip.js'; // (and a resting light's shadow map left unread: shadowSkip.js)
import * as THREE from 'three';
import { SHADOW_ONLY } from './layers.js';
import { sstep, mix } from './noise.js';
import { RING_GLSL, latitude, sunRound, echoHour } from './heavens.js';
import { CLOUD_LOOKUP } from './cloudSea.js';
import { ATMOS } from './atmos.js';
import { Q } from './quality.js';

// Shadows fade out toward the edge of the shadow box instead of stopping at a hard line
// (zoomed out, the box edge used to show as a seam where tree shadows suddenly ended).
{
  const ret = 'return mix( 1.0, shadow, shadowIntensity )';
  const src = THREE.ShaderChunk.shadowmap_pars_fragment;
  const at = src.indexOf(ret); // the first one is the directional / spot getShadow
  if (at >= 0) THREE.ShaderChunk.shadowmap_pars_fragment = src.slice(0, at) +
    `vec2 edgeD = abs( shadowCoord.xy * 2.0 - 1.0 );
		shadow = mix( shadow, 1.0, smoothstep( 0.78, 0.98, max( edgeD.x, edgeD.y ) ) );
		` + ret + src.slice(at + ret.length);
}

export const DAY_LENGTH = 960; // real seconds per in-game day

const col = (h) => new THREE.Color(h);
// sky: zenith and horizon for day, dusk and night (night leans violet, like a moonlit dream)
const TOP_DAY = col(0x72a4da), TOP_DUSK = col(0x5a4f9e), TOP_NIGHT = col(0x140f3a);
const HOR_DAY = col(0xbfdcef), HOR_DUSK = col(0xf2b094), HOR_NIGHT = col(0x3a2c6c);
const TOP_GREY = col(0x7d8794), HOR_GREY = col(0xa9b0b6), TOP_STORM = col(0x3c434d), HOR_STORM = col(0x5d636a);
const BAND_DUSK = col(0xf9ba84); // golden glow along the horizon under a low sun
const HEMI_DAY = col(0xd8ecff), HEMI_NIGHT = col(0x5a5ab0), HEMI_GREY = col(0xc4ccd4);
const GROUND_DAY = col(0x5b6440), GROUND_NIGHT = col(0x1c1830);
const SUN_DAY = col(0xfff0d0), SUN_DUSK = col(0xff9a62), MOON = col(0xb2b4ff);
const DISC_DAY = col(0xfffbf0), DISC_DUSK = col(0xffd2b0), DISC_MOON = col(0xf4f2ff);
// the great meadows' own light (greatMeadows.js), after jehoon's pictures of Jan 1: a deep clear blue overhead going over into a pale bright edge, blue hills far off,
// the sun never high. (It was teal with a green air: "녹조낀듯한 빛깔인데".) At sunset a pale grey-blue sky, and gold low down by the sun
const LEA_TOP = col(0x5096e4), LEA_TOP_N = col(0x0c1434), LEA_TOP_D = col(0xb3c8d8), LEA_HOR = col(0xd3e6f4), LEA_HOR_N = col(0x26325a), LEA_HOR_D = col(0xfbe9c0), LEA_AIR = col(0xa9c8e6), LEA_AIR_D = col(0xcdb894), LEA_SHADE = col(0xb9d3f2), LEA_UNDER = col(0x4a6a2a), LEA_SUN = col(0xfff1d2), LEA_SUN_D = col(0xffbd72), LEA_GOLD = col(0xffdf92), LEA_LOW = 0.74;
const AMB_DAY = col(0x8c8c8c), AMB_NIGHT = col(0x2e3266); // grass ambient

// fog tints by biome (mixed into the horizon colour)
const FOG_DESERT = col(0xf0c48e), FOG_JUNGLE = col(0x9fc0a0), FOG_SNOW = col(0xdfe8f4), FOG_DUST = col(0xc8874a);
// the burning ring (volcano.js): a red sky under smoke by day, a glow on the clouds' bellies by night
const FIRE_TOP = col(0x74301f), FIRE_HOR = col(0xf08c46), FIRE_FOG = col(0xa06a4e), FIRE_TOP_N = col(0x1e0a0a), FIRE_HOR_N = col(0x74200e), FIRE_SUN = col(0xffb07c), FIRE_LIT = col(0x7c3526), FIRE_SHADE = col(0x180c0d), FIRE_HEMI = col(0xf2d2c6), FIRE_GROUND = col(0x7a5046);

const H21 = /* glsl */ `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
`;
const NOISE = /* glsl */ `
${H21}
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+1.), f.x), f.y); }
float fbm4(vec2 p){ float s = 0., a = .5; for (int k = 0; k < 4; k++){ s += a * vn(p); p = p * 2.03 + 7.1; a *= .5; } return s / .9375; }
`;

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .999998; }`; // (just inside the far plane: beyond even the last ridge, farland.js)
/** The sky's colour in any direction, as one function: the dome draws it, and a mirror (the salt flat's water,
 *  wondersView.js) draws it again for the reflected ray, with these same uniforms (env.skyUniforms). */
export const SKY_COLOR = /* glsl */ `
uniform vec3 uTop, uHorizon, uDisc, uDir, uHalo, uBand, uCloudLit, uCloudShade;
uniform float uDiscCos, uDiscK, uGlow, uTime, uCover, uRainbow, uAurora, uMoon, uFlash, uBandK, uDay, uGalaxy, uIce, uLow, uGreen;
uniform vec3 uFogC; uniform vec4 uBow; // (uBow: the great meadows' rainbow: what it stands round, and how much of it there is)
${NOISE}
${CLOUD_LOOKUP}
${RING_GLSL}
// aurora: curtains of light hanging from a slowly winding line high over the land, seen through stacked layers so
// they have height: a sharp, bright green hem, fine rays climbing out of it, fading through teal to violet and a
// touch of rose at the top. The folds drift and the rays flicker along the curtain.
vec3 aurora(vec3 d, float t){
  vec3 acc = vec3(0.);
  float hd = max(d.y, .025);
  // each pixel starts its layers somewhere across a whole gap, in an even screen-space pattern (interleaved
  // gradient noise): the steps between layers become a fine, even grain the eye blends, not stripes or powder
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  // low in the sky a ray crosses the curtain at a grazing angle, so the layers land far apart on it and each one's
  // thin band showed on its own: rippling stripes. Each band is widened by that gap (its light kept the same), so
  // the layers flow into one smooth sheet at any angle.
  float gap = length(d.xz) / hd * .5 * (2.2 / 30.), g2 = gap * gap * 1.35;
  float k1 = 1. / (1. / 34. + g2), k2 = 1. / (1. / 26. + g2), n1 = sqrt(k1 / 34.), n2 = sqrt(k2 / 26.);
  // only the layers this pixel's ray can cross a curtain in: worked out before, not found by trying all thirty (each
  // try is three looks into the noise, and the sky is most of the screen at sea or in the air). The curtains' line
  // never strays more than 2.15 from where it starts (bend 1.7, fold .45); a curtain is under .002 past D from it, so
  // two of them under .004, where the loop skips a layer anyway: the very same light, from fewer tries.
  float D1 = sqrt(max(log(n1 / .002), 0.) / k1), D2 = sqrt(max(log(.7 * n2 / .002), 0.) / k2) / 1.15;
  float lo = min(.9 - D1, -1.6 - D2) - 2.16, hi = max(.9 + D1, -1.6 + D2) + 2.16, q = d.z / hd * .5; // (a layer at alt crosses at p.y = q * alt)
  int i0 = 0, i1 = 29;
  if (abs(q) > 1e-4) {
    float u = (lo / q - 1.) / 2.2, w = (hi / q - 1.) / 2.2; // (the layers' fi between these: alt = 1 + fi * 2.2)
    i0 = int(floor(clamp(min(u, w), -1., 2.) * 30. - jit)); i1 = int(ceil(clamp(max(u, w), -1., 2.) * 30. - jit));
  }
  for (int i = 0; i < 30; i++){
    if (i < i0 || i > i1) continue;
    float fi = (float(i) + jit) / 30.;
    float alt = 1. + fi * 2.2;                         // this layer's height: the lowest is the hem
    vec2 p = d.xz / hd * alt * .5;                     // where the ray crosses it
    // the curtains' line: a long slow meander with smaller folds that travel along it
    float bend = sin(p.x * .32 + t * .021) * 1.25 + sin(p.x * .71 - t * .034) * .45;
    if (abs(p.y - bend - .9) > D1 + .46 && abs(p.y - bend + 1.6) > D2 + .46) continue; // (far from both curtains whatever the fold: no look into the noise)
    float fold = (vn(vec2(p.x * 1.1 + t * .05, t * .03)) - .5) * .9;
    float off = p.y - bend - fold;
    float d1 = abs(off - .9), d2 = abs(off + 1.6) * 1.15;
    float sheet = exp(-d1 * d1 * k1) * n1 + exp(-d2 * d2 * k2) * .7 * n2;
    if (sheet < .004) continue;                        // nowhere near a curtain at this height
    // rays: thin vertical streaks, brighter in clumps, shimmering
    float x = p.x * 1.0 + fold * 2.;
    float rays = vn(vec2(x * 22., t * .45)) * .65 + vn(vec2(x * 7. + 3., t * .25)) * .55;
    rays = pow(clamp(rays, 0., 1.4), 2.6) * 1.4 + .12;
    // through the height: brightest at the hem, thinning upward
    float w = exp(-fi * 2.4) * 1.1 + .1 * (1. - fi);
    vec3 col = mix(vec3(.18, 1., .52), vec3(.2, .75, .85), smoothstep(.15, .5, fi));
    col = mix(col, vec3(.55, .3, .95), smoothstep(.45, .85, fi));
    col = mix(col, vec3(.95, .3, .5), smoothstep(.8, 1., fi) * .6);
    acc += col * sheet * rays * w;
  }
  // a faint green glow over the whole of the sky beneath it
  float glow = exp(-abs(d.y - .25) * 6.) * .05;
  return acc * .15 * smoothstep(.0, .1, d.y) + vec3(.1, .6, .4) * glow;
}
vec3 spectrum(float x){ // 0..1 red → violet
  return clamp(vec3(1.5 - abs(4.*x - 1.), 1.5 - abs(4.*x - 2.), 1.5 - abs(4.*x - 3.)), 0., 1.);
}
// A dark-sky night (the salt flat): a sky full of stars, faint ones in their thousands, and the Milky Way across it
// in a long band of glow broken by dark lanes of dust. A function of the direction alone, so a mirror shows it
// exactly as the sky does.
float starCell(vec3 d, float scale, float thr, float rad){
  vec3 a = abs(d); vec2 uv; float face;
  if (a.x > a.y && a.x > a.z) { uv = d.yz / a.x; face = d.x > 0. ? 1. : 2.; }
  else if (a.y > a.z) { uv = d.xz / a.y; face = d.y > 0. ? 3. : 4.; }
  else { uv = d.xy / a.z; face = d.z > 0. ? 5. : 6.; }
  vec2 q = uv * scale, c = floor(q), f = fract(q);
  float r = h21(c + face * 37.17);
  if (r < thr) return 0.;
  vec2 o = vec2(h21(c + 3.7 + face), h21(c - 9.1 + face)) * .6 + .2;
  float b = (r - thr) / (1. - thr);
  return smoothstep(rad, 0., length(f - o)) * (.35 + b * b * 1.9) * (.75 + .25 * sin(uTime * (1.3 + r * 4.) + r * 60.));
}
vec3 nightSky(vec3 d){
  vec3 nrm = normalize(vec3(.16, .42, .89)); // the band's pole: it arcs from the eastern horizon up over the sky
  float b = dot(d, nrm);
  vec3 e1 = normalize(cross(nrm, vec3(0., 1., 0.))), e2 = cross(nrm, e1);
  vec2 p = vec2(dot(d, e1), dot(d, e2)) * 3.2;
  float band = exp(-b * b * 14.), inner = exp(-b * b * 60.);
  float glow = band * (.7 + fbm4(p * 3.4 + 4.) * .45 + fbm4(p * 9. - 2.) * .2); // (clumped finely, as star clouds are)
  float dust = smoothstep(.5, .7, fbm4(p * vec2(14., 14.) + vec2(b * 60., 11.))) * exp(-pow((b - .012) * 22., 2.)); // thin dark lanes along its middle
  vec3 core = normalize(vec3(.93, .22, -.28));
  float ck = pow(max(dot(d, core), 0.), 14.);
  vec3 col = mix(vec3(.52, .58, .96), vec3(1., .86, .72), ck * .9 + inner * .3) * glow * (.2 + ck * .3 + inner * .16) * (1. - dust * .22);
  // the stars, thicker along the band
  float st = starCell(d, 150., .9 - band * .07, .2) + starCell(d, 62., .93, .12) * 1.3 + starCell(d, 23., .955, .07) * 2.2;
  col += vec3(.9, .93, 1.) * st;
  return col * smoothstep(-.04, .12, d.y);
}
vec3 skyColor(vec3 d){
  float h = d.y;
  vec3 c = mix(uHorizon, uTop, pow(smoothstep(-.02, .65, h), .75));
  float s = dot(d, uDir);
  // golden band hugging the horizon on the sun's side at dawn / dusk
  c += uBand * uBandK * pow(max(s * .5 + .5, 0.), 3.) * (1. - smoothstep(0., .32, h)) * (1. - uCover * .6);
  c += uHalo * (pow(max(s, 0.), 6.) * .35 + pow(max(s, 0.), 60.) * .6) * uGlow * (1. - uCover * .8);
  // moon: a soft lavender glow that spreads wide
  c += uHalo * uMoon * (pow(max(s, 0.), 220.) * 1.2 + pow(max(s, 0.), 18.) * .25);
  // opposite a low sun: the world's own shadow climbing out of the east, blue-grey, and over it the rosy belt where
  // the last light still reaches the air (the belt of Venus)
  if (uBandK > .02 && s < .3) {
    vec2 ah = normalize(d.xz + 1e-5), sh = normalize(uDir.xz + 1e-5);
    float away = smoothstep(.2, 1., -dot(ah, sh)) * uBandK * (1. - uCover);
    float lift = .055 + .16 * (1. - smoothstep(0., .3, uDir.y));
    c = mix(c, c * vec3(.72, .78, .96), away * (1. - smoothstep(lift - .04, lift + .02, h)) * .75);
    c += vec3(.42, .15, .2) * away * exp(-pow((h - lift - .075) / .075, 2.)) * .75;
  }
  // near the horizon the air bends the low sun's light up more at its bottom edge than its top, so the disc is
  // squashed (refraction), and in its last moment the top rim flashes green (the green flash: blue scattered away,
  // green bent the most of what is left)
  vec3 dq = d;
  if (uLow > .01) dq.y = uDir.y + (d.y - uDir.y) * (1. + .35 * uLow);
  float sq = dot(normalize(dq), uDir);
  float disc = smoothstep(uDiscCos - .0006, uDiscCos, sq) * (1. - smoothstep(.55, .95, uCover)) * uDiscK; // (uDiscK: the sun fading into the horizon, the moon rising out of it)
  vec3 dc = uDisc * 1.5; // (brighter than anything else: post.js lets it bloom)
  if (uGreen > .01) dc = mix(dc, vec3(.45, 1., .55), uGreen * smoothstep(.35, .85, (d.y - uDir.y) / max(sqrt(1. - uDiscCos * uDiscCos), 1e-4)));
  c = mix(c, dc, disc);
  // ice in the air (thin high cloud, a cold sky): over a low sun in the cold, a pillar of light
  if (uIce > .01) {
    float az = abs(atan(d.z, d.x) - atan(uDir.z, uDir.x)); az = min(az, 6.2832 - az) * 57.29578;
    float pil = smoothstep(.9, .1, az * cos(asin(clamp(d.y, -1., 1.)))) * smoothstep(-1., 1., (d.y - uDir.y) * 57.29578) * (1. - smoothstep(2., 14., (d.y - uDir.y) * 57.29578)) * (1. - smoothstep(.04, .14, uDir.y));
    c += uHalo * vec3(1., .85, .7) * pil * .45 * uIce;
  }
  if (uGalaxy > .01) c = c * (1. - uGalaxy * .45) + nightSky(d) * uGalaxy; // (a dark sky: deeper, so the stars stand out)
  c = ringOver(c, d, uDay, 0.); // the planet's ring (heavens.js)

  // aurora (cold lands at night)
  // (the sky a little darker under it, so it stands out as it does on a clear polar night)
  if (uAurora > .01 && h > 0.) c = c * (1. - .3 * uAurora) + aurora(d, uTime) * uAurora * 1.9;

  // rainbow: a 42° ring around the point opposite the sun, after rain
  if (uRainbow > .01) {
    float ang = acos(clamp(dot(d, -uDir), -1., 1.));
    float x = (ang - .69) / .045;
    float ring = smoothstep(0., .15, x) * (1. - smoothstep(.85, 1., x));
    c += spectrum(1. - x) * ring * uRainbow * .32 * smoothstep(-.02, .08, h);
  }

  // clouds: a real layer of them, worked out into a map of the sky (cloudSea.js)
  if (h > -.02) {
    vec4 k = cloudsSoft(d) * (1. - uGalaxy * .9) * smoothstep(-.02, .03, h);
    c = c * (1. - k.a) + k.rgb;
  }
  // the great rainbow over the meadows after rain (leaWeather.js): before the clouds, as it stands in the last of the falling rain; brighter within it than
  // without, a second bow outside with its colours the other way round, and the sky between the two dark
  if (uBow.w > .01) {
    float ang = acos(clamp(dot(d, uBow.xyz), -1., 1.)), x = (ang - .672) / .062, y = (ang - .862) / .085, up = smoothstep(-.03, .03, h) * uBow.w;
    c *= 1. - .1 * up * smoothstep(.0, 1., x) * (1. - smoothstep(.86, .9, ang)); c += vec3(.95, .97, 1.) * .055 * up * smoothstep(.0, .66, ang) * (1. - smoothstep(.0, .5, x));
    vec3 s1 = spectrum(1. - clamp(x, 0., 1.)) * smoothstep(-.12, .22, x) * (1. - smoothstep(.78, 1.12, x)), s2 = spectrum(clamp(y, 0., 1.)) * smoothstep(-.12, .25, y) * (1. - smoothstep(.75, 1.12, y));
    c = mix(c, c * .72 + (s1 * .62 + s2 * .2) * mix(.35, 1., uDay), up * clamp(max(s1.r, max(s1.g, s1.b)) * .9 + max(s2.r, max(s2.g, s2.b)) * .4, 0., 1.));
  }
  // low down it runs into the haze the land fades into, so far ridges have no hard edge against it
  c = mix(c, uFogC + (c - uHorizon) * .8, .85 * (1. - smoothstep(-.01, .1, h)));
  c += vec3(.75, .8, 1.) * uFlash * (.4 + .6 * smoothstep(0., .5, h));
  return c;
}`;
const SKY_FRAG = /* glsl */ `
varying vec3 vDir;
${SKY_COLOR}
void main(){ gl_FragColor = vec4(max(skyColor(normalize(vDir)), 0.), 0.); }`; // (alpha 0 marks the open sky: post.js draws the sun's shafts from it)

const WATER_VERT = /* glsl */ `
#include <fog_pars_vertex>
varying vec3 vWorld;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.);
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const WATER_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
#ifdef FULL_SKY
// (a computer: the whole sky mirrored — the clouds, a sunset's colours, the aurora, the stars of a dark night)
${SKY_COLOR}
uniform float uRain, uGold, uBrine;
uniform vec3 uSunCol;
#elif defined( ROLLED )
// (a lake of the rolled land, roll/lakes.js: all of this worked out as it lies flat; what it throws back is the land overhead)
${H21}
#else
uniform float uTime, uDay, uRain, uGold, uBrine;
uniform vec3 uTop, uHorizon, uDir, uSunCol, uHalo, uBand, uFogC;
uniform float uBandK, uGlow, uCover;
${H21}
${CLOUD_LOOKUP}
${RING_GLSL}
// the sky as the water throws it back: its colour by height, the glow round the sun, the clouds, the ring
vec3 skyBack(vec3 d){
  float h = d.y, s = dot(d, uDir);
  vec3 c = mix(uHorizon, uTop, pow(smoothstep(-.02, .65, h), .75));
  c += uBand * uBandK * pow(max(s * .5 + .5, 0.), 3.) * (1. - smoothstep(0., .32, h)) * (1. - uCover * .6);
  c += uHalo * (pow(max(s, 0.), 6.) * .35 + pow(max(s, 0.), 60.) * .4) * uGlow * (1. - uCover * .8);
  c = ringOver(c, d, uDay, 0.);
  vec4 k = cloudsAt(d);
  return c * (1. - k.a) + k.rgb;
}
#endif
varying vec3 vWorld;
uniform sampler2D uAirNoise;
// the water's skin: small waves of every size, each running its own way (slopes read straight off the noise)
vec2 skin(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).gb * 2. - 1.; }
float r21(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 p = vWorld.xz; float t = uTime;
#ifdef ROLLED
  vec3 uDir = level(uSunW);
#endif
  // the ripples, from long lazy ones to the wind's fine shiver; the finest go first with distance (there they are
  // finer than a pixel: they blur the mirror instead, rough below)
#ifdef ROLLED
  float eye = distance(cameraPosition, vSeen);
#else
  float eye = distance(cameraPosition, vWorld);
#endif
  vec2 g = skin(p * .31 + vec2(t * .21, t * .13)) * .62 + skin(p.yx * .74 + vec2(-t * .34, t * .29)) * .5
    + skin(p * 1.9 + vec2(t * .72, -t * .5)) * .42 / (1. + eye * .02) + skin(p.yx * 4.3 - vec2(t * 1.3, t * .9)) * .34 / (1. + eye * .06);
  g *= .75 + uRain * .5;
  // raindrop rings
  if (uRain > .01) {
    vec2 q = p * 1.4, ci = floor(q), f = fract(q) - .5;
    float ph = fract(t * .9 + r21(ci));
    vec2 o = vec2(r21(ci + 3.1), r21(ci + 7.7)) - .5;
    float r = length(f - o * .5);
    float ring = sin((r - ph * .6) * 45.) * (1. - ph) * (1. - smoothstep(.0, .45, abs(r - ph * .6) * 3.));
    g += normalize(f - o * .5 + 1e-4) * ring * uRain * 1.8;
  }
  vec3 n = normalize(vec3(g.x * .07, 1., g.y * .07));
#ifdef ROLLED
  vec3 v = level(normalize(cameraPosition - vSeen));
#else
  vec3 v = normalize(cameraPosition - vWorld);
#endif
  vec3 r = reflect(-v, n);
  // how much it mirrors: Fresnel's law for water (2 % straight down, all of it at a glance), eased for a surface
  // roughened by waves too small or too far to draw one by one (Bruneton's fit)
  float rough = .05 + .1 * (1. - exp(-eye * .012)) + uRain * .06;
  float ndv = clamp(dot(n, v), 0., 1.);
  float fres = .02 + .98 * pow(1. - ndv, 5. * exp(-2.69 * rough)) / (1. + 22.7 * pow(rough, 1.5));
  r.y = abs(r.y) + .004;
#ifdef FULL_SKY
  vec3 sky = skyColor(normalize(vec3(r.x, max(r.y, .002), r.z)));
#else
  vec3 sky = skyBack(normalize(r));
#endif
  float sd = max(dot(r, uDir), 0.);
  // the sun's (or moon's) own image, broken over the waves that happen to face it just right
  vec3 hv = normalize(uDir + v); float nh = max(dot(n, hv), 1e-3), a2 = rough * rough * .55 + .0012, n2h = nh * nh;
  vec3 spec = uSunCol * min(exp((n2h - 1.) / (n2h * a2)) / (a2 * n2h * n2h) * .012 * (.02 + .98 * pow(1. - clamp(dot(hv, v), 0., 1.), 5.)) * 26., 5.);
#ifdef FULL_SKY
  spec *= .35; // (the mirrored sky has the sun's and the moon's disc in it already)
#endif
  // glitter: tiny sun sparks dancing on the ripples
  vec2 gq = p * 7. + vec2(t * 1.7, -t * 1.3);
  float gl = step(.975, r21(floor(gq))) * (1. - smoothstep(.05, .2, length(fract(gq) - .5))) * pow(sd, 6.) * 1.5;
  vec3 tint = mix(vec3(.012, .035, .085), vec3(.05, .345, .39), uDay);
  tint = mix(tint, vec3(.17, .028, .014) * (.3 + .7 * uDay), uBrine); // (the burning ring's pools: red brine)
  // light through a wave's back: where it stands between you and a low sun it lights up green from inside
  tint += vec3(.05, .3, .22) * (1. - uBrine) * uDay * pow(max(dot(-v, normalize(vec3(uDir.x, -.12, uDir.z))), 0.), 4.) * clamp(length(g) * .9, 0., 1.);
  // 윤슬 at sunrise and sunset: a road of glints running out across the water to the low sun. Each glint is a
  // wavelet facing just right for a moment; they crowd thick in the middle of the road and thin out at its sides,
  // and over it lies a soft golden sheen.
  vec3 gold = vec3(0.);
  if (uGold > .01) {
    vec3 n2 = normalize(vec3(g.x * .16 + sin(p.y * 9. + t * 4.) * .05, 1., g.y * .16 + cos(p.x * 8. - t * 3.6) * .05));
    float sd2 = max(dot(reflect(-v, n2), uDir), 0.);
    float road = pow(sd2, 14.);
    vec2 q1 = p * vec2(5., 11.) + vec2(t * .9, -t * 1.6), q2 = p * vec2(9., 19.) - vec2(t * 1.3, t * .7);
    float f1 = fract(t * 2.3 + r21(floor(q1))), f2 = fract(t * 3.1 + r21(floor(q2) + 5.));
    float g1 = step(1. - .35 * road, r21(floor(q1) + 1.7)) * (1. - smoothstep(.1, .32, length(fract(q1) - .5))) * sin(f1 * 3.1416);
    float g2 = step(1. - .3 * road, r21(floor(q2) + 2.3)) * (1. - smoothstep(.08, .28, length(fract(q2) - .5))) * sin(f2 * 3.1416);
    gold = uSunCol * ((g1 + g2 * .8) * 3.2 * smoothstep(.0, .2, road) + road * .55 + pow(sd2, 4.) * .12) * uGold;
  }
  vec3 c = mix(tint, sky, .07 + .91 * fres) + spec + uSunCol * gl + gold;
  // see-through when looking down so the turquoise floor shows; mirror-like at grazing angles
  gl_FragColor = vec4(c, mix(.4, .95, fres));
  #include <fog_fragment>
}`;

/** the water's shaders (tools/lens-glsl-check.mjs compiles them, both ways) */
export const WATER_SHADERS = { vert: () => WATER_VERT, frag: () => WATER_FRAG };
export const SKY_SHADERS = { vert: () => SKY_VERT, frag: () => SKY_FRAG }; // (tools/aurora-skip-test.mjs builds them)

export function createEnvironment(scene, startTime = 0.3) {
  let time = startTime, lamp = 0; // lamp 0..1: the lantern turned up (main.js), pushing the dark back
  let lea = 0, bow = 0; // 0..1: in the great meadows (setMeadow); its rainbow
  let vista = 0; // 0..1: somewhere with a great view (the falls): the haze stands well back, by day most of all
  let galaxy = 0; // 0..1: under a dark sky (the salt flat): the Milky Way and a sky full of stars by night
  const horizon = new THREE.Color(), zenith = new THREE.Color();
  scene.background = horizon;
  scene.fog = new THREE.Fog(new THREE.Color(), 70, 190);

  // intensities ×π: three ≥r155 uses physical light units
  const hemi = new THREE.HemisphereLight(0xd8ecff, 0x5b6440, 0.95 * Math.PI);
  scene.add(hemi);
  // the sun is two lights that take turns (see the shadow notes below); key holds the colour and strength they share
  const sun = new THREE.DirectionalLight(0xfff0d0, 0.85 * Math.PI), sun2 = new THREE.DirectionalLight(0xfff0d0, 0);
  scene.add(sun, sun.target, sun2, sun2.target);
  const key = { color: new THREE.Color(0xfff0d0), intensity: 0.85 * Math.PI };

  // Shadow box follows the player; size trades sharpness for coverage.
  const touch = matchMedia('(pointer: coarse)').matches;
  const MAP = Q.shadowMap, EXT = touch ? 40 : 55; // (Settings → Graphics)
  // the light sits this far back along its ray: far enough that ridges up-sun (peaks reach ~125 m) aren't clipped
  const SUN_BACK = 300, STEP = Math.cos(THREE.MathUtils.degToRad(1)), FADE = 2.4; // see below
  for (const l of [sun, sun2]) {
    l.castShadow = true;
    l.shadow.camera.layers.enable(SHADOW_ONLY); // (the figures' lighter shadow-casters: character.js)
    l.shadow.mapSize.set(MAP, MAP);
    Object.assign(l.shadow.camera, { left: -EXT, right: EXT, top: EXT, bottom: -EXT, near: 1, far: SUN_BACK * 2 + 40 });
    l.shadow.camera.updateProjectionMatrix();
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.35;
  }
  const texel = (EXT * 2) / MAP, focus = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0), discDir = new THREE.Vector3();
  // Shadows that follow the sun smoothly without shimmering. Every time a shadow map turns, every edge (and every
  // leaf) is drawn again a little differently, so turning it often — every frame, ten times a second, or in small
  // steps cross-faded four times a second — made the shadows shimmer or writhe, and turning it once in a while made
  // them hop. So each shadow map holds still, and the sun is two lights taking turns: when the sun has moved a degree
  // on (every two or three seconds), the resting light is aimed at where it is now and the two slowly cross-fade over
  // about as long, one step running into the next — the shadows dissolve along with the sun, too slowly to see.
  const slot = (l) => ({ l, dir: new THREE.Vector3(0, 1, 0), lx: new THREE.Vector3(), ly: new THREE.Vector3(), lz: new THREE.Vector3() });
  const slots = [slot(sun), slot(sun2)];
  let cur = 0, nxt = -1, fade = 0, lastNow = 0;
  function aim(sl, d) {
    sl.dir.copy(d);
    sl.lz.copy(d).negate();
    sl.lx.crossVectors(UP, sl.lz).normalize();
    sl.ly.crossVectors(sl.lz, sl.lx);
  }
  // While the two cross-fade (most of the time: a fade lasts nearly as long as the sun takes to move on a degree),
  // their maps are drawn on alternate frames, one a frame, not both every frame, which about halves the shadow drawing.
  // That is the land: a map is then a frame old at most, and read from where it was drawn (its light waits there: update,
  // below), which for what stands still is no different. Whatever moves is drawn into both, every frame (split:
  // moverShade.js): a frame old, a runner's shadow lay most of a metre behind them, every other frame.
  let turn = 0;
  function shareLight() {
    const both = nxt >= 0 && fade > 0;
    for (let i = 0; i < 2; i++) {
      const w = i === cur ? 1 - fade : i === nxt ? fade : 0, l = slots[i].l;
      l.color.copy(key.color);
      l.intensity = key.intensity * w;
      l.shadow.split = both;
      if (both) {
        l.shadow.autoUpdate = false;
        if (i === turn || !l.visibleBefore) l.shadow.needsUpdate = true; // its turn, or just come on: drawn now
      } else {
        l.shadow.autoUpdate = w > 0; // a light at rest draws no shadow map
        if (w > 0 && !l.visibleBefore) l.shadow.needsUpdate = true;
      }
      l.visibleBefore = w > 0;
    }
  }
  const camFwd = new THREE.Vector3(), base = new THREE.Vector3(), camV = new THREE.Vector3();
  for (const sl of slots) aim(sl, dir.set(0.5, 0.7, 0.4).normalize());

  // sky dome
  const skyU = {
    uTop: { value: zenith }, uHorizon: { value: horizon }, uDisc: { value: new THREE.Color() },
    uDir: { value: discDir }, uHalo: { value: new THREE.Color() }, uDiscCos: { value: 0.999 }, uDiscK: { value: 1 }, uGlow: { value: 1 },
    uBand: { value: BAND_DUSK.clone() }, uBandK: { value: 0 }, uCloudLit: { value: new THREE.Color() }, uCloudShade: { value: new THREE.Color() },
    uTime: { value: 0 }, uCover: { value: 0.3 }, uRainbow: { value: 0 }, uBow: { value: new THREE.Vector4(0, 0, 1, 0) }, uAurora: { value: 0 }, uMoon: { value: 0 }, uFlash: { value: 0 }, uDay: { value: 1 }, uGalaxy: { value: 0 },
    uFogC: { value: new THREE.Color() }, uCloudMap: { value: null }, uRing: { value: new THREE.Vector4(0.47, 0.88, 1, 0) }, uSunP: { value: new THREE.Vector3(0, 1, 0) },
    uIce: { value: 0 }, uLow: { value: 0 }, uGreen: { value: 0 },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(280, 48, 24),
    new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false }),
  );
  dome.renderOrder = 900; // after the opaque world, so only pixels where sky shows are shaded (clouds are costly)
  dome.frustumCulled = false; dome.name = 'sky'; // (?perf and ?bench go by it)
  scene.add(dome);

  // water: reflects the same sky gradient, with a sun / moon streak
  const waterU = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: { value: 0 }, uDay: { value: 1 }, uSunCol: { value: new THREE.Color() }, uRain: { value: 0 }, uGold: { value: 0 }, uBrine: { value: 0 },
  }]);
  Object.assign(waterU, { uTop: skyU.uTop, uHorizon: skyU.uHorizon, uDir: skyU.uDir, uHalo: skyU.uHalo, uBand: skyU.uBand, uBandK: skyU.uBandK,
    uGlow: skyU.uGlow, uCover: skyU.uCover, uFogC: skyU.uFogC, uCloudMap: skyU.uCloudMap, uRing: skyU.uRing, uSunP: skyU.uSunP });
  // on a computer (and not on Low) the water mirrors the whole sky, clouds and all; a phone keeps the sky's gradient
  const FULL_SKY = !touch && Q.light > 0;
  if (FULL_SKY) for (const k in skyU) if (!(k in waterU) || k === 'uTime' || k === 'uDay') waterU[k] = skyU[k];
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(700, 700),
    new THREE.ShaderMaterial({ uniforms: waterU, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, transparent: true, fog: true, defines: FULL_SKY ? { FULL_SKY: '' } : {} }),
  );
  water.rotation.x = -Math.PI / 2; water.name = 'water';
  scene.add(water);

  // stars: a dome of points that follows the camera, twinkling
  const NSTAR = 900, sp = new Float32Array(NSTAR * 3), sz = new Float32Array(NSTAR);
  for (let i = 0; i < NSTAR; i++) {
    const th = Math.random() * 6.283, ph = Math.acos(Math.random() * 0.95 + 0.05);
    sp[i * 3] = Math.sin(ph) * Math.cos(th) * 260;
    sp[i * 3 + 1] = Math.cos(ph) * 260;
    sp[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * 260;
    sz[i] = Math.random();
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  starGeo.setAttribute('aR', new THREE.BufferAttribute(sz, 1));
  const starU = { uOpacity: { value: 0 }, uTime: skyU.uTime, uPx: { value: 1 }, uCloudMap: skyU.uCloudMap };
  const starMat = new THREE.ShaderMaterial({
    uniforms: starU, transparent: true, depthWrite: false, fog: false,
    vertexShader: `attribute float aR; uniform float uTime, uPx; varying float vA, vR;
      ${CLOUD_LOOKUP}
      void main(){ vR = aR; vA = max(.45 + .55 * sin(uTime * (1.5 + aR * 3.) + aR * 40.), 0.) * (1. - cloudsAt(normalize(position)).a); gl_PointSize = (1.2 + aR * aR * 2.2) * uPx;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .999997; }`,
    // as the sky darkens the brightest stars come out first and the faint ones last (and go in the same order at dawn)
    fragmentShader: `uniform float uOpacity; varying float vA, vR;
      void main(){ float d = length(gl_PointCoord - .5), k = clamp(uOpacity * 2.2 - (1. - vR) * 1.2, 0., 1.); gl_FragColor = vec4(vec3(.92, .94, 1.), k * vA * (1. - smoothstep(.2, .5, d))); }`,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  stars.renderOrder = 901;
  scene.add(stars);

  /** lighting summary for custom shaders (grass), post grade and gameplay */
  const light = { day: 1, night: 0, dusk: 0, sunUp: 1, amb: new THREE.Color(), sun: new THREE.Color(), hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), sunLin: new THREE.Color() }; // (hemi…, sunLin: the light the near ground's own material gets, as it gets it: for what has to look the same, farland.js)
  const fogTint = new THREE.Color(), tmpC = new THREE.Color();
  const NOBIO = { desert: 0, jungle: 0, snow: 0, sea: 0, forest: 0, cold: 0 };
  const NOWX = { cover: 0.3, rain: 0, snow: 0, dust: 0, fog: 0, storm: 0, flash: 0, rainbow: 0 };

  /** how high the light stands over the meadows (its rise to a run of hypot(cx, .4)): never above some twenty degrees, so that hills there lie half in light, half in shade at any hour */
  const lowered = (cx, el, k) => { if (k <= 0.002) return el; const l = Math.hypot(cx, 0.4), t = el / l; return l * mix(t, LEA_LOW * (1 - Math.exp(-t / LEA_LOW)), k); };
  function apply(camera, bio = NOBIO, wx = NOWX, pz = 0) {
    const a = (time - 0.25) * Math.PI * 2;
    const el = Math.sin(a) * 0.9 + 0.18; // sun height; the offset makes days longer than nights
    const day = sstep(-0.1, 0.22, el);
    const dusk = 1 - sstep(0.04, 0.4, Math.abs(el - 0.03));
    light.day = day; light.night = 1 - day; light.dusk = dusk; light.sunUp = sstep(0, 0.06, el);
    const cover = wx.cover, grey = sstep(0.45, 0.95, cover), storm = wx.storm;

    zenith.copy(TOP_NIGHT).lerp(TOP_DAY, day).lerp(TOP_DUSK, dusk * 0.7 * (1 - grey));
    horizon.copy(HOR_NIGHT).lerp(HOR_DAY, day).lerp(HOR_DUSK, dusk * 0.85 * (1 - grey));
    // overcast and storms drain the colour out of the sky (and darken it at night too)
    tmpC.copy(TOP_GREY).lerp(TOP_STORM, storm).multiplyScalar(mix(0.18, 1, day));
    zenith.lerp(tmpC, grey * 0.85);
    tmpC.copy(HOR_GREY).lerp(HOR_STORM, storm).multiplyScalar(mix(0.22, 1, day));
    horizon.lerp(tmpC, grey * 0.8);
    // sand storms turn the whole sky to ochre haze
    tmpC.copy(FOG_DUST).multiplyScalar(mix(0.2, 1, day));
    zenith.lerp(tmpC, wx.dust * 0.6);
    horizon.lerp(tmpC, wx.dust * 0.9);

    // fog: tinted by the land (desert haze, jungle mist, snow glare) and by weather
    fogTint.copy(horizon);
    const dayish = mix(0.25, 1, day);
    fogTint.lerp(tmpC.copy(FOG_DESERT).multiplyScalar(dayish), bio.desert * 0.32);
    fogTint.lerp(tmpC.copy(FOG_JUNGLE).multiplyScalar(dayish), bio.jungle * 0.45);
    fogTint.lerp(tmpC.copy(FOG_SNOW).multiplyScalar(dayish), Math.max(bio.snow * 0.4, wx.snow * 0.5));
    fogTint.lerp(tmpC.copy(FOG_DUST).multiplyScalar(dayish), wx.dust * 0.85);
    const burn = bio.fire || 0;
    if (burn > 0.002) { // the burning ring: the whole sky goes red, and the smoke stands in it
      tmpC.copy(FIRE_TOP_N).lerp(FIRE_TOP, day); zenith.lerp(tmpC, burn * 0.94);
      tmpC.copy(FIRE_HOR_N).lerp(FIRE_HOR, day * (1 - 0.3 * grey)); horizon.lerp(tmpC, burn * 0.94);
      tmpC.copy(FIRE_FOG).multiplyScalar(mix(0.34, 1, day)); fogTint.lerp(tmpC, burn * 0.92);
    }
    scene.fog.color.copy(fogTint);
    // morning mist lies thick at dawn; jungles are always a little hazy
    const dawnMist = sstep(0.18, 0.24, time) * (1 - sstep(0.3, 0.37, time)) * (1 - (bio.salt || 0)); // (none on the salt flat: its mirror wants the far horizon)
    const thick = Math.min(1, wx.fog + dawnMist * 0.55 + bio.jungle * 0.3 + wx.rain * 0.35 + wx.snow * 0.45 + wx.dust * 0.92) * (1 - 0.5 * burn);
    const seen = Math.max(day, lamp * 0.85, dusk * 0.62); // by lantern light the night fog stands back almost as far as by day
    let near = mix(20, touch ? 55 : 70, seen), far = mix(92, touch ? 145 : 190, seen);
    const vk = vista * mix(0.35, 1, seen); // a great view (the falls, wondersView.js): the haze stands far back
    near = mix(near, 160, vk); far = mix(far, 560, vk);
    near = mix(near, 90, burn); far = mix(far, 620, burn); // (the burning ring: dry air; its smoke hides what is far, not what is near)
    scene.fog.near = mix(near, 4, thick);
    scene.fog.far = mix(far, 55, thick);
    skyU.uFogC.value.copy(fogTint);

    const lm = lea * (1 - 0.9 * sstep(0.66, 0.95, cover)) * (1 - burn); // (its plain day is a cloudy one: leaWeather.js)
    if (lm > 0.002) { // the great meadows: a deep blue sky, and a clear blue air that the far ridges sink into one paler than the next
      const dk = dusk * mix(0.35, 1, day); // (after sunset the night's own blue)
      tmpC.copy(LEA_TOP_N).lerp(LEA_TOP, day).lerp(LEA_TOP_D, Math.min(1, dk * 1.25)); zenith.lerp(tmpC, lm);
      tmpC.copy(LEA_HOR_N).lerp(LEA_HOR, day).lerp(LEA_HOR_D, Math.min(1, dk * 1.25)); horizon.lerp(tmpC, lm);
      tmpC.copy(LEA_AIR).multiplyScalar(mix(0.2, 1, day)).lerp(LEA_AIR_D, 0.8 * dk).lerp(horizon, 0.2); scene.fog.color.lerp(tmpC, lm * 0.95 * (1 - 0.6 * thick)); skyU.uFogC.value.copy(scene.fog.color).lerp(horizon, lm * 0.85 * (1 - 0.6 * thick)); // (low down the sky is what the last ridges are lost in)
    }

    hemi.color.copy(HEMI_NIGHT).lerp(HEMI_DAY, day).lerp(HEMI_GREY, grey * 0.6 * day);
    hemi.groundColor.copy(GROUND_NIGHT).lerp(GROUND_DAY, day);
    hemi.intensity = (mix(0.4, 0.9, day) * (1 - storm * 0.3) + lamp * 0.45 * (1 - day) + wx.flash * 2.5) * Math.PI;

    if (lea > 0 && wx.fog > 0.3) { const k = lea * sstep(0.3, 0.85, wx.fog) * (1 - burn); tmpC.setRGB(0.74, 0.79, 0.84).multiplyScalar(mix(0.12, 1, day)).lerp(LEA_HOR_D, 0.35 * dusk * day); zenith.lerp(tmpC, k * 0.8); horizon.lerp(tmpC, k); scene.fog.color.lerp(tmpC, k); skyU.uFogC.value.lerp(tmpC, k); } // (a real fog: white all round, and overhead only brighter)
    if (lm > 0) light.dusk = dusk * (1 - 0.6 * lm); // (post.js: its rose and violet for the evening are not this one's)
    // the afterglow: with the sun just gone the whole sky is still lit, and lights the land, evenly and a little rosy
    const after = dusk * (1 - day) * (1 - grey * 0.7);
    hemi.color.lerp(tmpC.setRGB(0.95, 0.74, 0.78), after * 0.55); hemi.groundColor.lerp(tmpC.setRGB(0.42, 0.33, 0.36), after * 0.5); hemi.intensity += after * 0.42 * Math.PI;

    if (burn > 0.002) { hemi.color.lerp(tmpC.copy(FIRE_HEMI).multiplyScalar(mix(0.5, 1, day)), burn * 0.7); hemi.groundColor.lerp(tmpC.copy(FIRE_GROUND), burn * 0.8); hemi.intensity *= 1 + burn * mix(0.6, 0.65, day); } // (lit from the smoke above, and from the lava below)

    if (lm > 0.002) { hemi.color.lerp(tmpC.copy(LEA_SHADE).multiplyScalar(mix(0.6, 1, day)), lm * 0.7); hemi.groundColor.lerp(tmpC.copy(LEA_UNDER).multiplyScalar(mix(0.5, 1, day)), lm * 0.8); hemi.intensity *= 1 + lm * mix(0.25, 0.12, day); }

    // sun above the horizon, moon otherwise; both fade to zero at the horizon so the swap is invisible
    const cx = Math.cos(a), shade = (1 - sstep(0.4, 1, cover) * 0.78) * (1 - wx.dust * 0.45);
    if (el >= 0) {
      dir.set(cx, lowered(cx, el, lm), 0.4).normalize();
      key.color.copy(SUN_DUSK).lerp(SUN_DAY, sstep(0.05, 0.45, el));
      key.intensity = 0.85 * Math.PI * sstep(0, 0.15, el) * shade;
      skyU.uDisc.value.copy(DISC_DUSK).lerp(DISC_DAY, sstep(0.05, 0.45, el));
      skyU.uHalo.value.copy(SUN_DUSK).lerp(SUN_DAY, sstep(0.1, 0.6, el));
      skyU.uDiscCos.value = 0.9988; // a large, soft sun as in the reference
      // the sun and its glow fade into the horizon as it touches it, and the moon comes up out of the other side the same
      // way: nothing swaps at the moment the light changes over (both are nothing there)
      skyU.uDiscK.value = sstep(0, 0.08, el);
      skyU.uGlow.value = (0.6 + dusk * 0.9) * sstep(0, 0.13, el);
      skyU.uMoon.value = 0;
    } else {
      dir.set(-cx, lowered(cx, -el, lm), -0.4).normalize();
      key.color.copy(MOON);
      key.intensity = 0.36 * Math.PI * sstep(0, 0.15, -el) * shade;
      skyU.uDisc.value.copy(DISC_MOON);
      skyU.uHalo.value.copy(MOON).multiplyScalar(0.5);
      skyU.uDiscCos.value = 0.9982; // a big moon
      const fm = sstep(0, 0.1, -el);
      skyU.uDiscK.value = fm;
      skyU.uGlow.value = 0.3 * (1 - galaxy * 0.75) * fm;
      skyU.uMoon.value = sstep(0, 0.12, -el) * (1 - grey) * (1 - galaxy * 0.7); // (under a dark sky the moon's glow stands back for the Milky Way)
    }
    ATMOS.day.value = el >= 0 ? sstep(0, 0.15, el) : 0; // (the water lilies open by it: vegetation.js)
    if (burn > 0.002) { key.color.lerp(FIRE_SUN, burn * 0.8); key.intensity *= 1 + 0.1 * burn; skyU.uDisc.value.lerp(FIRE_SUN, burn * 0.7); skyU.uHalo.value.lerp(tmpC.setRGB(1, 0.32, 0.12), burn * 0.85); skyU.uGlow.value *= 1 - 0.35 * burn; } // (a red sun, seen through smoke)
    if (lm > 0.002) { key.intensity *= 1 + 0.5 * lm * mix(0.6, 1, day); key.color.lerp(tmpC.copy(LEA_SUN).lerp(LEA_SUN_D, dusk), lm * 0.85 * day); }
    discDir.copy(dir);
    if (discDir.y < 0.02) { discDir.y = 0.02; discDir.normalize(); }
    const held = slots[cur].dir;
    if (!camera || Math.sign(held.y) !== Math.sign(dir.y) || held.dot(dir) < Math.cos(THREE.MathUtils.degToRad(6))) {
      aim(slots[cur], dir); nxt = -1; fade = 0; // a jump in time, or sun ↔ moon: straight there
    } else if (nxt < 0 && held.dot(dir) < STEP) {
      nxt = 1 - cur; fade = 0; aim(slots[nxt], dir);
    }
    shareLight();

    const gold = lm * dusk; // (the meadows' sunset is gold and not rose)
    skyU.uBandK.value = dusk * 0.74 * (1 - 0.45 * gold); skyU.uBand.value.copy(BAND_DUSK).lerp(LEA_GOLD, gold); skyU.uHalo.value.lerp(LEA_GOLD, Math.min(1, gold * 1.3)); skyU.uGlow.value *= 1 - 0.35 * gold;
    skyU.uCover.value = cover;
    skyU.uDay.value = day;
    // cloud colours: white tops and blue-grey bellies by day, peach at dusk, slate by night
    skyU.uCloudLit.value.setRGB(1, 0.99, 0.97).lerp(tmpC.setRGB(1, 0.74, 0.62), dusk * 0.8).lerp(tmpC.setRGB(0.26, 0.26, 0.4), 1 - day).multiplyScalar(1 - storm * 0.45); // (by the moon: pale blue)
    skyU.uCloudShade.value.setRGB(0.8, 0.83, 0.9).lerp(tmpC.setRGB(0.62, 0.45, 0.6), dusk * 0.6).lerp(tmpC.setRGB(0.15, 0.14, 0.27), 1 - day).multiplyScalar((1 - storm * 0.55) * (1 - grey * 0.18));
    if (lm > 0.002) { const k = lm * dusk * day; skyU.uCloudLit.value.lerp(tmpC.setRGB(1, 0.9, 0.66), Math.min(1, k * 1.3)); skyU.uCloudShade.value.lerp(tmpC.setRGB(0.5, 0.5, 0.58), Math.min(1, k * 1.2)).lerp(tmpC.setRGB(0.55, 0.62, 0.76), lm * day * (1 - dusk) * 0.75); } // (by day their bellies a deeper blue-grey; at sunset cream and gold over lavender)
    if (burn > 0.002) { const n = mix(0.3, 1, day); skyU.uCloudLit.value.lerp(tmpC.copy(FIRE_LIT).multiplyScalar(n), burn * 0.9); skyU.uCloudShade.value.lerp(tmpC.copy(FIRE_SHADE).multiplyScalar(mix(0.6, 1, day)), burn * 0.94); skyU.uBandK.value *= 1 - 0.5 * burn; }
    skyU.uBow.value.set(-dir.x, -Math.min(0.3, Math.max(0.2, dir.y)), -dir.z, 0).normalize(); // (right across from the sun, as a true one; but never lower than some twenty degrees at its top, however high the sun: and as that sinks, it climbs)
    skyU.uBow.value.w = bow * lea * sstep(0.0, 0.08, el) * (1 - 0.9 * wx.rain) * (1 - sstep(0.8, 0.95, cover));
    skyU.uRainbow.value = (1 - lea) * (1 - burn) * wx.rainbow * day * sstep(0.03, 0.08, el) * (1 - sstep(0.55, 0.65, el)); // (only with the sun low enough to throw one: it fades in and out)
    skyU.uAurora.value = (1 - day) * Math.max(bio.cold, wx.aurora || 0) * (1 - grey); // (over the cold land; and wherever you are, on the night it was promised you: tonight.js)
    skyU.uFlash.value = wx.flash;
    // the air's optics (SKY_COLOR): the low sun squashed by refraction, its green flash as it goes, the pillar of light
    const sunLow = el >= 0 ? 1 - sstep(0.02, 0.12, el) : 0;
    skyU.uLow.value = sunLow;
    skyU.uGreen.value = el >= 0 ? (1 - sstep(0.01, 0.03, el)) * sstep(0, 0.01, el) * (1 - grey) : 0; // (a flash: a second or two)
    const thin = sstep(0.28, 0.45, cover) * (1 - sstep(0.62, 0.82, cover)); // (thin high cloud: the ice that makes the pillar)
    skyU.uIce.value = Math.max(thin * 0.75, (bio.cold || 0) * 0.85 * (1 - grey)) * (el >= 0 ? sstep(0.01, 0.06, el) : sstep(0.02, 0.1, -el) * 0.6) * (1 - wx.dust);

    // the ring: where it stands from here, how much of it shows, and whether it is being played (heavens.js)
    const phi = latitude(pz), sp = sunRound(time, phi);
    skyU.uSunP.value.set(sp[0], sp[1], sp[2]);
    skyU.uRing.value.set(Math.sin(phi), Math.cos(phi), (1 - sstep(0.6, 1, cover) * 0.7) * (1 - wx.dust * 0.9) * (1 - 0.8 * burn), echoHour(time));

    // the air (airlight.js): lit toward the sun as the sky is, the mist lying on the low ground
    const A = AIR.uAirHalo.value, B = AIR.uAirBand.value;
    A.x = skyU.uHalo.value.r; A.y = skyU.uHalo.value.g; A.z = skyU.uHalo.value.b;
    const bk = dusk * 0.5 * (1 - cover * 0.6);
    B.x = skyU.uBand.value.r * bk; B.y = skyU.uBand.value.g * bk; B.z = skyU.uBand.value.b * bk;
    B.w = (bio.floor || 0) + 7;
    AIR.uAirSun.value.w = skyU.uGlow.value * 0.85 * (1 - cover * 0.8) * (1 - thick * 0.5);
    AIR.uAirFar.value.x = mix(mix(1500, 2900, day), 260, thick); AIR.uAirFar.value.y = mix(24, 260, thick);
    AIR.uAirFar.value.z = day * (1 - grey * 0.7) * (1 - wx.dust); AIR.uAirFar.value.w = AIR_END; // (the haze closes by here: past it the far land is coarse, airlight.js; the other world sets its own)
    AIR.uAirFar.value.x = mix(AIR.uAirFar.value.x, 820, lm * (1 - thick)); // (row behind row, each paler)
    AIR.uCloudA.value.w = mix(0.3, 0.5, day) * (1 - sstep(0.55, 0.9, cover)) * (1 - lea); // (the meadows have their own pools of light: leaLight.js)
    { const ly = Math.max(0.14, dir.y); AIR.uCloudB.value.x = dir.x / ly; AIR.uCloudB.value.y = dir.z / ly; }
    if (camera) {
      camV.copy(discDir).transformDirection(camera.matrixWorldInverse);
      Object.assign(AIR.uAirSun.value, { x: camV.x, y: camV.y, z: camV.z });
      camV.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
      Object.assign(AIR.uAirUp.value, { x: camV.x, y: camV.y, z: camV.z, w: camera.position.y });
    }

    waterU.uDay.value = day;
    waterU.uRain.value = wx.rain; waterU.uBrine.value = burn;
    waterU.uGold.value = el >= 0 ? sstep(0, 0.08, el) * (1 - sstep(0.18, 0.4, el)) * shade * (1 - wx.rain * 0.8) // a low sun: the road of glints
      : sstep(0.01, 0.07, -el) * (1 - sstep(0.35, 0.75, -el)) * 0.75 * shade * (1 - wx.rain * 0.9) * (1 - grey); // and by night the moon's own silver road on the sea
    waterU.uSunCol.value.copy(skyU.uDisc.value).multiplyScalar((el >= 0 ? sstep(0, 0.1, el) : 0.6 * sstep(0, 0.15, -el)) * shade); // (nothing at the horizon either way)

    light.amb.copy(AMB_NIGHT).lerp(AMB_DAY, day); // (under a grey sky less of it, and cooler)
    { const g = grey * 0.24 + storm * 0.2; light.amb.r *= 1 - g * 1.12; light.amb.g *= 1 - g; light.amb.b *= 1 - g * 0.8; }
    if (lm > 0.002) { const k = lm * mix(-0.3, 1, day) * (1 - 0.75 * dusk); light.amb.r *= 1 - 0.08 * k; light.amb.g *= 1 + 0.06 * k; light.amb.b *= 1 + 0.14 * k; light.amb.multiplyScalar(1 + 0.35 * lm * dusk * day); }
    if (lea > 0) light.amb.multiplyScalar(1 + 0.3 * lea * grey * day); // (a wide open land: under a grey sky it is still lit from all round) // (in shade it is the blue sky that lights it)
    light.amb.r += after * 0.2; light.amb.g += after * 0.145; light.amb.b += after * 0.135;
    light.sun.copy(key.color).multiplyScalar((key.intensity / Math.PI) * 0.53);
    light.hemiSky.copy(hemi.color).multiplyScalar(hemi.intensity / Math.PI); light.hemiGround.copy(hemi.groundColor).multiplyScalar(hemi.intensity / Math.PI); light.sunLin.copy(key.color).multiplyScalar(key.intensity / Math.PI);

    const nightVis = (1 - burn) * (1 - sstep(-0.16, 0, el)) * (1 - sstep(0.4, 0.8, cover)); // (from sunset into deep twilight: the brightest first, star_frag)
    skyU.uGalaxy.value = galaxy * (1 - sstep(-0.18, 0.02, el)) * (1 - sstep(0.4, 0.8, cover)); // (only once it is properly dark)
    starU.uOpacity.value = nightVis * (1 - skyU.uGalaxy.value * 0.9); // (the dark sky's own stars take over: the mirror shows those)
    stars.visible = nightVis > 0.01;
    if (camera) { stars.position.copy(camera.position); dome.position.copy(camera.position); }
  }
  apply(null);

  return {
    sun,
    light,
    /** the shadow box as it stands (the light in use): its middle, its sideways and upward axes, its half-width.
     *  Nothing whose light-space footprint misses it can throw a shadow into it (chunks.js leaves those out) */
    get shadowBox() { const sl = slots[cur]; return sl.focus ? { focus: sl.focus, lx: sl.lx, ly: sl.ly, ext: EXT } : null; },
    /** 0..1: the lantern turned up, seeing further into the dark */
    setLamp(k) { lamp = k; },
    /** 0..1: how dark-skied the land here is (the salt flat): the Milky Way by night */
    setGalaxy(k) { galaxy = k; },
    /** 0..1: how much of a great view this is (wondersView.js) */
    /** 0..1: how much of the great meadows' own light there is here (leaView.js): the sun low and from the side at any hour, all it does not reach sunk deep */
    setMeadow(k, b = 0) { lea = k; bow = b; }, get meadow() { return lea; }, /** (b: 0..1: how much of its rainbow, leaWeather.js) */
    setVista(k) { vista = k; water.scale.setScalar(1 + k * 1.3); }, // (the near water reaches out as far as the eye now does)
    /** the sky's uniforms, for a mirror that shows the same sky (sky.js SKY_COLOR) */
    skyUniforms: skyU,
    /** the water's uniforms (its time, day, sun colour) */
    waterUniforms: waterU,
    /** the water's plane itself (ocean.js lifts it into waves, and shades its underside) */
    water,
    get time() { return time; },
    /** 0..1: how much aurora is in the sky now (post.js eases its grain there) */
    get aurora() { return skyU.uAurora.value; },
    set time(t) { time = ((t % 1) + 1) % 1; apply(null); },
    /** keep in step with the shared world clock without an extra lighting pass */
    follow(t) { time = ((t % 1) + 1) % 1; },
    /** in-game clock: "9:40 AM", or "오전 9:40" in Korean */
    clock() {
      const mins = Math.floor(time * 24 * 60), h = Math.floor(mins / 60) % 24, m = mins % 60;
      const hm = (h % 12 || 12) + ':' + String(m).padStart(2, '0');
      return isKo ? (h < 12 ? '오전 ' : '오후 ') + hm : hm + (h < 12 ? ' AM' : ' PM');
    },
    /** bio: biome weights around the player; wx: weather state (weather.js) */
    update(dt, now, px, pz, py, camera, bio, wx) {
      time = (time + dt / DAY_LENGTH) % 1;
      // the cross-fade runs on the wall clock (the sun does too: main.js follows the shared world clock)
      const step = lastNow ? Math.min(0.5, Math.max(0, (now - lastNow) / 1000)) : 0;
      lastNow = now;
      if (nxt >= 0 && (fade += step / FADE) >= 1) { cur = nxt; nxt = -1; fade = 0; } // the cross-fade is done
      turn ^= 1; // (whose shadow map is drawn this frame, while the two cross-fade)
      skyU.uTime.value = now / 1000;
      starU.uPx.value = Math.min(devicePixelRatio, Q.pixelRatio);
      apply(camera, bio, wx, pz);
      waterU.uTime.value = now / 1000;
      // centre the shadow box a little ahead of the player, where the camera is looking
      base.set(px, py, pz);
      if (camera) {
        camera.getWorldDirection(camFwd); camFwd.y = 0;
        if (camFwd.lengthSq() > 1e-4) base.addScaledVector(camFwd.normalize(), EXT * 0.4);
      }
      for (const sl of slots) {
        if (sl.l.shadow.split && !sl.l.shadow.needsUpdate && sl.focus) continue; // (not its turn: it stays where its land was drawn from)
        // snap to whole shadow-map texels so the box sliding with the player doesn't make edges swim
        const u = base.dot(sl.lx), v = base.dot(sl.ly);
        focus.copy(base).addScaledVector(sl.lx, Math.round(u / texel) * texel - u).addScaledVector(sl.ly, Math.round(v / texel) * texel - v);
        sl.l.target.position.copy(focus);
        sl.l.position.copy(focus).addScaledVector(sl.lz, -SUN_BACK);
        (sl.focus || (sl.focus = new THREE.Vector3())).copy(focus);
      }
      water.position.set(Math.round(px / 50) * 50, Math.sin(now * 0.001) * 0.06, Math.round(pz / 50) * 50);
      ATMOS.wet.value = wx ? wx.wet : 0;
      ATMOS.snow.value = wx ? wx.snowCover : 0;
      ATMOS.rain.value = wx ? wx.rain : 0;
      ATMOS.skyTop.value.copy(zenith); ATMOS.skyHor.value.copy(skyU.uFogC.value); ATMOS.sunDir.value.copy(discDir); ATMOS.sunCol.value.copy(waterU.uSunCol.value);
    },
  };
}
