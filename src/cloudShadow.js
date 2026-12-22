// Cloud shadows (구름 그림자): on a day of broken cloud each cloud throws its shadow on the land, and the shadows sail
// across the hills with the wind. Worked out per point of the ground: the way up toward the sun, where it crosses the
// cloud layer (~900 m up), is that bit of cloud thick there? So a shadow lies off from the cloud toward the side away
// from the sun, longer when the sun is low, as a real one does. Thin cloud throws none; under a full overcast the whole
// day is already dim (sky.js), so they fade out there too. The terrain, the trees and the grass all use this one
// function, with the shared values in atmos.js (sky.js keeps them up to date).
export const CLOUD_HEAD = /* glsl */ `
uniform float uCloudCover, uCloudT, uCloudDay; uniform vec3 uCloudSun;
float cs_h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float cs_vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(cs_h(i), cs_h(i + vec2(1., 0.)), f.x), mix(cs_h(i + vec2(0., 1.)), cs_h(i + 1.), f.x), f.y); }
float cloudShadow(vec3 wp){
  float k = uCloudDay * smoothstep(.15, .35, uCloudCover) * (1. - smoothstep(.62, .9, uCloudCover));
  if (k < .01) return 1.;
  vec2 q = wp.xz + uCloudSun.xz / max(uCloudSun.y, .18) * (900. - wp.y);
  q = q * .0017 + vec2(uCloudT * .0042, uCloudT * .0013);
  float n = cs_vn(q) * .5 + cs_vn(q * 2.03 + 7.1) * .3 + cs_vn(q * 4.1 - 3.) * .2;
  float th = 1. - uCloudCover;
  float dens = smoothstep(th - .05, th + .25, n + (uCloudCover - .45) * .25);
  return 1. - dens * .6 * k;
}`;
/** the uniforms each material that uses it takes (atmos.js's shared values) */
export function cloudUniforms(ATMOS) {
  return { uCloudCover: ATMOS.cloudCover, uCloudT: ATMOS.cloudT, uCloudDay: ATMOS.cloudDay, uCloudSun: ATMOS.sunDir };
}
