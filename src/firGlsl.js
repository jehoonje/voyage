// How a far fir is drawn from its picture (leaFirs.js, firPicture.js): the strip it hangs on, turned to whoever looks; the two sides
// nearest to theirs, one passing into the other; and the light on it, the very light the real one stands in.
import { CHUNK, FIR_MELT } from './reach.js';
import { SIDES, WIDE, LOW, HIGH, FW, FH } from './firPicture.js';

const num = (v) => v.toFixed(4);

const FIR_VERT = /* glsl */ `
#ifdef USE_INSTANCING
{ mat4 I = instanceMatrix; vec3 P = I[3].xyz; float sw = length(I[0].xyz), sh = length(I[1].xyz); mat3 B = mat3(I[0].xyz / sw, I[1].xyz / sh, I[2].xyz / sw);
  float d = distance(cameraPosition, P); ivec2 ch = ivec2(floor(P.xz / ${CHUNK}.)); // (does the real one stand there: farland.js, the same table)
  bool real = texelFetch(tReady, ch & 15, 0).r > .5 && all(lessThan(abs(P.xz - cameraPosition.xz), vec2(${CHUNK * 7}.)));
  vShow = real ? smoothstep(${num(FIR_MELT[0])}, ${num(FIR_MELT[1])}, d) : 1.;
  vec3 l = (cameraPosition - P - I[1].xyz * 3.6) * B; float a = atan(l.z, l.x), e = clamp(atan(l.y, length(l.xz)), 0., 1.15);
  float f = fract(a / 6.2831853) * ${SIDES}., i0 = floor(f), w1 = f - i0, turn = w1 * ${num((Math.PI * 2) / SIDES)};
  vI = vec3(mod(i0, ${SIDES}.), mod(i0 + 1., ${SIDES}.), smoothstep(.34, .66, w1)); vRow = smoothstep(.2, .44, e);
  float k = max(e - .85, 0.) * 1.6; vec3 r = vec3(sin(a), 0., -cos(a)), u = vec3(-cos(a) * sin(k), cos(k), -sin(a) * sin(k)); // (it stands upright, as the tree does; only from high over it does it lie back)
  float s = mix(aPart.x, 1. - aPart.y, position.y), w = min(1., (1. - s) * 1.3 + .14), S = mix(${num(LOW)}, ${num(HIGH)}, s); vQ = vec2(position.x * w * .5 + .5, s);
  transformed = r * position.x * w * ${num(WIDE)} + u * S; float hy = max(S, 0.);
  transformed.xz += vec2(sin(uTime * 1.1 + P.x * .13 + P.z * .07), cos(uTime * .9 + P.x * .05 - P.z * .11)) * hy * hy * .0032; // (the tree's own sway: vegPatch.js)
  firOut = w * ${num(WIDE)} * sw;
  vSeed = fract(sin(dot(P.xz, vec2(.713, 1.371))) * 4375.85);
  float c = cos(turn), n = sin(turn); mat3 M = mat3(viewMatrix) * mat3(B[0] / sw, B[1] / sh, B[2] / sw);
  vX = M * vec3(c, 0., n); vY = M[1]; vZ = M * vec3(-n, 0., c);
  if (vShow < .004) transformed = vec3(0., -4000., 0.); }
#endif`;
/* the strip stands where the trunk does, in the middle of its own tree, whose shadow would lie on all of it: so the sun's shadow is asked
   for where the outermost sprays are, that much nearer the sun */
const FIR_SHADE = /* glsl */ `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
    { mat4 m = directionalShadowMatrix[ i ]; vDirectionalShadowCoord[ i ].z -= firOut * length( vec3( m[0].z, m[1].z, m[2].z ) ); }
  }
  #pragma unroll_loop_end
#endif`;
const C45 = num(Math.cos((Math.PI * 2) / SIDES)), S45 = num(Math.sin((Math.PI * 2) / SIDES));
const FIR_LOOK = /* glsl */ `
/** the two pictures nearest to where one looks from, one passing into the other: how it looks there (c: how much each of them covers) */
vec4 firLook(float row, float lod, out vec2 c){
  vec2 k = vec2(${num(1 / SIDES)}, .5); vec4 A = textureLod(uFirLook, (vec2(vI.x, row) + vQ) * k, lod); c = vec2(A.a, 0.);
  if (vI.z > .002) { vec4 B = textureLod(uFirLook, (vec2(vI.y, row) + vQ) * k, lod); c.y = B.a; A = mix(A, B, vI.z); }
  return A;
}
/** and how it faces there (its length: how much of it stands there; w: is it a leaf) */
vec4 firFace(float row, float lod, vec2 c){
  vec2 k = vec2(${num(1 / SIDES)}, .5); vec4 N = textureLod(uFirFace, (vec2(vI.x, row) + vQ) * k, lod); N.xyz -= .5 * c.x;
  if (vI.z > .002) { vec4 M = textureLod(uFirFace, (vec2(vI.y, row) + vQ) * k, lod); M.xyz -= .5 * c.y;
    M.xyz = vec3(M.x * ${C45} + M.z * ${S45}, M.y, M.z * ${C45} - M.x * ${S45}); N = mix(N, M, vI.z); }
  return N;
}`;
const FIR_FRAG = /* glsl */ `
{ vec2 tx = vQ * vec2(${num(FW)}, ${num(FH)}), gx = dFdx(tx), gy = dFdy(tx); float lod = max(0., .25 * log2(max(dot(gx, gx), 1e-8) * max(dot(gy, gy), 1e-8))); // (between what it is across and what it is down)
  if (vShow < .999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) > vShow) discard; // (as the real one's fading: forestry.js)
  float row = vRow > .998 ? 1. : 0.; bool two = vRow > .002 && vRow < .998; vec2 c, d;
  vec4 A = firLook(row, lod, c); if (two) A = mix(A, firLook(1., lod, d), vRow);
  if (A.a < .22) discard; // (most of what a strip covers is air: no more is asked of it)
  vec4 N = firFace(row, lod, c); if (two) N = mix(N, firFace(1., lod, d), vRow);
  firN = N.xyz / max(length(N.xyz), 1e-4); firLeaf = clamp(N.a / A.a, 0., 1.);
  A.rgb /= A.a; diffuseColor.rgb = A.rgb * A.rgb * mix(vec3(1.), vColor.rgb, firLeaf); diffuseColor.a = smoothstep(.22, .56, A.a);
  float fall = min(uSnowfall * .75 * mix(.7, 1.3, vSeed), 1.); if (fall > .01) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .96, 1.), smoothstep(.15, .55, firN.y) * fall); }`;

/** three's Lambert, made into it; leafLight: the light through leaves (vegetation.js LEAF_LIGHT) */
export function firPatch(sh, leafLight) {
  const vary = 'varying vec3 vI, vX, vY, vZ; varying vec2 vQ; varying float vRow, vShow, vSeed;';
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 aPart; uniform sampler2D tReady; uniform float uTime; float firOut = 0.; ${vary}`).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + FIR_VERT)
    .replace('#include <shadowmap_vertex>', '#include <shadowmap_vertex>\n' + FIR_SHADE);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uFirLook, uFirFace; uniform float uRim, uSnowfall; vec3 firN; float firLeaf; ${vary}${FIR_LOOK}`)
    .replace('#include <color_fragment>', FIR_FRAG).replace('#include <normal_fragment_maps>', 'normal = normalize(vX * firN.x + vY * firN.y + vZ * firN.z);')
    .replace('#include <lights_lambert_pars_fragment>', leafLight.replace('( back * .26', 'firLeaf * ( back * .26')) // (light comes through its sprays as through the near ones': vegetation.js)
    .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * uRim * pow(max(1. - abs(dot(normal, geometryViewDir)), 0.), 2.);\n#include <opaque_fragment>');
}
