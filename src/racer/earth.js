// The ground of the maps where no great meadow grows (맵의 흙과 바위): coast, desert, jungle, ash. Its colour is the land's own (world.js groundColor), laid into the corners of the land; this
// gives it its grain, bares the rock where it stands steep, and makes the way through it run: trodden in bands across, drawn out the way one goes, light and
// dark by turns along its border (as the meadows' lawn is: sward.js).
import * as THREE from 'three';
import { AIR } from '../airlight.js';

export const N_GLSL = 'float gN(vec2 p){ vec2 i = mod(floor(p), 256.), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }';
/** rock(p, y, n): its colour where it is steep, steep: from how upright it starts; way: what the way is made of: over the land's own colour c; bands: how strong; grain; lava: does it burn */
const KINDS = {
  shore: { all: 'c = mix(c, vec3(dot(c, vec3(.3, .59, .11))) * vec3(1.1, 1., .72), .3);', steep: '.58, .8', grain: 1, bands: .16, run: .34, rock: 'vec3 r = mix(vec3(.2, .2, .19), vec3(.42, .4, .36), gN(vec2(along * .35, y * .22)) * .6 + gN(vec2(along * 1.7, y * .9)) * .4); r *= .75 + .5 * gN(vec2(along * .9, y * .07)); rock = mix(r, vec3(.16, .24, .08), smoothstep(.45, .7, gN(p * .11 + y * .05)) * .7);', way: 'c = mix(c, c * vec3(1.12, 1.1, 1.02), .8);' },
  sand: { steep: '.62, .84', grain: .8, bands: .2, run: .42, rock: 'float q = y + gN(p * .02) * 9. + gN(p * .13) * 1.6, b = gN(vec2(q * .42, 3.)), f = gN(vec2(q * 1.9, 9.)); rock = mix(vec3(.4, .135, .065), vec3(.78, .36, .17), b); rock = mix(rock, vec3(.9, .58, .36), smoothstep(.72, .8, b) * .8); rock *= (.72 + .5 * f) * (.7 + .5 * gN(vec2(along * .5, y * .05))) * (.82 + .3 * gN(vec2(along * 2.3, y * .8)));', way: 'c = mix(c, vec3(.74, .35, .17), .55);' },
  moss: { steep: '.55, .78', grain: 1.15, bands: .2, run: .4, rock: 'rock = mix(vec3(.13, .1, .07), vec3(.3, .25, .17), gN(vec2(along * .6, y * .5))) * (.7 + .6 * gN(vec2(along * 2.1, y * 1.7))); rock = mix(rock, vec3(.1, .2, .05), smoothstep(.4, .7, gN(p * .2)));', way: 'c = mix(c, vec3(.19, .25, .07), .62);',
    last: '{ float l = smoothstep(.1, .3, vKind.a), dap = smoothstep(.34, .6, gN(p * .05 + uT * .012) * .6 + gN(p * .17 - uT * .03) * .4); c *= mix(.46, 1.12, dap); if (l > .01) { vec2 f = vec2(dot(p, normalize(vec2(-N.z, N.x) + 1e-4)), y); float q = gN(p * .12 + y * .09) * .4 + mix(gN(f * .5), gN(p * .5), N.y) * .35 + mix(gN(f * 1.7), gN(p * 1.7), N.y) * .25 * kb + .125 * (1. - kb); vec3 g = mix(vec3(.016, .04, .01), vec3(.17, .34, .06), smoothstep(.34, .62, q)) * (.8 + .5 * gN(p * .03)); g = mix(g, vec3(.3, .46, .09), smoothstep(.6, .76, q) * .7); c = mix(c, g, l); } }' },
  ash: { steep: '.6, .84', grain: 1, bands: .26, run: .5, rock: 'rock = mix(vec3(.045, .04, .045), vec3(.17, .13, .13), gN(vec2(along * .5, y * .3))) * (.65 + .7 * gN(vec2(along * 2.2, y * 1.1))); rock = mix(rock, vec3(.3, .09, .05), smoothstep(.6, .85, gN(vec2(y * .12, along * .03))) * .6);', way: 'c = mix(c, vec3(.13, .115, .125), .7);' },
};
/** molten, and how: in the ash a skin of it crusts over and breaks; d: 0..1 how far in */
const LAVA = `
vec3 lava(vec2 p, float d, out float hot){ vec2 f = vec2(uT * .13, uT * .07); float a = gN(p * .11 + f), b = gN(p * .29 - f * 2. + a * 2.), c = gN(p * .83 + b * 1.4 + f * 1.5), crack = 1. - abs(b * 2. - 1.), e = smoothstep(.62, .98, crack + (c - .5) * .35 + d * .16); hot = e; vec3 skin = vec3(.05, .03, .03) * (.6 + .9 * c); return mix(skin, mix(vec3(1.25, .16, .008), vec3(1.75, .66, .05), smoothstep(.55, 1., e)), e) + vec3(.36, .035, .0) * (.35 + .65 * a) * d; }`;

/** U: { uT, uSunDir, uFast } */
export function earthMaterial({ kind, way = false, U }) {
  const K = KINDS[kind], m = new THREE.MeshLambertMaterial(), hot = kind === 'ash'; m.defines = way ? { WAY: '' } : {};
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uAirNoise: AIR.uAirNoise });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTint, aKind; varying vec4 vTint, vKind; varying vec3 vWP, vUp;\n#ifdef WAY\nattribute vec3 aWay; attribute vec2 aIsl; attribute vec4 aGlow; varying vec3 vWay, vGlow; varying vec2 vIsl;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = aTint; vKind = aKind; vWP = position; vUp = normal;\n#ifdef WAY\nvWay = aWay; vIsl = aIsl; vGlow = aGlow.rgb;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uAirNoise; uniform float uT, uFast; uniform vec3 uSunDir; varying vec4 vTint, vKind; varying vec3 vWP, vUp; float gGlow = 0.; vec3 gHot = vec3(0.);
#ifdef WAY
varying vec3 vWay, vGlow; varying vec2 vIsl;
#endif
${N_GLSL}${hot ? LAVA : ''}`).replace('#include <color_fragment>', `
{ vec3 c = vTint.rgb * vTint.rgb, N = normalize(vUp); vec2 p = vWP.xz; float y = vWP.y, d = length(vWP - cameraPosition), px = max(length(dFdx(p)), length(dFdy(p))) * .6;
  float a0 = gN(p * .019), a = gN(p * .21 + 3.), nap = (a0 - .5) * .3 + (a - .5) * .2, kb = 1. - smoothstep(.2, .7, px), ke = 1. - smoothstep(.05, .18, px), kg = 1. - smoothstep(.014, .05, px);
  if (kb > .01) nap += (gN(p * 1.1) - .5) * .26 * kb; if (ke > .01) nap += (gN(p * 3.7 + 5.) - .5) * .3 * ke; if (kg > .01) nap += (gN(p * 15. - 3.) - .5) * .4 * kg; nap *= ${K.grain.toFixed(2)};
  ${K.all || ''}
  float steep = 1. - smoothstep(${K.steep}, N.y), in_ = 0., o = 99.;
#ifdef WAY
  o = max(max(vWay.y, vWay.z), min(vIsl.x, vIsl.y)); in_ = smoothstep(.5, -.3, o); steep *= 1. - in_;
#endif
  if (steep > .01) { vec3 rock; float along = dot(p, normalize(vec2(-N.z, N.x) + 1e-4)); ${K.rock} c = mix(c, rock, steep); nap *= 1. - .6 * steep; }
  c *= 1. + nap;
#ifdef WAY
  { vec3 was = c; ${K.way} c = mix(was, c * (1. + nap * .5), in_); float k = fwidth(vWay.x) / 16., b = abs(fract(vWay.x / 32.) * 2. - 1.), band = smoothstep(.5 - k - .03, .5 + k + .03, b), t = smoothstep(1.2, .2, k);
    float run = gN(vec2(vWay.x * .07, vWay.y * 1.9)) * .6 + gN(vec2(vWay.x * .2 + 9., vWay.y * 5.3)) * .4 - .5; c *= 1. + in_ * ((band - .5) * 2. * ${K.bands.toFixed(2)} * t + run * (${K.run.toFixed(2)} + .6 * uFast) * (1. - smoothstep(.1, .5, px)));
    float rim = smoothstep(-2.9, -2.6, o) * smoothstep(-.35, -.6, o), dash = smoothstep(.5 - k * 1.4 - .01, .5 + k * 1.4 + .01, abs(fract(vWay.x / 24. + .25) * 2. - 1.)); c *= 1. + rim * mix(0., mix(-.35, .4, dash), t); gGlow = rim * dash * t * .3 * (1. - smoothstep(160., 420., d)) + exp(-abs(o + .2) * .55) * (1. - smoothstep(260., 520., d)); }
#endif
${hot ? `  float L = vKind.a; if (L > .02) { float h, e = smoothstep(.02, .12, L + (gN(p * .35) - .5) * .05); vec3 l = lava(p, L, h); c = mix(c, vec3(.03), e); gHot = l * e; }` : ''}
${K.last ? `  ${K.last}\n` : ''}  diffuseColor.rgb = c; }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vTint.a;')
      .replace('#include <opaque_fragment>', '#ifdef WAY\noutgoingLight += vGlow * vGlow * gGlow * .55;\n#endif\noutgoingLight += gHot;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => `racer-earth-${kind}${way ? '-way' : ''}`; return m;
}

/** what stands on that earth, of its own rock: the grain over the colours its corners have */
export function rockMaterial(kind, much = 0.72) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uAirNoise = AIR.uAirNoise; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRk, vRn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRk = position; vRn = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uAirNoise; varying vec3 vRk, vRn; ${N_GLSL}`).replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 p = vRk.xz; float y = vRk.y, along = p.x * .74 + p.y * .67; vec3 rock; ${KINDS[kind].rock} diffuseColor.rgb = mix(diffuseColor.rgb, rock, ${much.toFixed(2)}); }`);
  }; return m;
}
