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
