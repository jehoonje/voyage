// Wild animals, all of them in the hunting grounds (zones.js) and never outside one: deer, rabbits and boar grazing,
// wolves in packs and bears — who come for you. Each keeps to its own ground: at the edge it turns along it. The bodies are sculpted and skinned in Blender (tools/animals.blend.py →
// assets/models/animals.glb); everything they do is moved here, bone by bone, so a gait always matches the speed
// over the ground: a walk in lateral sequence, a gallop, a rabbit's hop, the head down to graze or up and listening,
// a lunge to bite, and the fall when one is shot.
//
// Where they are comes from the land (the same for everyone): on a 90 m grid round the player, a cell inside a
// hunting ground may hold a herd or a pack, by its ground. Herds come in out of sight as you
// near them and go when you are far; one you have hunted stays gone for a while. They are your own: other players
// have animals of their own in the same places.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { compileFor } from './warm.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { sample, biome } from './world.js';
import { hash2 } from './noise.js';
import { zoneAt } from './zones.js';

/* what each animal is like. hit: [bone, radius, drop] spheres for a shot (the head is the clean one) */
export const SPECIES = {
  deer: { name: 'Red deer', prey: true, hp: 1, walk: 1.3, run: 10.5, stride: 1.45, runStride: 3.4, flee: 26, herd: [2, 4], wide: 0.2,
    neckGraze: 1.05, hit: [['chest', 0.27, 0.05], ['spine', 0.25, 0.05], ['hips', 0.22, 0.06], ['head', 0.13, 0, 0.18]],
    loot: { meat: 3, hide: 1, antler: 1 }, xp: 45 },
  rabbit: { name: 'Hare', prey: true, hp: 1, walk: 0.7, run: 8, stride: 0.5, runStride: 1.1, flee: 11, herd: [1, 3], wide: 0.07, hop: true,
    neckGraze: 0.55, hit: [['spine', 0.1, 0], ['chest', 0.08, 0], ['head', 0.06, 0, 0.05]], loot: { meat: 1 }, xp: 15 },
  boar: { name: 'Wild boar', prey: true, hp: 2, walk: 1.0, run: 7.5, stride: 1.0, runStride: 2.2, flee: 18, herd: [2, 3], wide: 0.2,
    neckGraze: 0.7, hit: [['chest', 0.3, 0.06], ['spine', 0.27, 0.06], ['hips', 0.22, 0.04], ['head', 0.16, 0, 0.22]],
    loot: { meat: 3, hide: 1 }, xp: 55 },
  wolf: { name: 'Grey wolf', predator: true, hp: 1, walk: 1.5, run: 11, stride: 1.3, runStride: 3.0, sight: 28, bite: 10, reach: 1.8, cool: 1.7,
    herd: [2, 3], stalk: 5.5, wide: 0.14, neckGraze: 0.7, hit: [['chest', 0.2, 0.04], ['spine', 0.16, 0.02], ['hips', 0.16, 0.02], ['head', 0.11, 0, 0.16]],
    loot: { meat: 1, hide: 1 }, xp: 70 },
  bear: { name: 'Brown bear', predator: true, hp: 3, walk: 1.1, run: 8.5, stride: 1.5, runStride: 2.9, sight: 28, bite: 34, reach: 2.4, cool: 1.8, stalk: 3,
    herd: [1, 1], wide: 0.34, neckGraze: 0.6, hit: [['chest', 0.42, 0.08], ['spine', 0.42, 0.08], ['hips', 0.38, 0.06], ['head', 0.2, 0, 0.2]],
    loot: { meat: 4, hide: 1 }, xp: 140 },
};
const KINDS = Object.keys(SPECIES);
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const SPAWN = 90, NEAR = 230, FAR = 320, MAX = touch ? 14 : 20, GONE_MS = 10 * 60 * 1000;
const SHADOW_M = touch ? 45 : 70; // only animals this close cast shadows (each one is drawn again into the shadow maps)
const POOL = 6; // bodies of each kind kept for reuse
const SIZE = 1.15; // every animal a little bigger than life: easier to see (and to hit) out in the grass
const LAMP_FEAR = 40; // m: a lit lantern sends wolves off this far (they won't come in while it burns)
const EDGE = 4; // m inside a hunting ground's edge: as far out as an animal goes

const tq = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (t) => t * t * (3 - 2 * t);
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

/* fur: fine streaks running along the body (the UV map's v runs nose to tail), as a normal map */
function furNormal() {
  if (typeof document === 'undefined') return null;
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const c = cv.getContext('2d');
  c.fillStyle = '#808080'; c.fillRect(0, 0, N, N);
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * N, y = Math.random() * N, l = 6 + Math.random() * 16, g = 90 + Math.random() * 90;
    c.strokeStyle = `rgb(${g},${g},${g})`; c.lineWidth = 0.6 + Math.random() * 0.9;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + (Math.random() - 0.5) * 2, y + l); c.stroke();
  }
  const h = c.getImageData(0, 0, N, N).data, out = c.createImageData(N, N);
  const at = (x, y) => h[(((y + N) % N) * N + ((x + N) % N)) * 4] / 255;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 2.2, dy = (at(x, y + 1) - at(x, y - 1)) * 2.2;
    const l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
    out.data[i] = (-dx / l * 0.5 + 0.5) * 255; out.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; out.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; out.data[i + 3] = 255;
  }
  c.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.anisotropy = 4;
  return t;
}

/** protos: testing aid — ready-made armatures by kind instead of loading the file */
export function createAnimals(scene, { protos = null } = {}) {
  const proto = {}; // kind → the loaded armature, ready to clone
  let ready = false;
  const fur = furNormal();
  const coat = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.92, metalness: 0, sheen: 0.55, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xd8c8b0),
    normalMap: fur, normalScale: new THREE.Vector2(0.55, 0.55),
  });
  const eye = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03 });
  // a little light of their own and a soft rim where the fur turns away from you (the land's plants are lit the
  // same way, so an animal doesn't stand out as a dark cut-out against a sunny meadow)
  coat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rimK = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5);
      totalEmissiveRadiance += diffuseColor.rgb * (0.2 + 0.45 * rimK);`);
  };

  // wolves and bears: the same fur with a stronger rim of light, so a grey wolf doesn't melt into a dark wood
  const bold = coat.clone();
  bold.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rimK = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.0);
      totalEmissiveRadiance += diffuseColor.rgb * (0.34 + 0.7 * rimK) + vec3(0.16, 0.15, 0.14) * rimK;`);
  };
  bold.customProgramCacheKey = () => 'animal-bold';

  if (protos) { Object.assign(proto, protos); ready = true; }
  else new GLTFLoader().load('assets/models/animals.glb', (gltf) => {
    for (const kind of KINDS) {
      const o = gltf.scene.getObjectByName(kind);
      if (!o) continue;
      o.position.set(0, 0, 0);
      o.traverse((m) => {
        if (!m.isMesh) return;
        m.material = m.material && m.material.name === 'eye' ? eye : SPECIES[kind].predator ? bold : coat;
        m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      });
      proto[kind] = o;
    }
    ready = true;
  });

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
    const root = cloneSkinned(proto[kind]);
    const holder = new THREE.Group(); holder.add(root);
    holder.rotation.order = 'YXZ';
    const bones = {}, rest = {}, meshes = [];
    root.traverse((m) => { if (m.isSkinnedMesh) meshes.push(m); });
    root.traverse((b) => {
      if (!b.isBone) return;
      const n = b.name.startsWith(kind + '_') ? b.name.slice(kind.length + 1) : b.name;
      bones[n] = b; rest[n] = b.quaternion.clone();
    });
    return { kind, holder, root, bones, rest, meshes };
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
    const { holder, root, bones, rest, meshes, mark } = body(kind);
    for (const n in bones) bones[n].quaternion.copy(rest[n]);
    for (const m of meshes) m.castShadow = true;
    const scale = SIZE * (kind === 'deer' ? 0.92 + hash2(x | 0, z | 0) * 0.16 : kind === 'bear' ? 0.9 + hash2(x | 0, z | 0) * 0.2 : 0.95 + hash2(x | 0, z | 0) * 0.1);
    holder.scale.setScalar(scale);
    holder.position.set(x, sample(x, z).h, z); holder.rotation.set(0, hdg, 0);
    scene.add(holder);
    const a = {
      kind, sp, holder, root, bones, rest, scale, x, z, y: sample(x, z).h, hdg, want: hdg, speed: 0, target: null,
      state: sp.predator ? 'roam' : 'graze', t: Math.random() * 4, phase: Math.random() * 6, hp: sp.hp, group: groupKey, zone,
      home: { x, z }, bite: 0, biteT: 0, dead: false, deadT: 0, side: Math.random() < 0.5 ? -1 : 1, butchered: false, fade: 1, look: 0, head: 0,
      seed: Math.random() * 100, meshes, shadow: true, mark: mark || null,
    };
    const m = markOf(a); if (m) { m.visible = false; scene.add(m); }
    animals.push(a);
    return a;
  }
  function drop(a) {
    scene.remove(a.holder);
    if (a.mark) scene.remove(a.mark);
    const kept = pool[a.kind] || (pool[a.kind] = []);
    if (kept.length < POOL) kept.push({ kind: a.kind, holder: a.holder, root: a.root, bones: a.bones, rest: a.rest, meshes: a.meshes, mark: a.mark });
    else a.holder.traverse((m) => { if (m.isSkinnedMesh) m.skeleton.dispose(); });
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
    if (animals.length + pending.length >= MAX) return;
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
      if (a.dead || within(a.zone, a.x, a.z, -2)) continue;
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
  function steer(a, dt, rate = 3) {
    const d = wrap(a.want - a.hdg);
    a.hdg = wrap(a.hdg + clamp(d, -rate * dt, rate * dt));
  }
  function go(a, dt, speed, accel = 3) {
    a.speed += (speed - a.speed) * Math.min(1, dt * accel);
    if (a.speed < 0.01) return;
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
    const scare = sp.flee * (ctx.running ? 1.35 : ctx.riding ? 1.6 : 1) * (ctx.crouch ? 0.6 : 1);
    const alarmed = alarmAt && Math.hypot(alarmAt.x - a.x, alarmAt.z - a.z) < alarmAt.r;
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
    const inGround = zone && Math.hypot(px - zone.x, pz - zone.z) < zone.r + 20 && !ctx.riding && !ctx.swimming && !ctx.down;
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

  /* ---------- the body ---------- */
  function turn(a, name, ax, ang) {
    const b = a.bones[name]; if (!b) return;
    b.quaternion.copy(a.rest[name]);
    if (ang) b.quaternion.multiply(tq.setFromAxisAngle(ax, ang));
  }
  function add(a, name, ax, ang) { const b = a.bones[name]; if (b && ang) b.quaternion.multiply(tq.setFromAxisAngle(ax, ang)); }

  function pose(a, dt, now) {
    const sp = a.sp, t = now / 1000;
    for (const n in a.bones) a.bones[n].quaternion.copy(a.rest[n]);
    if (a.dead) { deadPose(a, dt); return; }
    const runK = clamp((a.speed - sp.walk * 1.5) / (sp.run * 0.5 - sp.walk * 1.5), 0, 1);
    const moving = clamp(a.speed / (sp.walk * 0.6), 0, 1);
    const stride = sp.stride + (sp.runStride - sp.stride) * runK;
    a.phase += dt * a.speed / stride * Math.PI * 2;
    const ph = a.phase;
    let bob = 0, pitch = 0;
    if (sp.hop) { // both hind feet together, then the fore feet
      const amp = 0.55 * moving;
      for (const s of ['_L', '_R']) {
        turn(a, 'thigh' + s, X, amp * Math.sin(ph)); add(a, 'shin' + s, X, amp * 0.8 * Math.max(0, -Math.cos(ph)));
        turn(a, 'arm' + s, X, amp * 0.7 * Math.sin(ph + 2.4));
      }
      bob = Math.max(0, Math.sin(ph)) * (0.05 + 0.1 * runK) * moving;
      pitch = Math.cos(ph) * 0.12 * moving;
    } else {
      // walk: left hind, left fore, right hind, right fore — a quarter cycle apart; the run gathers into a gallop
      const off = { thigh_L: 0, arm_L: Math.PI * (0.5 + 0.5 * runK), thigh_R: Math.PI * (1 - 0.82 * runK), arm_R: Math.PI * (1.5 - 0.32 * runK) };
      const A = (0.32 + 0.42 * runK) * moving, flex = (0.55 + 0.55 * runK) * moving;
      for (const s of ['_L', '_R']) {
        const h = ph + off['thigh' + s], f = ph + off['arm' + s];
        const hs = Math.max(0, -Math.cos(h)), fs = Math.max(0, -Math.cos(f)); // swinging forward: the joints fold
        turn(a, 'thigh' + s, X, A * Math.sin(h) - 0.05 * runK);
        add(a, 'shin' + s, X, flex * 0.9 * hs);
        add(a, 'foot' + s, X, -flex * 0.75 * hs);
        add(a, 'toe' + s, X, flex * 0.4 * hs);
        turn(a, 'arm' + s, X, A * 0.95 * Math.sin(f));
        add(a, 'fore' + s, X, -flex * 0.3 * fs);
        add(a, 'hand' + s, X, flex * 1.25 * fs);
        add(a, 'fing' + s, X, flex * 0.35 * fs);
      }
      bob = (Math.abs(Math.sin(ph)) * 0.025 + runK * Math.max(0, Math.sin(ph)) * 0.12) * moving * a.scale;
      pitch = Math.sin(ph) * 0.05 * runK * moving;
      add(a, 'spine', X, Math.sin(ph + 1) * 0.07 * runK * moving); // the back flexes in a gallop
    }
    // the head: down to graze, up and still to listen, low and forward at a run, low and level stalking
    let neck = 0.1, head = 0;
    if (a.state === 'graze' && a.speed < 0.1) { neck = sp.neckGraze * (0.85 + 0.15 * Math.sin(t * 0.7 + a.seed)); head = 0.25; }
    else if (a.state === 'alert' || a.state === 'rest') { neck = -0.2; head = -0.08 + Math.sin(t * 1.3 + a.seed) * 0.05; }
    else if (a.state === 'stalk') { neck = 0.45; head = -0.25; }
    neck += runK * 0.3 + Math.sin(ph * 2) * 0.04 * moving;
    a.head += (neck - a.head) * Math.min(1, dt * 4);
    add(a, 'neck', X, a.head); add(a, 'head', X, head);
    if (a.biteT > 0) { // the lunge: head up and in, jaws at you
      a.biteT -= dt; const k = Math.sin((1 - a.biteT / 0.45) * Math.PI);
      add(a, 'neck', X, -0.45 * k); add(a, 'head', X, 0.35 * k); bob += 0.05 * k;
    }
    // the tail: a flick now and then (wags as it runs)
    add(a, 'tail', Z, Math.sin(t * (2 + runK * 4) + a.seed) * (0.12 + 0.2 * runK));
    add(a, 'tail', X, -0.25 * runK);
    a.bob = bob; a.pitch = pitch;
  }
  function deadPose(a, dt) {
    a.deadT += dt;
    const k = ease(clamp(a.deadT / 0.7, 0, 1));
    for (const s of ['_L', '_R']) {
      add(a, 'thigh' + s, X, 0.5 * k); add(a, 'shin' + s, X, 0.4 * k); add(a, 'arm' + s, X, -0.35 * k); add(a, 'hand' + s, X, 0.6 * k);
    }
    add(a, 'neck', X, -0.35 * k); add(a, 'head', X, 0.2 * k);
    a.bob = 0; a.pitch = 0;
  }

  function place(a) {
    const s = a.scale, L = 0.6 * s;
    const hf = sample(a.x + Math.sin(a.hdg) * L, a.z + Math.cos(a.hdg) * L).h, hb = sample(a.x - Math.sin(a.hdg) * L, a.z - Math.cos(a.hdg) * L).h;
    const y = Math.max(sample(a.x, a.z).h, (hf + hb) / 2);
    a.y += (y - a.y) * 0.5;
    const slope = Math.atan2(hb - hf, L * 2);
    if (a.dead) {
      const k = ease(clamp(a.deadT / 0.7, 0, 1));
      a.holder.position.set(a.x, a.y + a.sp.wide * s * 1.15 * k - 0.02, a.z);
      a.holder.rotation.set(slope * (1 - k), a.hdg, a.side * Math.PI / 2 * k);
    } else {
      a.holder.position.set(a.x, a.y + (a.bob || 0), a.z);
      a.holder.rotation.set(slope + (a.pitch || 0), a.hdg, 0);
    }
    if (a.butchered) { a.fade -= 0.016; a.holder.scale.setScalar(s * Math.max(0.01, a.fade)); if (a.fade <= 0) { const g = groups.get(a.group); if (g) g.members = g.members.filter((m) => m !== a); drop(a); } }
  }

  /* ---------- the shot ---------- */
  const ray = new THREE.Ray();
  function spheres(a) {
    a.holder.updateMatrixWorld(true);
    const out = [];
    for (const [bone, r, drop, along] of a.sp.hit) {
      const b = a.bones[bone]; if (!b) continue;
      v1.set(0, (along || 0) / a.scale, 0); b.localToWorld(v1);
      v1.y -= drop * a.scale;
      out.push({ c: v1.clone(), r: r * a.scale, head: bone === 'head' });
    }
    return out;
  }

  return {
    SPECIES,
    get ready() { return ready; },
    get list() { return animals; },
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
      if (a.hp > 0) { if (a.sp.prey) { a.state = 'flee'; a.t = 9; } else a.state = 'charge'; return false; }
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
     *  view: {x, z} (where the camera looks, level), fogFar (m) } */
    update(dt, now, px, pz, ctx) {
      dt = Math.min(dt, 0.1);
      scanT += dt;
      if (scanT > 0.4) { scanT = 0; scan(px, pz, Date.now(), ctx); }
      if (pending.length) makeNext();
      if (alarmAt && performance.now() > alarmAt.until) alarmAt = null;
      for (let i = animals.length - 1; i >= 0; i--) {
        const a = animals[i];
        const d = Math.hypot(a.x - px, a.z - pz);
        if (!a.dead) {
          if (a.sp.predator) predator(a, dt, px, pz, ctx); else prey(a, dt, px, pz, ctx);
          separate(a);
        }
        if (d < 160 || a.dead) pose(a, dt, now); // far off, the body keeps its last pose (it is a speck)
        const sh = d < SHADOW_M;
        if (sh !== a.shadow) { a.shadow = sh; for (const m of a.meshes) m.castShadow = sh; }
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
