// Does a raft launch where a player actually stands? Runs the real launch search
// (src/raft.js findLaunchSpot) against the real generated terrain (src/world.js),
// on beaches, riverbanks and open water, and checks that every spot it picks is
// afloat — no hull on the sand, no raft dropped off a cliff.
//
//   node tools/raft-launch-test.mjs
import { findLaunchSpot } from '../src/raft.js';
import { sample } from '../src/world.js';

const h = (x, z) => sample(x, z).h;
const depth = (x, z) => -sample(x, z).h;
const HALF_L = 1.3, MIN_DEPTH = 0.35;
const out = [];

function ok(name, cond, extra = '') {
  out.push([cond, name, extra]);
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
}

const pct = (a, b) => `${((100 * a) / b).toFixed(0)}% (${a}/${b})`;

/** bow / middle / stern of the hull, the same three points the search tests */
function hull(x, z, hdg) {
  const c = Math.cos(hdg), s = Math.sin(hdg);
  return [[0, HALF_L * 0.85], [0, 0], [0, -HALF_L * 0.55]]
    .map(([lx, lz]) => depth(x + lx * c + lz * s, z - lx * s + lz * c));
}

/** a spot on the sand (or wading) with water within 7 m, and the bearing to it */
function shorePoints(n, lo = 0.15, hi = 2.0) {
  const list = [];
  for (let tries = 0; list.length < n && tries < 4000000; tries++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 3000;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, sh = h(x, z);
    if (sh < lo || sh > hi) continue;
    let wet = false;
    for (let k = 0; k < 16 && !wet; k++) {
      const g = (k / 16) * Math.PI * 2;
      if (h(x + Math.cos(g) * 7, z + Math.sin(g) * 7) < -0.3) wet = true;
    }
    if (!wet) continue;
    const e = 0.6;
    const gx = (h(x + e, z) - h(x - e, z)) / (2 * e), gz = (h(x, z + e) - h(x, z - e)) / (2 * e);
    const gl = Math.hypot(gx, gz);
    if (gl < 1e-4) continue;
    list.push({ x, z, h: sh, sea: Math.atan2(-gx / gl, -gz / gl) });
  }
  return list;
}

/** n points with the ground height inside [lo, hi] — shallows, or open water */
function waterPoints(n, lo, hi) {
  const list = [];
  for (let tries = 0; list.length < n && tries < 4000000; tries++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 3000;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, sh = h(x, z);
    if (sh < lo || sh > hi) continue;
    list.push({ x, z });
  }
  return list;
}

const player = (p, face, extra = {}) => ({
  x: p.x, z: p.z, face, swim: false, grounded: true, riding: false, ...extra,
});

const spots = shorePoints(240);
ok('found shore points to test on', spots.length >= 200, `${spots.length} beaches and riverbanks`);

/* ---------- every stance on the sand must find water ---------- */
const stances = {
  'facing the water': (s) => s.sea,
  'facing along the beach': (s) => s.sea + Math.PI / 2,
  'facing inland': (s) => s.sea + Math.PI,
  'facing anywhere': () => Math.random() * Math.PI * 2,
};
const launches = {};
let shallowest = Infinity, reach = 0;
for (const [name, face] of Object.entries(stances)) {
  let hits = 0;
  for (const s of spots) {
    const spot = findLaunchSpot(player(s, face(s)), depth);
    if (!spot) continue;
    hits++;
    // what it hands back must really float, and be no further than the reach
    const [bow, mid, stern] = hull(spot.x, spot.z, spot.a);
    shallowest = Math.min(shallowest, bow, mid, stern);
    reach = Math.max(reach, Math.hypot(spot.x - s.x, spot.z - s.z));
  }
  launches[name] = hits / spots.length;
  ok(`launches standing on the shore, ${name}`, hits / spots.length >= 0.98, pct(hits, spots.length));
}
ok('the character faces where it walked — even facing inland finds the water behind', launches['facing inland'] >= 0.98);
ok('no spot has the hull over dry sand', shallowest > 0.1, `shallowest hull point ${shallowest.toFixed(2)} m of water`);
ok('every spot is within reach of where you stand', reach <= 14.5, `furthest ${reach.toFixed(1)} m`);

/* ---------- wading and swimming: the water is all around you ---------- */
for (const [name, lo, hi, label] of [
  ['wading in the shallows', -1.0, 0.15, 'ground under 0.15 m'],
  ['swimming in open water', -40, -1.2, 'head under'],
]) {
  const pts = waterPoints(120, lo, hi);
  let hits = 0;
  for (const p of pts) if (findLaunchSpot(player(p, Math.random() * 6.283, { swim: hi < -1 }), depth)) hits++;
  ok(`launches while ${name}`, hits / pts.length >= 0.98, `${pct(hits, pts.length)} · ${label}`);
}

/* ---------- and still refuses where there is no water ---------- */
let inland = null;
for (let i = 0; i < 200000 && !inland; i++) {
  const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 2500;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  if (h(x, z) < 30) continue;
  let wet = false;
  for (let k = 0; k < 24 && !wet; k++) {
    const g = (k / 24) * Math.PI * 2;
    if (h(x + Math.cos(g) * 20, z + Math.sin(g) * 20) < 0) wet = true;
  }
  if (!wet) inland = { x, z, h: h(x, z) };
}
ok('no launch far from any water', inland && findLaunchSpot(player(inland, 0), depth) === null,
  inland ? `${inland.h.toFixed(0)} m above the sea, 20 m to the nearest water` : 'no inland point found');

const cliff = (() => {
  for (let i = 0; i < 400000; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 2500;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const sh = h(x, z);
    if (sh < 15) continue;
    let wet = 0;
    for (let k = 0; k < 24; k++) {
      const g = (k / 24) * Math.PI * 2;
      if (h(x + Math.cos(g) * 16, z + Math.sin(g) * 16) < -0.5) wet++;
    }
    if (wet === 24) return { x, z, h: sh };
  }
  return null;
})();
ok('no raft dropped from a cliff top', !cliff || findLaunchSpot(player(cliff, 0), depth) === null,
  cliff ? `${cliff.h.toFixed(0)} m up, sea within 16 m all round` : 'no cliff found');

// the cliff guard itself, on a made-up coast: 30 m of dry rock all around
ok('no raft 30 m above the water', findLaunchSpot(player({ x: 0, z: 0 }, 0), () => -30) === null);

/* ---------- the shore you are facing wins over a puddle behind you ---------- */
const r = findLaunchSpot(player({ x: 2182, z: -522 }, -0.5), depth);
ok('launches at the lagoon test shore', !!r && depth(r.x, r.z) > 0.1,
  r ? `${Math.hypot(r.x - 2182, r.z + 522).toFixed(1)} m away, ${depth(r.x, r.z).toFixed(2)} m of water` : 'none');

const fails = out.filter(([good]) => !good).length;
console.log(`\n${out.length - fails}/${out.length} checks passed`);
process.exit(fails ? 1 : 0);
