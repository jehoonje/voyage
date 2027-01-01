// Procedural splat shader: grass / sand / rock / snow layers, height-blended,
// slope-aware, detail fades with distance. No image textures.
// Deserts get wind ripples and red layered rock; the sea floor shows through clear
// turquoise shallows with moving caustics and a line of surf; rain darkens the ground.
// Surfaces carry real relief at fragment level: a procedural height per layer (rock ledges,
// blocks and cracks, sand ripples, turf hummocks, snow drifts) bends the lighting normal,
// and hollows are shaded darker.
// Rock (cliffs, crags, steep banks, the sea floor's rock) wears a photo-like rock texture with its own relief
// (public/assets/textures/rock: tools/rock-texture.c), laid on from all three sides (triplanar) so a cliff's face
// isn't stretched; near by only (it fades out by 200 m, where the procedural rock is enough).
import * as THREE from 'three';
import { windTime } from './wind.js';
import { ATMOS } from './atmos.js';
import { SURF_GLSL, SURF_T, DRY_S, UP, SURF_FAR, SURF_HOLD } from './surf.js';
import { FIRE_HEAD, FIRE_FRAG } from './volcanoGround.js';
import { AIR } from './airlight.js';
import { LEA_HEAD, LEA_FRAG } from './leaGround.js';
import { HEAVE_LIGHT } from './leaHeave.js';

const FRAG_HEAD = /* glsl */ `
varying float vS; varying vec3 vWP; varying float vNy; varying float vDist; varying vec4 vW; varying float vD; varying vec3 vWN; varying float vC; varying float vBog;
uniform float uTime, uWet, uSnowfall, uUnder, uRain, uGlow, uDew, uFrost;
uniform vec3 uSkyTop, uSkyHor, uSunDir, uSunCol; uniform vec4 uMemory;
uniform sampler2D uCliff, uCliffN;
${SURF_GLSL}
float h21(vec2 i){ i = mod(i, 289.); return fract(sin(i.x*12.9898 + i.y*78.233)*43758.5453); }
float vn(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1.,0.)), f.x), mix(h21(i+vec2(0.,1.)), h21(i+1.), f.x), f.y);
}
uniform sampler2D uAirNoise; float tnT(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; } // (the same noise looked up: for what is broad and only colour)
float fb(vec2 p){ return vn(p)*.5 + vn(p*2.03+7.)*.3 + vn(p*4.1-3.)*.2; }
`;

const FRAG_SPLAT = /* glsl */ `
float tBump = 0., tRockW = 0., tPud = 0., tWet = 0., tSurf = 0.; vec3 tRockN = vec3(0., 1., 0.);
// the forest floor out where the trees throw no shadow (only chunks near you cast theirs): shaded as the crowns overhead
// would shade it, coming in where the real shadows end, so a far wood's floor is not lit like an open field
diffuseColor.rgb *= 1. - .34 * vS * smoothstep(58., 92., vDist);
{
  vec2 p = vWP.xz;
  float fade = 1. - smoothstep(40., 150., vDist);
  float macro = tnT(p*.022)*.5 + tnT(p*.0447+7.)*.3 + tnT(p*.0902-3.)*.2, nA = fb(p*.33), nB = vn(p*2.1), nC = vn(p*7.3);
  vec3 base = diffuseColor.rgb * (.88 + macro*.24);

  // grass: clumps, blade speckle, sunlit tips
  float gPat = .8 + .26*(nA-.5) + .16*(nB-.5)*fade + .12*(nC-.5)*fade;
  // turf under the grass cards: darker and earthier so gaps between tufts read as shade, not lawn
  vec3 grass = base*gPat*vec3(.72,.7,.66) + vec3(.03,.025,-.01)*smoothstep(.62,.9,nA)*fade;

  // where grass stands (vW.x over 1: turf.js) the soil shows only between its blades: close by it is in
  // their shade, dark and mossy, and out where the grass thins away, it has the colour the field itself has from afar
  float lush = clamp(vW.x - 1., 0., 1.);
  if (lush > 0.) {
    float straw = smoothstep(.04, .12, base.r - base.g); // (autumn's ground is straw-coloured, and so is what stands on it)
    vec3 under = base * mix(vec3(.47, .52, .24), vec3(.4, .36, .3), straw) * (.8 + .4 * nC), field = base * mix(vec3(.63, .68, .38), vec3(.74, .74, .72), straw) * gPat;
    grass = mix(grass, mix(under, mix(field, grass, smoothstep(80., 150., vDist)), smoothstep(14., 38., vDist)), lush);
  }

  // beach and riverbank sand (as it was): broad wind ripples, grain
  // desert sand: real sand is read by its grain and by light, not by stripes painted on it.
  //   · tiny wind ripples (~14 cm, a gentle windward side and a short steep lee) only as relief (tBump): seen close
  //     by, and best with the sun low; gone by ~28 m, and none on a dune's steep slip face
  //   · grain close by: fine speckle, a scatter of small pebbles, now and then a quartz grain glinting as you move
  //   · over tens of metres: patches a little redder or paler, and faint streaks along the wind
  //   · a dune's steep faces a shade darker, its crests a little paler: the dunes' shape reads from afar
  float rip = sin(dot(p, vec2(.8,.6))*3.1 + nA*7.)*.5 + .5; // (the old broad ripple: kept for the height blend and the sea floor)
  // (jehoon, Jan 1: "발열이 심하고". Every kind of ground was worked out in full at every dot, the desert's sand under a wood's grass and a cliff's ledges on a
  // flat meadow, and then weighed by nothing. What weighs nothing here is now left out: on grass two thirds of the noise. hasS: sand; hasR: rock)
  vec4 w = min(vW, 1.);
  w.w = max(w.w, uSnowfall * .8 * (1. - w.y)); // fresh snow settles on everything but sand
  float steep = 1. - smoothstep(.6, .85, vNy);
  w.z = max(w.z, steep*(1. - w.w*.7));
  bool hasS = w.y > .002, hasR = w.z > .002, hasD = vD > .002;
  float sFade = 1. - smoothstep(6., 28., vDist), gFade = 1. - smoothstep(3., 16., vDist);
  float sSteep = smoothstep(.93, .8, vNy);
  float micro = 0., sandGlint = 0.; vec3 sand = base*(.92 + .09*rip*fade + .07*(nC-.5)*fade);
  if (hasS && hasD) {
  float sq = dot(p, vec2(.83, .56)) / .14 + (vDist < 30. ? fb(p * .6) * 2.2 : 0.), rt = fract(sq);
  micro = (rt < .7 ? sin(rt / .7 * 3.14159) * .55 : -sin((rt - .7) / .3 * 3.14159) * .45 + 0.) * .012 * sFade * (1. - sSteep) * (1. - smoothstep(.22, .45, fwidth(sq))); // (and none where a ripple is under ~3 pixels: no shimmer)
  float grain = gFade > 0. ? 1. + ((vn(p * 28.) - .5) * .09 + (vn(p * 61. + 3.) - .5) * .06) * gFade : 1.;
  vec2 pc = floor(p * 6.), pf = fract(p * 6.) - .5 - (vec2(h21(pc + 7.), h21(pc - 7.)) - .5) * .5;
  float pebble = 1. - .38 * step(.993, h21(pc + 31.)) * (1. - smoothstep(.06, .12 + .1 * h21(pc + 3.), length(pf))) * gFade;
  float patchy = fb(p * .03 + 5.) - .5, streak = vn(vec2(dot(p, vec2(.83, .56)) * .02, dot(p, vec2(-.56, .83)) * .11)) - .5;
  vec3 sandBase = base * vec3(1. + .07 * patchy, 1., 1. - .07 * patchy) * (1. + .035 * streak);
  vec3 dsand = sandBase * vec3(1.02, .98, .93) * grain * pebble * (1. - .14 * sSteep) * (1. + .06 * smoothstep(.97, 1., vNy));
  sand = mix(sand, dsand, vD);
  // a quartz grain catching the sun, close by; it flickers on and off as the eye moves
  vec2 gc = floor(p * 60.);
  float glint = step(.9993, h21(gc)) * (1. - smoothstep(.0, .3, length(fract(p * 60.) - .5))) * step(.6, fract(h21(gc + 5.) * 7. + dot(normalize(vWP - cameraPosition), vec3(3.1, 1.7, 2.3)))) * (1. - smoothstep(4., 10., vDist));
  sandGlint = glint * (1. - uWet) * vD;
  }

  // rock: strata bands, cracks
  float strata = sin(vWP.y*1.7 + nA*5.)*.5 + .5;
  float steepF = 1. - smoothstep(.5, .8, vNy); // cliff-ness: ledges and cracks belong on faces, not flats
  float rockH = 0.; vec3 rockC = vec3(.47,.44,.4), sandstone = rockC;
  if (hasR) {
  float crack = (1. - smoothstep(0., .03, abs(vn(p*.8 + vWP.y*.25) - .5))) * (.25 + .75 * steepF);
  // rock relief (metres): stepped ledges every ~2 m, blocky faces, sunken cracks
  vec2 rq = vec2(vWP.x + vWP.z * .7, vWP.y);
  float ledgeS = fract(vWP.y * .5 + nA * .4 + vn(p * .04) * 1.5);
  rockH = smoothstep(.5, .92, ledgeS) * (1. - smoothstep(.93, 1., ledgeS)) * .32 * steepF + vn(rq * .7 + p * .3) * .38 + vn(rq * 2.3 - p * .6) * .12 - crack * .05;
  rockC = mix(vec3(.47,.44,.4), base, .3) * (.78 + .24*strata*fade + .16*nB) * (1. - .22*crack*fade);
  // desert rock: banded red sandstone (dark rust, orange, cream)
  if (hasD) {
  float band = fract(vWP.y*.42 + nA*.25 + vn(p*.05)*.6);
  sandstone = band < .35 ? vec3(.62,.3,.2) : band < .7 ? vec3(.78,.47,.29) : band < .82 ? vec3(.88,.72,.54) : vec3(.56,.27,.19);
  sandstone *= (.82 + .2*nB + .12*strata*fade) * (1. - .18*crack*fade);
  // the great mesas past the burning ring (greatMesas.js: walls 100 m and more, and only there is desert rock this
  // high): their walls in thick beds a few metres deep, each its own shade of red, orange or a paler buff, with thin
  // pale partings between; and desert varnish, dark streaks run down the faces from the ledges where water spills
  float bigRock = smoothstep(42., 70., vWP.y) * smoothstep(.6, .9, vD) * smoothstep(34800., 35600., length(vWP.xz)); // (out past the ring only: the red mesas near the plazas keep their look)
  if (bigRock > 0.) {
    float bedY = vWP.y / 7.5 + vn(p * .012) * .7 + vn(p * .06) * .08, bed = fract(bedY), bedN = h21(vec2(floor(bedY), 3.));
    vec3 bedC = bedN < .4 ? vec3(.7, .33, .2) : bedN < .7 ? vec3(.8, .47, .3) : bedN < .88 ? vec3(.62, .27, .18) : vec3(.86, .66, .48);
    bedC *= .9 + .2 * vn(vec2((vWP.x + vWP.z) * .08, vWP.y * .6)); // (a bed is not one even colour along its length)
    bedC = mix(bedC, vec3(.9, .78, .62), (1. - smoothstep(0., .05, bed)) * .7); // (a thin pale parting at its foot)
    float varnish = smoothstep(.58, .86, vn(vec2((vWP.x - vWP.z) * .22, vWP.y * .018))) * (.6 + .4 * vn(vec2((vWP.x - vWP.z) * 1.3, vWP.y * .1)));
    bedC *= 1. - .42 * varnish * steepF;
    sandstone = mix(sandstone, mix(sandstone, bedC, .75) * (1. - .18*crack*fade), bigRock);
  }
  rockC = mix(rockC, sandstone, smoothstep(.2, .6, vD));
  }
  }

  // snow: bright, cool hollows
  vec3 snowC = vec3(.93,.95,.99)*(.93 + .07*nA) - vec3(.07,.035,0.)*(1.-nB)*.6*fade;
  snowC += vec3(.35) * step(.992, h21(floor(p*9.))) * fade; // glints

  float sandH = mix(rip * .025, micro + rip * .006 * (1. - sFade), vD); // (the desert's: tiny ripples; the beaches' as they were)
  float grassH = (nA - .5) * .28 + (nB - .5) * .07;
  float snowH = (nA - .5) * .35 + (nB - .5) * .05;

  // weights: vertex splat, steep slopes → rock, then height-blend for organic edges
  vec4 hb = w + vec4(gPat-.8, rip*.3, strata*.3+.1, nA*.3)*.6;
  float mx = max(max(hb.x, hb.y), max(hb.z, hb.w));
  vec4 b = max(hb - mx + .18, 0.); b.y *= float(hasS); b.z *= float(hasR); b /= b.x + b.y + b.z + b.w;
  // the rock's photo texture, from three sides; its relief bends the normal (normal_fragment_maps, below)
  float photo = b.z * (1. - smoothstep(90., 200., vDist));
  if (photo > .02) {
    vec3 tx = cliffTriplanar(vWP, vWN, tRockN);
    vec3 pn = tx / .072 * (.86 + .28 * fb(p * .09)); // (the texture's mean, linear: about .072; and a slower change over it, so its repeats don't show)
    float pl = dot(pn, vec3(.33));
    vec3 photoC = mix(mix(vec3(.47,.44,.4), base, .3) * pn, sandstone * mix(1., pl, .7), smoothstep(.2, .6, vD)); // (desert rock: its own banded colours, the texture's light and shade on them)
    // the rock in its place (on land; the desert keeps its own banded rock, the sea floor its own look):
    float onLand = smoothstep(.5, 2., vWP.y), land = onLand * (1. - smoothstep(.2, .6, vD)); // (land: not the desert's banded rock)
    //   beds of rock in their own tints, by height: the same band runs round every face of a cliff
    float bd = vn(vec2(vWP.y * .9, (vWP.x + vWP.z) * .015)), bd2 = sin(vWP.y * 2.1 + vn(p * .05) * 2.) * .5 + .5;
    photoC = mix(photoC, photoC * mix(vec3(1.), vec3(1.12, 1., .86), bd * .55) * (.9 + .16 * bd2), land);
    //   hollows darker, dust and soil gathered in them; edges standing proud worn paler (vC: chunks.js)
    float cv = clamp(vC, -1., 1.);
    photoC = mix(photoC, photoC * vec3(.66, .6, .5), max(cv, 0.) * .8 * onLand);
    photoC = mix(photoC, photoC * 1.22, max(-cv, 0.) * .6 * onLand);
    //   dark wet streaks running down from the ledges
    float wst = smoothstep(.55, .8, vn(vec2((vWP.x - vWP.z) * .5, vWP.y * .035))) * steepF * onLand;
    photoC *= 1. - .32 * wst;
    //   moss and grass on what faces up, the texture's own relief deciding its edge (not under snow)
    float upF = smoothstep(.45, .8, tRockN.y) * smoothstep(.4, .6, vn(p * .45) + (tRockN.y - vNy) * 2.5) * land * (1. - w.w);
    photoC = mix(photoC, base * vec3(.6, .78, .45), upF * .75);
    rockC = mix(rockC, photoC, photo);
    tRockW = photo;
    rockH *= 1. - .75 * photo;
  }
  diffuseColor.rgb = grass*b.x + sand*b.y + rockC*b.z + snowC*b.w;
  diffuseColor.rgb += vec3(1., .97, .9) * sandGlint * b.y * 1.6;
  float bumpFade = 1. - smoothstep(25., 95., vDist);
  tBump = dot(b, vec4(grassH, sandH, rockH, snowH)) * bumpFade;
  // hollows and cracks catch less light
  diffuseColor.rgb *= mix(1., .8 + .3 * smoothstep(.0, .4, rockH), b.z * bumpFade);
  diffuseColor.rgb *= 1. - .12 * b.x * smoothstep(.0, -.15, grassH) * bumpFade;
  // bare soil peeking through the turf
  diffuseColor.rgb = mix(diffuseColor.rgb, base * vec3(.72, .6, .46), .3 * b.x * smoothstep(.55, .85, nC) * fade * (1. - lush));
  // wet, darker bank along the waterline; rain wets everything
  float wet = max((1. - smoothstep(.2, 1.6, vWP.y)) * step(-.6, vWP.y), uWet * .55 * (1. - b.w));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.52, .5, .44), wet * .7);
  // hoarfrost (dew.js): after a clear cold night the level ground is furred white, in patches, till the morning lifts it
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.84, .89, .95), uFrost * uDew * smoothstep(.85, .97, vNy) * (1. - b.w) * step(.3, vWP.y) * (.35 + .4 * smoothstep(.3, .7, uFrost * uDew > 0. ? vn(p * 2.7) : .5)));
  // after rain, puddles: water gathers where level ground dips (the hollows, chunks.js vC), not on sand that drinks it,
  // nor on snow, rock faces or slopes; they grow as the ground gets wetter and shrink as it dries. Mostly dark (the
  // ground seen through still water), the sky mirrored in them by the emissive term below
  tWet = wet;
  {
    float lvl = smoothstep(.93, .985, vNy) * smoothstep(.6, 1.5, vWP.y) * (1. - b.w) * (1. - b.y * .85) * (1. - vD) * (1. - vBog);
    float hol = uWet > .03 && lvl > 0. && vDist < 110. ? clamp(vC, -1., 1.) * .6 + (fb(p * .19) - .5) * 1.2 + (vn(p * .9) - .5) * .25 : -9.; // (dry: no puddles to place)
    tPud = lvl * smoothstep(1.02 - uWet * .9, 1.12 - uWet * .9, hol + .55) * smoothstep(.03, .14, uWet) * (1. - smoothstep(60., 110., vDist));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.3, .3, .28), tPud);
  }

  // under the water: clear turquoise shallows fading to deep blue, sunlight caustics on the floor
  float depth = -vWP.y;
  if (depth > -.25) {
    float d = max(depth, 0.);
    // (the colour goes by the depth round about, worked out from the fine depth map: a sand flat's edge where it drops
    // off into deep water shades into the blue over metres instead of at a line; the light lines keep the true depth)
    float dS = seaDSoft(p);
    float dc = dS > -1.9 ? max(mix(d, max(dS, 0.), .85), 0.) : d;
    // (the turquoise comes in with the water's depth: a hand's depth of water over sand still looks like wet sand, so
    // sand a wave's trough leaves bare and sand just under the water look the same, with no line between them)
    float tq = mix(smoothstep(0., .6, dc), 1., uUnder);
    vec3 shallow = mix(diffuseColor.rgb, vec3(.5, .86, .8), .45 * tq * (1. - uUnder * .85)) * mix(mix(vec3(1.), vec3(.85, 1., .97), tq), vec3(.92), uUnder); // (from down there: the sand's own colour)
    vec3 floorC = mix(shallow, vec3(.05, .26, .36), smoothstep(.2, 7., dc) * (1. - uUnder * .55));
    floorC = mix(floorC, vec3(.02, .1, .2), smoothstep(7., 20., dc) * (1. - uUnder * .8)); // (seen from down there, the water between does the darkening: underwater.js)
    // seen from down there: the floor by its depth — clean sand, then coarser sand and rubble, then dark silt in the
    // deep; the sand's ripples in light and shade, a scatter of pale shell and dark pebble; weed on the rock
    if (uUnder > .5) {
      vec3 rubble = diffuseColor.rgb * vec3(.9, .88, .84) * (.78 + .4 * step(.6, vn(p * 2.3)) - .25 * step(.7, vn(p * 3.1 + 7.)));
      vec3 silt = vec3(.27, .3, .27) * (.8 + .35 * nA);
      vec3 zoned = mix(floorC, rubble, smoothstep(8., 18., d) * .65);
      zoned = mix(zoned, silt, smoothstep(24., 48., d));
      zoned *= 1. + (rip - .5) * .3 * b.y * (1. - smoothstep(18., 32., d));
      float rk = b.z * (1. - smoothstep(26., 40., d));
      zoned = mix(zoned, zoned * vec3(.8, 1.06, .78), b.z * .55 * (1. - rk));
      // the sea's rock (a reef's old coral rock, ledges, ridges) keeps more of its own colour and dark hollows, crusted
      // here and there with coralline lilac and rose and with olive weed where it faces up — and the sand reads pale
      // against it, as down there it does
      if (rk > .01) {
        vec3 own = diffuseColor.rgb * vec3(.6, .64, .72);
        float cr = vn(p * .45 + 3.), cr2 = vn(p * 1.3 - 5.);
        own = mix(own, own * vec3(1.45, .85, 1.55), smoothstep(.55, .75, cr) * .75); // lilac crust
        own = mix(own, own * vec3(1.55, .95, .95), smoothstep(.6, .8, cr2) * .6); // rose
        own = mix(own, own * vec3(.95, 1.08, .78), smoothstep(.6, .9, vNy) * smoothstep(.4, .6, vn(p * .8 + 11.)) * .35); // weed on top
        zoned = mix(zoned, own, rk * .75);
      }
      zoned = mix(zoned, zoned * vec3(1.12, 1.1, 1.04), b.y * (1. - rk) * (1. - smoothstep(10., 26., d)));
      floorC = zoned;
    }
    // two drifting layers of thin, bright light lines (like sun through ripples)
    float caust = 0.;
    for (int i = 0; i < 2; i++) {
      float sc = i == 0 ? 1.1 : 1.9, sp = i == 0 ? 1. : -1.3;
      vec2 q = p * sc + vec2(uTime * .11 * sp, uTime * .07);
      float cs = abs(sin(q.x * 2.1 + sin(q.y * 1.7 + uTime * .6 * sp) * 1.6) + sin(q.y * 2.4 + sin(q.x * 1.9 - uTime * .5) * 1.6));
      caust += pow(1. - smoothstep(0., .28, cs), 3.) * (i == 0 ? .7 : .45);
    }
    floorC += vec3(.6, .85, .78) * caust * (1. - smoothstep(.2, mix(5., 18., uUnder), d)) * mix(smoothstep(.05, .6, d), 1., uUnder) * fade * mix(.7, .32, uUnder); // (none on sand barely under: the light needs some water to bend)
    floorC = mix(floorC, diffuseColor.rgb * vec3(.55, .58, .4), vBog); // a swamp's pools: murky, no clear shallows
    diffuseColor.rgb = mix(diffuseColor.rgb, floorC, smoothstep(-.25, .25, depth));
  }
  // the surf on the beach (surf.js): each wave rushes up the sand as a thin sheet with a lace of foam at its edge, slides
  // back, and leaves the sand dark and shining; it dries again from the top down unless the next wave comes first
  float shore = smoothstep(-1.97, -1.8, seaD(p)) * seaW(p) * (1. - vD) * (1. - vBog) * (1. - smoothstep(${SURF_FAR[0]}., ${SURF_FAR[1]}., vDist)); // (only by the sea, from the fine depth map: smooth; no surf on a swamp's still pools)
  if (shore > .01 && vWP.y > -.45 && vWP.y < uSurfA * 1.45 + .1) { // (only as high as a wave can reach today, and not on the bed under the still water: the work is skipped everywhere else)
    float cyc = surfCycle(p), k = floor(cyc), ph = cyc - k, base = -.04;
    float film = base + surfR(k, p) * runUp(ph) - vWP.y; // the sheet's depth over the sand now
    float phE = ph; // (the phase of whichever sheet is here: the big wave's, or a little one's running up under it)
    { float c2 = surfCycle2(p), k2 = floor(c2), f2 = base + surfR2(k2, p) * runUp(c2 - k2) - vWP.y; if (f2 > film) { film = f2; phE = c2 - k2; } }
    float wetS = 1. - smoothstep(-.02, .1, vWP.y); // (right at the water the sand is always wet)
    float residue = 0., glassy = 0.;
    for (int j = 0; j < 4; j++) { // the last few waves: whether each has reached this sand yet, when it left, and since
      float kj = k - float(j), q = (vWP.y - base) / surfR(kj, p);
      if (q < 1.) {
        float qq = max(q, 0.), tIn = cyc - kj;
        float arrive = ${UP} * (1. - sqrt(1. - qq)); // (the sheet's edge gets here on its way up...)
        if (tIn >= arrive) { // (sand only gets wet once the water has reached it)
          float since = (tIn - (${UP} + ${(1 - UP).toFixed(2)} * pow(1. - qq, 1. / 1.4))) * ${SURF_T}.; // (...and leaves on its way back: s since)
          // it stays soaked and glassy while the foam it left behind melts away, and only then starts to dry
          // (the top of the run-up is only a skin of water: it darkens the sand less, fading out unevenly, so the wet
          // sand has no hard line round it)
          float skin = 1. - smoothstep(.45, 1., qq + (texture2D(tFoam, p * .09).b - .5) * .3) * .85;
          wetS = max(wetS, (since < ${SURF_HOLD}. ? 1. : exp(-(since - ${SURF_HOLD}.) / ${DRY_S}.)) * skin);
          // (the foam a wave leaves lies mostly in a band at the top of its reach, where the uprush stopped, with only a
          // few bubbles below; its band is ragged and fades out at both sides, so it never shows as a hard edge)
          if (since > 0.) { residue = max(residue, (1. - smoothstep(0., ${SURF_HOLD}. + 1., since)) * (.12 + .88 * exp(-pow((qq - .88) / .13, 2.)))); glassy = max(glassy, 1. - smoothstep(0., ${SURF_HOLD}. + 2., since)); }
        }
      }
    }
    // (all of this is the sheet of a wave on the beach, round the waterline: on the bed well under the still water there
    // is no sheet, the sea itself is over it, so it fades out below the waterline instead of darkening and mirroring
    // the bed only as far as the map's "sea" reaches, which showed as a line in the water)
    float sub = smoothstep(-.4, -.06, vWP.y);
    wetS *= shore * sub; residue *= sub; glassy *= sub;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.56, .54, .5), wetS * .72);
    tWet = max(tWet, wetS * .85);
    tPud = max(tPud, glassy * .55 * shore); // (just left: a glassy film that mirrors the sky)
    // the foam the backwash left: lace and bubbles lying on the wet sand, melting away before it starts to dry
    float left = froth(p * 1.3, residue * .8) * shore;
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 1.3 + vec3(.1, .13, .13), vec3(.9, .93, .92), left), left * .7);
    if (film > 0.) {
      float fd = smoothstep(0., .22, film) * shore * sub;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.62, .82, .82) + vec3(.02, .06, .07), fd * .55); // (seen through the thin water)
      tPud = max(tPud, fd * .9); // (the sheet mirrors the sky)
      // foam: a white lace at the edge as it runs up, bubbles left behind it thinning as it draws back
      float edgeF = (1. - smoothstep(0., .07 + .05 * uSurfA, film)) * (1. - smoothstep(.3, .62, phE));
      float spread = (1. - smoothstep(.15, .95, phE)) * smoothstep(0., .12, film) * (1. - smoothstep(.1, .5, film)) * .35; // (the froth it carries, thinning out, most near its edge)
      float foam = froth(p + vec2(phE * 1.5, -phE), clamp(edgeF + spread, 0., 1.)) * shore * sub;
      // (thin foam: the water's own colour made milky; thick: white)
      vec3 foamC = mix(diffuseColor.rgb * 1.3 + vec3(.1, .16, .17), vec3(.93, .96, .95), smoothstep(.4, .9, foam));
      diffuseColor.rgb = mix(diffuseColor.rgb, foamC, foam * .85);
      tSurf = max(tSurf, foam); // (the glowing sea: glowSea.js)
    }
  }
}
`;

// after the light has fallen on it: by night, under a whale of the memory sea
// (whales.js), the light of a sea that was here long ago moves over the land again
const FRAG_AFTER = /* glsl */ `
if (uMemory.w > .003) {
  vec2 q0 = vWP.xz; float lit = 0.;
  for (int i = 0; i < 2; i++) {
    float sc = i == 0 ? .34 : .61, sp = i == 0 ? 1. : -1.3;
    vec2 q = q0 * sc + vec2(uTime * .09 * sp, uTime * .06);
    float cs = abs(sin(q.x * 2.1 + sin(q.y * 1.7 + uTime * .45 * sp) * 1.6) + sin(q.y * 2.4 + sin(q.x * 1.9 - uTime * .4) * 1.6));
    lit += pow(1. - smoothstep(0., .34, cs), 3.) * (i == 0 ? .7 : .45);
  }
  float far = distance(q0, uMemory.xy) / uMemory.z;
  outgoingLight += vec3(.34, .72, .8) * lit * uMemory.w * exp(-far * far) * step(.2, vWP.y);
}
`;

/** the rock texture from three sides at world position wp (surface normal wn): its colour (linear, mean ~.072);
 *  nOut: the surface's normal bent by the texture's relief (world space; whiteout blend of the three sides).
 *  Needs uniforms uCliff, uCliffN (cliffTextures()). 7 m to a repeat. */
export const TRIPLANAR_GLSL = /* glsl */ `
float ctH(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float ctN(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  float a = ctH(i.x + i.y * 57.), b = ctH(i.x + 1. + i.y * 57.), c = ctH(i.x + (i.y + 1.) * 57.), d = ctH(i.x + 1. + (i.y + 1.) * 57.);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
// the texture with its repeats broken: a slow noise picks one of a few offsets of it, blending across between them
// (Inigo Quilez, "texture repetition", technique 3); the gradients kept whole so no seams show in the mipmaps
vec3 cliffAlb(vec2 uv){
  float k = ctN(uv * .9) * 6., i = floor(k), f = fract(k);
  vec2 o1 = vec2(ctH(i), ctH(i + 3.1)), o2 = vec2(ctH(i + 1.), ctH(i + 4.1));
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  return mix(textureGrad(uCliff, uv + o1, dx, dy).rgb, textureGrad(uCliff, uv + o2, dx, dy).rgb, smoothstep(.25, .75, f));
}
vec3 cliffTriplanar(vec3 wpos, vec3 wn, out vec3 nOut){
  vec3 N = normalize(wn), bw = pow(abs(N), vec3(5.)); bw /= bw.x + bw.y + bw.z;
  vec3 wp = wpos / 7.;
  vec2 uvX = wp.zy, uvY = wp.xz + .37, uvZ = wp.xy + .71;
  vec3 tx = vec3(0.), nX = vec3(0., 0., 1.), nY = nX, nZ = nX;
  if (bw.x > .01) { tx += cliffAlb(uvX) * bw.x; nX = texture2D(uCliffN, uvX).xyz * 2. - 1.; }
  if (bw.y > .01) { tx += cliffAlb(uvY) * bw.y; nY = texture2D(uCliffN, uvY).xyz * 2. - 1.; }
  if (bw.z > .01) { tx += cliffAlb(uvZ) * bw.z; nZ = texture2D(uCliffN, uvZ).xyz * 2. - 1.; }
  vec3 wX = vec3(nX.xy + N.zy, abs(nX.z) * N.x).zyx, wY = vec3(nY.xy + N.xz, abs(nY.z) * N.y).xzy, wZ = vec3(nZ.xy + N.xy, abs(nZ.z) * N.z);
  nOut = normalize(wX * bw.x + wY * bw.y + wZ * bw.z);
  return tx;
}`;

/** the rock photo texture and its relief (once, shared); a bare texture where there is no page (the tests) */
let CLIFF = null;
export function cliffTextures() {
  if (CLIFF) return CLIFF;
  if (typeof document === 'undefined' || !document.createElementNS) return (CLIFF = { map: new THREE.Texture(), nrm: new THREE.Texture() });
  const L = new THREE.TextureLoader();
  const get = (f, srgb) => {
    const t = L.load('assets/textures/rock/' + f);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return (CLIFF = { map: get('cliff.jpg', true), nrm: get('cliff_n.jpg', false) });
}

/** fire: the one the squares reaching into the burning ring wear (volcanoGround.js); lea: the great meadows' (leaGround.js) */
export function createTerrainMaterial({ fire = false, lea = false } = {}) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const cliff = cliffTextures();
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uAirNoise = AIR.uAirNoise;
    Object.assign(sh.uniforms, { uTime: windTime, uWet: ATMOS.wet, uSnowfall: ATMOS.snow, uUnder: ATMOS.under, uRain: ATMOS.rain, uGlow: ATMOS.glow, uDew: ATMOS.dew, uFrost: ATMOS.frost, uSurfT: ATMOS.surfT, uSurfA: ATMOS.surfA, tSea: ATMOS.seaDepth, uSea: ATMOS.seaDepthAt, tFoam: ATMOS.foamTex, uSkyTop: ATMOS.skyTop, uSkyHor: ATMOS.skyHor, uSunDir: ATMOS.sunDir, uSunCol: ATMOS.sunCol, uMemory: ATMOS.memory, uCliff: { value: cliff.map }, uCliffN: { value: cliff.nrm } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aW; attribute float aD; attribute float aC; attribute float aS; varying float vS; varying vec3 vWP; varying float vNy; varying float vDist; varying vec4 vW; varying float vD; varying vec3 vWN; varying float vC; varying float vBog;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvS = aS; vWP = transformed; vNy = objectNormal.y; vWN = objectNormal; vC = aC; vDist = -mvPosition.z; vW = aW; vD = max(aD, 0.); vBog = smoothstep(0., .35, -aD);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_HEAD + TRIPLANAR_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_SPLAT)
      .replace('#include <opaque_fragment>', FRAG_AFTER + '\n#include <opaque_fragment>')
      // bend the normal by the procedural height (bump mapping from screen-space derivatives)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (tRockW > 0.) normal = normalize(mix(normal, normalize((viewMatrix * vec4(tRockN, 0.)).xyz), tRockW)); // the rock texture's relief
{
  vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec2 dh = vec2(dFdx(tBump), dFdy(tBump));
  vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
  // far from the origin a position is only known in steps (2 mm at 20 km): where a pixel is not much larger than one,
  // the height's slope is only rounding noise (stripes), so no relief is drawn there
  float stp = exp2(ceil(log2(max(max(abs(vWP.x), abs(vWP.z)), 1.))) - 24.);
  grad *= smoothstep(4., 14., min(length(sx), length(sy)) / stp);
  if (abs(det) > 1e-12) normal = normalize(abs(det) * normal - grad);
}`)
      // the wet ground and the puddles mirror the sky: water's own Fresnel (2 % straight down, nearly all of it at a
      // grazing look), so a puddle seen from far off along the ground is a sheet of sky, from right over it a dark pool
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += vec3(.1, .62, 1.) * tSurf * uGlow * 1.5; // a breaking wave shining blue by night (glowSea.js)
if (tWet > .02 || tPud > .01) {
  vec3 V = normalize(vWP - cameraPosition);
  vec3 Np = vec3(0., 1., 0.);
  if (uRain > .02 && tPud > .01) { // rain: rings spreading on the puddles
    vec2 q = vWP.xz * 2.2, ci = floor(q), f = fract(q) - .5;
    float ph = fract(uTime * 1.1 + h21(ci)), r = length(f - (vec2(h21(ci + 3.1), h21(ci + 7.7)) - .5) * .5);
    float ring = sin((r - ph * .45) * 60.) * (1. - ph) * (1. - smoothstep(.0, .06, abs(r - ph * .45)));
    Np = normalize(Np + vec3(f.x, 0., f.y) * ring * uRain * .6);
  }
  vec3 Rf = reflect(V, mix(normalize(vWN + vec3(0., 2., 0.)), Np, tPud));
  float Fr = .02 + .98 * pow(1. - max(dot(-V, mix(normalize(vWN), Np, tPud)), 0.), 5.);
  vec3 skyR = mix(uSkyHor, uSkyTop, pow(smoothstep(-.02, .65, Rf.y), .75)) + uSunCol * pow(max(dot(Rf, uSunDir), 0.), 600.) * 4.;
  totalEmissiveRadiance += skyR * Fr * (tPud * .95 + tWet * (1. - tPud) * .35);
}`);
    if (fire) { // (its own ground laid over all that; what lies under it isn't worked out where nothing of it would show)
      const put = (k, a, b) => { if (!sh[k].includes(a)) throw new Error('fire ground: ' + a.slice(0, 40)); sh[k] = sh[k].replace(a, b); };
      put('vertexShader', '#include <common>', '#include <common>\nattribute vec4 aV; varying vec4 vV;');
      put('vertexShader', '#include <project_vertex>', '#include <project_vertex>\nvV = aV;');
      put('fragmentShader', TRIPLANAR_GLSL, TRIPLANAR_GLSL + FIRE_HEAD);
      put('fragmentShader', FRAG_SPLAT, FRAG_SPLAT + FIRE_FRAG);
      put('fragmentShader', '\n{\n  vec2 p = vWP.xz;\n  float fade', '\nif (vV.x < .996) {\n  vec2 p = vWP.xz;\n  float fade');
      put('fragmentShader', '#include <opaque_fragment>', 'outgoingLight += fGlow;\n#include <opaque_fragment>');
    }
    if (lea) { // (the same way: and where it is all meadow the common ground isn't worked out at all)
      sh.uniforms.uLeaB = AIR.uLeaB;
      const put = (k, a, b) => { if (!sh[k].includes(a)) throw new Error('meadow ground: ' + a.slice(0, 40)); sh[k] = sh[k].replace(a, b); };
      put('vertexShader', '#include <common>', '#include <common>\nattribute vec4 aL; varying vec4 vL; varying float vHeave;\nuniform vec3 uSunDir;' + HEAVE_LIGHT);
      put('vertexShader', '#include <project_vertex>', '#include <project_vertex>\nvL = aL; vHeave = heaveLight((modelMatrix * vec4(transformed, 1.)).xz, uSunDir);');
      put('fragmentShader', TRIPLANAR_GLSL, TRIPLANAR_GLSL + LEA_HEAD);
      put('fragmentShader', FRAG_SPLAT, FRAG_SPLAT + LEA_FRAG);
      // a sward is no flat floor: its blades stand up and take a low sun full on, so a field glows where bare ground would lie dark (farland.js has it so, too)
      put('fragmentShader', '#include <emissivemap_fragment>', '#if NUM_DIR_LIGHTS > 0\nnormal = normalize(normal + directionalLights[0].direction * .32 * vL.x);\n#endif\n#include <emissivemap_fragment>');
      put('fragmentShader', '\n{\n  vec2 p = vWP.xz;\n  float fade', '\nif (vL.x < .996) {\n  vec2 p = vWP.xz;\n  float fade');
    }
  };
  mat.customProgramCacheKey = () => (fire ? 'land:fire' : lea ? 'land:lea' : 'land');
  return mat;
}
