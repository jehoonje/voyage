// The museum: a neoclassical hall in pale limestone by the first meeting camp (modelled in Blender: tools/museum.blend.py,
// its measures in museumLayout.js). Walk up the steps, between the columns and in; inside it is lit warmly as a national museum's galleries are (oak floor, sand walls),
// whatever the hour. What it shows is everyone's:
//   · the fish wall: the biggest of each kind of fish anyone has caught, mounted on its plaque, with the angler's name
//     (a kind no one has brought yet hangs as a dark shape)
//   · the sea's creatures: a shark, a ray and a moray hung under the skylight, an octopus, a squid, a lobster and a
//     hermit crab on plinths, each with the biggest one dressed after the harpoon and who brought it
//   · the relics out of the ruins' altars (relics.js), in glass cases: the first of each given, with the giver's name
//   · the letter wall: the newest letters out of message bottles that people chose to hang there
// At the desk inside the door you give what you have: your biggest fish of each kind and sea creature of each kind
// (a record only if bigger than the one there), a relic the museum hasn't got, a letter you kept. Records and gifts
// are kept by the world's db (worlddb.js: museum_records, museum_letters); with none (?net=local, or offline) they
// are kept on this device instead, so the hall still fills.
//
// The building is solid: its podium and walls are circles the walker can't pass (the door and steps the way in), its
// floor and steps are ground to stand on (floorAt), its ceiling a lid for a jump and for the camera.
import * as THREE from 'three';
import { mergeStill } from './mergeStill.js';
import { LAY } from './museumLayout.js';
import { land as sample } from './world.js';
import { meetingCamps } from './hubs.js';
import { sitesWithin, forgetLandmarks } from './landmarks.js';
import { SPECIES as FISH, fishMeshOf } from './fishing.js';
import { fishMade, whenFish } from './seaFish.js';
import { SEA_SPECIES } from './seaLife.js';
/** the longest of a kind the museum takes (m): its record book (museum_most, in the database) was drawn up when the hammerheads were smaller, and a longer one is entered as that */
export const seaMost = (id) => Math.min(SEA_SPECIES[id].len[1], id === 'shark' ? 3.3 : Infinity);
import { RELICS, RELIC_IDS, GIFTS, GIFT_IDS } from './relics.js';
import { TREASURES, TREASURE_IDS } from './treasureList.js';
import { createModels } from './glb.js';

/** the museum's own models, fetched only once someone comes near it (4 MB nobody else needs) */
export const MUSEUM_FILES = { museum: 'assets/models/museum.glb', relics: 'assets/models/relics.glb' };

export const FISH_IDS = Object.keys(FISH);
export const SEA_IDS = [...LAY.sea.hung, ...LAY.sea.plinths].map((s) => s.kind);
const H = LAY.hall, W = LAY.walls, PO = LAY.podium, ST = LAY.steps, FL = LAY.floor;
const NEAR = 140; // m: built (and its records read) this close
const INNER_SEEN = 90; // m: the hall's insides drawn this close (museum 187 draws from a glider passing by: jehoon's phone, Dec 28)
// the treasures' cases (treasureList.js): two rows of six, down the west side between the fish wall and the sea's creatures
const TRE = { x: [-9.35, -8.15], z: LAY.relics.z, top: 1.86, glass: 0.72, w: 0.74 };
const RELIC_SCALE = 2.4; // the relics (small things) are shown larger than life, so they read from across the hall
const LOCAL_KEY = 'echo-museum-local';

/* ---------- where it stands: by the first meeting camp, on the levelest ground round it, facing the camp's fire ---------- */
let SITE;
export function museumSite() {
  if (SITE !== undefined) return SITE;
  SITE = null;
  const hub = meetingCamps()[0];
  if (!hub) return SITE;
  // (landmarks looked at while the camps were being found may have missed the camps' own mines: look again, so
  // every player puts the museum in the same place whenever they first ask)
  forgetLandmarks();
  let best = null;
  // round the camp, at a few distances and bearings, turned a few ways: the ground under it as level as can be, its
  // steps coming down to the ground (not standing out over a drop), facing the camp if it can
  for (const r of [56, 70, 86, 104, 122]) {
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, cx = hub.x + Math.sin(a) * r, cz = hub.z + Math.cos(a) * r;
      if (['mine', 'ruin', 'lookout'].some((kind) => sitesWithin(kind, cx, cz, kind === 'mine' ? 48 : 60).length)) continue;
      const toHub = Math.atan2(hub.x - cx, hub.z - cz);
      for (let f = -2; f <= 2; f++) {
        const face = toHub + f * Math.PI / 4;
        let lo = Infinity, hi = -Infinity, wet = false;
        for (let lz = PO.z0 - 1; lz <= ST.z0 && !wet; lz += 2.5) {
          for (let lx = PO.x0 - 1; lx <= PO.x1 + 1; lx += 2.5) {
            const p = toWorld({ x: cx, z: cz, face }, lx, lz), q = sample(p.x, p.z);
            if (q.h < 1.2 || q.riv) { wet = true; break; }
            lo = Math.min(lo, q.h); hi = Math.max(hi, q.h);
          }
        }
        if (wet) continue;
        let foot = Infinity, footHi = -Infinity;
        for (let lx = ST.x0; lx <= ST.x1; lx += 2) for (const lz of [ST.z0 + 0.5, ST.z1 - 0.5, ST.z1 + 0.3, ST.z1 + 2.5]) {
          const p = toWorld({ x: cx, z: cz, face }, lx, lz), q = sample(p.x, p.z);
          if (q.h < 1.2 || q.riv) wet = true;
          if (lz > ST.z1) foot = Math.min(foot, q.h);
          footHi = Math.max(footHi, q.h);
        }
        if (wet) continue;
        const floorY = Math.max(hi, footHi - 0.3) + 0.3, base = floorY - FL;
        // (a podium standing high over the ground, steps out over a drop, or the ground up over the steps: all count against)
        const score = (floorY - lo) * 0.7 + Math.max(0, base - foot) * 3 + Math.max(0, footHi - base - 0.35) * 3 + Math.abs(f) * 0.6 + r * 0.01;
        if (!best || score < best.score) best = { score, x: cx, z: cz, face, lo, hi: floorY - 0.3 };
      }
    }
  }
  if (!best) return SITE;
  const floorY = best.hi + 0.3; // (the floor over the highest ground under it: the land never shows through)
  SITE = { x: best.x, z: best.z, face: best.face, y: floorY - FL, floorY, hub: hub.id };
  return SITE;
}
function toWorld(s, lx, lz) {
  const c = Math.cos(s.face), n = Math.sin(s.face);
  return { x: s.x + c * lx + n * lz, z: s.z - n * lx + c * lz };
}
function toLocal(s, x, z) {
  const dx = x - s.x, dz = z - s.z, c = Math.cos(s.face), n = Math.sin(s.face);
  return { x: dx * c - dz * n, z: dx * n + dz * c };
}

/** where a traveller arrives: on the ground a few steps out from the foot of its steps, facing the door */
export function museumArrival() {
  const s = museumSite();
  if (!s) return null;
  const p = toWorld(s, 0, ST.z1 + 3);
  return { x: p.x, z: p.z, face: s.face + Math.PI };
}

/** the ground round the museum kept clear (no trees, rocks or grass on its steps or through its floor): for chunks.js */
export function museumClear(x, z) {
  const s = museumSite();
  if (!s || Math.abs(x - s.x) > 40 || Math.abs(z - s.z) > 40) return false;
  const p = toLocal(s, x, z);
  return p.x > PO.x0 - 4 && p.x < PO.x1 + 4 && p.z > PO.z0 - 4 && p.z < ST.z1 + 6;
}

/** the height one stands at on the museum's podium or its steps (world y), or null off them */
export function museumFloor(x, z) {
  const s = museumSite();
  if (!s || Math.abs(x - s.x) > 30 || Math.abs(z - s.z) > 30) return null;
  const p = toLocal(s, x, z);
  if (p.x > PO.x0 && p.x < PO.x1 && p.z > PO.z0 && p.z < PO.z1) return s.floorY;
  if (p.x > ST.x0 && p.x < ST.x1 && p.z >= PO.z1 && p.z < ST.z1) {
    const run = (ST.z1 - ST.z0) / ST.n, i = ST.n - 1 - Math.floor((p.z - ST.z0) / run);
    return Math.max(sample(x, z).h, s.y + FL / ST.n * (Math.max(0, i) + 1));
  }
  return null;
}
/** the roof's slabs over (x, z): [{ under, top }] (world y) */
export function museumRoofs(x, z) {
  const s = museumSite();
  if (!s || Math.abs(x - s.x) > 30 || Math.abs(z - s.z) > 30) return [];
  const p = toLocal(s, x, z), out = [], y = s.y, under = y + H.ceiling;
  const L0 = LAY.skylight, lx0 = L0.x0 - 0.45, lx1 = L0.x1 + 0.45, lz0 = L0.z0 - 0.45, lz1 = L0.z1 + 0.45;
  const inBox = (x0, x1, z0, z1) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1;
  if (inBox(W.x0 - 0.4, W.x1 + 0.4, W.z0 - 0.4, W.z1 + 0.4)) {
    const edge = Math.min(p.x - (W.x0 - 0.4), W.x1 + 0.4 - p.x, p.z - (W.z0 - 0.4), W.z1 + 0.4 - p.z);
    if (edge < 0.7) out.push({ under, top: y + W.top + 1.25 }); // the parapet round it
    else if (inBox(lx0, lx1, lz0, lz1)) out.push({ under, top: y + W.top + 1.9 }); // the lantern (on its glass eaves)
    else out.push({ under, top: y + W.top + 0.27 }); // the deck
  }
  // the portico's gable: its slopes, from the eaves up to the ridge
  const xa = LAY.columns.x[0] - 1.0, xb = LAY.columns.x[LAY.columns.x.length - 1] + 1.0, zf = LAY.columns.z + LAY.columns.r * 1.6 + 0.3;
  if (p.x > xa - 0.3 && p.x < xb + 0.3 && p.z > W.z1 - 3.4 && p.z < zf) {
    const half = (xb - xa) / 2 + 0.35, eave = y + W.top + 0.05, ridge = 2.4;
    out.push({ under: y + W.top - 1.3, top: eave + ridge * Math.max(0, 1 - Math.abs(p.x) / half) + 0.15 });
  }
  return out;
}

/** inside the hall (its walls round you)? */
export function inMuseum(x, z, s = museumSite()) {
  if (!s) return false;
  const p = toLocal(s, x, z);
  return p.x > H.x0 && p.x < H.x1 && p.z > H.z0 && p.z < H.z1 + 0.2;
}

/* ---------- the room's light: the hall is roofed (the sun's shadow covers it), so its surfaces light themselves a little ---------- */
const INDOOR = { value: 0.68 };
function litWithin(m, k = 1) {
  const c = m.clone();
  const u = { value: k };
  c.onBeforeCompile = (sh) => {
    sh.uniforms.uIn = INDOOR; sh.uniforms.uInK = u;
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uIn, uInK;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * uIn * uInK * vec3(1.0, 0.93, 0.82);'); // (warm, as a gallery's lamps)
  };
  c.customProgramCacheKey = () => 'museumLit';
  return c;
}
function lightUp(root, k = 1) {
  const done = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const sw = (m) => { if (!done.has(m)) done.set(m, litWithin(m, k)); return done.get(m); };
    o.material = Array.isArray(o.material) ? o.material.map(sw) : sw(o.material);
  });
}

/* ---------- small brass labels and the letters' paper: text drawn on canvases ---------- */
function label(lines, w = 512, h = 128, { bg = '#b8923f', ink = '#2a1d0c', font = 'bold 40px sans-serif', small = '28px sans-serif' } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  if (g.fillRect) {
    const grd = g.createLinearGradient ? g.createLinearGradient(0, 0, 0, h) : null;
    if (grd && grd.addColorStop) { grd.addColorStop(0, '#d8b45a'); grd.addColorStop(1, bg); g.fillStyle = grd; } else g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = font; g.fillText(lines[0] || '', w / 2, h * (lines[1] ? 0.36 : 0.5), w - 24);
    if (lines[1]) { g.font = small; g.fillText(lines[1], w / 2, h * 0.74, w - 24); }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function letterPaper(l, tt) {
  const w = 512, h = 666, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  if (g.fillRect) {
    g.fillStyle = '#efe4c8'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(120,90,50,0.08)'; for (let i = 0; i < 14; i++) g.fillRect(0, 70 + i * 40, w, 1);
    g.fillStyle = '#3a2a1a'; g.textAlign = 'left'; g.textBaseline = 'top';
    g.font = 'italic 30px serif'; g.fillText(tt('From {name}', { name: l.from }), 36, 32, w - 72);
    g.font = '28px serif';
    // the note, wrapped
    const words = String(l.note).split(/(\s+)/); let line = '', y = 96;
    const flush = () => { g.fillText(line.trim(), 36, y, w - 72); y += 40; line = ''; };
    for (const wd of words) {
      if (g.measureText && g.measureText(line + wd).width > w - 72) flush();
      if (y > h - 120) break;
      // long words with no spaces (Korean runs): break them by width too
      if (g.measureText && g.measureText(wd).width > w - 72) { for (const ch of wd) { if (g.measureText(line + ch).width > w - 72) flush(); line += ch; } } else line += wd;
    }
    if (line && y <= h - 120) flush();
    g.font = 'italic 24px serif'; g.fillStyle = '#6b5236'; g.textAlign = 'right';
    g.fillText(tt('Given by {name}', { name: l.name }), w - 36, h - 60, w - 72);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/**
 * opts: { scene, P, models (glb.js), seaModels, progress, db: worlddb-like | null, name () → your name, tt,
 *         canGive () → may this player write (signed in), onChange () }
 */
export function createMuseum({ scene, P, models = null, treasureModels = null, seaModels, progress, db, name, tt, canGive = () => true, onChange = () => {} }) {
  const group = new THREE.Group(); group.visible = false; scene.add(group); group.name ||= 'museum'; // (?perf names it)
  if (!models) models = createModels(MUSEUM_FILES);
  let fetching = false;
  let built = false, building = null, loadAt = -1e9, loading = false;
  const outdoor = new Set(); // (the sign at the foot of the steps: seen from outside)
  const records = new Map(); // key → { key, kind, size, name, at, mine }
  let letters = []; // [{ id, from, note, name, at, mine }]
  const shown = { fish: new Map(), sea: new Map(), relic: new Map(), letters: [] };
  const anchors = []; // [{ x, z (world), key, what () → [title, line] }]: walk close to read one
  let near = null, told = '', wasIn = false, waitSea = false, waitRelics = false, waitTre = false, waitFish = false, seaShown = false, seaCheck = 0;

  /* ----- the local stand-in for the db (testing, offline) ----- */
  const local = {
    read() { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null') || { records: [], letters: [] }; } catch { return { records: [], letters: [] }; } },
    write(v) { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(v)); } catch { /* not kept */ } },
  };
  const store = db || {
    async loadMuseum() { return local.read(); },
    async giveToMuseum(key, size, nm) {
      const v = local.read(), r = v.records.find((q) => q.key === key);
      if (r && (key.startsWith('relic:') || size <= r.size)) return { ok: false, name: r.name, size: r.size };
      const row = { key, kind: key.split(':')[0], size, name: nm, at: Date.now(), mine: true };
      v.records = v.records.filter((q) => q.key !== key).concat(row); local.write(v); return { ok: true };
    },
    async giveLetter(l, nm) { const v = local.read(); v.letters.unshift({ id: Date.now(), from: l.from, note: l.note, name: nm, at: Date.now(), mine: true }); v.letters.length = Math.min(v.letters.length, 8); local.write(v); return { ok: true }; },
  };

  async function reload() {
    if (loading) return;
    loading = true; loadAt = performance.now();
    try {
      const got = await store.loadMuseum();
      if (got) {
        records.clear(); for (const r of got.records || []) records.set(r.key, r);
        letters = (got.letters || []).slice(0, LAY.letters.x.length);
        if (built) dress();
      }
    } finally { loading = false; }
  }

  /* ----- the building and its fittings ----- */
  function build(s) {
    const m = models.make('museum', { raw: true });
    if (!m) return false;
    building = m;
    const litCache = new Map();
    m.traverse((o) => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      // (the lantern's glass lets the sun in; the hall's own surfaces, and the sky seen through the skylight, light themselves)
      if (mats.some((q) => /glass/.test(q.name))) o.castShadow = false;
      // (and the pale stone outside a little too: limestone stays light in the shade)
      const lit = (q, k) => litCache.get(q.uuid + k) || litCache.set(q.uuid + k, litWithin(q, k)).get(q.uuid + k); // (one lit copy for each material, shared by every part that wears it: so they can be drawn together, mergeStill.js)
      const sw = (q) => (/_in(_vc)?$/.test(q.name) ? lit(q, 1) : /glass_in/.test(q.name) ? lit(q, 1.6) : /^(ashlar|lime)_vc$/.test(q.name) ? lit(q, 0.32) : q);
      o.material = Array.isArray(o.material) ? o.material.map(sw) : sw(o.material);
    });
    group.add(m);
    group.position.set(s.x, s.y, s.z); group.rotation.y = s.face;
    mergeStill(m); // (the hall itself, some hundred and fifty parts: one draw for each kind of surface)
    // the sign at the foot of the steps
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshLambertMaterial({ map: label([tt('Museum'), tt('Fish · sea creatures · relics · letters')], 1024, 256, { font: 'bold 120px serif', small: '52px serif', bg: '#2d3a33', ink: '#e9dcb4' }) }));
    sign.position.set(ST.x1 + 2.2, 1.1, ST.z1 + 0.6); sign.rotation.y = -0.35; group.add(sign); outdoor.add(sign);
    const post = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.85, 0.12), new THREE.MeshLambertMaterial({ color: 0x5a3a24 }));
    post.position.copy(sign.position); post.position.y -= 0.02; post.rotation.y = sign.rotation.y; post.translateZ(-0.07); group.add(post); outdoor.add(post);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 0.12), post.material);
    for (const dx of [-1.1, 1.1]) { const q = leg.clone(); q.position.copy(post.position); q.rotation.y = post.rotation.y; q.translateX(dx); q.position.y = 0.4; group.add(q); outdoor.add(q); }
    // glass hoods over the relic cases
    const glassMat = new THREE.MeshLambertMaterial({ color: 0xcfe3ea, transparent: true, opacity: 0.16, depthWrite: false, emissive: 0x22313a });
    const R = LAY.relics;
    for (const x of R.x) for (const z of R.z) {
      const gl = new THREE.Mesh(new THREE.BoxGeometry(R.w - 0.03, R.glass - 0.02, R.w - 0.03), glassMat);
      gl.position.set(x, R.top + R.glass / 2, z); gl.renderOrder = 2; group.add(gl);
    }
    // the treasures' stands: dark green lacquer on a brass foot, a cushion, a hood of glass
    const stand = new THREE.MeshLambertMaterial({ color: 0x33483f }), brass = new THREE.MeshLambertMaterial({ color: 0xb8923f }), velvet = new THREE.MeshLambertMaterial({ color: 0x7c3040 });
    const cases = new THREE.Group(), boxAt = (w, h, x, y, z, m) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), m); q.position.set(x, y, z); cases.add(q); return q; };
    for (const x of TRE.x) for (const z of TRE.z) {
      boxAt(TRE.w + 0.08, 0.1, x, FL + 0.05, z, brass); boxAt(TRE.w - 0.06, TRE.top - FL - 0.16, x, (TRE.top + FL) / 2 - 0.01, z, stand); boxAt(TRE.w + 0.02, 0.07, x, TRE.top - 0.035, z, stand);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 0.05, 28), velvet); c.position.set(x, TRE.top + 0.025, z); cases.add(c);
    }
    lightUp(cases); group.add(cases);
    for (const x of TRE.x) for (const z of TRE.z) { const gl = new THREE.Mesh(new THREE.BoxGeometry(TRE.w - 0.03, TRE.glass, TRE.w - 0.03), glassMat); gl.position.set(x, TRE.top + TRE.glass / 2, z); gl.renderOrder = 2; group.add(gl); }
    built = true;
    dress();
    return true;
  }

  const DARK = new THREE.MeshLambertMaterial({ color: 0x1b1712 });
  function clearOf(map) { for (const o of map.values()) group.remove(o); map.clear(); }
  /** put the exhibits up as the records say (again whenever they change) */
  function dress() {
    if (!built) return;
    clearOf(shown.fish); clearOf(shown.sea); clearOf(shown.relic);
    for (const o of shown.letters) group.remove(o); shown.letters = [];
    anchors.length = 0;
    const s = museumSite();
    const at = (lx, lz) => toWorld(s, lx, lz);
    // the fish wall
    if (!waitFish && !fishMade('minnow')) { waitFish = true; whenFish(() => dress()); }
    FISH_IDS.forEach((id, i) => {
      const z = LAY.fish.z[i]; if (z === undefined) return;
      const sp = FISH[id], rec = records.get('fish:' + id), g = new THREE.Group();
      const fish = fishMeshOf(id);
      const L = rec ? Math.min(1.05, Math.max(0.3, rec.size / 100 * 1.0)) : Math.min(0.8, Math.max(0.3, sp.cm[1] / 100 * 0.8));
      const st = sp.stretch || [1, 1, 1], k = L / st[2];
      fish.scale.set(k * st[0], k * st[1], k * st[2]);
      if (!rec) fish.material = DARK; // (none brought yet: its shape in the dark)
      fish.rotation.y = 0; fish.castShadow = false;
      g.add(fish);
      g.position.set(LAY.fish.x + 0.14, LAY.fish.y + 0.02, z);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.11), new THREE.MeshLambertMaterial({ map: label([tt(sp.label), rec ? `${rec.size} cm · ${rec.name}` : tt('Not yet given')]) }));
      plate.position.set(H.x0 + 0.056 - (LAY.fish.x + 0.14), -0.58, 0); plate.rotation.y = Math.PI / 2; // (on the brass plate under the plaque)
      g.add(plate);
      lightUp(g);
      group.add(g); shown.fish.set(id, g);
      const p = at(LAY.fish.x + 1.2, z);
      anchors.push({ ...p, key: 'fish:' + id, what: () => [tt(sp.label), rec ? tt('{cm} cm · caught by {name}', { cm: rec.size, name: rec.name }) : tt('No one has brought one yet')] });
    });
    // the sea's creatures
    const SEA = [...LAY.sea.hung.map((h) => ({ ...h, hung: true })), ...LAY.sea.plinths.map((p) => ({ ...p, y: FL + LAY.sea.plinth.h + 0.06 }))];
    if (seaModels && !seaModels.ready && !waitSea) { waitSea = true; seaModels.want(); seaModels.whenReady(() => dress()); }
    for (const e of SEA) {
      const sp = SEA_SPECIES[e.kind], rec = records.get('sea:' + e.kind), g = new THREE.Group();
      const b = seaModels && seaModels.get(sp.model);
      if (b) {
        seaShown = true;
        const len = rec ? Math.min(e.len * 1.25, Math.max(e.len * 0.6, rec.size)) : e.len;
        for (const part of b.parts) { const mesh = new THREE.Mesh(part.geometry, part.material); mesh.castShadow = false; g.add(mesh); }
        g.scale.setScalar(len);
        if (!e.hung) g.position.y = -(b.box.min.y * len); // (stood on its plinth)
      }
      const holder = new THREE.Group(); holder.add(g);
      holder.position.set(e.x, e.y, e.z); holder.rotation.y = e.yaw || 0.6;
      lightUp(holder, 1.1);
      group.add(holder); shown.sea.set(e.kind, holder);
      if (!e.hung) {
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.09), new THREE.MeshLambertMaterial({ map: label([tt(sp.name), rec ? `${rec.size.toFixed(2)} m · ${rec.name}` : tt('Not yet given')]) }));
        plate.position.set(e.x, FL + 0.4, e.z + LAY.sea.plinth.w / 2 + 0.013); lightUp(plate); group.add(plate); shown.sea.set(e.kind + ':plate', plate);
      }
      const p = at(e.x, e.z);
      anchors.push({ ...p, key: 'sea:' + e.kind, r: e.hung ? 2.4 : 1.6, what: () => [tt(sp.name), rec ? tt('{m} m · brought by {name}', { m: rec.size.toFixed(2), name: rec.name }) : tt('No one has brought one yet')] });
    }
    // the relics
    const R = LAY.relics;
    RELIC_IDS.forEach((id, i) => {
      const x = R.x[i % 2], z = R.z[Math.floor(i / 2)], rel = RELICS[id], rec = records.get('relic:' + id);
      const g = new THREE.Group();
      if (rec) {
        const m = models.make('relics', { pick: rel.model, raw: false, fit: 'y', size: Math.min(rel.h * RELIC_SCALE, R.glass * 0.82) }); // (inside its glass)
        if (m) { m.rotation.y = (i % 2 ? -1 : 1) * 0.5; g.add(m); } else models.has('relics');
      }
      g.position.set(x, R.top + 0.012, z);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.075), new THREE.MeshLambertMaterial({ map: label([tt(rel.name), rec ? rec.name : tt('Not yet given')]) }));
      plate.position.set(0, (FL + R.top) / 2 + 0.25 - (R.top + 0.012), R.w / 2 + 0.013); g.add(plate);
      lightUp(g, 1.1);
      group.add(g); shown.relic.set(id, g);
      const p = at(x, z);
      anchors.push({ ...p, key: 'relic:' + id, r: 1.3, what: () => [tt(rel.name), rec ? tt('Given by {name} · {what}', { name: rec.name, what: tt(rel.blurb) }) : tt('Still in some ruin somewhere')] });
    });
    if (RELIC_IDS.some((id) => records.has('relic:' + id)) && !models.has('relics') && !waitRelics) { waitRelics = true; models.whenReady(() => dress()); }
    // the treasures the Book of the Listeners leads to: whoever brings one first gives it; till then a dark little shape
    TREASURE_IDS.forEach((id, i) => {
      const x = TRE.x[i % 2], z = TRE.z[Math.floor(i / 2)], T = TREASURES[id], rec = records.get('relic:' + id), g = new THREE.Group(), side = i % 2 ? 1 : -1;
      const m = treasureModels && treasureModels.make('treasures', { pick: 'tre_' + id, raw: true });
      if (m) { m.scale.setScalar(0.52); m.position.y = 0.05; m.rotation.y = side * Math.PI / 2; if (!rec) m.traverse((o) => { if (o.isMesh) o.material = DARK; }); g.add(m); }
      g.position.set(x, TRE.top, z);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.115), new THREE.MeshLambertMaterial({ map: label([tt(T.name), rec ? rec.name : tt('Not yet given')]) }));
      plate.position.set(side * (TRE.w / 2 - 0.025), -0.3, 0); plate.rotation.y = side * Math.PI / 2; g.add(plate); // (facing the way one walks past)
      lightUp(g, 1.1);
      group.add(g); shown.relic.set(id, g);
      anchors.push({ ...at(x + side * 0.5, z), key: 'relic:' + id, r: 1.1, what: () => [tt(T.name), rec ? tt('Given by {name} · {what}', { name: rec.name, what: tt(T.blurb) }) : tt('Still hidden somewhere · the riddles in the ruins know')] });
    });
    if (treasureModels && !treasureModels.has('treasures') && !waitTre) { waitTre = true; if (treasureModels.start) treasureModels.start(); treasureModels.whenReady(() => dress()); }
    // the letters
    const Lt = LAY.letters;
    letters.forEach((l, i) => {
      if (i >= Lt.x.length) return;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(Lt.w - 0.06, Lt.h - 0.06), new THREE.MeshLambertMaterial({ map: letterPaper(l, tt) }));
      m.position.set(Lt.x[i], Lt.y, H.z0 + 0.05); lightUp(m, 0.9); // (in its frame, on the felt)
      group.add(m); shown.letters.push(m);
      const p = at(Lt.x[i], Lt.z + 1.3);
      anchors.push({ ...p, key: 'letter:' + i, r: 1.2, letter: l, what: () => [tt('From {name}', { name: l.from }), tt('Read the whole letter with the button below')] }); // (its words: in the letter window, not a toast)
    });
  }

  /* ----- solid: the podium's edge, the walls, the columns and the fittings, as circles ----- */
  let solids = [];
  function makeSolids(s) {
    // (the walls and columns stop under the roof's deck: up there you walk over them)
    const out = [], top = s.floorY, wallTop = s.y + W.top - 0.1, colTop = s.y + W.top - 1.3;
    const put = (lx, lz, r, t) => { const p = toWorld(s, lx, lz); out.push({ x: p.x, z: p.z, r, top: t }); };
    const line = (x0, z0, x1, z1, r, t, skip = () => false) => {
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (r * 1.2)));
      for (let i = 0; i <= n; i++) { const lx = x0 + (x1 - x0) * i / n, lz = z0 + (z1 - z0) * i / n; if (!skip(lx, lz)) put(lx, lz, r, t); }
    };
    // the podium's edge (a step up you can't take; the steps the way up)
    line(PO.x0 + 0.4, PO.z0 + 0.4, PO.x1 - 0.4, PO.z0 + 0.4, 0.45, top);
    line(PO.x0 + 0.4, PO.z0 + 0.4, PO.x0 + 0.4, PO.z1 - 0.4, 0.45, top);
    line(PO.x1 - 0.4, PO.z0 + 0.4, PO.x1 - 0.4, PO.z1 - 0.4, 0.45, top);
    line(PO.x0 + 0.4, PO.z1 - 0.4, PO.x1 - 0.4, PO.z1 - 0.4, 0.45, top, (lx) => lx > ST.x0 - 0.2 && lx < ST.x1 + 0.2);
    for (const sx of [ST.x0 - 0.45, ST.x1 + 0.45]) line(sx, PO.z1, sx, ST.z1, 0.45, top + 0.6); // (the steps' cheeks)
    // the walls (the door the way in)
    const t = 0.32, cz = (H.z1 + W.z1) / 2;
    line(W.x0 + t, cz, W.x1 - t, cz, t, wallTop, (lx) => lx > LAY.door.x0 + 0.1 && lx < LAY.door.x1 - 0.1);
    line(W.x0 + t, (W.z0 + H.z0) / 2, W.x1 - t, (W.z0 + H.z0) / 2, t, wallTop);
    line((W.x0 + H.x0) / 2, W.z0, (W.x0 + H.x0) / 2, W.z1, t, wallTop);
    line((W.x1 + H.x1) / 2, W.z0, (W.x1 + H.x1) / 2, W.z1, t, wallTop);
    for (const x of LAY.columns.x) put(x, LAY.columns.z, LAY.columns.r + 0.1, colTop);
    // the fittings
    for (const x of LAY.relics.x) for (const z of LAY.relics.z) put(x, z, LAY.relics.w / 2 + 0.06, s.y + LAY.relics.top + LAY.relics.glass);
    for (const x of TRE.x) for (const z of TRE.z) put(x, z, TRE.w / 2 + 0.06, s.y + TRE.top + TRE.glass);
    for (const p of LAY.sea.plinths) put(p.x, p.z, LAY.sea.plinth.w / 2 + 0.1, s.y + FL + LAY.sea.plinth.h);
    const D = LAY.desk; line(D.x - D.w / 2 + 0.35, D.z, D.x + D.w / 2 - 0.35, D.z, 0.42, s.y + FL + D.h);
    for (const b of LAY.benches) line(b.x - b.w / 2 + 0.3, b.z, b.x + b.w / 2 - 0.3, b.z, 0.32, s.y + FL + 0.47);
    return out;
  }

  /* ----- the desk: give what you have ----- */
  const sheet = document.createElement('div');
  sheet.id = 'museumSheet'; sheet.className = 'hud sheet'; sheet.setAttribute('role', 'dialog'); sheet.hidden = true;
  sheet.innerHTML = '<div class="sheet-grip" aria-hidden="true"></div><div class="bag-head"><h2 id="museumTitle"></h2><button class="close-x" id="museumClose">✕</button></div><p class="slots" id="museumNote"></p><div role="tabpanel"><ul class="rows" id="museumList"></ul></div>';
  if (document.body && document.body.appendChild) document.body.appendChild(sheet);
  const $ = (id) => sheet.querySelector ? sheet.querySelector('#' + id) : null;

  /* ----- a letter on the wall, read in full: a sheet of paper over the game (the button by the letter opens it) ----- */
  const paper = document.createElement('div');
  paper.id = 'museumLetter'; paper.hidden = true; paper.setAttribute('role', 'dialog'); paper.setAttribute('aria-modal', 'true'); paper.setAttribute('aria-labelledby', 'mlTitle');
  paper.innerHTML = '<div class="lt-paper"><small class="lt-k"></small><h2 id="mlTitle"></h2><p class="lt-note"></p><p class="lt-sign"></p><p class="lt-from"></p><button type="button" class="lt-close"></button></div>';
  if (document.body && document.body.appendChild) document.body.appendChild(paper);
  const pq = (s) => (paper.querySelector ? paper.querySelector(s) : null);
  let reading = null; // the letter in the window
  const closeLetter = () => {
    if (paper.hidden) return;
    reading = null;
    if (paper.classList) paper.classList.remove('on');
    setTimeout(() => { if (!reading) paper.hidden = true; }, 260);
    onChange();
  };
  if (pq('.lt-close') && pq('.lt-close').addEventListener) pq('.lt-close').addEventListener('click', (e) => { e.stopPropagation(); closeLetter(); });
  if (paper.addEventListener) paper.addEventListener('pointerdown', (e) => { if (e.target === paper) closeLetter(); });
  /** open the window on letter l ({ from, note, name, at }): all its words, who wrote it and who hung it */
  function readLetter(l) {
    if (!l || !pq('.lt-note')) return;
    reading = l;
    pq('.lt-k').textContent = tt('The museum\'s letter wall');
    pq('#mlTitle').textContent = l.from ? tt("{name}'s note", { name: l.from }) : tt("Someone's note");
    pq('.lt-note').textContent = String(l.note || '');
    pq('.lt-sign').textContent = l.from ? `— ${l.from}` : '';
    const when = l.at ? new Date(l.at).toLocaleDateString() : '';
    pq('.lt-from').textContent = l.name ? (when ? tt('Hung by {name} · {date}', { name: l.name, date: when }) : tt('Hung by {name}', { name: l.name })) : when;
    pq('.lt-close').textContent = tt('Close');
    paper.hidden = false; void paper.offsetWidth; if (paper.classList) paper.classList.add('on');
    onChange();
  }
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let busy = false;

  /** what you could give now: [{ key, kind, title, mine, there, can, size, letter? }] */
  function offers() {
    const out = [], codex = progress.state.codex || {}, sea = progress.sea || {}, rel = progress.relics || {};
    for (const id of FISH_IDS) {
      const c = codex[id]; if (!c || !c.best) continue;
      const r = records.get('fish:' + id), best = Math.min(c.best, FISH[id].cm[1]);
      out.push({ key: 'fish:' + id, kind: 'fish', title: tt(FISH[id].label), size: best, mine: tt('Your best: {cm} cm', { cm: best }),
        there: r ? tt('Record: {cm} cm · {name}', { cm: r.size, name: r.name }) : tt('No record yet'), can: !r || best > r.size });
    }
    for (const id of SEA_IDS) {
      const c = sea[id]; if (!c || !c.best) continue;
      const r = records.get('sea:' + id), best = Math.min(c.best, seaMost(id));
      out.push({ key: 'sea:' + id, kind: 'sea', title: tt(SEA_SPECIES[id].name), size: best, mine: tt('Your best: {m} m', { m: best.toFixed(2) }),
        there: r ? tt('Record: {m} m · {name}', { m: r.size.toFixed(2), name: r.name }) : tt('No record yet'), can: !r || best > r.size + 1e-6 });
    }
    for (const id of GIFT_IDS) { // (relics, and treasures)
      if (!rel[id]) continue;
      const r = records.get('relic:' + id);
      out.push({ key: 'relic:' + id, kind: 'relic', title: tt(GIFTS[id].name), size: 0, mine: tt('You have {n}', { n: rel[id] }),
        there: r ? tt('On show · given by {name}', { name: r.name }) : tt('The museum hasn\'t got one'), can: !r });
    }
    const given = new Set(progress.given || []);
    for (const l of (progress.letters || []).slice(0, 12)) {
      if (!l || !l.note || !l.from) continue;
      const key = 'letter:' + (l.at || 0);
      out.push({ key, kind: 'letter', title: tt('Letter from {name}', { name: l.from }), size: 0, letter: l,
        mine: l.note.length > 40 ? l.note.slice(0, 38) + '…' : l.note, there: given.has(key) ? tt('Hung on the wall') : tt('Hang it on the letter wall'), can: !given.has(key) });
    }
    return out;
  }
  function render() {
    $('museumTitle').textContent = tt('Give to the museum');
    const list = offers();
    $('museumNote').textContent = !canGive() ? tt('Sign in to give to the museum: what you give carries your name') : list.length ? tt('Bigger than the record, or something it hasn\'t got: it goes on show with your name') : tt('Catch fish, dress sea creatures, open ruins\' altars or keep a bottle\'s letter, then come back');
    $('museumList').innerHTML = list.map((o, i) => `<li><span class="ico">${ICON[o.kind]}</span><span class="txt"><b>${esc(o.title)}</b><small>${esc(o.mine)}<br><em>${esc(o.there)}</em></small></span><span class="num"><button class="use" data-i="${i}"${o.can && canGive() && !busy ? '' : ' disabled'}>${esc(tt(o.kind === 'letter' ? 'Hang it' : 'Give'))}</button></span></li>`).join('');
    sheet._offers = list;
  }
  const ICON = {
    fish: '<svg viewBox="0 0 42 42"><path d="M6 21c6-8 18-9 26 0-8 9-20 8-26 0z" fill="#d8b45a"/><path d="M32 21l6-6v12z" fill="#b8923f"/><circle cx="13" cy="19" r="1.6" fill="#2a1d0c"/></svg>',
    sea: '<svg viewBox="0 0 42 42"><path d="M5 22c8-6 22-6 30 0-8 5-22 5-30 0z" fill="#7aa0b0"/><path d="M18 16l4-6 2 7z" fill="#5d8494"/><path d="M35 22l5-5v10z" fill="#5d8494"/></svg>',
    relic: '<svg viewBox="0 0 42 42"><path d="M15 8h12l-2 4c5 3 7 9 5 16l-2 6H14l-2-6c-2-7 0-13 5-16z" fill="#b9643a"/><path d="M12 22h18v4H12z" fill="#26201c"/></svg>',
    letter: '<svg viewBox="0 0 42 42"><rect x="9" y="7" width="24" height="29" rx="2" fill="#efe4c8"/><path d="M13 14h16M13 19h16M13 24h11" stroke="#6b5236" stroke-width="1.6"/></svg>',
  };
  async function give(o) {
    if (!o || !o.can || busy || !canGive()) return;
    busy = true; render();
    try {
      const who = name();
      if (o.kind === 'letter') {
        const r = await store.giveLetter(o.letter, who);
        if (r.ok) { progress.noteGiven(o.key); progress.toast('Museum', tt('Your letter hangs on the wall'), tt('From {name}', { name: o.letter.from })); }
        else progress.toast('Museum', tt('Couldn\'t hang it'), tt('Try again in a while'));
      } else {
        if (o.kind === 'relic' && !(progress.relics || {})[o.key.slice(6)]) return;
        const r = await store.giveToMuseum(o.key, o.size, who);
        if (r.ok) {
          if (o.kind === 'relic') progress.takeRelic(o.key.slice(6));
          progress.noteGiven(o.key);
          progress.gain && progress.gain(o.kind === 'relic' ? 60 : 30);
          progress.toast('Museum', o.kind === 'relic' ? tt('{what} is on show', { what: o.title }) : tt('A new record: {what}', { what: o.title }), tt('With your name on it') + ` · +${o.kind === 'relic' ? 60 : 30} XP`);
        } else progress.toast('Museum', r.name ? (o.kind === 'relic' ? tt('{name} gave one first', { name: r.name }) : tt('{name}\'s is bigger', { name: r.name })) : tt('Couldn\'t give it'), r.name ? tt('The museum keeps the first and the biggest') : tt('Try again in a while'));
      }
      await reload();
    } finally { busy = false; if (!sheet.hidden) render(); onChange(); }
  }
  if (sheet.addEventListener) {
    sheet.addEventListener('click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('button') : null; if (!b) return;
      if (b.id === 'museumClose') { close(); return; }
      if (b.dataset.i !== undefined) give(sheet._offers[+b.dataset.i]);
    });
  }
  function open() { render(); sheet.hidden = false; reload().then(() => { if (!sheet.hidden) render(); }); }
  function close() { sheet.hidden = true; }

  const deskAt = () => { const s = museumSite(); return s && toWorld(s, LAY.desk.x, LAY.desk.z + LAY.desk.d / 2 + 0.9); };

  return {
    get site() { return museumSite(); },
    get built() { return built; },
    get records() { return records; },
    get letters() { return letters; },
    get open() { return !sheet.hidden; },
    openDesk: open, close, reload, offers, give,
    /** standing by a letter on the wall: that letter ({ from, note, name, at }), or null */
    get nearLetter() { return near && near.letter ? near.letter : null; },
    /** the letter window: open on the letter you stand by (or the one given), shut, or is it up */
    readLetter: (l) => readLetter(l || (near && near.letter)),
    closeLetter,
    get reading() { return !paper.hidden; },
    /** standing by the desk: the button gives */
    get atDesk() {
      const d = deskAt(); return !!d && built && Math.hypot(P.x - d.x, P.z - d.z) < 1.7 && Math.abs(P.y - museumSite().floorY) < 1.2;
    },
    /** in the museum (its hall, its porch or its steps), on its floor: the give button shows, wherever you stand */
    get here() {
      const s = museumSite(); if (!s || !built || Math.abs(P.x - s.x) > 30 || Math.abs(P.z - s.z) > 30) return false;
      const f = museumFloor(P.x, P.z); return f !== null && Math.abs(P.y - f) < 1.2;
    },
    /** how many things you could give now (bigger fish, a relic it hasn't got, a letter not yet hung) */
    get giveCount() { return canGive() ? offers().filter((o) => o.can).length : 0; },
    colliders() {
      const s = museumSite();
      if (!s || Math.hypot(P.x - s.x, P.z - s.z) > 45) return [];
      if (!solids.length) solids = makeSolids(s);
      return solids;
    },
    floorAt: museumFloor,
    /** the roof, as slabs to stand on (physics.js setRoofs): the deck, its parapet, the lantern, the portico's gable.
     *  There is no way up built in (a glider, a grapple, a climb): whoever gets there stands */
    roofsAt(x, z) { return museumRoofs(x, z); },
    /** the hall's ceiling over (x, z) (world y), or Infinity: a jump stops under it */
    ceilingAt(x, z) { const s = museumSite(); return s && inMuseum(x, z, s) ? s.y + H.ceiling - 0.05 : Infinity; },
    /** the camera, standing in the hall, stays under its ceiling */
    roomCeil(x, z) { const s = museumSite(); return s && inMuseum(x, z, s) && P.y < s.y + H.ceiling ? s.y + H.ceiling - 0.45 : Infinity; },
    /** how far back the camera may stand: inside, short of the walls; outside, short of them too */
    cameraMax(px, pz, ox, oz) {
      const s = museumSite();
      if (!s || Math.abs(px - s.x) > 50 || Math.abs(pz - s.z) > 50) return Infinity;
      const p = toLocal(s, px, pz), c = Math.cos(s.face), n = Math.sin(s.face);
      const dx = ox * c - oz * n, dz = ox * n + oz * c; // the camera's way back, in the hall's frame
      const inside = inMuseum(px, pz, s);
      if (inside && P.y > s.y + H.ceiling) return Infinity; // (up on the roof: the open sky round you)
      if (inside) { // out to the first wall
        let t = Infinity;
        if (dx > 1e-4) t = Math.min(t, (H.x1 - 0.35 - p.x) / dx); else if (dx < -1e-4) t = Math.min(t, (H.x0 + 0.35 - p.x) / dx);
        if (dz > 1e-4) t = Math.min(t, (H.z1 - 0.35 - p.z) / dz); else if (dz < -1e-4) t = Math.min(t, (H.z0 + 0.35 - p.z) / dz);
        return Math.max(1.2, t);
      }
      // outside: if the way back runs into the walls' box, stop short of it
      const x0 = W.x0 - 0.3, x1 = W.x1 + 0.3, z0 = W.z0 - 0.3, z1 = W.z1 + 0.3;
      let tn = -Infinity, tf = Infinity;
      for (const [o, d, a, b] of [[p.x, dx, x0, x1], [p.z, dz, z0, z1]]) {
        if (Math.abs(d) < 1e-6) { if (o < a || o > b) return Infinity; continue; }
        let t1 = (a - o) / d, t2 = (b - o) / d; if (t1 > t2) [t1, t2] = [t2, t1];
        tn = Math.max(tn, t1); tf = Math.min(tf, t2);
      }
      return tf >= tn && tn > 0 ? Math.max(1.2, tn - 0.2) : Infinity;
    },
    /** P is inside the hall (under its ceiling: up on the roof is outside) */
    get inside() { const m = museumSite(); return !!m && inMuseum(P.x, P.z, m) && P.y < m.y + H.ceiling; },
    update(dt) {
      const s = museumSite();
      if (!s) return;
      const d = Math.hypot(P.x - s.x, P.z - s.z);
      if (d < NEAR * 2 && !fetching && models.start) { fetching = true; models.start(); } // (on the way: start fetching)
      if (d < NEAR) {
        if (!built && !build(s)) models.has('museum');
        if (performance.now() - loadAt > 90e3) reload();
      }
      group.visible = built && d < NEAR + 60;
      // what stands inside the hall (the fish wall, the sea's creatures, relics, letters, the cases) can't be told apart
      // through its windows from further off than this: left out till you come closer, the hall itself always there
      if (built) { const inner = d < INNER_SEEN; for (const o of group.children) if (o !== building && !outdoor.has(o)) o.visible = inner; }
      if (!paper.hidden && d > 40) closeLetter(); // (gone from the museum: put the letter away)
      // (the sea's models came in after the hall was dressed: hang them now)
      if (built && !seaShown && seaModels && (seaCheck += dt) > 2) { seaCheck = 0; seaModels.want(); if (seaModels.has(SEA_SPECIES.shark.model)) dress(); }
      // walk close to an exhibit: what it is and whose
      near = null;
      if (built && d < 30) {
        let bd = Infinity;
        for (const a of anchors) { const q = Math.hypot(P.x - a.x, P.z - a.z); if (q < (a.r || 1.5) && q < bd) { bd = q; near = a; } }
      }
      const inNow = built && inMuseum(P.x, P.z, s) && P.y < s.y + H.ceiling;
      if (inNow && !wasIn) {
        const k = canGive() ? offers().filter((o) => o.can).length : 0;
        progress.toast('Museum', tt('Welcome to the museum'), k ? tt('You have {n} things to give · the button below', { n: k }) : tt('Bring fish, sea creatures, relics or letters to give'));
      }
      wasIn = inNow;
      if (near && told !== near.key) { told = near.key; const [t, x] = near.what(); progress.toast('Museum', t, x); }
      if (!near) told = '';
    },
  };
}
