// Old ruins: a ring of broken columns on the desert, in the jungle or on a mountain shoulder, with a
// stone altar and three rune pillars. The altar wears the order (one, two, three marks); touch the
// runes in that order and the altar opens. Touch them out of order and every rune goes dark again.
//
// Like the mines, a ruin's place is a hash on a grid, so it is the same ruin for everyone; only the
// ones near the player are built; each is a handful of plain meshes, and the columns are circles the
// walker is pushed out of.
import * as THREE from 'three';
import { hash2 } from './noise.js';
import { stonePatch } from './stoneDetail.js';
import { ATMOS } from './atmos.js';
import { models } from './glb.js';
import { land as sample, biome } from './world.js';
import { t as tt } from './i18n.js';
import { relicFor, RELICS } from './relics.js';
import { ALTAR_LINE } from './goals.js';

const CELL = 168;
const SCAN = 2;
const R = 4.4; // ring radius
const PILLAR_R = 5.6; // where the rune pillars stand
const REACH = 2.7;
const GLINT_S = 7; // s: how long the rune to touch next glints, once you have looked at the altar
const CLEAR_R = PILLAR_R + 2.4, WAY_IN = 15, CLEAR_M = 260; // m: clear of trees round it, and before its way in; from how near that is seen to
/** its notices: all of them come of what you do there, so they are said from the first moment in (main.js holds the rest back a while) */
export const RUIN_KINDS = new Set(['Ruins', 'Rune lit', 'The altar opens', 'The runes fade']);
const REWARD = { quartz: 2, xp: 40 };

const M = {
  // dressed stone, long weathered: its grain, chipped edges holding shade, lichen on the tops, rain-streaks down the
  // faces, darker in rain (stoneDetail.js)
  stone: stonePatch(new THREE.MeshLambertMaterial({ color: 0xc0b6a4 }), { lichen: 1.3, streak: 0.7, wet: ATMOS.wet }),
  stoneDark: stonePatch(new THREE.MeshLambertMaterial({ color: 0xa79b88 }), { lichen: 1.3, streak: 0.7, wet: ATMOS.wet }),
  stoneWarm: stonePatch(new THREE.MeshLambertMaterial({ color: 0xd0c4ad }), { lichen: 1.1, streak: 0.6, wet: ATMOS.wet }),
  moss: new THREE.MeshLambertMaterial({ color: 0x5c7040 }),
  runeOff: new THREE.MeshBasicMaterial({ color: 0x6f6a5a }),
  runeOn: new THREE.MeshBasicMaterial({ color: 0x7fe6c6 }),
  glyph: new THREE.MeshBasicMaterial({ color: 0xffd88a }),
  gold: new THREE.MeshBasicMaterial({ color: 0xffe0a0 }),
};

const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const add = (parent, geo, mat, pos, rot = [0, 0, 0], sc = 1) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  if (typeof sc === 'number') m.scale.setScalar(sc); else m.scale.set(sc[0], sc[1], sc[2]);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
};
const slope = (x, z, e = 1.4) => Math.hypot(sample(x + e, z).h - sample(x - e, z).h, sample(x, z + e).h - sample(x, z - e).h) / (2 * e);

/** the ruin of a grid cell: rock or sand that is level enough to have been built on */
export function site(ci, cj) {
  const r = hash2(ci * 31 + 7, cj * 17 - 5);
  if (r > 0.5) return null;
  const x = (ci + 0.2 + hash2(ci + 13, cj + 29) * 0.6) * CELL;
  const z = (cj + 0.2 + hash2(ci + 71, cj + 43) * 0.6) * CELL;
  const s = sample(x, z), b = biome(s);
  if (!['desert', 'jungle', 'mountain'].includes(b)) return null;
  if (s.h < 1.5 || s.h > 70) return null;
  if (slope(x, z) > 0.35) return null;
  // the altar faces the way the ground falls, so you walk up to it
  const e = 2.2;
  const gx = sample(x + e, z).h - sample(x - e, z).h, gz = sample(x, z + e).h - sample(x, z - e).h;
  const g = Math.hypot(gx, gz);
  const face = g > 1e-3 ? Math.atan2(-gx, -gz) : hash2(ci, cj) * 6.283;
  // the way in has to be walkable: no wall, cliff or water on the path up to the altar
  for (let d = 1.5; d <= 9; d += 1.5) {
    const px = x + Math.sin(face) * d, pz = z + Math.cos(face) * d, q = sample(px, pz);
    if (q.h < 0.4 || q.riv || slope(px, pz, 0.8) > 0.8) return null;
  }
  if (Math.abs(sample(x + Math.sin(face) * 9, z + Math.cos(face) * 9).h - s.h) > 4.5) return null;
  return { key: ci + ',' + cj, x, z, y: s.h, face, biome: b };
}

let lastK = '', lastS = null;
/** is this the floor of a ruin, or the way in to it? (no head-high ferns there: grass.js. A ruin stands well inside its own
 *  square, so only that one is asked) */
export function onRuin(x, z) {
  const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL), k = ci + ',' + cj; if (k !== lastK) { lastK = k; lastS = site(ci, cj); }
  if (!lastS) return false; const dx = x - lastS.x, dz = z - lastS.z; if (dx * dx + dz * dz < 6.8 * 6.8) return true;
  const s = Math.sin(lastS.face), c = Math.cos(lastS.face), on = dx * s + dz * c; return on > 0 && on < 14 && Math.abs(dx * c - dz * s) < 1.8;
}

export function sitesNear(px, pz, scan = SCAN) {
  const ci0 = Math.floor(px / CELL), cj0 = Math.floor(pz / CELL), out = [];
  for (let dj = -scan; dj <= scan; dj++) for (let di = -scan; di <= scan; di++) {
    const s = site(ci0 + di, cj0 + dj);
    if (s) out.push(s);
  }
  return out.sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
}

/* the pose of turning a rune with both hands */
const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
function touchPose(u) {
  const k = Math.sin(Math.PI * Math.min(1, u * 1.05));
  return { ...STAND,
    drop: -0.1 * k, lean: 0.42 * k, legL: -0.2 * k, legR: 0.24 * k, kneeL: 0.5 * k, kneeR: 0.3 * k,
    armLX: -1.05 * k, armRX: -1.05 * k, armLZ: 0.2 * k, armRZ: -0.2 * k, elbowL: -0.45, elbowR: -0.45, headX: 0.35 * k,
  };
}

export function createRuins({ scene, world, P, progress, fx, onLit = null, onRelic = null, onFirst = null }) {
  const group = new THREE.Group();
  scene.add(group); group.name ||= 'ruins'; // (?perf names it)
  const built = new Map();
  const solved = new Map(); // key → device ms it was opened (kept for the session)
  /** opened now, or on some other day (what it held is not given twice) */
  const isOpen = (key) => solved.has(key) || !!(progress.hasRuin && progress.hasRuin(key));
  let act = null, scanT = 2, hint = null; // (hint: the altar just looked at, its next rune glinting)

  function build(site) {
    const g = new THREE.Group();
    g.position.set(site.x, 0, site.z);
    group.add(g);
    const solids = [], runes = [];

    // ---- the ring of columns, every one of them broken to a different height
    const N = 7, columns = [];
    for (let i = 0; i < N; i++) {
      const a = site.face + (i / N) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a - site.face), Math.cos(a - site.face))) < 0.42) continue; // the way in
      const x = Math.sin(a) * R, z = Math.cos(a) * R;
      const gh = sample(site.x + x, site.z + z).h;
      const h = 1.2 + hash2(i, 11) * 2.6;
      const w = 0.34 + hash2(i, 7) * 0.1; // radius at the foot
      // a real carved column, broken off to its own height and leaning a little
      const col = models.make('column', { fit: 'y', size: h + 0.5, yaw: a + (hash2(i, 13) - 0.5) * 0.3, tint: 1.55 });
      if (col) {
        col.position.set(x, gh - 0.15, z);
        col.rotation.z = (hash2(i, 13) - 0.5) * 0.06;
        g.add(col);
      } else {
        add(g, new THREE.CylinderGeometry(w * 0.86, w, h, 8), i % 2 ? M.stone : M.stoneDark, [x, gh + h / 2 - 0.1, z], [0, a, 0]);
      }
      if (hash2(i, 17) > 0.45) add(g, new THREE.IcosahedronGeometry(w * 1.1, 0), M.moss, [x + 0.08, gh + h - 0.12, z], [0.1, a, 0.1], [1, 0.4, 1]);
      solids.push({ x: site.x + x, z: site.z + z, r: w * 1.35, top: Infinity, ruin: site.key });
      columns.push({ i, x, z, gh, h });
    }
    // a lintel resting on the two tallest neighbours that still stand
    if (columns.length > 1) {
      let pick = null, best = -1;
      for (let k = 0; k < columns.length; k++) {
        const a = columns[k], b = columns[(k + 1) % columns.length];
        const span = Math.hypot(b.x - a.x, b.z - a.z);
        const lift = Math.min(a.h, b.h);
        if (span > 3.2 && span < 7 && lift > best) { best = lift; pick = [a, b]; }
      }
      if (pick) {
        const [a, b] = pick;
        const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
        const my = Math.max(a.gh, b.gh) + best - 0.1;
        const len = Math.hypot(b.x - a.x, b.z - a.z) + 1.0;
        add(g, box(len, 0.36, 0.7), M.stoneWarm, [mx, my, mz], [0, Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2, 0]); // the lintel stone
        const fallen = models.make('lintel', { fit: 'x', size: len * 0.8, yaw: Math.atan2(b.x - a.x, b.z - a.z) + 0.6, tint: 1.45 });
        if (fallen) { fallen.position.set(mx * 1.7 + 1.1, sample(site.x + mx * 1.7 + 1.1, site.z + mz * 1.7 - 0.8).h, mz * 1.7 - 0.8); g.add(fallen); }
      }
    }
    // ---- fallen drums of stone, half sunk in the ground
    for (let i = 0; i < 3; i++) {
      const a = site.face + 1.1 + i * 2.1;
      const d = R + 1.4 + hash2(i, 19) * 2.4;
      const x = Math.sin(a) * d, z = Math.cos(a) * d, gh = sample(site.x + x, site.z + z).h;
      const drum = models.make('column', { fit: 'y', size: 2.4 + hash2(i, 23) * 1.2, yaw: a, tint: 1.55 });
      if (drum) {
        drum.position.set(x, gh + 0.12, z);
        drum.rotation.set(Math.PI / 2, a, 0.2); // toppled, lying in the grass
        g.add(drum);
      } else add(g, new THREE.CylinderGeometry(0.34, 0.34, 1.4 + hash2(i, 23), 8), M.stone, [x, gh + 0.28, z], [Math.PI / 2, 0, a]);
    }
    // ---- the altar: a slab on a low plinth, with three marks cut into its face
    const ax = 0, az = 0, ay = sample(site.x, site.z).h;
    const altarModel = models.make('altarStone', { fit: 'x', size: 2.3, yaw: site.face, tint: 1.5 });
    if (altarModel) { altarModel.position.set(ax, ay - 0.04, az); g.add(altarModel); }
    else {
      add(g, box(2.1, 0.5, 1.5), M.stoneDark, [ax, ay + 0.2, az], [0, site.face, 0]);
      add(g, box(1.8, 0.22, 1.25), M.stoneWarm, [ax, ay + 0.56, az], [0, site.face, 0]);
    }
    const glyphs = [];
    for (let i = 0; i < 3; i++) {
      const gx = (i - 1) * 0.42, on = (d) => [ax + Math.cos(site.face) * gx + Math.sin(site.face) * d, az - Math.sin(site.face) * gx + Math.cos(site.face) * d]; // (on the face it turns to you, whichever way that is)
      const [mx, mz] = on(0.62), [nx, nz] = on(0.66);
      glyphs.push(add(g, new THREE.IcosahedronGeometry(0.075, 0), M.glyph, [mx, ay + 0.72, mz], [0, site.face, 0]));
      for (let k = 0; k <= i; k++) add(g, box(0.05, 0.05, 0.03), M.glyph, [nx, ay + 0.6 + k * 0.07, nz], [0, site.face, 0]); // i+1 dots: the order
    }
    solids.push({ x: site.x, z: site.z, r: 1.15, top: Infinity, ruin: site.key });
    const altarTop = ay + 0.72;
    // the prize, hidden in the plinth until the runes are right
    const prize = add(g, new THREE.OctahedronGeometry(0.28, 0), M.runeOn, [ax, ay + 0.95, az], [0, 0, 0]);
    prize.visible = false;

    // ---- three rune pillars, in the order the altar asks for
    for (let i = 0; i < 3; i++) {
      const a = site.face + Math.PI + (i - 1) * 1.15; // around the back, so you circle the altar
      const x = Math.sin(a) * PILLAR_R, z = Math.cos(a) * PILLAR_R;
      const gh = sample(site.x + x, site.z + z).h;
      const plate = models.make('glyphPanel', { fit: 'y', size: 1.9, yaw: a + Math.PI, tint: 1.35 });
      if (plate) { plate.position.set(x, gh - 0.05, z); g.add(plate); }
      else add(g, box(0.7, 1.6, 0.7), M.stone, [x, gh + 0.8, z], [0, a, 0]);
      const rune = add(g, box(0.5, 0.62, 0.1), M.runeOff, [x - Math.sin(a) * 0.42, gh + 1.1, z - Math.cos(a) * 0.42], [0, a, 0]);
      runes.push(rune);
      for (let k = 0; k < i + 1; k++) add(g, box(0.06, 0.06, 0.04), M.glyph, [x - Math.sin(a) * 0.5, gh + 1.78 + k * 0.09, z - Math.cos(a) * 0.5], [0, a, 0]);
      solids.push({ x: site.x + x, z: site.z + z, r: 0.55, top: Infinity, ruin: site.key });
    }
    return {
      ...site, g, solids, runes, glyphs, prize, altarY: altarTop,
      step: 0, // how far along the order the player is
    };
  }

  function place(r) { built.set(r.key, r); clear(r); return r; }
  /** no tree on it or in the way in, no fern over the altar's marks. Asked again at every look round: a ruin is put up long
   *  before the woods about it come in, and those then grew right through it, altar and stones and all */
  function clear(r) {
    if (Math.hypot(r.x - P.x, r.z - P.z) > CLEAR_M) return;
    if (world.hideTreesNear) { world.hideTreesNear(r.x, r.z, CLEAR_R); for (let d = CLEAR_R; d <= WAY_IN; d += 2) world.hideTreesNear(r.x + Math.sin(r.face) * d, r.z + Math.cos(r.face) * d, 2.4); }
    if (world.plantsAway) world.plantsAway('ruin:' + r.key, r.x, r.z, R);
  }
  function drop(r) {
    if (world.plantsBack) world.plantsBack('ruin:' + r.key);
    group.remove(r.g);
    built.delete(r.key);
  }
  // ruins coming into range are put up one a frame, nearest first (four at once, each a ring of carved stones,
  // was a frame's whole budget); the first look round, and one you are already close to, at once
  const waiting = [];
  let firstScan = true;
  function scan() {
    const list = sitesNear(P.x, P.z);
    const keep = new Set();
    waiting.length = 0;
    for (const s of list) {
      keep.add(s.key);
      if (built.has(s.key)) continue;
      if (firstScan || Math.hypot(s.x - P.x, s.z - P.z) < 60) place(build(s));
      else waiting.push(s);
    }
    waiting.sort((a, b) => Math.hypot(b.x - P.x, b.z - P.z) - Math.hypot(a.x - P.x, a.z - P.z)); // nearest last: popped first
    for (const r of [...built.values()]) if (!keep.has(r.key)) drop(r);
    for (const r of built.values()) clear(r);
    firstScan = false;
  }
  function buildOne() {
    const s = waiting.pop();
    if (s && !built.has(s.key)) place(build(s));
  }

  /** the rune you could touch now. One that is lit already is not offered again: a second tap on it used to count as the
   *  wrong order, and put them all out */
  function nearest(px, pz, maxD = REACH, face = 0) {
    let best = null, bd = maxD * maxD;
    for (const r of built.values()) {
      if (isOpen(r.key)) continue;
      for (let i = r.step; i < r.runes.length; i++) {
        const w = r.runes[i].getWorldPosition(r.runes[i].position.clone());
        const dx = w.x - px, dz = w.z - pz, d2 = dx * dx + dz * dz;
        if (d2 > bd) continue;
        const l = Math.sqrt(d2) || 1;
        if (d2 > 1.3 * 1.3 && Math.sin(face) * (dx / l) + Math.cos(face) * (dz / l) < 0.1) continue;
        bd = d2; best = { ruin: r, i, x: w.x, z: w.z, y: w.y, name: ['first rune', 'second rune', 'third rune'][i] };
      }
    }
    return best;
  }

  /** the altar itself, when you stand at it, shut or open. (Its stone does nothing: the runes open it. But it is what
   *  everyone walks up to, and it used to say nothing at all) */
  function altar(px, pz, maxD = REACH) {
    for (const r of built.values()) if (Math.hypot(r.x - px, r.z - pz) < maxD) return r;
    return null;
  }
  /** what it says of itself: the runes and their order, the next of them glinting; or that it is open already */
  function look(r) {
    if (isOpen(r.key)) return progress.toast('Ruins', tt('This altar is already open'), tt('What it held is in your bag'));
    progress.toast('Ruins', r.step ? tt('Runes lit: {n} / {m}', { n: r.step, m: r.runes.length }) : tt('The altar is shut'), tt(ALTAR_LINE));
    hint = { r, t: 0, next: 0 };
  }

  function use(node) {
    if (act || !node || isOpen(node.ruin.key)) return false;
    P.face = Math.atan2(node.x - P.x, node.z - P.z);
    P.vx = P.vz = 0;
    act = { node, t: 0, done: false };
    return true;
  }

  return {
    get busy() { return !!act; },
    get list() { return [...built.values()]; },
    colliders() {
      const out = [];
      for (const r of built.values()) if (Math.hypot(r.x - P.x, r.z - P.z) < 150) for (const s of r.solids) out.push(s);
      return out;
    },
    nearest, altar, look, use, sitesNear,
    nearestSite(px = P.x, pz = P.z) { return sitesNear(px, pz)[0] || null; },
    debug() {
      return { ruins: [...built.values()].map((r) => ({ key: r.key, x: +r.x.toFixed(1), z: +r.z.toFixed(1), step: r.step, solved: isOpen(r.key) })), busy: !!act };
    },
    update(dt) {
      scanT += dt;
      if (scanT >= 1.5) { scanT = 0; scan(); } // scanT starts at 2, so the ground you stand on is built at once
      else if (waiting.length) buildOne();
      if (hint) {
        const { r } = hint, q = r.runes[r.step]; hint.t += dt;
        if (hint.t > GLINT_S || !q || !built.has(r.key)) hint = null;
        else if (hint.t >= hint.next) { hint.next += 0.7; fx.sparkle(r.x + q.position.x, q.position.y + 0.1, r.z + q.position.z, 5, 0x9ff0da); }
      }
      for (const r of built.values()) if (!r.prize.visible && isOpen(r.key)) { r.prize.visible = true; for (const q of r.runes) q.material = M.runeOn; }
      if (!act) return null;
      act.t += dt;
      const u = Math.min(1, act.t / 0.85);
      if (!act.done && u > 0.55) {
        act.done = true;
        const r = act.node.ruin, i = act.node.i;
        if (i === r.step) { // the right rune, in the right place
          r.step++;
          r.runes[i].material = M.runeOn;
          fx.sparkle(act.node.x, act.node.y + 0.2, act.node.z, 6, 0x9ff0da);
          if (onLit) onLit(r, r.step, r.runes.length); // the great light over the altar (runeFx.js)
          if (r.step >= r.runes.length) {
            solved.set(r.key, Date.now());
            r.prize.visible = true;
            fx.sparkle(r.x, r.altarY + 0.4, r.z, 14, 0xffe0a0);
            progress.addItem('quartz', REWARD.quartz, true); // (a full bag too: it is given once, and was lost without a word)
            progress.gain(REWARD.xp);
            // the first time this altar is opened: the relic it kept is yours (relics.js; the museum shows them)
            const first = progress.findRuin ? progress.findRuin(r.key) : false, relic = first && progress.addRelic ? relicFor(r.key) : null;
            if (relic) progress.addRelic(relic);
            progress.toast('The altar opens', `${tt('Crystal')} +${REWARD.quartz}` + (relic ? ` · ${tt(RELICS[relic].name)}` : ''),
              relic ? tt('A relic lay under the altar · take it to the museum') : tt('The runes lit in the order the marks showed'));
            if (relic && onRelic) onRelic(relic);
            if (first && onFirst) onFirst(r); // (and the page cut under it: saga.js)
          } else {
            progress.toast('Rune lit', `${r.step} / ${r.runes.length}`, tt('The next mark on the altar is one longer'));
          }
        } else { // out of order: everything goes dark
          r.step = 0;
          for (const rn of r.runes) rn.material = M.runeOff;
          progress.toast('The runes fade', tt('Wrong order'), tt('Follow the marks: one, then two, then three'));
        }
      }
      if (u >= 1) { act = null; return touchPose(1); }
      return touchPose(u);
    },
  };
}

