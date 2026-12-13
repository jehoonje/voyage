// The night sky through the camp telescope (camp.js): a sky of its own, seen through a wide round glass.
//
//   · Thousands of stars, the faint ones many and the bright ones few, crowding along the Milky Way, whose
//     glow (with its dark dust lanes) is painted on a dome behind them. One Points draw for every star.
//   · The eight constellations are drawn from real star positions (right ascension, declination and
//     brightness, below), each set in its own patch of the dome so every one of them is up at once.
//     Their shapes are true to the real sky; their places on the dome are chosen so they don't crowd.
//   · The dome turns slowly round the zenith with the world clock, so the sky drifts in the glass.
//   · Swing the glass over one and its stars brighten as it comes into the lens; hold it in the middle and
//     it locks: the stars flash, its lines draw in one after another, and camp.js names it.
//
// Nothing is fetched: the catalogue is the few dozen stars here and the rest are made from a fixed seed,
// so every explorer sees the same sky.
import * as THREE from 'three';

const D = Math.PI / 180;

/* The constellations, from real stars: [right ascension°, declination°, magnitude, colour] (colour: b blue-white,
 * y yellow-white, o orange, otherwise white). lines join star indices. at: where the figure sits on our dome
 * [azimuth° from north, altitude°]; size: how wide it is drawn there (degrees); roll: a turn of the figure. */
export const SKY = [
  { id: 'plough', at: [345, 52], size: 24, roll: 0, // Ursa Major's seven: the Big Dipper
    stars: [[165.93, 61.75, 1.8, 'y'], [165.46, 56.38, 2.4], [178.46, 53.69, 2.4], [183.86, 57.03, 3.3], [193.51, 55.96, 1.8], [200.98, 54.93, 2.2], [206.89, 49.31, 1.9, 'b']],
    lines: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]] },
  { id: 'hunter', at: [300, 40], size: 22, roll: 0, // Orion
    stars: [[88.79, 7.41, 0.5, 'o'], [78.63, -8.2, 0.1, 'b'], [81.28, 6.35, 1.6, 'b'], [83.0, -0.3, 2.2, 'b'], [84.05, -1.2, 1.7, 'b'], [85.19, -1.94, 1.8, 'b'], [86.94, -9.67, 2.1, 'b'], [83.78, 9.93, 3.4, 'b'], [83.82, -5.39, 4.0, 'b'], [83.86, -5.91, 2.8, 'b']],
    lines: [[7, 0], [7, 2], [0, 5], [2, 3], [3, 4], [4, 5], [5, 6], [3, 1], [4, 8], [8, 9]] },
  { id: 'swan', at: [95, 58], size: 22, roll: 0, // Cygnus, the Northern Cross, on the Milky Way
    stars: [[310.36, 45.28, 1.25, 'b'], [305.56, 40.26, 2.2, 'y'], [299.08, 35.08, 3.9, 'o'], [292.68, 27.96, 3.1, 'o'], [296.24, 45.13, 2.9, 'b'], [311.55, 33.97, 2.5, 'o'], [318.23, 30.23, 3.2, 'y']],
    lines: [[0, 1], [1, 2], [2, 3], [4, 1], [1, 5], [5, 6]] },
  { id: 'crown', at: [150, 38], size: 13, roll: 0, // Corona Borealis
    stars: [[233.23, 31.36, 4.1, 'b'], [231.96, 29.11, 3.7, 'y'], [233.67, 26.71, 2.2, 'b'], [235.69, 26.3, 3.8, 'b'], [237.4, 26.07, 4.6, 'y'], [239.4, 26.88, 4.2, 'o'], [240.36, 29.85, 4.9, 'b']],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]] },
  { id: 'serpent', at: [200, 30], size: 26, roll: 0, // Hydra's head and coils, Alphard, and Crater the cup on its back
    stars: [[129.41, 5.7, 4.1], [129.69, 3.34, 4.4, 'o'], [130.81, 3.4, 4.3, 'b'], [131.69, 6.42, 3.4, 'y'], [133.85, 5.95, 3.1, 'y'], [138.59, 2.31, 3.9, 'b'],
      [144.96, -1.14, 3.9, 'o'], [141.9, -8.66, 2.0, 'o'], [147.87, -14.85, 4.1, 'y'], [152.65, -12.35, 3.6, 'y'], [156.52, -16.84, 3.8, 'o'], [162.41, -16.19, 3.1, 'o'],
      [164.94, -18.3, 4.1, 'o'], [167.91, -22.83, 4.5], [171.22, -17.68, 4.1], [169.84, -14.78, 3.6, 'y']],
    lines: [[0, 1], [1, 2], [2, 4], [4, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [12, 13], [13, 14], [14, 15], [15, 12]] },
  { id: 'ship', at: [255, 33], size: 24, roll: 0, // Argo: Carina's keel with Canopus, Vela's sails, Puppis's stern
    stars: [[95.99, -52.7, -0.7], [102.48, -50.61, 2.9, 'o'], [99.44, -43.2, 3.2, 'o'], [109.29, -37.1, 2.7, 'o'], [120.9, -40.0, 2.2, 'b'], [121.89, -24.3, 2.8, 'y'],
      [122.38, -47.34, 1.8, 'b'], [131.18, -54.71, 2.0], [137.0, -43.43, 2.2, 'o'], [140.53, -55.01, 2.5, 'b'], [125.63, -59.51, 1.9, 'o'], [139.27, -59.28, 2.2], [160.74, -64.39, 2.8, 'b'], [138.3, -69.72, 1.7]],
    lines: [[0, 10], [10, 13], [13, 12], [0, 1], [1, 6], [6, 7], [7, 9], [9, 12], [6, 4], [4, 5], [4, 3], [3, 2], [4, 8], [10, 11], [11, 9]] },
  { id: 'twins', at: [250, 70], size: 21, roll: 0, // Gemini: Castor and Pollux
    stars: [[113.65, 31.89, 1.6], [116.33, 28.03, 1.1, 'o'], [107.78, 30.25, 4.4, 'o'], [100.98, 25.13, 3.0, 'y'], [95.74, 22.51, 2.9, 'o'], [93.72, 22.51, 3.3, 'o'],
      [116.11, 24.4, 3.6], [110.03, 21.98, 3.5], [106.03, 20.57, 3.8, 'y'], [99.43, 16.4, 1.9], [109.52, 16.54, 3.6], [101.32, 12.9, 3.4]],
    lines: [[0, 1], [0, 2], [2, 3], [3, 4], [4, 5], [1, 6], [1, 7], [7, 8], [8, 9], [7, 10], [10, 11]] },
  { id: 'lantern', at: [40, 74], size: 12, roll: 0, // Lyra: Vega and its little parallelogram
    stars: [[279.23, 38.78, 0.0, 'b'], [281.08, 39.67, 4.7], [281.19, 37.61, 4.3], [283.63, 36.9, 4.3, 'o'], [284.74, 32.69, 3.2, 'b'], [282.52, 33.36, 3.5, 'b']],
    lines: [[0, 1], [0, 2], [1, 2], [2, 3], [3, 4], [4, 5], [5, 2]] },
];

/** how the glass reads the sky (radians): the lens' own half-width, the middle where a figure locks, and how far it
 *  may wander before it lets go again */
export const LENS = 16 * D, LOCK_IN = 6.5 * D, LOCK_OUT = 11 * D, LOCK_HOLD = 0.35;
/** the telescope's field of view, top to bottom (the rifle's scope sees 10°) */
export const GLASS_FOV = 34;
const R = 200; // where the sky is drawn round the eye (its depth is pinned to the far plane anyway)
const SPIN = 2 * Math.PI / (960 * 2); // one turn round the zenith every two game days

const COLOURS = { b: [0.74, 0.84, 1], y: [1, 0.93, 0.76], o: [1, 0.76, 0.52], w: [1, 0.98, 0.95] };

/** a direction on our dome: azimuth from north (−z) toward east (+x), altitude up from the horizon */
export function domeDir(az, alt, out = new THREE.Vector3()) {
  return out.set(Math.sin(az * D) * Math.cos(alt * D), Math.sin(alt * D), -Math.cos(az * D) * Math.cos(alt * D));
}

/** a figure's stars laid on the dome: the real sky's tangent-plane shape (gnomonic), scaled to its size, with
 *  north toward the zenith and east to the left, as you see it lying on your back */
export function layout(con) {
  const eq = con.stars.map(([ra, dec]) => new THREE.Vector3(Math.cos(dec * D) * Math.cos(ra * D), Math.cos(dec * D) * Math.sin(ra * D), Math.sin(dec * D)));
  const c = eq.reduce((a, v) => a.add(v), new THREE.Vector3()).normalize();
  const ra0 = Math.atan2(c.y, c.x), dec0 = Math.asin(c.z);
  const E = new THREE.Vector3(-Math.sin(ra0), Math.cos(ra0), 0);
  const N = new THREE.Vector3(-Math.sin(dec0) * Math.cos(ra0), -Math.sin(dec0) * Math.sin(ra0), Math.cos(dec0));
  const flat = eq.map((s) => { const k = s.dot(c); return [s.dot(E) / k, s.dot(N) / k]; });
  const reach = Math.max(...flat.map(([x, y]) => Math.hypot(x, y))) || 1;
  const k = Math.tan(con.size / 2 * D) / reach;
  const cr = Math.cos(con.roll * D), sr = Math.sin(con.roll * D);
  const d = domeDir(con.at[0], con.at[1]);
  const U = new THREE.Vector3(0, 1, 0).addScaledVector(d, -d.y).normalize();
  const Rt = new THREE.Vector3().crossVectors(d, U).normalize();
  const dirs = flat.map(([x, y]) => {
    const xr = (x * cr - y * sr) * k, yr = (x * sr + y * cr) * k;
    return d.clone().addScaledVector(Rt, -xr).addScaledVector(U, yr).normalize();
  });
  return { centre: d, dirs };
}

/** a small fixed-seed random source, so the field of stars is the same for everyone */
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const DOME_VERT = `varying vec3 vDir;
void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .99995; }`;
const DOME_FRAG = `uniform vec3 uN, uGc; uniform float uOp; varying vec3 vDir;
float hash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1., 0., 0.)), f.x), mix(hash(i + vec3(0., 1., 0.)), hash(i + vec3(1., 1., 0.)), f.x), f.y),
             mix(mix(hash(i + vec3(0., 0., 1.)), hash(i + vec3(1., 0., 1.)), f.x), mix(hash(i + vec3(0., 1., 1.)), hash(i + vec3(1., 1., 1.)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= .5; } return s / .9375; }
void main(){
  vec3 d = normalize(vDir);
  float alt = d.y;
  // the dark: deep blue overhead, a faint airglow low down
  vec3 col = mix(vec3(.02, .026, .055), vec3(.007, .009, .022), smoothstep(0., .8, alt));
  col += vec3(.045, .055, .085) * exp(-max(alt, 0.) * 8.);
  // the Milky Way: a band round the sky, clumped, brighter toward its heart, cut by dark lanes
  float b = dot(d, uN);
  float band = exp(-b * b / .03);
  if (band > .003) {
    float n1 = fbm(d * 5.), n2 = fbm(d * 11. + 4.), grain = fbm(d * 34. + 9.);
    float w = .15 + .06 * (n1 - .5);
    band = exp(-b * b / (w * w));
    float heart = pow(max(dot(d, uGc), 0.), 5.);
    float glow = band * (.3 + .7 * n1) * (.55 + 1.5 * heart) * (.65 + .7 * grain);
    float lane = exp(-pow((b - .012 + .06 * (n2 - .5)) / .032, 2.)) * smoothstep(.3, .7, n2);
    glow *= 1. - .8 * lane;
    col += glow * vec3(.22, .2, .28) + heart * band * vec3(.16, .11, .07);
  }
  col *= mix(.25, 1., smoothstep(-.08, .02, alt)); // under the horizon, the land's dark
  gl_FragColor = vec4(col, uOp);
}`;

const STAR_VERT = `attribute float aMag, aCon, aPh; attribute vec3 aCol;
uniform float uPx, uTime, uOp; uniform float uBoost[8], uFlash[8];
varying float vA, vSpike; varying vec3 vCol;
void main(){
  float b = clamp((6.8 - aMag) / 7.2, 0., 1.); // 0 the faintest .. 1 brilliant
  float boost = 0., flash = 0.;
  if (aCon > -.5) { int c = int(aCon + .5); boost = uBoost[c]; flash = uFlash[c]; b = max(b, .5) + boost * .15; }
  float tw = 1. + .2 * sin(uTime * (2.1 + aPh * 4.) + aPh * 50.) * (1. - b * .6);
  float size = (2. + b * b * 10.) * (1. + boost * .9 + flash * 1.4);
  gl_PointSize = max(size * uPx, 1.);
  vA = (.5 + .7 * b) * tw * uOp * (1. + boost * .8 + flash);
  vSpike = max(b - .5, 0.) * 1.6 + boost * .6 + flash * 1.2;
  vCol = mix(aCol, vec3(1.), boost * .25 + flash * .4);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .99985;
}`;
const STAR_FRAG = `varying float vA, vSpike; varying vec3 vCol;
void main(){
  vec2 q = gl_PointCoord - .5; float r2 = dot(q, q);
  float a = exp(-r2 * 55.) + exp(-r2 * 12.) * .35;
  a += vSpike * (exp(-abs(q.x) * 36.) + exp(-abs(q.y) * 36.)) * (1. - smoothstep(.04, .25, r2)) * .45;
  gl_FragColor = vec4(vCol, min(a * vA, 1.));
}`;

const LINE_VERT = `attribute float aSide, aT, aCon; uniform float uDraw[8], uAlpha[8];
varying float vS, vT, vDraw, vA;
void main(){ int c = int(aCon + .5); vS = aSide; vT = aT; vDraw = uDraw[c]; vA = uAlpha[c];
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .9998; }`;
const LINE_FRAG = `varying float vS, vT, vDraw, vA;
void main(){
  if (vT > vDraw || vA < .002) discard;
  float e = 1. - smoothstep(.1, 1., abs(vS));
  float head = smoothstep(.05, 0., vDraw - vT) * step(vDraw, .999); // the bright tip of a line being drawn
  gl_FragColor = vec4(vec3(.7, .84, 1.) + head * .3, e * vA * (.7 + head * .8));
}`;

/** the telescope's sky: build once, show while looking */
export function createStarGlass(scene) {
  const group = new THREE.Group();
  group.visible = false;
  group.name = 'starglass';
  if (scene) scene.add(group);
  const figs = SKY.map(layout);
  const nCon = SKY.length;

  // the Milky Way runs through the Swan and the Ship, brightest a little past the Ship
  const swan = figs[SKY.findIndex((c) => c.id === 'swan')].centre, ship = figs[SKY.findIndex((c) => c.id === 'ship')].centre;
  const mwN = new THREE.Vector3().crossVectors(swan, ship).normalize();
  const mwA = swan.clone(), mwB = new THREE.Vector3().crossVectors(mwN, mwA).normalize();
  const shipPhi = Math.atan2(ship.dot(mwB), ship.dot(mwA));
  const ring = (phi, out = new THREE.Vector3()) => out.copy(mwA).multiplyScalar(Math.cos(phi)).addScaledVector(mwB, Math.sin(phi));
  const heart = ring(shipPhi + Math.sign(shipPhi || 1) * 0.4);

  /* the dome behind it all */
  const domeU = { uN: { value: mwN }, uGc: { value: heart }, uOp: { value: 0 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(R * 1.05, 48, 24), new THREE.ShaderMaterial({
    uniforms: domeU, vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
  }));
  dome.renderOrder = 902; dome.frustumCulled = false;
  group.add(dome);

  /* every star, one draw */
  const rnd = seeded(20261213);
  const pos = [], mag = [], con = [], ph = [], col = [];
  const tint = () => { const r = rnd(); return r < 0.18 ? COLOURS.b : r < 0.62 ? COLOURS.w : r < 0.88 ? COLOURS.y : COLOURS.o; };
  const add = (v, m, c, colour) => { pos.push(v.x * R, v.y * R, v.z * R); mag.push(m); con.push(c); ph.push(rnd()); col.push(...colour); };
  const v = new THREE.Vector3();
  for (let i = 0; i < 4600; i++) { // the scatter over the whole sky
    const y = rnd() * 1.25 - 0.25, th = rnd() * Math.PI * 2, s = Math.sqrt(1 - y * y);
    add(v.set(Math.cos(th) * s, y, Math.sin(th) * s), 1.6 + 5 * Math.pow(rnd(), 0.32), -1, tint());
  }
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
  for (let i = 0; i < 5200; i++) { // crowding along the Milky Way
    const phi = rnd() * Math.PI * 2;
    if (Math.cos(phi - shipPhi) < -0.3 && rnd() < 0.5) continue; // thinner far from its heart
    ring(phi, v).addScaledVector(mwN, gauss() * 0.075).normalize();
    if (v.y < -0.25) continue;
    add(v, 4.4 + 2.2 * Math.pow(rnd(), 0.6), -1, tint());
  }
  figs.forEach((f, ci) => f.dirs.forEach((d, si) => { const s = SKY[ci].stars[si]; add(d, s[2], ci, COLOURS[s[3]] || COLOURS.w); }));
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  starGeo.setAttribute('aMag', new THREE.Float32BufferAttribute(mag, 1));
  starGeo.setAttribute('aCon', new THREE.Float32BufferAttribute(con, 1));
  starGeo.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 1));
  starGeo.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3));
  const boost = new Array(nCon).fill(0), flash = new Array(nCon).fill(0), draw = new Array(nCon).fill(0), alpha = new Array(nCon).fill(0);
  const starU = { uPx: { value: 1 }, uTime: { value: 0 }, uOp: { value: 0 }, uBoost: { value: boost }, uFlash: { value: flash } };
  const stars = new THREE.Points(starGeo, new THREE.ShaderMaterial({
    uniforms: starU, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
  }));
  stars.renderOrder = 903; stars.frustumCulled = false;
  group.add(stars);

  /* the figures' lines: thin soft quads on the dome, drawn in order, one segment after another */
  const lp = [], ls = [], lt = [], lc = [], idx = [];
  const HW = 0.0022, GAP = 0.012;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3();
  figs.forEach((f, ci) => {
    const L = SKY[ci].lines;
    L.forEach(([i, j], n) => {
      const A = f.dirs[i], B = f.dirs[j], ang = A.angleTo(B);
      const g = Math.min(0.35, GAP / Math.max(ang, 1e-4));
      a.copy(A).lerp(B, g).normalize(); b.copy(A).lerp(B, 1 - g).normalize();
      p.crossVectors(A, B).normalize().multiplyScalar(HW);
      const base = lp.length / 3, t0 = n / L.length, t1 = (n + 1) / L.length;
      for (const [q, side, t] of [[a, -1, t0], [a, 1, t0], [b, -1, t1], [b, 1, t1]]) {
        v.copy(q).addScaledVector(p, side).normalize().multiplyScalar(R * 0.995);
        lp.push(v.x, v.y, v.z); ls.push(side); lt.push(t); lc.push(ci);
      }
      idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    });
  });
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  lineGeo.setAttribute('aSide', new THREE.Float32BufferAttribute(ls, 1));
  lineGeo.setAttribute('aT', new THREE.Float32BufferAttribute(lt, 1));
  lineGeo.setAttribute('aCon', new THREE.Float32BufferAttribute(lc, 1));
  lineGeo.setIndex(idx);
  const lineU = { uDraw: { value: draw }, uAlpha: { value: alpha } };
  const lines = new THREE.Mesh(lineGeo, new THREE.ShaderMaterial({
    uniforms: lineU, vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  lines.renderOrder = 904; lines.frustumCulled = false;
  group.add(lines);

  /* reading the glass */
  let lock = -1, hold = 0, holdOn = -1, fade = 0;
  const centreW = figs.map(() => new THREE.Vector3());
  const UP = new THREE.Vector3(0, 1, 0);
  const ease = (x, to, k) => x + (to - x) * Math.min(1, k);

  return {
    group,
    count: nCon,
    get lock() { return lock; },
    /** the sky's turn about the zenith at this time (seconds) */
    spinAt(sec) { return (sec * SPIN) % (Math.PI * 2); },
    /** where figure i stands in the world's sky now (a unit vector) */
    centre(i, sec, out = new THREE.Vector3()) { return out.copy(figs[i].centre).applyAxisAngle(UP, this.spinAt(sec)); },
    /** the stars of figure i in the world's sky now */
    starDirs(i, sec) { const s = this.spinAt(sec); return figs[i].dirs.map((d) => d.clone().applyAxisAngle(UP, s)); },
    /** the lens shown or put away: the sky fades in rather than snapping */
    show(on) { if (on && !group.visible) { fade = 0; lock = -1; hold = 0; holdOn = -1; boost.fill(0); flash.fill(0); draw.fill(0); alpha.fill(0); } group.visible = !!on; },
    get visible() { return group.visible; },
    /** keep the dome round the eye */
    place(eye) { group.position.copy(eye); },
    /**
     * per frame while looking. view: where the middle of the glass points (world, unit). Returns what changed:
     * { lock: i | -1, found: i | -1 (the frame a figure locks), near: i | -1 (the nearest one in the lens), ang }
     */
    update(dt, sec, view) {
      const spin = this.spinAt(sec);
      group.rotation.y = spin;
      fade = Math.min(1, fade + dt / 0.6);
      domeU.uOp.value = fade; starU.uOp.value = fade; starU.uTime.value = sec;
      starU.uPx.value = Math.min(globalThis.devicePixelRatio || 1, 2);
      let near = -1, nearAng = Infinity, found = -1;
      for (let i = 0; i < nCon; i++) {
        centreW[i].copy(figs[i].centre).applyAxisAngle(UP, spin);
        const ang = centreW[i].angleTo(view);
        if (ang < nearAng) { nearAng = ang; near = i; }
      }
      if (nearAng > LENS) near = -1;
      // letting go: the figure wanders too far from the middle
      if (lock >= 0 && centreW[lock].angleTo(view) > LOCK_OUT) lock = -1;
      // taking hold: the nearest held in the middle for a moment
      if (lock < 0 && near >= 0 && nearAng < LOCK_IN) {
        if (holdOn !== near) { holdOn = near; hold = 0; }
        hold += dt;
        if (hold >= LOCK_HOLD) { lock = near; found = near; flash[near] = 1; draw[near] = 0; }
      } else if (lock < 0) { holdOn = -1; hold = 0; }
      for (let i = 0; i < nCon; i++) {
        const ang = centreW[i].angleTo(view);
        const inLens = ang < LENS ? 0.45 * (1 - Math.max(0, ang - LOCK_IN) / (LENS - LOCK_IN)) : 0;
        boost[i] = ease(boost[i], i === lock ? 1 : inLens, dt * 5);
        flash[i] = Math.max(0, flash[i] - dt * 1.6);
        if (i === lock) { draw[i] = Math.min(1, draw[i] + dt / 1.4); alpha[i] = ease(alpha[i], 1, dt * 6); }
        else { alpha[i] = Math.max(0, alpha[i] - dt * 2.2); if (alpha[i] === 0) draw[i] = 0; }
      }
      return { lock, found, near, ang: nearAng };
    },
    /** testing aid: what the glass holds */
    debug() { return { lock, boost: boost.map((x) => +x.toFixed(2)), draw: draw.map((x) => +x.toFixed(2)), stars: mag.length }; },
  };
}
