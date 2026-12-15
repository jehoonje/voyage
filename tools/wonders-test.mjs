// Headless checks for the wonders (src/wonders.js): the salt flat is a level white basin out in the desert, wet
// all night and through the sunrise and dry by day, with a shower before dark and clear skies after; the great
// falls stand on a raised tableland whose river spills over a tall rim into a pool that runs out to the sea.
//
//   node tools/wonders-test.mjs
import { sample, biome, groundColor, seasonPlace } from '../src/world.js';
import { SALT, saltAt, saltFlood, saltWeather, SALT_RAIN, FALLS, fallsWorld, rimS, fallsWater, fallsDist, RIVER, fallsFlow } from '../src/wonders.js';
import { meetingCamps } from '../src/hubs.js';
import { sitesWithin } from '../src/landmarks.js';
import { PERKS } from '../src/perks.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const hubD = (x, z) => Math.min(...meetingCamps().map((h) => Math.hypot(h.x - x, h.z - z)));

/* salt flat */
{
  const pts = [];
  for (let r = 0; r <= SALT.r - 60; r += 40) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; pts.push([SALT.x + Math.sin(a) * r, SALT.z + Math.cos(a) * r]); }
  ok('the salt flat is level', pts.every(([x, z]) => Math.abs(sample(x, z).h - SALT.h) < 0.01));
  ok('it is salt-flat ground, white, with nothing growing', pts.every(([x, z]) => { const s = sample(x, z); const c = groundColor(s, x, z, [0, 0, 0]); return biome(s) === 'salt' && c[0] > 0.8 && c[2] > 0.8; }));
  ok('no mine, ruin or lookout on it', ['mine', 'ruin', 'lookout'].every((k) => sitesWithin(k, SALT.x, SALT.z, SALT.r - 40).length === 0));
  ok('back to the land itself well outside', saltAt(SALT.x + SALT.r + 200, SALT.z) === 0 && biome(sample(SALT.x + SALT.r + 200, SALT.z)) !== 'salt');
  ok('far out: a journey for a traveller of Lv.20 or so (7–11 km from the plazas)', hubD(SALT.x, SALT.z) > 7000 && hubD(SALT.x, SALT.z) < 11000, `${hubD(SALT.x, SALT.z) | 0} m`);
  ok('a terrain of its own, with a perk', !!PERKS.salt);
  // the day on the salt flat (0 midnight, ~0.22 sunrise, ~0.78 sunset)
  ok('dry and white at noon', saltFlood(0.5) === 0 && saltFlood(0.6) === 0);
  ok('the shower comes before dark', saltWeather(0.65) === 'rain' && SALT_RAIN[1] < 0.75);
  ok('water stands on it by nightfall', saltFlood(0.76) > 0.95);
  ok('all night, and through the sunrise', [0.8, 0.9, 0, 0.1, 0.2, 0.24].every((t) => saltFlood(t) === 1));
  ok('clear skies all night and at sunrise (the stars to see in it)', [0.75, 0.85, 0.95, 0.05, 0.15, 0.22, 0.3].every((t) => saltWeather(t) === 'clear'));
  ok('it dries off slowly in the morning', saltFlood(0.3) > 0.6 && saltFlood(0.36) > 0.2 && saltFlood(0.36) < 0.8 && saltFlood(0.45) === 0);
  let up = true; for (let t = 0.27; t < 0.43; t += 0.01) if (saltFlood(t + 0.01) > saltFlood(t) + 1e-9) up = false;
  ok('drying never fills it again', up);
  ok('the sky goes its own way by day', saltWeather(0.5) === null);
}

/* great falls */
{
  const top = FALLS.lift + 0.4;
  const [lx, lz] = fallsWorld(rimS(0) - 12, 0), [fx, fz] = fallsWorld(rimS(0) + 6, 0);
  const above = sample(lx, lz), below = sample(fx, fz);
  ok('the river runs level up on the tableland', Math.abs(fallsWater(lx, lz) - top) < 0.01 && above.h < top && above.h > top - 1.5 && biome(above) === 'river');
  ok('a tall drop off the rim into a deep pool', below.h < -3 && top - below.h > 30, `${(top - below.h).toFixed(1)} m`);
  ok('the falls are wide', (() => { let n = 0; for (let t = -FALLS.hw + 4; t <= FALLS.hw - 4; t += 4) { const [x, z] = fallsWorld(rimS(t) - 8, t); if (sample(x, z).riv && fallsWater(x, z) > top - 0.1) n++; } return n >= 22; })());
  ok('dry cliffs either side of them', (() => { for (const t of [-FALLS.hw - 50, FALLS.hw + 50]) { const [ax, az] = fallsWorld(-10, t), [bx, bz] = fallsWorld(8, t); if (sample(ax, az).h - sample(bx, bz).h < 15) return false; } return true; })());
  // the pool opens downstream into water that reaches the sea: flood out through the water from the pool's middle
  let sea = -1;
  {
    const G = 6, [px, pz] = fallsWorld(rimS(0) + 20, 0), seen = new Set(), q = [[0, 0, 0]];
    while (q.length && sea < 0) {
      const [i, j, d] = q.shift(), key = i + ',' + j;
      if (seen.has(key) || d > 1200) continue;
      seen.add(key);
      const s0 = sample(px + i * G, pz + j * G);
      if (s0.h > -0.3) continue;
      if (biome(s0) === 'sea') { sea = d; break; }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) q.push([i + di, j + dj, d + G]);
    }
  }
  ok('the water below runs on to the sea', sea > 0, `${sea} m`);
  ok('the tableland is grass and wood, not rock (it is the land raised)', (() => { const [x, z] = fallsWorld(-200, 70), b = biome(sample(x, z)); return ['meadow', 'forest', 'jungle'].includes(b); })());
  ok('its banks are walkable (a gentle way up the sides)', (() => { for (let t = FALLS.ts; t < FALLS.ts + FALLS.ss; t += 3) { const [a, b] = fallsWorld(-200, t), [c, d] = fallsWorld(-200, t + 3); if (Math.abs(sample(a, b).h - sample(c, d).h) > 3 * 0.75) return false; } return true; })());
  ok('a place name and a roar', seasonPlace(fx, fz) === 'Great falls' && fallsDist(fx, fz) < 20);
  ok('a good way out: for a traveller of Lv.10 or so (3–5 km from the plazas)', hubD(FALLS.x, FALLS.z) > 3000 && hubD(FALLS.x, FALLS.z) < 5000, `${hubD(FALLS.x, FALLS.z) | 0} m`);
  // the river that feeds it: from its mouth on the sea bay all the way up to the rim, never broken
  {
    let prev = Infinity, broken = '', climbs = 0;
    for (let i = 1; i < RIVER.length - 1; i++) {
      const [x, z] = RIVER[i], wl = fallsWater(x, z), q = sample(x, z);
      if (wl < 0 || q.h > wl || biome(q) !== 'river') broken += ` ${i}`;
      if (wl > prev + 0.05) climbs++;
      prev = wl;
    }
    ok('a river runs up to the falls all the way from the sea', !broken, broken);
    ok('its surface rises steadily from the bay to the rim (no steps)', climbs === 0 && (() => { for (let i = 2; i < RIVER.length - 1; i++) { const a = fallsWater(...RIVER[i - 1]), b = fallsWater(...RIVER[i]); if (a - b > 3) return false; } return true; })());
    const [mx, mz] = RIVER[RIVER.length - 1];
    let sea = false; for (let a = 0; a < 6.28; a += 0.3) for (let r = 0; r <= 60; r += 10) if (biome(sample(mx + Math.cos(a) * r, mz + Math.sin(a) * r)) === 'sea') sea = true;
    ok('its mouth opens on the sea', sea);
    const [fx, fz] = fallsFlow(...RIVER[15]), [tx, tz] = [RIVER[14][0] - RIVER[15][0], RIVER[14][1] - RIVER[15][1]];
    ok('it flows toward the falls', fx * tx + fz * tz > 0);
  }
}

{
  const t0 = performance.now();
  for (let k = 0; k < 200000; k++) sample(SALT.x + (k % 400) * 3 - 600, FALLS.z + ((k / 400) | 0) * 3);
  const ms = performance.now() - t0;
  ok('the terrain is no slower to ask', ms < 1500, `${ms.toFixed(0)} ms / 200k`);
}
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
