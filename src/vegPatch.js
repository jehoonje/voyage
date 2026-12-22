// The vegetation's shader changes (vegetation.js vegShader puts them into each material): the sway in the wind, the
// flutter of leaves, the hanging strands, the snow settling on what faces the sky, the clouds' shadows, the sun through
// the leaves (leafLight.js) and the rock's own surface (stoneDetail.js). Kept apart from the models so the shaders can
// be built and checked without a page (tools/lens-glsl-check.mjs).
import { windTime, rimLight } from './wind.js';
import { ATMOS } from './atmos.js';
import { LEAF_HEAD, LEAF_BODY } from './leafLight.js';
import { CLOUD_HEAD, cloudUniforms } from './cloudShadow.js';
import { STONE_HEAD, STONE_COLOR, STONE_BUMP } from './stoneDetail.js';
import { BARK_HEAD, BARK_COLOR } from './barkDetail.js';

/** patch three's shader sh (onBeforeCompile) for the flags; snowK: { value } 1 always snowed over, 0 only in fresh snow */
/** bark: how mossy this kind of bark gets (0: none of the bark's surface: barkDetail.js) */
export function vegPatch(sh, { flutter = false, rim = false, hang = false, stone = false, bark = 0 } = {}, snowK = { value: 0 }) {
  sh.uniforms.uTime = windTime;
  sh.uniforms.uRim = rimLight;
  sh.uniforms.uSnowK = snowK;
  sh.uniforms.uSnowfall = ATMOS.snow;
  Object.assign(sh.uniforms, cloudUniforms(ATMOS));
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uTime; varying float vUpN; varying vec3 vWPos; varying vec3 vWN;' + (bark ? '\nvarying float vBaseH, vTreeSeed;' : ''))
    .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
vec3 ip = instanceMatrix[3].xyz;
float hy = max(transformed.y, 0.);
vec2 sway = vec2(sin(uTime * 1.1 + ip.x * .13 + ip.z * .07), cos(uTime * .9 + ip.x * .05 - ip.z * .11));
transformed.xz += sway * hy * hy * .0032;
${flutter ? `float ph = uTime * 6.5 + dot(transformed, vec3(2.7, 1.9, 2.3)) + ip.x;
transformed += vec3(sin(ph), sin(ph * 1.3) * .5, cos(ph * .9)) * .03 * smoothstep(1., 3., hy);` : ''}
${hang ? `float dn = max(4.6 - hy, 0.); // hanging strands swing from their tips
transformed.xz += vec2(sin(uTime * 1.6 + ip.x * .3 + transformed.y * .8), cos(uTime * 1.3 + ip.z * .3 + transformed.y * .7)) * dn * .07;` : ''}
#endif`)
    .replace('#include <project_vertex>', `#include <project_vertex>
{ mat3 nm = mat3(modelMatrix);
#ifdef USE_INSTANCING
  nm = nm * mat3(instanceMatrix);
#endif
  vWN = normalize(nm * objectNormal); vUpN = vWN.y;
  vec4 wp4 = vec4(transformed, 1.);
#ifdef USE_INSTANCING
  wp4 = instanceMatrix * wp4; // (where this one stands: each rock its own grain, each tree its own cloud shadow)
#endif
  vWPos = (modelMatrix * wp4).xyz;${bark ? `
#ifdef USE_INSTANCING
  vec3 foot = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz;
  vBaseH = vWPos.y - foot.y; vTreeSeed = fract(sin(dot(foot.xz, vec2(12.9898, 78.233))) * 43758.5453);
#else
  vBaseH = 5.; vTreeSeed = .5;
#endif
` : ''} }`);
  // snow settles on whatever faces the sky, in uneven patches
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uSnowK, uSnowfall; varying float vUpN; varying vec3 vWPos; varying vec3 vWN;' + CLOUD_HEAD + (stone ? STONE_HEAD : '') + (bark ? BARK_HEAD : ''))
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= cloudShadow(vWPos);')
    .replace('#include <color_fragment>', `#include <color_fragment>
${stone ? STONE_COLOR : ''}
${bark ? BARK_COLOR : ''}
{ float k = max(uSnowK, uSnowfall * .75);
  if (k > .01) {
    float patchy = fract(sin(dot(floor(vWPos.xz * 2.3 + vWPos.y * 1.7), vec2(12.9898, 78.233))) * 43758.5453);
    float sn = smoothstep(.15, .55, vUpN + (patchy - .5) * .35) * k;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .96, 1.), sn);
  } }`);
  if (bark) { sh.uniforms.uWet = ATMOS.wet; sh.uniforms.uMossK = { value: bark }; } // (the bark's own surface: barkDetail.js)
  if (stone) { // the rock's own grain, cracks, lichen and relief (stoneDetail.js)
    sh.uniforms.uWet = ATMOS.wet; sh.uniforms.uLichen = { value: 1 }; sh.uniforms.uStreak = { value: 0 };
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + STONE_BUMP);
  }
  if (rim) { // (and the sun through the leaves: leafLight.js)
    sh.uniforms.uSunDir = ATMOS.sunDir; sh.uniforms.uSunCol = ATMOS.sunCol;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + LEAF_HEAD)
      .replace('#include <opaque_fragment>', LEAF_BODY);
  }
}
