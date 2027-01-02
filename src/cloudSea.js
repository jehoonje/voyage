// The clouds (구름): a real layer of them, half a kilometre up, lit through and through.
//
// They are a volume, not a picture: heaps of vapour standing on a flat base, billowing at the top, cut from one
// field of noise that drifts with the wind (airlight.js cloudField — the land's cloud shadows are cut from the same,
// so a shadow crossing the meadow is the shadow of a cloud you can look up and find). Sunlight is followed into
// them: dimmed by what vapour lies toward the sun (Beer's law), thrown mostly onward by the droplets (a forward
// Henyey–Greenstein lobe: the silver rim of a cloud before the sun), scattered about inside so thick clouds are
// white and not black, with the blue of the sky on top and the land's own light under them.
//
// Following light through a volume for every pixel of the screen would melt a phone. So it is done into a small round
// map of the whole sky (the upper half of the world flattened onto a disc), one sixteenth of it a frame: the clouds
// drift so slowly that nobody can tell. The sky, the sea and the salt flat's mirror then just look the answer up.
import * as THREE from 'three';
import { AIR, CLOUD_FIELD, noiseTexture } from './airlight.js';
import { Q, QUALITY } from './quality.js';

const TILES = 4; // the map is worked out in TILES × TILES pieces, one a frame

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uAirNoise; uniform vec4 uCloudA;
uniform vec3 uSunD, uSunC, uSkyC, uGndC, uHazeC; uniform float uDeep, uCirrus, uSteps, uTime2, uThick, uVeil;
varying vec2 vUv;
${CLOUD_FIELD}
float n3(vec3 p){ // (iq: two slices of a volume in one look)
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  vec2 rg = textureLod(uAirNoise, ((i.xz + vec2(37., 17.) * i.y) + f.xz + .5) / 256., 0.).gb;
  return mix(rg.x, rg.y, f.y);
}
const float BASE = 560., R = 90000.; // the layer's foot (m); a small world's curve, so the clouds sink at the horizon
/** how thick the vapour is at p (m), k 0..1 up through the layer; fine: with its billows */
float vapour(vec3 p, float k, bool fine){
  float d = cloudField(p.xz) - uCloudA.z - (k * k * .8 + k * .2) * mix(.2, .07, smoothstep(300., 700., uDeep));
  if (d <= 0.) return 0.;
  float foot = smoothstep(0., .06, k) * smoothstep(1., .85, k);
  if (!fine) return smoothstep(0., .1, d) * foot;
  // billows: round heads with sharp creases between them (folded noise), big ones wearing smaller ones; they swell
  // and boil slowly upward
  vec3 q = p * .0068 + vec3(uTime2 * .02, -uTime2 * .045, uTime2 * .01);
  float a = 1. - abs(n3(q) * 2. - 1.), b = 1. - abs(n3(q * 2.17 + 5.) * 2. - 1.), c = 1. - abs(n3(q * 4.6 - 3.) * 2. - 1.);
  float cut = (a * a * .56 + b * b * .3 + c * c * .16) * mix(.075, .15, k);
  return smoothstep(0., .07, d - cut + .014) * foot;
}
float hg(float c, float g){ float g2 = g * g; return (1. - g2) / pow(1. + g2 - 2. * g * c, 1.5); }
void main(){
  vec2 q = vUv * 2. - 1.; float l = dot(q, q);
  if (l > 1.06) { gl_FragColor = vec4(0.); return; }
  vec3 d = normalize(vec3(2. * q.x, max(1. - l, .004), 2. * q.y)); // (the disc back to a direction: stereographic)
  // through a layer that curves with the world
  float b = R * d.y, t0 = sqrt(b * b + 2. * R * BASE + BASE * BASE) - b, top = BASE + uDeep, t1 = sqrt(b * b + 2. * R * top + top * top) - b;
  float len = min(t1 - t0, 2600.), n = uSteps, dt = len / n;
  float jit = .2 + .6 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float c = dot(d, uSunD), phase = mix(hg(c, .62), hg(c, -.22), .42) * .55 + .28;
  vec3 col = vec3(0.); float T = 1.;
  // long strides through clear air; on meeting a cloud, a step back and short ones through it
  float t = t0 + jit * dt, end = t0 + len, big = dt * 1.5, small = dt * .55, clear = 1.;
  for (int i = 0; i < 48; i++) {
    if (float(i) >= n * 1.6 || t > end || T < .03) break;
    vec3 p = d * t;
    float alt = p.y + dot(p.xz, p.xz) / (2. * R), k = (alt - BASE) / uDeep;
    float dn = vapour(vec3(p.x, alt, p.z), k, true);
    if (dn < .004) { t += clear > .5 ? big : small * 1.6; clear = min(1., clear + .34); continue; }
    if (clear > .9) { t -= big - small; clear = 0.; continue; }
    clear = 0.;
    // toward the sun: how much vapour is in the light's way
    float od = 0., st = 46.;
    for (int j = 0; j < 4; j++) {
      vec3 s = vec3(p.x, alt, p.z) + uSunD * st; float ks = (s.y - BASE) / uDeep;
      if (ks < 1.) od += vapour(s, clamp(ks, 0., 1.), false) * st * .62;
      st *= 1.75;
    }
    float ext = dn * uThick, tau = od * uThick * .62;
    float beam = exp(-tau) + .42 * exp(-tau * .28) + .16 * exp(-tau * .08); // (once, a few times, many times scattered)
    vec3 light = uSunC * beam * phase * 1.12 + mix(uGndC, uSkyC, clamp(k * 1.4, 0., 1.)) * (.62 + .38 * k);
    float a = 1. - exp(-ext * small);
    col += T * a * light; T *= 1. - a; t += small;
  }
  float al = 1. - T;
  // ice clouds far above: combed out by the high wind
  if (uCirrus > .01) {
    vec2 h = d.xz / (d.y + .16);
    float w = airN(h * 1.3 + 9.); vec2 g = vec2(h.x * .9 + h.y * .35 + w * 1.1, h.y * 2.6 - h.x * .8 + w * 2.4 + airN(h * 2.9 + 1.) * .9) + uCloudA.xy * .4;
    float f = airN(g) * .5 + airN(g * vec2(2.3, 3.1) + 4.) * .28 + airN(g * vec2(5.2, 7.7) - 2.) * .22;
    f = smoothstep(.5, .86, f) * smoothstep(.34, .62, airN(h * .7 - 5.)) * uCirrus * smoothstep(.02, .2, d.y);
    vec3 ice = uSunC * (.5 + hg(c, .5) * .35) + uSkyC * .45;
    col += T * f * ice; al = al + (1. - al) * f;
  }
  // far ones are lost in the haze
  float far = 1. - exp(-pow(t0 / 6200., 1.6));
  col = mix(col, uHazeC * al, far * .75); 
  float gone = 1. - far * .55;
  gl_FragColor = vec4(col, al) * gone * uVeil;
}`;

/** where the map holds the sky in direction d (d.y ≥ 0) */
export const CLOUD_LOOKUP = /* glsl */ `
uniform sampler2D uCloudMap;
vec4 cloudsAt(vec3 d){ return textureLod(uCloudMap, d.xz / (1. + max(d.y, 0.)) * .5 + .5, 0.); }
// the same a touch softened, for looking straight at them (the map is coarser than the screen)
vec4 cloudsSoft(vec3 d){
  vec2 u = d.xz / (1. + max(d.y, 0.)) * .5 + .5, e = .8 / vec2(textureSize(uCloudMap, 0));
  return (textureLod(uCloudMap, u + e * vec2(.4, 1.), 0.) + textureLod(uCloudMap, u + e * vec2(-1., .4), 0.) + textureLod(uCloudMap, u - e * vec2(.4, 1.), 0.) + textureLod(uCloudMap, u - e * vec2(-1., .4), 0.)) * .25;
}
`;

/** the cover (0..1, weather.js) as what is cut away from the field: less of it cut, more cloud */
export const cloudCut = (cover) => 0.71 - 0.3 * Math.max(0, Math.min(1, cover)) ** 1.15 - 0.07 * Math.max(0, Math.min(1, (cover - 0.74) / 0.16)); // (rain comes from a sky mostly closed)

export function createCloudSea(renderer, env) {
  const N = QUALITY === 'low' ? 256 : Q.shadowMap >= 2048 ? 640 : 448;
  const rt = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
  const U = {
    uAirNoise: { value: noiseTexture() }, uCloudA: AIR.uCloudA,
    uSunD: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uSkyC: { value: new THREE.Color() }, uGndC: { value: new THREE.Color() }, uHazeC: { value: new THREE.Color() },
    uDeep: { value: 420 }, uCirrus: { value: 0.5 }, uSteps: { value: QUALITY === 'low' ? 12 : N >= 512 ? 28 : 20 }, uTime2: { value: 0 }, uThick: { value: 0.012 }, uVeil: { value: 1 },
  };
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: U, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: FRAG,
  }));
  quad.frustumCulled = false; scene.add(quad);
  const S = env.skyUniforms;
  let tile = 0, lastT = -1, lastCut = -1, drift = 0, lastNow = 0;
  const DEEP = [210, 520];
  S.uCloudMap.value = rt.texture;

  function draw(x, y, w, h) {
    const prev = renderer.getRenderTarget(), auto = renderer.autoClear;
    rt.scissor.set(x, y, w, h); rt.scissorTest = w < N;
    renderer.autoClear = false;
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.setRenderTarget(prev);
    renderer.autoClear = auto;
  }
  return {
    get texture() { return rt.texture; },
    /** done with (the races' own places: racer/place.js) */
    dispose() { rt.dispose(); quad.geometry.dispose(); quad.material.dispose(); },
    /** call every frame, after the sky has been set (env.update). wx: the weather's output; now in ms */
    tick(now, wx) {
      const cover = wx ? wx.cover : 0.35, cut = cloudCut(cover);
      const dt = lastNow ? Math.min(0.2, (now - lastNow) / 1000) : 0; lastNow = now;
      drift += dt * (1 + (wx ? wx.storm : 0) * 1.6);
      U.uTime2.value = drift;
      AIR.uCloudA.value.x = drift * 0.0062; AIR.uCloudA.value.y = drift * 0.0021;
      AIR.uCloudA.value.z = cut;
      const storm = wx ? wx.storm : 0, heavy = Math.max(storm, Math.min(1, Math.max(0, cover - 0.6) / 0.4)); // (only rain clouds are thick and dark)
      U.uThick.value = 0.011 + 0.016 * heavy; U.uVeil.value = 1 - (1 - S.uDay.value) * (0.5 - 0.35 * heavy); if (wx && env.meadow > 0) U.uVeil.value *= 1 - 0.9 * env.meadow * Math.min(1, wx.fog / 0.8); // (in the meadows' fog none are seen; at night the stars and the ring show through)
      U.uDeep.value = DEEP[0] + (DEEP[1] - DEEP[0]) * cover;
      U.uCirrus.value = Math.max(0, 0.75 - cover * 0.6) * (1 - S.uGalaxy.value) * (1 - 0.4 * (env.meadow || 0));
      U.uSunD.value.copy(S.uDir.value);
      U.uSunC.value.copy(S.uCloudLit.value); U.uSkyC.value.copy(S.uCloudShade.value); U.uGndC.value.copy(S.uCloudShade.value).multiplyScalar(0.86); U.uHazeC.value.copy(S.uFogC.value);
      // a jump in time, or the weather changed at once: the whole of it, now
      const t = env.time, jump = lastT < 0 || Math.abs(t - lastT) > 0.004 || Math.abs(cut - lastCut) > 0.02;
      lastT = t; lastCut = cut;
      if (jump) { draw(0, 0, N, N); return; }
      const s = N / TILES, order = (tile * 7) % (TILES * TILES); tile = (tile + 1) % (TILES * TILES); // (spread about, so no line sweeps the sky)
      draw((order % TILES) * s, Math.floor(order / TILES) * s, s, s);
    },
  };
}
