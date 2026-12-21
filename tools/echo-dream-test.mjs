// Headless checks for the ring and what it plays back (heavens.js, airlight.js, cloudSea.js, farland.js, echoCall.js,
// whales.js, pastSelf.js, saga.js, narrator.js, echoes.js):
//   · the ring keeps its place in the sky as a real one would, sinks to the north, and wears the planet's shadow at night;
//   · the clouds' shadows on the ground and the clouds in the sky are cut from one field; the far land is the real land;
//   · a call comes back from a wall in front of you, at the distance the wall is, and from nothing on a plain;
//   · everyone sees the same whale; the ways you walked are kept, played back only later, and nothing broken gets in;
//   · every page, margin and line has its Korean; the older apps are left in peace by the new emote.
//
//   node tools/echo-dream-test.mjs
import { readFileSync, existsSync } from 'fs';
import { RING_IN, RING_OUT, latitude, ringAt, ringHeight, sunRound, echoHour } from '../src/heavens.js';
import { AIR, noiseTexels, NOISE_N, cloudShade } from '../src/airlight.js';
import { cloudCut } from '../src/cloudSea.js';
import { SHEETS, tileOf } from '../src/farland.js';
import { sample, biome } from '../src/world.js';
import { echoesAround } from '../src/echoCall.js';
import { carried, SOUND_SPEED } from '../src/echoVoice.js';
import { COUNTRY, nightOf, podAt, whaleAt } from '../src/whales.js';
import { createTrail, oldWay, AGE } from '../src/pastSelf.js';
import { PAGES, MARGINS, createSaga } from '../src/saga.js';
import { LINES, SAYINGS, GAP, pickLine, createNarrator } from '../src/narrator.js';
import { dirWord, about, pitchOf, placeFor } from '../src/echoes.js';
import { EMOTES } from '../src/emotes.js';
import ko from '../src/i18n/ko.js';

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
  const g = r.value, W = sh.n + 1; let off = 0, wild = 0, seaBad = 0;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const k = (j * W + i) * 3, x = g.x0 + g.pos[k], z = g.z0 + g.pos[k + 2], s = sample(x, z), y = g.pos[k + 1];
    if (s.h < 0.1 && !s.salt) { if (y > 0) seaBad++; } else { const d = y - s.h; if (d < -sh.sink - 0.01) off++; if (d > 30) wild++; }
  }
  ok('the land on the horizon is the land that is there', off === 0 && wild === 0 && seaBad === 0, `${W * W} corners of one tile`);
  ok('...and it reaches three kilometres', SHEETS[1].reach >= 3000 && SHEETS[0].step < SHEETS[1].step);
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
  ok('directions and distances in words', dirWord(0, -5) === 'north' && dirWord(5, 0) === 'east' && dirWord(-5, 5) === 'south-west' && about(173) === 170 && about(618) === 600 && about(3) === 10);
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

/* ---------------- the book ---------------- */
{
  let kept = null, n = 0; const S = () => createSaga({ found: () => n, store: { get: () => kept, set: (v) => { kept = v; } } });
  const s = S();
  ok('no altar opened, no page', s.count === 0 && s.list().length === 0);
  n = 3; ok('each altar gives the next page, in the story\'s order', s.count === 3 && s.list().map((p) => p.n).join() === '1,2,3' && s.list()[2].title === PAGES[2][0]);
  n = 99; ok('after the last there are no more', s.count === PAGES.length && PAGES.length === 14);
  ok('a margin comes to light once, and is kept', !!s.margin('whale') && s.margin('whale') === null && s.margin('nothing') === null && S().margins.join() === 'whale' && S().list().at(-1).n === 0);
  kept = '["whale","bogus",7]'; ok('...and nothing else gets in there', S().margins.join() === 'whale');
  const words = [...PAGES.flat(), ...Object.values(MARGINS).flat(), ...LINES.map((l) => l[2]), ...Object.values(SAYINGS), 'The Book of the Listeners', 'Call out', 'Lines along the way', "{n} of {t} pages · open a ruin's altar for the next", 'Wait for the echo to die away', 'It is in the Notes of your bag'];
  const no = words.filter((w) => !ko[w] || !/[가-힣]/.test(ko[w]));
  ok('every page, margin and line has its Korean', no.length === 0, no.slice(0, 3).join(' | '));
  const holes = Object.values(SAYINGS).filter((w) => (w.match(/\{\w+\}/g) || []).sort().join() !== (ko[w].match(/\{\w+\}/g) || []).sort().join());
  ok('...with the same places to fill in', holes.length === 0);
  ok('...and a page breaks where the English does', PAGES.every(([, w]) => w.split('\n\n').length === ko[w].split('\n\n').length));
}

/* ---------------- the line under the walk ---------------- */
{
  const c = { b: 'meadow', t: 0.4, w: 'fair', rainbow: 0, alt: 5, floor: 4, far: 100, walked: 0, ring: 0, still: 0, fire: false, day: 1, night: 0, hour: 0, sea: false, shadow: false };
  const got = pickLine(c, [], () => 0.5);
  ok('a line says what is so', got === 'meadow1' && pickLine({ ...c, b: 'desert' }, [], () => 0.5) === 'desert1');
  ok('...and the rarer thing before the common one', pickLine({ ...c, rainbow: 1 }, [], () => 0.5) === 'rainbow1');
  ok('...never of rain in fine weather, or stars at noon', LINES.filter((l) => l[1](c)).every((l) => !/rain1|storm|fog|midnight|hour1|salt/.test(l[0])));
  ok('every line can come up', (() => { const seen = new Set(); for (const b of ['meadow', 'forest', 'jungle', 'desert', 'snow', 'mountain', 'beach', 'sea', 'river', 'swamp', 'salt']) for (let t = 0; t < 1; t += 0.01) for (const w of ['clear', 'fair', 'rain', 'storm', 'fog']) for (const x of [{}, { rainbow: 1, alt: 90, walked: 1200, ring: -6, still: 40, fire: true, far: 5000, shadow: true, sea: true }, { ring: 6, walked: 9000, far: 12000, sea: true, alt: 90 }]) { const day = t > 0.25 && t < 0.76 ? 1 : 0, q = { ...c, b, t, w, day, night: 1 - day, ...x }; for (const l of LINES) if (l[1](q)) seen.add(l[0]); } return LINES.filter((l) => !seen.has(l[0])).map((l) => l[0]); })().length === 0);
  ok('ids are their own', new Set(LINES.map((l) => l[0])).size === LINES.length);
  const mem = {}, st = { get: (k) => mem[k] ?? null, set: (k, v) => { mem[k] = v; } }; let busy = false;
  const nr = createNarrator({ store: st, busy: () => busy, rnd: () => 0.5 }), times = []; let T = 0;
  for (let i = 0; i < 1800 * 2; i++) { T += 0.5; const id = nr.update(0.5, () => ({ ...c, t: (0.3 + T / 960) % 1, walked: T })); if (id) times.push([T, id]); }
  const gaps = times.slice(1).map((q, i) => q[0] - times[i][0]);
  ok('it speaks seldom', times.length > 4 && times[0][0] >= GAP.first && Math.min(...gaps) >= GAP.least, `${times.length} lines in half an hour`);
  ok('...and doesn\'t repeat itself', new Set(times.map((q) => q[1])).size === times.length);
  busy = true; nr.say('whale'); let spoke = false; for (let i = 0; i < 10; i++) if (nr.update(0.5, () => c)) spoke = true;
  busy = false; const late = nr.update(0.5, () => c); ok('it waits while something else has the screen', !spoke && late === 'whale');
  nr.on = false; nr.say('whale'); ok('turned off, it is quiet, and stays off', nr.update(5, () => c) === null && createNarrator({ store: st }).on === false);
}

/* ---------------- fitting in ---------------- */
{
  const net = src('net.js'), main = src('main.js'), html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), lic = readFileSync(new URL('../public/assets/LICENSES.md', import.meta.url), 'utf8');
  ok('an app that doesn\'t know the call leaves the caller standing', /e === 'emote' && EMOTES\[m\.k\]/.test(net) && !!EMOTES.call && EMOTES.call.dur > 0);
  const pose = EMOTES.call.pose, chans = Object.keys(EMOTES.wave.pose(0.5)); let still = true, whole = true;
  for (const t of [0, EMOTES.call.dur]) for (const k of ['armLX', 'armRX', 'lean', 'headX']) if (Math.abs(pose(t)[k] || 0) > 0.02) still = false;
  for (let t = 0; t <= EMOTES.call.dur; t += 0.05) { const p = pose(t); for (const k of chans) if (k !== 'headY' && !Number.isFinite(p[k])) whole = false; for (const k in p) if (!Number.isFinite(p[k])) whole = false; }
  ok('the call begins and ends standing, in the poses\' own channels', still && whole);
  ok('there is a button for it, a key of its own, and a switch for the lines', /data-emote="call"/.test(html) && new Set(Object.values(EMOTES).map((e) => e.key)).size === Object.keys(EMOTES).length && /id="setLines"/.test(html));
  ok('someone you have blocked isn\'t heard', /m\.type === 'call'[\s\S]{0,140}peerBlocked/.test(main));
  ok('the air is patched before anything is drawn', main.indexOf("'./airlight.js'") > 0 && main.indexOf("'./airlight.js'") < main.indexOf("from './world.js'") && main.indexOf("'./airlight.js'") < main.indexOf("from './sky.js'"));
  ok('the whale and the book type are credited', /echo-whale\.glb/.test(lic) && /Gowun Batang/.test(lic));
}

console.log(failed ? `\n${failed} FAILED` : '\nall good');
process.exit(failed ? 1 : 0);
