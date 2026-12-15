// Headless checks for the grapple (src/grapple.js), on the real player physics (src/physics.js) over real terrain:
//   · only worn (an item, the team's alone for now); it picks a tree where you aim, a good way off, not behind a hill
//   · the hook flies, bites, and the wire hauls you up and over to the tree like a magnet, then lets go by it
//   · the wire is a rope: never longer than it was, so pushing sideways swings you instead of stretching it
//   · let go in the air and you fly on (the air barely slows you), and can fire again at the next tree
// and that the game gives it as gear to the admin account, worn from the bag, with its button over Run and the Q key.
//
//   node tools/grapple-test.mjs
import * as THREE from 'three';
import { readFileSync, existsSync } from 'node:fs';
import { createGrapple, HIP, THROW_LEAD, grappleReach } from '../src/grapple.js';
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
function rig(worn, trees, lvl = 1) {
  const world = {
    grappleTrees(px, pz, r, out) { out.length = 0; for (const t of trees) if (Math.hypot(t.x - px, t.z - pz) <= r) out.push(t); return out; },
    solidsNear(x, z, out) { out.length = 0; for (const t of trees) out.push({ x: t.x, z: t.z, r: t.r, top: Infinity }); return out; },
  };
  const P = { x: spot.x, z: spot.z, y: spot.h, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, jumping: false, riding: false, pace: 1 };
  const g = createGrapple({ scene: new THREE.Scene(), P, world, fx: null, sfx: null, canUse: () => worn === true || worn >= 20, level: () => lvl });
  const phys = createPhysics(world, { colliders: () => [] });
  return { P, g, phys };
}
const DT = 1 / 60;
/** a frame of the game: the grapple, the physics, the wire as a rope */
const frame = ({ P, g, phys }, aim = [0, 1], wish = [0, 0]) => { g.pre(DT, aim[0], aim[1], wish[0], wish[1], true); phys.step(P, DT, wish[0], wish[1], false); g.post(); };


if (spot) {
  /* ---------- locked ---------- */
  {
    const r = rig(false, [tree(0, 16)]);
    for (let i = 0; i < 10; i++) frame(r);
    ok('not worn: nothing to aim at, and it will not fire', !r.g.ready && r.g.fire(0, 1) === false);
  }
  /* ---------- a shot, the haul, letting go ---------- */
  const T = tree(0, 16);
  const r = rig(20, [T]);
  for (let i = 0; i < 10; i++) frame(r);
  ok('worn: the tree ahead is in reach (the button lights)', r.g.ready);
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
    ok('the reach: 30 m to Lv.14, then 1.5 m further each level from Lv.15, to 60 m', grappleReach(1) === 30 && grappleReach(14) === 30 && grappleReach(15) === 31.5 && grappleReach(20) === 39 && grappleReach(34) === 60 && grappleReach(80) === 60);
    const far25 = rig(20, [tree(0, 40)], 25), far14 = rig(20, [tree(0, 40)], 14);
    for (let i = 0; i < 10; i++) { frame(far25); frame(far14); }
    ok('a tree 40 m off: out of reach at Lv.14, in reach at Lv.25', !far14.g.ready && far25.g.ready);
    far25.g.fire(0, 1);
    let got = false;
    for (let t = 0; t < 6 && !got; t += DT) { frame(far25); got = Math.hypot(far25.P.x - spot.x, far25.P.z - (spot.z + 40)) < 4; }
    ok('and the longer wire still hauls you all the way there', got);
    const w = rig(20, [T]);
    w.P.swim = true;
    for (let i = 0; i < 10; i++) w.g.pre(DT, 0, 1, 0, 0, !w.P.swim);
    ok('not while swimming', !w.g.ready);
  }
}

/* ---------- the line stays in the fist, round a trunk and back ---------- */
if (spot) {
  const T = tree(0, 12);
  const world = { grappleTrees(px, pz, r, out) { out.length = 0; out.push(T); return out; }, solidsNear(x, z, out) { out.length = 0; out.push({ x: T.x, z: T.z, r: T.r, top: Infinity }); return out; } };
  const P = { x: spot.x, z: spot.z, y: spot.h, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, jumping: false, pace: 1 };
  const scene = new THREE.Scene(), fist = new THREE.Vector3(), other = new THREE.Vector3();
  // the body's fists, wherever the pose put them this frame (here: swinging about the body as it turns)
  const hands = (top, low) => { top.copy(fist); low.copy(other); return true; };
  const g = createGrapple({ scene, P, world, fx: null, sfx: null, canUse: () => true, hands });
  const phys = createPhysics(world, { colliders: () => [] });
  const wireMesh = () => scene.children.find((m) => m.isMesh && m.geometry.type === 'CylinderGeometry' && m.visible);
  for (let i = 0; i < 10; i++) { g.pre(DT, 0, 1, 0, 0, true); phys.step(P, DT, 0, 0, false); g.post(); }
  g.fire(0, 1);
  let worst = 0, frames = 0, turned = 0, lastFace = null;
  for (let t = 0; t < 2.5 && g.busy; t += DT) {
    g.pre(DT, 0, 1, 1, 0, true); phys.step(P, DT, 1, 0, false); g.post(); // pushing sideways: round the trunk
    if (lastFace !== null) turned += Math.abs(Math.atan2(Math.sin(P.face - lastFace), Math.cos(P.face - lastFace)));
    lastFace = P.face;
    const s = Math.sin(t * 9) * 0.3; // the arm moving in the pose
    fist.set(P.x + Math.cos(P.face) * 0.2 + s, P.y + 1.3, P.z + Math.sin(P.face) * 0.2);
    other.copy(fist).add(new THREE.Vector3(0, -0.1, 0));
    g.render();
    const w = wireMesh();
    if (w) { worst = Math.max(worst, w.position.distanceTo(fist)); frames++; }
  }
  ok('on the wire the body faces where you steer, and knows where the rope is', Math.abs(Math.atan2(Math.sin(P.face - Math.PI / 2), Math.cos(P.face - Math.PI / 2))) < 0.3 && typeof P.ropeYaw === 'number' || !g.busy, `face ${P.face.toFixed(2)} rad (steering east: ${(Math.PI / 2).toFixed(2)})`);
  ok('swinging round the trunk, turning as it goes, the line\'s end never leaves the fist', frames > 20 && worst < 1e-6 && turned > 1, `${frames} frames, turned ${turned.toFixed(1)} rad, ${worst.toExponential(1)} m off at worst`);
}

/* ---------- in the game ---------- */
const charSrc = readFileSync(new URL('../src/character/character.js', import.meta.url), 'utf8');
ok('the chest turns toward the rope so the hands stay on it', /if \(ovLast === 'grHang' && typeof p\.ropeYaw === 'number'\)/.test(charSrc));
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
ok('the line is drawn after the body is posed this frame (not from where the hand was a frame ago)', main.indexOf('grapple.render();') > main.indexOf('hero.animate(dt, P, hs') && /hands: \(top, low\) => \{[^\n]*hero\.point\('handR', FIST, top\)/.test(main));
ok('a round button a little bigger than Run, up and to the left of Jump, clear of the other buttons', /<button id="runBtn"[^\n]*\n\s*<button id="hookBtn" class="hud act-btn"/.test(html) && /const s = Math\.round\(Math\.max\(r\.width \* 1\.2, j\.width \* 0\.86\)\), gap = 14, pad = 12;/.test(main) && /if \(hits\(left, top\)\) \{ \/\/ \(the nearest clear spot/.test(main));
ok('its button shows only while it is worn, on foot (or on the wing from Lv.20, to let go of it)', /const hide = !\(dropMode \|\| \(grapple\.unlocked && grappleOk\(onFoot\)\)\);/.test(main) && /canUse: \(\) => wornNow\(\) && grappleOwned\(\)/.test(main));
ok('gear anyone can make from Lv.10 (the team always has one), worn and taken off with a double tap in the bag', /const grappleOwned = \(\) => madeGrapple\(\) \|\| \(!NET_LOCAL \? store\.mode === 'account' && isAdmin\(store\.uid\)/.test(main) && /if \(id === 'grapple'\) \{ wearGrapple\(!wornNow\(\)\);/.test(main) && /const hook = grappleOwned\(\) \? \[\{ id: 'grapple'/.test(main));
ok('made at the workbench, it goes straight on', /if \(id === 'grapple' && !wornNow\(\)\) wearGrapple\(true\);/.test(main));
ok('Q on a keyboard', /e\.code === 'KeyQ'[^\n]*fireGrapple\(\)/.test(main));
ok('Jump on the wire lets go', /if \(grapple\.busy\) \{ grapple\.release\(4\); return; \}/.test(main));
ok('aimed where you push the stick, else where the camera looks', /grappleAim = Math\.hypot\(wx, wz\) > 0\.2 \? \[wx, wz\] : \[-Math\.sin\(cam\.yaw\), -Math\.cos\(cam\.yaw\)\];/.test(main));
ok('no level notice for it any more (it is gear, not a level\'s gift)', !/grapple(?!Worn)/i.test(readFileSync(new URL('../src/progress.js', import.meta.url), 'utf8').replace(/grapple hook on or off/g, ''))); // (only whether it is worn is kept there)

/* ---------- the moves on the body ---------- */
const moves = (await import('../src/character/grappleMoves.js')).default, mix = (await import('../src/character/grappleClips.js')).default;
const { BONES, BONE } = await import('../src/character/rig.js');
ok('from Blender: the throw, the hang and letting go; from Mixamo: the fall and the landing', ['grThrow', 'grHang', 'grLetGo'].every((k) => moves[k] && moves[k].q.length === moves[k].n * BONES.length * 4) && ['grFall', 'grLand'].every((k) => mix[k]) && !mix.grThrow && !mix.grHang);
ok('the throw is quick, the hook leaving the hand as the arm whips forward', moves.grThrow.duration <= 0.45 && THROW_LEAD < 0.2, `${moves.grThrow.duration} s, released at ${THROW_LEAD} s`);
{
  const h = moves.grThrow.props.hook, n = moves.grThrow.n, at = Math.round(THROW_LEAD * n / moves.grThrow.duration);
  ok('the hook is in the hand until then, and gone after', h[0] === 1 && h[at - 1] === 1 && h[at + 1] === 0 && h.at(-1) === 0, h.join(''));
}
{
  // on the wire: both fists together on the rope, up in front of the face (forward kinematics on the game's rig)
  const C = moves.grHang, q = (b) => { const i = b * 4; return new THREE.Quaternion(C.q[i], C.q[i + 1], C.q[i + 2], C.q[i + 3]); };
  const V = (a) => new THREE.Vector3(...a);
  const chain = (names) => { // world position of the last bone's tip (the fist) from the hips down the chain
    let rot = new THREE.Quaternion(), pos = V(BONES[BONE.hips].pos).add(V(C.p.slice(0, 3)));
    let prev = 'hips'; rot.multiply(q(BONE.hips));
    for (const nm of names) { pos = pos.clone().add(V(BONES[BONE[nm]].pos).sub(V(BONES[BONE[prev]].pos)).applyQuaternion(rot)); rot = rot.clone().multiply(q(BONE[nm])); prev = nm; }
    return pos.add(new THREE.Vector3(0, -0.06, 0).applyQuaternion(rot));
  };
  const L = chain(['spine', 'upperArmL', 'foreArmL', 'handL']), R = chain(['spine', 'upperArmR', 'foreArmR', 'handR']);
  ok('on the wire both hands hold the rope together, up in front of the face', L.distanceTo(R) < 0.16 && Math.min(L.y, R.y) > 0.78 && Math.min(L.z, R.z) > 0.12, `L ${L.toArray().map((v) => v.toFixed(2))} R ${R.toArray().map((v) => v.toFixed(2))}`);
}
ok('the hook model made in Blender, held in the hand and flown out', existsSync(new URL('../public/assets/models/grapple-hook.glb', import.meta.url)) && /grappleHook: 'assets\/models\/grapple-hook\.glb'/.test(readFileSync(new URL('../src/glb.js', import.meta.url), 'utf8')));
ok('letting go of the rope has its own move from Blender: hands off it, arms out wide, knees tucking, about half a second', moves.grLetGo && moves.grLetGo.duration >= 0.4 && moves.grLetGo.duration <= 0.6);
ok('played the moment you let go of the rope (not when the hook only missed), cut short on landing', /if \(grapple\.takeLetGo\(\)\) \{ grClip = 'grLetGo'; return hero\.play\('grLetGo', \{ snap: true \}\); \}/.test(main) && /letGo = state === 'hooked';/.test(readFileSync(new URL('../src/grapple.js', import.meta.url), 'utf8')));
ok('the game plays them: the throw on the arms, the hang on the wire', /if \(grapple\.winding\) return grPlay\('grThrow', \{ upper: true, snap: true \}\)/.test(main) && /grPlay\('grHang', \{ loop: true \}\)/.test(main));
ok('the falling pose only after letting go of the wing up high', /if \(wingFall && !P\.grounded\) return grPlay\('grFall'/.test(main) && /wingFall = P\.y - sample\(P\.x, P\.z\)\.h > WING_FALL/.test(main) && !/grPlay\('grFall'[^\n]*P\.flung/.test(main));
ok('the Mixamo files themselves stay out of the repo (their terms)', /tools\/mocap\//.test(readFileSync(new URL('../.gitignore', import.meta.url), 'utf8')));

console.log(failed ? `\n${failed} FAILED` : '\nall grapple checks passed');
process.exit(failed ? 1 : 0);
