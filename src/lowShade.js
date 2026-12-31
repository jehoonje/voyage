// A shadow for what stands no higher than one's knee (the little ones that go along: pets/).
//
// The sun's shadow maps (sky.js; the rolled land's: roll/index.js) are coarse, some 8 cm a dot on a phone, so whatever takes
// their shadows looks a little way off itself, up from its own surface (normalBias) and on toward the sun (bias), lest the
// ground shade itself in stripes. Up a hillside or under a tree that goes unseen; but together it is over half a metre, and whatever is lower
// than that threw no shadow at all: a pet stood on the sand as if pasted there (jehoon's phone, Dec 31).
// So such a thing is drawn into the shadow map just that much further up and on: the two cancel, and its shadow lies where it should, from its feet on.
// Nothing more is drawn for it than before, and no other shadow changes. (A figure's shadow, which would begin a step away from its feet, does the same up to the knee: character/shade.js.)
import * as THREE from 'three';

const SELF = 0.9; // m toward the sun within which it is not shaded: by its own raised self, that is (the trees, a roof still shade it)

/** the sun in scene whose shadows fall there: how far off itself the ground looks, m: { up (along the ground's own up), on (toward the sun) } */
export function shadeGap(scene) {
  const l = scene.children.find((o) => o.isDirectionalLight && o.castShadow); if (!l) return { up: 0, on: 0 };
  const c = l.shadow.camera; return { up: l.shadow.normalBias, on: -l.shadow.bias * (c.far - c.near) };
}

const lean = new THREE.Vector3();
/** which way is up from the ground at (x, z), about the height y: out goes over to it by k. floor(x, z, y): the height one stands at there, coming from y */
export function groundUp(floor, x, y, z, out, k = 1) {
  const e = 0.3, f = (a, b) => { const d = floor(x + a, z + b, y + 0.2) - floor(x - a, z - b, y + 0.2); return Math.abs(d) < 0.9 ? d / (2 * e) : 0; }; // (more than that is an edge, not a slope)
  return out.lerp(lean.set(-f(e, 0), 1, -f(0, e)).normalize(), k).normalize();
}

/** mesh (skinned or not) throws its shadow so. knee: for a whole figure, m above its feet by which it is drawn where it is again (0: all of it is so low):
 *  its shadow then starts at its feet, and its own lap and shoes don't take it for something over them.
 *  set(gap, n, foot): in which land (shadeGap), the ground's own up under it ({ x, y, z }), and how high its feet are */
export function lowShade(mesh, knee = 0) {
  const uUp = { value: new THREE.Vector3(0, 0, 0) }, uOn = { value: 0 }, uFoot = { value: new THREE.Vector2(0, knee) }, mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uUp = uUp; s.uniforms.uOn = uOn; s.uniforms.uFoot = uFoot; // (seen from the sun: toward it is +z)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uUp; uniform float uOn; uniform vec2 uFoot;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nfloat low = uFoot.y > 0. ? 1. - smoothstep(.15, uFoot.y, (modelMatrix * vec4(transformed, 1.)).y - uFoot.x) : 1.;\nmvPosition.xyz += ((viewMatrix * vec4(uUp, 0.)).xyz + vec3(0., 0., uOn)) * low; gl_Position = projectionMatrix * mvPosition;');
  };
  mat.customProgramCacheKey = () => 'low-shade';
  mesh.customDepthMaterial = mat;
  return { set(gap, n, foot = 0) { uUp.value.set(n.x, n.y, n.z).multiplyScalar(gap.up); uOn.value = knee ? gap.on - 0.03 : gap.on + 0.02; uFoot.value.x = foot; } };
}

/** mat: worn by such a thing, and shaded by all but itself */
export function notByItself(mat) {
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.shadowSide = THREE.FrontSide;
  mat.onBeforeCompile = (s, r) => {
    was.call(mat, s, r);
    s.vertexShader = s.vertexShader.replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
    vDirectionalShadowCoord[ i ].z -= ${SELF} * length( vec3( directionalShadowMatrix[ i ][ 0 ].z, directionalShadowMatrix[ i ][ 1 ].z, directionalShadowMatrix[ i ][ 2 ].z ) );
  }
  #pragma unroll_loop_end
#endif`);
  };
  mat.customProgramCacheKey = () => key + '|not-self';
  return mat;
}
