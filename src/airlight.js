// The air between you and things (대기 원근), and the clouds' shadows moving over the land.
//
// three.js fogs a thing by how far off it is, toward one flat colour. Real air does more, and this puts it in for
// everything drawn with fog at once (it patches three's own fog and shadow chunks, so import it before any material
// is made: main.js does so first of all):
//
//   · mist is heavy and lies low. How thick it is between the eye and a point goes by the heights the look passes
//     through (an exponential atmosphere, integrated along the line): the lowlands fade as they did, and a mountain
//     stands up out of the haze, seen for kilometres (farland.js draws it). From a summit the valleys fill with it.
//   · the haze is lit. Toward a low sun it glows as the sky behind it does, so far ridges melt into the sunset
//     instead of standing before it as grey card; away from the sun it is cool.
//   · blue light scatters first: what is halfway into the haze goes blue before it goes pale.
//
// The clouds' shadows: the light of the sun and moon is dimmed under the very clouds that are in the sky (cloudSea.js
// draws them from the same field, cloudField), worked out at each corner of a mesh, where it costs nothing to speak of.
//
// The values live in plain objects (AIR), not three.js vectors: three clones a material's uniforms, but an object it
// doesn't know it leaves as it is, so every material shares these and one write a frame reaches them all.
import * as THREE from 'three';
import { HEAVE } from './leaHeave.js';

const v4 = (x = 0, y = 0, z = 0, w = 0) => ({ x, y, z, w });
/** m: by here everything is lost in the haze (the far land is laid only a little past it: farland.js) */
export const AIR_END = 1200; // (2000 at first: the far ridges' coarse peaks still stood out over the mist in the lowlands, dark pieces floating on
// the sky — jehoon's phone, Dec 28 — so the air closes as the far land grows coarse, ~1 km: farland.js)
export const AIR = {
  uAirSun: { value: v4(0, 1, 0, 0) },   // xyz: toward the sun, as the camera sees it; w: how strongly the haze glows round it
  uAirUp: { value: v4(0, 1, 0, 0) },    // xyz: up, as the camera sees it; w: the eye's height (m)
  uAirHalo: { value: v4(0, 0, 0, 1) },  // rgb: the glow round the sun; w: on (0: plain fog: under the sea, other scenes)
  uAirBand: { value: v4(0, 0, 0, 0) },  // rgb: the golden band at dawn and dusk; w: the height the mist lies at (m)
  uAirFar: { value: v4(2600, 24, 1, AIR_END) }, // x: how far clear air lets one see (m); y: the mist's scale height (m); z: how blue;
  // w: where the haze closes altogether (m; 0: never). The far land is coarse past a kilometre (farland.js): rather than
  // show its jagged ridges, the air takes it, from half this distance on (jehoon, Dec 28: "멀리보이는 곳을 깨지게
  // 유지해야하면 차라리 안개처리해")
  // a call going out over the land, and its echo coming back (echoCall.js): a shell of light where the sound just now
  // is. V: xyz where it came from, as the camera sees it, w: how far it has got (m). C: rgb its light, w: 1 while it goes
  uPulseV: { value: v4() }, uPulseC: { value: v4() }, uPulseV2: { value: v4() }, uPulseC2: { value: v4() },
  uCloudA: { value: v4(0, 0, 0.7, 0) }, // xy: how far the clouds have drifted; z: the cover's threshold; w: how dark their shadows are (0: none)
  uCloudB: { value: v4(0, 0, 560, 0) }, // xy: from the ground to the clouds along the light, per metre up; z: how high they are (m)
};

/** the clouds' field: 256 × 256 of noise. R: a lattice of random values; G and B: the same twice over, B one step of
 *  height on from G, so one look at the texture gives a point in a volume (Inigo Quilez's packing) */
export const NOISE_N = 256;
export function noiseTexels(seed = 9161) {
  const n = NOISE_N, a = new Uint8Array(n * n), out = new Uint8Array(n * n * 4);
  let s = seed >>> 0;
  for (let i = 0; i < n * n; i++) { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); a[i] = (t ^ (t >>> 14)) >>> 24; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4;
    out[i] = a[y * n + x]; out[i + 1] = a[((y + 91) % n) * n + ((x + 53) % n)];
    out[i + 2] = a[((y + 91 + 17) % n) * n + ((x + 53 + 37) % n)]; out[i + 3] = 255;
  }
  return out;
}
let NOISE = null;
export function noiseTexture() {
  if (NOISE) return NOISE;
  NOISE = new THREE.DataTexture(noiseTexels(), NOISE_N, NOISE_N, THREE.RGBAFormat);
  NOISE.wrapS = NOISE.wrapT = THREE.RepeatWrapping;
  NOISE.minFilter = NOISE.magFilter = THREE.LinearFilter; NOISE.generateMipmaps = false;
  NOISE.clone = () => NOISE; // (materials clone their uniforms: they all keep this one)
  NOISE.needsUpdate = true;
  return NOISE;
}
AIR.uAirNoise = { value: noiseTexture() };
/** the hills' own shadows out in the great meadows (leaLight.js works them out: past the few dozen metres of the sun's shadow maps a hill
 *  threw none). uLeaL: x: 1 / m the map covers; y: how far from the last picture of them to the next; w: on (0 everywhere else, and
 *  then nothing is looked up). uLeaMap: r, g: how much sun reaches a place past the hills, the last picture and the next; b, a: past the firs */
export const LEA_N = 256;
/** 0..1: the far blades stand (leaSheet.js): the ground under them is the shade between them, not a picture of them */
AIR.uLeaB = { value: 0 }; AIR.uHvA = { value: HEAVE.A }; AIR.uHvB = { value: HEAVE.B }; AIR.uHvC = { value: HEAVE.C }; // (and its waves: leaHeave.js)
AIR.uLeaL = { value: v4(1 / 2048, 0, 0, 0) };
{
  const t = new THREE.DataTexture(new Uint8Array(LEA_N * LEA_N * 4).fill(255), LEA_N, LEA_N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.clone = () => t; t.needsUpdate = true;
  AIR.uLeaMap = { value: t };
}
/** the mist that lies in some of the meadows' valleys, along the river and round the foot of the basin's hill, and nowhere else (leaLight.js). uLeaF: x: 1 / m the
 *  picture covers; y: how high its top lies (m); z: how thick, 1 / m; w: on (0 everywhere else, and then nothing is looked up). uLeaFog: r: how much of it lies there;
 *  g, b: how much light falls into it, the last picture and the next. uLeaE: x: how much of it lies about the eye; y: from the one picture to the other; zw: how far the wind has carried its swells (a) */
AIR.uLeaF = { value: v4(1 / 2048, 30, 0.01, 0) }; AIR.uLeaE = { value: v4() };
{
  const t = new THREE.DataTexture(new Uint8Array(128 * 128 * 4), 128, 128, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.clone = () => t; t.needsUpdate = true;
  AIR.uLeaFog = { value: t };
}

/** how the clouds lie over the land at p (m), before any cover is cut out of it: about .5 on the whole, .1–.9 */
export const CLOUD_FIELD = /* glsl */ `
float airN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uAirNoise, (i + f + .5) / ${NOISE_N}., 0.).r; }
float cloudField(vec2 p){ p = p * .00092 + uCloudA.xy; return airN(p) * .52 + airN(p * 2.13 + 3.1) * .3 + airN(p * 4.7 - 1.7) * .18; }
`;

/** the same on this side of the glass: whether (x, y, z) lies in a cloud's shadow just now, 0 in the sun … 1 under it */
export function cloudShade(x, y, z) {
  const A = AIR.uCloudA.value, B = AIR.uCloudB.value; if (A.w < 0.02) return 0;
  const d = noiseTexture().image.data, N = NOISE_N, up = B.z - y, wrap = (i) => ((i % N) + N) % N;
  const at = (i, j) => d[(wrap(j) * N + wrap(i)) * 4] / 255;
  const n = (px, py) => {
    const i = Math.floor(px), j = Math.floor(py); let f = px - i, g = py - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
    return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
  };
  const px = (x + B.x * up) * 0.00092 + A.x, py = (z + B.y * up) * 0.00092 + A.y;
  const v = n(px, py) * 0.52 + n(px * 2.13 + 3.1, py * 2.13 + 3.1) * 0.3 + n(px * 4.7 - 1.7, py * 4.7 - 1.7) * 0.18;
  const t = Math.max(0, Math.min(1, (v - A.z - 0.02) / 0.13));
  return t * t * (3 - 2 * t);
}

/** needs fogNear, fogFar and the uniforms above */
export const AIR_GLSL = /* glsl */ `
uniform vec4 uAirSun, uAirUp, uAirHalo, uAirBand, uAirFar, uPulseV, uPulseC, uPulseV2, uPulseC2;
/** the light of a sound passing over what stands at v (in the camera's own space) */
vec3 soundShell(vec3 v, vec4 from, vec4 c){
  if (c.w < .5) return vec3(0.);
  float r = length(v - from.xyz) - from.w, w = 2. + from.w * .03; // (a front, and the ripples dying away behind it)
  return c.rgb * (exp(-r * r / (w * w)) + (r < 0. ? (.34 + .22 * cos(r * 6.2832 / (w * 2.6))) * exp(r / (w * 4.5)) : 0.));
}
/** how much of what stands d metres off, at height y, is lost in the air (0..1) */
float airLost(float d, float y, float near, float far){
  float a = max(uAirUp.w - uAirBand.w, 0.), b = max(y - uAirBand.w, 0.), H = uAirFar.y;
  float thick = abs(b - a) < .5 ? exp(-min(a, b) / H) : H * (exp(-a / H) - exp(-b / H)) / (b - a); // the mist passed through, 1 down in it
#ifdef AIR_NO_END
  float end = 1.; // (a sandstorm's column: seen coming from far off, as it always was: tornadoView.js)
#else
  float end = uAirFar.w > 0. ? 1. - smoothstep(uAirFar.w * .5, uAirFar.w, d) : 1.;
#endif
  return 1. - (1. - smoothstep(near, far, d * thick)) * exp(-d / uAirFar.x) * end;
}
/** the haze's own colour looking along v (in the camera's own space) */
vec3 airGlow(vec3 v, vec3 base){
  float c = dot(v, uAirSun.xyz), s = max(c, 0.), h = max(c * .5 + .5, 0.), up = dot(v, uAirUp.xyz);
  float s2 = s * s, s4 = s2 * s2, s8 = s4 * s4, s16 = s8 * s8; // (s⁶ and s⁶⁰, as the sky has them: this runs for every blade of grass)
  return base + (uAirBand.rgb * h * h * h * (1. - smoothstep(0., .32, up)) + uAirHalo.rgb * (s4 * s2 * .35 + s16 * s16 * s16 * s8 * s4 * .6) * uAirSun.w);
}
vec3 airOver(vec3 c, vec3 v, float d, float y, vec3 base, float near, float far){
  float f = airLost(d, y, near, far);
  if (f < .004) return c; // (near by, the air is clear)
  return mix(c, airGlow(v, base), mix(vec3(f), vec3(f * (.86 + .14 * f), f * (.95 + .05 * f), min(1., f * (1.14 - .14 * f))), uAirFar.z));
}
/** the meadows' valley mist between the eye and what stands d metres off at p (x and z in the world, its height y): soft on top, and light where light falls into it */
uniform vec4 uLeaF, uLeaE; uniform sampler2D uLeaFog;
vec3 leaMist(vec3 c, vec3 v, float d, vec2 p, float y, vec3 base){
  float e = uAirUp.w; if (min(y, e) > uLeaF.y + 34.) return c;
  vec4 m = textureLod(uLeaFog, p * uLeaF.x, 0.);
  if (m.r < .01 && (uLeaE.x < .02 || e > uLeaF.y + 40.)) return c; // (none there, and none here)
  // (its top is no level: it lies in slow swells, higher where there is more of it)
  float w = textureLod(uLeaFog, p * uLeaF.x * 1.37 + uLeaE.zw, 0.).a, top = uLeaF.y + 22. * (m.r - .75) + 26. * (w - .5);
  // how deep under it each end lies, eased over some twenty metres, and so how much of the way leads through it
  float a = clamp((top - e + 12.) / 24., 0., 1.), b = max(top + 11. - y, 0.); b = b * b / (b + 14.);
  float way = d * mix(clamp(b / max(e - y, 1.), 0., 1.), 1., a), f = 1. - exp(-way * uLeaF.z * mix(m.r, mix(uLeaE.x, m.r, .5), a) * (.5 + w) * mix(min(1., b / 12.), mix(.3, 1., min(1., b / 12.)), a));
  if (f < .004) return c;
  float s = max(dot(v, uAirSun.xyz), 0.), s2 = s * s, lit = mix(m.g, m.b, uLeaE.y);
  return mix(c, airGlow(v, base) * (.8 + .5 * lit) + uAirHalo.rgb * s2 * s2 * (.1 + .35 * lit) * uAirSun.w, min(f, .93) * uLeaF.w);
}
`;

let patched = false;
export function patchAir() {
  if (patched) return;
  patched = true;
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = C.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogPos;');
  C.fog_vertex = C.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z; vFogPos = mvPosition.xyz;');
  C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogPos;\n' + AIR_GLSL);
  C.fog_fragment = C.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `
	#ifdef FOG_EXP2
		gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
	#else
		gl_FragColor.rgb += soundShell( vFogPos, uPulseV, uPulseC ) + soundShell( vFogPos, uPulseV2, uPulseC2 );
		if ( uAirHalo.w > .5 ) {
			float airD = length( vFogPos );
			vec3 airV = vFogPos / max( airD, 1e-4 );
			gl_FragColor.rgb = airOver( gl_FragColor.rgb, airV, airD, uAirUp.w + dot( vFogPos, uAirUp.xyz ), fogColor, fogNear, fogFar );
			if ( uLeaF.w > .003 ) gl_FragColor.rgb = leaMist( gl_FragColor.rgb, airV, airD, cameraPosition.xz + ( vFogPos * mat3( viewMatrix ) ).xz, uAirUp.w + dot( vFogPos, uAirUp.xyz ), fogColor );
		} else gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
	#endif`);
  // the clouds' shadows: at each corner, up along the light to where the clouds are
  C.shadowmap_pars_vertex += `
#ifdef USE_SHADOWMAP
	varying float vCloudSh; uniform vec4 uCloudA, uCloudB, uLeaL; uniform sampler2D uAirNoise, uLeaMap;
	${CLOUD_FIELD}
#endif
`;
  C.shadowmap_vertex += `
#ifdef USE_SHADOWMAP
	vCloudSh = 1.;
	if ( uCloudA.w > .001 ) vCloudSh = 1. - uCloudA.w * smoothstep( .0, .13, cloudField( worldPosition.xz + uCloudB.xy * ( uCloudB.z - worldPosition.y ) ) - uCloudA.z - .02 );
	if ( uLeaL.w > .001 ) {
		vec4 leaS = textureLod( uLeaMap, worldPosition.xz * uLeaL.x, 0. );
		float leaK = mix( leaS.r, leaS.g, uLeaL.y );
		#ifndef USE_INSTANCING
			leaK *= mix( 1., mix( leaS.b, leaS.a, uLeaL.y ), smoothstep( 26., 44., distance( worldPosition.xyz, cameraPosition ) ) ); // (near by the firs throw their own: the sun's shadow maps)
		#endif
		vCloudSh *= 1. - uLeaL.w * ( 1. - leaK );
	}
#endif
`;
  C.shadowmap_pars_fragment = `
#ifdef USE_SHADOWMAP
	varying float vCloudSh;
#endif
` + C.shadowmap_pars_fragment;
  const ret = 'return mix( 1.0, shadow, shadowIntensity );', at = C.shadowmap_pars_fragment.indexOf(ret); // (the first: the sun's and the moon's)
  if (at >= 0) C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.slice(0, at) + 'return mix( 1.0, shadow, shadowIntensity ) * vCloudSh;' + C.shadowmap_pars_fragment.slice(at + ret.length);
  // every material with fog carries these: three's own, and those made from its fog uniforms
  Object.assign(THREE.UniformsLib.fog, AIR);
  for (const k in THREE.ShaderLib) { const u = THREE.ShaderLib[k].uniforms; if (u && u.fogColor) Object.assign(u, AIR); }
}
patchAir();
