// A shadow map read only for a light that is lit. The sun is two lights taking turns (sky.js): the one at rest has no
// strength, yet three's lighting read its shadow map for every lit pixel of every thing in the world all the same
// (a soft shadow is several reads), and threw the answer away against its zero strength. Here the read is skipped when
// the light has no strength (the same picture to the last bit: a zero light adds nothing either way); a uniform test,
// so the whole screen takes the same branch. Patched into three's shader chunk before anything is compiled.
import * as THREE from 'three';

const FROM = '( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]';
const TO = '( directLight.visible && receiveShadow && dot( directLight.color, vec3( 1. ) ) > 0. ) ? getShadow( directionalShadowMap[ i ]';
export const SHADOW_SKIP = THREE.ShaderChunk.lights_fragment_begin.includes(FROM);
if (SHADOW_SKIP) THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(FROM, TO);

// And a lamp's light worked out only where it reaches. The campfires, the headlamp and the lantern stay in the scene
// dark when they are out (lit or not, the shaders stay the same: putting one out or lighting it never rebuilds every
// shader in view, which stops the game for a moment). three worked each dark or far-off lamp's light out all the same,
// for every lit pixel, and added nothing. Here a point or spot light adds itself only where it reaches (three's own
// directLight.visible: lit and in range, and for a spot inside its cone): the same picture to the last bit.
const DIRECT = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
function lampsOnlyWhereLit(src) {
  let out = src, at = 0;
  for (const info of ['getPointLightInfo( pointLight, geometryPosition, directLight );', 'getSpotLightInfo( spotLight, geometryPosition, directLight );']) {
    const i = out.indexOf(info, at); if (i < 0) return src;
    const j = out.indexOf(DIRECT, i); if (j < 0) return src;
    out = out.slice(0, j) + 'if ( directLight.visible ) ' + out.slice(j); at = j + DIRECT.length;
  }
  return out;
}
const LAMPS = lampsOnlyWhereLit(THREE.ShaderChunk.lights_fragment_begin);
export const LAMP_SKIP = LAMPS !== THREE.ShaderChunk.lights_fragment_begin;
THREE.ShaderChunk.lights_fragment_begin = LAMPS;
