// The whorled meadow's ground (휘감긴 풀밭), drawn: grass and nothing else, right round and overhead.
//
// Its corners are the rolled lands' own sheets (../roll/sheets.js). What they wear is a pelt: strands of grass, all combed along
// lines of one ψ (land.js), locks of them and single ones, each size left out where it would be finer than a pixel. The wind runs over it in long
// waves, the same that bow the blades about one's feet (grassView.js). The light is low and comes from the way in, so what it cannot
// reach is worked out for the whole land beforehand (land.js SHEET: how high the ridge before a place stands); the depths are dim, and by the far opening the pale light
// from out there lies along the edges.
import * as THREE from 'three';
import { noiseTexture } from '../airlight.js';
import { BEND } from '../roll/bend.js';
import { heightsGlsl, lookUvGlsl, cornersGlsl, createSheets } from '../roll/sheets.js';
import { WHORL_GLSL } from './bend.js';
import { GRASS_GLSL, smallNoise } from './tone.js';
import { SHEET, NU, NZ, STEP, Z0, Z1, C, TILT, LIGHT } from './land.js';

const LEVELS = [{ s: 2, n: 32, m: 32 }, { s: 4, n: 64, m: 64 }, { s: 8, n: 64, m: 104 }];
export const LOOK_UV = lookUvGlsl({ NU, NZ, Z0, Z1, C });

/** what all of it shares */
export const WU = {
  uH: { value: null }, uLook: { value: null }, uLie: { value: null }, uStray: { value: null }, uAt: { value: new THREE.Vector2() }, uT: { value: 0 }, uAirNoise: { value: noiseTexture() }, uSmall: { value: smallNoise() },
  uSunW: { value: new THREE.Vector3(...LIGHT).normalize() }, uDim: { value: 1 }, uOpen: { value: new THREE.Color(0.5, 0.62, 0.78) }, // uDim: 1 / how light it is where one stands (the lamps are set by that); uOpen: the light from the far opening
  uTree: { value: new THREE.Vector4() }, uGlow: { value: new THREE.Color(1, 0.78, 0.42) }, // the tree's own light: x, y, z on the flat (the nearest way round), and how strong
};
/** GLSL: where a place lies along the strands (s) and across them (psi) */
export const LINES_GLSL = /* glsl */ `uniform sampler2D uStray; vec2 linesAt(vec2 p){ return vec2(p.x + p.y * .5, p.y - p.x * ${TILT.toFixed(4)} + texture2D(uStray, lookUv(p)).r); }`;

const LAND = /* glsl */ `
vec3 gN; float whSun = 1., whDay = 1.; vec3 whFar = vec3(0.);
{
  vec2 p = vWP.xz; float dist = length(vViewPosition); vec2 uv = lookUv(p);
  vec4 lk = texture2D(uLook, uv), li = texture2D(uLie, uv); vec2 s0 = (lk.rg * 255. - 127.5) / 127., way = normalize((li.rg * 255. - 127.5) / 127.); vec3 N = normalize(vec3(s0.x, sqrt(max(.05, 1. - dot(s0, s0))), s0.y));
  vec2 l = linesAt(p); float px = length(vec2(dFdx(l.y), dFdy(l.y))) + 1e-4, pl = length(vec2(dFdx(l.x), dFdy(l.x)));
  // strands: locks of them, tufts, blades (each some cells of one noise that comes round with the land)
  vec4 A = wN(vec2(l.x * .0625, l.y * .25)), B = wN(vec2(l.x * .1875 + A.r * 1.5, l.y * .875 + 11.));
  float k2 = 1. - smoothstep(.5, 1.6, px), k3 = 1. - smoothstep(.12, .42, px), k4 = 1. - smoothstep(.035, .12, px);
  float c1 = gN2(vec2(l.x * .5 + B.r * 2., l.y * 2.5)), c2 = k3 > .01 ? gN2(vec2(l.x * 1.25 + c1 * 2., l.y * 8. + 5.)) : .5, c3 = k4 > .01 ? gN2(vec2(l.x * 3. + c2 * 2., l.y * 24. + 9.)) : .5;
  float c4 = px < .02 ? gN2(vec2(l.x * 7. + c3 * 2., l.y * 64. + 3.)) : .5;
  float nap = (A.r - .5) * .5 + (B.r - .5) * .62 + (c1 - .5) * .8 * k2 + (c2 - .5) * .8 * k3 + (c3 - .5) * .7 * k4 + (c4 - .5) * .6 * (1. - smoothstep(.008, .02, px));
  float wave = whWave(l, uT), hollow = clamp((li.b - .35) * 1.5, 0., 1.);
  vec3 c = grassTone(clamp(lk.a + nap * .22 + (A.g - .5) * .3, 0., 1.), clamp(hollow * .75 - nap * .5, 0., 1.));
  c *= (1. + nap * .95) * mix(.8, 1.24, wave) * (1. - .3 * hollow);
  // (among the blades that stand about one's feet: their shade)
  c *= mix(mix(vec3(.17, .235, .18), vec3(.6, .68, .56), smoothstep(6., 40., dist)), vec3(1.), smoothstep(300., 460., dist));
  // it leans as its strands do: across them, from lock to lock
  vec2 cr = vec2(-way.y, way.x); float tilt = (B.g - .5) * .55 + (c1 - .5) * .7 * k2 + (c2 - .5) * .5 * k3;
  gN = normalize(vec3(N.x + cr.x * tilt + way.x * (wave - .5) * .3, N.y, N.z + cr.y * tilt + way.y * (wave - .5) * .3));
  // the light: over the ridge that stands toward the way in, or not
  vec3 L = unrollN(uSunW, vWP.x); whSun = smoothstep(-.16, .16, L.y / max(-L.z, .2) - lk.b * 1.4);
  whDay = dayAt(p.y) * uDim;
  // and out of the far opening, along what faces it
  float o = max(${Z1.toFixed(1)} - p.y, 1.), face = clamp(gN.z * 1.1 + .18 + nap * .3, 0., 1.); whFar = uOpen * uDim * face * (exp(-o / 95.) * .9 + exp(-o / 260.) * .3);
  // the lips of the ridges catch what light there is, wherever they are: green near the way in, pale further on
  { float lip = li.a * li.a * (.55 + nap); whFar += mix(vec3(1.5, 1.5, .84), uOpen * 1.5, smoothstep(330., 720., p.y)) * lip * (.25 + .75 * dayAt(p.y)) * uDim; }
  // the tree's own light, when it shines
  if (uTree.w > .003) { vec3 d = uTree.xyz - vWP; float q = dot(d, d); whFar += uGlow * uTree.w * (.35 + .65 * clamp(dot(normalize(d), gN), 0., 1.)) / (1. + q * .012) * .8; }
  diffuseColor.rgb = c;
}`;

export function createGround(scene) {
  const mat = new THREE.MeshLambertMaterial(), group = new THREE.Group(); group.name = 'whorl-ground';
  const HEIGHTS = heightsGlsl({ NU, NZ, STEP, Z0 }), VERT = cornersGlsl({ LEVELS, STEP, Z0, Z1 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, WU, BEND);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${HEIGHTS}${WHORL_GLSL}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <begin_vertex>', 'vec3 transformed;\n' + VERT)
      .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(rollP(transformed), 1.); gl_Position = projectionMatrix * mvPosition;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n#if defined( USE_SHADOWMAP )\n worldPosition.xyz = rollP(vWP);\n#endif')
      .replace('#include <shadowmap_vertex>', 'transformedNormal = mat3(viewMatrix) * vec3(0., 1., 0.);\n#include <shadowmap_vertex>');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform float uT, uDim; uniform vec3 uSunW, uOpen, uGlow; uniform vec4 uTree, uBend; uniform sampler2D uLook, uLie, uAirNoise;
float gN2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / 256., 0.).r; }
vec3 rollN(vec3 n, float x){ float a = (x - uBend.x) * uBend.y, c = cos(a), s = sin(a); return vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z); }
vec3 unrollN(vec3 n, float x){ float a = (x - uBend.x) * uBend.y, c = cos(a), s = sin(a); return vec3(n.x * c + n.y * s, n.y * c - n.x * s, n.z); }
${LOOK_UV}\n${LINES_GLSL}\n${GRASS_GLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + LAND)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mat3(viewMatrix) * rollN(gN, vWP.x));')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse = (reflectedLight.directDiffuse * whSun * whDay) + diffuseColor.rgb * whFar; reflectedLight.indirectDiffuse *= whDay;');
  };
  mat.customProgramCacheKey = () => 'whorl:ground';
  const tex = (data, format, type, filter) => { const t = new THREE.DataTexture(data, NU, NZ, format, type); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = filter > 1 ? THREE.LinearMipmapLinearFilter : filter ? THREE.LinearFilter : THREE.NearestFilter; t.magFilter = filter ? THREE.LinearFilter : THREE.NearestFilter; t.generateMipmaps = filter > 1; if (filter > 1) t.anisotropy = 4; return t; };
  const half = new Uint16Array(NU * NZ);
  WU.uH.value = tex(SHEET.h, THREE.RedFormat, THREE.FloatType, 0); WU.uLook.value = tex(SHEET.look, THREE.RGBAFormat, THREE.UnsignedByteType, 2); WU.uLie.value = tex(SHEET.lie, THREE.RGBAFormat, THREE.UnsignedByteType, 1); WU.uStray.value = tex(half, THREE.RedFormat, THREE.HalfFloatType, 1);
  const sheets = createSheets(group, mat, LEVELS); scene.add(group); let on = false;
  return {
    group, mat,
    /** all of it is worked out: over to the graphics chip */
    show() { if (on) return; on = true; for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(SHEET.stray[i]); for (const k of ['uH', 'uLook', 'uLie', 'uStray']) WU[k].value.needsUpdate = true; },
    update(x, z, t) { WU.uAt.value.set(x, z); WU.uT.value = t; sheets.update(x, z); },
  };
}
