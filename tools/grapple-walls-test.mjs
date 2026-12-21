// The grapple and walls (physics.js lineBlocked, moveTo, the short steps of a fast move): no tree hooked through a
// wall or a roof, and the wire draws you in only as far as the walls let it — the museum's, a mine's, a home's.
//   node tools/grapple-walls-test.mjs
import { readFileSync } from 'fs';
const { createPhysics } = await import('../src/physics.js');
const { sample } = await import('../src/world.js');
let n = 0, bad = 0;
const ok = (what, cond) => { n++; if (!cond) bad++; console.log((cond ? 'PASS  ' : 'FAIL  ') + what); };

// flat-ish ground somewhere, and a straight wall of circles across x = X (like the museum's: r 0.32, 0.38 apart)
let spot = null;
for (let r = 0; r < 5000 && !spot; r += 25) for (let a = 0; a < 6.28 && !spot; a += 0.35) {
  const x = Math.cos(a) * r, z = Math.sin(a) * r, h = sample(x, z).h;
  if (h < 3) continue;
  let flat = true;
  for (let dz = -20; dz <= 20 && flat; dz += 5) for (let dx = -20; dx <= 20 && flat; dx += 5) flat = Math.abs(sample(x + dx, z + dz).h - h) < 1.5;
  if (flat) spot = { x, z, h };
}
ok('found level ground', !!spot);
const X = spot.x + 5;
const wall = [];
for (let z = -10; z <= 10; z += 0.38) wall.push({ x: X, z: spot.z + z, r: 0.32, top: spot.h + 6 });
const world = { solidsNear: (x, z, out) => { out.length = 0; return out; } };
const phys = createPhysics(world, { colliders: () => [] });
phys.setStatics(() => wall);
const hy = spot.h + 1.35;

ok('a tree behind the wall: the line is blocked', phys.lineBlocked(spot.x, hy, spot.z, spot.x + 15, spot.h + 5, spot.z));
ok('a tree on this side: clear', !phys.lineBlocked(spot.x, hy, spot.z, spot.x - 15, spot.h + 5, spot.z));
ok('over the top of the wall: clear', !phys.lineBlocked(spot.x, spot.h + 7, spot.z, spot.x + 15, spot.h + 8, spot.z));

// a fast fling at the wall on a slow frame (a wire's 26 m/s at 15 fps): stopped, not through
const P = { x: spot.x, z: spot.z, y: spot.h + 2, vx: 26, vy: 0, vz: 0, grounded: false, jumping: true, hooked: true };
for (let i = 0; i < 20; i++) phys.step(P, 1 / 15, 0, 0, false);
ok('a fast move is stopped at a thin wall (short steps)', P.x < X);

// the wire drawing you through the wall (moveTo): stopped at it
const Q = { x: spot.x, z: spot.z, y: spot.h, vx: 0, vy: 0, vz: 0 };
phys.moveTo(Q, spot.x + 12, spot.h + 1, spot.z);
ok('drawn toward a point behind the wall: stopped at it', Q.x < X);

// under a roof (a mine's ceiling): no way up through it
const phys2 = createPhysics(world, { colliders: () => [] });
phys2.setCeilings((x, z) => (Math.hypot(x - spot.x, z - spot.z) < 4.9 ? spot.h + 2.9 : Infinity));
ok('from under a roof, a tree up and out through it: blocked', phys2.lineBlocked(spot.x, spot.h + 1.35, spot.z, spot.x + 12, spot.h + 9, spot.z));
const R = { x: spot.x, z: spot.z, y: spot.h, vx: 0, vy: 0, vz: 0 };
phys2.moveTo(R, spot.x + 1, spot.h + 6, spot.z);
ok('drawn up from under a roof: stays under it', R.y + 1.72 <= spot.h + 2.9 + 0.06);

// a roof's slab (the museum's deck): no line through it
const phys3 = createPhysics(world, { colliders: () => [] });
phys3.setRoofs((x, z) => (Math.abs(x - X - 5) < 5 && Math.abs(z - spot.z) < 5 ? [{ under: spot.h + 7, top: spot.h + 8 }] : []));
ok('through a roof slab: blocked', phys3.lineBlocked(spot.x, spot.h + 7.5, spot.z, spot.x + 20, spot.h + 7.5, spot.z));

const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), gr = readFileSync(new URL('../src/grapple.js', import.meta.url), 'utf8');
ok('the game hands the grapple the walls, and no grapple in a mine, a room or an igloo', /lineBlocked: \(ax, ay, az, bx, by, bz\) => physics\.lineBlocked/.test(main) && /moveTo: \(x, y, z\) => physics\.moveTo\(P, x, y, z\)/.test(main) && /!mines\.inside\(\) && !indoorsNow\(\)/.test(main));
ok('the grapple checks the wire every frame, and lets go when a wall comes between', /if \(walled\(hx, hy, hz, anchor\.x, anchor\.y, anchor\.z\)\) \{ release\(\); return; \}/.test(gr) && /if \(moveTo\) moveTo\(tx, ty, tz\)/.test(gr));

console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
