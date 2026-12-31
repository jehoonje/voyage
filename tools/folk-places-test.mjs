// Nobody of the land stands where one can't speak to them (Jan 1: Bora stood inside a mine, and in a mine no one can be spoken to; Chaeyun in the
// trunk of a lookout's tree), nor do the ends of their stories, what they send one to look for, or the race fall into one.
//   node tools/folk-places-test.mjs
import './folk-world.mjs';
const { PEOPLE, homeOf, byId } = await import('../src/folk/people.js'), { STORIES, BEATS } = await import('../src/folk/stories.js'), { ENDS } = await import('../src/folk/doing.js');
const F = await import('../src/folk/folk.js'), M = await import('../src/mines.js'), K = await import('../src/lookouts.js'), { sample } = await import('../src/world.js');
let bad = 0; const ok = (m, c, i = '') => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m} ${i}`); if (!c) bad++; };
const d = (mod, x, z) => { const s = mod.sitesNear(x, z)[0]; return s ? Math.hypot(s.x - x, s.z - z) : Infinity; };
const clear = (x, z, mine = 6.5, tree = 4) => d(M, x, z) > mine && d(K, x, z) > tree && sample(x, z).h > 0.4;
const hs = PEOPLE.map((p) => [p.id, homeOf(p)]), out = (l) => l.filter(([, q, a, b]) => !clear(q.x, q.z, a, b)).map(([n]) => n).join(' ');
ok(`all ${hs.length} stand in the open`, !out(hs), out(hs));
const near = hs.filter(([, q]) => [0, 1, 2, 3, 4, 5, 6, 7].filter((k) => clear(q.x + Math.sin(k * 0.785) * 2.6, q.z + Math.cos(k * 0.785) * 2.6, 5, 2)).length < 5).map(([n]) => n); ok('  and one can walk up to them from most sides', !near.length, near.join(' '));
const ends = STORIES.flatMap((st) => { const c = F.endCentre(st), E = ENDS[st.id]; return [...Object.keys(E.at).map((k) => [st.id + k, F.placeFrom(c, E.at[k])]), [st.id + ' you', F.placeFrom(c, { x: 0.6, z: (E.R || 1.6) + 3.4 })]]; }); ok('so do they at the end of every story', !out(ends), out(ends));
const errands = Object.keys(BEATS).filter((k) => byId[k]).flatMap((k) => BEATS[k].filter((q) => q.deed).flatMap((q) => { const c = homeOf(byId[k]);
  if (q.deed === 'find') { const l = F.findSpots(c.x, c.z, q.find[1]); if (l.length < q.find[1]) ok(k + ': enough places for what lies about', false); return l.map((p, i) => [k + i, p, 5, 2]); }
  if (q.deed === 'race') { const w = F.raceWay(c.x, c.z), l = []; for (let s = 3; s <= w.d; s += 3) l.push([k + s, { x: c.x + Math.sin(w.a) * s, z: c.z + Math.cos(w.a) * s }, 5.5, 2]); return l; } return []; })); ok('what one is sent for can be got at', errands.length > 10 && !out(errands), out(errands));
// (and no tornado's wandering comes over anyone: the shared clock's next four hundred quarter days)
const T = await import('../src/tornado.js'), caught = hs.filter(([, q]) => { const ci = Math.floor(q.x / T.GRID), cj = Math.floor(q.z / T.GRID);
  for (let k = 0; k < 400; k++) for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) { const w = T.tornadoOf(i, j, k); if (!w) continue;
    for (let a = 0; a < w.life; a += 5) { const at = T.tornadoAt(w, w.birth + a); if (at && Math.hypot(at.x - q.x, at.z - q.z) < T.CATCH_R + 40) return true; } } return false; }).map(([n]) => n).join(' '); ok('no tornado ever takes hold where one of them stands', !caught, caught);
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
