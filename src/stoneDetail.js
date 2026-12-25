// The stone's own surface (바위 질감): a boulder was one flat colour, lit by its few big facets. Up close real rock is
// never that: its grain mottles it light and dark; the cracks and pits hold shade; a sedimentary rock (the desert's
// red stone) shows its beds as bands; lichen grows in round crusts, grey-green or orange, wherever the rock faces the
// sky and the rain, never in the cracks; on a sunny desert cliff, water running down for centuries has painted dark
// streaks of desert varnish; and rain darkens it all. The small bumps of its surface catch the light too, so the
// shading isn't the facets' alone.
// All of it from world-space noise (no textures: nothing to download, no seams, no two rocks the same), faded out with
// distance where it would only shimmer. vegetation.js puts it into the rocks' and the stone models' materials.

/** GLSL: noise and the surface's fields. Needs varyings vWPos (world position) and vWN (world normal), and uWet. */
export const STONE_HEAD = /* glsl */ `
float st_h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float st_n3(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(st_h3(i), st_h3(i + vec3(1., 0., 0.)), f.x), mix(st_h3(i + vec3(0., 1., 0.)), st_h3(i + vec3(1., 1., 0.)), f.x), f.y),
             mix(mix(st_h3(i + vec3(0., 0., 1.)), st_h3(i + vec3(1., 0., 1.)), f.x), mix(st_h3(i + vec3(0., 1., 1.)), st_h3(i + vec3(1., 1., 1.)), f.x), f.y), f.z);
}
float st_fbm(vec3 p){ return st_n3(p) * .5 + st_n3(p * 2.07 + 5.3) * .3 + st_n3(p * 4.13 - 2.1) * .2; }
// the surface's relief: broad lumps, and fine grain close by
float st_relief(vec3 p, float near){ return st_fbm(p * 1.6) * .7 + st_n3(p * 9.) * .3 * near; }
float st_rel0 = .5; // (the relief worked out once, in the colour, and used again for the bump)
uniform float uWet, uLichen, uStreak; // (uLichen: how much lichen this stone grows; uStreak: dark rain-streaks down any steep face, as on old masonry)
`;

/** GLSL, in color_fragment: the stone's colour, from its painted colour (diffuseColor) */
export const STONE_COLOR = /* glsl */ `
{
  float dist = distance(vWPos, cameraPosition);
  float near = 1. - smoothstep(25., 70., dist), mid = 1. - smoothstep(60., 220., dist);
  vec3 wn = normalize(vWN);
  float up = wn.y, steep = 1. - abs(up);
  vec3 base = diffuseColor.rgb;
  float sat = (max(base.r, max(base.g, base.b)) - min(base.r, min(base.g, base.b))) / max(max(base.r, max(base.g, base.b)), .05);
  float red = smoothstep(.22, .45, sat) * step(base.b, base.r); // (the desert's red stone)
  // (how much of this a pixel can afford: the full surface close by, less with distance, a single read far off —
  // worked out by branch, so the far rocks of a forest cost next to nothing)
  // grain: mottled light and dark, finer close by
  float g = mid > .01 ? st_fbm(vWPos * 1.3) : st_n3(vWPos * 1.3);
  float gf = near > .01 ? st_n3(vWPos * 7.) * near : 0.;
  vec3 c = base * (.8 + .38 * g + .16 * (gf - .5));
  if (mid > .01) {
  // its beds, on the red stone: bands across the face, a little wavy, some layers harder and paler
  float bed = sin(vWPos.y * 2.6 + g * 3.2);
  c *= mix(1., .9 + .16 * smoothstep(-.3, .8, bed) + .06 * sin(vWPos.y * 11.), red * mid);
  // cracks and pits hold the shade
  float rel = st_relief(vWPos, near); st_rel0 = rel;
  float cav = smoothstep(.42, .2, rel);
  c *= 1. - cav * .38 * mid;
  // lichen: round crusts on faces open to the sky, never in the cracks; grey-green mostly, some orange (none where the
  // sea's spray reaches: the shore rocks' lowest metres and a half)
  float lp = st_fbm(vWPos * .55 + 11.), lk = smoothstep(.56, .66, lp + st_n3(vWPos * 3.1) * .12 * near) * smoothstep(-.25, .45, up) * (1. - cav) * (1. - red * .7) * smoothstep(.9, 1.9, vWPos.y);
  vec3 lc = mix(vec3(.62, .66, .5), vec3(.8, .52, .22), smoothstep(.6, .75, st_n3(vWPos * .23 - 7.)));
  c = mix(c, lc * (.75 + .3 * g), clamp(lk * .7 * uLichen, 0., .9) * mid);
  // desert varnish: dark streaks down the steep sunny faces of the red stone, where water ran for centuries
  float vs = smoothstep(.55, .8, st_n3(vec3((vWPos.x + vWPos.z) * 1.9, vWPos.y * .14, (vWPos.x - vWPos.z) * 1.9)));
  c = mix(c, c * vec3(.42, .34, .3), vs * steep * max(red, uStreak) * .75 * mid);
  // the sea's marks on a rock at the shore: wet and dark from the water up to where the waves reach, and the lowest of it
  // furred with dark weed, its edge ragged (at sea level only: a rock up the beach or inland has none)
  float tide = smoothstep(1.15, .35, vWPos.y) * smoothstep(-1.3, -.25, vWPos.y) * step(.01, uLichen); // (not in the mines, whose rock grows no lichen: their tunnels run at any height)
  if (tide > .01) {
    float weed = smoothstep(.55, .25, vWPos.y + (g - .5) * .6);
    c = mix(c, c * vec3(.56, .53, .5), tide * .75 * mid);
    c = mix(c, vec3(.15, .19, .1) * (.75 + .5 * g), weed * tide * .65 * mid);
  }
  }
  // rain darkens it
  c *= 1. - uWet * .32;
  diffuseColor.rgb = c;
}`;

/** GLSL, after normal_fragment_maps: the small relief bends the lighting (view-space normal). Needs viewMatrix. */
export const STONE_BUMP = /* glsl */ `
{
  // (from how the relief worked out in the colour changes from one pixel to the next: one reading of it, not four)
  float dist = distance(vWPos, cameraPosition);
  float k = (1. - smoothstep(30., 110., dist)) * .55;
  if (k > .01) {
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
    float hx = dFdx(st_rel0), hy = dFdy(st_rel0);
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
    float det = dot(sx, r1);
    vec3 grad = sign(det) * (hx * r1 + hy * r2);
    normal = normalize(abs(det) * normal - grad * k * .35);
  }
}`;

/** Put the stone's surface into any of three's Lambert materials (ruins, mines): onBeforeCompile for it. lichen: how
 *  much lichen grows on it (0 underground); streak: dark rain-streaks down its steep faces (old dressed stone) */
export function stonePatch(mat, { lichen = 1, streak = 0, wet = null } = {}) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uLichen = { value: lichen }; sh.uniforms.uStreak = { value: streak }; sh.uniforms.uWet = wet || { value: 0 };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 wp4 = vec4(transformed, 1.); mat3 nm = mat3(modelMatrix);
#ifdef USE_INSTANCING
    wp4 = instanceMatrix * wp4; nm = nm * mat3(instanceMatrix);
#endif
    vWPos = (modelMatrix * wp4).xyz; vWN = normalize(nm * objectNormal); }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWN;' + STONE_HEAD)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + STONE_COLOR)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + STONE_BUMP);
  };
  mat.customProgramCacheKey = () => 'stone|' + (prev ? prev.toString().length : 0);
  return mat;
}
