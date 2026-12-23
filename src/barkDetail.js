// The bark's own surface (나무껍질 질감): the trunks wore their bark as a flat picture. Real bark stands out in ridges
// and furrows that catch the light (the picture's own dark furrows now dent it: three's bump mapping, vegetation.js);
// moss grows on the side the sun rarely reaches (here, the north) and low down where the ground keeps it damp; the
// last half-metre is darkened by soil splashed up and the damp; in rain the bark soaks dark, and the water runs down
// it in streaks; and no two trees are quite the same colour. vegPatch.js puts this into the trunks' materials.

/** GLSL: needs vWPos, vWN, vBaseH (m above its own foot), vTreeSeed; uWet (rain), uMossK (how mossy this kind of
 *  bark gets), uSnowK (a snowed-over tree keeps no green) */
export const BARK_HEAD = /* glsl */ `
uniform float uWet, uMossK;
varying float vBaseH, vTreeSeed;
float bk_h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float bk_n3(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(bk_h3(i), bk_h3(i + vec3(1., 0., 0.)), f.x), mix(bk_h3(i + vec3(0., 1., 0.)), bk_h3(i + vec3(1., 1., 0.)), f.x), f.y),
             mix(mix(bk_h3(i + vec3(0., 0., 1.)), bk_h3(i + vec3(1., 0., 1.)), f.x), mix(bk_h3(i + vec3(0., 1., 1.)), bk_h3(i + vec3(1., 1., 1.)), f.x), f.y), f.z);
}
`;

/** GLSL, in color_fragment (before the snow) */
export const BARK_COLOR = /* glsl */ `
{
  float near = 1. - smoothstep(30., 90., distance(vWPos, cameraPosition));
  vec3 wn = normalize(vWN);
  vec3 c = diffuseColor.rgb;
  // each tree its own shade: a little warmer or greyer, lighter or darker
  c *= vec3(1. + (vTreeSeed - .5) * .16, 1. + (fract(vTreeSeed * 7.3) - .5) * .1, 1. + (fract(vTreeSeed * 13.7) - .5) * .12);
  // moss: on the north side (away from the sun), thickest low on the trunk, in soft patches; none under snow
  float north = smoothstep(.05, -.75, wn.z) * (1. - abs(wn.y));
  float low = 1. - smoothstep(.4, 2.6 + vTreeSeed * 1.8, vBaseH);
  float patchy = smoothstep(.35, .7, bk_n3(vWPos * vec3(2.2, .9, 2.2)) + bk_n3(vWPos * 9.) * .2 * near);
  float moss = clamp(north * (.35 + .65 * low) * patchy * uMossK * (1. - uSnowK), 0., 1.);
  vec3 mc = mix(vec3(.28, .38, .14), vec3(.42, .5, .2), bk_n3(vWPos * 4.1));
  c = mix(c, mc * (.8 + .3 * bk_n3(vWPos * 14.)), moss * .8);
  // the foot: soil splashed up and the damp of the ground
  c *= mix(1., .62 + .2 * bk_n3(vWPos * 6.), 1. - smoothstep(.05, .55, vBaseH));
  // rain soaks it dark, and runs down in streaks
  float runs = smoothstep(.45, .75, bk_n3(vec3(vWPos.x * 6., vWPos.y * .35 - uWet * .2, vWPos.z * 6.)));
  c *= 1. - uWet * (.28 + .22 * runs);
  diffuseColor.rgb = c;
}`;
