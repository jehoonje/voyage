// Headless checks for the mines (src/mines.js) against the real terrain:
// a mine sits where the hash says, only on a mountain; you can walk in through the mouth and the
// walls stop you everywhere else; the roof is over your head; every seam is reachable from inside
// and not workable through the rock; a seam gives ore, goes bare, and comes back.
//
//   node tools/mines-test.mjs
import * as THREE from 'three';
import { createMines, site, sitesNear, ORES, RESPOND_MS } from '../src/mines.js';
import { sample, biome } from '../src/world.js';
import { createPhysics, SWIM_Y } from '../src/physics.js';

const els = new Map();
const stubEl = () => ({
  hidden: true, innerHTML: '', textContent: '', dataset: {},
  classList: { toggle() {}, add() {}, remove() {} },
  addEventListener() {}, setAttribute() {}, getAttribute() { return null; },
  closest() { return null; }, querySelector() { return null; },
});
globalThis.document = { getElementById: (id) => { if (!els.has(id)) els.set(id, stubEl()); return els.get(id); } };

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const items = {};
const toasts = [];
let xp = 0;
const progress = {
  state: { lvl: 6 },
  addItem(id, n) { items[id] = (items[id] || 0) + n; return true; },
  count: (id) => items[id] || 0,
  gain(n) { xp += n; },
  toast(k, t, x) { toasts.push([k, t, x]); },
  findMine() { return true; },
};
const world = { nearestTree: () => null, solidsNear: (x, z, out) => { out.length = 0; } };
const fx = { chips() {}, sparkle() {}, smoke() {}, splash() {}, steam() {} };
const lanternCalls = [];
const hero = { lantern(on) { lanternCalls.push(on); } };

/* ---------- 1. where mines are ---------- */
let found = null;
{
  const seen = new Map();
  for (let i = 0; i < 4000 && !found; i++) {
    const a = Math.random() * 6.283, r = 200 + Math.random() * 5000;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const list = sitesNear(x, z, 1);
    for (const s of list) if (!s.camp && Math.abs(s.x - x) < 900 && !seen.has(s.key)) { seen.set(s.key, s); found = s; } // (the hash sites; a meeting camp's own mine is checked below)
  }
  ok('mines exist in the mountains', !!found, found ? `${seen.size} sites found, nearest at ${found.x.toFixed(0)},${found.z.toFixed(0)}` : 'none');
  ok('a site is always the same place', (() => {
    const [ci, cj] = found.key.split(',').map(Number);
    const again = site(ci, cj);
    return again && again.x === found.x && again.z === found.z && again.face === found.face;
  })());
  { // and one by every meeting camp, a short walk from its fire
    const { meetingCamps } = await import('../src/hubs.js');
    const camps = meetingCamps();
    const near = camps.map((h) => sitesNear(h.x, h.z, 2).find((m) => m.camp === h.id));
    ok('every meeting camp has a mine of its own close by', camps.length > 0 && near.every((m, i) => m && Math.hypot(m.x - camps[i].x, m.z - camps[i].z) < 200), near.map((m, i) => m ? Math.round(Math.hypot(m.x - camps[i].x, m.z - camps[i].z)) + ' m' : 'none').join(', '));
  }
  ok('a site is mountain ground', biome(sample(found.x, found.z)) === 'mountain', biome(sample(found.x, found.z)));
  const span = (() => {
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k < 15; k++) {
      const a = (k / 15) * 6.283, d = k ? 3.9 : 0;
      const h = sample(found.x + Math.cos(a) * d, found.z + Math.sin(a) * d).h;
      lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    return hi - lo;
  })();
  ok('the ground under it is level enough to roof over', span <= 0.8, `${span.toFixed(2)} m of fall across the disc`);
}

/* ---------- 2. building it, and the camera ---------- */
const P = { x: found.x, y: sample(found.x, found.z).h, z: found.z, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, jumping: false, riding: false };
const scene = new THREE.Scene();
const mines = createMines({ scene, world, P, progress, fx, hero });
mines.update(1 / 60, 0);
const built = mines.debug().mines;
ok('standing at a site builds that mine', built.length >= 1 && built.some((m) => m.key === found.key), JSON.stringify(built[0]));
ok('it has seams and walls', built[0].nodes >= 4 && built[0].solids >= 20, `${built[0].nodes} seams, ${built[0].solids} wall circles`);
ok('the camera is pulled in while you are inside', mines.cameraMax() < 6, `${mines.cameraMax().toFixed(1)} m`);
ok('and not outside', (() => {
  P.x = found.x + 60; P.z = found.z + 60;
  mines.update(1 / 60, 0);
  return mines.cameraMax() === Infinity;
})(), 'outside');
P.x = found.x; P.z = found.z;
mines.update(1 / 60, 0);

/* ---------- 3. the roof and the walls ---------- */
{
  const mine = mines.list.find((m) => m.key === found.key);
  let top = -Infinity;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * 6.283, d = 3.2;
    top = Math.max(top, sample(mine.x + Math.cos(a) * d, mine.z + Math.sin(a) * d).h);
  }
  ok('the roof clears the highest ground inside by a head-height', mine.y + 2.9 - top >= 2.1, `${(mine.y + 2.9 - top).toFixed(2)} m of headroom at the worst spot`);
}

/* ---------- 3b. the tunnel is closed: no ray gets out through a wall, and there is a roof ---------- */
{
  const mine = mines.list.find((m) => m.key === found.key);
  scene.updateMatrixWorld(true);
  const rc = new THREE.Raycaster();
  const dir = new THREE.Vector3();
  const shoot = (y) => {
    const origin = new THREE.Vector3(mine.x, mine.y + y, mine.z);
    const holes = [];
    for (let k = 0; k < 72; k++) {
      const a = (k / 72) * Math.PI * 2;
      const rel = Math.abs(Math.atan2(Math.sin(a - mine.face), Math.cos(a - mine.face)));
      if (rel < 0.35) continue; // the mouth itself
      dir.set(Math.sin(a), 0, Math.cos(a));
      rc.set(origin, dir);
      rc.far = 9;
      if (!rc.intersectObjects(scene.children, true).some((h) => h.object.isMesh)) holes.push(+a.toFixed(2));
    }
    return holes;
  };
  const chest = shoot(1.5), head = shoot(2.2);
  ok('no daylight through the walls at chest height', chest.length === 0, chest.length ? `holes at ${chest.join(' ')}` : 'sealed');
  ok('no daylight through the walls at head height', head.length === 0, head.length ? `holes at ${head.join(' ')}` : 'sealed');
  rc.set(new THREE.Vector3(mine.x, mine.y + 2.2, mine.z), new THREE.Vector3(0, 1, 0));
  const roof = rc.intersectObjects(scene.children, true).filter((h) => h.object.isMesh)[0];
  ok('there is stone over your head', !!roof && roof.distance > 0.2, roof ? `${roof.distance.toFixed(2)} m up` : 'open sky');
}

/* ---------- 4. walk in through the mouth, and be stopped by the walls ---------- */
const phys = createPhysics(world, { colliders: () => [] });
phys.setStatics(() => mines.colliders());
const walkTo = (from, dir, secs = 6) => {
  const p = { x: from.x, y: sample(from.x, from.z).h, z: from.z, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, jumping: false, riding: false };
  const dt = 1 / 60;
  for (let t = 0; t < secs; t += dt) phys.step(p, dt, dir.x, dir.z, false);
  return p;
};
/** walk and report how close the path came to a point (you can pass through it and out the far side) */
const walkPast = (from, dir, target, secs = 6) => {
  const p = { x: from.x, y: sample(from.x, from.z).h, z: from.z, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, jumping: false, riding: false };
  const dt = 1 / 60;
  let best = Infinity;
  for (let t = 0; t < secs; t += dt) {
    phys.step(p, dt, dir.x, dir.z, false);
    best = Math.min(best, Math.hypot(p.x - target.x, p.z - target.z));
  }
  return { p, best };
};
{
  const mine = mines.list.find((m) => m.key === found.key);
  const out = { x: mine.x + Math.sin(mine.face) * 8.5, z: mine.z + Math.cos(mine.face) * 8.5 };
  const dir = { x: -Math.sin(mine.face), z: -Math.cos(mine.face) }; // straight in
  const { p, best } = walkPast(out, dir, mine, 7);
  ok('you can walk in through the mouth', best < 1.5, `came within ${best.toFixed(2)} m of the middle`);
  const d = Math.hypot(p.x - mine.x, p.z - mine.z);
  const back = walkTo(p, { x: Math.sin(mine.face), z: Math.cos(mine.face) }, 6); // and out again
  const d2 = Math.hypot(back.x - mine.x, back.z - mine.z);
  ok('and back out again', d2 > 5, `ended ${d2.toFixed(1)} m from the middle`);
}
{
  const mine = mines.list.find((m) => m.key === found.key);
  // push at the wall from the middle, well away from the mouth
  let worst = Infinity;
  for (const off of [0.9, 2.2, -2.2]) {
    const dir = { x: Math.sin(mine.face + off), z: Math.cos(mine.face + off) };
    const p = walkTo({ x: mine.x, z: mine.z }, dir, 5);
    worst = Math.min(worst, Math.hypot(p.x - mine.x, p.z - mine.z));
  }
  ok('the walls stop you before you leave through them', worst < 4.4 && worst > 2.0, `deepest push ${worst.toFixed(2)} m (walls at ~4.0)`);
}

/* ---------- 5. seams ---------- */
{
  const mine = mines.list.find((m) => m.key === found.key);
  const inner = mine.nodes.filter((n) => !n.outside);
  ok('most seams are in the walls, one outcrop is outside', inner.length >= 4 && mine.nodes.length === inner.length + 1,
    `${inner.length} in the walls + ${mine.nodes.length - inner.length} outcrop`);
  ok('every seam sits above its own ground', mine.nodes.every((n) => n.y > sample(n.x, n.z).h + 0.2),
    mine.nodes.map((n) => (n.y - sample(n.x, n.z).h).toFixed(2)).join(' '));
  ok('a seam is reachable from inside without walking into a wall', inner.every((n) => {
    const d = Math.hypot(n.x - mine.x, n.z - mine.z);
    return d < 4.1 && d > 2.4;
  }), inner.map((n) => Math.hypot(n.x - mine.x, n.z - mine.z).toFixed(2)).join(' '));
}

/* ---------- 6. working a seam: ore, bare, and the through-rock guard ---------- */
{
  const mine = mines.list.find((m) => m.key === found.key);
  const node = mine.nodes.find((n) => !n.outside);
  // stand in front of it, inside
  P.x = mine.x + (node.x - mine.x) * 0.55;
  P.z = mine.z + (node.z - mine.z) * 0.55;
  P.face = Math.atan2(node.x - P.x, node.z - P.z);
  mines.update(1 / 60, 0);
  const near = mines.nearest(P.x, P.z, 2.9, P.face);
  ok('a seam in the wall is workable from inside', near && near.id === node.id, near ? near.kind : 'none');

  // from outside the wall, the same seam is not offered
  const outside = { x: mine.x + Math.sin(0) * 6.5, z: mine.z + Math.cos(0) * 6.5 };
  const fromOut = mines.nearest(outside.x, outside.z, 30, 0);
  ok('you cannot work a wall seam through the rock from outside', !fromOut || fromOut.outside, fromOut ? fromOut.kind : 'none offered');

  const before = { ...items };
  ok('E starts a swing', mines.use(near) === true && mines.busy);
  let pose = null;
  for (let t = 0; t < 4.5; t += 1 / 60) pose = mines.update(1 / 60, t * 1000) || pose;
  const got = Object.keys(items).filter((k) => (items[k] || 0) !== (before[k] || 0));
  ok('three swings break it and give ore', got.length === 1 && !!ORES[got[0]], `${JSON.stringify(items)} after the swings`);
  ok('the pick pose comes out while swinging', !!pose && pose.pick === true);
  ok('the seam goes bare', near.shiny.every((s) => !s.visible) && near.bare.visible);
  ok('and it is not offered again straight away', mines.nearest(P.x, P.z, 2.9, P.face) === null);
  const saidBefore = toasts.length;
  mines.use(near);
  ok('working it again says the seam is bare', toasts.length > saidBefore && /bare/i.test(toasts.at(-1)[1]), JSON.stringify(toasts.at(-1)));

  // ---- a worked seam comes back in a minute, not nine
  ok('a worked seam is bare for 60 s', RESPOND_MS === 60_000, `${RESPOND_MS} ms`);
  const realNow = Date.now;
  let clock = realNow();
  Date.now = () => clock;
  try {
    clock += 58_000;
    ok('it is still bare after 58 s', mines.nearest(P.x, P.z, 2.9, P.face) === null);
    clock += 3_000;
    const again = mines.nearest(P.x, P.z, 2.9, P.face);
    ok('and it is workable again a minute after it was broken', !!again && again.id === near.id, again ? again.kind : 'still bare');
  } finally { Date.now = realNow; }
}

/* ---------- 7. the lantern inside ---------- */
{
  const mine = mines.list.find((m) => m.key === found.key);
  P.x = mine.x; P.z = mine.z;
  mines.update(1 / 60, 0);
  ok('the lantern comes out inside', lanternCalls.at(-1) === true && mines.debug().lantern);
  P.x = mine.x + 40; P.z = mine.z + 40;
  mines.update(1 / 60, 0);
  ok('and goes away outside', lanternCalls.at(-1) === false && !mines.debug().lantern);
}

/* ---------- 8. nothing is built out of nowhere ---------- */
{
  P.x = found.x + 3000; P.z = found.z + 3000;
  for (let i = 0; i < 120; i++) mines.update(1 / 60, i * 16);
  ok('mines far behind are dropped', mines.list.every((m) => Math.hypot(m.x - P.x, m.z - P.z) < 700), `${mines.list.length} still built`);
}

/* ---------- 9. a mine on its way in goes up a part a frame, out of sight till whole ---------- */
{
  // stand ~200 m off a mine with nothing else close, so the scan queues it rather than building it at once
  const P0 = { x: found.x + 200, z: found.z };
  P.x = P0.x; P.z = P0.z;
  mines.update(1.6, 0); // a scan
  const queued = !mines.list.some((m) => m.key === found.key);
  ok('a mine 200 m off is not built in one go', queued);
  let frames = 0, worst = 0;
  while (!mines.list.some((m) => m.key === found.key) && frames < 400) {
    const t0 = performance.now();
    mines.update(1 / 60, frames * 16);
    worst = Math.max(worst, performance.now() - t0);
    frames++;
  }
  const m = mines.list.find((x) => x.key === found.key);
  ok('it is finished over a few frames', !!m && frames > 1, `${frames} frames, worst ${worst.toFixed(1)} ms`);
  ok('and shown once whole', !!m && m.g.visible && m.nodes.length > 0 && m.solids.length > 0);
  // the same again, but walk straight up to it before it is done: it is finished then and there
  P.x = found.x + 3000; P.z = found.z + 3000;
  mines.update(1.6, 0);
  P.x = P0.x; P.z = P0.z;
  mines.update(1.6, 0);
  P.x = found.x + 20; P.z = found.z;
  mines.update(1 / 60, 0);
  const m2 = mines.list.find((x) => x.key === found.key);
  ok('walking up to a half-built mine finishes it at once', !!m2 && m2.g.visible);
  ok('only one of it stands', mines.list.filter((x) => x.key === found.key).length === 1);
}

console.log(failed === 0 ? '\nall checks passed' : `\n${failed} check(s) failed`);
process.exit(failed ? 1 : 0);
