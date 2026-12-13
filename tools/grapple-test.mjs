// Headless checks for the grapple (src/grapple.js), on the real player physics (src/physics.js) over real terrain:
//   · from Lv.20 only; it picks a tree where you aim, a good way off, not behind a hill
//   · the hook flies, bites, and the wire hauls you up and over to the tree like a magnet, then lets go by it
//   · the wire is a rope: never longer than it was, so pushing sideways swings you instead of stretching it
//   · let go in the air and you fly on (the air barely slows you), and can fire again at the next tree
// and that the game gives it its button over Run, the Q key, and the Lv.20 notice.
//
//   node tools/grapple-test.mjs
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { createGrapple, GRAPPLE_LVL, HIP } from '../src/grapple.js';
import { createPhysics, RUN } from '../src/physics.js';
import { sample } from '../src/world.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

/* flat open ground, 60 m of it northward and 20 m either side */
let spot = null;
for (let r = 0; r < 5000 && !spot; r += 25) for (let a = 0; a < 6.28 && !spot; a += 0.35) {
  const x = Math.cos(a) * r, z = Math.sin(a) * r, h = sample(x, z).h;
  if (h < 3) continue;
  let flat = true;
  for (let dz = -10; dz <= 60 && flat; dz += 6) for (let dx = -20; dx <= 20 && flat; dx += 10) flat = Math.abs(sample(x + dx, z + dz).h - h) < 1.2;
  if (flat) spot = { x, z, h };
}
ok('found open, level ground', !!spot);

const tree = (dx, dz, top = 12) => ({ x: spot.x + dx, z: spot.z + dz, y: sample(spot.x + dx, spot.z + dz).h, top, r: 0.35, key: `${dx},${dz}` });
function rig(lvl, trees) {
  const world = {
    grappleTrees(px, pz, r, out) { out.length = 0; for (const t of trees) if (Math.hypot(t.x - px, t.z - pz) <= r) out.push(t); return out; },
    solidsNear(x, z, out) { out.length = 0; for (const t of trees) out.push({ x: t.x, z: t.z, r: t.r, top: Infinity }); return out; },
  };
  const P = { x: spot.x, z: spot.z, y: spot.h, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, jumping: false, riding: false, pace: 1 };
  const g = createGrapple({ scene: new THREE.Scene(), P, world, progress: { state: { lvl } }, fx: null, sfx: null });
  const phys = createPhysics(world, { colliders: () => [] });
  return { P, g, phys };
}
const DT = 1 / 60;
/** a frame of the game: the grapple, the physics, the wire as a rope */
const frame = ({ P, g, phys }, aim = [0, 1], wish = [0, 0]) => { g.pre(DT, aim[0], aim[1], wish[0], wish[1], true); phys.step(P, DT, wish[0], wish[1], false); g.post(); };

ok('it opens at Lv.20, the same in the game\'s level list', GRAPPLE_LVL === 20 && /GRAPPLE_LVL = 20;/.test(readFileSync(new URL('../src/progress.js', import.meta.url), 'utf8')));

if (spot) {
  /* ---------- locked ---------- */
  {
    const r = rig(19, [tree(0, 16)]);
    for (let i = 0; i < 10; i++) frame(r);
    ok('at Lv.19 nothing to aim at, and it will not fire', !r.g.ready && r.g.fire(0, 1) === false);
  }
  /* ---------- a shot, the haul, letting go ---------- */
  const T = tree(0, 16);
  const r = rig(20, [T]);
  for (let i = 0; i < 10; i++) frame(r);
  ok('at Lv.20 the tree ahead is in reach (the button lights)', r.g.ready);
  ok('it fires', r.g.fire(0, 1) === true && r.g.busy);
  let t = 0, bit = -1, top = 0, maxLen = 0, len0 = 0, gone = -1, minD = Infinity, ropeOk = true;
  for (; t < 5; t += DT) {
    frame(r);
    const d = r.g.debug;
    if (bit < 0 && d.state === 'hooked') { bit = t; len0 = d.len; }
    if (d.state === 'hooked') {
      const a = d.anchor, dist = Math.hypot(a.x - r.P.x, a.y - (r.P.y + HIP), a.z - r.P.z);
      if (dist > d.len + 0.05) ropeOk = false;
      maxLen = Math.max(maxLen, d.len);
      minD = Math.min(minD, Math.hypot(T.x - r.P.x, T.z - r.P.z));
    }
    top = Math.max(top, r.P.y - spot.h);
    if (bit >= 0 && gone < 0 && d.state === 'idle') { gone = t; break; }
  }
  ok('the arm swings, the hook flies out and bites a moment later', bit > 0.2 && bit < 0.4, `${bit.toFixed(2)} s`);
  ok('the wire hauls you off the ground and up toward it', top > 3, `up to ${top.toFixed(1)} m`);
  ok('fast, like a magnet: there in about a second', gone > 0 && gone - bit < 2, `${(gone - bit).toFixed(2)} s on the wire`);
  ok('a rope, never a spring: never further than its length, which only ever shortens', ropeOk && maxLen <= len0 + 1e-6);
  ok('it lets go by the tree, without going through it', minD > T.r + 0.3 && minD < 3, `closest ${minD.toFixed(2)} m`);
  ok('let go, you fly on with what you had (the air barely slows you)', r.P.flung && !r.P.hooked && Math.hypot(r.P.vx, r.P.vz, r.P.vy) > RUN);

  /* ---------- from tree to tree, in the air ---------- */
  {
    const T2 = tree(-2, 34);
    const q = rig(20, [T, T2]);
    q.g.fire(0, 1);
    let first = false, second = false, landedBetween = false;
    for (let s = 0; s < 6; s += DT) {
      frame(q);
      if (q.g.hooked) first = true;
      if (first && !q.g.busy && !second) {
        if (q.P.grounded) landedBetween = true;
        for (let i = 0; i < 8; i++) frame(q); // a beat in the air, then the next one
        second = q.g.fire(0, 1);
        if (!q.P.grounded && second) break;
      }
    }
    ok('let go in the air, the next tree takes the next wire', second && !landedBetween);
  }

  /* ---------- swinging: the stick pushes you about on the wire ---------- */
  {
    const side = (push) => {
      const q = rig(20, [tree(0, 22, 16)]);
      q.g.fire(0, 1);
      for (let s = 0; s < 0.7; s += DT) frame(q, [0, 1], [push, 0]);
      return q.P.x - spot.x;
    };
    const none = side(0), right = side(1), left = side(-1);
    ok('pushing sideways swings you that way (and the other way the other way)', right > none + 0.5 && left < none - 0.5, `${left.toFixed(2)} · ${none.toFixed(2)} · ${right.toFixed(2)} m`);
  }

  /* ---------- what it will not do ---------- */
  {
    const q = rig(20, [tree(0, -16)]);
    for (let i = 0; i < 10; i++) frame(q);
    ok('a tree behind you is not picked', !q.g.ready && q.g.fire(0, 1) === false);
    const far = rig(20, [tree(0, 40)]), near = rig(20, [tree(0, 3)]);
    for (let i = 0; i < 10; i++) { frame(far); frame(near); }
    ok('nor one out of reach, nor one right beside you', !far.g.ready && !near.g.ready);
    const w = rig(20, [T]);
    w.P.swim = true;
    for (let i = 0; i < 10; i++) w.g.pre(DT, 0, 1, 0, 0, !w.P.swim);
    ok('not while swimming', !w.g.ready);
  }
}

/* ---------- in the game ---------- */
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
ok('a small round button over Run', /<button id="runBtn"[^\n]*\n\s*<button id="hookBtn" class="hud act-btn"/.test(html) && /function placeHookBtn\(\)/.test(main));
ok('shown from Lv.20, on foot (and on the wing, to let go of it)', /hookBtn\.hidden = !grapple\.unlocked \|\| !\(grappleOk\(onFoot\) \|\| dropMode\);/.test(main));
ok('Q on a keyboard', /e\.code === 'KeyQ'[^\n]*fireGrapple\(\)/.test(main));
ok('Jump on the wire lets go', /if \(grapple\.busy\) \{ grapple\.release\(4\); return; \}/.test(main));
ok('aimed where you push the stick, else where the camera looks', /grappleAim = Math\.hypot\(wx, wz\) > 0\.2 \? \[wx, wz\] : \[-Math\.sin\(cam\.yaw\), -Math\.cos\(cam\.yaw\)\];/.test(main));
ok('the Lv.20 notice says so', /st\.lvl === GRAPPLE_LVL \? tt\('Now you can use the grapple/.test(readFileSync(new URL('../src/progress.js', import.meta.url), 'utf8')));

/* ---------- the moves on the body ---------- */
const clips = (await import('../src/character/grappleClips.js')).default;
ok('four moves: the throw, the hang, the fall, a hard landing', ['grThrow', 'grHang', 'grFall', 'grLand'].every((k) => clips[k] && clips[k].n > 0 && clips[k].q.length === clips[k].n * 16 * 4));
ok('on the wire the arms are up over the head', (() => {
  const q = clips.grHang.q, i = 4 * 4; // upperArmL, frame 0
  const v = new THREE.Vector3(0, -1, 0).applyQuaternion(new THREE.Quaternion(q[i], q[i + 1], q[i + 2], q[i + 3]));
  return v.y > 0.8;
})());
ok('the game plays them: throw on the arms, hang on the wire, fall when flung or falling fast, the landing out to its end', /if \(grapple\.winding\) return grPlay\('grThrow', \{ upper: true/.test(main) && /if \(grapple\.hooked\) return grPlay\('grHang', \{ loop: true \}\)/.test(main) && /grPlay\('grFall', \{ loop: true \}\)/.test(main) && /grClip = 'grLand'; hero\.play\('grLand'\);/.test(main));
ok('the Mixamo files themselves stay out of the repo (their terms)', /tools\/mocap\//.test(readFileSync(new URL('../.gitignore', import.meta.url), 'utf8')));

console.log(failed ? `\n${failed} FAILED` : '\nall grapple checks passed');
process.exit(failed ? 1 : 0);
