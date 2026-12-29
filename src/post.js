// Full-screen finishing pass, aiming at a soft "dreamlike" film look:
// dusk split-toning (violet shadows, warm highlights), gentle contrast,
// a fine ordered dither + grain for texture, and a vignette.
// Under the sea (underwater.js: setUnder) it also takes the colour out with depth (reds first, then greens), lets the
// bright bits bloom (a lure's glow, the sun's window overhead) and softens what is well before or beyond the diver
// (depth of field, read from the scene's depth: the target carries a depth texture only while under).
//
// The light, before any of that, as an eye or a lens takes it:
//   · the scene is drawn into half floats, so a sun, a glint on the sea or a rune can be brighter than white (where the
//     device can: otherwise as before)
//   · what is brighter than white spills over (bloom): halved down five times over and gathered up again, so a small
//     glint has a small halo and the sun a wide one
//   · the sun's shafts: the open sky is marked in the picture (sky.js writes alpha 0 there); the light of it round the
//     sun is drawn out away from the sun, and whatever stands in the way — a ridge, a trunk, a cloud's edge — leaves
//     its dark lane in the haze
//   · the eye opens in the dark and narrows in the light, over a second or two: out from under the trees the meadow is
//     too bright for a moment (one texel that remembers how bright the picture was)
//   · highlights roll off toward white as film's do, instead of stopping dead
//
// The light (Settings → Graphics: on but for Low): what light does in air on its way to the eye, from the depth of
// each pixel and where the sun (or the moon) stands —
//   · the air between you and the land scatters sunlight toward you, much more of it near the sun's direction
//     (Henyey–Greenstein, g ≈ 0.75, as haze does): the far land glows golden toward a low sun, stays cool away from it;
//   · contact shade (ambient occlusion): where things meet — a trunk and the ground, a rock half sunk, the folds of a
//     bush — less of the sky's light gets in, so it is darker there (a short-range estimate from the depth: points
//     close round each one, how much of its open half they fill);
//   · in mist and fog with the sun (or the moon) behind you: the fogbow — the rainbow of droplets too small to part the
//     colours, so a broad white arc at ~38° round the point opposite the sun, faintly red outside, bluish inside — and
//     round that point itself the glory, small coloured rings (diffraction: each colour's rings a little wider than
//     the one before, red widest);
//   · over hot ground (the desert, the salt flats by day) the air near the ground is thinner and bends light back
//     up: far off, just under the horizon, the ground shows the sky above it upside down — the "water" of a mirage,
//     shimmering, that is never there when you reach it (an inferior mirage); and the air over it wavers;
//   · the dazzle of standing in a sky lens' burning spot;
//   · a hidden way over to another land (roll/gateView.js): the air standing in it bends what is seen through it, and
//     here and there lets the other land through. The picture is only looked up elsewhere in itself: no pass of its own.
// (The halos and the shafts are the ones above.)
import * as THREE from 'three';
import { Q } from './quality.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

const VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const FRAG = /* glsl */ `
uniform sampler2D tDiffuse, tDepth;
uniform float uTime, uCell, uLevels, uDusk, uNight, uAurora;
uniform sampler2D tBloom, tShaft, tEye;
uniform float uBloom, uShaft, uExpose; uniform vec3 uShaftC;
uniform float uUnder, uDepth, uNear, uFar, uFocus, uFogFar;
uniform vec3 uTint, uUpView;
uniform vec2 uTexel, uTan;
uniform sampler2D tAO;
uniform vec2 uAOTexel;
uniform float uAO;
uniform float uLightOn, uMie, uHaze, uGlare, uMist, uHeat, uDaze;
uniform vec3 uSunView, uSunCol;
varying vec2 vUv;
float viewZ(float d){ float z = d * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
vec3 underSea(vec3 c){
  // depth of field: sharp round the diver (uFocus away), softer before and well beyond
  float z = viewZ(texture2D(tDepth, vUv).x);
  float coc = clamp((abs(z - uFocus) - 6.) / (z * .9 + 8.), 0., 1.) * .75; // (gentle: what is well off goes soft)
  if (coc > .02) {
    vec3 acc = c; float wsum = 1.;
    for (int i = 0; i < 12; i++) {
      float fi = float(i), a = fi * 2.39996, r = sqrt((fi + .5) / 12.) * coc * 5.;
      vec2 o = vec2(cos(a), sin(a)) * r * uTexel;
      float zz = viewZ(texture2D(tDepth, vUv + o).x);
      float w = zz > uFocus - .5 ? 1. : .35; // (what stands in front of the focus bleeds less)
      acc += texture2D(tDiffuse, vUv + o).rgb * w; wsum += w;
    }
    c = mix(c, acc / wsum, min(1., coc * 1.3));
  }
  // bloom: the bright bits bleed into the dark round them
  vec3 bl = vec3(0.);
  for (int i = 0; i < 8; i++) {
    float a = float(i) * .7854;
    vec2 o = vec2(cos(a), sin(a)) * uTexel;
    bl += max(texture2D(tDiffuse, vUv + o * 5.).rgb - .78, 0.) + max(texture2D(tDiffuse, vUv + o * 13.).rgb - .78, 0.) * .7;
  }
  c += bl * .22;
  // the water's haze is not one colour: brighter looking up toward the light, darker looking down into the deep
  float ry = dot(normalize(vec3((vUv * 2. - 1.) * uTan, -1.)), uUpView);
  float far = clamp(z / max(uFogFar, 1.), 0., 1.);
  c *= mix(vec3(1.), mix(vec3(.5, .58, .78), vec3(1.25, 1.62, 1.58), ry * .5 + .5), far * .85); // (up toward the light it pales to cyan; down, a deeper blue)
  // the sea takes the colour out with depth: reds go first, then greens, leaving blue
  c *= exp(-uDepth * vec3(.05, .017, .008));
  c = mix(c, uTint * (.6 + 1.4 * dot(c, vec3(.3, .6, .1))), .14);
  return c;
}
float bayer4(vec2 p){
  // 4×4 Bayer = 4·M2(low bits) + M2(high bits), with M2 = [0 2; 3 1]
  vec2 i = mod(floor(p), 4.);
  vec2 lo = mod(i, 2.), hi = floor(i / 2.);
  float a = lo.x + lo.y * 2.;
  float b = hi.x + hi.y * 2.;
  float m2a = a == 0. ? 0. : a == 1. ? 2. : a == 2. ? 3. : 1.;
  float m2b = b == 0. ? 0. : b == 1. ? 2. : b == 2. ? 3. : 1.;
  return (m2a * 4. + m2b) / 16.;
}
// no number at all (a slip in some shader, which the filter would spread over nine pixels): take what lies beside it
bool lost(vec3 c){ float s = dot(c, vec3(1.)); return !(s > -1e4 && s < 1e5); }
// the light in the air (see the top of the file)
vec3 airLight(vec3 c){
  float d = texture2D(tDepth, vUv).x;
  float z = viewZ(d);
  vec3 ray = normalize(vec3((vUv * 2. - 1.) * uTan, -1.));
  float mu = dot(ray, uSunView);
  // Henyey–Greenstein, normalised to 1 straight at the sun
  const float g = .75;
  float hg = pow((1. - g) * (1. - g) / (1. + g * g - 2. * g * mu), 1.5);
  float sky = step(.999997, d);
  // contact shade (quarter size, softened as it is read)
  float ao = (texture2D(tAO, vUv + uAOTexel * vec2(-.5, -.5)).r + texture2D(tAO, vUv + uAOTexel * vec2(.5, -.5)).r
            + texture2D(tAO, vUv + uAOTexel * vec2(-.5, .5)).r + texture2D(tAO, vUv + uAOTexel * vec2(.5, .5)).r) * .25;
  c *= mix(1., ao, uAO);
  float air = (1. - exp(-z / max(uHaze, 1.))) * (1. - sky);
  c += uSunCol * hg * air * uMie;
  // the fogbow and the glory, in the mist (see the top of the file)
  if (uMist > .01) {
    float th = acos(clamp(-mu, -1., 1.)) * 57.29578; // degrees from the point opposite the light
    float w = mix(air, 1., sky) * uMist;
    float bow = smoothstep(31., 35.5, th) * (1. - smoothstep(39.5, 42.5, th));
    vec3 bc = vec3(1.) + vec3(.3, -.04, -.22) * smoothstep(37.5, 41.5, th) + vec3(-.18, .02, .22) * (1. - smoothstep(32., 35., th));
    vec3 rings = .5 + .5 * cos(6.2832 * th / (vec3(1.75, 1.45, 1.2)));
    float glory = exp(-th / 2.2) * step(th, 9.);
    c += uSunCol * (bc * bow * .22 + rings * glory * .5) * w;
  }
  return c;
}
// the mirage and the heat haze over hot ground (see the top of the file)
vec3 mirage(vec3 c){
  float d = texture2D(tDepth, vUv).x;
  float z = viewZ(d);
  vec3 ray = normalize(vec3((vUv * 2. - 1.) * uTan, -1.));
  float el = dot(ray, uUpView); // how far above (or below) the horizon this pixel looks
  float far = smoothstep(70., 160., z) * (1. - step(.999997, d));
  float band = smoothstep(-.045, -.012, el) * (1. - smoothstep(-.004, .002, el));
  float k = far * band * uHeat;
  if (k < .01) return c;
  vec3 rr = ray - 2. * el * uUpView; // the ray bent back up: the sky (and the far land) just above the horizon
  float wob = sin(vUv.x * 160. + uTime * 7.) * sin(vUv.y * 90. - uTime * 5.) * .0015;
  vec2 uv = (rr.xy / -rr.z) / uTan * .5 + .5 + vec2(wob, wob * .6);
  if (rr.z > -.01 || uv.y > 1. || uv.y < 0.) return c;
  vec3 m = texture2D(tDiffuse, uv).rgb;
  return mix(c, m, k * .85);
}
// the hidden way over (see the top of the file): an upright oval of air, O before the eye, X and Y its axes (over its half
// sizes) and N what it faces, all as the camera sees them. uGate: how much of it shows, how far it has taken the whole view,
// how much of the other land comes through, and whether there is the scene's depth to go by
uniform vec4 uGate; uniform vec3 uGateO, uGateX, uGateY, uGateN; uniform mat3 uGateM; uniform vec2 uGateT; uniform sampler2D tGate;
float gH(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float gN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(gH(i), gH(i + vec2(1., 0.)), f.x), mix(gH(i + vec2(0., 1.)), gH(i + 1.), f.x), f.y); }
vec3 hiddenGate(vec3 c){
  vec3 ray = vec3((vUv * 2. - 1.) * uTan, -1.);
  float nd = dot(ray, uGateN), t = uGate.x > .004 && abs(nd) > 1e-4 ? dot(uGateO, uGateN) / nd : -1.; vec3 p = ray * t - uGateO; // (t: how far off, straight ahead)
  vec2 q = t > 0. ? vec2(dot(p, uGateX), dot(p, uGateY)) : vec2(9.);
  float r = length(q), all = uGate.y; if (r > 1.5 && all < .004) return c;
  bool there = uGate.w > .5 && all < .99; float z = there ? viewZ(texture2D(tDepth, vUv).x) : 1e6;
  vec2 w = t > 0. ? q * vec2(2.1, 1.7) : (vUv * 2. - 1.) * 1.4;
  float n1 = gN(w * vec2(3.2, 2.1) - vec2(uTime * .23, uTime * 1.15)), n2 = gN(w * vec2(2.7, 2.6) + vec2(7.3 + uTime * .31, -uTime * .85)), n3 = gN(w * vec2(9., 5.) - vec2(3., uTime * 2.6)), e = r + (n1 - .5) * .34 + (n3 - .5) * .1;
  float m = t > 0. && z > t ? (1. - smoothstep(.5, 1.02, e)) * uGate.x : 0., k = max(m, all); if (k < .004) return c;
  // bent: the shimmer of hot air, and toward the rim the lens' own pull, each colour a little differently
  vec2 bend = (vec2(n1 + n3 * .6, n2 + n3 * .5) - vec2(.8, .75)) * .62 + w * smoothstep(.1, .95, r) * .3; bend *= k * 1.35 / (max(t, 3.5) * uTan) * .5; bend = clamp(bend, -.09, .09);
  vec2 a = vUv + bend; if (there && viewZ(texture2D(tDepth, a).x) < t) a = vUv; // (not of what stands before it)
  vec3 o = vec3(texture2D(tDiffuse, a + bend * .16).r, texture2D(tDiffuse, a).g, texture2D(tDiffuse, a - bend * .16).b); if (lost(o)) o = c;
  // the other land, seen through it
  vec3 d = uGateM * normalize(ray + vec3((vec2(n1, n2) - .5) * .075, 0.)); vec2 g = d.xy / max(-d.z, .05) / uGateT * .5 + .5, rim = smoothstep(vec2(0.), vec2(.08), g) * smoothstep(vec2(0.), vec2(.08), 1. - g);
  float open = smoothstep(.34, .72, n2 * .55 + n1 * .25 + (1. - r) * .42) * uGate.z * (m > 0. ? smoothstep(1., .55, e) : 0.); open = max(open * mix(rim.x * rim.y, 1., all), all);
  g = clamp(g, .012, .988); o = mix(o, texture2D(tGate, g).rgb, open);
  o += vec3(1., .72, .42) * (exp(-(e - .84) * (e - .84) * 100.) * .16 + pow(n3 * n1, 3.) * .5) * m * (1. - all); // (light caught in the folds of it)
  return mix(c, o, max(smoothstep(0., .35, m), all));
}
void main(){
  vec2 heatUv = vUv;
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  if (lost(c)) { c = vec3(0.); float n = 0.; for (int i = 0; i < 4; i++) { vec2 o = (i < 2 ? vec2(float(i) * 2. - 1., 0.) : vec2(0., float(i) * 2. - 5.)) * 2.6; vec3 q = texture2D(tDiffuse, vUv + o * uTexel).rgb; if (!lost(q)) { c += q; n += 1.; } } c /= max(n, 1.); }
  if (uLightOn > .5 && uUnder < .5 && uHeat > .01) {
    // the air over hot ground wavers: the far, low part of the view shimmers a little
    float hz = smoothstep(40., 140., viewZ(texture2D(tDepth, vUv).x)) * (1. - step(.999997, texture2D(tDepth, vUv).x));
    vec2 o = vec2(sin(vUv.y * 220. + uTime * 9.), cos(vUv.x * 170. - uTime * 7.)) * uTexel * 1.3 * hz * uHeat;
    c = texture2D(tDiffuse, vUv + o).rgb;
    if (lost(c)) c = vec3(0.);
    c = mirage(c);
  }
  if (uGate.x + uGate.y > .004) c = hiddenGate(c);
  if (uDaze > .05) { // a hard landing: the whole view soft for a moment (main.js), drawn here, not by the page over it
    vec3 acc = c; float n = 1.;
    for (int i = 0; i < 8; i++) { float a = float(i) * .7854 + .39; vec3 q = texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * uTexel * uDaze).rgb; if (!lost(q)) { acc += q; n += 1.; } }
    c = mix(c, acc / n, min(1., uDaze));
  }
  if (uLightOn > .5 && uUnder < .5) c = airLight(c);
  if (uUnder > .5) c = underSea(c);
  else c += uShaftC * texture2D(tShaft, vUv).r * uShaft;
  c = mix(c, texture2D(tBloom, vUv).rgb, uBloom); // (light spills: it is taken from the bright as it is given round them)
  if (uExpose > .5) c *= texture2D(tEye, vec2(.5)).g;
  // film's shoulder: up to .8 as it is, and from there an ever gentler climb to white, losing colour on the way
  { float pk = max(c.r, max(c.g, c.b));
    if (pk > .8) { float q = .8 + .2 * (1. - exp(-(pk - .8) / .19)); c = mix(c * (q / pk), vec3(q), clamp((pk - .92) * .75, 0., .8)); } }
  c = mix(c, vec3(1., .97, .9), uGlare * .55); // the dazzle of a lens' burning spot
  float l = dot(c, vec3(.299, .587, .114));

  // split toning: violet / teal shadows, warm highlights (stronger at dusk)
  vec3 shadowTint = mix(vec3(.11, .07, .2), vec3(.04, .07, .17), uNight);
  vec3 hiTint = mix(vec3(1., .97, .92), vec3(1.05, .9, .9), uDusk);
  c = mix(c, c * hiTint, smoothstep(.35, 1., l));
  c += shadowTint * (1. - smoothstep(0., .5, l)) * (.28 + .12 * uDusk);

  // gentle S-curve and a touch of saturation
  vec3 cc = clamp(c, 0., 1.);
  c = mix(c, cc * cc * (3. - 2. * cc), .22 * (1. - .8 * uNight));
  c = pow(max(c, 0.), vec3(1. - .3 * uNight)); // lift darks at night so it stays readable
  c += vec3(.01, .014, .028) * uNight;
  // colour as film keeps it: quiet colours whole, loud ones eased back the louder they are (no raw greens and blues)
  { float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), s = (hi - lo) / max(hi, .1);
    c = mix(vec3(dot(c, vec3(.299, .587, .114))), c, .96 - .27 * smoothstep(.4, .95, s) * smoothstep(.12, .5, hi)); }

  // vignette
  vec2 q = vUv - .5;
  c *= 1. - dot(q, q) * .42;

  // texture: ordered dither into a reduced palette, plus soft moving grain. Not in an aurora's light: its soft
  // green-teal glow would break into dots; there the palette is fine enough not to band, and the grain light
  float aur = uAurora * smoothstep(.04, .14, c.g - c.r) * smoothstep(.02, .08, c.g + c.b - 2. * c.r);
  vec2 cell = floor(gl_FragCoord.xy / uCell);
  float bd = mix(bayer4(cell), .5, aur);
  float lv = mix(uLevels, 255., aur);
  c = floor(c * lv + bd) / lv;
  float n = fract(sin(dot(cell + floor(uTime * 18.) * 1.37, vec2(12.9898, 78.233))) * 43758.5453);
  c += (n - .5) * .02 * (1. - .75 * aur);

  gl_FragColor = vec4(c, 1.);
}`;

const DOWN = /* glsl */ `
uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uFirst; varying vec2 vUv;
vec3 at(float x, float y){ vec3 c = texture2D(tDiffuse, vUv + vec2(x, y) * uTexel).rgb; float s = dot(c, vec3(1.)); return s > -1e4 && s < 1e5 ? c : vec3(0.); }
float w(vec3 c){ return 1. / (1. + max(c.r, max(c.g, c.b))); } // (a single blazing pixel must not flicker the whole halo)
void main(){
  vec3 a = at(-1., -1.), b = at(1., -1.), c = at(-1., 1.), d = at(1., 1.), e = at(0., 0.);
  vec3 o = at(-2., 0.), p = at(2., 0.), q = at(0., -2.), r = at(0., 2.);
  if (uFirst > .5) {
    a = min(a, vec3(6.)); b = min(b, vec3(6.)); c = min(c, vec3(6.)); d = min(d, vec3(6.)); e = min(e, vec3(6.));
    float wa = w(a), wb = w(b), wc = w(c), wd = w(d), we = w(e) * 1.5;
    gl_FragColor = vec4((a * wa + b * wb + c * wc + d * wd + e * we) / (wa + wb + wc + wd + we), 1.); return;
  }
  gl_FragColor = vec4((a + b + c + d) * .15 + e * .16 + (o + p + q + r) * .06, 1.);
}`;
const UP = /* glsl */ `
uniform sampler2D tDiffuse, tBase; uniform vec2 uTexel; uniform float uMix; varying vec2 vUv;
vec3 at(float x, float y){ return texture2D(tDiffuse, vUv + vec2(x, y) * uTexel).rgb; }
void main(){
  vec3 s = at(0., 0.) * 4. + (at(-1., 0.) + at(1., 0.) + at(0., -1.) + at(0., 1.)) * 2. + at(-1., -1.) + at(1., -1.) + at(-1., 1.) + at(1., 1.);
  gl_FragColor = vec4(mix(texture2D(tBase, vUv).rgb, s / 16., uMix), 1.);
}`;
// the open sky near the sun: how bright it is there
const SHAFT_MASK = /* glsl */ `
uniform sampler2D tDiffuse; uniform vec2 uSun, uSoft; uniform float uAspect; varying vec2 vUv;
void main(){
  // (seen soft: a hard edge here would be drawn out into a hard-edged bar across the whole sky; and nothing at the
  // picture's own rim, or it would be smeared on beyond it for a sun out of view)
  vec4 c = vec4(0.); for (int i = 0; i < 9; i++) c += texture2D(tDiffuse, vUv + (vec2(float(i - i / 3 * 3), float(i / 3)) - 1.) * uSoft) / 9.;
  vec2 rim = smoothstep(vec2(0.), vec2(.14), vUv) * smoothstep(vec2(0.), vec2(.14), 1. - vUv);
  float open = (1. - clamp(c.a, 0., 1.)) * rim.x * rim.y, d = length((vUv - uSun) * vec2(uAspect, 1.));
  float lum = dot(min(c.rgb, vec3(1.4)), vec3(.35, .5, .15));
  gl_FragColor = vec4(vec3(open * smoothstep(.25, 1., lum) * exp(-d * d * 3.2)), 1.);
}`;
// drawn out away from the sun, eight looks at a time (twice over: sixty-four in all)
const SHAFT_BLUR = /* glsl */ `
uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uReach; varying vec2 vUv;
void main(){
  vec2 st = (uSun - vUv) * uReach / 8.; float s = 0., w = 1., ws = 0.;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
  for (int i = 0; i < 8; i++) { s += texture2D(tDiffuse, vUv + st * (float(i) + j * .6)).r * w; ws += w; w *= .93; }
  gl_FragColor = vec4(vec3(s / ws), 1.);
}`;
// one texel: r the brightness it has got used to, g what it multiplies the picture by for it
const EYE = /* glsl */ `
uniform sampler2D tDiffuse, tBase; uniform float uK, uNight; varying vec2 vUv;
void main(){
  float l = 0.;
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) { // (the middle of the picture counts for more)
    vec2 q = (vec2(float(i), float(j)) + .5) / 4.; vec3 c = min(texture2D(tDiffuse, q).rgb, vec3(1.5));
    l += log(dot(c, vec3(.299, .587, .114)) + .02) * (abs(q.x - .5) < .3 && abs(q.y - .5) < .3 ? .13 : .04);
  }
  l = exp(l);
  float was = texture2D(tBase, vec2(.5)).r, now = was > 0. ? mix(was, l, uK) : l;
  float want = mix(.47, .17, uNight);
  gl_FragColor = vec4(now, clamp(pow(want / max(now, .02), .34), .92, mix(1.32, 1.16, uNight)), 0., 1.);
}`;

// day → dusk → (a, b, c): a by night, b by day, c in a low sun
const mix3 = (a, b, c, day, dusk) => (a + (b - a) * day) + (c - (a + (b - a) * day)) * dusk;

const AO_FRAG = /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uTan;
uniform float uNear, uFar, uAOSamples;
varying vec2 vUv;
float viewZ(float d){ float z = d * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
vec3 viewPos(vec2 uv){ float z = viewZ(texture2D(tDepth, uv).x); return vec3((uv * 2. - 1.) * uTan * z, -z); }
void main(){
  float d = texture2D(tDepth, vUv).x;
  vec3 p = viewPos(vUv);
  vec3 n = normalize(cross(dFdx(p), dFdy(p)) + vec3(0., 0., 1e-6)); // (taken before any branch: derivatives need every pixel)
  if (d > .999997) { gl_FragColor = vec4(1.); return; }
  if (dot(n, p) > 0.) n = -n; // (facing the eye)
  const float R = 1.1; // m: how far round a point it looks
  float rs = R / -p.z / uTan.y * .5;
  float asp = uTan.x / uTan.y;
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832;
  float occ = 0.;
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    if (fi >= uAOSamples) break;
    float a = fi * 2.39996 + jit, rr = sqrt((fi + .5) / uAOSamples);
    vec2 o = vec2(cos(a) / asp, sin(a)) * rr * rs;
    vec3 v = viewPos(vUv + o) - p;
    float dist = length(v) + 1e-4;
    occ += max(0., dot(n, v / dist) - .12) * (1. - smoothstep(R * .6, R * 1.8, dist));
  }
  float ao = clamp(1. - occ / uAOSamples * 1.6, 0., 1.);
  ao = mix(ao, 1., smoothstep(35., 80., -p.z)); // (only near at hand: far off it would only be noise)
  gl_FragColor = vec4(ao, ao, ao, 1.);
}`;

/** plain: the Low setting: 8-bit, no eye that adapts, a halo less */
export function createPost(renderer, { plain = false } = {}) {
  const size = new THREE.Vector2();
  // half floats, where the device can draw into them (every phone of the last many years); else as it always was
  const HDR = !plain && !!(renderer.extensions && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')));
  const TYPE = HDR ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const rt = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true, type: TYPE });
  const SAMPLES = renderer.getPixelRatio() < 2 ? 4 : 2;
  rt.samples = SAMPLES; // MSAA inside the target (the canvas' own AA is bypassed)
  // the light (top of the file): on unless the graphics are set Low, or ?light=0. It needs the scene's depth, which
  // the target then always carries (MSAA kept: three resolves the depth too)
  let LIGHT = Q.light > 0 && !!renderer.capabilities.isWebGL2 && !(typeof location !== 'undefined' && /[?&]light=0/.test(location.search));
  if (LIGHT) rt.depthTexture = new THREE.DepthTexture(1, 1);
  const uniforms = {
    tDiffuse: { value: rt.texture }, uTime: { value: 0 }, uCell: { value: 1 },
    uLevels: { value: 88 }, uDusk: { value: 0 }, uNight: { value: 0 }, uAurora: { value: 0 },
    tDepth: { value: null }, uUnder: { value: 0 }, uDepth: { value: 0 }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uFocus: { value: 6 },
    uTint: { value: new THREE.Color(0x0b3a46) }, uTexel: { value: new THREE.Vector2(1, 1) },
    tBloom: { value: null }, tShaft: { value: null }, tEye: { value: null }, uBloom: { value: 0.1 }, uShaft: { value: 0 }, uShaftC: { value: new THREE.Color(1, 0.8, 0.6) }, uExpose: { value: HDR ? 1 : 0 },
    uFogFar: { value: 50 }, uUpView: { value: new THREE.Vector3(0, 1, 0) }, uTan: { value: new THREE.Vector2(1, 1) },
    tAO: { value: null }, uAOTexel: { value: new THREE.Vector2(1, 1) }, uAO: { value: 0 },
    uLightOn: { value: LIGHT ? 1 : 0 }, uMie: { value: 0 }, uHaze: { value: 150 }, uGlare: { value: 0 },
    uGate: { value: new THREE.Vector4() }, uGateO: { value: new THREE.Vector3(0, 0, -1) }, uGateX: { value: new THREE.Vector3(1, 0, 0) }, uGateY: { value: new THREE.Vector3(0, 1, 0) }, uGateN: { value: new THREE.Vector3(0, 0, 1) }, uGateM: { value: new THREE.Matrix3() }, uGateT: { value: new THREE.Vector2(1, 1) }, tGate: { value: null },
    uMist: { value: 0 }, uHeat: { value: 0 }, uDaze: { value: 0 }, uSunView: { value: new THREE.Vector3(0, 0, -1) }, uSunCol: { value: new THREE.Color() },
  };
  if (LIGHT) uniforms.tDepth.value = rt.depthTexture;
  // under the sea the target carries a depth texture (for the depth of field), without MSAA (the plain, sure way);
  // back up, it goes as it was. A change re-makes the target once.
  let deep = false, under = false, gate = null;
  function setDeep(on = under || (!!gate && gate.k > 0.004)) {
    if (LIGHT || on === deep) return; // (with the light on the target has its depth all the time)
    deep = on;
    rt.dispose();
    if (on) { rt.depthTexture = new THREE.DepthTexture(rt.width, rt.height); rt.samples = 0; }
    else { if (rt.depthTexture) rt.depthTexture.dispose(); rt.depthTexture = null; rt.samples = SAMPLES; }
    uniforms.tDepth.value = rt.depthTexture;
  }
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false }),
  );
  quad.frustumCulled = false;
  const postScene = new THREE.Scene();
  postScene.add(quad);
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  /* ---- the passes of light ---- */
  const LV = plain ? 4 : 5, mk = (type = TYPE) => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type });
  const down = Array.from({ length: LV }, () => mk()), up = Array.from({ length: LV - 1 }, () => mk());
  const shaftA = mk(THREE.UnsignedByteType), shaftB = mk(THREE.UnsignedByteType);
  const eye = [mk(), mk()]; for (const e of eye) { e.texture.minFilter = e.texture.magFilter = THREE.NearestFilter; }
  let eyeAt = 0, lastEye = 0;
  const pass = (frag, u) => new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, tBase: { value: null }, uTexel: { value: new THREE.Vector2() }, ...u }, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const M = {
    down: pass(DOWN, { uFirst: { value: 0 } }), up: pass(UP, { uMix: { value: 0.6 } }), mask: pass(SHAFT_MASK, { uSun: { value: new THREE.Vector2() }, uSoft: { value: new THREE.Vector2() }, uAspect: { value: 1 } }),
    blur: pass(SHAFT_BLUR, { uSun: { value: new THREE.Vector2() }, uReach: { value: 0.6 } }), eye: pass(EYE, { uK: { value: 1 }, uNight: { value: 0 } }),
  };
  const fsScene = new THREE.Scene(), fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), M.down);
  fsQuad.frustumCulled = false; fsScene.add(fsQuad);
  function run(mat, src, dst, base = null) {
    const u = mat.uniforms;
    u.tDiffuse.value = src.texture; u.tBase.value = base ? base.texture : null; u.uTexel.value.set(1 / src.width, 1 / src.height);
    fsQuad.material = mat;
    renderer.setRenderTarget(dst); renderer.render(fsScene, postCam);
  }
  const sunV = new THREE.Vector3(), gateM = new THREE.Matrix4();
  function light(camera, time, sky, night) {
    uniforms.uBloom.value = test.bloom ? BLOOM0 : 0;
    if (test.bloom) { // the halos: down by halves, and up again
    M.down.uniforms.uFirst.value = 1; run(M.down, rt, down[0]);
    M.down.uniforms.uFirst.value = 0; for (let i = 1; i < LV; i++) run(M.down, down[i - 1], down[i]);
    for (let i = LV - 2; i >= 0; i--) run(M.up, i === LV - 2 ? down[LV - 1] : up[i + 1], up[i], down[i]);
    uniforms.tBloom.value = up[0].texture;
    // the eye
    if (HDR) {
      const dt = lastEye ? Math.min(0.25, Math.max(0, time - lastEye)) : 9; lastEye = time;
      M.eye.uniforms.uK.value = dt > 8 ? 1 : 1 - Math.exp(-dt * 1.1); M.eye.uniforms.uNight.value = night;
      run(M.eye, down[LV - 1], eye[1 - eyeAt], eye[eyeAt]); eyeAt = 1 - eyeAt;
      uniforms.tEye.value = eye[eyeAt].texture;
    }
    }
    // the shafts, with the sun (or the moon) before you
    let k = 0;
    if (sky && test.shafts && uniforms.uUnder.value < 0.5) {
      sunV.copy(sky.uDir.value).transformDirection(camera.matrixWorldInverse);
      if (sunV.z < -0.12) {
        const ty = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), sx = sunV.x / -sunV.z / (ty * camera.aspect), sy = sunV.y / -sunV.z / ty;
        const out = Math.max(Math.abs(sx), Math.abs(sy));
        k = Math.max(0, 1 - Math.max(0, out - 0.8) / 1.1) * Math.min(1, (-sunV.z - 0.12) * 4);
        if (k > 0.01) {
          M.mask.uniforms.uSun.value.set(sx * 0.5 + 0.5, sy * 0.5 + 0.5); M.blur.uniforms.uSun.value.copy(M.mask.uniforms.uSun.value); M.mask.uniforms.uAspect.value = camera.aspect; M.mask.uniforms.uSoft.value.set(0.011 / camera.aspect, 0.011);
          run(M.mask, rt, shaftA);
          M.blur.uniforms.uReach.value = 0.75; run(M.blur, shaftA, shaftB);
          M.blur.uniforms.uReach.value = 0.75 / 8; run(M.blur, shaftB, shaftA);
          uniforms.tShaft.value = shaftA.texture;
        }
      }
    }
    const day = 1 - night, low = 1 - Math.min(1, Math.max(0, sky ? sky.uDir.value.y : 1) / 0.75); // (a low sun shines through the most air)
    uniforms.uShaft.value = k * (sky ? (0.1 + 0.42 * low) * (day * 0.85 + 0.15) * (1 - sky.uCover.value * 0.55) : 0);
    if (sky) uniforms.uShaftC.value.copy(sky.uHalo.value);
  }

  // the contact shade's pass, at a quarter of the size
  const lt = LIGHT ? new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }) : null;
  const sun = { dir: new THREE.Vector3(0, 1, 0), col: new THREE.Color(), k: 0, mie: 0, haze: 150 };
  const lightU = {
    tDepth: { value: rt.depthTexture },
    uTan: uniforms.uTan, uNear: uniforms.uNear, uFar: uniforms.uFar, uAOSamples: { value: matchMedia('(pointer: coarse)').matches ? 8 : 12 },
  };
  const lpass = (frag) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: lightU, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false }));
    m.frustumCulled = false; const sc = new THREE.Scene(); sc.add(m); return sc;
  };
  const passes = LIGHT ? { ao: lpass(AO_FRAG) } : null;
  if (LIGHT) uniforms.tAO.value = lt.texture;
  let checked = false;
  // ?bench's switches: each of the picture passes left out for a few seconds, to measure what it costs on the phone
  // (the picture is not the same while one is out; everything is put back after its turn)
  const test = { ao: true, bloom: true, shafts: true };
  const HAS_LIGHT = LIGHT, BLOOM0 = uniforms.uBloom.value;
  function testDepth(on) { // the scene's depth (for the light in the air and the contact shade) given up, or back
    if (!HAS_LIGHT || on === LIGHT) return;
    LIGHT = on; uniforms.uLightOn.value = on ? 1 : 0;
    rt.dispose(); if (rt.depthTexture) rt.depthTexture.dispose();
    rt.depthTexture = on ? new THREE.DepthTexture(rt.width, rt.height) : null;
    uniforms.tDepth.value = rt.depthTexture; lightU.tDepth.value = rt.depthTexture;
  }
  function testTarget(type, samples) { // the scene's target as 8-bit or with fewer samples, or back
    if (rt.texture.type === type && rt.samples === samples) return;
    rt.dispose(); rt.texture.type = type; rt.samples = samples; if (rt.depthTexture) { rt.depthTexture.dispose(); rt.depthTexture = new THREE.DepthTexture(rt.width, rt.height); uniforms.tDepth.value = rt.depthTexture; lightU.tDepth.value = rt.depthTexture; }
    uniforms.uExpose.value = type === THREE.HalfFloatType ? 1 : 0;
  }
  function lightOff() {
    LIGHT = false;
    uniforms.uLightOn.value = 0;
    rt.dispose(); if (rt.depthTexture) rt.depthTexture.dispose(); rt.depthTexture = null; uniforms.tDepth.value = null;
    console.warn('post: the light in the air is off (this device would not give the depth it needs)');
  }

  // the edges, last of all (SMAA: subpixel morphological anti-aliasing, three's own pass): the scene's target already
  // smooths what the triangles' edges draw (MSAA), but not the edges a shader cuts out — a leaf, a tuft of grass, a
  // fern's fronds, a thin branch — nor those of the light passes; this finds the stair-stepped edges in the finished
  // picture and blends along them. Off on Low, or with ?smaa=0.
  const SMAA = !plain && Q.smaa > 0 && !!renderer.capabilities.isWebGL2 && !(typeof location !== 'undefined' && /[?&]smaa=0/.test(location.search));
  const fin = SMAA ? new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }) : null;
  const smaa = SMAA ? new SMAAPass(1, 1) : null;
  if (smaa) smaa.renderToScreen = true;

  let scale = 1; // the scene is drawn at this share of the screen's resolution, then scaled up (main.js lowers it
                 // a little only while frames are running slow)
  function resize() {
    renderer.getDrawingBufferSize(size);
    rt.setSize(Math.max(1, Math.round(size.x * scale)), Math.max(1, Math.round(size.y * scale)));
    uniforms.uTexel.value.set(1 / rt.width, 1 / rt.height);
    for (let i = 0; i < LV; i++) { const w = Math.max(2, rt.width >> (i + 2)), h = Math.max(2, rt.height >> (i + 2)); down[i].setSize(w, h); if (i < LV - 1) up[i].setSize(w, h); }
    shaftA.setSize(Math.max(2, rt.width >> 2), Math.max(2, rt.height >> 2)); shaftB.setSize(shaftA.width, shaftA.height);
    if (rt.depthTexture) { rt.depthTexture.image.width = rt.width; rt.depthTexture.image.height = rt.height; }
    if (lt) {
      const qw = Math.max(1, Math.round(rt.width / 4)), qh = Math.max(1, Math.round(rt.height / 4));
      lt.setSize(qw, qh);
      uniforms.uAOTexel.value.set(1 / qw, 1 / qh);
    }
    if (fin) { fin.setSize(Math.max(1, size.x), Math.max(1, size.y)); smaa.setSize(Math.max(1, size.x), Math.max(1, size.y)); }
    // texture cell ≈ 1.4 CSS px: visible as grain, too fine to read as pixels
    uniforms.uCell.value = Math.max(1, renderer.getPixelRatio() * 0.8);
  }
  resize();

  return {
    resize,
    get scale() { return scale; },
    /** where the world is drawn (shaders are built for it: warm.js) */
    get target() { return rt; },
    /** ?bench: leave one pass out for a while (ao, bloom, shafts, depth, hdr, msaa2, msaa0), or put it back */
    setTest(name, on) {
      if (name in test) test[name] = on;
      else if (name === 'depth') testDepth(on);
      else if (name === 'hdr') testTarget(on ? TYPE : THREE.UnsignedByteType, rt.samples);
      else if (name === 'msaa2') testTarget(rt.texture.type, on ? (deep ? 0 : SAMPLES) : Math.min(2, SAMPLES));
      else if (name === 'msaa0') testTarget(rt.texture.type, on ? (deep ? 0 : SAMPLES) : 0);
    },
    /** a soft view (a hard landing): px is the blur's reach in page pixels (0: sharp) */
    setDaze(px) { uniforms.uDaze.value = px * renderer.getPixelRatio() * scale; },
    setScale(k) { if (Math.abs(k - scale) < 0.001) return; scale = k; resize(); },
    /** under the sea (underwater.js): k 0/1, the eye's depth (m), the water's colour; focus: how far the diver is */
    setUnder(k, depth, tint, focus, fogFar) {
      uniforms.uUnder.value = k; uniforms.uDepth.value = depth; uniforms.uTint.value.copy(tint);
      if (focus) uniforms.uFocus.value = focus;
      if (fogFar) uniforms.uFogFar.value = fogFar;
      under = k > 0.5; setDeep();
    },
    /** whether the light (top of the file) is drawn */
    get light() { return LIGHT; },
    /** the sun (or moon) for the light: dir (toward it, world), col (as it shines now), dusk / day 0..1, haze: m over
     *  which the air takes up half the view (the fog's reach), mist: 0..1 how thick the mist or fog is */
    setSun(dir, col, dusk, day, haze, mist = 0) {
      sun.dir.copy(dir); sun.col.copy(col); sun.haze = haze; sun.mist = mist;
      sun.k = Math.min(1, (col.r + col.g + col.b) / 2.4);
      sun.mie = mix3(0.1, 0.2, 0.42, day, dusk);
    },
    /** 0..1: how hot the ground round you is (the desert, a salt flat, by day): the mirage and the heat haze */
    setHeat(k) { uniforms.uHeat.value = k; },
    /** a hidden way over (roll/gateView.js), or null: k how much of it shows, all how far it has taken the whole view, open how
     *  much of the other land comes through; at, x, y, n (world): where, its axes over its half sizes, what it faces; picture:
     *  the other land's texture, tan: its half extents, turn (Matrix4): from this world's directions to the picture's */
    setGate(g) { gate = g; setDeep(); uniforms.uGate.value.set(g ? g.k : 0, g ? g.all : 0, g ? g.open : 0, rt.depthTexture ? 1 : 0); if (g) { uniforms.tGate.value = g.picture; uniforms.uGateT.value.copy(g.tan); } },
    /** 0..1: standing in a lens' burning spot */
    setGlare(k) { uniforms.uGlare.value = k; },
    /** dusk 0..1, night 0..1 drive the grade; sky: the sky's uniforms (sky.js), for the sun's shafts */
    render(scene, camera, time, dusk, night, aurora = 0, sky = null) {
      uniforms.uTime.value = time;
      uniforms.uAurora.value = aurora;
      uniforms.uDusk.value = dusk;
      uniforms.uNight.value = night;
      uniforms.uNear.value = camera.near; uniforms.uFar.value = camera.far;
      if (uniforms.uUnder.value > 0.5) {
        const ty = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
        uniforms.uTan.value.set(ty * camera.aspect, ty);
        uniforms.uUpView.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
      }
      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      if (LIGHT && uniforms.uUnder.value < 0.5) {
        // where the sun stands on the screen (the camera's matrices are this frame's now)
        const ty = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
        uniforms.uTan.value.set(ty * camera.aspect, ty);
        uniforms.uSunView.value.copy(sun.dir).transformDirection(camera.matrixWorldInverse);
        uniforms.uUpView.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
        uniforms.uSunCol.value.copy(sun.col);
        uniforms.uMie.value = sun.mie * sun.k * 0.5; // (half: airlight.js already lights the haze round the sun)
        uniforms.uHaze.value = sun.haze;
        uniforms.uMist.value = (sun.mist || 0) * sun.k;
        uniforms.uAO.value = 0.6;
        if (test.ao) { renderer.setRenderTarget(lt); renderer.render(passes.ao, postCam); } else uniforms.uAO.value = 0;
        if (!checked) { // once: should this device refuse the target's depth with MSAA, go on without the light
          checked = true;
          const gl = renderer.getContext();
          if (gl.getError() !== gl.NO_ERROR) lightOff();
        }
      }
      if (gate && gate.k + gate.all > 0.004) {
        const ty = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), V = camera.matrixWorldInverse; uniforms.uTan.value.set(ty * camera.aspect, ty);
        uniforms.uGateO.value.copy(gate.at).applyMatrix4(V); for (const [u, v] of [[uniforms.uGateX, gate.x], [uniforms.uGateY, gate.y], [uniforms.uGateN, gate.n]]) { const l = v.length(); u.value.copy(v).transformDirection(V).multiplyScalar(l); }
        uniforms.uGateM.value.setFromMatrix4(gateM.multiplyMatrices(gate.turn, camera.matrixWorld));
      }
      light(camera, time, sky, night);
      if (smaa) { // (the finished picture into its own target, then smoothed on its way to the screen)
        renderer.setRenderTarget(fin); renderer.render(postScene, postCam);
        smaa.render(renderer, null, fin);
        return;
      }
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    },
  };
}

/** the shaders' sources (tools/lens-test.mjs compiles them) */
export const POST_SHADERS = { ao: [VERT, AO_FRAG], final: [VERT, FRAG] };
