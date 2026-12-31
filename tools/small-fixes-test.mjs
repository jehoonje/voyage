// Headless checks for a handful of small fixes:
//   · the grapple bites into a desert saguaro as well as a tree (chunks.js grappleTrees);
//   · its button is Run's size, over Jump, with clear space round the other buttons (tools/buttons-test.mjs lays them out);
//   · the grapple hook stays on when you come back (kept with the save, progress.js);
//   · a crocodile lies along the slope of the ground: on a bank or a hillside its head stays above the ground;
//   · no ride is called up, or kept, inside a home (a house's room, an igloo);
//   · the map's online count is not shown when you are the only one on (the admin always sees it).
//
//   node tools/small-fixes-test.mjs
import fs from 'fs';
import path from 'path';
import * as THREE from 'three';
import { sample } from '../src/world.js';
import { zoneOf } from '../src/zones.js';
import { createSwampLife } from '../src/swampLife.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const chunks = src('src/chunks.js'), main = src('src/main.js'), prog = src('src/progress.js'), veh = src('src/vehicles.js'), map = src('src/map.js'), css = src('src/style.css');

ok('a saguaro carries where it stands and how tall (for the hook)', /cactus: \{ y, h: CACTUS_H\[t\] \*/.test(chunks));
ok('and the grapple is offered it beside the trees', /grappleTrees[\s\S]{0,900}s\.cactus[\s\S]{0,300}out\.push\(\{ x: s\.x, z: s\.z, y: s\.cactus\.y, top: s\.cactus\.h/.test(chunks));
ok('the hook button: the size of Run, in its own place over Jump', /#hookBtn\{[^}]*width:58px;height:58px/.test(css) && /#hookBtn\{right:calc\(8px \+ var\(--sr\)\);bottom:calc\(136px \+ var\(--sb\)\)\}/.test(css));
ok('the grapple worn is kept with the save', /setGrappleWorn\(on\)/.test(prog) && /grappleWorn: st\.grappleWorn/.test(prog) && /typeof s\.grappleWorn === 'boolean'/.test(prog));
ok('and read back from it (on or off as you left it)', /wornNow = \(\) => \(progress\.state\.grappleWorn != null/.test(main) && /canUse: \(\) => wornNow\(\) && grappleOwned\(\)/.test(main));
ok('no ride inside a home: a house’s room or an igloo', /indoorsNow = \(\) => homes\.cabin\.placed \|\| homes\.inIgloo/.test(main) && /if \(indoors && indoors\(\)\)/.test(veh) && /vehicles\.setIndoors/.test(main));
ok('a ride brought in at the door is left', /if \(inNow && vehicles\.riding\) vehicles\.dismount\(\)/.test(main));
ok('the online count only when someone else is on (the admin always)', /showN = n > 1 \|\| \(extra\.isAdmin && extra\.isAdmin\(\)\)/.test(map) && /isAdmin: \(\) => store\.mode === 'account' && isAdmin\(store\.uid\)/.test(main));

/* a crocodile on a slope */
const box = (w, h, l) => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, l))); return g; };
const life = createSwampLife(new THREE.Scene(), { protos: { croc: box(0.6, 0.4, 3.4), heron: box(0.2, 1.1, 0.5), crane: box(2.2, 0.2, 0.8) } });
let spot = null, Z = null;
for (let j = -22; j < 22 && !spot; j++) for (let i = -22; i < 22 && !spot; i++) {
  const z = zoneOf(i, j); if (!z || z.kind !== 'swamp') continue;
  for (let k = 0; k < 600 && !spot; k++) {
    const a = k * 0.37, r = (k % 30) / 30 * (z.r - 25), x = z.x + Math.sin(a) * r, zz = z.z + Math.cos(a) * r;
    const h0 = sample(x, zz).h;
    if (h0 < 0.3) continue;
    for (let q = 0; q < 8; q++) { const g = sample(x + Math.sin(q * 0.785) * 1.4, zz + Math.cos(q * 0.785) * 1.4).h; if (Math.abs(g - h0) > 0.35) { spot = { x, z: zz, hdg: q * 0.785 }; Z = z; break; } }
  }
}
ok('a sloping bank to lay one on', !!spot);
if (spot) {
  const c = life.spawnHere('croc', spot.x, spot.z);
  c.sp = { ...c.sp, sight: 0 }; c.state = 'bask'; c.t = 99; c.hdg = c.want = spot.hdg;
  for (let t = 0; t < 3; t += 0.05) life.update(0.05, Date.now(), Z.x + 200, Z.z);
  const L = c.sp.length * 0.45, fx = Math.sin(c.hdg), fz = Math.cos(c.hdg);
  const headY = c.y - Math.sin(c.pitch) * L, tailY = c.y + Math.sin(c.pitch) * L;
  const gHead = sample(c.x + fx * L, c.z + fz * L).h, gTail = sample(c.x - fx * L, c.z - fz * L).h;
  ok('lying along the slope: its head does not sink into the ground', headY > gHead - 0.15 && tailY > gTail - 0.15, `head ${headY.toFixed(2)} over ${gHead.toFixed(2)}, tail ${tailY.toFixed(2)} over ${gTail.toFixed(2)}, pitch ${c.pitch.toFixed(2)}`);
}

console.log(failed ? `${failed} check(s) failed` : 'all passed');
process.exit(failed ? 1 : 0);
