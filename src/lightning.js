// The lightning bolts (번개): in a storm, each flash (weather.js) is a bolt somewhere round you, drawn on the sky where it
// struck: a jagged channel from the cloud base (~1.6 km up) down to the ground, with a few branches, brightest at the
// stroke and flickering as the return strokes run up it again. Its thunder (thunder.js) comes as many seconds later as
// it was a third of a kilometre off per second. One draw call.
import * as THREE from 'three';
import { thunderDelay, playThunder } from './thunder.js';

const MAXSEG = 160, R = 240;
/** the bolt's channel in (azimuth, elevation) radians: [[a0, e0, a1, e1], …] — a main stroke down and some branches */
export function boltShape(az, dist, rnd = Math.random) {
  const top = Math.atan2(1600, dist), segs = [];
  const span = top; // (it runs from the cloud base down to the horizon)
  function stroke(a, e, eEnd, jag, depth) {
    let pa = a, pe = e;
    const steps = Math.max(4, Math.round(((e - eEnd) / span) * 26));
    for (let i = 1; i <= steps; i++) {
      const ne = e - ((e - eEnd) * i) / steps;
      const na = pa + (rnd() - 0.5) * jag * (e - eEnd) / steps * 3.2;
      segs.push([pa, pe, na, ne, depth]);
      if (depth < 2 && rnd() < (depth ? 0.06 : 0.13) && segs.length < MAXSEG - 30) {
        stroke(na, ne, ne - (ne - eEnd) * (0.25 + rnd() * 0.45), jag * 1.3, depth + 1); // a branch, fading off sideways and down
      }
      pa = na; pe = ne;
    }
  }
  stroke(az, top, 0, 0.55, 0);
  return segs.slice(0, MAXSEG);
}

const VERT = /* glsl */ `
attribute vec2 aCorner; attribute vec4 iSeg; attribute float iDepth;
uniform float uPx;
varying float vV, vDepth;
vec3 dirOf(float a, float e){ return vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a)); }
void main(){
  vec3 A = dirOf(iSeg.x, iSeg.y), Bd = dirOf(iSeg.z, iSeg.w);
  vec3 d = normalize(mix(A, Bd, aCorner.x));
  vec3 side = normalize(cross(Bd - A, d) + vec3(1e-5));
  vec4 mv = viewMatrix * vec4(cameraPosition + d * ${R}., 1.);
  float w = (iDepth < .5 ? 2.2 : iDepth < 1.5 ? 1.3 : .8);
  mv.xyz += (mat3(viewMatrix) * side) * aCorner.y * w * -mv.z * .0016 / max(uPx, 1.) * 1.4;
  vV = aCorner.y; vDepth = iDepth;
  gl_Position = projectionMatrix * mv;
  gl_Position.z = gl_Position.w * .99972;
}`;
const FRAG = /* glsl */ `
uniform float uK;
varying float vV, vDepth;
void main(){
  float core = exp(-vV * vV * 9.), glow = exp(-vV * vV * 1.6) * .35;
  float k = uK * (vDepth < .5 ? 1. : vDepth < 1.5 ? .6 : .35);
  vec3 c = vec3(1., 1., 1.) * core + vec3(.65, .7, 1.) * glow;
  if (k * (core + glow) < .004) discard;
  gl_FragColor = vec4(c * k, 1.);
}`;

export function createLightning(scene, sfx) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('aCorner', new THREE.Float32BufferAttribute([0, -1, 0, 1, 1, -1, 1, 1], 2));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  const iSeg = new THREE.InstancedBufferAttribute(new Float32Array(MAXSEG * 4), 4), iDepth = new THREE.InstancedBufferAttribute(new Float32Array(MAXSEG), 1);
  g.setAttribute('iSeg', iSeg); g.setAttribute('iDepth', iDepth); g.instanceCount = 0;
  const U = { uK: { value: 0 }, uPx: { value: 1 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.renderOrder = 903; mesh.name = 'lightning';
  scene.add(mesh);
  let seen = 0, pending = [];
  return {
    /** wx: the weather's output (weather.js: flash, strike, strikeAz, strikeDist); secs: the clock (s); indoors: no bolt seen */
    update(wx, secs, indoors = false) {
      if (!wx) return;
      if (wx.strike !== seen) {
        seen = wx.strike;
        const segs = boltShape(wx.strikeAz, wx.strikeDist);
        segs.forEach((s, i) => { iSeg.setXYZW(i, s[0], s[1], s[2], s[3]); iDepth.setX(i, s[4]); });
        g.instanceCount = segs.length; iSeg.needsUpdate = true; iDepth.needsUpdate = true;
        pending.push({ at: secs + thunderDelay(wx.strikeDist), d: wx.strikeDist });
      }
      U.uK.value = indoors ? 0 : wx.flash * 1.4;
      U.uPx.value = Math.min(devicePixelRatio, 2);
      if (wx.flash <= 0) g.instanceCount = 0;
      // its thunder, when the sound has come this far
      for (let i = pending.length - 1; i >= 0; i--) if (secs >= pending[i].at) { const d = pending[i].d; pending.splice(i, 1); sfx.synth((ctx, out) => playThunder(ctx, out, d)); }
    },
    /** testing aid */
    get pending() { return pending.length; },
  };
}
export const LIGHTNING_SHADERS = { lightning: [VERT, FRAG] };
