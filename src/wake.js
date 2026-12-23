// A boat's water under way. Three parts, all drawn in shaders on a handful of meshes:
//   - the wake on the water: two ribbons laid along the path the boat really took (so a turn bends them), reused
//     in place with setDrawRange — the churned wash and prop line behind the stern, and the Kelvin V from the bow:
//     two thin crests opening at 19.5° to the track with softer echoes inside, broken up and fading as they age
//   - the water peeled off the hull: a low curling sheet along each side, rising at the bow's shoulder and laid
//     out sideways and aft, its white water flowing back along it at the boat's speed (more on the outside of a turn)
//   - spray: short soft dashes of water torn off that curl's lip, and kicked up off the prop
// A hovercraft over water rides on air, not through it: a wide misty lane and only a faint V behind, no curl, but
// a ring of water beaten flat and blown outward all round its skirt (even at rest), a low curtain of spray off the
// skirt and the fans' blast throwing it back.
// Foam and lace come from one small tiling noise map made here (no texture files). The look follows the ribbon
// wakes in open-sea (Wake.ts: WASH and KELVIN trails) and the Tidewater guide (world-space rows, setDrawRange);
// the code is written for this game.
// Boats (raft.js) and the hovercraft (vehicles.js) call emit() every frame they're on the water; update() runs every frame.
import * as THREE from 'three';
import { WATER_LEVEL } from './world.js';
import { ATMOS } from './atmos.js';

const SPRAY = 200;
const KELVIN_TAN = Math.tan(19.47 * Math.PI / 180); // every wake opens at ~19.5° each side, whatever the speed
const rnd = (a, b) => a + Math.random() * (b - a);
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---------- a tiling noise map: R = soft fbm, G = foam lace (the edges of bubble cells), B = another fbm ---------- */
function hash(x, y, s) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function noiseTex(S = 128) {
  const data = new Uint8Array(S * S * 4);
  const vnoise = (u, v, P, seed) => { // periodic value noise, P cells across the tile
    const x = u * P, y = v * P, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const a = hash(ix % P, iy % P, seed), b = hash((ix + 1) % P, iy % P, seed);
    const c = hash(ix % P, (iy + 1) % P, seed), d = hash((ix + 1) % P, (iy + 1) % P, seed);
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  };
  const fbm = (u, v, seed) => {
    let s = 0, amp = 0.5, n = 0;
    for (let P = 4; P <= 32; P *= 2) { s += vnoise(u, v, P, seed + P) * amp; n += amp; amp *= 0.5; }
    return s / n;
  };
  const C = 12, pts = []; // cell points for the lace
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) pts.push([i + 0.1 + 0.8 * hash(i, j, 7), j + 0.1 + 0.8 * hash(i, j, 11)]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, o = (y * S + x) * 4;
    const cx = u * C, cy = v * C, ci = Math.floor(cx), cj = Math.floor(cy);
    let f1 = 9, f2 = 9;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = ci + di, jj = cj + dj, p = pts[((jj + C) % C) * C + ((ii + C) % C)];
      const px = p[0] + (ii - ((ii + C) % C)), py = p[1] + (jj - ((jj + C) % C));
      const d = Math.hypot(px - cx, py - cy);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    const r = fbm(u, v, 1), b = fbm(u, v, 101);
    const lace = Math.min(1, Math.max(0, 1 - (f2 - f1) * 3.2));
    data[o] = Math.round(Math.min(1, Math.max(0, (r - 0.5) * 1.6 + 0.5)) * 255);
    data[o + 1] = Math.round(lace * lace * 255);
    data[o + 2] = Math.round(Math.min(1, Math.max(0, (b - 0.5) * 1.6 + 0.5)) * 255);
    data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** a Lambert material (the day's light and the fog) whose colour and alpha a bit of GLSL works out */
const U = { uTime: { value: 0 }, uNoise: { value: null } };
function foamMaterial(name, attrs, varyAssign, body, extra = {}) {
  const mat = new THREE.MeshLambertMaterial({
    color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.12, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...extra,
  });
  const decl = attrs.map(([n, t = 'float']) => `varying ${t} v${n};`).join('\n');
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uNoise = U.uNoise; sh.uniforms.uGlow = ATMOS.glow;
    sh.vertexShader = attrs.map(([n, t = 'float']) => `attribute ${t} a${n};`).join('\n') + '\n' + decl + '\nvarying vec2 vW;\n'
      + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${attrs.map(([n]) => `v${n} = a${n};`).join(' ')}\n`
      + `vW = (modelMatrix * vec4(transformed, 1.0)).xz; ${varyAssign}`);
    sh.fragmentShader = 'uniform float uTime, uGlow;\nuniform sampler2D uNoise;\n' + decl + '\nvarying vec2 vW;\n'
      + sh.fragmentShader
        // the glowing sea (glowSea.js): stirred water shines blue by night, the churned foam most
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.1, .62, 1.) * uGlow * 1.6;')
        .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
{ vec3 fcol = vec3(1.0); float falpha = 0.0;
${body}
  if (falpha < 0.008) discard;
  diffuseColor.rgb *= fcol; diffuseColor.a *= falpha; }`);
  };
  mat.customProgramCacheKey = () => 'wake-' + name;
  return mat;
}

/* the churned water behind the stern: wide, broken foam that spreads and thins; a motor adds the bright prop line */
const WASH_GLSL = /* glsl */ `
  float s = abs(vSide);
  float c1 = texture2D(uNoise, vW * 0.045 + vec2(uTime * 0.004, -uTime * 0.003)).r;
  float c2 = texture2D(uNoise, vW * 0.16 - vec2(uTime * 0.012, uTime * 0.009)).b;
  float lace = texture2D(uNoise, vW * 0.34 + c1 * 0.25).g;
  float n = c1 * 0.5 + c2 * 0.5 + lace * 0.22 * (1.0 - vAge);
  // ragged sides: the noise pushes the edge in and out, so the band never looks ruled
  float edge = 1.0 - smoothstep(0.3, 1.0, s + (c1 - 0.5) * 0.8);
  // fresh churn right behind the stern is dense; as it ages only the brightest clumps last
  float cut = 0.42 + vAge * 0.3;
  float churn = smoothstep(cut, cut + 0.14, n) * edge;
  float core = vCore * exp(-10.0 * s * s) * (1.0 - smoothstep(0.0, 0.5, vAge)) * (0.6 + 0.4 * lace);
  float foam = max(churn, core);
  float milk = edge * (0.12 + 0.12 * (1.0 - vAge)); // the pale, aerated water round the clumps
  float fade = (1.0 - vAge) * (1.0 - vAge);
  falpha = (foam + milk * (1.0 - foam)) * fade * smoothstep(0.0, 0.035, vAge) * vStr * 0.9;
  fcol = mix(vec3(0.78, 0.9, 0.93), vec3(1.0), clamp(foam * 1.6, 0.0, 1.0));
`;
/* the Kelvin arms: a thin crest at each outer edge of the ribbon, a few softer echoes just inside */
const KELVIN_GLSL = /* glsl */ `
  float d = (1.0 - abs(vSide)) * vHalf; // metres in from the outer edge: the crest stays thin however wide the V
  float w = 0.16 + vAge * 0.45;
  float crest = smoothstep(0.0, 0.1, d) * (1.0 - smoothstep(w * 0.5, w + 0.3, d));
  float echo = (sin(d * 4.4 - vAge * 4.0) * 0.5 + 0.5) * smoothstep(w, w + 0.35, d) * (1.0 - smoothstep(1.0, 3.6, d)) * 0.26;
  float n = texture2D(uNoise, vW * 0.11 + vec2(uTime * 0.01, uTime * 0.007)).r;
  float lace = texture2D(uNoise, vW * 0.42).g;
  float brk = smoothstep(0.28, 0.6, n + 0.16 - vAge * 0.26);
  float foam = (crest * (0.7 + 0.4 * lace) + echo) * brk;
  float fade = pow(max(1.0 - vAge, 0.0), 1.6);
  falpha = foam * fade * smoothstep(0.0, 0.03, vAge) * vStr * 0.72;
`;
/* the curl of water along the hull: glassy where it rises, white where it breaks at the lip and runs aft */
const SHEET_GLSL = /* glsl */ `
  float n1 = texture2D(uNoise, vec2(vS * 0.32, vW2 * 0.55 + vU * 0.2)).r;
  float n2 = texture2D(uNoise, vec2(vS * 0.85, vW2 * 1.3)).b;
  float lace = texture2D(uNoise, vec2(vS * 0.6, vW2 * 0.9)).g;
  float n = n1 * 0.55 + n2 * 0.45 + lace * 0.2;
  float lip = 1.0 - smoothstep(0.3, 0.95, vW2 + (n1 - 0.5) * 0.5);
  float cut = 0.36 + vU * 0.32;
  float foam = smoothstep(cut, cut + 0.18, n) * lip;
  float body = (1.0 - smoothstep(0.55, 1.0, vW2)) * 0.26;
  float ends = smoothstep(0.0, 0.08, vU) * (1.0 - smoothstep(0.62, 1.0, vU));
  falpha = (foam + body * (1.0 - foam)) * ends * vStr;
  fcol = mix(vec3(0.6, 0.78, 0.8), vec3(1.0), clamp(foam * 1.8, 0.0, 1.0));
`;

/* ---------- a ribbon on the water ---------- */
const STYLES = {
  wash: { max: 72, life: 3.0, step: (v) => Math.max(0.4, v * 0.05), width: (b) => b.halfW * (b.hover ? 2.2 : 1.6), spread: 0.05, y: 0.075, order: 3 },
  kelvin: { max: 72, life: 3.4, step: (v) => Math.max(0.45, v * 0.06), width: (b) => b.halfW * 1.75, spread: KELVIN_TAN, y: 0.068, order: 2 },
};
let MATS = null;
function mats() {
  if (MATS) return MATS;
  U.uNoise.value = noiseTex();
  const trail = [['Side'], ['Age'], ['Str'], ['Half'], ['Core']];
  MATS = {
    wash: foamMaterial('wash', trail, '', WASH_GLSL),
    kelvin: foamMaterial('kelvin', trail, '', KELVIN_GLSL),
    sheet: foamMaterial('sheet', [['U'], ['W2'], ['S'], ['Str']], '', SHEET_GLSL, { polygonOffset: false, emissiveIntensity: 0.18 }),
  };
  return MATS;
}

function makeTrail(kind) {
  const st = STYLES[kind], N = st.max;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 6), nrm = new Float32Array(N * 6), side = new Float32Array(N * 2);
  const age = new Float32Array(N * 2), str = new Float32Array(N * 2), half = new Float32Array(N * 2), core = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { side[i * 2] = -1; side[i * 2 + 1] = 1; nrm[i * 6 + 1] = 1; nrm[i * 6 + 4] = 1; }
  const idx = [];
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } // (wound to face up)
  geo.setIndex(idx);
  const dyn = (arr, n) => new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', dyn(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
  geo.setAttribute('aAge', dyn(age, 1)); geo.setAttribute('aStr', dyn(str, 1)); geo.setAttribute('aHalf', dyn(half, 1)); geo.setAttribute('aCore', dyn(core, 1));
  geo.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geo, mats()[kind]);
  mesh.frustumCulled = false; mesh.renderOrder = st.order;
  // points: a ring, newest at [start]; each { x, z, fx, fz (heading when laid), born, str, v, core }
  const P = Array.from({ length: N }, () => ({ x: 0, z: 0, fx: 0, fz: 1, born: 0, str: 0, v: 0, core: 0 }));
  let start = 0, n = 0;
  const at = (i) => P[(start + i) % N];
  return {
    mesh, get n() { return n; },
    clear() { n = 0; geo.setDrawRange(0, 0); },
    /** follow the emitter at (x, z); lay a new fixed point every `step` metres run */
    feed(x, z, fx, fz, v, s, cr, T) {
      const head = n ? at(0) : null;
      if (head && Math.hypot(head.x - x, head.z - z) > 8) n = 0; // a jump (respawn, a knock across the water): start over
      if (n < 2 || Math.hypot(at(0).x - at(1).x, at(0).z - at(1).z) >= st.step(v)) {
        start = (start - 1 + N) % N; n = Math.min(n + 1, N);
      }
      Object.assign(at(0), { x, z, fx, fz, born: T, str: s, v, core: cr });
    },
    /** age the points and lay the ribbon's rows out across the path */
    build(T, b) {
      while (n && T - at(n - 1).born > st.life) n--;
      const w0 = b ? st.width(b) / 2 : 0.8;
      for (let i = 0; i < n; i++) {
        const p = at(i), a = at(Math.max(0, i - 1)), c = at(Math.min(n - 1, i + 1));
        // across the path as it ran here (the line through its neighbours), not the way the boat points now
        let tx = a.x - c.x, tz = a.z - c.z; const tl = Math.hypot(tx, tz);
        if (tl > 1e-3) { tx /= tl; tz /= tl; } else { tx = p.fx; tz = p.fz; }
        const t = T - p.born, hw = Math.min(w0 + st.spread * p.v * t, 22);
        const o = i * 6, y = (b && b.y !== undefined ? b.y : WATER_LEVEL) + st.y; // (b.y: water standing higher up, wading.js)
        pos[o] = p.x - tz * hw; pos[o + 1] = y; pos[o + 2] = p.z + tx * hw;
        pos[o + 3] = p.x + tz * hw; pos[o + 4] = y; pos[o + 5] = p.z - tx * hw;
        const g = Math.min(1, t / st.life);
        age[i * 2] = age[i * 2 + 1] = g; str[i * 2] = str[i * 2 + 1] = p.str;
        half[i * 2] = half[i * 2 + 1] = hw; core[i * 2] = core[i * 2 + 1] = p.core;
      }
      geo.setDrawRange(0, Math.max(0, n - 1) * 6);
      for (const k of ['position', 'aAge', 'aStr', 'aHalf', 'aCore']) geo.attributes[k].needsUpdate = true;
    },
  };
}

/* ---------- the curl of water along each side of the hull (boat space: +z the bow, +x starboard) ---------- */
const NU = 16, NW = 5;
/** the hull's half-width at lz, from its outline ([lx, lz, halfWidth] bow to stern), tapering to a point at the bow */
function hullHalf(hull, halfL, halfW, lz) {
  if (!hull || !hull.length) return halfW * Math.min(1, Math.max(0.15, (halfL - lz) / (halfL * 0.6)));
  if (lz >= hull[0][1]) return hull[0][2] * Math.max(0, (halfL - lz) / Math.max(0.01, halfL - hull[0][1]));
  for (let i = 1; i < hull.length; i++) {
    if (lz >= hull[i][1]) { const t = (lz - hull[i][1]) / (hull[i - 1][1] - hull[i][1]); return hull[i][2] + (hull[i - 1][2] - hull[i][2]) * t; }
  }
  return hull[hull.length - 1][2];
}
function makeSheet() {
  const geo = new THREE.BufferGeometry(), V = 2 * NU * NW;
  const pos = new Float32Array(V * 3), u = new Float32Array(V), w = new Float32Array(V), s = new Float32Array(V), str = new Float32Array(V);
  const idx = [];
  for (let side = 0; side < 2; side++) for (let i = 0; i < NU - 1; i++) for (let j = 0; j < NW - 1; j++) {
    const a = side * NU * NW + i * NW + j, b = a + NW;
    if (side) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1); // (both sides face up)
  }
  geo.setIndex(idx);
  const dyn = (arr, n) => new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', dyn(pos, 3)); geo.setAttribute('aU', new THREE.BufferAttribute(u, 1)); geo.setAttribute('aW2', new THREE.BufferAttribute(w, 1));
  geo.setAttribute('aS', dyn(s, 1)); geo.setAttribute('aStr', dyn(str, 1));
  for (let side = 0; side < 2; side++) for (let i = 0; i < NU; i++) for (let j = 0; j < NW; j++) {
    const v = side * NU * NW + i * NW + j; u[v] = i / (NU - 1); w[v] = j / (NW - 1);
  }
  const mesh = new THREE.Mesh(geo, mats().sheet);
  mesh.frustumCulled = false; mesh.renderOrder = 4;
  return {
    mesh,
    /** k: 0..1 how hard it's driven; turn: rad/s (+ to starboard); flow: metres the water has run aft */
    shape(b, k, turn, flow) {
      const L = b.halfL, z0 = L * 0.8, z1 = -L * 1.0, len = z0 - z1, motor = b.motor ? 1 : 0.5;
      const Hmax = (0.05 + 0.2 * k) * motor, fl = flow % 64;
      for (let side = 0; side < 2; side++) {
        const sg = side ? 1 : -1, boost = 1 + Math.max(0, -sg * turn) * 0.2 - Math.max(0, sg * turn) * 0.12;
        for (let i = 0; i < NU; i++) {
          const t = i / (NU - 1), lz = z0 - len * t, hw = hullHalf(b.hull, L, b.halfW, lz) * 0.94; // (tucked just under the hull)
          const H = Hmax * ss(0, 0.14, t) * (1 - 0.8 * ss(0.22, 1, t)) * boost;
          const Wo = (0.12 + (0.4 + 1.4 * k) * motor * Math.pow(t, 0.85)) * boost;
          // across: a quadratic curve from the hull (just under the crest), up over the lip and down onto the water
          const x0 = hw, y0 = H * 0.7, x1 = hw + Wo * 0.28 + 0.05, y1 = H * 1.3, x2 = hw + Wo, y2 = -0.03;
          for (let j = 0; j < NW; j++) {
            const q = j / (NW - 1), m = 1 - q, v = side * NU * NW + i * NW + j;
            pos[v * 3] = sg * (m * m * x0 + 2 * m * q * x1 + q * q * x2);
            pos[v * 3 + 1] = m * m * y0 + 2 * m * q * y1 + q * q * y2;
            pos[v * 3 + 2] = lz;
            s[v] = (z0 - lz) - fl + side * 17.3; str[v] = Math.min(1, k * 1.4) * (b.motor ? 0.95 : 0.7);
          }
        }
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.aS.needsUpdate = true; geo.attributes.aStr.needsUpdate = true;
      geo.computeVertexNormals();
    },
    /** the lip's height and how far out it is at t (0 bow … 1 stern), for the spray */
    lip(b, k, t) {
      const L = b.halfL, lz = L * 0.8 - 1.8 * L * t, hw = hullHalf(b.hull, L, b.halfW, lz) * 0.94, motor = b.motor ? 1 : 0.5;
      const H = (0.05 + 0.2 * k) * motor * ss(0, 0.14, t) * (1 - 0.8 * ss(0.22, 1, t));
      return { lz, x: hw + (0.12 + (0.4 + 1.4 * k) * motor * Math.pow(t, 0.85)) * 0.3 + 0.05, y: H * 1.05 };
    },
  };
}

/* ---------- spray: short soft dashes turned to the eye, lying along their flight ---------- */
function canvasTex(w, h, draw) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null; // (headless tests)
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** a little burst of water: a soft head of droplets with a short fading tail behind (head at +x) */
const dropTex = () => canvasTex(64, 32, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.6, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0.75)');
  x.fillStyle = g; x.beginPath(); x.ellipse(w * 0.55, h / 2, w * 0.42, h * 0.16, 0, 0, Math.PI * 2); x.fill();
  for (let i = 0; i < 9; i++) {
    const r = 1.2 + Math.random() * 2.6, px = w * (0.62 + Math.random() * 0.3), py = h / 2 + (Math.random() - 0.5) * h * 0.55;
    const rg = x.createRadialGradient(px, py, 0, px, py, r * 1.6);
    rg.addColorStop(0, 'rgba(255,255,255,0.95)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = rg; x.beginPath(); x.arc(px, py, r * 1.6, 0, 7); x.fill();
  }
});
function sprayPool(scene) {
  const geo = new THREE.PlaneGeometry(1, 1), alpha = new Float32Array(SPRAY);
  geo.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.MeshLambertMaterial({ color: 0xf2f8fc, emissive: 0xffffff, emissiveIntensity: 0.3, map: dropTex(), transparent: true, depthWrite: false, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aAlpha;\nvarying float vIA;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvIA = aAlpha;');
    sh.fragmentShader = 'varying float vIA;\n' + sh.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= vIA;');
  };
  const mesh = new THREE.InstancedMesh(geo, mat, SPRAY);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.renderOrder = 5;
  const Z0 = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < SPRAY; i++) mesh.setMatrixAt(i, Z0);
  const D = Array.from({ length: SPRAY }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, len: 0.2, w: 0.08, a: 1, floor: WATER_LEVEL }));
  let next = 0, added = false;
  const f = new THREE.Vector3(), dv = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), m4 = new THREE.Matrix4();
  // each dash faces the eye and lies along its flight (worked out where the camera is known)
  mesh.onBeforeRender = (r, s, cam) => {
    for (let i = 0; i < SPRAY; i++) {
      const d = D[i];
      if (d.life <= 0) { if (alpha[i] !== 0) { alpha[i] = 0; mesh.setMatrixAt(i, Z0); } continue; }
      f.subVectors(d.p, cam.position).normalize();
      dv.copy(d.v); if (dv.lengthSq() < 1e-6) dv.set(0, -1, 0); dv.normalize();
      X.copy(dv).addScaledVector(f, -dv.dot(f)); if (X.lengthSq() < 1e-6) X.set(0, 1, 0); X.normalize();
      Y.crossVectors(f, X).normalize();
      const age = 1 - d.life / d.max, stretch = 0.8 + Math.min(0.7, d.v.length() * 0.12);
      m4.makeBasis(X.multiplyScalar(d.len * stretch * (1 + age * 0.4)), Y.multiplyScalar(d.w * (1 + age * 1.2)), f); m4.setPosition(d.p);
      mesh.setMatrixAt(i, m4);
      alpha[i] = d.a * Math.min(1, age * 7) * (1 - age) * (1 - age * 0.3);
    }
    mesh.instanceMatrix.needsUpdate = true; geo.attributes.aAlpha.needsUpdate = true;
  };
  return {
    add() { if (!added) { added = true; scene.add(mesh); } },
    drop(x, y, z, vx, vy, vz, len, w, life, a, floor = WATER_LEVEL) {
      const d = D[next]; next = (next + 1) % SPRAY;
      d.p.set(x, y, z); d.v.set(vx, vy, vz); d.life = d.max = life; d.len = len; d.w = w; d.a = a; d.floor = floor;
    },
    update(dt) {
      for (const d of D) {
        if (d.life <= 0) continue;
        d.life -= dt;
        d.v.multiplyScalar(Math.exp(-1.6 * dt)); d.v.y -= 9.8 * dt;
        d.p.addScaledVector(d.v, dt);
        if (d.p.y < d.floor && d.v.y < 0) d.life = 0; // back into the water
      }
    },
  };
}
/* ---------- a hovercraft's footprint: the ring of water its skirt's air beats flat and blows outward ---------- */
const SKIRT_GLSL = /* glsl */ `
  // vR: 0 at the skirt's edge … 1 where the ring fades; vS: metres out from the edge, less the air's run outward.
  // Broken white spray in clumps round the skirt, nothing in between: a solid pale band read as a shadow
  float n1 = texture2D(uNoise, vec2(vA * 3.0, vS * 0.45)).r;
  float n2 = texture2D(uNoise, vec2(vA * 7.0 + 0.3, vS * 1.2)).b;
  float lace = texture2D(uNoise, vec2(vA * 5.0, vS * 0.8)).g;
  float clumps = smoothstep(0.32, 0.62, texture2D(uNoise, vec2(vA * 2.0 + 0.6, 0.37 + uTime * 0.04)).r);
  float n = n1 * 0.5 + n2 * 0.4 + lace * 0.3;
  float cut = 0.44 + vR * 0.3;
  float foam = smoothstep(cut, cut + 0.12, n);
  float rim = smoothstep(0.0, 0.3, vR) * (1.0 - smoothstep(0.5, 1.0, vR)); // soft both sides: no ruled edge
  falpha = foam * rim * (0.3 + 0.7 * clumps) * vStr;
  fcol = vec3(1.0);
`;
const NA = 40, NR = 4;
function makeSkirt() {
  const m = mats();
  if (!m.skirt) m.skirt = foamMaterial('skirt', [['R'], ['A'], ['S'], ['Str']], '', SKIRT_GLSL, { emissiveIntensity: 0.35 });
  // NA + 1 columns: the last repeats the first at aA = 1, so the noise runs on round the seam instead of back
  const geo = new THREE.BufferGeometry(), V = (NA + 1) * NR;
  const pos = new Float32Array(V * 3), nrm = new Float32Array(V * 3), r = new Float32Array(V), a = new Float32Array(V), s = new Float32Array(V), str = new Float32Array(V);
  const idx = [];
  for (let i = 0; i < NA; i++) for (let j = 0; j < NR - 1; j++) {
    const p = i * NR + j, q = (i + 1) * NR + j;
    idx.push(p, p + 1, q, p + 1, q + 1, q); // (faces up)
  }
  geo.setIndex(idx);
  for (let v = 0; v < V; v++) { nrm[v * 3 + 1] = 1; r[v] = (v % NR) / (NR - 1); a[v] = Math.floor(v / NR) / NA; }
  const dyn = (arr, n) => new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', dyn(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('aR', new THREE.BufferAttribute(r, 1)); geo.setAttribute('aA', new THREE.BufferAttribute(a, 1));
  geo.setAttribute('aS', dyn(s, 1)); geo.setAttribute('aStr', dyn(str, 1));
  const mesh = new THREE.Mesh(geo, m.skirt);
  mesh.frustumCulled = false; mesh.renderOrder = 4;
  return {
    mesh,
    /** k: 0..1 how strongly the air is blowing (it blows at rest too); fwd: 0..1 how fast it's going; puff: metres
     *  the air has run outward. Going fast the ring trails: thin ahead, drawn out behind and to the sides */
    shape(b, k, fwd, puff) {
      const L = b.halfL, W = b.halfW, fl = puff % 64;
      for (let i = 0; i <= NA; i++) {
        const th = (i / NA) * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th); // th = 0 dead ahead
        const ex = sn * W, ez = cs * L; // the skirt's edge (an ellipse)
        const ahead = Math.max(0, cs), behind = Math.max(0, -cs);
        const reach = (0.5 + 0.9 * k) * (1 - 0.55 * fwd * ahead) * (1 + 0.8 * fwd * behind);
        const nx = sn * L, nz = cs * W, nl = Math.hypot(nx, nz) || 1; // out from the ellipse
        for (let j = 0; j < NR; j++) {
          const t = j / (NR - 1), d = -0.08 + t * reach, v = i * NR + j;
          pos[v * 3] = ex + (nx / nl) * d; pos[v * 3 + 1] = 0.085; pos[v * 3 + 2] = ez + (nz / nl) * d - fwd * behind * t * 0.6;
          s[v] = d - fl; str[v] = k * (1 - 0.6 * fwd * ahead);
        }
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.aS.needsUpdate = true; geo.attributes.aStr.needsUpdate = true;
    },
  };
}

export function createWake(scene) {
  let T = 0, spray = null;
  const live = new Set(), byKey = new WeakMap(), spare = [];

  function boatState(key) {
    let st = byKey.get(key);
    if (st) return st;
    st = spare.pop() || { wash: makeTrail('wash'), kelvin: makeTrail('kelvin') };
    Object.assign(st, { key, b: null, k: 0, flow: 0, last: -1e9, sp: 0, st: 0, inScene: false });
    st.wash.clear(); st.kelvin.clear();
    byKey.set(key, st); live.add(st);
    return st;
  }
  /** the boat's curl or the hovercraft's ring (made the first time a state needs it) */
  const part = (st) => (st.b && st.b.hover ? (st.skirt || (st.skirt = makeSkirt())) : (st.sheet || (st.sheet = makeSheet())));
  /** lay the ribbons and put the curl (or the ring) where the craft is now (called again by emit once it has
   *  moved, so nothing trails the hull by a frame's run) */
  function draw(st) {
    const b = st.b;
    st.wash.build(T, b); st.kelvin.build(T, b);
    if (st.sheet) st.sheet.mesh.visible = false;
    if (st.skirt) st.skirt.mesh.visible = false;
    if (b && st.k > 0.01) {
      const p = part(st);
      if (p.mesh.parent !== scene) scene.add(p.mesh);
      p.mesh.visible = true;
      p.mesh.position.set(b.x, b.y !== undefined ? b.y : WATER_LEVEL, b.z); p.mesh.rotation.set(0, b.hdg, 0);
      if (b.hover) p.shape(b, st.k, ss(0.5, b.top || 10, Math.max(0, b.speed)), st.flow);
      else p.shape(b, st.k, Math.max(-2, Math.min(2, b.turn || 0)), st.flow);
    }
  }
  const show = (st) => { if (!st.inScene) { st.inScene = true; scene.add(st.kelvin.mesh, st.wash.mesh); } };
  const target = (st, on) => {
    const b = st.b;
    if (!on || !b) return 0;
    const k = ss(0.8, (b.top || 10) * 0.85, Math.max(0, b.speed));
    return b.hover ? 0.4 + 0.6 * k : k; // a hovercraft's air beats the water even at rest
  };

  return {
    /** b: { x, z, hdg, speed, halfL, halfW, top (its full speed), turn, motor, hull (raft.js's outline) }, or for a
     *  hovercraft over water { …, hover: true } (halfL / halfW: its skirt) */
    emit(b, dt, key = b) {
      const v = Math.max(0, b.speed), hover = !!b.hover;
      let st = byKey.get(key);
      if ((v < 0.8 && !hover) || dt <= 0) { if (st) st.b = b; return; }
      st = boatState(key); show(st);
      if (!spray) spray = sprayPool(scene);
      spray.add();
      st.b = b; st.last = T;
      const motor = !!b.motor, hm = motor ? 1 : 0.45, top = b.top || 10;
      const k = ss(0.8, top * 0.85, v), turn = Math.max(-2, Math.min(2, b.turn || 0));
      const fx = Math.sin(b.hdg), fz = Math.cos(b.hdg), rx = fz, rz = -fx;
      if (hover) {
        st.flow += dt * (1.6 + 1.4 * k); // the air under the skirt runs outward whatever the speed
        if (v >= 0.8) {
          // a wide, misty lane the width of the skirt, and only a faint V: it rides on air, not through the water
          st.wash.feed(b.x - fx * b.halfL * 0.95, b.z - fz * b.halfL * 0.95, fx, fz, v, ss(0.8, top * 0.5, v) * 0.75, 0, T);
          st.kelvin.feed(b.x + fx * b.halfL * 0.3, b.z + fz * b.halfL * 0.3, fx, fz, v, ss(2, top * 0.7, v) * 0.35, 0, T);
        }
        // spray: a low curtain blown out from all round the skirt, and the fans' blast throwing it back
        st.sp += dt * (18 + 55 * k);
        while (st.sp >= 1) {
          st.sp -= 1;
          const th = Math.random() * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th);
          const lx = sn * b.halfW * 1.02, lz = cs * b.halfL * 1.02, ol = Math.hypot(sn * b.halfL, cs * b.halfW) || 1;
          const ox = (sn * b.halfL) / ol, oz = (cs * b.halfW) / ol, out = rnd(0.9, 2.4) * (0.6 + 0.6 * k);
          const wx = rx * ox + fx * oz, wz = rz * ox + fz * oz; // outward, in the world
          spray.drop(b.x + rx * lx + fx * lz, WATER_LEVEL + 0.1, b.z + rz * lx + fz * lz,
            wx * out + fx * v * 0.5, rnd(0.3, 1.0), wz * out + fz * v * 0.5, rnd(0.18, 0.32), rnd(0.1, 0.16), rnd(0.35, 0.6), rnd(0.35, 0.6));
        }
        st.st += dt * (4 + 36 * k);
        while (st.st >= 1) {
          st.st -= 1;
          const across = b.halfW * rnd(-0.55, 0.55), blast = rnd(2.5, 5.5);
          spray.drop(b.x - fx * b.halfL * rnd(1.0, 1.15) + rx * across, WATER_LEVEL + 0.12, b.z - fz * b.halfL * rnd(1.0, 1.15) + rz * across,
            -fx * blast + rx * rnd(-0.6, 0.6), rnd(0.4, 1.1), -fz * blast + rz * rnd(-0.6, 0.6), rnd(0.2, 0.36), rnd(0.1, 0.15), rnd(0.3, 0.5), rnd(0.4, 0.65));
        }
        draw(st);
        return;
      }
      st.flow += v * dt;
      const wl = b.y !== undefined ? b.y : WATER_LEVEL; // (someone wading up on the falls' tableland: their water's own level)

      // the wake: the wash from the transom, the V from the bow's shoulders
      const sternX = b.x - fx * b.halfL * 0.97, sternZ = b.z - fz * b.halfL * 0.97;
      st.wash.feed(sternX, sternZ, fx, fz, v, ss(0.8, top * 0.45, v) * (motor ? 1 : 0.55), motor ? ss(2, top * 0.5, v) : 0, T);
      const bowX = b.x + fx * b.halfL * 0.45, bowZ = b.z + fz * b.halfL * 0.45;
      st.kelvin.feed(bowX, bowZ, fx, fz, v, ss(1.5, top * 0.6, v) * (motor ? 1 : 0.6), 0, T);

      // spray off the curl's lip, near where it stands highest (more on the outside of a turn)
      const sheet = part(st);
      st.sp += dt * (6 + 70 * k * k) * hm;
      while (st.sp >= 1) {
        st.sp -= 1;
        const side = Math.random() < 0.5 ? -1 : 1, outer = 1 + Math.max(0, -side * turn) * 0.5;
        const L = sheet.lip(b, k, rnd(0.12, 0.42));
        const px = b.x + fx * L.lz + rx * side * L.x, pz = b.z + fz * L.lz + rz * side * L.x;
        const out = rnd(0.7, 1.9) * (0.35 + k) * outer, up = rnd(0.8, 1.9) * (0.3 + k) * hm, fwd = v * rnd(0.02, 0.14);
        spray.drop(px, wl + L.y + 0.03, pz, rx * side * out + fx * fwd, up, rz * side * out + fz * fwd,
          rnd(0.16, 0.3) * (0.7 + 0.5 * k) * (b.scale || 1), rnd(0.07, 0.12) * (b.scale || 1), rnd(0.3, 0.55), rnd(0.55, 0.85), wl);
      }
      // stern: water kicked up off the prop (a motor), a little curling off the transom (oars)
      st.st += dt * (motor ? 6 + 46 * k : 2 + 6 * k);
      while (st.st >= 1) {
        st.st -= 1;
        const across = b.halfW * rnd(-0.3, 0.3), back = -b.halfL * rnd(0.98, 1.08);
        const keep = v * rnd(0.12, 0.35), spread = rnd(-0.7, 0.7) * (0.3 + k);
        spray.drop(b.x + fx * back + rx * across, wl + 0.06, b.z + fz * back + rz * across,
          fx * keep + rx * spread, rnd(0.5, 1.5) * (0.3 + k) * hm, fz * keep + rz * spread, rnd(0.14, 0.26) * (b.scale || 1), rnd(0.07, 0.12) * (b.scale || 1), rnd(0.25, 0.45), rnd(0.5, 0.8), wl);
      }
      draw(st);
    },

    /** a burst of water thrown up where something comes down into it (a foot, a landing: wading.js): n dashes,
     *  up / out in m/s, fx / fz the way it was going (the water is thrown on a little ahead), size scales the dashes */
    burst(x, y, z, n, up, out, fx = 0, fz = 0, size = 1) {
      if (!spray) spray = sprayPool(scene);
      spray.add();
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, o = out * rnd(0.35, 1), r = rnd(0.04, 0.14);
        spray.drop(x + Math.cos(a) * r, y + 0.02, z + Math.sin(a) * r, Math.cos(a) * o + fx * rnd(0.3, 0.8), up * rnd(0.55, 1.15), Math.sin(a) * o + fz * rnd(0.3, 0.8),
          rnd(0.1, 0.2) * size, rnd(0.05, 0.09) * size, rnd(0.3, 0.55), rnd(0.55, 0.85), y);
      }
    },

    update(dt) {
      T += dt; U.uTime.value = T;
      if (spray) spray.update(dt);
      for (const st of live) {
        const on = T - st.last < 0.12;
        // the curl (or ring) swells and settles with the speed (eased, so a throttle change doesn't snap it)
        st.k += (target(st, on) - st.k) * Math.min(1, dt * 3);
        draw(st);
        // all faded: off the scene, kept for the next craft
        if (!on && st.wash.n === 0 && st.kelvin.n === 0 && st.k <= 0.01) {
          if (st.inScene) scene.remove(st.kelvin.mesh, st.wash.mesh);
          if (st.sheet) scene.remove(st.sheet.mesh);
          if (st.skirt) scene.remove(st.skirt.mesh);
          st.inScene = false; live.delete(st); byKey.delete(st.key); st.key = null; st.b = null; spare.push(st);
        }
      }
    },
  };
}
