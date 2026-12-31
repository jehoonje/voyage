// Wild animals, all of them in the hunting grounds (zones.js) and never outside one: deer, hares and boar grazing,
// wolves in packs and bears — who come for you. Each keeps to its own ground: at the edge it turns along it. The bodies
// are sculpted by tools/animals (→ assets/models/animals.glb: three levels of detail each), their hair is grown on them
// by animalCoat.js, and how they move — feet that stay where they are put, gaits that go by the speed, the bite, the
// fall — is animalRig.js. What they decide to do is here.
//
// Where they are comes from the land (the same for everyone): on a 90 m grid round the player, a cell inside a
// hunting ground may hold a herd or a pack, by its ground. Herds come in out of sight as you
// near them and go when you are far; one you have hunted stays gone for a while. They are your own: other players
// have animals of their own in the same places.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { compileFor } from './warm.js';
import { COATS, coatGeometry, coatMaterial, ownStretch, stretchFor } from './animalCoat.js';
import { createRig } from './animalRig.js';
import { sample, biome } from './world.js';
import { hash2 } from './noise.js';
import { zoneAt } from './zones.js';

/* what each animal is like. hit: [bone, radius, where on the standing animal (y, z)] spheres for a shot (the head is the clean one) */
export const SPECIES = {
  deer: { name: 'Red deer', prey: true, hp: 1, walk: 1.3, run: 10.5, flee: 26, herd: [2, 4], wide: 0.2,
    hit: [['chest', 0.27, 0.98, 0.25], ['spine', 0.25, 0.99, -0.1], ['hips', 0.22, 0.98, -0.42], ['head', 0.13, 1.53, 0.8]],
    loot: { meat: 3, hide: 1, antler: 1 }, xp: 45 },
  rabbit: { name: 'Hare', prey: true, hp: 1, walk: 0.7, run: 8, flee: 11, herd: [1, 3], wide: 0.07,
    hit: [['spine', 0.1, 0.15, -0.04], ['chest', 0.08, 0.15, 0.06], ['head', 0.06, 0.235, 0.17]], loot: { meat: 1 }, xp: 15 },
  boar: { name: 'Wild boar', prey: true, hp: 2, walk: 1.0, run: 7.5, flee: 18, herd: [2, 3], wide: 0.2,
    hit: [['chest', 0.3, 0.58, 0.2], ['spine', 0.27, 0.56, -0.08], ['hips', 0.22, 0.57, -0.36], ['head', 0.16, 0.54, 0.7]],
    loot: { meat: 3, hide: 1 }, xp: 55 },
  wolf: { name: 'Grey wolf', predator: true, hp: 1, walk: 1.5, run: 11, sight: 28, bite: 10, reach: 1.8, cool: 1.7,
    herd: [2, 3], stalk: 5.5, wide: 0.14, hit: [['chest', 0.2, 0.68, 0.19], ['spine', 0.16, 0.69, -0.06], ['hips', 0.16, 0.69, -0.28], ['head', 0.11, 0.92, 0.62]],
    loot: { meat: 1, hide: 1 }, xp: 70 },
  bear: { name: 'Brown bear', predator: true, hp: 3, walk: 1.1, run: 8.5, sight: 28, bite: 34, reach: 2.4, cool: 1.8, stalk: 3,
    herd: [1, 1], wide: 0.34, hit: [['chest', 0.42, 0.84, 0.3], ['spine', 0.42, 0.8, -0.08], ['hips', 0.38, 0.8, -0.46], ['head', 0.2, 0.86, 0.92]],
    loot: { meat: 4, hide: 1 }, xp: 140 },
};
const KINDS = Object.keys(SPECIES);
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const SPAWN = 90, NEAR = 230, FAR = 320, MAX = touch ? 14 : 20, GONE_MS = 10 * 60 * 1000;
const SHADOW_M = touch ? 45 : 70; // only animals this close cast shadows (each one is drawn again into the shadow maps)
const POOL = 24; // bodies of each kind kept for reuse (all of them: their corners are shared, only the bones are their own)
const SIZE = 1.15; // every animal a little bigger than life: easier to see (and to hit) out in the grass
const LAMP_FEAR = 40; // m: a lit lantern sends wolves off this far (they won't come in while it burns)
const EDGE = 4; // m inside a hunting ground's edge: as far out as an animal goes

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

/** protos: testing aid — the file's animals by name, ready loaded */
export function createAnimals(scene, { protos = null } = {}) {
  const proto = {}; // kind → { geo (every level, animalCoat.js), names, parents, places (its bones), inverses }
  const coming = [];  // loaded, their coats still to be grown: one kind a frame
  let coat = null;
  const SPHERE = { deer: [1.15, 1.75], wolf: [0.62, 1.15], bear: [0.85, 1.75], boar: [0.55, 1.1], rabbit: [0.2, 0.5] }; // [height of its middle, reach round it]: for leaving it out when out of view

  /** a kind from the file: its bones, and one geometry of all its levels */
  function prepare(kind, root) {
    const levels = [0, 1, 2].map((l) => { let g = null; root.traverse((m) => { if (m.isMesh && m.name === `${kind}_lod${l}`) g = m; }); return g; });
    const sk = levels[0].skeleton, names = sk.bones.map((b) => b.name.slice(kind.length + 1));
    const geo = coatGeometry(levels.map((m) => m.geometry), COATS[kind]);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, SPHERE[kind][0], 0), SPHERE[kind][1]);
    coat = coat || coatMaterial();
    proto[kind] = { geo, names, parents: sk.bones.map((b) => sk.bones.indexOf(b.parent)), places: sk.bones.map((b) => b.position.clone()), inverses: sk.boneInverses };
    // (each hit sphere: from its bone to where it sits on the standing animal)
    const at = (n) => { let y = 0, z = 0; for (let i = names.indexOf(n); i >= 0; i = proto[kind].parents[i]) { y += proto[kind].places[i].y; z += proto[kind].places[i].z; } return [y, z]; };
    proto[kind].hit = SPECIES[kind].hit.map(([bone, r, y, z]) => { const [by, bz] = at(bone); return { bone, r, y: y - by, z: z - bz }; });
  }
  let ready = false;
  if (protos) { for (const k in protos) prepare(k, protos[k]); ready = true; }
  else new GLTFLoader().load('assets/models/animals.glb', (gltf) => { for (const kind of KINDS) { const o = gltf.scene.getObjectByName(kind); if (o) coming.push([kind, o]); } });

  const animals = [];
  const groups = new Map(); // cell key → { members, pending }
  const gone = new Map();   // cell key → time it may come back (hunted)
  const pending = [];       // herd members still to be made, one a frame: { kind, x, z, hdg, key, zone }
  const pool = {};          // kind → bodies let go of, kept to come back as the next one (no new copy, no hitch)
  let scanT = 0, alarmAt = null, warmed = false;

  /* ---------- making one ---------- */
  /** a body of this kind: from the pool, or a fresh copy of the loaded one */
  function body(kind) {
    const kept = pool[kind] && pool[kind].pop();
    if (kept) return kept;
    const p = proto[kind], bones = {}, list = p.names.map((n, i) => { const b = new THREE.Bone(); b.name = n; b.position.copy(p.places[i]); return (bones[n] = b); });
    list.forEach((b, i) => { if (p.parents[i] >= 0) list[p.parents[i]].add(b); });
    // (the bones live in the animal's own space, out of the scene: the rig works out where each one is itself)
    const mesh = new THREE.SkinnedMesh(ownStretch(p.geo), coat); mesh.name = kind;
    mesh.bindMode = THREE.DetachedBindMode; mesh.bind(new THREE.Skeleton(list, p.inverses), new THREE.Matrix4());
    mesh.boundingSphere = p.geo.boundingSphere; mesh.castShadow = true; mesh.receiveShadow = true;
    // its shadow is cast by a plainer body (in a shadow map's texels the two are the same shape)
    let from = 0, count = 0; const g = mesh.geometry, R = g.drawRange;
    mesh.onBeforeShadow = () => { from = R.start; count = R.count; const l = g.userData.levels[mesh.userData.level ? 1 : 0]; R.start = l[0]; R.count = l[1]; };
    mesh.onAfterShadow = () => { R.start = from; R.count = count; };
    const holder = new THREE.Group(); holder.add(mesh); holder.rotation.order = 'YXZ';
    return { kind, holder, mesh, bones, rig: createRig(kind, bones) };
  }
  /* an animal in the tall grass is hard to see: a small marker rides over each one near you (over the grass and
     the leaves) — red over a wolf or a bear, throbbing while it comes for you; white over the deer, boar and hares */
  const MARK_M = 75;
  const MARK_UP = { deer: 1.95, boar: 1.25, rabbit: 0.7, wolf: 1.35, bear: 2.0 }; // m above the ground, at scale 1
  const markTex = (fill) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d');
    c.beginPath(); c.moveTo(10, 14); c.lineTo(54, 14); c.lineTo(32, 52); c.closePath();
    c.lineJoin = 'round'; c.lineWidth = 7; c.strokeStyle = 'rgba(10,10,10,.85)'; c.stroke();
    c.fillStyle = fill; c.fill();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false });
  };
  const markMat = typeof document === 'undefined' ? null : { predator: markTex('#ff4a2e'), prey: markTex('#ffffff') };
  function markOf(a) {
    if (!markMat) return null;
    if (!a.mark) { a.mark = new THREE.Sprite(markMat[a.sp.predator ? 'predator' : 'prey'].clone()); a.mark.renderOrder = 20; }
    return a.mark;
  }
  function make(kind, x, z, hdg, groupKey, zone) {
    const sp = SPECIES[kind];
    const { holder, mesh, bones, rig, mark } = body(kind);
    rig.reset(); mesh.castShadow = true;
    const scale = SIZE * (kind === 'deer' ? 0.92 + hash2(x | 0, z | 0) * 0.16 : kind === 'bear' ? 0.9 + hash2(x | 0, z | 0) * 0.2 : 0.95 + hash2(x | 0, z | 0) * 0.1);
    holder.scale.setScalar(scale);
    holder.position.set(x, sample(x, z).h, z); holder.rotation.set(0, hdg, 0);
    scene.add(holder);
    const a = {
      kind, sp, holder, mesh, bones, rig, scale, x, z, y: sample(x, z).h, hdg, want: hdg, turn: 0, speed: 0, target: null,
      state: sp.predator ? 'roam' : 'graze', t: Math.random() * 4, phase: Math.random() * 6, hp: sp.hp, group: groupKey, zone,
      home: { x, z }, bite: 0, biteT: 0, dead: false, deadT: 0, side: Math.random() < 0.5 ? -1 : 1, butchered: false, fade: 1,
      seed: Math.random() * 100, mark: mark || null, flinch: 0, wait: 0, antler: 0.62 + Math.random() * 0.46, keep: keepIn,
    };
    const m = markOf(a); if (m) { m.visible = false; scene.add(m); }
    animals.push(a);
    return a;
  }
  function drop(a) {
    scene.remove(a.holder);
    if (a.mark) scene.remove(a.mark);
    const kept = pool[a.kind] || (pool[a.kind] = []);
    if (kept.length < POOL) kept.push({ kind: a.kind, holder: a.holder, mesh: a.mesh, bones: a.bones, rig: a.rig, mark: a.mark });
    const i = animals.indexOf(a); if (i >= 0) animals.splice(i, 1);
  }
  /** a herd to come in: its members are made one a frame (a phone building five bodies at once would hitch) */
  function herd(key, list) {
    if (!list.length) return;
    groups.set(key, { members: [], pending: list.length });
    for (const q of list) pending.push({ ...q, key });
  }
  function makeNext() {
    const q = pending.shift();
    const g = q && groups.get(q.key);
    if (!g) return;
    g.pending--;
    g.members.push(make(q.kind, q.x, q.z, q.hdg, q.key, q.zone));
  }

  /* ---------- who lives where ---------- */
  function cellLife(i, j) {
    const cx = (i + 0.5) * SPAWN, cz = (j + 0.5) * SPAWN;
    const s = sample(cx, cz), b = biome(s);
    if (s.h < 1 || b === 'sea' || b === 'river') return null;
    const zone0 = zoneAt(cx, cz), zone = zone0 && zone0.kind ? null : zone0; // (a swamp's ground: swampLife.js; the sea's: seaLife.js)
    if (zone0 && !zone) return null;
    const r = hash2(i * 31 + 7, j * 17 - 3), k = hash2(i * 5 - 11, j * 23 + 2);
    if (zone) { // a hunting ground is thick with game: nearly every cell holds a herd or a pack
      if (r > 0.92) return null;
      if (k < 0.14) return { kind: hash2(i + 3, j * 7) < 0.65 ? 'wolf' : 'bear', zone };
      if (b === 'desert' || b === 'snow') return k < 0.4 ? { kind: 'wolf', zone } : { kind: 'rabbit', zone };
      return { kind: k < 0.72 ? 'deer' : k < 0.9 ? 'boar' : 'rabbit', zone };
    }
    return null; // out in the open country: nothing (the game lives in the hunting grounds)
  }
  /** (x, z) is inside this hunting ground, `margin` m in from its edge */
  const within = (zone, x, z, margin = EDGE) => !!zone && (x - zone.x) ** 2 + (z - zone.z) ** 2 < (zone.r - margin) ** 2;
  const life0 = (i, j) => { const z = zoneAt((i + 0.5) * SPAWN, (j + 0.5) * SPAWN); return !!z && !z.kind; };

  /* In a hunting ground the game keeps coming to you rather than to fixed spots: each herd or pack walks in from
     just out of sight (beside or behind you, a stone's throw off), and one that has run off past the fog is let go
     so another can come. In thick jungle a herd 90 m off is behind a dozen trunks and the mist — you'd never see it. */
  const ZONE_PREY = [34, 72], ZONE_PREY_WOODS = [28, 52], ZONE_PRED = [52, 76], ZONE_PREDATORS = 2; // a new pack only while fewer than this are about
  let zoneSeq = 0;
  function zoneKind(x, z) {
    const b = biome(sample(x, z)), k = Math.random();
    const predators = animals.filter((a) => a.sp.predator && !a.dead).length;
    if (k < 0.13 && predators < ZONE_PREDATORS) return Math.random() < 0.65 ? 'wolf' : 'bear';
    const q = Math.random();
    if (b === 'desert' || b === 'snow' || b === 'beach') return 'rabbit';
    if (b === 'mountain') return q < 0.55 ? 'deer' : 'rabbit';
    if (b === 'jungle') return q < 0.45 ? 'boar' : q < 0.85 ? 'deer' : 'rabbit';
    return q < 0.6 ? 'deer' : q < 0.85 ? 'boar' : 'rabbit';
  }
  function zoneSpot(px, pz, zone, kind, view) {
    const b = biome(sample(px, pz)), woods = b === 'jungle' || b === 'forest'; // among the trunks you see less far
    const [d0, d1] = SPECIES[kind].predator ? ZONE_PRED : woods ? ZONE_PREY_WOODS : ZONE_PREY;
    for (let k = 0; k < 14; k++) {
      const ang = Math.random() * Math.PI * 2, d = d0 + Math.random() * (d1 - d0);
      const sx = Math.sin(ang), sz = Math.cos(ang), x = px + sx * d, z = pz + sz * d;
      if (view && sx * view.x + sz * view.z > 0.3) continue; // not where you are looking
      if ((x - zone.x) ** 2 + (z - zone.z) ** 2 > (zone.r - 6) ** 2) continue; // inside the ground
      if (sample(x, z).h < 1) continue;
      if (animals.some((a) => !a.dead && Math.hypot(a.x - x, a.z - z) < 20)) continue; // herds keep apart
      return { x, z };
    }
    return null;
  }
  function zoneScan(px, pz, zone, view) {
    if (animals.length + pending.length >= (sample(px, pz).lea > 0.3 ? 3 : MAX)) return; // (the great meadows lie empty but for a herd: jehoon's plan of Jan 1)
    const kind = zoneKind(px, pz), sp = SPECIES[kind];
    const at = zoneSpot(px, pz, zone, kind, view);
    if (!at) return;
    const [lo, hi] = sp.herd;
    const n = Math.min(lo + Math.floor(Math.random() * (hi - lo + 1)) + (sp.prey ? 1 + Math.floor(Math.random() * 2) : 0), MAX - animals.length - pending.length);
    const key = 'z' + (zoneSeq++), list = [], hdg = Math.random() * Math.PI * 2;
    for (let m = 0; m < n; m++) {
      const ang = m * 2.4 + hdg, rr = m ? 2.5 + m * 1.6 : 0;
      const x = at.x + Math.sin(ang) * rr, z = at.z + Math.cos(ang) * rr;
      if (sample(x, z).h < 0.6 || !within(zone, x, z)) continue;
      list.push({ kind, x, z, hdg: hdg + (Math.random() - 0.5), zone });
    }
    herd(key, list);
  }

  function scan(px, pz, now, ctx = {}) {
    const here0 = zoneAt(px, pz), here = here0 && here0.kind ? null : here0; // (a swamp's ground: swampLife.js; the sea's: seaLife.js)
    // anything alive out of a hunting ground (one made before this rule, a stray) is cleared away
    for (const a of [...animals]) {
      if (a.dead || a.parade || within(a.zone, a.x, a.z, -2)) continue;
      const g = groups.get(a.group); if (g) { g.members = g.members.filter((m) => m !== a); if (!g.members.length && !g.pending) groups.delete(a.group); }
      drop(a);
    }
    // let go of herds left far behind (in a hunting ground, as soon as they are past the fog)
    const far = here && ctx.fogFar ? clamp(ctx.fogFar + 12, 110, FAR) : FAR;
    for (const [key, g] of groups) {
      if (g.pending > 0) continue; // still coming in
      if (g.members.every((a) => Math.hypot(a.x - px, a.z - pz) > far)) {
        for (const a of g.members) drop(a);
        groups.delete(key);
      }
    }
    if (!ready) return;
    if (here) { zoneScan(px, pz, here, ctx.view); return; }
    const cells = [];
    const i0 = Math.floor((px - NEAR) / SPAWN), i1 = Math.floor((px + NEAR) / SPAWN);
    const j0 = Math.floor((pz - NEAR) / SPAWN), j1 = Math.floor((pz + NEAR) / SPAWN);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const key = i + ',' + j;
      if (groups.has(key)) continue;
      if (gone.has(key) && gone.get(key) > now) continue;
      const cx = (i + 0.5) * SPAWN, cz = (j + 0.5) * SPAWN, d = Math.hypot(cx - px, cz - pz);
      if (d > NEAR || d < (life0(i, j) ? 45 : 70)) continue; // they come in out of sight, not under your feet
      const life = cellLife(i, j);
      if (life) cells.push({ key, i, j, d, ...life });
    }
    cells.sort((a, b) => a.d - b.d);
    let made = 0;
    for (const c of cells) {
      if (animals.length + pending.length >= MAX || made >= 1) break; // one herd a scan
      const sp = SPECIES[c.kind], [lo, hi] = sp.herd;
      const extra = c.zone && sp.prey ? 1 + Math.floor(hash2(c.i - 5, c.j + 9) * 2) : 0; // bigger herds in the hunting grounds
      const n = Math.min(lo + Math.floor(hash2(c.i * 9 + 1, c.j * 3 - 7) * (hi - lo + 1)) + extra, MAX - animals.length - pending.length);
      const gx = (c.i + 0.2 + hash2(c.i, c.j * 13) * 0.6) * SPAWN, gz = (c.j + 0.2 + hash2(c.i * 13, c.j) * 0.6) * SPAWN;
      const list = [];
      for (let m = 0; m < n; m++) {
        const ang = m * 2.4 + c.i, rr = m ? 2.5 + m * 1.6 : 0;
        const x = gx + Math.sin(ang) * rr, z = gz + Math.cos(ang) * rr;
        if (sample(x, z).h < 0.6 || !within(c.zone, x, z)) continue; // a herd by the edge: only those inside it
        list.push({ kind: c.kind, x, z, hdg: hash2(c.i + m, c.j) * Math.PI * 2, zone: c.zone });
      }
      if (list.length) { herd(c.key, list); made++; }
    }
  }

  /* ---------- moving about ---------- */
  function dry(x, z) { return sample(x, z).h > 0.5; }
  /** round to where it wants to face, at most rate rad/s: it leans into the turn and comes out of it, no jerk */
  function steer(a, dt, rate = 3) {
    const d = wrap(a.want - a.hdg), to = clamp(d * (rate > 2 ? 9 : 3.2), -rate, rate);
    a.turn += (to - a.turn) * Math.min(1, dt * (rate > 2 ? 12 : 5));
    a.hdg = wrap(a.hdg + (Math.abs(a.turn * dt) > Math.abs(d) && a.turn * d > 0 ? d : a.turn * dt));
  }
  function go(a, dt, speed, accel = 3) {
    a.speed += (speed - a.speed) * Math.min(1, dt * accel);
    if (a.speed < 0.01) { a.speed = 0; return; }
    let dx = Math.sin(a.hdg), dz = Math.cos(a.hdg);
    // at the edge of its ground, heading out: it runs on along the edge instead (the way it was mostly going,
    // and a little back in), turning to face that way
    const zn = a.zone;
    if (zn) {
      const ox = a.x - zn.x, oz = a.z - zn.z, l = Math.hypot(ox, oz) || 1;
      if (l > zn.r - EDGE - 1.5 && dx * ox / l + dz * oz / l > 0) {
        let tx = -oz / l, tz = ox / l;
        if (tx * dx + tz * dz < 0) { tx = -tx; tz = -tz; }
        dx = tx - ox / l * 0.3; dz = tz - oz / l * 0.3; const k = Math.hypot(dx, dz); dx /= k; dz /= k;
        const along = Math.atan2(dx, dz);
        a.hdg = wrap(a.hdg + clamp(wrap(along - a.hdg), -7 * dt, 7 * dt));
        a.want = along;
      }
    }
    const nx = a.x + dx * a.speed * dt, nz = a.z + dz * a.speed * dt;
    if (!dry(nx + dx * 2, nz + dz * 2)) { a.want = a.hdg + a.side * 1.6; a.speed *= 0.6; return; } // water ahead: turn along the shore
    a.x = nx; a.z = nz;
    keepIn(a);
  }
  /** never past its ground's edge: put back on it (true when it had to be) */
  function keepIn(a) {
    const zn = a.zone;
    if (!zn) return false;
    const ox = a.x - zn.x, oz = a.z - zn.z, d = Math.hypot(ox, oz), R = zn.r - EDGE;
    if (d <= R) return false;
    a.x = zn.x + ox / d * R; a.z = zn.z + oz / d * R;
    return true;
  }
  function separate(a) {
    for (const b of animals) {
      if (b === a || b.dead || b.group !== a.group) continue;
      const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz), min = (a.sp.wide + b.sp.wide) * 4;
      if (d > 0.001 && d < min) { a.x += dx / d * (min - d) * 0.5; a.z += dz / d * (min - d) * 0.5; }
    }
    keepIn(a);
  }

  function prey(a, dt, px, pz, ctx) {
    const sp = a.sp, d = Math.hypot(a.x - px, a.z - pz);
    const scare = sp.flee * (ctx.running ? 1.35 : ctx.riding ? 1.6 : 1) * (ctx.crouch ? 0.6 : 1) * (ctx.kin === 'rabbit' || ctx.kin === 'deer' || ctx.kin === 'boar' ? 0 : 1); // (one of their own: folk/beasts.js)
    const alarmed = alarmAt && Math.hypot(alarmAt.x - a.x, alarmAt.z - a.z) < alarmAt.r;
    // treats in your pocket (folk/rewards.js), going softly: rabbits and deer come up to you, and stay about
    if (ctx.lure && !alarmed && (a.kind === 'rabbit' || a.kind === 'deer') && d < 34 && a.state !== 'flee') {
      const more = d > (a.kind === 'deer' ? 3.2 : 1.7); a.want = Math.atan2(px - a.x, pz - a.z) + (more ? Math.sin(a.seed + d * 0.4) * 0.3 : 0); steer(a, dt, 2.2); go(a, dt, more ? sp.walk * 1.5 : 0, 3);
      a.state = more ? 'walk' : 'alert'; a.target = null; a.t = 2; return;
    }
    if (a.state !== 'flee' && (d < scare || alarmed)) {
      // a deer doesn't always bolt: about half stand and watch you instead — until you come right up, or a shot
      if (a.kind === 'deer' && !alarmed && d > scare * 0.4) {
        if (a.calm === undefined) a.calm = Math.random() < 0.5;
        if (!a.calm) { a.state = 'flee'; a.t = 7 + Math.random() * 4; }
        else if (a.state !== 'alert') { a.state = 'alert'; a.t = 2 + Math.random() * 3; }
      } else { a.state = 'flee'; a.t = 7 + Math.random() * 4; }
    }
    a.t -= dt;
    if (a.state === 'flee') {
      a.want = Math.atan2(a.x - px, a.z - pz) + Math.sin(a.seed + a.t * 0.7) * 0.4;
      steer(a, dt, 4.5);
      go(a, dt, sp.run, 4);
      if (a.t < 0 && d > scare * 2) { a.state = 'alert'; a.t = 2 + Math.random() * 3; }
    } else if (a.state === 'alert') {
      go(a, dt, 0, 5);
      a.want = Math.atan2(px - a.x, pz - a.z); steer(a, dt, 1.5); // turns to look at you
      if (a.t < 0) { a.state = d < scare * 1.7 ? 'alert' : 'graze'; a.t = 3 + Math.random() * 5; if (a.state === 'graze') a.calm = undefined; } // settled: next time, it may go either way
    } else if (a.state === 'walk') {
      if (a.target) { a.want = Math.atan2(a.target.x - a.x, a.target.z - a.z); steer(a, dt, 1.8); }
      go(a, dt, sp.walk, 2);
      if (!a.target || Math.hypot(a.target.x - a.x, a.target.z - a.z) < 1 || a.t < 0) { a.state = 'graze'; a.t = 4 + Math.random() * 8; }
    } else { // graze
      go(a, dt, 0, 4);
      if (d < scare * 1.7) { a.state = 'alert'; a.t = 2 + Math.random() * 2; }
      else if (a.t < 0) {
        const ang = Math.random() * Math.PI * 2, r = 3 + Math.random() * 9;
        a.target = { x: a.home.x + Math.sin(ang) * r, z: a.home.z + Math.cos(ang) * r };
        if (!within(a.zone, a.target.x, a.target.z, EDGE + 2)) a.target = { x: a.home.x, z: a.home.z }; // not over the edge
        a.state = 'walk'; a.t = 12;
      }
    }
  }

  function predator(a, dt, px, pz, ctx) {
    const sp = a.sp, d = Math.hypot(a.x - px, a.z - pz);
    const zone = a.zone;
    // you are fair game while you are on foot in their ground
    const inGround = zone && Math.hypot(px - zone.x, pz - zone.z) < zone.r + 20 && !ctx.riding && !ctx.swimming && !ctx.down
      && !(a.hp === sp.hp && (ctx.kin === 'bear' || (ctx.kin === 'wolf' && a.kind === 'wolf'))); // (wolves let a wolf be, and nobody troubles a bear: until it is shot at)
    const alarmed = alarmAt && Math.hypot(alarmAt.x - a.x, alarmAt.z - a.z) < alarmAt.r * 1.4;
    a.t -= dt; a.bite = Math.max(0, a.bite - dt);
    // a lit lantern: wolves won't face it — they turn tail and keep off while it burns
    if (ctx.lamp && a.kind === 'wolf' && d < LAMP_FEAR && a.state !== 'shy') { a.state = 'shy'; a.t = 3 + Math.random() * 2; a.target = null; }
    if (a.state === 'shy') {
      a.want = Math.atan2(a.x - px, a.z - pz) + Math.sin(a.seed + a.t * 0.8) * 0.35; steer(a, dt, 4.5);
      go(a, dt, d < LAMP_FEAR ? sp.run * 0.8 : sp.walk * 1.6, 4);
      if (a.t < 0 && (d > LAMP_FEAR * 1.25 || !ctx.lamp)) { a.state = 'roam'; a.target = null; a.t = 3; }
      return;
    }
    if (a.state === 'roam' || a.state === 'rest') {
      if (inGround && (d < sp.sight || (alarmed && d < sp.sight * 2.5))) { a.state = 'stalk'; a.t = sp.stalk || 3; ctx.onNotice && ctx.onNotice(a); }
      else if (a.state === 'rest') { go(a, dt, 0, 3); if (a.t < 0) { a.state = 'roam'; a.t = 8; a.target = null; } }
      else {
        if (!a.target || a.t < 0 || Math.hypot(a.target.x - a.x, a.target.z - a.z) < 1.5) {
          const c = zone || a.home, rr = zone ? zone.r * 0.7 : 20, ang = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * rr;
          a.target = { x: c.x + Math.sin(ang) * r, z: c.z + Math.cos(ang) * r }; a.t = 10 + Math.random() * 6;
          if (Math.random() < 0.35) { a.state = 'rest'; a.t = 3 + Math.random() * 4; }
        }
        a.want = Math.atan2(a.target.x - a.x, a.target.z - a.z); steer(a, dt, 1.6);
        go(a, dt, sp.walk, 2);
      }
      return;
    }
    if (!inGround || d > sp.sight * 2.4) { a.state = 'roam'; a.target = null; a.t = 2; return; } // you got away
    a.want = Math.atan2(px - a.x, pz - a.z);
    if (a.state === 'stalk') { // head low, closing in at a walk — time to see it coming and raise the scope — then the rush
      steer(a, dt, 3); go(a, dt, sp.walk * 1.2, 3);
      if (a.t < 0 || d < 9) a.state = 'charge';
      return;
    }
    if (a.state === 'back') { // a wolf darts off after a bite and comes again
      a.want = Math.atan2(a.x - px, a.z - pz) + a.side * 0.9; steer(a, dt, 5); go(a, dt, sp.run * 0.55, 5);
      if (a.t < 0) a.state = 'charge';
      return;
    }
    steer(a, dt, 5.5);
    if (d > sp.reach * 0.85) go(a, dt, sp.run * (a.hp < sp.hp ? 1.15 : 1), 3.5);
    else go(a, dt, 0, 8);
    if (d < sp.reach && a.bite <= 0) {
      a.bite = sp.cool; a.biteT = 0.45;
      ctx.onBite && ctx.onBite(sp.bite, a);
      if (a.kind === 'wolf') { a.state = 'back'; a.t = 0.9 + Math.random() * 0.8; }
    }
  }

  /** on show (parade, below): what it does over and over, whoever is near */
  function onShow(a, dt) {
    const w = a.parade, sp = a.sp; w.t += dt; a.t = 5;
    const round = (v, rate = 4) => { const ang = Math.atan2(a.x - w.x, a.z - w.z), out = Math.hypot(a.x - w.x, a.z - w.z); a.want = ang + Math.PI / 2 + clamp((out - w.r) / w.r, -1, 1) * 0.9; steer(a, dt, rate); go(a, dt, v, 3); };
    if (w.how === 'run') { a.state = sp.predator ? 'charge' : 'flee'; round(sp.run * 0.85); }
    else if (w.how === 'bite') { a.state = 'charge'; a.want = w.face; steer(a, dt, 2); go(a, dt, 0, 6); if (w.t > 2.2) { w.t = 0; if (sp.predator) a.biteT = 0.45; else a.flinch = 0.5; } }
    else if (w.how === 'fall') { if (w.t < 4) { a.state = sp.predator ? 'charge' : 'flee'; round(sp.run * 0.7); } else { a.dead = true; a.deadT = 0; a.speed = 0; } }
    else { // a few steps, then a while on the spot
      const u = w.t % 17; if (u < 5) { a.state = sp.predator ? 'roam' : 'walk'; round(sp.walk, 1.3); } else { a.state = sp.predator ? 'rest' : u < 14 ? 'graze' : 'alert'; a.want = a.hdg; go(a, dt, 0, 4); }
    }
  }

  /* ---------- the body ---------- */
  const heightAt = (x, z) => sample(x, z).h;
  const frustum = new THREE.Frustum(), m4 = new THREE.Matrix4(), ball = new THREE.Sphere();
  /** where the animal lies or stands, from its rig */
  function place(a) {
    const s = a.scale, h = a.holder;
    if (a.lie) { // down: its middle comes to the ground beside where it stood
      const { roll, y, x, pitch, mid } = a.lie, ox = (x + mid * Math.sin(roll)) * s, oy = (y - mid * Math.cos(roll)) * s, c = Math.cos(a.hdg), n = Math.sin(a.hdg), oz = oy * Math.sin(pitch), yy = oy * Math.cos(pitch);
      h.position.set(a.x + ox * c + oz * n, a.y + yy - 0.01, a.z - ox * n + oz * c); h.rotation.set(pitch, a.hdg, roll);
    } else { h.position.set(a.x, a.y, a.z); h.rotation.set(0, a.hdg, 0); }
    if (a.butchered) { a.fade -= 0.016; h.scale.setScalar(s * Math.max(0.01, a.fade)); if (a.fade <= 0) { const g = groups.get(a.group); if (g) g.members = g.members.filter((m) => m !== a); drop(a); } }
  }
  /** its pose and how much of it to draw, by how far off it looks (cam: the camera, or none in the tests) */
  function show(a, dt, now, d, cam) {
    a.wait += dt; a.tick = (a.tick || 0) + 1;
    let look = d, every = 1;
    if (cam) {
      ball.center.set(a.x, a.y + a.scale, a.z); look = cam.position.distanceTo(ball.center) * Math.tan((cam.fov || 60) * Math.PI / 360) / 0.577; // (through the scope it is near)
      ball.radius = 2.4 * a.scale;
      const seen = frustum.intersectsSphere(ball);
      every = !seen && !a.dead ? (d < 40 ? 3 : 8) : look > 110 ? 4 : look > 50 ? 2 : 1; // (out of view only its shadow could show)
    } else if (d > 160 && !a.dead) every = 8;
    const still = a.dead && a.deadT > 3; // (it lies still: nothing more to work out)
    if (!still && a.tick % every === 0) { a.rig.update(a, a.wait, now / 1000, heightAt); a.wait = 0; }
    a.mesh.userData.level = stretchFor(a.mesh.geometry, look);
    a.mesh.castShadow = d < SHADOW_M;
  }

  /* ---------- the shot ---------- */
  const ray = new THREE.Ray();
  function spheres(a) {
    a.holder.updateMatrixWorld(true);
    return proto[a.kind].hit.map((s) => ({ c: v1.set(0, s.y, s.z).applyMatrix4(a.bones[s.bone].matrixWorld).applyMatrix4(a.holder.matrixWorld).clone(), r: s.r * a.scale, head: s.bone === 'head' }));
  }

  return {
    SPECIES,
    get ready() { return ready; },
    get list() { return animals; },
    /** the places a shot counts on it, as they are now: [{ c, r, head }] */
    spheres,
    /** what a shot from origin along dir (unit) strikes first: { a, head, dist, point } or null */
    hitTest(origin, dir, max = 400) {
      ray.set(origin, dir);
      let best = null;
      for (const a of animals) {
        if (a.dead) continue;
        if (Math.hypot(a.x - origin.x, a.z - origin.z) > max + 3) continue;
        for (const s of spheres(a)) {
          const sph = new THREE.Sphere(s.c, s.r);
          const p = ray.intersectSphere(sph, v2);
          if (!p) continue;
          const dist = p.distanceTo(origin);
          if (dist > max) continue;
          // the head wins over a body sphere at about the same distance
          if (!best || dist < best.dist - 0.05 || (Math.abs(dist - best.dist) < 0.25 && s.head && !best.head)) best = { a, head: s.head, dist, point: p.clone() };
        }
      }
      return best;
    },
    /** a hit: true if it falls */
    hurt(a, dmg) {
      if (a.dead) return false;
      a.hp -= dmg;
      if (a.hp > 0) { a.flinch = 0.5; if (a.sp.prey) { a.state = 'flee'; a.t = 9; } else a.state = 'charge'; return false; }
      a.dead = true; a.deadT = 0; a.speed = 0;
      return true;
    },
    /** a gunshot: everything within r takes notice (prey bolts; predators come) */
    alarm(x, z, r = 140) { alarmAt = { x, z, r, until: performance.now() + 2500 }; },
    /** a fallen animal within r, not yet dressed */
    nearestCarcass(x, z, r = 2.6) {
      let best = null, bd = r;
      for (const a of animals) { if (!a.dead || a.butchered) continue; const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; best = a; } }
      return best;
    },
    /** dress a carcass: what it gives; it is gone a moment later, and its herd's ground rests for a while */
    butcher(a) {
      if (!a || !a.dead || a.butchered) return null;
      a.butchered = true;
      gone.set(a.group, Date.now() + GONE_MS);
      return { ...a.sp.loot, xp: a.sp.xp, kind: a.kind };
    },
    /** the nearest live predator coming for you (for the HUD), or null */
    threat(px, pz) {
      let best = null, bd = Infinity;
      for (const a of animals) {
        if (a.dead || !a.sp.predator || (a.state !== 'charge' && a.state !== 'stalk' && a.state !== 'back')) continue;
        const d = Math.hypot(a.x - px, a.z - pz); if (d < bd) { bd = d; best = a; }
      }
      return best ? { a: best, d: bd } : null;
    },
    /** ctx: { running, riding, swimming, down, lamp (a lantern lit: wolves keep off), onBite(dmg, a), onNotice(a),
     *  view: {x, z} (where the camera looks, level), fogFar (m), camera } */
    update(dt, now, px, pz, ctx) {
      dt = Math.min(dt, 0.1);
      if (coming.length) { const [k, o] = coming.shift(); prepare(k, o); ready = !coming.length; }
      const cam = ctx.camera; if (cam && animals.length) frustum.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, m4.copy(cam.matrixWorld).invert()));
      scanT += dt;
      if (scanT > 0.4) { scanT = 0; scan(px, pz, Date.now(), ctx); }
      if (pending.length) makeNext();
      if (alarmAt && performance.now() > alarmAt.until) alarmAt = null;
      for (let i = animals.length - 1; i >= 0; i--) {
        const a = animals[i];
        const d = Math.hypot(a.x - px, a.z - pz);
        if (!a.dead) {
          if (a.parade) onShow(a, dt); else if (a.sp.predator) predator(a, dt, px, pz, ctx); else prey(a, dt, px, pz, ctx);
          separate(a);
        }
        else if (a.parade && a.deadT > 5) { a.dead = false; a.deadT = 0; a.lie = null; a.parade.t = 0; a.hdg = a.want = a.parade.face; a.rig.reset(); }
        show(a, dt, now, d, cam);
        place(a);
        if (a.mark) {
          const show = !a.dead && d < MARK_M && a.state !== 'shy';
          a.mark.visible = show;
          if (show) {
            const coming = a.sp.predator && (a.state === 'stalk' || a.state === 'charge' || a.state === 'back');
            a.mark.position.set(a.x, a.y + (MARK_UP[a.kind] || 1.3) * a.scale + Math.sin(now / 260 + a.seed) * 0.06, a.z);
            const k = coming ? 1.15 + Math.sin(now / 110) * 0.2 : a.sp.predator ? 0.9 : 0.78; // (a share of the screen's height)
            a.mark.scale.set(0.06 * k, 0.06 * k, 1);
            a.mark.material.opacity = coming ? 1 : a.sp.predator ? 0.8 : 0.7;
          }
        }
      }
    },
    /** get each animal's shaders built before the first one walks in (no hitch the first time a wolf shows up) */
    warm(renderer, camera, target = null) {
      if (!ready || warmed) return;
      warmed = true;
      const tmp = new THREE.Group(); tmp.position.set(0, -500, 0);
      const made = KINDS.filter((k) => proto[k]).map((k) => body(k));
      for (const b of made) tmp.add(b.holder);
      scene.add(tmp);
      const done = () => { // the bodies built for this wait in the pool for the first of each kind
        scene.remove(tmp);
        for (const b of made) { tmp.remove(b.holder); (pool[b.kind] || (pool[b.kind] = [])).push(b); }
      };
      compileFor(renderer, tmp, camera, scene, target).then(done, done); // (built for the target the world is drawn into)
    },
    /** a body of this kind for someone to go about in (folk/beasts.js), or null; and back into the pool */
    /** get on with making them ready, where nothing steps them (the other side of a sky lens) */
    load() { if (coming.length) { const [k, o] = coming.shift(); prepare(k, o); ready = !coming.length; } },
    lend(kind) { return ready && proto[kind] ? body(kind) : null; },
    giveBack(b) { b.rig.reset(); const kept = pool[b.kind] || (pool[b.kind] = []); if (kept.length < POOL) kept.push(b); },
    /** testing aid (main.js ?see=deer,wolf&do=run): one of each kind before you, minding its own business. how: 'calm' (grazing,
     *  walking about), 'run' (round and round), 'bite' (at the air), 'fall' (runs, is shot, gets up again) */
    parade(kinds, x, z, face, how = 'calm') {
      const list = kinds.filter((k) => proto[k]), c = Math.cos(face), s = Math.sin(face);
      list.forEach((kind, i) => {
        const off = (i - (list.length - 1) / 2) * (kind === 'rabbit' ? 2 : 3.4), far = kind === 'rabbit' ? 3.4 : how === 'calm' ? 7 : how === 'bite' ? 6 : 12;
        const ax = x + s * far + c * off, az = z + c * far - s * off, a = make(kind, ax, az, how === 'bite' ? face + Math.PI : face + Math.PI / 2, 'show' + i, null);
        a.parade = { x: ax, z: az, how, t: i * 0.7, r: how === 'calm' ? 1.6 : 7, face: face + Math.PI };
      });
    },
    /** testing aid: a few of a kind right here */
    spawnHere(kind, x, z, n = 1) {
      if (!ready) return [];
      const key = 'dbg' + Math.random(), members = [];
      for (let m = 0; m < n; m++) members.push(make(kind, x + m * 2.2, z + (m % 2) * 1.5, 0, key, zoneAt(x, z)));
      groups.set(key, { members });
      return members;
    },
  };
}
