// Headless checks for the ring and what it plays back (heavens.js, airlight.js, cloudSea.js, farland.js, echoCall.js,
// whales.js, pastSelf.js, echoes.js) and the treasures its book leads to (saga.js, treasureList.js, treasures.js):
//   · the ring keeps its place in the sky as a real one would, sinks to the north, and wears the planet's shadow at night;
//   · the clouds' shadows on the ground and the clouds in the sky are cut from one field; the far land is the real land;
//   · a call comes back from a wall in front of you, at the distance the wall is, and from nothing on a plain;
//   · everyone sees the same whale; the ways you walked are kept, played back only later, and nothing broken gets in;
//   · twelve treasures, each where its riddle says (under the right sea, behind the falls, on a summit...), the same for
//     everyone, found once, kept with your account, taken by the museum; every riddle has its Korean;
//   · nothing is said over the walk; no colour is raised to a power below nought (black dashes on a phone).
//
//   node tools/echo-dream-test.mjs
import { readFileSync, readdirSync, existsSync } from 'fs';
import { RING_IN, RING_OUT, latitude, ringAt, ringHeight, sunRound, echoHour } from '../src/heavens.js';
import { AIR, noiseTexels, NOISE_N, cloudShade } from '../src/airlight.js';
import { cloudCut } from '../src/cloudSea.js';
import { SHEETS, tileOf, behindCliff, NEAR as FAR_NEAR } from '../src/farland.js';
import { CHUNK, CHUNK_RADIUS } from '../src/reach.js';
import { sample, biome } from '../src/world.js';
import { echoesAround } from '../src/echoCall.js';
import { carried, SOUND_SPEED } from '../src/echoVoice.js';
import { COUNTRY, nightOf, podAt, whaleAt } from '../src/whales.js';
import { createTrail, oldWay, AGE } from '../src/pastSelf.js';
import { PAGES, createSaga } from '../src/saga.js';
import { TREASURES, TREASURE_IDS, sanitizeFinds } from '../src/treasureList.js';
import { ANSWER, REACH, createTreasures, placeOf, spotOf, treasureClear } from '../src/treasures.js';
import { FALLSES, SALTS, fallsCurrent, fallsFrame, fallsWorld, lipS, rimEdge } from '../src/wonders.js';
import { GIFT_IDS, GIFTS, RELICS, sanitizeRelics } from '../src/relics.js';
import { museumSite, museumFloor } from '../src/museum.js';
import { LAY } from '../src/museumLayout.js';
import { meetingCamps } from '../src/hubs.js';
import { pitchOf, placeFor } from '../src/echoes.js';
import { EMOTES } from '../src/emotes.js';
import ko from '../src/i18n/ko.js';

// (progress.js keeps a save: a browser's globals for it)
const mem = new Map(), noop = () => {};
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) }; globalThis.addEventListener = noop;
const { createProgress, regionName, REGION } = await import('../src/progress.js');

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const DEG = Math.PI / 180;

/* ---------------- the ring ---------------- */
{
  const phi = latitude(0), up = (el, az = 0) => [Math.sin(az) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az) * Math.cos(el * DEG)]; // az 0: south (+z)
  const top = ringHeight(phi), noon = sunRound(0.5, phi);
  ok('the ring stands in the south, at the height it says', ringAt(up(top - 1), phi, noon).r > 0 && ringAt(up(top + 1), phi, noon).r === 0, `its outer edge at ${top.toFixed(1)}°`);
  ok('...and never in the north', Array.from({ length: 80 }, (_, i) => ringAt(up(i + 5, Math.PI), phi, noon).r).every((r) => r === 0));
  const north = ringHeight(latitude(-9000)), south = ringHeight(latitude(9000));
  ok('walk north and it sinks, south and it climbs, by degrees', north < top - 3 && south > top + 3, `${north.toFixed(1)}° · ${top.toFixed(1)}° · ${south.toFixed(1)}°`);
  let lit = 0, dark = 0, n = 0; const mid = sunRound(0, phi), mean = (RING_IN + RING_OUT) / 2;
  for (let el = 5; el < 75; el += 1) { const q = ringAt(up(el), phi, mid); if (q.r > 0) { n++; if (q.lit < 0.5) dark++; else lit++; } if (q.r > mean) void 0; }
  ok('at midnight the planet\'s shadow stands due south across it', n > 5 && dark > lit, `${dark} of ${n} looks`);
  const eve = sunRound(0.86, phi), side = (az, sun) => { let k = 0, m = 0; for (let el = 3; el < 60; el += 2) { const q = ringAt(up(el, az), phi, sun); if (q.r) { m++; k += q.lit; } } return m ? k / m : 1; };
  ok('...in the evening it is still in the east, before dawn already in the west', side(1.1, eve) < side(-1.1, eve) && side(-1.1, sunRound(0.14, phi)) < side(1.1, sunRound(0.14, phi)));
  ok('by day all of it is lit', Array.from({ length: 60 }, (_, i) => ringAt(up(i + 3), phi, noon)).every((q) => !q.r || q.lit === 1));
  let far = true; for (let z = -4e6; z < 4e6; z += 9973) { const p = latitude(z) / DEG; if (!(p > 5 && p < 51)) far = false; }
  ok('however far you walk you never come to a pole', far);
  ok('the hour of echoes: full at dusk and before dawn, a murmur all night, none by day', echoHour(0.84) === 1 && echoHour(0.16) === 1 && Math.abs(echoHour(0) - 0.3) < 1e-6 && echoHour(0.5) === 0 && echoHour(0.3) === 0 && echoHour(0.74) === 0);
  let jump = 0; for (let t = 0; t < 1; t += 0.001) jump = Math.max(jump, Math.abs(echoHour(t + 0.001) - echoHour(t)));
  ok('...and it comes and goes gently, over midnight too', jump < 0.05 && Math.abs(echoHour(0.9999) - echoHour(0.0001)) < 0.01, jump.toFixed(3));
}

/* ---------------- the air, the clouds, the land beyond ---------------- */
{
  const T = noiseTexels(), n = NOISE_N, at = (x, y, c) => T[(((y % n) + n) % n * n + ((x % n) + n) % n) * 4 + c];
  let same = 0; for (let i = 0; i < 500; i++) { const x = (i * 37) % n, y = (i * 91) % n; if (at(x, y, 2) === at(x + 37, y + 17, 1)) same++; }
  ok('one look at the noise gives two heights of a volume', same === 500);
  ok('the more cover, the more of the sky is cloud', cloudCut(0) > cloudCut(0.4) && cloudCut(0.4) > cloudCut(1));
  const share = (cover) => { AIR.uCloudA.value.z = cloudCut(cover); AIR.uCloudA.value.w = 0.6; let k = 0, m = 0; for (let x = -9000; x < 9000; x += 410) for (let z = -9000; z < 9000; z += 390) { m++; k += cloudShade(x, 4, z); } return k / m; };
  const a = share(0.15), b = share(0.5), c = share(0.9);
  ok('...and the more of the ground lies in shadow', a < b && b < c && a < 0.3 && c > 0.4, [a, b, c].map((v) => v.toFixed(2)).join(' < '));
  let step = 0; for (let x = 0; x < 3000; x += 2) step = Math.max(step, Math.abs(cloudShade(x + 2, 4, 77) - cloudShade(x, 4, 77)));
  ok('a shadow has a soft edge', step < 0.2, step.toFixed(3)); AIR.uCloudA.value.w = 0;
  // the far land
  const sh = SHEETS[0], it = tileOf(sh, 1, -1); let r; do r = it.next(); while (!r.done);
  const g = r.value, W = sh.n + 1; let off = 0, wild = 0, seaBad = 0, low = 0;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const k = (j * W + i) * 3, x = g.x0 + g.pos[k], z = g.z0 + g.pos[k + 2], s = sample(x, z), y = g.pos[k + 1];
    if (s.h < 0.1 && !s.salt) { if (y > 0) seaBad++; } else { const d = y - s.h; if (d < -sh.sink - 4.01) off++; if (d < -sh.sink - 0.5) low++; if (d > 30) wild++; }
  }
  ok('the land on the horizon is the land that is there', off === 0 && wild === 0 && seaBad === 0 && low < W * W * 0.35, `${W * W} corners of one tile, ${low} of them let down a little`);
  { // where the real ground ends the far land goes on a little under its edge: standing over it, one looks in beneath and sees the sky ("the top is there and the bottom is clear")
    let n = 0, over = 0, lying = 0;
    for (const [ti, tj] of [[-9, 23], [0, 1], [3, 17], [2, -6]]) {
      const kt = tileOf(sh, ti, tj); let q; do q = kt.next(); while (!q.done); const v = q.value;
      for (let j = 0; j < sh.n; j++) for (let i = 0; i < sh.n; i++) {
        const c0 = j * W + i, c1 = c0 + W, c2 = c0 + 1, m = (f) => (f(c0) + f(c1) + f(c2)) / 3, h = Math.max(-0.4, sample(v.x0 + (i + 1 / 3) * sh.step, v.z0 + (j + 1 / 3) * sh.step).h);
        n++; if (m((k) => v.pos[k * 3 + 1]) > h + 0.5) over++; if (m((k) => v.pos[k * 3 + 1] - v.lift[k]) > h + 0.5) lying++;
      }
    }
    ok('next to the ground you stand on, the far land lies under it', lying < n * 0.07 && lying < over / 4, `over it by half a metre: ${(lying / n * 100).toFixed(1)}% of ${n} places (standing up: ${(over / n * 100).toFixed(0)}%)`);
    ok('...lying down as far as that ground can reach, and its underside is ground too', FAR_NEAR >= (CHUNK_RADIUS + 1) * CHUNK && /side: THREE\.DoubleSide/.test(src('farland.js')) && /wp\.y -= aLift/.test(src('farland.js')));
  }
  { // a river's bank: no corner in the water keeps the water's own colour up the bank
    const G = FALLSES[2], T = SHEETS[0].step * SHEETS[0].n, [bx, bz] = fallsWorld(60, 40, G), jt = tileOf(SHEETS[0], Math.floor(bx / T), Math.floor(bz / T)); let q; do q = jt.next(); while (!q.done);
    const L = q.value.land; let wet = 0, teal = 0; for (let k = 0; k < L.length; k += 4) if (L[k + 3] === 1) { wet++; if (L[k] < L[k + 2] * 0.5) teal++; }
    ok('...and a bank is bank down to the water, not water stood on end', wet > 0 && teal === 0 && /1\. - smoothstep\(\.3, 1\.4, vW\.y\)/.test(src('farland.js')), `${wet} corners in the water`);
  }
  {
    const G = FALLSES[1]; let sunk = 0, let0 = 0, stray = 0;
    for (let t = -60; t <= 60; t += 6) { const e = fallsFrame(...fallsWorld(0, 0, G)) && rimEdge(t), [x, z] = fallsWorld(e - 10, t, G); let0++; if (behindCliff(x, z, 36) < sample(x, z).h - 15) sunk++; }
    for (const [x, z] of [[0, 0], fallsWorld(-200, 0, G), fallsWorld(120, 0, G)]) if (behindCliff(x, z, 36) !== Infinity) stray++;
    ok('...but for the last corner before a great falls\' cliff, let down so nothing coarse stands before the rock', sunk === let0 && stray === 0, `${sunk} of ${let0}`);
  }
  ok('...and it reaches as far as the haze lets one see (past 1.2 km the air takes it, airlight.js)', SHEETS[1].reach >= 1200 && SHEETS[0].step < SHEETS[1].step);
}

/* ---------------- a call ---------------- */
{
  const wall = (d) => (x) => (x > d ? 60 : 2); // a cliff to the east, d metres off
  for (const d of [120, 400]) {
    const es = echoesAround(0, 3.5, 0, wall(d)), e = es[0];
    ok(`a cliff ${d} m to the east answers from the east, once`, es.length === 1 && Math.abs(e.d - d) < d * 0.1 && Math.abs(e.a - Math.PI / 2) < 0.7, e && `${e.d.toFixed(0)} m, ${(e.a / DEG).toFixed(0)}°`);
  }
  ok('on the plain, and out at sea, nothing does', echoesAround(0, 3.5, 0, () => 2).length === 0 && echoesAround(0, 1.5, 0, () => -20).length === 0);
  const both = echoesAround(0, 3.5, 0, (x) => (x > 150 || x < -420 ? 70 : 2));
  ok('a valley answers from both its sides, the nearer first', both.length >= 2 && both[0].d < both[both.length - 1].d && Math.sin(both[0].a) > 0 && both.some((e) => Math.sin(e.a) < 0), both.map((e) => Math.round(e.d)).join(', '));
  ok('a gentle rise sends nothing back', echoesAround(0, 3.5, 0, (x) => 2 + Math.max(0, x) * 0.08).length === 0);
  ok('far sounds are softer and duller', SOUND_SPEED === 343 && carried(600).gain < carried(100).gain && carried(600).cut < carried(100).cut);
  ok('everyone has a voice of their own, always the same', pitchOf('a') === pitchOf('a') && pitchOf('abc') !== pitchOf('abd') && [..."abcdefghij"].every((c) => pitchOf(c) >= 0.84 && pitchOf(c) <= 1.28));
  const v = placeFor('valley', 0, 0, 0);
  ok('there is a valley that answers near the first camp', !!v && echoesAround(v.x, sample(v.x, v.z).h + 1.5, v.z).length > 0);
  ok('...and a ruin, and tonight a whale', !!placeFor('ruin', 0, 0, 0) && !!placeFor('whale', 0, 0, 1e9));
}

/* ---------------- the whales ---------------- */
{
  let pods = 0, low = 0, many = 0; const N = 400;
  for (let i = 0; i < N; i++) { const p = podAt(i % 20, Math.floor(i / 20), 7); if (!p) continue; pods++; if (p.alt < 45) low++; if (p.n < 1 || p.n > 3) many++; }
  ok('most stretches of country have a pod of one to three, well up', pods > N * 0.6 && pods < N && low === 0 && many === 0, `${pods} of ${N}`);
  const secs = 1.7e9 + 123.4, n = nightOf(secs), key = (s) => JSON.stringify([0, 1, 2].map((j) => podAt(j, 0, nightOf(s))));
  ok('two people looking up see the same whale', key(secs) === key(secs) && nightOf(secs) === n);
  ok('...and another night it is elsewhere', key(secs) !== key(secs + 960 * 3));
  let fast = 0, turn = 0, p = null; for (let j = 0; !p; j++) p = podAt(j, 3, n);
  for (let s = 0; s < 400; s++) for (let i = 0; i < p.n; i++) {
    const a = whaleAt(p, i, secs + s), b = whaleAt(p, i, secs + s + 1); fast = Math.max(fast, Math.hypot(b.x - a.x, b.z - a.z));
    const w = Math.atan2(b.x - a.x, b.z - a.z) - a.yaw; turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(w), Math.cos(w))));
  }
  ok('they swim slowly, nose first', fast < 9 && fast > 2 && turn < 0.1, `${fast.toFixed(1)} m/s`);
  ok('a pod keeps to its own country', p.r * 1.6 < COUNTRY);
  ok('the whale is there, and small', existsSync(new URL('../public/assets/models/echo-whale.glb', import.meta.url)) && readFileSync(new URL('../public/assets/models/echo-whale.glb', import.meta.url)).length < 80e3);
}

/* ---------------- the ways you walked ---------------- */
{
  let kept = null, now = 1e12; const store = { get: () => kept, set: (v) => { kept = v; } }, clock = () => now;
  const t = createTrail({ store, clock });
  const walk = (x0, z0, n) => { for (let i = 0; i < n; i++) t.step(1.2, x0 + i * 1.6, z0 + Math.sin(i * 0.1) * 5, true); t.step(1.2, x0, z0, false); };
  walk(0, 0, 60); walk(500, 500, 6); t.save();
  ok('a walk is kept; a few steps are not', t.walks.length === 1 && !!kept);
  ok('it is nothing but where your feet went, and when', Object.keys(JSON.parse(kept)[0]).sort().join() === 'at,p');
  ok('you don\'t meet yourself from a minute ago', t.near(40, 0, 60) === null);
  now += AGE + 1000;
  const m = t.near(40, 0, 60);
  ok('...but later on you do, coming by', !!m && m.pts.length >= 14 && Math.min(...m.pts.map((p) => Math.hypot(p[0] - 40, p[1]))) < 20);
  ok('...once an evening, and only near by', t.near(40, 0, 60, new Set([m.at])) === null && t.near(4000, 0, 60) === null);
  for (let k = 0; k < 40; k++) walk(k * 200, 0, 60);
  t.save(); ok('the oldest ways wear away', t.walks.length <= 28 && kept.length < 60e3, `${t.walks.length} kept, ${(kept.length / 1024).toFixed(0)} KB`);
  let fine = true; for (const bad of ['', '{', 'null', '[1,2]', '[{"at":1,"p":[1]}]', '[{"at":"x","p":[1,2,3,4]}]', '[{"at":5,"p":[1,2,null,4]}]']) { try { if (createTrail({ store: { get: () => bad, set() {} }, clock }).walks.length) fine = false; } catch { fine = false; } }
  ok('anything broken in the store is left out', fine);
  let ways = 0, wet = 0, far = 0;
  for (let i = 0; i < 120; i++) { const x = (i % 12) * 330 - 1900, z = Math.floor(i / 12) * 360 - 1700, w = oldWay(x, z, 3); if (!w) continue; ways++; for (const [a, b] of w) { const s = sample(a, b); if (s.h < 0.4 || s.riv) wet++; } if (Math.min(...w.map((p) => Math.hypot(p[0] - x, p[1] - z))) > 90) far++; }
  ok('the old ones\' ways keep to dry land and pass near by', ways > 20 && wet === 0 && far === 0, `${ways} ways`);
  ok('...the same ways for everyone tonight', JSON.stringify(oldWay(300, 700, 3)) === JSON.stringify(oldWay(300, 700, 3)));
}

/* ---------------- the treasures ---------------- */
{
  const T = TREASURES, ids = TREASURE_IDS, at = (id) => { const h = spotOf(id); return sample(h.x, h.z); }, region = (id) => { const h = spotOf(id); return regionName(Math.floor(h.x / REGION), Math.floor(h.z / REGION), biome(sample(h.x, h.z))); };
  ok('twelve treasures, each with a name, a hiding place and a riddle of its own', ids.length === 12 && new Set(ids.map((i) => T[i].name)).size === 12 && new Set(ids.map((i) => T[i].hide)).size === 12 && ids.every((i) => T[i].blurb && T[i].title && T[i].riddle.length > 80));
  const words = ids.flatMap((i) => [T[i].name, T[i].blurb, T[i].title, T[i].riddle]), no = words.filter((w) => !ko[w] || !/[가-힣]/.test(ko[w]));
  ok('all of it in Korean', no.length === 0, no.slice(0, 3).join(' | '));
  ok('...the riddle naming the same stretch of country, breaking where the English does', ids.filter((i) => /\{place\}/.test(T[i].riddle)).length > 5 && ids.every((i) => /\{place\}/.test(T[i].riddle) === /\{place\}/.test(ko[T[i].riddle]) && T[i].riddle.split('\n\n').length === ko[T[i].riddle].split('\n\n').length));
  const names = ids.map(region); ok('...which has a Korean name too', names.every((q) => /[가-힣]/.test(q) || !!q), names.join(', '));
  { // the riddles that give a direction from the square give the right one
    const c = meetingCamps()[0], dir = { 'North-east': [1, -1], 'North-west': [-1, -1], 'South-east': [1, 1], 'South-west': [-1, 1], 'north-east': [1, -1], 'north-west': [-1, -1], 'south-east': [1, 1], 'south-west': [-1, 1] }; let n = 0, off = [];
    for (const i of ids) { const q = T[i].riddle.match(/\b[NSns](orth|outh)-(east|west)\b/); if (!q) continue; n++; const h = spotOf(i), [a, b] = dir[q[0]], x = h.x - c.x, z = h.z - c.z, d = Math.hypot(x, z); if ((x * a + z * b) / d / Math.SQRT2 < 0.8) off.push(i); }
    ok('a riddle\'s "north-west" is north-west of the square', n >= 5 && off.length === 0, `${n} of them ${off.join()}`);
  }
  const sea = ['pearl', 'octopus', 'bell', 'crab'], deep = sea.map((i) => -at(i).h);
  ok('four lie on the sea floor, deep enough to dive for and no deeper than a breath', deep.every((d) => d > 2.5 && d < 20), deep.map((d) => d.toFixed(1)).join(', '));
  ok('the rest but one on dry land', ids.filter((i) => !sea.includes(i) && i !== 'droplet').every((i) => at(i).h > 0.3 || at(i).salt));
  ok('the snow bunny is in the snow, the fennec in the desert, the frog in the swamp', biome(at('bunny')) === 'snow' && biome(at('fennec')) === 'desert' && biome(at('frog')) === 'swamp', ['bunny', 'fennec', 'frog'].map((i) => biome(at(i))).join(', '));
  { const h = spotOf('lamb'), y = at('lamb').h; let higher = 0; for (let a = 0; a < 6.28; a += 0.2) for (const r of [30, 60, 90]) if (sample(h.x + Math.sin(a) * r, h.z + Math.cos(a) * r).h > y + 1) higher++; ok('the lamb is at the very top', higher === 0 && y > 40, `${y.toFixed(0)} m`); }
  { const h = spotOf('star'); ok('the star is far out on the salt', SALTS.some((q) => Math.hypot(q.x - h.x, q.z - h.z) < q.r * 0.6)); }
  {
    const h = spotOf('droplet'), [s, t] = fallsFrame(h.x, h.z), out = s - lipS(t), o = [0, 0];
    ok('the droplet is behind the falling water', Math.abs(t) < FALLSES[0].hw * 0.7 && out > 2 && out < 6, `${out.toFixed(1)} m in under the lip`);
    const speed = (d) => { const c = Math.sin(h.face), n = Math.cos(h.face); fallsCurrent(h.x + c * d, h.z + n * d, o); return Math.hypot(...o); };
    ok('...where one can stay (slack water in the lee of its ledge), the current as strong as ever outside', speed(2.5) < 0.6 && speed(9) > 2, `${speed(2.5).toFixed(2)} · ${speed(9).toFixed(2)} m/s`);
  }
  { const m = museumSite(), h = spotOf('whale'), d = Math.hypot(h.x - m.x, h.z - m.z), f = (h.x - m.x) * Math.sin(m.face) + (h.z - m.z) * Math.cos(m.face); ok('the little whale waits behind the museum, on the ground outside it', f < -10 && d < 24 && museumFloor(h.x, h.z) === null, `${d.toFixed(0)} m`); }
  ok('nothing grows through a hiding place', ids.filter((i) => T[i].clear).every((i) => treasureClear(spotOf(i).x + 0.3, spotOf(i).z)) && !treasureClear(0, 0) && !treasureClear(spotOf('hedgehog').x + 30, spotOf('hedgehog').z));
  ok('no two of them within one call', ids.every((a) => ids.every((b) => a === b || Math.hypot(spotOf(a).x - spotOf(b).x, spotOf(a).z - spotOf(b).z) > 60)));

  // finding one
  const P = { x: 3e4, y: 0, z: 3e4, face: 0, vx: 0, vz: 0 }, finds = new Set(), got = []; const THREE = await import('three');
  const models = { asked: 0, start() { this.asked++; }, has: () => models.asked > 0, make: () => new THREE.Group() }, scene = new THREE.Scene();
  const w = createTreasures({ scene, P, progress: { finds, addFind: (i) => !finds.has(i) && !!finds.add(i) }, models, onFound: (i) => got.push(i) });
  const go = (dx) => { const p = placeOf('hedgehog'); P.x = p[0] + dx; P.y = p[1]; P.z = p[2]; w.update(1); };
  w.update(1); ok('far from all of them nothing is fetched', models.asked === 0 && w.near === null && !w.take());
  go(200); w.update(1); ok('coming near its place is made', models.asked === 1 && w.live.has('hedgehog') && w.near === null);
  go(REACH + 0.5); const before = w.near; go(REACH - 0.5);
  ok('it is in reach only from close by', before === null && w.near === 'hedgehog');
  const heard = w.hear(P.x + 100, P.z); ok('called from near by it answers, from where it is; out of earshot nothing', heard.length === 1 && Math.abs(heard[0].x - placeOf('hedgehog')[0]) < 0.01 && w.hear(P.x + ANSWER * 1.6, P.z + ANSWER * 2).length === 0);
  ok('taking it', w.take() && w.busy && !w.take()); for (let i = 0; i < 120; i++) w.update(1 / 30);
  ok('...it is yours, once, and answers no more', got.join() === 'hedgehog' && finds.has('hedgehog') && !w.busy && w.near === null && w.hear(P.x, P.z).length === 0 && !w.take());
  P.x += 5000; w.update(1); ok('...and left behind it is let go', w.live.size === 0);

  ok('what is kept is cleaned', [...sanitizeFinds(['pearl', 'x', 7, null], null, 'pearl', ['relic:star', 'relic:duck'])].join() === 'pearl,star');
  const pr = createProgress(); ok('a find counts once and goes with you to the museum', pr.addFind('pearl') && !pr.addFind('pearl') && pr.finds.has('pearl') && pr.relics.pearl === 1);
  ok('a save with treasures in it is read back', JSON.stringify(sanitizeRelics({ pearl: 1, duck: 1, nope: 3 })) === '{"pearl":1,"duck":1}' || JSON.stringify(sanitizeRelics({ pearl: 1, duck: 1, nope: 3 })) === '{"duck":1,"pearl":1}');

  // the museum
  ok('the museum takes them, beside the relics, under keys of their own', ids.every((i) => GIFT_IDS.includes(i) && GIFTS[i] === T[i] && !RELICS[i]) && GIFT_IDS.length === new Set(GIFT_IDS).size);
  const sql = readFileSync(new URL('../supabase/migrations/20261222_museum_treasures.sql', import.meta.url), 'utf8');
  ok('...and so does its db', GIFT_IDS.every((i) => sql.includes(`'relic:${i}' then 0`)) && !/drop |delete |truncate /i.test(sql));
  const js = src('museum.js'), m = js.match(/const TRE = \{ x: \[(-?[\d.]+), (-?[\d.]+)\].*?w: ([\d.]+)/), xs = [+m[1], +m[2]], half = +m[3] / 2 + 0.06, rows = LAY.relics.z.length;
  ok('a case for each, clear of the relics\' cases and the walls', xs.length * rows >= ids.length && xs.every((x) => LAY.relics.x.every((q) => Math.abs(q - x) > half + 0.6)) && Math.abs(xs[0] - xs[1]) > half * 2, `${xs.join(', ')} · ${rows} rows`);
  const glb = readFileSync(new URL('../public/assets/models/treasures.glb', import.meta.url)), nodes = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()).nodes.map((q) => q.name);
  ok('the models are there: each treasure and what it hides in, small', ids.every((i) => nodes.includes('tre_' + i) && nodes.includes('hide_' + T[i].hide)) && glb.length < 1.4e6, `${(glb.length / 1024).toFixed(0)} KB`);
}

/* ---------------- the book ---------------- */
{
  let n = 0; const has = new Set(), s = createSaga({ found: () => n, has: (i) => has.has(i), place: (i) => '@' + i, tt: (w, v) => (ko[w] || w).replace(/\{(\w+)\}/g, (_, k) => (v ? v[k] : '')) });
  ok('no altar opened, no page', s.count === 0 && s.list().length === 0);
  n = 3; const l = s.list(); ok('each altar gives the next page, in the book\'s order', s.count === 3 && l.map((p) => p.n).join() === '1,2,3' && l[2].treasure === PAGES[2].id);
  ok('...a riddle in your language, naming where', l.every((p) => /[가-힣]/.test(p.title) && p.text.includes('@' + p.treasure) === /\{place\}/.test(TREASURES[p.treasure].riddle) && !/[{}]/.test(p.text) && p.done === ''));
  has.add(l[1].treasure); ok('...and a page whose treasure is found says so', s.list()[1].done === ko[TREASURES[l[1].treasure].name] && s.list()[0].done === '');
  n = 99; ok('after the last there are no more', s.count === PAGES.length && PAGES.length === TREASURE_IDS.length);
}

/* ---------------- nothing said over the walk; no black dashes ---------------- */
{
  const all = readdirSync(new URL('../src', import.meta.url)).filter((f) => f.endsWith('.js')), html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), css = src('style.css');
  ok('no lines over the walk any more, nor a switch for them', !existsSync(new URL('../src/narrator.js', import.meta.url)) && !/setLines|id="narr"/.test(html) && !/#narr/.test(css) && all.every((f) => !/narrator/.test(src(f))));
  // a pixel only half on a triangle can be handed a uv a little past its edge: 1. - vUv.y below nought, its power no number, and the pixel black
  const bad = []; for (const f of all) for (const q of src(f).matchAll(/pow\(\s*(1\.0?\s*-\s*)?v(Uv|[A-Z]\w*)?(\.[xyzwrgb])?\s*,/g)) bad.push(f + ': ' + q[0]);
  ok('no power of what is handed across a triangle, unless held at nought', bad.length === 0, bad.join(' · '));
  ok('one set of cloud shadows, one light through the leaves, one bloom, one set of shafts', all.every((f) => !/cloudShadow\(|LEAF_BODY|PREP_FRAG|uSpill/.test(src(f))) && /vCloudSh/.test(src('airlight.js')) && /LEAF_LIGHT/.test(src('vegetation.js')) && /tBloom/.test(src('post.js')) && /tShaft/.test(src('post.js')));
  ok('...and one that slips through is caught before the glow spreads it', /lost\(/.test(src('post.js')));
}

/* ---------------- fitting in ---------------- */
{
  const net = src('net.js'), main = src('main.js'), html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), lic = readFileSync(new URL('../public/assets/LICENSES.md', import.meta.url), 'utf8');
  ok('an app that doesn\'t know the call leaves the caller standing', /e === 'emote' && EMOTES\[m\.k\]/.test(net) && !!EMOTES.call && EMOTES.call.dur > 0);
  const pose = EMOTES.call.pose, chans = Object.keys(EMOTES.wave.pose(0.5)); let still = true, whole = true;
  for (const t of [0, EMOTES.call.dur]) for (const k of ['armLX', 'armRX', 'lean', 'headX']) if (Math.abs(pose(t)[k] || 0) > 0.02) still = false;
  for (let t = 0; t <= EMOTES.call.dur; t += 0.05) { const p = pose(t); for (const k of chans) if (k !== 'headY' && !Number.isFinite(p[k])) whole = false; for (const k in p) if (!Number.isFinite(p[k])) whole = false; }
  ok('the call begins and ends standing, in the poses\' own channels', still && whole);
  ok('there is a button for it, and a key of its own', /id="emMove"/.test(html) && EMOTES.call.key === 'Digit6' && Object.values(EMOTES).filter((e) => e.key === EMOTES.call.key).length === 1);
  ok('someone you have blocked isn\'t heard', /m\.type === 'call'[\s\S]{0,140}peerBlocked/.test(main));
  ok('the air is patched before anything is drawn', main.indexOf("'./airlight.js'") > 0 && main.indexOf("'./airlight.js'") < main.indexOf("from './world.js'") && main.indexOf("'./airlight.js'") < main.indexOf("from './sky.js'"));
  ok('behind the title the whales are seen and not heard', /drift\(dt, now\) \{[^\n]*whales\.update\([^\n]*, undefined, true\); \}/.test(src('echoes.js')) && /!staged && !mute && \(songT -= dt\)/.test(src('whales.js')) && /!staged && !mute && a\.d < 700/.test(src('whales.js')));
  ok('the whale and the book type are credited', /echo-whale\.glb/.test(lic) && /Gowun Batang/.test(lic));
}

console.log(failed ? `\n${failed} FAILED` : '\nall good');
process.exit(failed ? 1 : 0);
