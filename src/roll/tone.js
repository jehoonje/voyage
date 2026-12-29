// The colours of the autumn wood, for whatever draws it (GLSL): the trees from far off, the ground that wears them, the water that mirrors them.
/** the colours of the wood: t a tree's own (0..1), a and b where it stands */
export const CROWN_TONE = /* glsl */ `
vec3 crownTone(float t, float a, float b){
  vec3 rust = vec3(.47, .17, .085), wine = vec3(.33, .1, .075), fire = vec3(.66, .27, .1), gold = vec3(.66, .43, .17), dun = vec3(.4, .27, .15);
  float q = fract(t * 7.31 + a * .9); vec3 c = mix(rust, wine, smoothstep(.45, .8, b + (t - .5) * .5));
  c = mix(c, fire, smoothstep(.45, .7, q) * .8); c = mix(c, gold, smoothstep(.74, .9, q) * (.35 + .65 * smoothstep(.35, .65, a))); c = mix(c, dun, smoothstep(.12, .02, fract(t * 13.7)) * .8);
  return c * (.82 + .36 * fract(t * 23.3));
}
`;
