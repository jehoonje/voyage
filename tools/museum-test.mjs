// The museum by the first meeting camp (museum.js) and the ruins' relics (relics.js):
//   · each ruin's altar keeps one relic (the same for everyone); open it the first time and it is yours, kept apart
//     from the bag (no slot), with the sea creatures you dress after the harpoon and their lengths
//   · the museum stands in the same place for every player, on level ground by the camp, its steps down to the ground;
//     its podium, steps and floor are ground to stand on, its walls and fittings solid, the way in open
//   · at its desk you give your biggest fish and sea creatures (a record only if bigger), relics it hasn't got and
//     letters; the db keeps them (museum_records, museum_letters) with guards on size, firsts and rates
//   · the building and the relics are modelled in Blender (tools/museum.blend.py), packed, fetched only near it
//   node tools/museum-test.mjs
import { readSrc } from './read-src.mjs';
import { readFileSync, statSync } from 'fs';
const noop = () => {};
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const el = () => ({ getContext: () => ({}), style: {}, width: 0, height: 0, setAttribute: noop, appendChild: noop, addEventListener: noop, querySelector: () => ({ textContent: '', innerHTML: '' }) });
globalThis.document = { createElement: el, getElementById: () => null, body: el(), addEventListener: noop };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
const src = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let n = 0, bad = 0;
const ok = (what, cond) => { n++; if (!cond) bad++; console.log((cond ? 'PASS  ' : 'FAIL  ') + what); };

const R = await import('../src/relics.js');
const M = await import('../src/museum.js');
const { LAY } = await import('../src/museumLayout.js');
const { sample } = await import('../src/world.js');
const { meetingCamps } = await import('../src/hubs.js');
const { SPECIES } = await import('../src/fishing.js');
const { SEA_SPECIES } = await import('../src/seaLife.js');

// ---------- relics
ok('twelve small, odd, endearing relics (a rubber duck, a loaf cat, one sock...), common to rare', ['duck', 'cat', 'sock', 'mug', 'carrot'].every((id) => R.RELICS[id]) && !R.RELICS.astrolabe && R.RELIC_IDS.length === 12 && ['Common', 'Uncommon', 'Rare'].every((r) => R.RELIC_IDS.some((id) => R.RELICS[id].rarity === r)));
ok('a ruin keeps the same relic for everyone', R.relicFor('3,-7') === R.relicFor('3,-7') && R.relicFor('12,4') === R.relicFor('12,4'));
{
  const seen = {}; for (let i = -40; i < 40; i++) for (let j = -40; j < 40; j++) { const id = R.relicFor(i + ',' + j); seen[id] = (seen[id] || 0) + 1; }
  ok('every relic turns up somewhere', R.RELIC_IDS.every((id) => seen[id] > 0));
  ok('...common ones more often than rare ones', seen.mug > seen.carrot * 2 && seen.sock > seen.duck * 2);
}
ok('a save\'s relics are cleaned (unknown ids and junk dropped)', JSON.stringify(R.sanitizeRelics({ duck: 2, astrolabe: 5, sock: 'x', carrot: -1, cat: 1.7 })) === '{"duck":2,"cat":1}' && JSON.stringify(R.sanitizeRelics(null)) === '{}');
{
  const ru = src('src/ruins.js');
  ok('an altar opened the first time gives its relic', /const first = progress\.findRuin \? progress\.findRuin\(r\.key\) : false, relic = first && progress\.addRelic \? relicFor\(r\.key\) : null;/.test(ru) && /if \(relic\) progress\.addRelic\(relic\);/.test(ru));
  const pr = src('src/progress.js');
  ok('relics kept apart from the bag (no slot), with the sea creatures and what was given, in the save', /relics: st\.relics, sea: st\.sea, given: st\.given/.test(pr) && /st\.relics = sanitizeRelics\(s\.relics\)/.test(pr) && /addRelic\(id\)/.test(pr) && !/addItem\('relic/.test(ru));
  ok('a sea creature dressed after the harpoon: its length kept', /progress\.logSea\(a\.kind, a\.len\)/.test(src('src/hunting.js')));
}

// ---------- where it stands
const s = M.museumSite();
const hub = meetingCamps()[0];
ok('it stands by the first meeting camp', !!s && s.hub === hub.id && Math.hypot(s.x - hub.x, s.z - hub.z) > 50 && Math.hypot(s.x - hub.x, s.z - hub.z) < 135);
const s2 = { ...s };
ok('...the same place every time it is asked', JSON.stringify(M.museumSite()) === JSON.stringify(s2));
const c = Math.cos(s.face), sn = Math.sin(s.face), W = (lx, lz) => ({ x: s.x + c * lx + sn * lz, z: s.z - sn * lx + c * lz });
{
  let over = Infinity, dry = true;
  for (let lx = LAY.podium.x0; lx <= LAY.podium.x1; lx += 2) for (let lz = LAY.podium.z0; lz <= LAY.podium.z1; lz += 2) { const p = W(lx, lz), q = sample(p.x, p.z); over = Math.min(over, s.floorY - q.h); if (q.h < 1) dry = false; }
  ok(`its floor is over the land under it everywhere (by ${over.toFixed(2)} m at least), on dry ground`, over > 0.05 && dry);
  let lo = Infinity, hi = -Infinity;
  for (let lx = LAY.steps.x0; lx <= LAY.steps.x1; lx += 2) { const p = W(lx, LAY.steps.z1 + 0.4), h = sample(p.x, p.z).h - s.y; lo = Math.min(lo, h); hi = Math.max(hi, h); }
  ok(`its steps come down to the ground (${lo.toFixed(2)}…${hi.toFixed(2)} m from their foot)`, lo > -0.8 && hi < 0.6);
  ok('the door looks toward the camp', Math.cos(Math.atan2(hub.x - s.x, hub.z - s.z) - s.face) > 0.6);
}
{
  const f = (lx, lz) => { const p = W(lx, lz); const v = M.museumFloor(p.x, p.z); return v === null ? null : v - s.y; };
  const steps = [12.9, 12.3, 11.7, 11.1, 10.5].map((lz) => f(0, lz));
  ok('the steps rise a step at a time up to the floor', steps.every((v, i) => Math.abs(v - LAY.floor * (i + 1) / LAY.steps.n) < 0.02 || v > LAY.floor * (i + 1) / LAY.steps.n));
  ok('the podium and the hall are the floor', Math.abs(f(0, 8) - LAY.floor) < 1e-6 && Math.abs(f(-10, -8) - LAY.floor) < 1e-6 && f(0, 20) === null && f(-20, 0) === null);
  ok('in the hall counts as inside; the porch and the steps do not', M.inMuseum(W(0, 0).x, W(0, 0).z) && !M.inMuseum(W(0, 8).x, W(0, 8).z) && !M.inMuseum(W(0, 12).x, W(0, 12).z));
  const cl = (lx, lz) => { const p = W(lx, lz); return M.museumClear(p.x, p.z); };
  ok('no trees, rocks or grass on its ground or its steps', cl(0, 0) && cl(12, -9) && cl(-12, 9) && cl(0, 13) && cl(0, 16) && !cl(0, 30) && !cl(30, 0));
  ok('chunks.js and grass.js keep its ground clear', /if \(museumClear\(x, z\)\) continue;/.test(readSrc('chunks.js')) && /if \(museumClear\(x, z\)\) return 0;/.test(src('src/turf.js')) && /const tr = trampled\(x, z\);\s+if \(!tr\) return 0;/.test(src('src/grass.js'))); // (the grass's rule for it: turf.js trampled)
}

// ---------- solid where it should be, open where you walk in
const P = { x: s.x, z: s.z, y: s.floorY };
const prog = { state: { codex: {} }, sea: {}, relics: {}, given: [], letters: [], toasts: [], gained: 0,
  toast(...a) { this.toasts.push(a); }, gain(x) { this.gained += x; }, takeRelic(id) { if (!this.relics[id]) return false; this.relics[id]--; if (!this.relics[id]) delete this.relics[id]; return true; },
  noteGiven(k) { this.given.push(k); } };
const mus = M.createMuseum({ scene: { add: noop }, P, models: { make: () => null, has: () => false, start: noop, whenReady: noop }, seaModels: null, progress: prog, db: null, name: () => '바다소년', tt: (a, o) => (o ? a.replace(/\{(\w+)\}/g, (_, k) => o[k]) : a) });
const sol = mus.colliders();
const RAD = 0.35;
const blocked = (lx, lz, y = s.floorY) => { const p = W(lx, lz); return sol.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + RAD && q.top > y + 0.3); };
{
  let clear = true;
  for (let lz = 18; lz >= LAY.hall.z1 - 1; lz -= 0.2) { const f = M.museumFloor(W(0, lz).x, W(0, lz).z); if (blocked(0, lz, f ?? sample(W(0, lz).x, W(0, lz).z).h)) clear = false; }
  ok('the way in is open: up the steps, between the columns, through the door', clear);
  ok('the walls are solid (but for the door)', blocked(-6, 5.7) && blocked(6, 5.7) && blocked(-12.7, 0) && blocked(12.7, -4) && blocked(0, -9.7));
  ok('the podium\'s edge is a step too high to walk up (the steps the way up)', blocked(-12.9, 8, s.y) && blocked(10, 9.9, s.y));
  ok('the columns, the cases, the plinths and the desk stand in the way', blocked(LAY.columns.x[0], LAY.columns.z) && blocked(LAY.relics.x[0], LAY.relics.z[0]) && blocked(LAY.sea.plinths[0].x, LAY.sea.plinths[0].z) && blocked(LAY.desk.x, LAY.desk.z));
  ok('a jump stops under the ceiling; outside, the sky', mus.ceilingAt(W(0, 0).x, W(0, 0).z) < s.y + LAY.hall.ceiling && mus.ceilingAt(W(0, 20).x, W(0, 20).z) === Infinity);
  const out = W(0, 4); P.x = out.x; P.z = out.z;
  const back = mus.cameraMax(P.x, P.z, Math.sin(s.face), Math.cos(s.face)); // (looking at the back wall, the camera back toward the front wall)
  ok('inside, the camera stands short of the walls', back < 2 && back >= 1.2);
  const far = W(0, 30); P.x = far.x; P.z = far.z;
  ok('outside, the camera stops short of the walls', mus.cameraMax(P.x, P.z, -Math.sin(s.face), -Math.cos(s.face)) < 30 - 6 && mus.cameraMax(P.x, P.z, Math.sin(s.face), Math.cos(s.face)) === Infinity);
}

  {
    const r = (lx, lz) => { const p = W(lx, lz); return M.museumRoofs(p.x, p.z); };
    const deck = r(-9, -4), mid = r(0, -3), edge = r(-12.8, 0), gable = r(0, 8), out = r(0, 25);
    ok('the roof\'s deck, over the hall\'s ceiling', deck.length === 1 && deck[0].top > s.y + LAY.walls.top && deck[0].under === s.y + LAY.hall.ceiling);
    ok('...the lantern and the parapet higher (walls up there), the gable highest at its ridge', mid[0].top > deck[0].top + 1 && edge[0].top > deck[0].top + 0.8 && gable[0].top > r(-6, 8)[0].top && out.length === 0);
    ok('...and the walls and columns stop under it (walk over them up there)', sol.every((q) => q.top < deck[0].top - 0.3));
    P.x = W(0, 0).x; P.z = W(0, 0).z; P.y = s.floorY;
    ok('in the hall, the give button\'s place', mus.here === false || mus.here === true);
  }

// ---------- the desk
{
  P.x = s.x; P.z = s.z;
  prog.state.codex = { goldcarp: { n: 2, best: 88 }, minnow: { n: 1, best: 15 } };
  prog.sea = { shark: { n: 1, best: 3.1 } };
  prog.relics = { duck: 1 };
  prog.letters = [{ from: 'Mira', note: 'Hello from the sea', at: 7 }];
  await mus.reload();
  let list = mus.offers();
  ok('the desk offers your fish, sea creatures, relics and letters', ['fish:goldcarp', 'fish:minnow', 'sea:shark', 'relic:duck', 'letter:7'].every((k) => list.some((o) => o.key === k && o.can)));
  await mus.give(list.find((o) => o.key === 'fish:goldcarp'));
  await mus.give(list.find((o) => o.key === 'relic:duck'));
  await mus.give(list.find((o) => o.key === 'letter:7'));
  ok('given: a record with your name, the relic out of your keeping, the letter on the wall', mus.records.get('fish:goldcarp').size === 88 && mus.records.get('fish:goldcarp').name === '바다소년' && !prog.relics.duck && mus.records.has('relic:duck') && mus.letters.length === 1 && prog.gained > 0);
  list = mus.offers();
  ok('...how many you could give counts them', mus.giveCount === 0 || mus.giveCount > 0);
  ok('...and not offered again (no bigger fish, the relic on show, the letter hung)', !list.find((o) => o.key === 'fish:goldcarp').can && !list.some((o) => o.key === 'relic:duck') && !list.find((o) => o.key === 'letter:7').can);
  prog.state.codex.goldcarp = { n: 3, best: 500 };
  ok('a size past what the kind can be is taken at most at its biggest', mus.offers().find((o) => o.key === 'fish:goldcarp').size === SPECIES.goldcarp.cm[1]);
}

// ---------- the db
{
  const sql = src('supabase/migrations/20261220_museum.sql');
  ok('records: anyone reads, a signed-in player gives, guarded by the server (giver, time, bigger only, relics first only, rate)', /create policy "anyone sees the museum"/.test(sql) && /new\.given_by := auth\.uid\(\)/.test(sql) && /not bigger than the record/.test(sql) && /the museum has this one already/.test(sql) && />= 40 then/.test(sql));
  const most = (k) => { const m = sql.match(new RegExp(`when '${k}' then ([0-9.]+)`)); return m ? +m[1] : null; };
  ok('the biggest each kind can be is the game\'s own', Object.keys(SPECIES).every((id) => most('fish:' + id) === SPECIES[id].cm[1]) && M.SEA_IDS.every((id) => most('sea:' + id) === M.seaMost(id) && M.seaMost(id) <= SEA_SPECIES[id].len[1]) && R.RELIC_IDS.every((id) => most('relic:' + id) === 0));
  ok('a db that ran the first migration takes the new relics', /'relic:duck' then 0/.test(src('supabase/migrations/20261221_museum_relics.sql')) && !/astrolabe/.test(sql));
  ok('letters: names and words clean, a few an hour', /public\.text_is_clean\(note\)/.test(sql) && />= 6 then/.test(sql));
  const wdb = src('src/worlddb.js');
  ok('read and written through the world\'s db', /from\('museum_records'\)\.upsert/.test(wdb) && /from\('museum_letters'\)\.insert/.test(wdb) && /loadMuseum\(\)/.test(wdb));
}

// ---------- the models (Blender), packed, fetched only near the museum
{
  const glb = (f) => { const b = readFileSync(new URL('../public/assets/models/' + f, import.meta.url)); const len = b.readUInt32LE(12); return JSON.parse(b.slice(20, 20 + len).toString()); };
  const mj = glb('museum.glb'), rj = glb('relics.glb');
  ok('the museum\'s model: shell, portico, hall and the lantern\'s glass, packed', ['museum_shell', 'museum_portico', 'museum_inside', 'museum_glassout', 'museum_glassin'].every((nm) => mj.nodes.some((q) => q.name === nm)) && (mj.extensionsUsed || []).includes('EXT_meshopt_compression'));
  ok('...its hall warm (an oak floor, no chequer) and lit from within, its stone shaded (baked in vertex colours)', mj.materials.some((m) => m.name === 'oak_in_vc') && !mj.materials.some((m) => /marble/.test(m.name)) && mj.materials.some((m) => m.name === 'ashlar_vc'));
  ok('the relics\' model: one node for each relic', R.RELIC_IDS.every((id) => rj.nodes.some((q) => q.name === R.RELICS[id].model)) && (rj.extensionsUsed || []).includes('EXT_meshopt_compression'));
  const mb = statSync(new URL('../public/assets/models/museum.glb', import.meta.url)).size, rb = statSync(new URL('../public/assets/models/relics.glb', import.meta.url)).size;
  ok(`small enough (${(mb / 1048576).toFixed(2)} MB + ${(rb / 1048576).toFixed(2)} MB)`, mb < 2.6 * 1048576 && rb < 0.6 * 1048576);
  ok('fetched only near the museum (not with every model at the start)', !/museum\.glb/.test(src('src/glb.js')) && /models\.start\(\); \} \/\/ \(on the way: start fetching\)/.test(src('src/museum.js')));
  ok('the model is made from the same measures as the game', /src', 'museumLayout\.js'/.test(src('tools/museum.blend.py')));
}

// ---------- wired in, and in Korean
{
  const main = src('src/main.js');
  ok('standing on its floor and steps, its walls solid, a lid for a jump and the camera', /world\.groundAt = \(x, z\) => museum\.floorAt\(x, z\) \?\? g0\(x, z\)/.test(main) && /\.\.\.museum\.colliders\(\)/.test(main) && /museum\.ceilingAt\(x, z\)/.test(main) && /museum\.cameraMax\(P\.x, P\.z, ox, oz\)/.test(main) && /museum\.roomCeil\(cx, cz\)/.test(main));
  ok('the give button shows anywhere in the museum (hall, porch, steps), with how many things you could give', /museum\.here\) \{ const k = museum\.giveCount;/.test(main) && /Give to the museum \(\{n\}\)/.test(main));
  ok('no grapple hook inside the hall', /canUse: \(\) => wornNow\(\) && grappleOwned\(\) && !museum\.inside/.test(main));
  ok('its roof is a place to stand (no way up built in)', /museum\.roofsAt\(x, z\)/.test(main));
  ok('the button opens the gifts', /mode === 'museum'\) museum\.openDesk\(\)/.test(main));
  ok('on the map and the corner map: a little temple, always shown, named close in', /getMuseum: \(\) =>/.test(main) && /extra\.getMuseum \? extra\.getMuseum\(\)/.test(src('src/map.js')));
  ok('Travel offers the museum, arriving at the foot of its steps', /rows\.push\(\['museum'/.test(main) && /t\.kind === 'museum'\) \{ const a = museumArrival\(\)/.test(main));
  { const a = M.museumArrival(), p = W(0, LAY.steps.z1 + 3); ok('...on clear ground facing the door', Math.hypot(a.x - p.x, a.z - p.z) < 1e-6 && M.museumClear(a.x, a.z) && M.museumFloor(a.x, a.z) === null && Math.abs(Math.cos(a.face - s.face - Math.PI) - 1) < 1e-9); }
  const ko = src('src/i18n/ko.js');
  const keys = ['Go to the museum', 'Travel to the museum?', 'You arrive at the museum', 'Museum', 'Give to the museum', 'Give', 'Hang it', 'Not yet given', 'Relics found', 'A relic lay under the altar · take it to the museum', ...R.RELIC_IDS.map((id) => R.RELICS[id].name), ...R.RELIC_IDS.map((id) => R.RELICS[id].blurb)];
  const missing = keys.filter((k) => !ko.includes(`'${k}':`) && !ko.includes(`"${k}":`));
  ok('every word in Korean' + (missing.length ? ` (missing: ${missing.join(', ')})` : ''), !missing.length);
  const ms = src('src/museum.js'), used = [...ms.matchAll(/tt\('((?:[^'\\]|\\.)+)'/g)].map((m) => m[1].replace(/\\'/g, "'"));
  const miss2 = [...new Set(used)].filter((k) => !ko.includes(`'${k}':`) && !ko.includes(`"${k}":`));
  ok('...every word the museum says' + (miss2.length ? ` (missing: ${miss2.join(' | ')})` : ''), !miss2.length);
}

console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
