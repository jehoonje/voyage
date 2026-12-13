// Headless checks for the team's account (src/admin.js): the admin runs about twice as fast on foot, and nobody
// else does (other accounts, guests); walking and swimming stay as they were. The run is checked on the real
// player physics (src/physics.js) over the real terrain.
//
//   node tools/admin-test.mjs
import { isAdmin, runPaceFor, ADMIN_UIDS, ADMIN_RUN } from '../src/admin.js';
import { createPhysics, RUN, WALK, SWIM_DEPTH } from '../src/physics.js';
import { sample } from '../src/world.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const ADMIN = '2da9dde7-24d6-4c1e-b9a2-3aeafdeb5d66', OTHER = '0b3c1f9e-1111-4222-8333-944455556666';

/* ---------- who counts as the team ---------- */
ok('the admin account is the team', isAdmin(ADMIN));
ok('in capitals too', isAdmin(ADMIN.toUpperCase()));
ok('another account is not', !isAdmin(OTHER));
ok('a guest (no account) is not', !isAdmin(null) && !isAdmin(undefined) && !isAdmin('') && !isAdmin('g-abc123'));
ok('the admin list is one place and fixed', ADMIN_UIDS.length === 1 && Object.isFrozen(ADMIN_UIDS));

/* ---------- the run pace each of them gets ---------- */
ok('the admin runs twice as fast', runPaceFor(ADMIN, 1) === 2 && ADMIN_RUN === 2);
ok('on top of the land perks', Math.abs(runPaceFor(ADMIN, 1.05) - 2.1) < 1e-9);
ok('another account runs as usual', runPaceFor(OTHER, 1.05) === 1.05);
ok('a guest runs as usual', runPaceFor(null, 1) === 1);
ok('in the water the admin swims as usual', runPaceFor(ADMIN, 1, true) === 1);

/* ---------- on the real physics: top running speed over flat dry ground ---------- */
let spot = null;
for (let r = 0; r < 3000 && !spot; r += 15) for (let a = 0; a < 6.28 && !spot; a += 0.3) {
  const x = Math.cos(a) * r, z = Math.sin(a) * r, h0 = sample(x, z).h;
  if (h0 < 3) continue;
  let flat = true; // flat for 60 m east
  for (let d = 0; d <= 60 && flat; d += 5) flat = Math.abs(sample(x + d, z).h - h0) < 1.2 && sample(x + d, z).h > SWIM_DEPTH + 2;
  if (flat) spot = [x, z];
}
ok('found flat dry ground to run on', !!spot);
const phys = createPhysics({ nearestTree: () => null, hideTreesNear() {}, solidsNear(x, z, out) { out.length = 0; } }, { colliders: () => [] });
function topSpeed(uid, run = true) {
  const [x, z] = spot;
  const P = { x, z, y: sample(x, z).h, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, jumping: false, riding: false, pace: 1 };
  const DT = 1 / 60;
  for (let t = 0; t < 2; t += DT) { P.runPace = runPaceFor(uid, 1, P.swim); phys.step(P, DT, 1, 0, run); } // up to speed
  const x0 = P.x;
  for (let t = 0; t < 1; t += DT) { P.runPace = runPaceFor(uid, 1, P.swim); phys.step(P, DT, 1, 0, run); }
  return P.x - x0;
}
if (spot) {
  const a = topSpeed(ADMIN), o = topSpeed(OTHER), g = topSpeed(null);
  ok('another account runs at the usual speed', Math.abs(o - RUN) < RUN * 0.2, `${o.toFixed(2)} m/s (RUN ${RUN})`);
  ok('a guest runs at the same speed as another account', Math.abs(g - o) < 1e-9);
  ok('the admin runs about twice as fast', a / o > 1.8 && a / o < 2.2, `${a.toFixed(2)} vs ${o.toFixed(2)} m/s`);
  const aw = topSpeed(ADMIN, false), ow = topSpeed(OTHER, false);
  ok('walking stays the same for the admin', Math.abs(aw - ow) < 1e-9 && Math.abs(ow - WALK) < WALK * 0.2, `${aw.toFixed(2)} m/s`);
}

console.log(failed ? `\n${failed} FAILED` : '\nall admin checks passed');
process.exit(failed ? 1 : 0);
