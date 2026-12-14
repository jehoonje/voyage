// The house from outside (homes.js, physics.js): from tier 2 you walk up the porch steps to the door, no jump needed
// (and on a plot whose ground falls away in front, up the steps laid on down to it); the roofs are solid: a jump at the
// eaves stops at their edge instead of passing into the roof, and coming down from above you stand on it.
//   node tools/house-steps-test.mjs
import { houseSolids, houseCeilings, porchSteps, groundCheck } from '../src/homes.js';
import { createPhysics, jumpFor } from '../src/physics.js';
import { sample } from '../src/world.js';

let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

// a level, dry plot somewhere on the island (as a player would choose one)
let at = null;
for (let r = 40; r < 3000 && !at; r += 23) for (let a = 0; a < 6.28 && !at; a += 0.37) {
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  if (!groundCheck('house', x, z).ok) continue;
  let lo = Infinity, hi = -Infinity;
  for (let dx = -7; dx <= 7; dx += 1) for (let dz = -7; dz <= 7; dz += 1) { const h = sample(x + dx, z + dz).h; lo = Math.min(lo, h); hi = Math.max(hi, h); }
  if (hi - lo < 0.45) at = { x, z, y: sample(x, z).h };
}
ok('a level plot to build on', !!at, at ? `(${at.x.toFixed(0)}, ${at.z.toFixed(0)})` : '');

function setup(rec, ground = null) {
  const c = Math.cos(rec.face), s = Math.sin(rec.face);
  const w = (lx, lz) => ({ x: rec.x + lx * c + lz * s, z: rec.z - lx * s + lz * c });
  const loc = (x, z) => { const dx = x - rec.x, dz = z - rec.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; };
  const solids = houseSolids(rec.tier, rec.stage).map(([lx, lz, r, top]) => ({ ...w(lx, lz), r, top: rec.y + top })).concat(porchSteps(rec, ground || undefined));
  const ceils = houseCeilings(rec.tier, rec.stage);
  const phys = createPhysics({ solidsNear(x, z, out) { out.length = 0; } }, { colliders: () => [] });
  phys.setStatics(() => solids);
  phys.setCeilings((x, z) => { const l = loc(x, z); let b = Infinity; for (const [x0, x1, z0, z1, f] of ceils) if (l.x > x0 && l.x < x1 && l.z > z0 && l.z < z1) b = Math.min(b, rec.y + f(l.x, l.z)); return b; });
  const slabs = (x, z) => { const l = loc(x, z), out = []; for (const [x0, x1, z0, z1, f, t] of ceils) if (l.x > x0 && l.x < x1 && l.z > z0 && l.z < z1) { const u = rec.y + f(l.x, l.z); out.push({ under: u, top: u + t }); } return out; };
  phys.setRoofs(slabs);
  return { phys, w, loc, slabs };
}
const P0 = (x, z, y) => ({ x, z, y, vx: 0, vz: 0, vy: 0, face: Math.PI, grounded: true, swim: false, pace: 1 });
const DT = 1 / 60;

if (at) {
  /* ---------- up the porch steps ---------- */
  const rec = { x: at.x, z: at.z, y: at.y, face: 0.6, tier: 2, stage: 5 };
  const { phys, w, loc, slabs } = setup(rec);
  const start = w(0.55, 6.4), P = P0(start.x, start.z, sample(start.x, start.z).h);
  const fwd = { x: w(0.55, 0).x - w(0.55, 1).x, z: w(0.55, 0).z - w(0.55, 1).z }; // toward the door (-z in the house's frame)
  let maxRise = 0, prevY = P.y;
  for (let i = 0; i < 60 * 4; i++) { phys.step(P, DT, fwd.x, fwd.z, false); maxRise = Math.max(maxRise, P.y - prevY); prevY = P.y; }
  const l = loc(P.x, P.z);
  ok('walking at the porch: up the two steps onto the deck, no jump', Math.abs(P.y - (rec.y + 0.45)) < 0.03 && l.z < 4.1, `y ${(P.y - rec.y).toFixed(2)} over the plot, z ${l.z.toFixed(2)}`);
  ok('a stride at a time (no step more than 0.3 m)', maxRise < 0.3, `${maxRise.toFixed(2)} m`);
  ok('and on to the door', l.z < 3.0, `z ${l.z.toFixed(2)}`);

  /* ---------- a plot whose ground falls away in front ---------- */
  const low = (x, z) => { const q = loc(x, z); return rec.y - Math.max(0, Math.min(0.9, (q.z - 4.3) * 0.9)); }; // down 0.9 m in front
  const st = porchSteps(rec, low);
  ok('the ground falls away in front: more steps laid down to it', st.length >= 18, `${st.length / 3} more`);
  { // walk it with the physics on that ground (its own world height function: the steps' tops reach down to it)
    const phys2 = createPhysics({ solidsNear(x, z, out) { out.length = 0; } }, { colliders: () => [] });
    const solids = houseSolids(rec.tier, rec.stage).map(([lx, lz, r, top]) => ({ ...w(lx, lz), r, top: rec.y + top })).concat(st);
    phys2.setStatics(() => solids);
    const tops = st.map((s) => s.top - rec.y).filter((t, i) => i % 3 === 0);
    ok('each of them a short stride below the last', tops.every((t, i) => (i ? tops[i - 1] : 0.09) - t <= 0.1), tops.map((t) => t.toFixed(2)).join(' '));
  }

  /* ---------- the roofs ---------- */
  // a high jump at the eaves (a Lv.20 jump, 3.5 m), moving in under the roof: never into it
  for (const [lx, lz, dir, name] of [[1.25, 3.4, [0, -1], 'the front eave'], [5.2, 0.2, [-1, 0], 'the gable end'], [1.25, -3.4, [0, 1], 'the back eave']]) {
    const p = w(lx, lz), Q = P0(p.x, p.z, sample(p.x, p.z).h);
    Q.jumpH = jumpFor(20);
    const d = { x: w(lx + dir[0], lz + dir[1]).x - p.x, z: w(lx + dir[0], lz + dir[1]).z - p.z };
    phys.jump(Q);
    let inside = 0;
    for (let i = 0; i < 60 * 2; i++) {
      phys.step(Q, DT, d.x, d.z, true);
      if (slabs(Q.x, Q.z).some((r) => Q.y < r.top - 0.36 && Q.y + 1.72 > r.under + 0.03)) inside++;
    }
    const q = loc(Q.x, Q.z), onTop = slabs(Q.x, Q.z).some((r) => Math.abs(Q.y - r.top) < 0.05);
    ok(`a high jump at ${name}: never through the roof`, inside === 0, `${inside} frames in it`);
    ok(`  and either back on the ground outside or up on the roof`, onTop || (Q.y - sample(Q.x, Q.z).h < 0.05 && slabs(Q.x, Q.z).every((r) => Q.y + 1.72 <= r.under + 0.05)), `at (${q.x.toFixed(2)}, ${q.z.toFixed(2)}) y ${(Q.y - rec.y).toFixed(2)}`);
  }
  { // dropped onto the roof from above: lands on it
    const p = w(1.25, 0.6), Q = P0(p.x, p.z, rec.y + 7);
    Q.grounded = false;
    for (let i = 0; i < 60 * 2; i++) phys.step(Q, DT, 0, 0, false);
    const top = slabs(Q.x, Q.z)[0].top;
    ok('coming down onto the roof: standing on it, not through it', Math.abs(Q.y - top) < 0.05 && Q.grounded, `y ${(Q.y - rec.y).toFixed(2)} / roof ${(top - rec.y).toFixed(2)}`);
    // walking along it, down to the eave and off
    const d = { x: w(1.25, 1).x - p.x, z: w(1.25, 1).z - p.z };
    let through = 0;
    for (let i = 0; i < 60 * 2; i++) { phys.step(Q, DT, d.x, d.z, false); if (slabs(Q.x, Q.z).some((r) => Q.y < r.top - 0.36 && Q.y + 1.72 > r.under + 0.03)) through++; }
    ok('walking down the roof and off its eave: never sinking into it', through === 0, `ends ${(Q.y - rec.y).toFixed(2)} over the plot`);
  }
  { // on the porch deck, under the porch roof: room to walk and to jump (the head bumps the roof, nothing more)
    const p = w(-0.6, 3.2), Q = P0(p.x, p.z, rec.y + 0.45);
    for (let i = 0; i < 30; i++) phys.step(Q, DT, 0, 0, false);
    const d = { x: w(0.4, 3.2).x - p.x, z: w(0.4, 3.2).z - p.z }; // (one metre along it: a unit wish)
    const x0 = loc(Q.x, Q.z).x;
    for (let i = 0; i < 60; i++) phys.step(Q, DT, d.x, d.z, false);
    ok('along the porch under its roof: walking freely, on its boards all the way', loc(Q.x, Q.z).x - x0 > 1.6 && Math.abs(Q.y - rec.y - 0.45) < 0.02 && Math.abs(loc(Q.x, Q.z).z - 3.2) < 0.05, `${(loc(Q.x, Q.z).x - x0).toFixed(2)} m in a second`);
    { // the whole deck holds you: no gap to drop through anywhere on it
      let gaps = 0;
      for (let x = -1.2; x <= 3.8; x += 0.05) for (let z = 2.45; z <= 3.95; z += 0.05) {
        const q = w(x, z), R = P0(q.x, q.z, rec.y + 0.45);
        phys.step(R, DT, 0, 0, false);
        if (R.y < rec.y + 0.44) gaps++;
      }
      ok('anywhere on the porch deck: it holds you up', gaps === 0, `${gaps} spots to fall through`);
    }
    phys.jump(Q); let top = 0;
    for (let i = 0; i < 60; i++) { phys.step(Q, DT, 0, 0, false); top = Math.max(top, Q.y + 1.72); }
    const under = rec.y + houseCeilings(2, 5)[1][4](0, loc(Q.x, Q.z).z);
    ok('a jump on the porch: the head stops at its roof', top <= under + 0.06, `head ${(top - rec.y).toFixed(2)} / roof ${(under - rec.y).toFixed(2)}`);
  }
}
console.log(bad ? `\n${bad} of ${n} checks FAILED` : `\nall ${n} checks passed`);
process.exit(bad ? 1 : 0);
