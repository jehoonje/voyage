// The whorled meadow's grass and light, for whatever draws them (GLSL), and the same sums in JS for what is planted (grassView.js).
import * as THREE from 'three';
import { DAY, TILT, sheetLight } from './land.js';

/** a small noise that comes again every 64 cells, so that it can go round the land with it: r, g, b, a each their own */
export const SMALL = 64; let small = null;
export function smallNoise() {
  if (small) return small; let s = 90210; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, d = new Uint8Array(SMALL * SMALL * 4); for (let i = 0; i < d.length; i++) d[i] = rnd() * 255;
  small = new THREE.DataTexture(d, SMALL, SMALL, THREE.RGBAFormat); small.wrapS = small.wrapT = THREE.RepeatWrapping; small.minFilter = small.magFilter = THREE.LinearFilter; small.generateMipmaps = false; small.clone = () => small; small.needsUpdate = true; return small;
}
/** what the grass is: deep in the hollows and the shade, straw-green where the sun has it */
export const DEEP = [0.115, 0.195, 0.09], GREEN = [0.235, 0.335, 0.13], GOLD = [0.42, 0.475, 0.19];
const v3 = (a) => `vec3(${a.map((x) => x.toFixed(4)).join(', ')})`;

/** wants uniform sampler2D uSmall. All of it comes round to itself: along the lines the grass is combed in, s goes C on and psi LAP back a turn */
export const GRASS_GLSL = /* glsl */ `
uniform sampler2D uSmall;
vec4 wN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uSmall, (i + f + .5) / ${SMALL}., 0.); }
/** the wind over the tall grass at (s, psi), 0 in a trough .. 1 on a crest: long low waves that run the way the grass is combed, ragged with smaller ones */
float whWave(vec2 l, float t){
  float a = wN(vec2(l.x * .0625 - t * .42, l.y * .125 + .3)).r, b = wN(vec2(l.x * .1875 - t * 1.5, l.y * .375 + 7.)).g;
  return smoothstep(.28, .8, a * .68 + b * .36);
}
float dayAt(float z){ return ${DAY.low.toFixed(3)} + ${(1 - DAY.low).toFixed(3)} * (1. - smoothstep(${DAY.in0.toFixed(1)}, ${DAY.in1.toFixed(1)}, z)); }
vec3 grassTone(float gold, float deep){ return mix(mix(${v3(GREEN)}, ${v3(GOLD)}, gold), ${v3(DEEP)}, deep); }
`;
export function grassTone(gold, deep, out) { for (let k = 0; k < 3; k++) { const a = GREEN[k] + (GOLD[k] - GREEN[k]) * gold; out[k] = a + (DEEP[k] - a) * deep; } return out; }
export { TILT, sheetLight };
