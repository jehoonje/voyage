// The grass close by, blade by blade (한 잎씩 서는 풀): the meadows', the woods', the blossom hills', and autumn's straw.
// Round the eye every tuft of it is drawn as real blades: narrow strips that taper to a point and curve over, each its own length, lean, colour and place. Farther out
// the painted cards of grass.js stand for them, the same tufts at the same places, thinning in blade by blade as
// these thin out, so there is no line between the two.
//   · gusts (GUST_GLSL) run over the land as patches of slow moving noise: whole patches bow, one after another, and
//     rise again, with a fast small tremble on top. The cards, the flowers and the reeds bow to the same gusts.
//   · light: a blade is lit by which way its face is turned, shines a little like wax, and lets a low sun through.
//   · cost: a blade is a solid strip with nothing cut out of it, so a phone's graphics chip draws what is in front
//     once and skips the rest (a cut-out card it must draw again and again). A tuft near by has many blades, farther
//     off fewer and wider ones, and only the tufts in view are sent at all (Cull, also used by grass.js).
import { SUN_SHADOW_W } from './sunShadow.js';
import * as THREE from 'three';
import { ATMOS } from './atmos.js';
import { DEW_HEAD } from './dew.js';
import { windTime } from './wind.js';
import { groundVersion, changedSince } from './homeGround.js';
import { LOOP, stale } from './curl/loop.js';
import { LEA_FIELDS } from './greatMeadows.js';
import { HEAVE, HEAVE_LIGHT, drawnUp } from './leaHeave.js';

/** the wind blows this way over the land (x, z), as it always has for the grass */
/** the little one that goes along (pets/): where it stands (x, z), and how far the grass gives way to it (0: there is none) */
export const PET_AT = { value: new THREE.Vector4() };
/* the grass about it stands low, and a strip of it toward the eye, or one would never see something so small in a meadow */
const PET_GLSL = /* glsl */ `
uniform vec4 uPet;
float petLow(vec2 at){ vec2 q = at - uPet.xy, e = normalize(cameraPosition.xz - uPet.xy + 1e-4); float l = dot(q, e); l *= l > 0. ? .4 : 1.; return 1. - uPet.z * .8 * (1. - smoothstep(.3, 1., length(vec2(l, dot(q, vec2(-e.y, e.x)))))); }`;
const leaO = LEA_FIELDS.map((f, i) => `#define LEA_O${i} vec2(${f.x.toFixed(1)}, ${f.z.toFixed(1)})`).join('\n');
export const GUST_GLSL = /* glsl */ `
${leaO}
#define LEA_FAR vec3(.86, .82, .95)
#define LEA_FOOT vec3(.8, .84, .72)
const vec2 WIND = vec2(.8, .6);
float gustH(vec2 i){ i = mod(i, 289.); return fract(sin(dot(i, vec2(12.9898, 78.233))) * 43758.5453); }
float gustN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(gustH(i), gustH(i + vec2(1., 0.)), f.x), mix(gustH(i + vec2(0., 1.)), gustH(i + 1.), f.x), f.y); }
/** how hard it gusts at p just now, 0 (a lull) .. 1: broad fronts some 25 m deep, ragged with smaller ones */
float gustAt(vec2 p, float t){
  float a = dot(p, WIND), b = dot(p, vec2(-WIND.y, WIND.x));
  return smoothstep(.36, .92, gustN(vec2((a - t * 5.) * .048, b * .027)) * .7 + gustN(vec2((a - t * 6.5) * .17 + 31., b * .1)) * .42);
}
/** the great meadows' long grass (greatMeadows.js): which way the wind has laid it at p (D), and p told as metres along the wind's own bending
 *  lines (x) and across them (y). Every field has a wind of its own, and in each it turns and swirls over the land, so the grass lies combed
 *  in long curves. (Told from the field's own middle, so the numbers stay small: LEA_FIELDS.) */
vec2 leaLay(vec2 p, out vec2 D){
  vec2 W, O;
  if (p.x > 0.) { if (p.y > 0.) { W = vec2(.8, .6); O = LEA_O0; } else { W = vec2(-.42, .907); O = LEA_O1; } }
  else if (p.y < 0.) { W = vec2(.94, -.341); O = LEA_O2; } else { W = vec2(-.7, -.714); O = LEA_O3; }
  vec2 q = p - O, X = vec2(-W.y, W.x);
  vec4 a = vec4(dot(q, vec2(.0098, .0061)) + 1.3, dot(q, vec2(-.0084, .0146)) + 4.1, dot(q, vec2(.0262, -.0149)) + .4, dot(q, vec2(.031, .0605)) + 2.2), s = sin(a), c = cos(a) * vec4(50., 27., 12., 5.2);
  // (across them first: a height whose level lines the grass lies along, so whatever is drawn stretched in these numbers follows D exactly)
  vec2 g = X + vec2(.0098, .0061) * c.x + vec2(-.0084, .0146) * c.y + vec2(.0262, -.0149) * c.z + vec2(.031, .0605) * c.w; D = vec2(g.y, -g.x);
  return vec2(dot(q, W) + sin(dot(q, vec2(.007, -.011)) + 2.) * 22., dot(q, X) + dot(s, vec4(50., 27., 12., 5.2)));
}
/** the waves the wind drives over it, 0 in a trough .. 1 on a crest, f: leaLay's: the blades bow by it, and the ground far beyond them,
 *  where no blade is drawn, is light and dark by it (leaGround.js, farland.js) */
vec3 leaGusts(vec2 f, float t){ return vec3(gustN(vec2((f.x - t * 6.5) * .05, f.y * .019)), gustN(vec2((f.x - t * 7.5) * .14 + 31., f.y * .06)), gustN(vec2((f.x - t * 8.5) * .37 + 7., f.y * .17))); }
float leaCrest(vec3 g){ return smoothstep(.3, .76, dot(g, vec3(.42, .4, .25))); }
/** how far (radians) the wind swings round from its way there: it is never one wind, whole patches of the grass turn with it, now this way, now that */
float leaSwirl(vec3 g){ return g.x * 1.1 + g.z * .3 - g.y * 1.4; }
float leaWave(vec2 f, float t){ return leaCrest(leaGusts(f, t)); }
/** how high the sward stands at f, 0..1: it grows in long soft mounds with hollows between them, drawn out along the wind (jehoon's picture of Jan 1) */
float leaMound(vec2 f){ return smoothstep(.16, .84, gustN(f * vec2(.082, .165) + 19.)); }
/** the light running along grass that lies over T, as along combed hair: 0..1 */
float leaSheen(vec3 T, vec3 L, vec3 V){ float t = dot(T, normalize(L + V)); return pow(max(0., 1. - t * t), 14.); }
${PET_GLSL}
`;

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
#ifdef SHEET
// (a whole square of blades far from the eye, sheetBlades.js: where each stands, how high the ground is there and what grows on it are looked up)
attribute vec4 aCell;  // the square's middle, x and z; its quarter turn (cosine, sine)
uniform vec4 uRing;    // m: its blades come in, one by one, from x to y, and are gone again from z to w
uniform vec2 uRank;    // at d m only the first uRank.x / d of them stand (1: all); y: how much wider they are
vec4 aOff; vec3 aCol; vec2 aSlope; float bloom = 0.;
//SHEET_AT
#else
attribute vec4 aOff;   // the tuft: world xyz, size
attribute vec3 aCol;   // its tint (blue below 0: autumn's straw; green below 0: the great meadows' fine grass; red below 0, too: its tall one, that goes in waves)
attribute vec2 aSlope; // the ground's rise per metre, x and z
#endif
attribute vec4 aB;     // the blade: which edge (-1, 0 the tip, 1), a random number (below 0: an old leaf low in the thatch), where it is gone (m), its length
attribute vec4 aF;     // which way it leans (x, z), how far it hangs over (radians), its width
uniform float uTime, uPart; uniform vec3 uPlayer, uAmb, uSun, uSunWay;
uniform vec3 uEyeFix; // (what is left over of the eye's place once it is a float: 40 km out that is millimetres, half a blade)
uniform vec2 uStraight; // (between these distances a blade's curve is drawn out to a straight one)
varying vec3 vCol, vWorld; varying vec3 vLit; varying vec2 vB;
${HEAVE_LIGHT}
${GUST_GLSL}
void main(){
  float t = position.y;
#ifdef SHEET
  float rnd = gustH(aCell.xy * .73); mat2 turn = mat2(aCell.z, -aCell.w, aCell.w, aCell.z);
  { vec2 p = turn * position.xz; float h, size, tallHere; vec3 tint; sheetAt(aCell.xy + p, h, aSlope, tint, size, tallHere, bloom);
    aOff = vec4(aCell.x, h - dot(p, aSlope), aCell.y, size); aCol = vec3(aB.y >= 0. && fract(aB.y * 71.7) < tallHere ? -tint.r : tint.r, -tint.g, tint.b); }
#else
  float rnd = gustH(aOff.xz * 7.3), a = rnd * 6.2831, c = cos(a), s = sin(a);
  mat2 turn = mat2(c, -s, s, c);
#endif
  vec2 at = turn * position.xz, f = turn * aF.xy;
  float old = step(aB.y, 0.), r1 = fract(rnd * 13.7 + abs(aB.y)), r2 = fract(rnd * 41.3 + abs(aB.y) * 7.1);
  vec3 foot = vec3(at.x, dot(at, aSlope), at.y), root = aOff.xyz + foot;
  float fine = step(aCol.g, 0.), tall = step(aCol.r, 0.);
  vec3 near = aOff.xyz - cameraPosition - uEyeFix + foot; // (from the eye: all the blade's own small lengths are added to this, not to a place 40 km out)
  vec3 eye = -near;
  float d = length(eye);
  // thinning out: a blade narrows away to nothing by its own distance, and those left are wider to cover for it
#ifdef SHEET
  float rk = fract(aB.y * 913.7 + rnd), r0 = mix(uRing.x, uRing.y, rk), r9 = mix(uRing.z, uRing.w, rk);
  float show = smoothstep(r0 * .92, r0, d) * (1. - smoothstep(r9 * .92, r9, d)) * smoothstep(0., .1, uRank.x / d - aB.z) * uRank.y;
  if (show < .02 || aOff.w < .03) { gl_Position = vec4(2., 2., 2., 1.); return; }
#else
  float show = 1. - smoothstep(aB.z * .78, aB.z, d);
#endif
  // looked down on, blades are only their tips and the soil shows: there they splay out wider and lie lower, and the
  // old leaves under them spread
  float steep = smoothstep(.4, .92, eye.y / d), hvL = 1., up2 = 0.;
  if (fine > .5 && uHvA.w > 0.) { vec2 hg; float hh = heaveSum(root.xz - cameraPosition.xz, uHvA, uHvB, uHvC, hg); hvL = heaveLit(hh, hg, uSunWay); up2 = smoothstep(.04, .42, -dot(hg, eye.xz) / d); up2 *= 1. - old; steep = max(steep, up2 * .8); } // (on the great meadows' waves a slope stands up to the eye, and is looked down on like level ground from above)
  float w = aF.w * (.9 + d * mix(.2, .11, old)) * show * (1. + steep * mix(.45, .7, old) + up2 * .55) * (1. - fine * mix(.4, .5, tall) * smoothstep(9., 2., d));
  float len = aOff.w * aB.w * (.8 + .4 * r2);
  // how it bends: its own hang, the gust, the tremble, and whoever walks (or drives) through
  float gust = gustAt(root.xz, uTime);
  float shake = sin(uTime * (4.2 + 2.6 * r1) + r2 * 6.28 + dot(root.xz, vec2(.9, .7))) * (.05 + .13 * gust);
  vec2 b = f * (aF.z * (.7 + .6 * r2) + steep * .5) + WIND * (gust * (.75 + .35 * r1) + .1) + vec2(-WIND.y, WIND.x) * shake + WIND * shake * .6;
  float wave = 0., mound = .6;
  vec2 LD = WIND; float comb = 0.;
  if (tall > .5) { // the great meadows': every blade laid over the way the wind goes there, and down the hill, further as a wave goes over
    vec2 lf = leaLay(root.xz, LD); LD -= aSlope * .8; LD /= max(length(LD), .35);
    vec3 gs = leaGusts(lf, uTime); wave = leaCrest(gs);
#ifdef SHEET
    comb = (gustN(vec2(lf.x * .026, lf.y * .3)) - .5) * .7 + (gustN(vec2(lf.x * .09, lf.y * 1.1 + 7.)) - .5) * .6; comb *= smoothstep(25., 90., d); len *= 1. + comb * .5; // (combed in locks, light and dark, long after a single blade can be told from the next)
#endif
    mound = leaMound(lf); len *= .74 + .6 * mound;
    float sw = leaSwirl(gs) * (.85 + .7 * wave), cs = cos(sw), sn = sin(sw); LD = vec2(LD.x * cs - LD.y * sn, LD.x * sn + LD.y * cs);
    b = f * (aF.z * .26 + up2 * .8) + LD * (.72 + 1.0 * wave + .28 * r1) + vec2(-LD.y, LD.x) * (shake * .5 + (r2 - .5) * .3) + LD * shake * .4;
  }
  vec2 away = root.xz - uPlayer.xz; float ad = length(away);
  float push = 1. - smoothstep(.25, max(1.25, uPart * 1.7), ad);
  b = b * (1. - push * .6) + (ad > .001 ? away / ad : vec2(0.)) * push * 1.35;
  if (uPart > 0.) len *= .12 + .88 * smoothstep(uPart * .5, uPart, ad); // pressed flat under the ride
  if (uPet.z > 0.) len *= petLow(root.xz);
  float m = max(length(b), .04); vec2 dir = b / m; m = min(m, 1.8);
#ifdef SHEET
  { float far = smoothstep(30., 220., d); m *= 1. - .42 * far; len *= 1. + .55 * far; } // (seen from there a sward is its tips: they stand up a little more, and are longer, or they would be lost in the ground)
#endif
  // an even curve: .25 of the bend at the root, all of it at the tip (the way along it, summed up)
  float th = m * (.25 + .75 * t), k = len / (.75 * m);
  vec2 way = vec2(cos(.25 * m) - cos(th), sin(th) - sin(.25 * m)) * k, tipAt = vec2(cos(.25 * m) - cos(m), sin(m) - sin(.25 * m)) * k;
  way = mix(way, tipAt * t, smoothstep(uStraight.x, uStraight.y, d)); // (so the far level's one-piece blades take over unseen)
  vec3 q = near + vec3(dir.x * way.x, way.y, dir.y * way.x);
#ifdef SHEET
  q.y += .5 * smoothstep(40., 170., d); // (nor does it matter there that they stand a hand's breadth clear of a hill that is drawn flat between its corners)
#endif
  if (fine > .5) q.y += way.x * dot(dir, aSlope) * (dot(dir, aSlope) > 0. ? 1. : .7); // (the great meadows' long grass lies along the hill, whichever way that goes: blown uphill it would lie in the ground)
  // its width: across its own face, turned somewhat to the eye so it is never only an edge
  vec2 across = vec2(-f.y, f.x), ev = normalize(eye.xz + 1e-4), pv = vec2(-ev.y, ev.x);
  across = normalize(mix(across, dot(pv, across) < 0. ? -pv : pv, .3 + .45 * smoothstep(3., 12., d)));
  vec3 side = vec3(across.x, 0., across.y);
#ifdef SHEET
  side.y = dot(across, aSlope); // (so broad a blade follows the hill across itself as well)
#endif
  q += side * aB.x * w * (t < .3 ? .85 + .5 * t : 1. - (t - .3) * .7);
#ifdef SHEET
  bool petal = fract(aB.y * 57.31) < bloom; // (a daisy's head, or a few of them together: a white fleck over the grass)
  if (petal) { float wd = max(.045, d * .0016) * min(show, 1.); q = near + vec3(LD.x * .1, .36 + .22 * r2 + wd * t * 1.5, LD.y * .1) + side * aB.x * wd; }
#endif
  vec3 tang = vec3(dir.x * sin(th), cos(th), dir.y * sin(th));
  vec3 p = cameraPosition + q;
  vec3 n = cross(side, tang); n = dot(n, n) > 1e-4 ? normalize(n) : vec3(0., 1., 0.); vec3 toEye = normalize(-q);
  if (dot(n, toEye) < 0.) n = -n;
  n = normalize(n + side * aB.x * .45);
  // its colour: from deep to light green, some of them dry; dark at the root, light toward the tip, now and then a dry tip
  float straw = step(aCol.b, 0.);
  vec3 col = mix(mix(vec3(.2, .33, .12), vec3(.42, .54, .215), r1), mix(vec3(.5, .36, .17), vec3(.71, .6, .35), r1), straw);
  col = mix(col, mix(vec3(.64, .57, .33), r1 > .6 ? vec3(.57, .36, .19) : vec3(.8, .71, .47), straw), max(step(.95 - .05 * straw, r2) * .75, step(.78, r2) * smoothstep(.7, 1., t) * .5) * (1. - old) * (1. - .8 * fine)); // (autumn's: some rust, some bleached)
  col *= mix(mix(mix(mix(.3, .44, max(straw, steep)), .66, fine * (1. - tall * .55)), 1., smoothstep(0., .55, t)) * (1. + .16 * t * t), .5 + .5 * t * r2 + .3 * fine * (1. - tall), old);
  vCol = col * abs(aCol) * (1. + .15 * gust * t * t) * (1. + (.44 - .12 * tall) * fine); // (bowed, it shows its paler side)
  vCol *= hvL;
  if (tall > .5) vCol *= (.64 + .66 * wave) * (.64 + .48 * t) * (.74 + .4 * mound); // (and so a whole wave of it does: light and dark run over the field)
#ifdef SHEET
  { float far = smoothstep(40., 260., d); vCol *= mix(1., (1. + .9 * (1. - t)) * .92, far * .8); vCol *= 1. + comb * .85; } // (its dark foot is lost to the eye with distance)
  if (petal) vCol = vec3(1.02, 1.05, 1.);
#endif
  float up = min(1., t * 1.15), nl = dot(n, uSunWay);
#ifdef SHEET
  if (petal) up = 1.1;
#endif
  vec3 hv = normalize(uSunWay + toEye);
  vLit = vec3(.65 + .5 * up,                                             // the sky's light on it
    (.5 + .4 * smoothstep(-.35, .85, abs(nl) * .85 + nl * .15) + .3 * max(uSunWay.y, 0.)) * (.8 + .3 * up), // the sun's (it shines through a blade too)
    pow(max(dot(n, hv), 0.), 26.) * .34 * up * (.5 + gust));             // and its wax shining
  vWorld = p; vB = vec2(aB.x, t);
  vec4 mvPosition = vec4(mat3(viewMatrix) * q, 1.);
  gl_Position = projectionMatrix * mvPosition;
#ifdef SHEET
  gl_Position.z += projectionMatrix[3][2] * 2.5 * smoothstep(50., 200., d) / d; // (told as if a step or two nearer than it is: a blade less than a dot wide is so thin a triangle that a graphics chip gets its depth some metres wrong out there, and whole patches were lost behind the ground)
#endif
  vec4 worldPosition = vec4(p, 1.);
  vec3 transformedNormal = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
  #include <shadowmap_vertex>
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${SUN_SHADOW_W}
uniform vec3 uAmb, uSun; uniform vec4 uFire; uniform vec3 uSunWay;
${DEW_HEAD}
varying vec3 vCol, vWorld; varying vec3 vLit; varying vec2 vB;
void main(){
  // (a blade finer than a pixel is drawn from beside itself, and what runs along it overshoots there: kept to what can be, or it sparkles)
  vec3 bCol = clamp(vCol, 0., 1.1), bLit = clamp(vLit, 0., 1.5); vec2 bB = clamp(vB, vec2(-1., 0.), vec2(1.));
#if defined( SHEET ) && defined( USE_SHADOWMAP )
  float sunLit = receiveShadow ? sunShadowW() : clamp(vCloudSh, 0., 1.); // (out past the sun's shadow maps: the hills' and the clouds' shadows alone)
#else
  float sunLit = sunShadowW();
#endif
  vec3 lit = uAmb * bLit.x + uSun * sunLit * bLit.y;
#ifdef USE_FOG
  // with the sun behind it, the light comes through, warm and yellow-green (as the cards have it: grass.js)
  float thru = pow(max(dot(normalize(vFogPos), uAirSun.xyz), 0.), 3.) * bB.y;
  lit += uSun * sunLit * thru * vec3(.95, .86, .34);
#endif
  float fd = distance(vWorld, uFire.xyz);
  lit += vec3(1., .55, .25) * uFire.w / (1. + fd * fd * .3);
  vec3 gc = bCol * (.86 + .28 * smoothstep(0., .8, abs(bB.x))); // its keel: a darker fold up the middle
  gc = mix(vec3(dot(gc, vec3(.3, .59, .11))), gc, .9);
  gc *= 1. - .1 * uDew * (1. - uFrost);
  gc = mix(gc, vec3(.82, .88, .94), uFrost * uDew * (.3 + .55 * bB.y));
  gl_FragColor = vec4(gc * lit * 1.24 + uSun * sunLit * bLit.z * vec3(.95, 1., .8), 1.);
#ifndef SHEET
  gl_FragColor.rgb += dewLight(vWorld, uSunWay, uSun * 1.4, sunLit);
#endif
  #include <fog_fragment>
}`;
export const BLADE_SHADERS = { 'meadow-blades': [VERT, FRAG] };
/** the same blades, but their places looked up from a picture of the land: glsl gives void sheetAt(vec2 p, out float h, out vec2 rise, out vec3 tint, out float size, out float tall, out float bloom) */
export const sheetShaders = (glsl) => ['#define SHEET\n' + VERT.replace('//SHEET_AT', glsl), '#define SHEET\n' + FRAG];

let seed = 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** one tuft's blades: `count` of them, each `segs` pieces long (the last a point), and `thatch` old leaves lying low
 *  and dark between them, one triangle each, so the soil hardly shows. Blade i is the same blade in every geometry made
 *  here, so a tuft with fewer blades is some of the fuller one's own. cut(i), old(i): where blade (or old leaf) i is gone (m). */
function tuftGeometry(count, segs, cell, cut, thatch, old) {
  seed = 4242;
  const pos = [], ab = [], af = [], idx = [];
  const HEARTS = 7, hearts = []; // (blades grow in bunches, fanning out of each)
  for (let k = 0; k < HEARTS; k++) hearts.push([(rnd() - 0.5) * cell * 1.1, (rnd() - 0.5) * cell * 1.1]);
  const blade = (x, z, fa, n, r1, gone, len, hang, w) => {
    const b = pos.length / 3, fx = Math.cos(fa), fz = Math.sin(fa);
    for (let s = 0; s <= n; s++) {
      const t = s / n, tip = s === n, q = b + s * 2;
      for (const e of tip ? [0] : [-1, 1]) { pos.push(x, t, z); ab.push(e, r1, gone, len); af.push(fx, fz, hang, w); }
      if (tip) idx.push(q - 2, q - 1, q); else if (s) idx.push(q - 2, q - 1, q, q, q - 1, q + 1);
    }
  };
  for (let i = 0; i < count; i++) {
    const h = hearts[i % HEARTS], a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * cell * 0.34;
    blade(h[0] + Math.cos(a) * r, h[1] + Math.sin(a) * r, a + (rnd() - 0.5) * 1.8, segs, 0.001 + rnd() * 0.998, cut(i), 0.38 + 0.62 * rnd(), 0.25 + rnd() * 0.85, 0.0062 + rnd() * 0.0052);
  }
  seed = 777;
  for (let i = 0; i < thatch; i++) blade((rnd() - 0.5) * cell * 1.25, (rnd() - 0.5) * cell * 1.25, rnd() * Math.PI * 2, 1, -0.001 - rnd() * 0.998, old(i), 0.22 + rnd() * 0.2, 1.1 + rnd() * 0.5, 0.034 + rnd() * 0.022);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aB', new THREE.Float32BufferAttribute(ab, 4));
  g.setAttribute('aF', new THREE.Float32BufferAttribute(af, 4));
  g.setIndex(idx);
  return g;
}

/** which of a field's tufts the eye can see: the four sides of the view, and how far each tuft is from the eye */
export class Cull {
  constructor() { this.m = new THREE.Matrix4(); this.last = new Float32Array(16); this.p = new Float32Array(16); this.x = this.y = this.z = 0; this.turn = 0; }
  /** take the camera's view; true when it has moved since the last time */
  look(camera) {
    const e = this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements, L = this.last;
    let moved = false;
    for (let i = 0; i < 16; i++) if (Math.abs(e[i] - L[i]) > 1e-5 * (1 + Math.abs(L[i]))) { moved = true; break; }
    if (HEAVE.amp > 0) moved = true; // (the land moves, if the eye does not)
    if (!moved) return false;
    for (let i = 0; i < 16; i++) L[i] = e[i];
    const w = camera.matrixWorld.elements; this.x = w[12]; this.y = w[13]; this.z = w[14];
    for (let k = 0; k < 4; k++) { // left, right, bottom, top
      const c = k >> 1, sg = k & 1 ? -1 : 1, a = e[3] + sg * e[c], b = e[7] + sg * e[4 + c], d = e[11] + sg * e[8 + c], q = e[15] + sg * e[12 + c], l = Math.hypot(a, b, d) || 1;
      this.p[k * 4] = a / l; this.p[k * 4 + 1] = b / l; this.p[k * 4 + 2] = d / l; this.p[k * 4 + 3] = q / l;
    }
    this.turn++;
    return true;
  }
  /** may anything within r m of the upright line at (x, z), so much (tall: m) over or under the eye at the most, be in view? (asked first: no height need be known) */
  may(x, z, r, tall) {
    tall += HEAVE.slack;
    const p = this.p, y = this.y;
    return p[0] * x + p[1] * y + p[2] * z + p[3] > -r - Math.abs(p[1]) * tall && p[4] * x + p[5] * y + p[6] * z + p[7] > -r - Math.abs(p[5]) * tall;
  }
  /** is a ball of radius r at (x, y, z) in view? */
  sees(x, y, z, r) {
    if (HEAVE.amp > 0) { y += drawnUp(x, z); r = r * 1.5 + 1; } // (the great meadows' waves: where it is drawn)
    const p = this.p;
    return p[0] * x + p[1] * y + p[2] * z + p[3] > -r && p[4] * x + p[5] * y + p[6] * z + p[7] > -r
      && p[8] * x + p[9] * y + p[10] * z + p[11] > -r && p[12] * x + p[13] * y + p[14] * z + p[15] > -r;
  }
}

const instanced = (g, n) => {
  const at = {};
  for (const [k, size] of [['aOff', 4], ['aCol', 3], ['aSlope', 2]]) g.setAttribute(k, at[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  return at;
};

/**
 * The field of blades round the eye. cellAt(cx, cz, out) gives a cell's tuft as grass.js has it: out = { x, y, z, scale,
 * r, g, b, sx, sz } (scale 0: none that is drawn in blades). reach: how far they go (m). part: the ride's (grass.js).
 */
export function createBlades(scene, { spacing, reach, levels: LV, thatch = 40, part, cellAt }) {
  const grid = Math.ceil((reach + spacing) / spacing) * 2, N = grid * grid;
  // LV: [how far a level goes (m), how many blades a tuft has in it, how many pieces a blade], near to far. The blades a
  // level has over the next one's are gone, one by one, before it ends; the last level's go at the end of the reach.
  const cut = (i) => {
    let k = LV.length - 1; while (k > 0 && i >= LV[k][1]) k--;
    const [far, n] = LV[k], less = k + 1 < LV.length ? LV[k + 1][1] : 0, near = k ? LV[k - 1][0] : far * 0.5;
    return far - (far - Math.max(near, far * 0.6)) * ((i - less) / (n - less));
  };
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, THREE.UniformsLib.lights, {
    uPlayer: { value: new THREE.Vector3() }, uAmb: { value: new THREE.Color(0x8c8c8c) }, uSun: { value: new THREE.Color(0x737373) }, uFire: { value: new THREE.Vector4(0, -999, 0, 0) }, uEyeFix: { value: new THREE.Vector3() },
    uStraight: { value: new THREE.Vector2(LV[LV.length - 2][0] * 0.72, LV[LV.length - 2][0] * 0.96) },
  }]);
  uniforms.uTime = windTime; uniforms.uSunWay = ATMOS.sunDir; uniforms.uDew = ATMOS.dew; uniforms.uFrost = ATMOS.frost; uniforms.uPart = part; uniforms.uPet = PET_AT;
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, fog: true, lights: true, side: THREE.DoubleSide });
  // (the old leaves lying low: all of them in the first level, fewer in each after it)
  const lying = [thatch, Math.round(thatch * 0.65), Math.round(thatch * 0.35), 0];
  const old = (i) => { let k = 2; while (i >= lying[k]) k--; return LV[k][0] * (1 - 0.25 * (i - lying[k + 1]) / (lying[k] - lying[k + 1])); };
  const levels = LV.map(([far, count, segs], k) => {
    const last = k === LV.length - 1, max = last ? N : Math.min(N, Math.ceil(Math.PI * ((far + 1.6) / spacing) ** 2));
    const geo = tuftGeometry(count, segs, spacing, cut, lying[k], old);
    const at = instanced(geo, max), mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'grass'; // (?perf and ?bench know it by this)
    scene.add(mesh);
    return { geo, mesh, max, at, n: 0, far2: last ? Infinity : (far + 0.7) ** 2 };
  });
  const cellX = new Int32Array(N).fill(1 << 30), cellZ = new Int32Array(N).fill(1 << 30);
  const D = new Float32Array(N * 9); // x y z size, tint, slope
  const out = { x: 0, y: 0, z: 0, scale: 0, r: 0, g: 0, b: 0, sx: 0, sz: 0 };
  let lastKey = NaN, dirty = true, seen = -1, on = true, homesSeen = groundVersion(), loopV = LOOP.v;
  return {
    reach, levels,
    set visible(v) { on = v; for (const l of levels) l.mesh.visible = v; },
    setLight(amb, sun, fire) {
      uniforms.uAmb.value.copy(amb); uniforms.uSun.value.copy(sun);
      if (fire) uniforms.uFire.value.set(fire.x, fire.y + 0.5, fire.z, fire.strength); else uniforms.uFire.value.w = 0;
    },
    player(x, z) { uniforms.uPlayer.value.set(x, 0, z); },
    /** the tufts of the cells round (ex, ez), the eye: only those that came in since the last time are worked out */
    fill(ex, ez) {
      const fx = ex / spacing, fz = ez / spacing, key = Math.floor(fx * 2) * 65536 + Math.floor(fz * 2);
      if (homesSeen !== groundVersion()) { // a house came or went: its ground is planted anew (homeGround.js)
        for (const h of changedSince(homesSeen)) for (let i = 0; i < N; i++) if (Math.abs(cellX[i] * spacing - h.x) < 12 && Math.abs(cellZ[i] * spacing - h.z) < 12) { cellX[i] = 1 << 30; lastKey = NaN; }
        homesSeen = groundVersion();
      }
      if (loopV !== LOOP.v) { loopV = LOOP.v; const e = reach + 3; if (stale(ex - e, ez - e, ex + e, ez + e)) { cellX.fill(1 << 30); lastKey = NaN; } } // (the ring's seam: curl/loop.js)
      if (key === lastKey) return;
      lastKey = key;
      for (let i = 0; i < N; i++) {
        const gx = i % grid, gz = (i / grid) | 0, cx = gx + grid * Math.round((fx - gx) / grid), cz = gz + grid * Math.round((fz - gz) / grid);
        if (cx === cellX[i] && cz === cellZ[i]) continue;
        cellX[i] = cx; cellZ[i] = cz; dirty = true;
        cellAt(cx, cz, out);
        const k = i * 9; D[k] = out.x; D[k + 1] = out.y; D[k + 2] = out.z; D[k + 3] = out.scale;
        if (out.scale) { D[k + 4] = out.r; D[k + 5] = out.g; D[k + 6] = out.b; D[k + 7] = out.sx; D[k + 8] = out.sz; }
      }
    },
    /** send the tufts in view: near ones to the full geometry, the others to the light one */
    show(cull) {
      uniforms.uEyeFix.value.set(cull.x - Math.fround(cull.x), cull.y - Math.fround(cull.y), cull.z - Math.fround(cull.z));
      if (!on || (!dirty && seen === cull.turn)) return;
      dirty = false; seen = cull.turn;
      for (const L of levels) L.n = 0;
      const R = reach + 0.7;
      for (let i = 0; i < N; i++) {
        const k = i * 9, size = D[k + 3];
        if (!size) continue;
        const x = D[k], y = D[k + 1], z = D[k + 2], dx = x - cull.x, dy = y - cull.y, dz = z - cull.z, dd = dx * dx + dy * dy + dz * dz;
        if (dd > R * R || !cull.sees(x, y + 0.45, z, 1.5)) continue;
        let q = 0; while (dd > levels[q].far2 || levels[q].n >= levels[q].max) q++;
        const L = levels[q], n = L.n++;
        const { aOff, aCol, aSlope } = L.at;
        aOff.array[n * 4] = x; aOff.array[n * 4 + 1] = y; aOff.array[n * 4 + 2] = z; aOff.array[n * 4 + 3] = size;
        aCol.array[n * 3] = D[k + 4]; aCol.array[n * 3 + 1] = D[k + 5]; aCol.array[n * 3 + 2] = D[k + 6];
        aSlope.array[n * 2] = D[k + 7]; aSlope.array[n * 2 + 1] = D[k + 8];
      }
      for (const L of levels) {
        L.geo.instanceCount = L.n;
        if (L.n) for (const a of Object.values(L.at)) { a.clearUpdateRanges(); a.addUpdateRange(0, L.n * a.itemSize); a.needsUpdate = true; }
      }
    },
  };
}
