// Echoes that walk (걷는 메아리): in the hour of echoes the ring plays back footsteps, and someone made of light goes by.
//
//   yourself     the ways you walk are kept (on this device: only where your feet went, and nothing else). Come back
//                near one of them on another evening and you meet the one you were, walking it again at the pace you
//                walked it.
//   the others   where you never walked before, it is someone who did, very long ago: a traveller crossing the country,
//                or round an old ruin the people who built it — and the dog that ran over their wet clay (relics.js).
//
// They don't see you. Come within arm's reach and they come apart into sparks, as an echo stops when you speak over it.
//
// The walkers are a few hundred points of light hung on a body and swung by the shader, so nothing is loaded and each
// is one draw. createTrail is the keeping of ways: no scene, no page (the tests walk it).
import * as THREE from 'three';
import { hash2 } from './noise.js';
import { sample } from './world.js';
import { echoHour } from './heavens.js';

/* ---------- the ways you walked ---------- */
const KEY = 'echo-walks', EVERY = 1.1, MIN = 24, MAX_PTS = 160, MAX_WALKS = 28; // s between footprints; points to a way worth keeping; the most in one, and of them
export const AGE = 8 * 60e3; // ms: a way must be this old before it is played back (half a day of the world's)

/** store: { get(), set(v) } (localStorage, or the tests' own) */
export function createTrail({ store, clock = () => Date.now() }) {
  let walks = [];
  try { const v = JSON.parse(store.get() || '[]'); if (Array.isArray(v)) walks = v.filter((w) => w && Number.isFinite(w.at) && Array.isArray(w.p) && w.p.length >= 4 && w.p.length % 2 === 0 && w.p.every(Number.isFinite)); } catch { /* none yet */ }
  let cur = null, t = 0, lx = 0, lz = 0, dirty = false;
  function close() {
    if (cur && cur.p.length >= MIN * 2) { cur.at = clock(); walks.push(cur); dirty = true; if (walks.length > MAX_WALKS) walks.shift(); }
    cur = null;
  }
  return {
    get walks() { return walks; },
    /** call every frame; afoot: walking on your own two feet, out of doors */
    step(dt, x, z, afoot) {
      if (!afoot) { close(); return; }
      if ((t += dt) < EVERY) return;
      t = 0;
      const d = Math.hypot(x - lx, z - lz);
      if (cur && d > 14) close(); // (a jump across the map)
      lx = x; lz = z;
      if (cur && d < 0.8) { if (++cur.still > 14) close(); return; } // (standing about a while is a pause; a long one, the end of that way)
      if (!cur) cur = { at: 0, still: 0, p: [] };
      cur.still = 0; cur.p.push(Math.round(x * 10), Math.round(z * 10));
      if (cur.p.length >= MAX_PTS * 2) close();
    },
    save() { if (!dirty) return; dirty = false; try { store.set(JSON.stringify(walks.map(({ at, p }) => ({ at, p })))); } catch { /* full: not kept */ } },
    /** an old way that passes within r of (x, z), as metres, from a little before its nearest point on; or null. not: ways already played */
    near(x, z, r, not = null) {
      let best = null, bd = r;
      const now = clock();
      for (const w of walks) {
        if (now - w.at < AGE || (not && not.has(w.at))) continue;
        for (let i = 0; i < w.p.length; i += 2) { const d = Math.hypot(w.p[i] / 10 - x, w.p[i + 1] / 10 - z); if (d < bd && d > 7) { bd = d; best = { w, i: i / 2 }; } }
      }
      if (!best) return null;
      const n = best.w.p.length / 2, from = Math.max(0, Math.min(n - 14, best.i - 9)), pts = [];
      for (let i = from; i < n; i++) pts.push([best.w.p[i * 2] / 10, best.w.p[i * 2 + 1] / 10]);
      return { at: best.w.at, pts };
    },
  };
}

/** a way across country someone took long ago, near (x, z): the same for everyone on the same evening (night: which one).
 *  land(x, z) → { h, riv } */
export function oldWay(x, z, night, land = sample) {
  const C = 90, ci = Math.round(x / C), cj = Math.round(z / C), h = (k) => hash2(ci * 31 + k * 7 + night * 2.1, cj * 17 - k * 11 + night * 5.3);
  const cx = ci * C + (h(1) - 0.5) * 30, cz = cj * C + (h(2) - 0.5) * 30;
  let a = h(3) * 6.283, px = cx - Math.sin(a) * 34, pz = cz - Math.cos(a) * 34;
  const pts = [];
  for (let i = 0; i < 64; i++) {
    a += Math.sin(i * 0.21 + h(4) * 6) * 0.05;
    const nx = px + Math.sin(a) * 1.35, nz = pz + Math.cos(a) * 1.35, s = land(nx, nz);
    if (s.h < 0.4 || s.riv) { if (pts.length > 20) break; return null; } // (into water: not that way)
    px = nx; pz = nz; pts.push([px, pz]);
  }
  return pts;
}

/* ---------- a body of points ---------- */
// part: 0 what doesn't swing, 1 left arm, 2 right arm, 3 left leg, 4 right leg (their shins bend: y below the knee); a dog's: 5 fore legs, 6 hind legs, 7 tail
const JOINTS = { you: [0.84, 0.5, 0.27, 0.17], old: [1.16, 0.8, 0.43, 0.19] }; // how high the shoulders, the hips and the knees are; how far out the shoulders
function bodyOf(kind) {
  const p = [], q = [];
  const rnd = (() => { let s = kind === 'dog' ? 41 : 17; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  /** n points over a capsule from a to b, r thick */
  const cap = (n, part, a, b, r, r2 = r) => { for (let i = 0; i < n; i++) { const t = rnd(), u = rnd() * 6.283, v = Math.acos(2 * rnd() - 1), rr = r + (r2 - r) * t; p.push(a[0] + (b[0] - a[0]) * t + Math.sin(v) * Math.cos(u) * rr, a[1] + (b[1] - a[1]) * t + Math.cos(v) * rr * 0.8, a[2] + (b[2] - a[2]) * t + Math.sin(v) * Math.sin(u) * rr); q.push(part, rnd()); } };
  if (kind === 'dog') {
    cap(170, 0, [0, 0.42, -0.24], [0, 0.44, 0.22], 0.11); cap(80, 0, [0, 0.6, 0.36], [0, 0.57, 0.46], 0.085, 0.05); cap(12, 0, [0, 0.48, 0.24], [0, 0.58, 0.34], 0.07);
    cap(7, 0, [-0.06, 0.68, 0.33], [-0.07, 0.74, 0.31], 0.02); cap(7, 0, [0.06, 0.68, 0.33], [0.07, 0.74, 0.31], 0.02);
    for (const sx of [-0.07, 0.07]) { cap(26, 5, [sx, 0.34, 0.2], [sx, 0.03, 0.2], 0.028); cap(26, 6, [sx, 0.34, -0.22], [sx, 0.03, -0.22], 0.03); }
    cap(26, 7, [0, 0.5, -0.3], [0, 0.72, -0.44], 0.02);
  } else {
    // you are as you are here: a big head with a cap on it, a pack, short legs. They were taller, in long coats and hoods
    const J = JOINTS[kind], old = kind === 'old';
    if (old) {
      cap(150, 0, [0, 1.4, 0], [0, 1.46, 0.01], 0.13); cap(90, 0, [0, 1.52, -0.02], [0, 1.72, -0.07], 0.12, 0.02); cap(20, 0, [0, 1.24, 0], [0, 1.3, 0], 0.07);
      cap(170, 0, [0, 0.86, 0], [0, 1.16, 0], 0.13, 0.16); cap(170, 0, [0, 0.36, 0], [0, 0.84, 0], 0.25, 0.14);
    } else {
      cap(300, 0, [0, 1.16, 0], [0, 1.2, 0], 0.25, 0.27); cap(60, 0, [-0.13, 1.27, 0.24], [0.13, 1.27, 0.24], 0.07); // (the head; the cap's peak)
      cap(170, 0, [0, 0.58, 0], [0, 0.86, 0], 0.13, 0.14); cap(130, 0, [0, 0.6, -0.17], [0, 0.86, -0.18], 0.12);
    }
    for (const [part, s] of [[1, -1], [2, 1]]) cap(64, part, [s * J[3], J[0] - 0.02, 0], [s * (J[3] + 0.04), J[1] - 0.1, 0.02], 0.045);
    for (const [part, s] of [[3, -1], [4, 1]]) cap(80, part, [s * 0.09, J[1], 0], [s * 0.1, 0.05, 0.01], 0.06);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(q, 2));
  return g;
}
const VERT = /* glsl */ `
attribute vec2 aP; uniform vec3 uJ; uniform float uPh, uT, uPx, uGone, uRun; varying float vA;
vec3 turn(vec3 p, float py, float pz, float a){ float c = cos(a), s = sin(a), y = p.y - py, z = p.z - pz; return vec3(p.x, py + y * c - z * s, pz + y * s + z * c); }
void main(){
  vec3 p = position; float r = aP.y, sw = .5 + uRun * .35;
  if (aP.x > 6.5) p.x += sin(uT * 14. + p.y * 5.) * .1 * smoothstep(.5, .72, p.y);
  else if (aP.x > 5.5) p = turn(p, .36, -.22, sin(uPh * 2.4 + 2.2) * .7);
  else if (aP.x > 4.5) p = turn(p, .36, .2, sin(uPh * 2.4) * .7);
  else if (aP.x > 2.5) { float a = sin(uPh + (aP.x > 3.5 ? 3.1416 : 0.)) * sw; float kn = max(0., -cos(uPh + (aP.x > 3.5 ? 3.1416 : 0.))) * (.75 + uRun * .5); if (p.y < uJ.z) p = turn(p, uJ.z, 0., kn); p = turn(p, uJ.y, 0., -a); }
  else if (aP.x > .5) p = turn(p, uJ.x, 0., sin(uPh + (aP.x > 1.5 ? 0. : 3.1416)) * sw * .85);
  p.y += abs(cos(uPh)) * .035 * (1. + uRun);
  // it breathes; and coming apart, each point goes its own way
  p += normalize(vec3(r - .5, fract(r * 7.) - .2, fract(r * 13.) - .5)) * (.008 * sin(uT * 2. + r * 40.) + uGone * (.3 + r * 1.9)); p.y += uGone * uGone * r * 1.6;
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vA = (.55 + .45 * sin(uT * (2. + r * 4.) + r * 60.)) * (1. - uGone);
  gl_PointSize = clamp(uPx * (6. + r * 9.) / -mv.z, 1., 7.); gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `uniform vec3 uC; uniform float uK; varying float vA;
void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(uC * exp(-d * d * 3.) * vA * uK, 1.); }`;

export const WAYS = { you: [1, 0.72, 0.4], old: [0.62, 0.86, 1], dog: [0.8, 0.92, 1] };

export function createWalkers({ scene, ruinNear = () => null, onMeet = () => {}, onTouch = () => {}, store = null, clock }) {
  const trail = createTrail({ store: store || { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: (v) => { try { localStorage.setItem(KEY, v); } catch { /* full */ } } }, clock });
  const geos = {}, out = [], played = new Set();
  let lookT = 2, saveT = 20, tonight = -1, met = 0;
  function spawn(kind, pts, { loop = false, step = EVERY, lag = 0 } = {}) {
    const geo = geos[kind] || (geos[kind] = bodyOf(kind));
    const U = { uPh: { value: 0 }, uT: { value: 0 }, uPx: { value: 1 }, uGone: { value: 0 }, uRun: { value: 0 }, uK: { value: 0 }, uC: { value: new THREE.Vector3(...WAYS[kind]) }, uJ: { value: new THREE.Vector3(...(JOINTS[kind] || JOINTS.old)) } };
    const m = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    m.frustumCulled = false; m.renderOrder = 905; scene.add(m);
    const w = { kind, pts, loop, step, m, U, t: -lag, k: 0, gone: 0, face: null, x: pts[0][0], z: pts[0][1], y: null };
    out.push(w); return w;
  }
  const drop = (w) => { scene.remove(w.m); w.m.material.dispose(); out.splice(out.indexOf(w), 1); };
  return {
    trail,
    get list() { return out.map((w) => ({ kind: w.kind, x: w.x, z: w.z, k: +w.k.toFixed(2) })); },
    /** call every frame. t: the time of day; night: which night; afoot: you are walking; k: 0 hides them */
    update(dt, now, px, pz, t, night, afoot, k = 1) {
      trail.step(dt, px, pz, afoot);
      if ((saveT -= dt) <= 0) { saveT = 20; trail.save(); }
      const hour = echoHour(t) * k, full = hour > 0.55;
      if (night !== tonight) { tonight = night; met = 0; played.clear(); }
      if (full && !out.length && (lookT -= dt) <= 0) {
        lookT = 5;
        const mine = met < 4 ? trail.near(px, pz, 60, played) : null;
        if (mine) { played.add(mine.at); spawn('you', mine.pts); met++; } else {
          const r = ruinNear(px, pz);
          if (r) { // round the altar, two of them, and the dog the other way about
            const ring = (rad, n, dir) => Array.from({ length: n }, (_, i) => [r.x + Math.cos(dir * i / n * 6.283) * rad, r.z + Math.sin(dir * i / n * 6.283) * rad]);
            spawn('old', ring(3.4, 24, 1), { loop: true, step: 1.25 }); spawn('old', ring(3.4, 24, 1), { loop: true, step: 1.25, lag: -15 }); spawn('dog', ring(5.2, 40, -1), { loop: true, step: 0.42 });
          } else if (met < 3) {
            const w = oldWay(px, pz, night);
            met++;
            if (w) { spawn('old', w, { step: 1.15 }); if (hash2(Math.round(px / 90) + night, Math.round(pz / 90)) < 0.5) spawn('dog', w, { step: 1.1, lag: 1.6 }); }
          }
        }
        if (out.length) out[0].first = true;
      }
      for (const w of [...out]) {
        w.t += dt;
        const n = w.pts.length; let f = Math.max(0, w.t) / w.step;
        const over = !w.loop && f >= n - 1;
        if (w.loop) f %= n; else f = Math.min(n - 1.001, f);
        const i = Math.floor(f), u = f - i, a = w.pts[i], b = w.pts[(i + 1) % n], c = w.pts[Math.max(0, i - 1)], e = w.pts[w.loop ? (i + 2) % n : Math.min(n - 1, i + 2)];
        const cr = (q) => 0.5 * (2 * a[q] + (b[q] - c[q]) * u + (2 * c[q] - 5 * a[q] + 4 * b[q] - e[q]) * u * u + (3 * a[q] - c[q] - 3 * b[q] + e[q]) * u * u * u); // (rounded through the footprints)
        const x = cr(0), z = cr(1), d = Math.hypot(x - w.x, z - w.z), sp = d / Math.max(dt, 1e-3);
        if (d > 1e-3 && d < 3) { const to = Math.atan2(x - w.x, z - w.z); if (w.face === null) w.face = to; w.face += Math.atan2(Math.sin(to - w.face), Math.cos(to - w.face)) * Math.min(1, dt * 7); w.U.uPh.value += d * (w.kind === 'dog' ? 3.4 : (w.kind === 'you' ? 4.6 : 3.4) - Math.min(1.2, sp * 0.18)); }
        const g = Math.max(0, sample(x, z).h); w.y = w.y === null ? g : w.y + (g - w.y) * Math.min(1, dt * 12);
        w.x = x; w.z = z;
        w.U.uRun.value += (Math.min(1, Math.max(0, (sp - 2.4) / 3)) - w.U.uRun.value) * Math.min(1, dt * 4);
        const near = Math.hypot(x - px, z - pz);
        if (w.first && near < 34 && w.k > 0.5) { w.first = false; onMeet(w.kind); }
        if (!w.gone && near < 1.7 && w.k > 0.3) { w.gone = 0.001; onTouch(w.kind); }
        if (w.gone) w.gone += dt / 1.9;
        w.k += ((over || w.t < 0 ? 0 : full || w.k > 0 ? hour : 0) - w.k) * Math.min(1, dt * 0.9);
        w.m.position.set(x, w.y, z); w.m.rotation.y = w.face || 0;
        w.U.uT.value = now / 1000; w.U.uK.value = w.k * 0.95 * Math.exp(-near / 90); w.U.uGone.value = Math.min(1, w.gone); w.U.uPx.value = Math.min(devicePixelRatio || 1, 2) * 1.5;
        if (w.gone >= 1 || (over && w.k < 0.02) || near > 170 || (hour < 0.02 && w.k < 0.02)) drop(w);
      }
    },
    /** testing aid: this way, now */
    play(kind, pts, o) { return spawn(kind, pts, o); },
  };
}
