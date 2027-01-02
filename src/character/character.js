// The player's hiker: sculpted parts (baked in a worker, cached), skinned to one skeleton,
// and posed through the same pose numbers the old hero used (walk / run / jump / actions).
import * as THREE from 'three';
import { holdBar, closedHands } from './grip.js';
import { EYES, HAIR, HAIR_OWN, HATS, TOPS, BOTTOMS, SHOES, ACCESSORIES, DEFAULT_SPEC, HEAD_PIVOT, BODIES, kit } from './parts.js';
import { BONES, BONE, bonesFor } from './rig.js';
import MOCAP from './mocap.js';
import CLIPS from './clips.js';
import EMOTE_CLIPS from './emoteClips.js'; // five of the emotes (Mixamo)
import { createDiveGear } from './diveGear.js';
import GRAPPLE_CLIPS from './grappleClips.js'; // falling from the wing and a hard landing (Mixamo: tools/grapple-clips.mjs)
import GRAPPLE_MOVES from './grappleMoves.js'; // the grapple's throw and two-handed hang (Blender: tools/grapple.blend.py)
import DRINK from './drink.js';
import { MUG, MUG_IN } from './mug.js';
import POSES from './poses.js';
import { models } from '../glb.js';
import { SWIM_Y } from '../physics.js';
import { store } from '../store.js';

import { createShade, casts } from './shade.js';
import { LOOP } from '../curl/loop.js';
import { dressFolk, folkFace, drawMarks } from './folkParts.js'; // (the people of the land: folk.js)
import { steadyLanding } from './landing.js';
import { gaitOf, warp, onFoot, hop, sprintPose, meanOf, wider, upright, LOOSE } from './gait.js'; // how often one steps at a speed, how far the limbs swing
export const SCALE = 1.35; // model metres → world metres (about 1.7 m with hair)
export const POSE_KEYS = ['drop', 'back', 'lean', 'twist', 'legL', 'legR', 'kneeL', 'kneeR',
  'armLX', 'armRX', 'armLZ', 'armRZ', 'elbowL', 'elbowR'];
const QUALITY = 1.6;
const NECK_TUCK = 0.07; // model metres
const SWIM_LIFT = 0.5; // model metres: floats the prone swimmer up to the surface
const EDGE_TIME = 1.1; // seconds to haul out of the water
const WALK_REF = 2.3, RUN_REF = 4.8; // keep in step with physics WALK / RUN // grid coarsening for game-ready triangle counts
const DROP_K = 0.42 / 0.93; // (model units) action poses were authored for a 0.93 m hip height

/* ================= spec: what the player chose ================= */
const KEY = 'mjdr-hero';
const isCol = (v) => Number.isInteger(v) && v >= 0 && v <= 0xffffff;
const has = (T, k) => typeof k === 'string' && Object.hasOwn(T, k);
export function sanitize(s) {
  const d = DEFAULT_SPEC, o = { ...d, ...(s || {}) };
  // the body: a look saved before there were two (and anything odd) is drawn on the one it always was
  if (!has(BODIES, o.body)) o.body = d.body;
  for (const k of ['skin', 'iris', 'hairColor', 'hatColor', 'topColor', 'topAccent', 'bottomColor', 'shoesColor', 'soleColor']) if (!isCol(o[k])) o[k] = d[k];
  if (!has(EYES, o.eyes)) o.eyes = d.eyes;
  if (!has(HAIR, o.hair) && !has(HAIR_OWN, o.hair)) o.hair = d.hair;
  if (!has(HATS, o.hat)) o.hat = d.hat;
  if (!has(TOPS, o.top)) o.top = d.top;
  if (!has(BOTTOMS, o.bottom)) o.bottom = d.bottom;
  if (!has(SHOES, o.shoes)) o.shoes = d.shoes;
  o.freckles = !!o.freckles;
  const acc = {}, groups = new Set();
  for (const [k, v] of Object.entries(o.acc && typeof o.acc === 'object' ? o.acc : {})) {
    const A = has(ACCESSORIES, k) ? ACCESSORIES[k] : null;
    if (!A || (A.group && groups.has(A.group))) continue;
    if (A.group) groups.add(A.group);
    acc[k] = { c: isCol(v && v.c) ? v.c : A.c };
    if (A.c2 !== undefined) acc[k].c2 = isCol(v && v.c2) ? v.c2 : A.c2;
  }
  o.acc = acc;
  return o;
}
// The look is kept with the wardrobe beside it: up to WARDROBE outfits saved to change into at once (lookbook.js).
// The wardrobe rides along in the same saved field, never in the look itself (that one goes out to other players);
// so does the list of people you blocked (safety.js).
export const WARDROBE = 5;
const strip = (s) => { const { wardrobe: _w, blocked: _b, ...rest } = s || {}; return rest; };
export function loadSpec() {
  const t = store.get(KEY);
  return t && t.skin !== undefined ? sanitize(strip(t)) : null;
}
export function saveSpec(s) {
  const t = store.get(KEY);
  store.set(KEY, { ...strip(s), wardrobe: t && Array.isArray(t.wardrobe) ? t.wardrobe : [], ...(t && Array.isArray(t.blocked) ? { blocked: t.blocked } : {}) });
}
/** the wardrobe's slots: [{ spec, at } | null] × WARDROBE. An outfit kept before there were two bodies is worn
 *  on the body you have now (it was never chosen for one) */
export function loadWardrobe() {
  const t = store.get(KEY), w = t && Array.isArray(t.wardrobe) ? t.wardrobe : [];
  const mine = t && has(BODIES, t.body) ? t.body : undefined;
  return Array.from({ length: WARDROBE }, (_, i) => (w[i] && typeof w[i] === 'object' && w[i].spec && typeof w[i].spec === 'object'
    ? { spec: sanitize({ ...strip(w[i].spec), body: has(BODIES, w[i].spec.body) ? w[i].spec.body : mine }), at: Number(w[i].at) || 0 } : null));
}
export function saveWardrobe(slots) {
  const t = store.get(KEY) || {};
  store.set(KEY, { ...t, wardrobe: slots.slice(0, WARDROBE).map((x) => (x ? { spec: strip(x.spec), at: x.at } : null)) });
}

/* ================= textures & materials ================= */
let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
function tex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; // colours used as authored (game runs without colour management)
  return t;
}
const blotchTex = (base, cols, n, a, b) => tex(128, (g, s) => { g.fillStyle = base; g.fillRect(0, 0, s, s); for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; const x = rnd() * s, y = rnd() * s, r = a + rnd() * (b - a); for (const [ox, oy] of [[0, 0], [s, 0], [-s, 0], [0, s], [0, -s]]) { g.beginPath(); g.ellipse(x + ox, y + oy, r, r * 0.7, rnd() * 3, 0, 6.283); g.fill(); } } });
const TEX = {};
function T(name) {
  if (TEX[name]) return TEX[name];
  const mk = {
    cotton: () => tex(64, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); for (let i = 0; i < s; i += 2) { g.fillStyle = 'rgba(0,0,0,.035)'; g.fillRect(i, 0, 1, s); g.fillRect(0, i, s, 1); } }),
    ripstop: () => tex(64, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); g.fillStyle = 'rgba(0,0,0,.07)'; for (let i = 0; i < s; i += 8) { g.fillRect(i, 0, 1, s); g.fillRect(0, i, s, 1); } }),
    crinkle: () => tex(128, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); for (let i = 0; i < 160; i++) { g.strokeStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${0.05 + rnd() * 0.08})`; g.lineWidth = 1 + rnd() * 2; g.beginPath(); const x = rnd() * s, y = rnd() * s; g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 30, y + (rnd() - 0.5) * 30); g.stroke(); } }),
    knit: () => tex(64, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); for (let i = 0; i < s; i += 4) { g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(i, 0, 2, s); } }),
    mesh: () => tex(64, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); g.fillStyle = 'rgba(0,0,0,.14)'; for (let j = 0; j < s; j += 6) for (let i = (j / 6) % 2 ? 3 : 0; i < s; i += 6) g.fillRect(i, j, 3, 3); }),
    camo: () => blotchTex('#58584e', ['#48483f', '#67675c', '#3d3e38'], 36, 8, 18),
    olivecamo: () => blotchTex('#6a7046', ['#5a603c', '#7a8052', '#4e5434'], 30, 8, 18),
    plaid: () => tex(64, (g, s) => { g.fillStyle = '#d8ccb2'; g.fillRect(0, 0, s, s); for (const [c, w, o] of [['rgba(120,100,80,.55)', 9, 4], ['rgba(90,80,70,.4)', 3, 26], ['rgba(150,135,110,.5)', 6, 42]]) { g.fillStyle = c; g.fillRect(o, 0, w, s); g.fillRect(0, o, s, w); } }),
    // (the lookbook's cloths) a fine jersey; fleece; a curly sherpa pile; corduroy wales; denim twill; quilting; canvas; nylon
    jersey: () => tex(64, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); g.fillStyle = 'rgba(0,0,0,.05)'; for (let i = 0; i < s; i += 2) g.fillRect(i, 0, 1, s); }),
    fleece: () => tex(64, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(0,0,0,${0.03 + rnd() * 0.05})`; g.fillRect(rnd() * s, rnd() * s, 2, 2); } }),
    boa: () => tex(128, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); for (let i = 0; i < 260; i++) { const x = rnd() * s, y = rnd() * s, r = 3 + rnd() * 4; g.strokeStyle = `rgba(0,0,0,${0.08 + rnd() * 0.08})`; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, r, rnd() * 3, rnd() * 3 + 3.5); g.stroke(); } }),
    cord: () => tex(64, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); for (let i = 0; i < s; i += 4) { g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(i, 0, 1.5, s); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(i + 2, 0, 1, s); } }),
    denim: () => tex(64, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(0,0,0,.09)'; g.lineWidth = 1; for (let i = -s; i < s; i += 3) { g.beginPath(); g.moveTo(i, s); g.lineTo(i + s, 0); g.stroke(); } for (let i = 0; i < 160; i++) { g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(rnd() * s, rnd() * s, 2, 1); } }),
    quilt: () => tex(64, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1.2; for (let i = -s; i <= s; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + s, s); g.stroke(); g.beginPath(); g.moveTo(i + s, 0); g.lineTo(i, s); g.stroke(); } }),
    canvas: () => tex(64, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); for (let i = 0; i < s; i += 2) { g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(i, 0, 1, s); g.fillRect(0, i, s, 1); } for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(rnd() * s, rnd() * s, 3, 1); } }),
    nylon: () => tex(64, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(255,255,255,${0.15 + rnd() * 0.2})`; g.lineWidth = 2; g.beginPath(); const x = rnd() * s, y = rnd() * s; g.moveTo(x, y); g.lineTo(x + 10, y + 3); g.stroke(); } }),
    floral: () => tex(128, (g, s) => { g.fillStyle = '#e8ecdc'; g.fillRect(0, 0, s, s); for (let i = 0; i < 40; i++) { g.strokeStyle = ['#6a9a6a', '#8ab08a', '#4a7a5a'][i % 3]; g.lineWidth = 2; g.beginPath(); const x = rnd() * s, y = rnd() * s; g.moveTo(x, y); g.quadraticCurveTo(x + 8, y - 10, x + 4, y - 18); g.stroke(); } }),
  };
  return (TEX[name] = mk[name]());
}
/** fabric: colour × a tri-planar weave sampled in rest-pose space, so it never swims as limbs move */
/* 2D look: three flat bands of light (toon) and an ink outline */
let TOON = null;
function toon(opts) {
  if (!TOON) {
    TOON = new THREE.DataTexture(new Uint8Array([105, 190, 255]), 3, 1, THREE.RedFormat);
    TOON.minFilter = TOON.magFilter = THREE.NearestFilter; TOON.generateMipmaps = false; TOON.needsUpdate = true;
  }
  const m = new THREE.MeshToonMaterial({ gradientMap: TOON, ...opts });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', FILL(0.1)); };
  return m;
}
/** soft fill so shaded sides keep their colour instead of going muddy */
// lit side shows the flat base colour (never brighter), shade steps down from there
const CLAMP = 'outgoingLight = min(outgoingLight, diffuseColor.rgb * 1.03 + totalEmissiveRadiance);';
const FILL = (k) => `outgoingLight += diffuseColor.rgb * ${k.toFixed(2)};\n${CLAMP}\n#include <opaque_fragment>`;
const OUTLINE_U = { uPx: { value: 1.5 }, uRes: { value: new THREE.Vector2(1, 1) } };
let OUTLINE = null;
function outlineMat() {
  if (OUTLINE) return OUTLINE;
  OUTLINE = new THREE.MeshBasicMaterial({ color: 0x2a211c, side: THREE.BackSide });
  OUTLINE.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, OUTLINE_U);
    // push back faces out along the skinned normal by a fixed number of screen pixels
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uPx; uniform vec2 uRes;')
      .replace('#include <project_vertex>', `#include <project_vertex>
{ vec3 vn = normalize(normalMatrix * objectNormal); vec2 d = (projectionMatrix * vec4(vn, 0.)).xy;
  float l = length(d); if (l > 1e-5) gl_Position.xy += d / l * uPx * 2. / uRes * gl_Position.w; }`);
  };
  return OUTLINE;
}
const _res = new THREE.Vector2();
function outlineBeforeRender(r) { r.getDrawingBufferSize(_res); OUTLINE_U.uRes.value.copy(_res); OUTLINE_U.uPx.value = 1.9 * r.getPixelRatio(); }
/** the same ink line for a plain (unskinned) prop */
let OUTLINE_PROP = null;
function propOutlineMat() {
  if (OUTLINE_PROP) return OUTLINE_PROP;
  OUTLINE_PROP = new THREE.MeshBasicMaterial({ color: 0x2a211c, side: THREE.BackSide });
  OUTLINE_PROP.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, OUTLINE_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uPx; uniform vec2 uRes;')
      .replace('#include <project_vertex>', `#include <project_vertex>
{ vec3 vn = normalize(normalMatrix * normal); vec2 d = (projectionMatrix * vec4(vn, 0.)).xy;
  float l = length(d); if (l > 1e-5) gl_Position.xy += d / l * uPx * 2. / uRes * gl_Position.w; }`);
  };
  return OUTLINE_PROP;
}

/* ================= the coffee mug (mug.js): cream enamel, a navy rim, coffee in it that stays level ================= */
const MUG_SEG = 40;
function buildMug() {
  const { r, h, wall, base, handle: H } = MUG;
  const g = new THREE.Group(); g.name = 'coffeeMug'; g.visible = false;
  const enamel = toon({ color: 0xefe8da, emissive: 0xefe8da, emissiveIntensity: 0.08 }), navy = toon({ color: 0x1f3a5e });
  const ink = (geo) => { const o = new THREE.Mesh(geo, propOutlineMat()); o.onBeforeRender = outlineBeforeRender; o.castShadow = false; return o; };
  // the body: the outside up, over a rolled brim, the inside down to its floor
  const body = new THREE.LatheGeometry([[0, 0], [r - 0.004, 0], [r - 0.0006, 0.0014], [r, 0.005], [r, h - 0.003], [r + 0.0005, h - 0.0012],
    [r - 0.0013, h + 0.0005], [r - wall, h - 0.0016], [r - wall, base + 0.002], [r - wall - 0.002, base], [0, base]].map(([x, y]) => new THREE.Vector2(x, y)), MUG_SEG);
  body.computeVertexNormals();
  const bodyM = new THREE.Mesh(body, enamel); bodyM.castShadow = true; g.add(bodyM, ink(body));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r - wall * 0.45, 0.0019, 6, MUG_SEG), navy); rim.rotation.x = Math.PI / 2; rim.position.y = h - 0.0004; g.add(rim);
  const foot = new THREE.Mesh(new THREE.TorusGeometry(r - 0.0022, 0.0014, 5, MUG_SEG), navy); foot.rotation.x = Math.PI / 2; foot.position.y = 0.0018; g.add(foot);
  // the handle: a D out to +x, rolled from the same enamel
  const hc = new THREE.CatmullRomCurve3([[r - 0.003, H.y1], [r + 0.009, H.y1 + 0.0016], [r + 0.019, H.y1 - 0.004], [r + H.out, (H.y0 + H.y1) / 2 + 0.005],
    [r + H.out - 0.003, H.y0 + 0.009], [r + 0.011, H.y0 - 0.0006], [r - 0.003, H.y0]].map((q) => new THREE.Vector3(q[0], q[1], 0)));
  const hg = new THREE.TubeGeometry(hc, 28, H.thick * 0.85, 8);
  const hm = new THREE.Mesh(hg, enamel); hm.castShadow = true; g.add(hm, ink(hg));
  // the coffee: a fan whose rim runs round the inside wall at the height a level surface meets it (rebuilt as the mug tips)
  const cg = new THREE.BufferGeometry(), N = 32;
  cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 3), 3));
  const uv = new Float32Array((N + 1) * 2); uv[0] = uv[1] = 0.5;
  const idx = [];
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; uv[(i + 1) * 2] = 0.5 + 0.5 * Math.cos(a); uv[(i + 1) * 2 + 1] = 0.5 + 0.5 * Math.sin(a); idx.push(0, 1 + ((i + 1) % N), 1 + i); }
  cg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); cg.setIndex(idx);
  const crema = (() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, '#3a1d0c'); gr.addColorStop(0.62, '#4a2711'); gr.addColorStop(0.9, '#8a5a32'); gr.addColorStop(1, '#a87446');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const coffee = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ map: crema, color: 0xffffff }));
  g.add(coffee);
  const up = new THREE.Vector3(), wq = new THREE.Quaternion(), ri = MUG_IN.r - 0.0004;
  /** level 0..1 of the inside: the surface kept level in the world, wherever the mug is tipped */
  function pour(level) {
    coffee.visible = level > 0.02;
    if (!coffee.visible) return;
    g.getWorldQuaternion(wq); up.set(0, 1, 0).applyQuaternion(wq.invert());
    const ny = Math.max(0.2, up.y), y = MUG_IN.y0 + (MUG_IN.y1 - MUG_IN.y0) * level, a = cg.attributes.position.array;
    a[0] = 0; a[1] = y; a[2] = 0;
    for (let i = 0; i < N; i++) {
      const t = (i / N) * Math.PI * 2, cx = Math.cos(t) * ri, cz = Math.sin(t) * ri;
      a[(i + 1) * 3] = cx; a[(i + 1) * 3 + 2] = cz;
      a[(i + 1) * 3 + 1] = Math.min(MUG_IN.y1, Math.max(MUG_IN.y0 + 0.001, y - (up.x * cx + up.z * cz) / ny));
    }
    cg.attributes.position.needsUpdate = true; cg.computeBoundingSphere();
  }
  return { g, pour };
}

function cloth(color, texName = 'cotton', scale = 22) {
  const m = toon({ color });
  const t = T(texName);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uD: { value: t }, uS: { value: scale } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; varying vec3 vRN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = position; vRN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uD; uniform float uS; varying vec3 vR; varying vec3 vRN;')
      .replace('#include <map_fragment>', `vec3 n0 = normalize(vRN), w = pow(abs(n0), vec3(3.)); w /= w.x + w.y + w.z;
diffuseColor.rgb *= texture2D(uD, vR.zy * uS).rgb * w.x + texture2D(uD, vR.xz * uS).rgb * w.y + texture2D(uD, vR.xy * uS).rgb * w.z;`)
      .replace('#include <opaque_fragment>', FILL(0.14));
  };
  return m;
}
const plain = (color) => { const m = toon({ color }); m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', FILL(0.14)); }; return m; };
function faceDecal(freckles, marks = '') {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  sd = 7;
  if (freckles) for (let i = 0; i < 80; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()); g.fillStyle = `rgba(160,85,55,${0.28 + rnd() * 0.3})`; g.beginPath(); g.arc(128 + Math.cos(a) * r * 82, 135 + Math.sin(a) * r * 26, 1.4 + rnd() * 1.6, 0, 6.283); g.fill(); }
  for (const s of [-1, 1]) { const gr = g.createRadialGradient(128 + s * 70, 150, 0, 128 + s * 70, 150, 34); gr.addColorStop(0, 'rgba(235,115,105,.35)'); gr.addColorStop(1, 'rgba(235,115,105,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
  if (marks) drawMarks(g, marks.split(','));
  return new THREE.CanvasTexture(c);
}
const DECALS = {};
function skinMat(color, freckles, marks = '') {
  const m = toon({ color });
  const dk = freckles + marks, f = DECALS[dk] || (DECALS[dk] = faceDecal(freckles, marks));
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uF = { value: f };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; varying vec3 vRN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = position; vRN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uF; varying vec3 vR; varying vec3 vRN;')
      .replace('#include <map_fragment>', `{ vec2 uv = vec2((vR.x + .16) / .32, (vR.y - .84) / .32); float fr = smoothstep(.3, .7, normalize(vRN).z) * step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.) * step(.8, vR.y);
  vec4 d = texture2D(uF, uv); diffuseColor.rgb = mix(diffuseColor.rgb, d.rgb, d.a * fr); }`)
      .replace('#include <opaque_fragment>', `float tt = 1. - abs(dot(normal, normalize(vViewPosition)));
outgoingLight += vec3(.9, .35, .25) * .07 * smoothstep(.2, .8, tt);
outgoingLight += diffuseColor.rgb * .22; // soft fill so faces stay readable in shade
${CLAMP}
#include <opaque_fragment>`);
  };
  return m;
}

/* ================= baking (worker pool + cache) ================= */
let workers = null, seq = 0, quiet = 0, watch = 0;
const pending = new Map();
const QUIET = 6; // s with work given out and not a word from any worker: they are gone (a phone lets go of a page's workers while it is away, in a
// browser signing in, say; or their script never came). What they had is made here instead, and so is all that follows: else one stood in the plain first clothes for good
function giveUp() { const l = [...pending.values()]; pending.clear(); for (const w of workers || []) try { w.terminate(); } catch { /* gone already */ } workers = []; for (const p of l) here(p.kind, p.params, p.quality).then(p.resolve, p.reject); }
function keepWatch() { if (watch) return; quiet = 0; watch = setInterval(() => { if (!pending.size) { clearInterval(watch); watch = 0; } else if (++quiet > QUIET) giveUp(); }, 1000); } // (counted by ticks: none while the page sleeps)
function pool() {
  if (workers) return workers;
  workers = [];
  if (typeof Worker === 'undefined') return workers;
  const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
  for (let i = 0; i < n; i++) {
    try {
      const w = new Worker(new URL('./bake.worker.js', import.meta.url), { type: 'module' });
      w.load = 0;
      w.onmessage = (e) => {
        quiet = 0; const p = pending.get(e.data.id); if (!p) return;
        pending.delete(e.data.id); w.load--;
        if (e.data.error) p.reject(new Error(e.data.error)); else p.resolve(e.data.r);
      };
      w.onerror = () => { if (workers && workers.includes(w)) giveUp(); }; // (its script would not load, or it fell over)
      workers.push(w);
    } catch { /* module workers unsupported: bake inline */ }
  }
  return workers;
}
let inline = null;
function bakeRaw(kind, params, quality) {
  const ws = pool();
  if (ws.length) {
    const w = ws.reduce((a, b) => (b.load < a.load ? b : a));
    w.load++;
    return new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject, kind, params, quality }); keepWatch();
      w.postMessage({ id, kind, params, quality });
    });
  }
  return here(kind, params, quality);
}
/** made on the page's own thread */
function here(kind, params, quality) {
  inline = inline || import('./bake.js').catch((e) => { inline = null; throw e; }); // (asked for again next time)
  return inline.then((m) => new Promise((r) => setTimeout(() => r(m.bake(kind, params, quality)), 0)));
}
const GEO = new Map();
/** the grid of the figure seen from far (bake.js quality: twice as coarse each way) … */
const FAR_Q = (kind) => (FINE.has(kind) ? 2.4 : QUALITY * 2);
/** … and of what throws its shadow (shade.js) */
const SHADE_Q = 4;
/** a mere band round the head: on the coarse grid it breaks up, and what it lies on shows through it (lite) */
const thin = (p) => p.kind === 'goggles' || (p.kind === 'hat' && p.params.hat === 'visor');
const FINE = new Set(['hands', 'glove', 'zip', 'armband', 'rope', 'ropeBelt', 'placket', 'neckrib', 'shirtcollar']); // thin parts keep a finer grid
function geometry(kind, params, q = FINE.has(kind) ? 1.2 : QUALITY) {
  const key = kind + JSON.stringify(params) + (q === (FINE.has(kind) ? 1.2 : QUALITY) ? '' : '@' + q);
  if (!GEO.has(key)) {
    GEO.set(key, bakeRaw(kind, params, q).then((r) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(r.position, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(r.normal, 3));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(r.skinIndex, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(r.skinWeight, 4));
      g.setIndex(new THREE.BufferAttribute(r.index, 1));
      g.computeBoundingSphere();
      return g;
    }).catch((e) => { GEO.delete(key); throw e; }));
  }
  return GEO.get(key);
}

/* ================= spec → parts ================= */
const SOLES = new Set(['dad', 'hightop']); // shoes with soles of their own (parts.js soles)
function partsFor(s) {
  const P = [], body = s.body;
  const add = (kind, params, mat) => P.push({ kind, params: { ...params, body }, mat }); // every part is cut for the body
  const over = TOPS[s.top].g.over; // a bulky top: what lies on the trunk sits further out (parts.js partShape)
  const onTop = (params) => (over ? { ...params, over } : params);
  const sk = () => skinMat(s.skin, s.freckles);
  add('head', {}, sk); add('hands', {}, sk); add('legs', {}, sk);

  const Tp = TOPS[s.top], g = Tp.g;
  add('top', { g }, () => cloth(s.topColor, g.tex || 'cotton', 22));
  if (g.zones === 'block') {
    add('topZone', { g, zone: 0 }, () => cloth(s.topAccent, g.tex, 22));
    add('topZone', { g, zone: 1 }, () => cloth(0xd9d0b2, g.tex, 22));
    add('zip', { g }, () => cloth(0xd06a2a, 'cotton', 40, 0.5));
  } else if (g.armband) {
    add('armband', { g }, () => cloth(s.topAccent, 'cotton', 30, 0.6));
    add('zip', { g }, () => cloth(0x3a3048, 'cotton', 40, 0.5));
  } else if (g.tee) add('tee', {}, () => cloth(s.topAccent, 'cotton', 22));
  else {
    // what a top carries in its accent or its own colours (parts.js TOPS: zones / zoneColors, zip, placket, …)
    const col = (c) => (c === 'accent' ? s.topAccent : c === 'top' ? s.topColor : c);
    if (g.zones) (g.zoneColors || ['accent']).forEach((c, i) => add('topZone', { g, zone: i }, () => cloth(col(c), g.zoneTex || g.tex, 22)));
    if (g.zip !== false) add('zip', { g }, () => cloth(g.zipColor ? col(g.zipColor) : s.topAccent, 'cotton', 40, 0.5));
    if (g.placket) add('placket', { g }, () => cloth(col(g.placket), g.tex || 'cotton', 30));
    if (g.shirtcollar) add('shirtcollar', { g }, () => cloth(col(g.shirtcollar), g.tex || 'cotton', 22));
    if (g.inner) add('inner', {}, () => cloth(s.topAccent, 'knit', 22));
    if (g.neckrib) add('neckrib', { g }, () => cloth(s.topAccent, 'jersey', 40));
    if (g.arms) add('arms', {}, sk);
  }

  const B = BOTTOMS[s.bottom];
  if (B.g.type === 'skirt') {
    if (!B.g.s) add('bottom', { g: { type: 'shorts' } }, () => cloth(0x55585e)); // (the lookbook's skirts have none under them)
    add('skirt', B.g.s ? { s: B.g.s } : {}, () => cloth(s.bottomColor, B.tex, B.texScale || 10));
  } else add('bottom', { g: B.g }, () => cloth(s.bottomColor, B.tex || 'cotton', 20));

  const S = SHOES[s.shoes];
  add('shoes', { type: S.g.type }, () => cloth(s.shoesColor, S.tex || 'mesh', 26, 0.7));
  add('soles', SOLES.has(S.g.type) ? { type: S.g.type } : {}, () => cloth(s.soleColor, 'cotton', 30, 0.8));

  const A = s.acc;
  const ac = (k) => A[k].c, ac2 = (k) => A[k].c2 ?? A[k].c;
  if (A.phones) add('phones', { overHat: s.hat !== 'none' && s.hat !== 'visor' && s.hat !== 'bandana' }, () => plain(ac('phones'), 0.4));
  if (A.goggles) add('goggles', {}, () => plain(0x1c1c1e, 0.4));
  if (A.gloves) add('glove', { fingerless: false }, () => cloth(ac('gloves'), 'cotton', 40, 0.7));
  if (A.fingerless) add('glove', { fingerless: true }, () => cloth(ac('fingerless'), 'cotton', 40, 0.7));
  if (A.leggings) add('leggings', {}, () => cloth(ac('leggings'), 'knit', 30));
  if (A.socks) add('socks', { lo: 0.12, hi: 0.2 }, () => cloth(ac('socks'), 'knit', 30));
  if (A.longsocks) add('socks', { lo: 0.12, hi: 0.25 }, () => cloth(ac('longsocks'), 'knit', 30));
  if (A.gaiters) add('gaiters', {}, () => cloth(ac('gaiters'), 'ripstop', 24));
  for (const k of ['daypack', 'bigpack', 'campack']) if (A[k]) {
    const big = k !== 'daypack';
    add('pack', onTop({ big }), () => cloth(ac(k), ACCESSORIES[k].tex || 'ripstop', 16));
    add('straps', onTop({ sternum: true, hipBelt: big }), () => cloth(ac2(k), 'cotton', 40, 0.7));
  }
  if (A.vest) add('vest', onTop({}), () => cloth(ac('vest'), 'ripstop', 16));
  if (A.sling) { add('sling', onTop({}), () => cloth(ac('sling'), 'ripstop', 16)); add('slingStrap', onTop({}), () => cloth(ac2('sling'), 'cotton', 40, 0.7)); }
  if (A.rope) add('rope', onTop({}), () => cloth(ac('rope'), 'knit', 60, 0.7));
  if (A.ropeBelt) add('ropeBelt', onTop({}), () => cloth(ac('ropeBelt'), 'knit', 60, 0.7));

  const hat = s.hat !== 'none' ? s.hat : null;
  add('hair', hat ? { hair: s.hair, hat } : { hair: s.hair }, () => plain(s.hairColor, 0.6)); // under a hat, fitted to it (parts.js HAT_FIT)
  if (hat) add('hat', { hat }, () => cloth(s.hatColor, HATS[hat].tex || 'cotton', HATS[hat].texScale || 22));
  return P;
}

/* ---------- the diving suit: black neoprene cut close, teal over the shoulders, the tank's straps ---------- */
const SUIT_KINDS = new Set(['sTop', 'sZone', 'sHips', 'sLegs', 'sHands', 'sFeet', 'sStraps']);
/** what comes off for it (all but what is on the head) */
const UNDER_SUIT = new Set(['top', 'topZone', 'zip', 'armband', 'tee', 'inner', 'arms', 'shirtcollar', 'neckrib', 'placket', 'bottom', 'skirt', 'leggings', 'socks', 'gaiters', 'shoes', 'soles', 'glove', 'pack', 'straps', 'vest', 'sling', 'slingStrap', 'rope', 'ropeBelt']);
function suitParts(s) {
  const g = { tex: 'jersey', loose: 0.009, hood: 'none', collar: false, hem: 0.41, sleeve: 0.009, zones: 'block' }, black = 0x20252b;
  const add = (as, kind, params, mat) => ({ as, kind, params: { ...params, body: s.body }, mat });
  return [add('sTop', 'top', { g }, () => cloth(black, 'jersey', 30)), add('sZone', 'topZone', { g, zone: 0 }, () => cloth(0x1fae9f, 'jersey', 30)),
    add('sHips', 'bottom', { g: { type: 'shorts' } }, () => cloth(black, 'jersey', 30)), add('sLegs', 'leggings', {}, () => cloth(black, 'jersey', 30)),
    add('sHands', 'glove', { fingerless: false }, () => cloth(0x15181c, 'cotton', 40, 0.7)), add('sFeet', 'shoes', { type: 'boot' }, () => cloth(0x15181c, 'cotton', 30, 0.7)),
    add('sStraps', 'straps', { sternum: true, hipBelt: true }, () => cloth(0x3a4148, 'cotton', 40, 0.7))];
}

/* ================= face (rigid on the head bone) ================= */
function buildFace(face, s) {
  const E = EYES[s.eyes], skin = s.skin, hairColor = s.hairColor;
  const r = 0.036, white = toon({ color: 0xece6dc, emissive: 0xece6dc, emissiveIntensity: 0.22 });
  const iris = toon({ color: s.iris, emissive: s.iris, emissiveIntensity: 0.24 }), pupil = new THREE.MeshBasicMaterial({ color: 0x120c08 });
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff }), lidMat = toon({ color: new THREE.Color(skin).multiplyScalar(0.94), emissive: new THREE.Color(skin).multiplyScalar(0.22) });
  const lash = new THREE.MeshBasicMaterial({ color: 0x1c1410 }), browMat = plain(hairColor);
  const [sx, sy] = E.scale || [1, 1], cover = E.cover ?? 0.62, tilt = E.tilt ?? 0;
  const lids = [];
  for (const sd of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(sd * 0.061, 1.03, 0.124); g.rotation.z = sd * tilt; g.scale.set(sx, sy, 1); face.add(g);
    if (E.smile) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(r * 1.02, 24, 16), lidMat); cap.scale.z = 0.45; g.add(cap);
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0045, 8, 20, Math.PI), lash); arc.position.set(0, -0.004, r * 0.47); g.add(arc);
    } else {
      g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), white));
      const look = new THREE.Group(); look.rotation.set(0.06, -sd * 0.04, 0); g.add(look);
      const ir = new THREE.Mesh(new THREE.SphereGeometry(r * 1.006, 24, 14, 0, Math.PI * 2, 0, E.irisSize ?? 0.64), iris); ir.rotation.x = Math.PI / 2; look.add(ir);
      const pu = new THREE.Mesh(new THREE.SphereGeometry(r * 1.009, 24, 14, 0, Math.PI * 2, 0, (E.irisSize ?? 0.64) * 0.46), pupil); pu.rotation.x = Math.PI / 2; look.add(pu);
      const sh1 = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 10, 8), shine); sh1.position.set(0.011, 0.012, r * 0.97); g.add(sh1);
      const shines = [sh1]; // (they stand proud of the eye: put away while the lid is down)
      if ((E.shine ?? 1) > 1) { const sh2 = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 8, 6), shine); sh2.position.set(-0.008, -0.009, r * 0.99); g.add(sh2); shines.push(sh2); }
      const lid = new THREE.Group(); lid.rotation.x = 0.12; g.add(lid);
      const rl = r * 1.04;
      lid.add(new THREE.Mesh(new THREE.SphereGeometry(rl, 24, 12, 0, Math.PI * 2, 0, cover), lidMat));
      const rim = new THREE.Mesh(new THREE.TorusGeometry(rl * Math.sin(cover), 0.0022 * (E.lash ?? 1), 6, 30, Math.PI).rotateX(Math.PI / 2), lash);
      rim.position.y = rl * Math.cos(cover); lid.add(rim);
      if (E.flick) for (const k of [0, 1]) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0022, 0.012, 3, 6), lash); f.position.set(sd * (rl * Math.sin(cover) - 0.002), rl * Math.cos(cover) + 0.006 + k * 0.004, 0.012 - k * 0.008); f.rotation.z = -sd * (0.9 + k * 0.3); lid.add(f); }
      if (E.lower) { const lo = new THREE.Group(); lo.rotation.x = -0.35; g.add(lo); lo.add(new THREE.Mesh(new THREE.SphereGeometry(rl * 0.99, 24, 8, 0, Math.PI * 2, Math.PI - E.lower, E.lower), lidMat)); }
      // the lid that closes: a full cover with its lash line at the edge, turned down over the eye by degrees
      // (a blink, or eyes shut to taste something). Open, its edge sits where the resting lid's does.
      const SHUT = Math.PI * 0.62, shut = new THREE.Group(); shut.rotation.x = 0.12; shut.visible = false; shut.userData.span = SHUT - cover; shut.userData.shines = shines;
      shut.add(new THREE.Mesh(new THREE.SphereGeometry(rl * 1.004, 20, 10, 0, Math.PI * 2, 0, SHUT), lidMat));
      const edge = new THREE.Mesh(new THREE.TorusGeometry(rl * 1.004 * Math.sin(SHUT), 0.0021 * (E.lash ?? 1), 6, 30, Math.PI).rotateX(Math.PI / 2), lash);
      edge.position.y = rl * 1.004 * Math.cos(SHUT); shut.add(edge);
      g.add(shut); lids.push(shut);
    }
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0062, 0.038, 4, 8).rotateZ(Math.PI / 2 - sd * (0.1 + (E.brow ?? 0))), browMat);
    brow.position.set(sd * 0.064, 1.098 + (E.brow ?? 0) * 0.01, 0.16);
    if (s.hat !== 'bandana') face.add(brow); // (a bandana comes down over the brows)
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0036, 6, 18, Math.PI * 0.72).rotateZ(Math.PI + 0.36), new THREE.MeshBasicMaterial({ color: 0x8a3c30 })); mouth.name = 'mouth';
  mouth.position.set(0.006, 0.928, 0.152); face.add(mouth);
  if (s.acc.goggles) {
    const lens = toon({ color: s.acc.goggles.c });
    for (const sd of [-1, 1]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.034, 20, 12).scale(1.5, 0.75, 0.6), lens); l.position.set(sd * 0.055, 1.2, 0.186); face.add(l); }
  }
  const H = HAIR[s.hair] || HAIR_OWN[s.hair];
  if (H.tie) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.009, 8, 16), cloth(0xc84a4a)); t.position.set(...H.tie); t.rotation.x = 0.9; face.add(t); }
  face.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return lids;
}

/* ================= key-pose run cycle ================= */
/** periodic track through [t, value] keys (t in 0..1), smooth Catmull-Rom between them */
function track(keys) {
  const n = keys.length;
  // key k (any integer) wraps around the loop, keeping time increasing
  const at = (k) => { const m = ((k % n) + n) % n; return [keys[m][0] + Math.floor(k / n), keys[m][1]]; };
  return (u) => {
    u -= Math.floor(u);
    let i = -1;
    while (i + 1 < n && keys[i + 1][0] <= u) i++;
    const [t0, p0] = at(i - 1), [t1, p1] = at(i), [t2, p2] = at(i + 1), [t3, p3] = at(i + 2);
    const span = t2 - t1, x = (u - t1) / span;
    const m1 = ((p2 - p0) / (t2 - t0)) * span, m2 = ((p3 - p1) / (t3 - t1)) * span;
    const x2 = x * x, x3 = x2 * x;
    return (2 * x3 - 3 * x2 + 1) * p1 + (x3 - 2 * x2 + x) * m1 + (-2 * x3 + 3 * x2) * p2 + (x3 - x2) * m2;
  };
}
/*
 * One leg through a run stride, u = 0 at its own foot strike:
 *   0 contact (foot ahead) · .12 down (weight sinks, knee gives) · .3 push-off · .42 toes leave
 *   .55–.7 heel folds up under the seat · .8 knee drives high in front · .92 reaching for the next strike
 * thigh: + = back · knee: + = bent · foot: ground-relative, + = toes down
 */
const RUN_LEG = {
  thigh: track([[0, -0.36], [0.12, -0.1], [0.3, 0.3], [0.42, 0.42], [0.55, 0.2], [0.7, -0.3], [0.82, -0.68], [0.92, -0.58]]),
  knee: track([[0, 0.14], [0.12, 0.42], [0.3, 0.2], [0.42, 0.45], [0.55, 1.55], [0.68, 1.9], [0.82, 1.2], [0.92, 0.4]]),
  foot: track([[0, -0.18], [0.12, 0.0], [0.3, 0.35], [0.42, 0.75], [0.55, 0.5], [0.72, 0.15], [0.86, -0.1]]),
};
/* body over one full cycle (left strike at 0, right strike at .5) */
const RUN_BODY = {
  // hips: sink after each strike, float during the flight between steps
  drop: track([[0, -0.01], [0.1, -0.045], [0.25, 0.0], [0.37, 0.03], [0.5, -0.01], [0.6, -0.045], [0.75, 0.0], [0.87, 0.03]]),
  lean: track([[0, 0.27], [0.1, 0.32], [0.3, 0.25], [0.5, 0.27], [0.6, 0.32], [0.8, 0.25]]),
};
/** left arm: forward as the right leg strikes, back as the left does; elbow closes in front */
const RUN_ARM = {
  x: track([[0, 0.6], [0.1, 0.62], [0.3, 0.05], [0.5, -0.62], [0.6, -0.66], [0.8, 0.0]]),
  elbow: track([[0, -1.2], [0.15, -1.25], [0.35, -1.65], [0.55, -2.1], [0.7, -1.95], [0.9, -1.45]]),
  y: track([[0, -0.05], [0.25, 0.12], [0.55, 0.38], [0.8, 0.15]]),
};

/* ================= mocap walk / run (Mixamo, retargeted by tools/mocap-convert.mjs) ================= */
Object.assign(MOCAP, CLIPS, DRINK, POSES, GRAPPLE_CLIPS, GRAPPLE_MOVES, EMOTE_CLIPS); // clips keyframed in Blender (tools/roast.blend.py) or solved in node (tools/drink-clip.mjs), and held Mixamo poses (tools/pose-convert.mjs), play like the mocap ones
// the hard landing: no head shake, the face to the ground while crouched (landing.js)
steadyLanding(MOCAP.grLand, BONES);
const NB = BONES.length;
const _reach = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
const UPPER_END = BONE.thighL; // bones 1 … 9: spine, neck, head and both arms (rig.js order)
/** the walk swung wider and looser (gait.js LOOSE), by bone */
const WALK_MID = meanOf(MOCAP.walk, NB), WIDE = BONES.map((b) => LOOSE.wide[b.name] || 1), LATE = BONES.map((b) => LOOSE.late[b.name] || 0);
/** what a foot stands on, from its ankle at rest: heel and toe (model metres) */
const SOLE = [[-0.085, -0.045], [-0.085, 0.1]];
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
const _piv = new THREE.Vector3(), _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _fwd = new THREE.Vector3(0, 0, 1);
const LEG_CHAINS = [[BONE.thighL, BONE.shinL, BONE.footL], [BONE.thighR, BONE.shinR, BONE.footR]];
/** pose at phase u (0..1) into out quats / out hip offset, wrapping smoothly */
function sampleClip(c, u, outQ, outP, late = null) {
  let x = (u - Math.floor(u)) * c.n, i = Math.floor(x) % c.n, j = (i + 1) % c.n, t = x - Math.floor(x);
  for (let b = 0; b < NB; b++) {
    if (late) { const w = u - late[b]; x = (w - Math.floor(w)) * c.n; i = Math.floor(x) % c.n; j = (i + 1) % c.n; t = x - Math.floor(x); } // (what hangs loose follows a little after)
    const a = (i * NB + b) * 4, d = (j * NB + b) * 4;
    _qa.set(c.q[a], c.q[a + 1], c.q[a + 2], c.q[a + 3]);
    _qb.set(c.q[d], c.q[d + 1], c.q[d + 2], c.q[d + 3]);
    outQ[b].slerpQuaternions(_qa, _qb, t).normalize();
  }
  if (late) { x = (u - Math.floor(u)) * c.n; i = Math.floor(x) % c.n; j = (i + 1) % c.n; t = x - Math.floor(x); }
  outP.set(c.p[i * 3] + (c.p[j * 3] - c.p[i * 3]) * t, c.p[i * 3 + 1] + (c.p[j * 3 + 1] - c.p[i * 3 + 1]) * t, c.p[i * 3 + 2] + (c.p[j * 3 + 2] - c.p[i * 3 + 2]) * t);
}

// the soft puff of steam and the lantern's halo: drawn once and shared by every character (a player coming into
// view shouldn't paint and upload two textures of its own, and they were never let go of when one left)
let steamTexShared, haloTexShared;
function sharedSteamTex() {
  if (steamTexShared !== undefined) return steamTexShared;
  if (typeof document === 'undefined') return (steamTexShared = null);
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  return (steamTexShared = new THREE.CanvasTexture(c));
}
function sharedHaloTex() {
  if (haloTexShared !== undefined) return haloTexShared;
  if (typeof document === 'undefined') return (haloTexShared = null);
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,236,190,1)'); g.addColorStop(0.12, 'rgba(255,200,120,.75)'); g.addColorStop(0.35, 'rgba(255,150,60,.22)'); g.addColorStop(1, 'rgba(255,120,40,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  return (haloTexShared = new THREE.CanvasTexture(cv));
}

/* ================= the character ================= */
/** the eye other figures measure their distance from (main.js: the camera) */
let lodEye = null;
export function setLodEye(cam) { lodEye = cam; }
/** everyone else's figures as they stand in the scene */
export const FIGURES = new Set();
const LOD_FAR = 15, LOD_NEAR = 12; // m: past this another figure draws its coarser parts (and back inside the nearer)
const OWN_LOD_FAR = 12.5, OWN_LOD_NEAR = 10.5; // m: the same for your own, beyond the camera's usual 9 m
export function createCharacter(scene, { cull = false } = {}) {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ'; // heading first, then a ride's pitch and roll (see vehicles.js seatRider)
  root.scale.setScalar(SCALE);
  root.name = cull ? 'others' : 'character'; // (?perf names it: your own figure, or someone else's)
  root.userData.walker = true; // (a person: the salt flat's water reflects them, wondersView.js)
  scene.add(root); if (cull) FIGURES.add(root);

  // bones in rest pose (identity rotations; offsets from the parent's landmark)
  const bones = BONES.map((b) => { const o = new THREE.Bone(); o.name = b.name; return o; });
  BONES.forEach((b, i) => {
    const p = b.parent < 0 ? [0, 0, 0] : BONES[b.parent].pos;
    bones[i].position.set(b.pos[0] - p[0], b.pos[1] - p[1], b.pos[2] - p[2]);
    (b.parent < 0 ? root : bones[b.parent]).add(bones[i]);
  });
  bones[BONE.head].position.y -= NECK_TUCK; // shorter neck: the head (and all it carries) rides lower
  const inverses = BONES.map((b) => new THREE.Matrix4().makeTranslation(-b.pos[0], -b.pos[1], -b.pos[2]));
  const skeleton = new THREE.Skeleton(bones, inverses);
  const J = Object.fromEntries(Object.entries(BONE).map(([k, i]) => [k, bones[i]]));
  const rest = BONES.map((b, i) => bones[i].position.clone());
  // the body the skeleton stands in (parts.js BODIES; it starts on 'm'): its bones' rest places, and how far the
  // hips' own moves (a clip's hip offset, a pose's drop) reach — in step with its hip height, so a shorter body
  // sits on the same ground, not into it
  let bodyKey = 'm', hk = 1, dropK = DROP_K;
  function restOn(key) {
    if (key === bodyKey) return;
    bodyKey = key;
    const BB = bonesFor(key);
    BB.forEach((b, i) => {
      const p = b.parent < 0 ? [0, 0, 0] : BB[b.parent].pos;
      bones[i].position.set(b.pos[0] - p[0], b.pos[1] - p[1], b.pos[2] - p[2]);
      inverses[i].makeTranslation(-b.pos[0], -b.pos[1], -b.pos[2]);
    });
    bones[BONE.head].position.y -= NECK_TUCK;
    BB.forEach((b, i) => rest[i].copy(bones[i].position));
    hk = BB[0].pos[1] / BONES[0].pos[1]; dropK = DROP_K * hk;
  }

  // face rides the head bone; meshes inside use model-space positions (the m body's: on a shorter body the head
  // bone, and the face with it, rides lower by as much as the head's own mesh was cut lower)
  let face = null, lids = [], mouth = null, extra = null;
  const IDENT = new THREE.Matrix4();

  // axe in the right hand: handle along +z, blade toward −y (as the old hero)
  const wood = new THREE.MeshLambertMaterial({ color: 0x8a5a32 }), steel = new THREE.MeshLambertMaterial({ color: 0xb9c0c6 });
  // the axe is built along +z with the blade below the haft; held by the end of the haft it runs on from the
  // fist the way the forearm points, blade edge leading into the swing (so it bites the trunk, not the sky)
  const axe = new THREE.Group(); axe.position.set(0, -0.05, 0.01); axe.scale.setScalar(0.62); J.handR.add(axe);
  axe.rotation.order = 'YXZ'; axe.rotation.set(Math.PI / 2, Math.PI, 0);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.75, 8).rotateX(Math.PI / 2), wood); handle.position.z = 0.28; axe.add(handle);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.2, 0.13), steel); blade.position.set(0, -0.07, 0.6); axe.add(blade);
  axe.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  axe.visible = false;
  // a pick for the mines: a downloaded frontier pickaxe, carried in the right hand. Like the lantern
  // it hangs off the body and is taken to the hand each frame, so its grip lands where the fist is.
  const pick = new THREE.Group();
  J.handR.add(pick); // in the fist, so the swing carries it
  pick.position.set(0, -0.02, 0.06);
  pick.visible = false;
  let pickModel = null;
  function fitPick() {
    const p = models.make('pickaxe', { fit: 'y', size: 0.8, ground: false });
    if (!p) return;
    // the file stands upright (haft along y, head across x). Held by the end of the haft: the haft runs on
    // from the fist the way the forearm points, the head at its far end with its points in the plane of the
    // swing, so on the downstroke a point goes into the rock (not the flat of the head, not over the shoulder)
    p.rotation.set(Math.PI, Math.PI / 2, 0);
    p.position.set(0, -0.3, 0);
    p.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    pick.add(p);
    pickModel = p;
  }
  fitPick();
  // the grapple hook in the right fist while it is thrown (tools/grapple.blend.py: modelled in the hand's own
  // space; the throw clip's 'hook' curve says when it is in the hand — then it flies out on its own, grapple.js)
  const hookProp = new THREE.Group();
  J.handR.add(hookProp);
  hookProp.visible = false;
  const fitHook = () => {
    if (hookProp.children.length) return;
    const m = models.make('grappleHook', { raw: true });
    if (!m) return;
    m.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    hookProp.add(m);
  };
  fitHook();
  models.whenReady(fitHook);
  // the campfire roast's prop (tools/roast.blend.py): a fish skewered on a green stick, gripped in the right
  // fist. Its file is modelled in the hand's own space, so it goes in as it is; the clip says when it shows,
  // how cooked the fish is and how much of it is left
  const stick = new THREE.Group();
  J.handR.add(stick);
  stick.visible = false;
  let stickFish = null, stickMat = null, stickMeat = null, stickFoodKind = 'fish';
  const RAW = new THREE.Color(0x8fa3ae), COOKED = new THREE.Color(0xa8652a), FISH_NEAR = -0.4;
  // meat from the hunt goes on the same stick: three chunks where the fish would be, browning as it roasts
  const MEAT_RAW = new THREE.Color(0xb8453f), MEAT_DONE = new THREE.Color(0x6e3a1e);
  const meatMat = new THREE.MeshStandardMaterial({ color: MEAT_RAW, roughness: 0.62 });
  function fitMeat() {
    if (stickMeat || !stickFish) return;
    stickFish.geometry.computeBoundingBox();
    const bb = stickFish.geometry.boundingBox, len = bb.max.y - bb.min.y;
    const thick = Math.max(0.03, Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.42);
    const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
    stickMeat = new THREE.Group();
    stickMeat.position.copy(stickFish.position); stickMeat.quaternion.copy(stickFish.quaternion); stickMeat.scale.copy(stickFish.scale);
    const ball = new THREE.SphereGeometry(1, 10, 8);
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(ball, meatMat);
      m.scale.set(thick * (1 - k * 0.08), len / 6.4, thick * 0.82);
      m.position.set(cx + (k - 1) * thick * 0.08, bb.min.y + len * (0.2 + k * 0.29), cz);
      m.rotation.set(0.3 * k, 0.8 * k, 0);
      m.castShadow = true;
      stickMeat.add(m);
    }
    stickMeat.visible = false;
    stickFish.parent.add(stickMeat);
  }
  function fitStick() {
    if (stick.children.length) return;
    const m = models.make('fishStick', { raw: true });
    if (!m) return;
    m.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      if ((o.name || '').startsWith('fish')) { stickFish = o; o.material = stickMat = o.material.clone(); }
    });
    stick.add(m);
    fitMeat();
  }
  fitStick();
  models.whenReady(fitStick);
  // the coffee mug (tools/drink-clip.mjs): held in both hands, riding the right one where the clip's grip puts it;
  // set down by your side at the end, it stays there on the ground until you walk away from it
  const mug = buildMug(), GRIP = MOCAP.drink.props.grip;
  let mugDown = false, mugGone = 0;
  function mugToHand() {
    J.handR.add(mug.g);
    mug.g.position.set(GRIP[0], GRIP[1], GRIP[2]); mug.g.quaternion.set(GRIP[3], GRIP[4], GRIP[5], GRIP[6]); mug.g.scale.setScalar(1);
    mugDown = false; mugGone = 0;
  }
  mugToHand();
  // steam off the hot coffee: soft puffs that rise and spread from its surface (in the body's own space)
  const steamTex = sharedSteamTex();
  const puffs = Array.from({ length: 6 }, () => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, depthWrite: false, opacity: 0 }));
    sp.visible = false; sp.userData = { life: 0, vx: 0, vz: 0 }; root.add(sp); return sp;
  });
  let puffT = 0;
  const mugTop = new THREE.Vector3();
  models.whenReady(fitPick);
  // a lantern to carry into a mine: a downloaded storm lantern held by its bail in the left fist, hanging
  // straight down from it and swinging a little as you walk, with a warm flame bead inside its glass (the light
  // itself is the point light further down). The group's origin is the grip: the top of the bail.
  // (hung from the root and carried to the fist each frame: the hand's own space is scaled and turned in ways
  // that make a child of it hard to place by numbers — and a lantern hangs plumb whatever the wrist does)
  const lantern = new THREE.Group();
  root.add(lantern);
  const lanternAt = new THREE.Vector3();
  const LANTERN_H = 0.25;                       // model units (×SCALE: about 34 cm, bail to base)
  const GLASS_Y = -LANTERN_H * 0.6 + 0.012;     // the middle of its glass chimney, below the grip
  const fire = new THREE.Group(); fire.position.y = GLASS_Y; fire.scale.setScalar(0.78); lantern.add(fire);
  // the flame: a teardrop of light that licks and leans, inside a warm bead (what lights the glass)
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffa94a, transparent: true, opacity: 0.55, toneMapped: false }));
  fire.add(glass);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.07, 10, 1, true).translate(0, 0.035, 0),
    new THREE.MeshBasicMaterial({ color: 0xfff1c2, transparent: true, opacity: 0.95, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false }));
  const flameCore = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), flame.material);
  flame.position.y = -0.025; flameCore.position.y = -0.022;
  fire.add(flame, flameCore);
  glass.renderOrder = 10; flame.renderOrder = flameCore.renderOrder = 11; // drawn over the chimney's glass
  const CHIMNEY = new THREE.Color(0xffc477);
  const chimney = new THREE.MeshBasicMaterial({ color: CHIMNEY, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false });
  // the glow round it: a soft halo on the glass, and a wide faint bloom in the air (both always face you)
  const haloTex = sharedHaloTex();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  halo.scale.setScalar(0.42); halo.position.y = GLASS_Y;
  const bloom = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: 0xffb86a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  bloom.scale.setScalar(1.6); bloom.position.y = GLASS_Y;
  halo.renderOrder = bloom.renderOrder = 10;
  lantern.add(halo, bloom);
  let lanternModel = null;
  function fitLantern() {
    if (lanternModel) return;
    const m = models.make('lantern', { fit: 'y', size: LANTERN_H, ground: false });
    if (!m) return;
    // measured, not assumed: the top of the bail in the fist, the lantern hanging plumb below it
    const bb = new THREE.Box3().setFromObject(m);
    m.position.set(-(bb.min.x + bb.max.x) / 2, -bb.max.y + 0.012, -(bb.min.z + bb.max.z) / 2);
    // its glass chimney lit from within: warm and see-through, the flame showing in it
    m.traverse((o) => {
      if (!o.isMesh || !o.material || o.material.name !== 'sea') return;
      o.material = chimney; o.castShadow = false; o.renderOrder = 9;
    });
    m.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    lantern.add(m);
    lanternModel = m;
  }
  fitLantern();
  models.whenReady(fitLantern);
  const glow = new THREE.PointLight(0xffb565, 0, 13, 1.4); glow.position.set(0, 2.1, 0); glow.visible = false; root.add(glow);
  let glowKept = false; // (keepGlow: the lantern's light stays in the scene when it is out)
  let lanternOn = false, lanternBoost = 1, lanternHeld = 0; // held: 0..1, the lantern taken out of the bag and turned up
  // what the right fist carries along (the hunting rifle, in a hunting ground), and how much each arm is given
  // over to carrying (0..1, eased) — the lantern held out a little at the left side, the rifle down at the right
  let rightProp = null, rightW = 0, lampW = 0;
  const RIFLE_HANG = 0.04; // the rifle's middle this far below the fist (model units): the hand closed over its top
  const gripAt = new THREE.Vector3(), holdQ = new THREE.Quaternion(), holdE = new THREE.Euler();
  const swing = { x: 0, z: 0, vx: 0, vz: 0, px: 0, pz: 0, ux: 0, uz: 0, ok: false }; // the lantern's pendulum
  /** turn an arm toward a carrying pose (over whatever the walk or the mocap had it doing) */
  function holdArm(up, fore, w, x, y, z, elbow) {
    up.quaternion.slerp(holdQ.setFromEuler(holdE.set(x, y, z)), w);
    fore.quaternion.slerp(holdQ.setFromEuler(holdE.set(elbow, 0, 0)), w);
  }
  /** the lantern lags the fist and swings back: a damped pendulum driven by how the fist speeds up and slows
   *  (world m, turned into the body's own frame) — a step, a stop, the arm's swing */
  function swingStep(at, dt, face) {
    const s = swing;
    if (!s.ok || dt <= 0 || dt > 0.1 || Math.hypot(at.x - s.px, at.z - s.pz) > 1) {
      s.ok = true; s.px = at.x; s.pz = at.z; s.ux = s.uz = 0; s.x = s.z = s.vx = s.vz = 0; return;
    }
    const ux = (at.x - s.px) / dt, uz = (at.z - s.pz) / dt; s.px = at.x; s.pz = at.z;
    const ax = Math.max(-25, Math.min(25, (ux - s.ux) / dt)), az = Math.max(-25, Math.min(25, (uz - s.uz) / dt)); s.ux = ux; s.uz = uz;
    const c = Math.cos(face), sn = Math.sin(face), lx = ax * c - az * sn, lz = ax * sn + az * c;
    const K = 50, C = 5, L = 0.17; // about one swing a second, settling in two or three
    s.vx += (-K * s.x - C * s.vx + lz / L) * dt; s.x = Math.max(-0.45, Math.min(0.45, s.x + s.vx * dt));
    s.vz += (-K * s.z - C * s.vz - lx / L) * dt; s.z = Math.max(-0.45, Math.min(0.45, s.z + s.vz * dt));
  }
  lantern.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  glass.castShadow = flame.castShadow = flameCore.castShadow = false; // light casts no shadow
  lantern.visible = false;

  let meshes = [], outlines = [], token = 0, spec = null, fine = false, lodFar = false, lite = false;
  // The figure's shadow is cast by one coarse copy of it all (shade.js); up close in the wardrobe (fineShadows) the parts cast their own.
  const shade = createShade(root, skeleton, IDENT);
  const NO_OUTLINE = new Set(['zip', 'armband', 'soles', 'topZone', 'straps', 'slingStrap', 'placket', 'neckrib']);
  const hiddenKinds = new Set(); // parts put away for now (hideParts)
  // the diving suit (suit): its parts are cut once it is first worn, and take the clothes' place while one is in the water
  let suited = false, dressed = false, gear = null;
  const seen = (kind) => (SUIT_KINDS.has(kind) ? dressed : !hiddenKinds.has(kind) && !(dressed && UNDER_SUIT.has(kind)));
  function dress(on) {
    if (on && !meshes.some((m) => m.userData.kind === 'sTop')) return; // (still being cut)
    if (on === dressed) return; dressed = on;
    if (on && !gear) gear = createDiveGear(J, bodyPos);
    if (gear) gear.show(on);
    for (const m of [...meshes, ...outlines]) m.visible = seen(m.userData.kind);
    shade.show(seen);
  }
  const bodyPos = (n) => BONES[BONE[n]].pos; // (drawn on the m body: on a shorter one each piece rides lower with its bone)

  /** x: what one of the people of the land has beyond a hiker's wardrobe (folkParts.js) */
  async function apply(s, x = null) {
    s = sanitize(s);
    const my = ++token;
    const list = partsFor(s); if (suited) list.push(...suitParts(s));
    if (x) dressFolk(list, s, x, { cloth, plain, skin: (marks) => skinMat(s.skin, s.freckles, marks) });
    const [geos, coarse] = await Promise.all([Promise.all(list.map((p) => geometry(p.kind, p.params))), Promise.all(list.map((p) => geometry(p.kind, p.params, FAR_Q(p.kind))))]);
    if (my !== token) return false; // a newer choice arrived meanwhile
    restOn(kit(s.body).key); // the skeleton to the body the new parts were cut for
    for (const m of meshes) { root.remove(m); m.material.dispose(); }
    for (const o of outlines) root.remove(o);
    outlines = [];
    meshes = list.map((p, i) => {
      const m = new THREE.SkinnedMesh(geos[i], p.mat());
      m.userData.lod = [geos[i], coarse[i]]; m.userData.thin = thin(p);
      m.userData.kind = p.as || p.kind; m.visible = seen(p.as || p.kind);
      m.castShadow = fine;
      m.receiveShadow = p.kind !== 'head'; // hat and hair would otherwise throw the whole face into shade
      m.frustumCulled = false;
      root.add(m);
      m.bind(skeleton, IDENT);
      if (!NO_OUTLINE.has(p.kind) && !p.as) {
        const o = new THREE.SkinnedMesh(geos[i], outlineMat());
        o.userData.lod = [geos[i], coarse[i]]; o.userData.thin = m.userData.thin;
        o.userData.kind = p.as || p.kind; o.visible = seen(p.as || p.kind);
        o.frustumCulled = false; o.onBeforeRender = outlineBeforeRender;
        root.add(o); o.bind(skeleton, IDENT); outlines.push(o);
      }
      return m;
    });
    // someone else's figure (cull): skipped, with its outline and its shadow, wherever it can't be seen or throw a
    // shadow into view — one sphere round the whole body, kept wide enough for any pose (arms up, a climb, a lean),
    // so a figure on screen is never cut. (Your own stays drawn always: it is in view anyway.)
    let round = null;
    if (cull) {
      const sph = new THREE.Sphere(), tmp = new THREE.Sphere();
      geos.forEach((g, i) => { if (!g.boundingSphere) g.computeBoundingSphere(); tmp.copy(g.boundingSphere); if (i === 0) sph.copy(tmp); else sph.union(tmp); });
      sph.radius = sph.radius * 1.5 + 1.0; // (model metres: a whole arm's reach and a step beyond the rest pose)
      round = sph; for (const o of [...meshes, ...outlines]) { o.boundingSphere = sph; o.frustumCulled = true; }
    }
    { // its shadow, once that is cut too (soon: it is coarse); till then the last one's
      const own = list.filter((p) => casts(p.kind));
      Promise.all(own.map((p) => geometry(p.kind, p.params, (FINE.has(p.kind) ? 1.2 : QUALITY) * SHADE_Q))).then((g) => { if (my === token) { shade.wear(g.map((geo, i) => ({ kind: own[i].as || own[i].kind, geo })), round); shade.show(seen); } }).catch(() => { /* none */ });
    }
    if (face) { J.head.remove(face); face.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
    face = new THREE.Group(); face.position.set(-HEAD_PIVOT[0], -HEAD_PIVOT[1], -HEAD_PIVOT[2]); J.head.add(face);
    lids = buildFace(face, s);
    mouth = x ? folkFace(face, s, x, { toon, plain }) : null;
    if (x) { const k = SCALE * (x.scale || 1), w = x.wide || 1; root.scale.set(k * w, k, k * w); J.head.scale.set(1 / w, 1, 1 / w); } // (their height; broad or thin, the head as ever)
    face.traverse((o) => { if (o.isMesh) o.castShadow = fine; }); // (the eyes and brows sit inside the head's shadow: the coarser head casts it)
    spec = s; closed = false;
    lodFar = false;
    return true;
  }

  // extra channels only locomotion drives (action poses leave them at 0)
  const KEYS = [...POSE_KEYS, 'hipYaw', 'sway', 'shiftX', 'chestRoll', 'headX', 'headY', 'toeL', 'toeR', 'armLY', 'armRY', 'legLZ', 'legRZ', 'legLY', 'legRY']; // (legLZ, legRZ: the thighs apart, astride something; legLY, legRY: turned about their own length, legs crossed)
  const cur = Object.fromEntries(KEYS.map((k) => [k, 0]));
  const tg = { ...cur };
  let asleep = false, phase = 0, breathT = 0, blinkT = 2, moveW = 0, runW = 0, airT = 0;
  let gaitS = 0, mocapW = 0, soleY = null, bankA = 0, lastFace = null; const gait = {}, runLate = new Array(NB).fill(0), dashQ = Array.from({ length: NB }, () => new THREE.Quaternion()), dashP = new THREE.Vector3();
  let swimU = 0, swimPer = 0, swimW = 0, edgeT = -1, edgeDrop = 0;
  const mk = () => Array.from({ length: NB }, () => new THREE.Quaternion());
  const neckQ = new THREE.Quaternion(), tmpQ = new THREE.Quaternion();
  const walkQ = mk(), runQ = mk(), walkP = new THREE.Vector3(), runP = new THREE.Vector3(), swimQ = mk(), swimP = new THREE.Vector3();
  const E = MOCAP.edge, edgeEndY = E.p[(E.n - 1) * 3 + 1];
  // a clip played on demand over everything else (fishing): name, time, loop, rate, and a fade weight
  let ov = null, ovT = 0, ovLoop = false, ovRate = 1, ovW = 0, ovLast = null, ovUpper = false, ovSnap = false, holding = null;
  let closed = false;
  /** the fingers closed round what is held, or as they hang */
  function fists(on) {
    if (on === closed) return; closed = on;
    const K = kit(spec ? spec.body : 'm'), B = bonesFor(K.key), w = [B[BONE.handL].pos, B[BONE.handR].pos];
    for (const o of [...meshes, ...outlines]) { const l = o.userData.lod, k = o.userData.kind; if (!l || (k !== 'hands' && k !== 'glove')) continue; const near = o.geometry === l[0]; if (on) { o.userData.open = l[0]; l[0] = closedHands(l[0], w, K.B.hand); } else if (o.userData.open) { l[0] = o.userData.open; } if (near) o.geometry = l[0]; }
  }
  let grips = null, gripW = 0; const gripIn = new THREE.Vector3();
  const ovQ = mk(), ovP = new THREE.Vector3(), handTmp = new THREE.Vector3();
  const sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const pos = (v) => (v > 0 ? v : 0);

  return {
    root,
    get spec() { return spec; },
    get ready() { return meshes.length > 0; },
    /** how high the hips stand over the feet (world metres), and how far one unit of a pose's drop / back moves them:
     *  a seat at a real height (a plaza bench) is reached with drop = (seat + 0.06 − hipHeight) / poseUnit */
    get hipHeight() { return rest[0].y * SCALE; },
    get poseUnit() { return dropK * SCALE; },
    /** what a seat needs to know of this body (seats.js) */
    get fit() { return { hip: rest[0].y * SCALE, unit: dropK * SCALE, skirt: !!spec && BOTTOMS[spec.bottom].g.type === 'skirt' }; },
    /** true while hauling out of the water (input should wait) */
    get edging() { return edgeT >= 0; },
    /** the swim's round: where in it (goes on counting), rounds a second, and how much of the pose is it (0: treading water) */
    get swimBeat() { return { u: swimU, per: swimPer, w: swimW }; },
    /** play the grab-the-bank clip; drop = how far below the new ground the body started (world m) */
    edge(drop) { edgeT = 0; edgeDrop = Math.min(1.4, drop) / SCALE; },
    /** play a mocap clip over the body (null stops it, fading back) */
    play(name, { loop = false, rate = 1, upper = false, snap = false } = {}) { ov = name; ovLast = name || ovLast; if (name) ovT = 0; ovLoop = loop; ovRate = rate; if (name) { ovUpper = upper; ovSnap = snap; } }, // snap: blend in at once (a quick move, e.g. the grapple's throw) // (stopped, it fades out from where it was, not from its start)
    /** seconds into the clip that's playing */
    get clipTime() { return ovT; },
    /** has a one-shot clip reached its end */
    get clipDone() { return !!ov && !ovLoop && ovT >= MOCAP[ov].duration; },
    /** world position of a point in a bone's own space (model metres from the bone, e.g. the fist: 'handR', [0, -0.06, 0]) */
    point(name, local, out = new THREE.Vector3()) { const b = J[name]; if (!b) return out; b.updateWorldMatrix(true, false); return out.set(local[0], local[1], local[2]).applyMatrix4(b.matrixWorld); },
    /** world position of any bone ('footL', 'head', …) — for fitting rides and props to the body */
    bone(name, out = new THREE.Vector3()) { root.updateMatrixWorld(true); const b = J[name]; return b ? b.getWorldPosition(out) : out; },
    /** where several bones are in the world, all at once (the webs of a wingsuit) */
    joints(names, out) { root.updateMatrixWorld(true); names.forEach((n, i) => { if (J[n]) out[i].setFromMatrixPosition(J[n].matrixWorld); }); return out; },
    /** something worn on the head beyond the wardrobe (a mask: folk/gifts.js), in the body's own measures; null takes it off */
    headgear(o) { if (extra) J.head.remove(extra); extra = null; if (!o) return; extra = new THREE.Group(); extra.position.set(-HEAD_PIVOT[0], -HEAD_PIVOT[1], -HEAD_PIVOT[2]); extra.add(o); J.head.add(extra); },
    /** the eye at the driver's seat (driverView.js): the head and neck, and all they wear, fold away to nothing so
     *  the camera can sit where they were (the body, the arms on the bars, stay) */
    hideHead(on) { J.neck.scale.setScalar(on ? 1e-4 : 1); }, // (from the neck up: the collar too, which sits right under the eye)
    /** fold both arms away (the driver's seat draws its own, in the jacket's sleeves, reaching the grips) */
    hideArms(on) { J.upperArmL.scale.setScalar(on ? 1e-4 : 1); J.upperArmR.scale.setScalar(on ? 1e-4 : 1); },
    /** the colour of a part the rider wears ('top', 'armband', …), or null */
    partColor(kind) { const m = meshes.find((x) => x.userData.kind === kind); return m && m.material && m.material.color ? m.material.color.getHex() : null; },
    /** put parts away for now (the driver's seat: the hands, and any gloves, while gloved fists hold the bars) */
    /** the wardrobe's close look: every part casts its own shadow (true), or the lighter copies do (false) */
    fineShadows(on) {
      fine = !!on;
      if (fine && lodFar) { lodFar = false; for (const o of [...meshes, ...outlines]) if (o.userData.lod) o.geometry = o.userData.lod[0]; } // (the wardrobe: the whole figure at once)
      for (const m of meshes) m.castShadow = fine;
      if (face) face.traverse((o) => { if (o.isMesh) o.castShadow = fine; });
      shade.on = !fine;
    },
    /** drawn from the coarser parts however near the eye is (on), or again by how far it is: for where one goes by too fast to tell (racer/raceView.js) */
    lite(on) { on = !!on; if (on === lite) return; lite = on; if (!on && lodFar) { lodFar = false; for (const o of [...meshes, ...outlines]) if (o.userData.lod) o.geometry = o.userData.lod[0]; } },
    hideParts(kinds, on) {
      for (const k of kinds) { if (on) hiddenKinds.add(k); else hiddenKinds.delete(k); }
      for (const m of [...meshes, ...outlines]) m.visible = seen(m.userData.kind);
      shade.show(seen);
    },
    /** one of the people of the land speaking: how far the mouth is open now (0..1), and the eyes held shut (asleep) */
    speak(k) { if (!mouth) return; mouth.open.visible = k > 0.08; mouth.arc.visible = !mouth.open.visible; mouth.open.scale.set(1, Math.max(0.1, k), 1); },
    doze(on) { asleep = !!on; },
    /** world position of a hand ('L' = the −x hand, which holds the top of a rod) */
    hand(side, out = new THREE.Vector3()) { root.updateMatrixWorld(true); return J[side === 'L' ? 'handL' : 'handR'].getWorldPosition(out); },
    apply,
    /** the ground's own up under the feet, for its shadow (lowShade.js) */
    get shadeUp() { return shade.up; },
    /** wears the diving suit (diveGear.js): in the water it takes the place of the clothes, with the tank and the regulator */
    suit(on) { on = !!on; if (on === suited) return; suited = on; if (!on) dress(false); else if (spec && !meshes.some((m) => m.userData.kind === 'sTop')) apply(spec).catch(() => { /* its own clothes stay */ }); },
    get dressed() { return dressed; },
    /** carry the lantern (in the left hand, lighting the way) */
    lantern(on) { lanternOn = !!on; },
    /** the player's own character: its lantern's light stays in the scene, dark, when it is out. A light that comes and
     *  goes changes every shader in view (three builds them for so many lights), and the game stops while they are
     *  rebuilt: going into a mine (the lantern lights itself there), or out again. Others' characters, that never
     *  light one, keep theirs out of the scene (each would cost every pixel a light) */
    keepGlow(scene) { glowKept = true; glow.visible = true; if (scene) scene.add(glow); }, // (straight in the scene, not under the figure: hidden behind a mask or at a telescope, the figure takes its lights out of the count with it)
    /** k 0..1: the lantern out in your hand, turned up bright (inventory double-tap) */
    lanternHold(k) { lanternHeld = Math.max(0, Math.min(1, Number(k) || 0)); },
    /** what goes on the roasting stick: 'fish' or 'meat' */
    stickFood(kind) { stickFoodKind = kind === 'meat' ? 'meat' : 'fish'; },
    /** a crafted lantern throws its light further (1 = the plain one) */
    lanternBoost(k) { lanternBoost = Math.max(1, Number(k) || 1); },
    /** a prop for the right fist to carry along (the hunting rifle), or null. Built with its grip at its origin,
     *  pointing down +z. It shows while you are on your feet with your hands free (not riding, working, swimming) */
    holdRight(obj) {
      if (obj === rightProp) return;
      if (rightProp) { root.remove(rightProp); rightProp.visible = false; }
      rightProp = obj || null;
      if (rightProp) { rightProp.visible = false; rightProp.rotation.order = 'YXZ'; root.add(rightProp); }
    },
    /** take this character out of the world (other players who leave) */
    dispose() { token++; shade.dispose(); if (gear) gear.dispose(); FIGURES.delete(root); scene.remove(root); for (const m of meshes) m.material.dispose(); meshes = []; outlines = []; },
    /**
     * speed: actual ground speed (world m/s) so slopes and inertia show in the stride.
     * target: action pose or null for locomotion.
     */
    animate(dt, p, speed, target) {
      shade.step();
      // someone else's figure far from the eye (lodEye): drawn from the coarser parts — at that
      // distance it is a few dozen pixels tall, and the head alone would be 40,000 triangles
      // your own figure too, only when the camera is pulled well back (past the usual 9 m: zoomed out), never in the
      // wardrobe (fine), with room between the two distances so it never flips back and forth at the edge
      if (lite && meshes.length) { if (!lodFar) { lodFar = true; for (const o of [...meshes, ...outlines]) if (o.userData.lod) o.geometry = o.userData.lod[o.userData.thin ? 0 : 1]; } }
      else if (lodEye && meshes.length && (cull || !fine)) {
        const e = lodEye.position, r = root.position, d = Math.min(r.distanceTo(e), LOOP.lap ? Math.hypot(r.x + LOOP.dx - e.x, r.y - e.y, r.z + LOOP.dz - e.z) : Infinity), [atFar, atNear] = cull ? [LOD_FAR, LOD_NEAR] : [OWN_LOD_FAR, OWN_LOD_NEAR];
        const far = !cull && fine ? false : lodFar ? d > atNear : d > atFar;
        if (far !== lodFar) { lodFar = far; for (const o of [...meshes, ...outlines]) if (o.userData.lod) o.geometry = o.userData.lod[far ? 1 : 0]; }
      }
      if (suited || dressed) { dress(suited && !!p.swim); if (dressed) gear.update(dt, root.parent, p.y < -1.35); }
      let rate;
      breathT += dt;
      // a pose can ask for a held clip (lying down): it plays over the body for as long as the pose asks
      const wantHold = (target && target.clip) || null;
      if (wantHold !== holding) {
        if (wantHold) { ov = wantHold; ovLast = wantHold; ovT = 0; ovLoop = true; ovRate = 1; ovUpper = false; ovSnap = false; }
        else if (ov === holding) ov = null;
        holding = wantHold;
      }
      if (target) {
        for (const k of KEYS) tg[k] = target[k] || 0;
        rate = 9;
      } else {
        // walk ↔ run blend follows speed, eased so starts and stops don't snap
        // pace: the level speed bonus, so a quicker walk is still read as a walk
        // (only a little of it: legs this short break into a run before long, however quick one is)
        const pc = Math.min(p.pace || 1, 1.25), wRef = WALK_REF * pc, rRef = RUN_REF * pc;
        const mw = sat(speed / 1.6), rw = sat((speed - wRef * 1.05) / (rRef * 0.94 - wRef * 1.05));
        moveW += (mw - moveW) * Math.min(1, dt * 7);
        runW += (rw - runW) * Math.min(1, dt * 5);
        // stride frequency rises with speed (cycles per second), phase advances with distance travelled
        // (in the air the legs only drift on)
        gaitOf(speed / SCALE, runW, gait);
        if (speed > 0.05) gaitS += dt * (p.swim ? 0.7 : gait.cad * (p.grounded ? 1 : 0.3)); phase = gaitS * Math.PI * 2 - Math.PI / 2;
        const w = moveW, r = runW, f = phase;
        const sL = Math.sin(f), sR = -sL, cL = Math.cos(f);
        const legA = (0.42 + 0.3 * r) * w;
        // knee bends while the leg swings forward, a little give at heel strike
        const knee = (ph) => (0.05 + (0.08 + 0.04 * r) * pos(Math.sin(ph + 2.2)) + (0.7 + 0.75 * r) * Math.pow(pos(-Math.cos(ph - 0.35)), 1.4)) * w + 0.04 * (1 - w);
        const toe = (ph) => (0.45 * pos(Math.sin(ph) - 0.35) - 0.22 * pos(-Math.sin(ph) - 0.55) * (1 - r)) * w;
        const armA = (0.38 + 0.35 * r) * w, lag = 0.3;
        const idle = 1 - w;
        for (const k of KEYS) tg[k] = 0; // (what the last pose turned and nothing below does: the thighs apart, astride, would stay so)
        Object.assign(tg, {
          // two dips per cycle: low on contact when walking, at mid-stance when running
          drop: -(0.035 * (1 - r) * Math.abs(sL) + 0.075 * r * (1 - Math.abs(sL))) * w - (0.02 * r) - 0.006 * idle * (1 + Math.sin(breathT * 1.7)),
          back: 0,
          lean: 0.05 * w + 0.17 * r + 0.03 * r * Math.cos(2 * f) + 0.012 * idle * Math.sin(breathT * 1.7),
          twist: 0,
          hipYaw: -(0.1 + 0.08 * r) * sL * w,
          sway: (0.07 - 0.03 * r) * cL * w + 0.025 * idle * Math.sin(breathT * 0.45),
          shiftX: -0.012 * cL * w * (1 - r) + 0.006 * idle * Math.sin(breathT * 0.45),
          chestRoll: -0.05 * cL * w,
          headX: 0.03 * Math.cos(2 * f) * w + 0.015 * idle * Math.sin(breathT * 0.6),
          headY: 0.05 * idle * Math.sin(breathT * 0.31),
          legL: legA * sL - 0.06 * r * w, legR: legA * sR - 0.06 * r * w,
          kneeL: knee(f), kneeR: knee(f + Math.PI),
          toeL: toe(f), toeR: toe(f + Math.PI),
          armLX: -armA * Math.sin(f - lag) - 0.05 * r * w, armRX: armA * Math.sin(f - lag) - 0.05 * r * w,
          elbowL: -(0.22 + 0.25 * w * pos(Math.sin(f - lag + Math.PI)) + 1.05 * r - 0.2 * r * Math.sin(f - lag)),
          elbowR: -(0.22 + 0.25 * w * pos(Math.sin(f - lag)) + 1.05 * r + 0.2 * r * Math.sin(f - lag)),
          armLZ: -0.07 - 0.07 * r - 0.02 * idle * Math.sin(breathT * 1.7),
          armRZ: 0.07 + 0.07 * r + 0.02 * idle * Math.sin(breathT * 1.7),
        });
        // running: blend toward the key-pose cycle as speed climbs past a walk
        if (r > 0.001 && !p.swim) {
          const u = f / (Math.PI * 2) - 0.75; // align: left foot strike where the walk has the left leg forward
          const legKeys = (ul) => {
            const th = RUN_LEG.thigh(ul), kn = RUN_LEG.knee(ul);
            return [th, kn, RUN_LEG.foot(ul) + 0.15 * (th + kn)]; // foot bone is 85% counter-rotated below
          };
          const [thL, knL, ftL] = legKeys(u), [thR, knR, ftR] = legKeys(u + 0.5);
          const rk = (key, v) => { tg[key] += (v * w - tg[key]) * r; };
          rk('legL', thL); rk('legR', thR); rk('kneeL', knL); rk('kneeR', knR); rk('toeL', ftL); rk('toeR', ftR);
          rk('drop', RUN_BODY.drop(u)); rk('lean', RUN_BODY.lean(u));
          rk('hipYaw', 0.16 * Math.cos((u) * Math.PI * 2)); // the striking leg's hip reaches forward
          rk('sway', 0.05 * Math.sin(u * Math.PI * 2)); rk('shiftX', 0); rk('chestRoll', -0.03 * Math.sin(u * Math.PI * 2));
          rk('headX', 0.05 * Math.cos(u * Math.PI * 4 + 0.6));
          rk('armLX', RUN_ARM.x(u)); rk('armRX', RUN_ARM.x(u + 0.5));
          rk('elbowL', RUN_ARM.elbow(u)); rk('elbowR', RUN_ARM.elbow(u + 0.5));
          rk('armLY', RUN_ARM.y(u)); rk('armRY', -RUN_ARM.y(u + 0.5));
          rk('armLZ', -0.12); rk('armRZ', 0.12);
          // (rk scales by w, so arms rest naturally if the run fades out mid-stride)
        }
        if (p.swim) {
          Object.assign(tg, {
            armLZ: -0.9 + Math.sin(f) * 0.35, armRZ: 0.9 - Math.sin(f) * 0.35, armLX: -0.3 + Math.cos(f) * 0.3, armRX: -0.3 - Math.cos(f) * 0.3,
            elbowL: -0.5, elbowR: -0.5, legL: 0.3 * sL, legR: 0.3 * sR, kneeL: 0.3, kneeR: 0.3, lean: 0.25, drop: 0, hipYaw: 0,
          });
        }
        // airborne: knees tuck at the top of the jump, arms lift for balance
        airT = !p.grounded && !p.swim ? airT + dt : 0;
        if (airT > 0) {
          const a = sat(airT * 6);
          tg.kneeL += 0.7 * a; tg.kneeR += 0.35 * a; tg.legL -= 0.45 * a; tg.legR -= 0.1 * a;
          tg.armLZ -= 0.35 * a; tg.armRZ += 0.35 * a; tg.armLX -= 0.2 * a; tg.armRX += 0.15 * a; tg.elbowL -= 0.3 * a; tg.elbowR -= 0.3 * a;
          tg.toeL += 0.25 * a; tg.toeR += 0.25 * a;
        }
        const lk = p.land || 0; // landing squash, 0..1
        tg.drop -= 0.22 * lk; tg.lean += 0.25 * lk; tg.legL -= 0.6 * lk; tg.legR -= 0.6 * lk;
        tg.kneeL += 1.1 * lk; tg.kneeR += 1.1 * lk; tg.armLZ -= 0.4 * lk; tg.armRZ += 0.4 * lk;
        rate = 30;
      }
      const a = Math.min(1, dt * rate);
      for (const k of KEYS) cur[k] += (tg[k] - cur[k]) * a;

      root.position.set(p.x, p.y, p.z);
      root.rotation.set(p.tiltX || 0, p.face, p.tiltZ || 0);
      if (p.tiltQ) root.quaternion.copy(p.tiltQ); // (lying on the air, turned any way at all: wingsuit.js)
      // a tilt about a point above the feet (a paraglider pilot swings from the risers at the shoulders)
      if (p.tiltPivot && (p.tiltX || p.tiltZ || p.tiltQ)) {
        _piv.set(0, -p.tiltPivot, 0).applyQuaternion(root.quaternion);
        root.position.x += _piv.x; root.position.y += _piv.y + p.tiltPivot; root.position.z += _piv.z;
      }
      for (const b of bones) b.quaternion.identity(); // start clean: the mocap blend below writes full rotations
      J.hips.position.set(rest[0].x + cur.shiftX, rest[0].y + cur.drop * dropK, rest[0].z + cur.back * dropK);
      J.hips.rotation.set(0, cur.hipYaw, cur.sway);
      // shoulders counter-rotate against the pelvis; spine leans
      J.spine.rotation.set(cur.lean, cur.twist - cur.hipYaw * 1.8, cur.chestRoll - cur.sway * 1.2);
      // head stays level and looks ahead whatever the body does
      J.head.rotation.set(-cur.lean * 0.6 + cur.headX, cur.hipYaw * 0.8 - cur.twist * 0.6 + cur.headY, -(cur.chestRoll - cur.sway * 0.2) * 0.8);
      J.thighL.rotation.set(cur.legL, cur.legLY, cur.legLZ - cur.sway); J.thighR.rotation.set(cur.legR, cur.legRY, cur.legRZ - cur.sway);
      J.shinL.rotation.x = cur.kneeL; J.shinR.rotation.x = cur.kneeR;
      J.footL.rotation.x = -(cur.legL + cur.kneeL) * 0.85 + cur.toeL; J.footR.rotation.x = -(cur.legR + cur.kneeR) * 0.85 + cur.toeR;
      J.upperArmL.rotation.set(cur.armLX, cur.armLY, cur.armLZ); J.upperArmR.rotation.set(cur.armRX, cur.armRY, cur.armRZ);
      J.foreArmL.rotation.x = cur.elbowL; J.foreArmR.rotation.x = cur.elbowR;
      // locomotion from mocap: blended over the procedural pose (which still drives idle, jumps, swimming, actions)
      const mwT = target || p.swim ? 0 : sat(speed / 0.9) * (airT > 0 ? 0 : 1) * (1 - (p.land || 0));
      mocapW += (mwT - mocapW) * Math.min(1, dt * (mwT > mocapW ? 8 : 12));
      if (mocapW > 0.001 && gait.cad) {
        const go = sat(speed / 1.4), sw = gait.sprint * runW;
        sampleClip(MOCAP.walk, warp('walk', gaitS, gait.walk), walkQ, walkP, LATE);
        for (let b = 0; b < NB; b++) if (WIDE[b] !== 1) wider(walkQ[b], WALK_MID[b], 1 + (WIDE[b] - 1) * go);
        if (runW > 0.001) {
          const legs = warp('run', gaitS, gait.down), even = legs - (gaitS - Math.floor(gaitS) + 0.05);
          for (let b = 0; b < NB; b++) runLate[b] = b < UPPER_END ? even : 0; // (the trunk and the arms swing evenly; the legs hurry over the ground)
          sampleClip(MOCAP.run, legs, runQ, runP, runLate);
          if (sw > 0.001) { sprintPose(gaitS, gait.down, BONE, dashQ, dashP); for (let b = 0; b < NB; b++) runQ[b].slerp(dashQ[b], sw); runP.lerp(dashP, sw); }
        }
        // leaning into a turn
        const turn = lastFace === null || dt <= 0 ? 0 : Math.atan2(Math.sin(p.face - lastFace), Math.cos(p.face - lastFace)) / dt;
        bankA += (Math.max(-0.26, Math.min(0.26, -turn * speed * 0.012)) - bankA) * Math.min(1, dt * 5);
        for (let b = 0; b < NB; b++) {
          if (runW > 0.001) walkQ[b].slerp(runQ[b], runW);
        }
        upright(walkQ, BONE, 0.85 * runW);
        if (Math.abs(bankA) > 0.002) walkQ[0].premultiply(_qa.setFromAxisAngle(_fwd, bankA));
        for (let b = 0; b < NB; b++) bones[b].quaternion.slerp(walkQ[b], mocapW);
        if (runW > 0.001) walkP.lerp(runP, runW);
        // the hips stand as high as the leg that is down holds them, and between the steps go on over in an arc
        let low = Infinity;
        for (const L of LEG_CHAINS) {
          _qa.copy(walkQ[0]); _va.copy(rest[L[0]]).applyQuaternion(_qa);
          _qa.multiply(walkQ[L[0]]); _va.add(_vb.copy(rest[L[1]]).applyQuaternion(_qa));
          _qa.multiply(walkQ[L[1]]); _va.add(_vb.copy(rest[L[2]]).applyQuaternion(_qa)); _qa.multiply(walkQ[L[2]]);
          for (const [y, z] of SOLE) low = Math.min(low, _va.y + _vb.set(0, y, z).applyQuaternion(_qa).y);
        }
        const stand = -low - rest[0].y, held = 1 + (onFoot(gaitS, gait.down) - 1) * runW;
        if (soleY === null) soleY = stand; soleY += (stand - soleY) * Math.min(1, dt * 26 * held); if (soleY < stand - 0.008) soleY = stand - 0.008; // (never into the ground)
        walkP.y = (soleY + hop(gaitS, gait.down, gait.air) * runW) / hk;
        if (hk !== 1) walkP.multiplyScalar(hk);
        J.hips.position.x += (rest[0].x + walkP.x - J.hips.position.x) * mocapW;
        J.hips.position.y += (rest[0].y + walkP.y - J.hips.position.y) * mocapW;
        J.hips.position.z += (rest[0].z + walkP.z - J.hips.position.z) * mocapW;
      } else soleY = null;
      lastFace = p.face;
      // swimming: breaststroke while moving, treading water (procedural) when still
      const swT = !target && p.swim ? sat((speed - 0.15) / 0.6) : 0;
      swimW += (swT - swimW) * Math.min(1, dt * 4);
      if (p.swim && speed > 0.05) { swimPer = Math.min(2.4, Math.max(0.7, speed / SCALE / MOCAP.swim.speed)) / MOCAP.swim.duration; swimU += dt * swimPer; }
      if (swimW > 0.001) {
        sampleClip(MOCAP.swim, swimU, swimQ, swimP);
        if (hk !== 1) swimP.multiplyScalar(hk);
        for (let b = 0; b < NB; b++) bones[b].quaternion.slerp(swimQ[b], swimW);
        J.hips.position.x += (rest[0].x + swimP.x - J.hips.position.x) * swimW;
        J.hips.position.y += (rest[0].y + swimP.y + SWIM_LIFT - J.hips.position.y) * swimW;
        J.hips.position.z += (rest[0].z - J.hips.position.z) * swimW;
        // the clip tips the head back ~58° on a still neck, which on our big head bares a long band of throat
        // under the chin: share a gentler lift between neck and head instead (eyes still on the way ahead)
        neckQ.identity().slerp(J.head.quaternion, 0.42);
        J.neck.quaternion.slerp(tmpQ.copy(J.neck.quaternion).multiply(neckQ), swimW);
        J.head.quaternion.slerp(neckQ, swimW);
      }
      // hauling out onto the bank: the grab clip, body rising from the water, then settling into a stand
      if (edgeT >= 0) {
        edgeT += dt;
        const u = edgeT / EDGE_TIME;
        if (u >= 1) edgeT = -1;
        else {
          const ew = u < 0.7 ? Math.min(1, u * 8) : (1 - u) / 0.3;
          sampleClip(E, Math.min(u / 0.85, 1) * 0.999, swimQ, swimP);
          for (let b = 0; b < NB; b++) bones[b].quaternion.slerp(swimQ[b], ew);
          const rise = 1 - Math.pow(1 - Math.min(1, u / 0.8), 2);
          J.hips.position.y += (rest[0].y + (swimP.y - edgeEndY) * 0.6 * hk - edgeDrop * (1 - rise) - J.hips.position.y) * ew;
        }
      }
      // on-demand clip (fishing) over everything else
      ovW += ((ov ? 1 : 0) - ovW) * Math.min(1, dt * (ovSnap && ov ? 40 : holding || ovLast === 'lie' ? 2.6 : 6)); // lying down (and getting up) takes its time; a snap move is there at once
      if (ov) ovT += dt * ovRate;
      if (ovW > 0.001 && ovLast) {
        const C = MOCAP[ovLast];
        const u = ovLoop ? ovT / C.duration : Math.min(ovT / C.duration, (C.n - 1) / C.n);
        sampleClip(C, u, ovQ, ovP);
        if (hk !== 1) ovP.multiplyScalar(hk);
        if (ovUpper) { // seated (a boat): the clip moves the trunk and arms, the legs keep the seat
          for (let b = 1; b < UPPER_END; b++) bones[b].quaternion.slerp(ovQ[b], ovW);
        } else {
          for (let b = 0; b < NB; b++) bones[b].quaternion.slerp(ovQ[b], ovW);
          J.hips.position.x += (rest[0].x + ovP.x - J.hips.position.x) * ovW;
          J.hips.position.y += (rest[0].y + ovP.y - J.hips.position.y) * ovW;
          J.hips.position.z += (rest[0].z + (C.pz ? ovP.z : 0) - J.hips.position.z) * ovW;
        }
        // on the grapple's wire the body faces where you steer, the rope off to one side: the chest (and the arms on
        // it) turns toward the rope, the head turning back a little to look where you're going
        if (ovLast === 'grHang' && typeof p.ropeYaw === 'number') {
          const tw = Math.max(-1.1, Math.min(1.1, p.ropeYaw * 0.7)) * ovW;
          _reach.setFromAxisAngle(_up, tw); J.spine.quaternion.premultiply(_reach);
          _reach.setFromAxisAngle(_up, -tw * 0.45); J.head.quaternion.premultiply(_reach);
        }
      }
      // something held outside the body (a paraglider's handles): the fists brought to it. In metres from the feet.
      if (target && target.grips) { grips = target.grips; gripW += (1 - gripW) * Math.min(1, dt * 7); if (gripW > 0.98) gripW = 1; } else gripW = Math.max(0, gripW - dt * 5);
      fists(gripW > 0.6);
      if (gripW > 0 && grips) for (let i = 0; i < 2; i++) { const g = grips[i]; holdBar(J, i ? 1 : -1, gripIn.set(g.x, g.y, g.z).multiplyScalar(1 / SCALE), gripW); }
      // carrying: the lantern held out a little at the left side, the rifle hanging from the right fist — only on
      // your feet with your hands free (an action, a ride, a clip or a swim has the arms to itself)
      const free = !target && !p.swim && ovW < 0.3;
      const lit = lanternOn || lanternHeld > 0;
      lampW += ((lit && free ? 1 : 0) - lampW) * Math.min(1, dt * 6);
      rightW += ((rightProp && free ? 1 : 0) - rightW) * Math.min(1, dt * 6);
      const sw = Math.sin(phase - 0.3) * moveW; // the walk's arm swing, kept small with something in the hand
      if (lampW > 0.001) holdArm(J.upperArmL, J.foreArmL, lampW, -0.3 - 0.07 * sw, 0.08, -0.24, -0.78);
      if (rightW > 0.001) {
        holdArm(J.upperArmR, J.foreArmR, rightW, -0.1 + 0.1 * sw, 0, 0.2, -0.4);
        J.handR.quaternion.slerp(holdQ.identity(), rightW); // a straight wrist: the fist closed over the rifle
      }
      if (rightProp) {
        rightProp.visible = rightW > 0.5;
        if (rightProp.visible) { // hanging from the fist by its balance, like a case by its handle: the back of the
          // hand on top, the fingers round the action; muzzle forward and a little down, beside the leg
          J.handR.updateWorldMatrix(true, false);
          J.handR.localToWorld(gripAt.set(-0.002, -0.05, 0.006));
          root.worldToLocal(gripAt);
          rightProp.position.set(gripAt.x, gripAt.y - RIFLE_HANG, gripAt.z);
          rightProp.rotation.set(0.17 + 0.07 * sw, -0.06, 0);
        }
      }
      // the roast's stick follows the clip's own curves
      const PC = ovW > 0.001 && ovLast && MOCAP[ovLast].props;
      if (PC && PC.hook) { const C = MOCAP[ovLast], i = Math.min(C.n - 1, Math.floor((ovT / C.duration) * C.n)); hookProp.visible = !!ov && PC.hook[i] > 0.5; } else hookProp.visible = false;
      if (PC && PC.show) {
        const C = MOCAP[ovLast], i = Math.min(C.n - 1, Math.floor((ovT / C.duration) * C.n));
        stick.visible = !!ov && PC.show[i] > 0.5;
        if (stickFish) {
          const left = 1 - PC.eaten[i]; // bitten off from the far end, toward the fist
          const food = stickFoodKind === 'meat' && stickMeat ? stickMeat : stickFish;
          stickFish.visible = food === stickFish && left > 0.02;
          if (stickMeat) stickMeat.visible = food === stickMeat && left > 0.02;
          food.scale.set(0.85 + 0.15 * left, left, 0.85 + 0.15 * left);
          food.position.y = FISH_NEAR * (1 - left);
          if (food === stickFish) stickMat.color.lerpColors(RAW, COOKED, PC.cook[i]);
          else meatMat.color.lerpColors(MEAT_RAW, MEAT_DONE, PC.cook[i]);
        }
      } else stick.visible = false;
      // the coffee: the mug in the hands, its coffee going down with each sip, the eyelids as the clip has them
      let eyesK = -1;
      if (PC && PC.hold) {
        const C = MOCAP[ovLast], fx = Math.min(C.n - 1, (ovT / C.duration) * C.n), i = Math.floor(fx), j = Math.min(C.n - 1, i + 1), u = fx - i;
        if (ov && PC.hold[i] > 0.5) {
          if (mugDown) mugToHand(); // a fresh cup: the last one comes back off the ground
          mug.g.visible = ovW > 0.3;
          if (mug.g.visible) mug.pour(PC.level[i] + (PC.level[j] - PC.level[i]) * u);
          if (mug.g.visible && ov && PC.level[i] > 0.1 && ovT < C.duration * 0.78 && (puffT -= dt) <= 0) { // a wisp of steam
            puffT = 0.3 + Math.random() * 0.2;
            const sp = puffs.find((q) => q.userData.life <= 0);
            if (sp) {
              mug.g.localToWorld(mugTop.set((Math.random() - 0.5) * 0.02, MUG.h * 0.9, (Math.random() - 0.5) * 0.02)); root.worldToLocal(mugTop);
              sp.position.copy(mugTop); sp.userData.life = 1.7; sp.userData.vx = (Math.random() - 0.5) * 0.02; sp.userData.vz = (Math.random() - 0.5) * 0.02; sp.visible = true;
            }
          }
        } else if (ov && !mugDown && mug.g.visible) { // set down: it stays on the ground where it is
          scene.attach(mug.g); mugDown = true; mug.pour(PC.level[i]);
        } else if (!ov && !mugDown) mug.g.visible = false; // stopped before it was set down: put away
        if (ov && ovW > 0.2) eyesK = PC.eyes[i] + (PC.eyes[j] - PC.eyes[i]) * u;
      } else if (!mugDown) mug.g.visible = false;
      if (mugDown && mug.g.parent) { // walked away from it: it is gone
        if (Math.hypot(mug.g.position.x - root.position.x, mug.g.position.z - root.position.z) > 1.8 || mugGone > 0) {
          mugGone += dt; mug.g.scale.setScalar(SCALE * Math.max(0.001, 1 - mugGone / 0.3));
          if (mugGone >= 0.3) { mugToHand(); mug.g.visible = false; }
        }
      }
      for (const sp of puffs) {
        const d = sp.userData;
        if (d.life <= 0) { sp.visible = false; continue; }
        d.life -= dt; const k = 1 - d.life / 1.7;
        sp.position.x += d.vx * dt; sp.position.z += d.vz * dt; sp.position.y += (0.05 + 0.03 * k) * dt;
        sp.scale.setScalar(0.022 + k * 0.06); sp.material.opacity = Math.sin(Math.min(1, k) * Math.PI) * 0.2;
      }
      axe.visible = !!(target && target.axe);
      pick.visible = !!(target && target.pick);
      lantern.visible = lit;
      if (lit) {
        J.handL.updateWorldMatrix(true, false);
        J.handL.localToWorld(lanternAt.set(0.002, -0.042, 0.006)); // in the fist, the bail
        swingStep(lanternAt, dt, p.face);
        root.worldToLocal(lanternAt);
        lantern.position.copy(lanternAt);
        lantern.rotation.set(swing.x, 0, swing.z);
        glow.visible = true;
        // a live flame: two slow wavers and a quick flutter, never quite still (the light follows the flame)
        const tf = performance.now() / 1000;
        const flick = 1 + Math.sin(tf * 7.3) * 0.05 + Math.sin(tf * 13.1 + 1.7) * 0.035 + (Math.random() - 0.5) * 0.05;
        const up = 1 + lanternHeld * 1.6; // turned up: a wide pool of light round you
        glow.intensity = 5.6 * flick * lanternBoost * (lanternOn ? Math.max(1, up * 0.7) : up * lanternHeld);
        glow.distance = 13 * lanternBoost * up;
        glow.position.set(lantern.position.x, lantern.position.y + GLASS_Y + 0.05, lantern.position.z); // the light comes from the lantern in your hand
        if (glow.parent !== root) { root.localToWorld(glow.position); if (!root.visible) glow.intensity = 0; } // (kept in the scene itself: where the lantern is, in the world; and dark while the figure is hidden)
        glass.scale.setScalar(1 + (lanternBoost - 1) * 0.15);
        flame.scale.set(1 + Math.sin(tf * 11) * 0.12, flick * (1 + Math.sin(tf * 9.7) * 0.15), 1 + Math.cos(tf * 10) * 0.12);
        flame.rotation.z = Math.sin(tf * 3.1) * 0.12;
        const bright = lanternOn ? 1 : Math.max(0.2, lanternHeld);
        chimney.color.copy(CHIMNEY).multiplyScalar(0.75 + 0.35 * flick * bright);
        halo.material.opacity = 0.85 * flick * bright;
        halo.scale.setScalar(0.42 * (0.95 + flick * 0.08) * (1 + (lanternBoost - 1) * 0.2));
        bloom.material.opacity = 0.3 * flick * bright * (1 + lanternHeld * 0.6);
        bloom.scale.setScalar(1.6 * up * 0.75);
      }
      else { glow.visible = glowKept; glow.intensity = 0; } // (the player's own: left in the scene, dark, so lighting it rebuilds no shader: keepGlow)
      // blink every few seconds (a clip may hold the eyelids itself: shut to taste the coffee)
      blinkT -= dt;
      const shut = eyesK >= 0 ? Math.min(1, Math.max(0, eyesK)) : asleep || blinkT < 0.12 ? 1 : 0;
      for (const l of lids) { l.visible = shut > 0.02; l.rotation.x = 0.12 - (1 - shut) * l.userData.span; for (const sh of l.userData.shines) sh.visible = shut < 0.55; }
      if (blinkT < 0) blinkT = 2.5 + Math.random() * 3;
    },
  };
}

/** for the tests and tools (tools/folk-test.mjs): the parts one of the people of the land is built from, and their face */
export function lookParts(s, x) {
  s = sanitize(s);
  const list = partsFor(s);
  if (x) dressFolk(list, s, x, { cloth, plain, skin: (marks) => skinMat(s.skin, s.freckles, marks) });
  return list.map((p) => ({ kind: p.kind, params: p.params, color: p.mat().color.getHex() }));
}
export function lookFace(face, s, x) { s = sanitize(s); const l = buildFace(face, s); if (x) folkFace(face, s, x, { toon, plain }); return l; }
