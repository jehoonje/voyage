// The great light over a ruin's altar when a rune lights: one of three, at random each time (?runefx=1|2|3 holds one).
//   1 · a pillar of light to the sky, with rings of runes climbing it and a wave along the ground
//   2 · sparks fly up from the altar and draw the altar's sigil, huge, in the sky; then it falls as glitter
//   3 · a flash and a dome of light that rolls out over the land, then three ribbons of aurora spiral up
// The first two runes play it smaller (a third, two thirds); the third, the one that opens the altar, plays
// it whole, and the camera stands back so all of it is in view.
//
// Phones: every part is a plain mesh or a point cloud drawn with an additive shader (no lights, no textures,
// nothing to load), built once on first use and hidden between plays; at most nine draw calls while it runs.
import * as THREE from 'three';

export const RUNE_FX_KINDS = 3;
/** which one the address holds to (0, when it names none: a different one at random each time) */
export function pickRuneFx(search = '') {
  const v = parseInt(new URLSearchParams(search).get('runefx'), 10);
  return v >= 1 && v <= RUNE_FX_KINDS ? v : 0;
}

const TEAL = new THREE.Color(0x7fe6c6), GOLD = new THREE.Color(0xffd88a), WHITE = new THREE.Color(0xf4fff9);
const VIOLET = new THREE.Color(0xa07cff), PINK = new THREE.Color(0xff8fc8);
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const outCubic = (x) => { x = clamp01(x); return 1 - (1 - x) ** 3; };
/** 0 → 1 over [a, b], held, then 1 → 0 over [c, d] */
const env = (t, a, b, c, d) => (t < a || t > d ? 0 : t < b ? smooth((t - a) / (b - a)) : t < c ? 1 : 1 - smooth((t - c) / (d - c)));

const glow = (vertexShader, fragmentShader, uniforms, side = THREE.FrontSide) => new THREE.ShaderMaterial({
  vertexShader, fragmentShader, uniforms, side, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
});

/* ---------- shaders shared by the drafts ---------- */
// a soft beam, brightest where it faces you, banded, fading toward its top
const RIM_VERT = /* glsl */ `
varying vec2 vUv; varying float vF;
void main(){
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
}`;
const BEAM_FRAG = /* glsl */ `
uniform vec3 uC; uniform float uA, uT;
varying vec2 vUv; varying float vF;
void main(){
  float core = pow(max(vF, 0.), 2.2);
  float top = pow(max(1. - vUv.y, 0.), .8);
  float bands = .72 + .28 * sin(vUv.y * 70. - uT * 16.);
  float foot = 1. + 1.6 * exp(-vUv.y * 30.);
  gl_FragColor = vec4(uC, core * top * bands * foot * uA);
}`;
// a ball of light: bright through the middle
const BALL_FRAG = /* glsl */ `
uniform vec3 uC; uniform float uA;
varying vec2 vUv; varying float vF;
void main(){ gl_FragColor = vec4(uC, (.25 + .75 * pow(max(vF, 0.), 1.5)) * uA); }`;
// a bubble: only its rim shows
const DOME_FRAG = /* glsl */ `
uniform vec3 uC; uniform float uA;
varying vec2 vUv; varying float vF;
void main(){ float rim = pow(max(1. - vF, 0.), 2.5); gl_FragColor = vec4(uC, rim * uA * (.4 + .6 * vUv.y)); }`;
// flat discs (lying on the ground or in the air): x,y of the plane in -1..1
const DISC_VERT = /* glsl */ `
varying vec2 vP;
void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
// a ring of runes: a band of glyph blocks between two thin lines, turning
const RUNERING_FRAG = /* glsl */ `
uniform vec3 uC; uniform float uA, uSpin;
varying vec2 vP;
void main(){
  float r = length(vP);
  float a = atan(vP.y, vP.x) + uSpin;
  float f = fract(a * 28. / 6.2832), seg = floor(a * 28. / 6.2832);
  float h = fract(sin(seg * 12.9898) * 43758.5453);
  float band = smoothstep(.80, .83, r) * (1. - smoothstep(.92, .95, r));
  float glyph = band * step(.18, f) * step(f, .82) * (.35 + .65 * step(.3, h));
  float notch = band * step(.45, f) * step(f, .55) * step(h, .3);
  float lines = exp(-abs(r - .74) * 110.) + .8 * exp(-abs(r - .99) * 140.);
  float v = (glyph - notch * .8 + lines) * (1. - smoothstep(.985, 1., r));
  gl_FragColor = vec4(uC, max(v, 0.) * uA);
}`;
// a wave along the ground: a bright edge and a second, fainter one behind it
const SHOCK_FRAG = /* glsl */ `
uniform vec3 uC; uniform float uA;
varying vec2 vP;
void main(){
  float r = length(vP);
  float a = (r - .93) / .045, b = (r - .68) / .05;
  float v = exp(-a * a) + .45 * exp(-b * b) + .1 * smoothstep(.2, .93, r);
  gl_FragColor = vec4(uC, v * (1. - smoothstep(.97, 1., r)) * uA);
}`;
// round points of light; uScale turns world size into pixels
const POINT_FRAG = /* glsl */ `
varying float vA; varying vec3 vC;
void main(){ float d = length(gl_PointCoord - .5); float g = 1. - smoothstep(0., .5, d); gl_FragColor = vec4(vC, g * g * vA); }`;
const MOTE_VERT = /* glsl */ `
attribute vec3 aSeed;
uniform float uT, uH, uR, uScale, uA, uSize; uniform vec3 uC;
varying float vA; varying vec3 vC;
void main(){
  float h = fract(aSeed.y + uT * (.22 + .3 * aSeed.z));
  float ang = aSeed.x * 6.2832 + uT * (1.2 + aSeed.z);
  float r = uR * (.25 + .75 * aSeed.z) * (1. - h * .5);
  vec4 mv = modelViewMatrix * vec4(cos(ang) * r, h * uH, sin(ang) * r, 1.);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (.6 + .8 * aSeed.z) * uScale / max(1., -mv.z);
  vA = uA * (1. - h) * smoothstep(0., .04, h);
  vC = mix(uC, vec3(1.), .35 * aSeed.x);
}`;

/* ---------- draft 2's sigil: the altar's own mark, a circle round two triangles, with one, two, three dots ---------- */
const SIG = (() => {
  const pts = [];
  const circle = (r, n) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push(Math.cos(a) * r, Math.sin(a) * r); } };
  const line = (ax, ay, bx, by, n) => { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; pts.push(ax + (bx - ax) * t, ay + (by - ay) * t); } };
  const tri = (k, n) => { const v = [[0, 0.62], [0.537, -0.31], [-0.537, -0.31]].map(([x, y]) => [x * k, y * k]); for (let i = 0; i < 3; i++) line(...v[i], ...v[(i + 1) % 3], n); };
  circle(1, 64); circle(0.62, 40); tri(1, 14); tri(-0.48, 8);
  for (let i = 0; i < 4; i++) pts.push(Math.cos(i * 1.57) * 0.05, Math.sin(i * 1.57) * 0.05);
  [[Math.PI / 2, 1], [-Math.PI / 6, 2], [Math.PI * 7 / 6, 3]].forEach(([a, n]) => { for (let k = 0; k < n; k++) { const r = 1.14 + k * 0.1; pts.push(Math.cos(a) * r, Math.sin(a) * r); } });
  return new Float32Array(pts);
})();
const SIGIL_VERT = /* glsl */ `
attribute vec2 aSig; attribute vec3 aSeed;
uniform float uT, uR, uRot, uScale, uSize, uA, uFall, uFade;
uniform vec3 uCen, uRight, uUp;
varying float vA; varying vec3 vC;
void main(){
  float d = aSeed.x * .45;
  float p = clamp((uT - d) / .95, 0., 1.), e = p * p * (3. - 2. * p);
  float c = cos(uRot), s = sin(uRot);
  vec2 q = vec2(c * aSig.x - s * aSig.y, s * aSig.x + c * aSig.y);
  vec3 target = uCen + (uRight * q.x + uUp * q.y) * uR;
  vec3 start = vec3((aSeed.y - .5) * .6, 0., (aSeed.z - .5) * .6);
  float ang = aSeed.y * 6.2832;
  vec3 ctrl = vec3(cos(ang) * uR * (.45 + .9 * aSeed.z), uCen.y * .35, sin(ang) * uR * (.45 + .9 * aSeed.z));
  vec3 pos = mix(mix(start, ctrl, e), mix(ctrl, target, e), e);
  pos += (uRight * sin(uT * 3. + aSeed.x * 20.) + uUp * cos(uT * 2.6 + aSeed.y * 20.)) * .012 * uR * e;
  float k = max(0., uT - uFall - aSeed.z * .4);
  pos += vec3((aSeed.y - .5) * 1.6, -.4 - aSeed.z, (aSeed.z - .5) * 1.6) * k * uR * .16 + vec3(0., -1.6, 0.) * k * k;
  vec4 mv = modelViewMatrix * vec4(pos, 1.);
  gl_Position = projectionMatrix * mv;
  float tw = .75 + .25 * sin(uT * 9. + aSeed.x * 40.);
  gl_PointSize = uSize * (.7 + .6 * aSeed.z) * tw * (1. + (1. - e) * .8) * uScale / max(1., -mv.z);
  vA = uA * smoothstep(0., .06, uT - d) * (1. - smoothstep(0., uFade, k));
  vC = mix(vec3(1., .88, .63), vec3(.5, .9, .78), aSeed.z) + vec3(.25) * (1. - e);
}`;
const INK_FRAG = /* glsl */ `
uniform vec3 uC, uC2; uniform float uA, uRot;
varying vec2 vP;
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h); }
void main(){
  float c = cos(uRot), s = sin(uRot);
  vec2 p = vec2(c * vP.x + s * vP.y, -s * vP.x + c * vP.y);
  float r = length(p);
  vec2 A = vec2(0., .62), B = vec2(.537, -.31), C = vec2(-.537, -.31);
  float d = min(abs(r - 1.), abs(r - .62));
  d = min(d, min(seg(p, A, B), min(seg(p, B, C), seg(p, C, A))));
  vec2 A2 = A * -.48, B2 = B * -.48, C2 = C * -.48;
  d = min(d, min(seg(p, A2, B2), min(seg(p, B2, C2), seg(p, C2, A2))));
  float f = fract(atan(p.y, p.x) * 48. / 6.2832);
  float ticks = step(.75, f) * (1. - smoothstep(.015, .04, abs(r - 1.08)));
  float line = exp(-d * 60.) + .35 * exp(-d * 14.);
  float halo = .16 * exp(-abs(r - 1.) * 4.) * step(r, 1.6);
  vec3 col = mix(uC2, uC, smoothstep(.25, 1., r));
  gl_FragColor = vec4(col, (line + halo + ticks * .7) * uA * (1. - smoothstep(1.2, 1.32, r)));
}`;

/* ---------- draft 3's aurora: a strip wound into a rising spiral, a curtain hanging up from its lower edge ---------- */
const RIBBON_VERT = /* glsl */ `
uniform float uT, uH, uR, uA0, uTurns, uSpin, uW, uRise;
varying vec2 vUv;
void main(){
  float u = position.x + .5, v = position.y + .5;
  float ang = uA0 + u * uTurns * 6.2832 + uT * uSpin;
  float r = uR * (.3 + .7 * u) * (1. + .08 * sin(u * 12. + uT * 2.));
  float y = u * uH + uRise + v * uW * (.5 + .5 * u);
  vUv = vec2(u, v);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(cos(ang) * r, y, sin(ang) * r, 1.);
}`;
const RIBBON_FRAG = /* glsl */ `
uniform float uT, uA, uReveal; uniform vec3 uC1, uC2, uC3;
varying vec2 vUv;
void main(){
  float u = vUv.x, v = vUv.y;
  float head = 1. - smoothstep(uReveal - .1, uReveal, u);
  float streak = .5 + .5 * sin(u * 80. - uT * 5. + sin(u * 13. + uT) * 2.);
  float curtain = pow(max(1. - v, 0.), 1.5) * smoothstep(0., .1, v);
  vec3 col = mix(uC1, uC2, smoothstep(0., .6, u));
  col = mix(col, uC3, smoothstep(.55, 1., u) * .8) + vec3(.5) * pow(max(1. - v, 0.), 10.);
  gl_FragColor = vec4(col, curtain * (.35 + .65 * streak) * head * smoothstep(0., .12, u) * uA);
}`;

/** the effect itself; ground(x, z) gives the land's height (for the camera), pxHeight() the height in pixels of what is drawn */
export function createRuneFx({ scene, camera = null, variant = 0, random = Math.random, ground = () => -Infinity, pxHeight = () => 800, veil = null, woods = null, clear = null }) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root); root.name ||= 'runeFx'; // (?perf names it)
  const rimUni = (c, a = 0) => ({ uC: { value: c.clone() }, uA: { value: a }, uT: { value: 0 } });
  let into = root; // the group of the one being built
  const mesh = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 5; into.add(m); return m; };
  const disc = (mat) => { const m = mesh(new THREE.PlaneGeometry(2, 2), mat); m.rotation.x = -Math.PI / 2; return m; }; // lying flat
  const points = (geo, mat) => { const m = new THREE.Points(geo, mat); m.frustumCulled = false; m.renderOrder = 6; into.add(m); return m; };
  const seeds = (n) => { const a = new Float32Array(n * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random(); return a; };
  const pointGeo = (n, extra = {}) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds(n), 3));
    for (const [k, [arr, size]] of Object.entries(extra)) g.setAttribute(k, new THREE.BufferAttribute(arr, size));
    return g;
  };
  const beamGeo = () => { const g = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true); g.translate(0, 0.5, 0); return g; };

  /* each draft: build() once, then frame(t, c) while it plays; c holds where and how big */
  const DRAFTS = {
    1: { // a pillar of light
      dur: 6.2, look: 15, dist: 24, flashAt: 0.12, flash: [127, 230, 198],
      build() {
        this.beam = mesh(beamGeo(), glow(RIM_VERT, BEAM_FRAG, rimUni(TEAL), THREE.DoubleSide));
        this.core = mesh(beamGeo(), glow(RIM_VERT, BEAM_FRAG, rimUni(WHITE), THREE.DoubleSide));
        this.rings = [0, 1, 2].map((i) => disc(glow(DISC_VERT, RUNERING_FRAG, { uC: { value: (i === 1 ? GOLD : TEAL).clone() }, uA: { value: 0 }, uSpin: { value: 0 } }, THREE.DoubleSide)));
        this.shock = disc(glow(DISC_VERT, SHOCK_FRAG, { uC: { value: TEAL.clone() }, uA: { value: 0 } }));
        this.motes = points(pointGeo(90), glow(MOTE_VERT, POINT_FRAG, { uT: { value: 0 }, uH: { value: 40 }, uR: { value: 2 }, uScale: { value: 400 }, uA: { value: 0 }, uSize: { value: 0.35 }, uC: { value: TEAL.clone() } }));
      },
      frame(t, c) {
        const m = c.m, D = this.dur;
        const h = 72 * m * outCubic(t / 0.45);
        const fade = 1 - smooth((t - (D - 1.6)) / 1.5);
        const w = (0.35 + 2.1 * m * outCubic(t / 0.35)) * (1 - 0.65 * smooth((t - 1.2) / (D - 1.6)));
        this.beam.scale.set(w, Math.max(0.01, h), w);
        this.beam.material.uniforms.uA.value = fade * 1.1;
        this.core.scale.set(w * 0.32, Math.max(0.01, h * 1.02), w * 0.32);
        this.core.material.uniforms.uA.value = fade * 1.6;
        this.beam.material.uniforms.uT.value = this.core.material.uniforms.uT.value = t;
        const lift = [5.5, 12.5, 21], span = [4.4, 6.6, 9.2];
        this.rings.forEach((r, i) => {
          const u = (t - 0.15 - i * 0.2) / 2.8;
          r.visible = u > 0 && u < 1;
          if (!r.visible) return;
          r.position.y = lift[i] * m * outCubic(u);
          r.scale.setScalar(span[i] * m * (0.25 + 0.75 * outCubic(u * 1.3)));
          r.material.uniforms.uSpin.value = (i % 2 ? -1 : 1) * (0.4 + t * 0.9);
          r.material.uniforms.uA.value = env(u, 0, 0.08, 0.6, 1) * 1.4;
        });
        const s = t / 1.4;
        this.shock.visible = s < 1;
        this.shock.position.y = -0.62;
        this.shock.scale.setScalar(0.5 + 32 * m * outCubic(s));
        this.shock.material.uniforms.uA.value = (1 - smooth(s)) * 1.3;
        const mu = this.motes.material.uniforms;
        mu.uT.value = t; mu.uH.value = 40 * m; mu.uR.value = 2.2 * m; mu.uScale.value = c.px; mu.uA.value = env(t, 0.15, 0.6, D - 2, D - 0.4) * 1.4;
        return t < D;
      },
    },
    2: { // a sigil drawn in the sky
      dur: 6.4, look: 17, dist: 25, flashAt: 1.35, flash: [255, 216, 138],
      build() {
        const n = SIG.length / 2;
        this.sparks = points(pointGeo(n, { aSig: [SIG, 2] }), glow(SIGIL_VERT, POINT_FRAG, {
          uT: { value: 0 }, uR: { value: 9 }, uRot: { value: 0 }, uScale: { value: 400 }, uSize: { value: 0.5 }, uA: { value: 0 },
          uFall: { value: 3.9 }, uFade: { value: 1.6 }, uCen: { value: new THREE.Vector3() }, uRight: { value: new THREE.Vector3(1, 0, 0) }, uUp: { value: new THREE.Vector3(0, 1, 0) },
        }));
        this.ink = mesh(new THREE.PlaneGeometry(2.7, 2.7), glow(DISC_VERT, INK_FRAG, { uC: { value: GOLD.clone() }, uC2: { value: TEAL.clone() }, uA: { value: 0 }, uRot: { value: 0 } }, THREE.DoubleSide));
        this.thread = mesh(beamGeo(), glow(RIM_VERT, BEAM_FRAG, rimUni(GOLD), THREE.DoubleSide));
        this.shock = disc(glow(DISC_VERT, SHOCK_FRAG, { uC: { value: GOLD.clone() }, uA: { value: 0 } }));
        this.basis = new THREE.Matrix4();
      },
      start(c) {
        // the sigil stands up facing you, leaning back a little so it reads from below
        const f = c.dir, up = new THREE.Vector3(0, 1, 0);
        const right = new THREE.Vector3().crossVectors(up, f).normalize();
        const tilt = 0.42;
        const u2 = up.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(f, -Math.sin(tilt)).normalize();
        const n = new THREE.Vector3().crossVectors(right, u2);
        const R = 9 * c.m, H = 24 * c.m;
        const su = this.sparks.material.uniforms;
        su.uCen.value.set(0, H, 0); su.uRight.value.copy(right); su.uUp.value.copy(u2); su.uR.value = R;
        this.ink.position.set(0, H, 0);
        this.ink.quaternion.setFromRotationMatrix(this.basis.makeBasis(right, u2, n));
        this.ink.scale.setScalar(R);
        this.H = H;
      },
      frame(t, c) {
        const D = this.dur, su = this.sparks.material.uniforms, rot = 0.12 * t;
        su.uT.value = t; su.uRot.value = rot; su.uScale.value = c.px; su.uA.value = 1.5; su.uSize.value = 0.55 * Math.max(0.6, c.m);
        this.ink.material.uniforms.uRot.value = rot;
        this.ink.material.uniforms.uA.value = env(t, 1.1, 1.7, 3.7, 5.0) * (1.25 + 0.35 * Math.sin(t * 5));
        const th = env(t, 0.05, 0.3, 1.2, 1.9);
        this.thread.visible = th > 0;
        this.thread.scale.set(0.22 * c.m, this.H * outCubic(t / 0.9), 0.22 * c.m);
        this.thread.material.uniforms.uA.value = th * 1.4;
        this.thread.material.uniforms.uT.value = t;
        const s = t / 1.1;
        this.shock.visible = s < 1;
        this.shock.position.y = -0.62;
        this.shock.scale.setScalar(0.5 + 16 * c.m * outCubic(s));
        this.shock.material.uniforms.uA.value = (1 - smooth(s)) * 1.2;
        return t < D;
      },
    },
    3: { // a dome of light rolling out, and aurora spiralling up
      dur: 6.8, look: 12, dist: 27, flashAt: 0.05, flash: [210, 190, 255],
      build() {
        this.ball = mesh(new THREE.IcosahedronGeometry(1, 2), glow(RIM_VERT, BALL_FRAG, rimUni(WHITE)));
        const dome = new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2);
        this.dome = mesh(dome, glow(RIM_VERT, DOME_FRAG, rimUni(VIOLET), THREE.DoubleSide));
        this.shock = disc(glow(DISC_VERT, SHOCK_FRAG, { uC: { value: TEAL.clone() }, uA: { value: 0 } }));
        const strip = new THREE.PlaneGeometry(1, 1, 120, 1);
        this.ribbons = [0, 1, 2].map((i) => mesh(strip, glow(RIBBON_VERT, RIBBON_FRAG, {
          uT: { value: 0 }, uH: { value: 30 }, uR: { value: 7 }, uA0: { value: (i / 3) * Math.PI * 2 }, uTurns: { value: 1.2 }, uSpin: { value: i % 2 ? -0.7 : 0.9 },
          uW: { value: 5 }, uRise: { value: 0 }, uA: { value: 0 }, uReveal: { value: 0 },
          uC1: { value: TEAL.clone() }, uC2: { value: (i === 1 ? PINK : VIOLET).clone() }, uC3: { value: (i === 2 ? GOLD : PINK).clone() },
        }, THREE.DoubleSide)));
      },
      frame(t, c) {
        const m = c.m, D = this.dur;
        const b = t / 0.55;
        this.ball.visible = b < 1;
        this.ball.position.y = 0.8;
        this.ball.scale.setScalar(0.4 + 5.5 * m * outCubic(b));
        this.ball.material.uniforms.uA.value = (1 - smooth(b)) * 1.6;
        const d = t / 1.6;
        this.dome.visible = d < 1;
        this.dome.position.y = -0.7;
        this.dome.scale.set(30 * m * outCubic(d) + 0.5, 14 * m * outCubic(d) + 0.5, 30 * m * outCubic(d) + 0.5);
        this.dome.material.uniforms.uA.value = (1 - smooth(d)) * 1.4;
        const s = t / 1.7;
        this.shock.visible = s < 1;
        this.shock.position.y = -0.62;
        this.shock.scale.setScalar(0.5 + 42 * m * outCubic(s));
        this.shock.material.uniforms.uA.value = (1 - smooth(s)) * 1.3;
        this.ribbons.forEach((r, i) => {
          const u = r.material.uniforms;
          u.uT.value = t; u.uH.value = 30 * m; u.uR.value = 7 * m; u.uW.value = 5 * m;
          u.uRise.value = -0.6 + 9 * m * smooth((t - 0.4) / (D - 0.4));
          u.uReveal.value = 1.12 * outCubic((t - 0.35 - i * 0.12) / 1.7);
          u.uA.value = env(t, 0.35, 0.8, D - 1.9, D) * 1.5;
        });
        return t < D;
      },
    },
  };

  const fixed = DRAFTS[variant] ? variant : 0;
  let cur = null, last = 0;
  /** the one to play: the one the address holds to, or any but the last one played */
  function choose() {
    if (fixed) return fixed;
    let k = 1 + Math.floor(random() * RUNE_FX_KINDS);
    if (k === last) k = (k % RUNE_FX_KINDS) + 1;
    return k;
  }
  const cine = { w: 0, pos: new THREE.Vector3(), look: new THREE.Vector3() };
  /** where to stand to see all of it: as near to the player's own side as may be, but where no crown or trunk or rise of the
   *  land is between (woods(x, z, r): what stands about, upright cylinders { x, z, r, y0, y1 }). Nearer, or higher up, if need be.
   *  What is still in the way there is put aside (clear(x, z, r)) */
  function stand(c, draft) {
    const list = woods ? woods(c.x, c.z, draft.dist + 8) : [], a0 = Math.atan2(c.dir.x, c.dir.z), top = c.y + draft.look * c.m;
    const inWay = (px, py, pz) => { // how much is between the eye there and the light
      let n = 0;
      for (const [ty, k] of [[c.y + 1.2, 2], [c.y + 5, 2], [top, 1.5], [top + draft.look * 0.7, 1]]) for (let i = 0; i <= 14; i++) {
        const u = i / 15, x = px + (c.x - px) * u, y = py + (ty - py) * u, z = pz + (c.z - pz) * u, pad = i < 3 ? 1.6 : 0.3;
        if (y < ground(x, z) + 0.2) { n += k * 2; continue; }
        for (const t of list) if (y > t.y0 && y < t.y1 && (t.x - x) ** 2 + (t.z - z) ** 2 < (t.r + pad) ** 2) { n += k; break; }
      }
      return n;
    };
    let best = null;
    for (let i = 0; i < 24; i++) for (const d of [1, 0.78, 0.6]) for (const up of [3, 7, 12]) {
      const a = a0 + ((i + 1) >> 1) * (i % 2 ? 1 : -1) * (Math.PI / 12), px = c.x + Math.sin(a) * draft.dist * d, pz = c.z + Math.cos(a) * draft.dist * d, py = Math.max(c.y + up, ground(px, pz) + 1.6);
      const s = inWay(px, py, pz) + Math.abs(a - a0) * 0.35 + (1 - d) * 3 + (up - 3) * 0.12; if (!best || s < best.s) best = { s, px, py, pz };
      if (!i && d === 1 && up === 3 && s < 0.01) return { px, py, pz }; // (nothing in the way: as ever)
    }
    if (clear) for (let u = 0; u <= 0.8; u += 0.1) clear(best.px + (c.x - best.px) * u, best.pz + (c.z - best.pz) * u, 3.2);
    return best;
  }

  function play(x, y, z, strength = 1, { cinematic = strength >= 0.99, from = null } = {}) {
    const kind = choose();
    const draft = DRAFTS[kind];
    if (!draft.g) { draft.g = into = new THREE.Group(); root.add(draft.g); draft.build(); into = root; }
    for (const d of Object.values(DRAFTS)) if (d.g) d.g.visible = d === draft; // (a new one cuts off the one still playing)
    last = kind;
    const s = Math.max(0.2, Math.min(1, strength));
    // which way the viewer is: from the altar toward the player (or the camera), along the ground
    const dir = new THREE.Vector3(0, 0, 1);
    if (from) dir.set(from.x - x, 0, from.z - z);
    if (dir.lengthSq() < 0.25 && camera) dir.set(camera.position.x - x, 0, camera.position.z - z);
    if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
    dir.normalize();
    cur = { draft, kind, x, y, z, s, m: 0.42 + 0.58 * s, rate: 1 / (0.62 + 0.38 * s), t: 0, dir, cinematic, flashed: false, px: 400, release: Infinity };
    if (cinematic) cur.at = stand(cur, draft);
    root.position.set(x, y, z);
    root.visible = true;
    for (const c of draft.g.children) c.visible = true;
    if (draft.start) draft.start(cur);
    return true;
  }
  function flash(c) {
    if (!veil) return;
    const [r, g, b] = c.draft.flash;
    veil.style.background = `radial-gradient(circle at 50% 42%, rgba(${r},${g},${b},0.9), rgba(${r},${g},${b},0.35) 45%, rgba(${r},${g},${b},0) 75%)`;
    c.flashT = 0;
  }

  return {
    /** the one the address holds to (0: at random) */
    variant: fixed,
    /** the one playing now (0: none) */
    get playing() { return cur ? cur.kind : 0; },
    get active() { return !!cur; },
    /** where the camera should be while it plays whole: w (0..1) is how much */
    cine,
    play,
    /** the player moved: give the camera back */
    release() { if (cur && cur.release === Infinity) cur.release = cur.t; },
    /** what is playing (for tests) */
    debug() { return cur ? { t: +cur.t.toFixed(2), s: cur.s, variant: cur.kind, cine: +cine.w.toFixed(2) } : null; },
    update(dt) {
      if (!cur) { cine.w = 0; return; }
      const c = cur, draft = c.draft;
      c.t += dt * c.rate;
      c.px = pxHeight() / (2 * Math.tan(((camera ? camera.fov : 60) * Math.PI) / 360));
      if (!c.flashed && c.t >= draft.flashAt) { c.flashed = true; flash(c); }
      if (veil && c.flashT !== undefined) {
        c.flashT += dt;
        const k = c.flashT < 0.08 ? c.flashT / 0.08 : Math.max(0, 1 - (c.flashT - 0.08) / 0.7);
        veil.style.opacity = String((0.18 + 0.42 * c.s) * k * k);
      }
      const alive = draft.frame(c.t, c);
      // the camera: back from the altar on the player's side, low, looking up at it
      if (c.cinematic) {
        const D = draft.dur;
        let w = env(c.t, 0, 0.8, D - 1.5, D - 0.2);
        if (c.release !== Infinity) w *= 1 - smooth((c.t - c.release) / 0.5);
        cine.w = w;
        cine.pos.set(c.at.px, c.at.py, c.at.pz);
        cine.look.set(c.x, c.y + draft.look * c.m, c.z);
      } else cine.w = 0;
      if (!alive) {
        cur = null; cine.w = 0;
        root.visible = false;
        if (veil) veil.style.opacity = '0';
      }
    },
  };
}
