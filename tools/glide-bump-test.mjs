// Headless checks for paragliding into things (src/glider.js): fly at a tree, a rock or a pillar and you glance off
// it and slide along it, never through it; fly over it and nothing happens. Also that the world hands the glider
// the right shapes (src/chunks.js obstaclesNear).
//
//   node tools/glide-bump-test.mjs
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { sample } from '../src/world.js';

// glider.js reaches progress.js and the save code, which want a page: just enough of one
globalThis.addEventListener ??= () => {};
globalThis.document ??= { getElementById: () => null, visibilityState: 'visible', addEventListener() {} };
const { createGlider } = await import('../src/glider.js');

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

/* somewhere over open, fairly level ground, well above the sea */
let spot = null;
for (let r = 0; r < 4000 && !spot; r += 20) for (let a = 0; a < 6.28 && !spot; a += 0.4) {
  const x = Math.cos(a) * r, z = Math.sin(a) * r, h = sample(x, z).h;
  if (h < 4) continue;
  let flat = true;
  for (let d = 0; d <= 40 && flat; d += 5) flat = Math.abs(sample(x, z + d).h - h) < 2;
  if (flat) spot = { x, z, h };
}
ok('found open ground to fly over', !!spot);

const scene = new THREE.Scene();
const models = { make: () => new THREE.Group() };
const fx = { smoke() { fx.puffs = (fx.puffs || 0) + 1; } };

/** fly north (+z) from the spot, 12 m up, at whatever obstacles say is there; record the closest the pilot came */
function fly(shapes, secs = 4, offset = 0.3) {
  const P = { x: spot.x + offset, z: spot.z, y: spot.h + 12, vx: 0, vz: 0, vy: 0, face: 0, grounded: false, swim: false };
  const glider = createGlider({ scene, P, progress: { state: { lvl: 10 } }, models, fx, obstacles: (x, z, out) => { out.length = 0; for (const s of shapes) out.push(s); return out; } });
  const up = glider.deploy();
  let worst = Infinity, t = 0;
  const DT = 1 / 60, v0 = [];
  for (; t < secs && glider.active; t += DT) {
    glider.update(DT, t * 1000, { x: 0, z: 1, mag: 1 }, false);
    v0.push(Math.hypot(P.vx, P.vz));
    for (const s of shapes) {
      if (P.y + 2.6 < s.y0 || P.y + 0.1 > s.y1) continue;
      worst = Math.min(worst, Math.hypot(P.x - s.x, P.z - s.z) - s.r);
    }
  }
  return { up, P, worst, active: glider.active, speeds: v0 };
}

if (spot) {
  const tall = { x: spot.x, z: spot.z + 14, r: 1.2, y0: spot.h - 1, y1: spot.h + 40, leafy: false };
  const a = fly([tall]);
  ok('the wing opens in the air', a.up);
  ok('flying straight at a pillar: never inside it', a.worst > 0.4, `closest ${a.worst.toFixed(2)} m from its side`);
  ok('it slides round and carries on past it', a.P.z > tall.z + 3 && a.active, `${(a.P.z - tall.z).toFixed(1)} m beyond`);
  ok('the hit costs speed', Math.min(...a.speeds.slice(30)) < Math.max(...a.speeds.slice(0, 30)) - 1, `${Math.min(...a.speeds.slice(30)).toFixed(1)} m/s at the slowest`);
  ok('a puff where it hit', fx.puffs > 0);

  const glance = fly([{ ...tall, x: spot.x + 1.4 }], 4, 0);
  ok('a glancing blow: you slide off its side and fly on past it', glance.worst > 0.4 && glance.P.z > spot.z + 17, `${(glance.P.x - spot.x).toFixed(2)} m aside`);
  ok('keeping most of your speed', Math.min(...glance.speeds) > Math.max(...glance.speeds) * 0.7, `${Math.min(...glance.speeds).toFixed(1)} of ${Math.max(...glance.speeds).toFixed(1)} m/s`);

  const low = fly([{ ...tall, y1: spot.h + 4 }]);
  ok('flying over something lower: nothing happens', Math.abs(low.P.x - (spot.x + 0.3)) < 0.05, `${(low.P.x - spot.x - 0.3).toFixed(3)} m off the line`);

  const crown = fly([{ x: spot.x, z: spot.z + 14, r: 2.5, y0: spot.h + 6, y1: spot.h + 14, leafy: true }]);
  ok('a tree\'s crown at your height turns you aside too', crown.worst > 0.4 && crown.P.z > spot.z + 17, `closest ${crown.worst.toFixed(2)} m`);
}

/* the shapes the world gives the glider */
const ch = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
ok('trees give their trunk and their crown, rocks and pillars their height', /obstaclesNear\(px, pz, out, reach = 9\)/.test(ch) && /OCCLUDERS\[t\.type\]/.test(ch) && /y1: s\.top < Infinity \? s\.top : g \+ 4\.5/.test(ch));
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
ok('the game\'s glider is given them', /createGlider\(\{[^}]*obstacles: \(x, z, out\) => world\.obstaclesNear\(x, z, out\)/.test(main));

/* the harness hangs where its seat carries you: your own wing's and another flyer's the same */
{
  const made = [], sc = new THREE.Scene(), P = { x: spot.x, z: spot.z, y: spot.h + 12, vx: 0, vz: 0, vy: 0, face: 0, grounded: false, swim: false };
  const g = createGlider({ scene: sc, P, progress: { state: { lvl: 10 } }, models: { make: () => { const m = new THREE.Group(); made.push(m); return m; } }, fx, obstacles: (x, z, out) => { out.length = 0; return out; } });
  g.deploy(); g.ghost();
  // the model's foot is at 0 and its seat ~0.07 m thick; seated in flyPose the thighs' underside is ~0.72 m under the shoulders (at -0.65 the legs came through)
  ok('the harness seat lies under the thighs, not through them', made.length === 2 && made.every((m) => m.position.y + 0.07 < -0.68 && m.position.y + 0.07 > -0.82), made.map((m) => m.position.y).join(' '));
}

console.log(failed ? `\n${failed} FAILED` : '\nall glide-bump checks passed');
process.exit(failed ? 1 : 0);
