// Sunlight through leaves (vegetation.js puts it in the foliage's shader; kept here, with no three.js, so the tools can
// compile it): leaves are thin, so with the sun behind them they let its light through, yellow-green (the chlorophyll
// takes the red and blue), brightest looking straight toward the sun through them, a faint glow from any side under it.
export const LEAF_HEAD = 'uniform float uRim; uniform vec3 uSunDir, uSunCol;';
export const LEAF_BODY = `outgoingLight += diffuseColor.rgb * uRim * pow(max(1. - abs(dot(normal, geometryViewDir)), 0.), 2.);
  { float th = max(dot(normalize(vWPos - cameraPosition), uSunDir), 0.);
    vec3 leaf = pow(diffuseColor.rgb, vec3(.8)) * vec3(1.05, 1.2, .55);
    outgoingLight += leaf * uSunCol * (pow(th, 5.) * .55 + pow(th, 1.5) * .1) * step(.02, uSunDir.y); }
#include <opaque_fragment>`;
