// The grass's sun shadow weighted light by light (grass.js, meadowBlades.js): see the note in the GLSL.
export const SUN_SHADOW_W = /* glsl */ `
/* the sun's shadow on the grass, as the ground and the trees take it: the sun is two lights taking turns (sky.js), each
   with its own shadow map, and the resting one's map is old (drawn where the sun and you were a few seconds before).
   getShadowMask multiplied both in, so a resting map's old shadows (your own, a step behind) lay on the grass alone;
   weighted by each light's own strength they cross-fade with it as the ground's do, and the resting one is not read at
   all (one shadow lookup a pixel instead of two, most of the time) */
float sunShadowW() {
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  float s = 0., w = 0.;
  DirectionalLightShadow dls;
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
    { float wi = dot( directionalLights[ i ].color, vec3( 1. ) );
      if ( wi > 0. ) { dls = directionalLightShadows[ i ]; s += wi * ( receiveShadow ? getShadow( directionalShadowMap[ i ], dls.shadowMapSize, dls.shadowIntensity, dls.shadowBias, dls.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1. ); w += wi; } }
  }
  #pragma unroll_loop_end
  return w > 0. ? s / w : 1.;
#else
  return getShadowMask();
#endif
}
`;
