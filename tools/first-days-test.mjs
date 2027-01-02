// Headless checks for a newcomer's first days: the peak and the whale of the walk (tourView.js), the first friend and their
// buggy (folk/first.js), the next goal (goals.js), the aurora promised for the evening (tonight.js), a friend's link (invite.js).
//   node tools/first-days-test.mjs
import { readFileSync } from 'node:fs';
process.env.TZ = 'Asia/Seoul';
const store = {}; globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } }; globalThis.sessionStorage = globalThis.localStorage; globalThis.location ||= { search: '' }; globalThis.addEventListener = () => {};
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra !== '' ? '  ' + extra : ''}`); };
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const { sample } = await import('../src/world.js'); const H = (x, z) => sample(x, z).h;
const { PEAK, podOver, openWay } = await import('../src/tourView.js');
const { LENSES } = await import('../src/lens.js');
const { whaleAt } = await import('../src/whales.js');
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/* ---------- the walk: the peak, and the whale ---------- */
{ const y = H(PEAK.x, PEAK.z), s = Math.sin(PEAK.face), c = Math.cos(PEAK.face); let clear = true, low = y;
  for (let d = 6; d <= 180; d += 3) for (const q of [-0.16, 0, 0.16]) { const g = H(PEAK.x + Math.sin(PEAK.face + q) * d, PEAK.z + Math.cos(PEAK.face + q) * d); low = Math.min(low, g); if (g > y + 1.5 - d * 0.16) clear = false; }
  ok('the wing opens from high up', y > 90, y.toFixed(0) + ' m'); ok('  with the ground falling away before you', low < y - 45, (y - low).toFixed(0) + ' m down'); ok('  and nothing in the way of the flight', clear); void s; void c;
  const L = LENSES.reduce((a, b) => (Math.hypot(a.x - PEAK.x, a.z - PEAK.z) < Math.hypot(b.x - PEAK.x, b.z - PEAK.z) ? a : b)), d = Math.hypot(L.x - PEAK.x, L.z - PEAK.z);
  ok('a sky lens hangs where the wing points', d < 1300 && Math.abs(wrap(Math.atan2(L.x - PEAK.x, L.z - PEAK.z) - PEAK.face)) < 0.25, d.toFixed(0) + ' m'); }
for (const yaw of [0, 1.1, -2.4]) { const p = podOver(500, -300, yaw, 100), a = whaleAt(p, 0, 100), b = whaleAt(p, 0, 102); ok(`the whale comes over your head, going your way (${yaw})`, Math.hypot(a.x - 500, a.z + 300) < 34 && Math.abs(wrap(Math.atan2(b.x - a.x, b.z - a.z) - yaw)) < 0.1, Math.hypot(a.x - 500, a.z + 300).toFixed(0)); }
{ const wall = (x, z) => (z > 40 ? 90 : 2); ok('the eye goes up where the sky is open', Math.cos(openWay(0, 0, 0, Math.PI, wall)) < 0.3); }
const T = src('tour.js'), M = src('main.js');
ok('one Skip goes past the reel too', /if \(completed\) showcase\.start\(\); else startEl\.hidden = false;/.test(M));

ok('the walk is never kept as a trip to go on with', /function saveAll\(\) \{\s*if \(!started \|\| !onTrip\) return;/.test(M));
{ const F = src('beacon.js'), g = F.slice(F.indexOf('function makeGlow'), F.indexOf('export function pointAt')); ok('what lights up a thing to find shows on snow by day: laid over it, not added to it', !/AdditiveBlending/.test(g) && /BEAM_H = 1[0-9]/.test(F)); ok('  and a mark over it, or at the edge of the screen', /'fk-spot'/.test(src('folk/folk.js')) && /'fk-spot way'/.test(src('goals.js')) && /\.fk-spot\.off/.test(src('style.css'))); }

/* ---------- the first friend ---------- */
const { FRIEND, FIRST, FIRST_BEATS, FIRST_QUEST, FAVOUR, FAVOUR_ERA, friendAt, settleFriend, buggyMine } = await import('../src/folk/first.js');
const { meetingCamps, gridCamp } = await import('../src/hubs.js');
const { findSpots } = await import('../src/folk/folk.js');
const { cleanFolk } = await import('../src/folk/rewards.js');
const camps = [...meetingCamps(), ...[[1, 0], [0, 1], [-1, -1]].map(([i, j]) => gridCamp(i, j)).filter(Boolean)];
for (const h of camps) {
  const f = friendAt(h), n = findSpots(f.x, f.z, 3); let worst = 0, wet = 9;
  for (const p of n) { let was = H(f.x, f.z); const L = Math.hypot(p.x - f.x, p.z - f.z); for (let d = 1; d <= L; d++) { const y = H(f.x + (p.x - f.x) * d / L, f.z + (p.z - f.z) * d / L); worst = Math.max(worst, Math.abs(y - was)); wet = Math.min(wet, y); was = y; } }
  ok(`${h.id}: they stand on dry, level ground by the fire`, H(f.x, f.z) > 0.4 && Math.abs(H(f.x + 2, f.z) - H(f.x - 2, f.z)) < 1.6 && Math.hypot(f.x - h.x, f.z - h.z) < 13, H(f.x, f.z).toFixed(1));
  ok(`  and the three nuts can be walked to`, n.length === 3 && worst < 1.5 && wet > -0.6, `steepest metre ${worst.toFixed(2)}, lowest ${wet.toFixed(1)}`);
}
{ const h = meetingCamps()[2]; settleFriend(h.x + 90, h.z); ok('they are at the camp nearest you', Math.hypot(FRIEND.x - h.x, FRIEND.z - h.z) < 13 && !settleFriend(h.x, h.z)); }
ok('a favour, told in both languages, of a plaza person and no story of the four', FIRST.id === 0 && FIRST_BEATS[0].id === FAVOUR && /[가-힣]/.test(FIRST_QUEST.ko) && !/[가-힣]/.test(FIRST_QUEST.en) && FIRST_BEATS[0].ko.length === FIRST_BEATS[0].en.length);
ok('no clipped endings or 님 in what they say', [FIRST_BEATS[0].ko, FIRST_BEATS[0].after.ko, FIRST_BEATS[0].no.ko].flat().every((s) => !/(음|슴|함|님)[.!?]?$/.test(s)));
const done = (...k) => Object.fromEntries(k.map((x) => [x, 1]));
ok('new here: no level opens it, the favour does, at any level', !buggyMine(1, done(FAVOUR_ERA)) && !buggyMine(9, done(FAVOUR_ERA)) && buggyMine(1, done(FAVOUR_ERA, FAVOUR)));
ok('whoever began before keeps it at Lv.4', buggyMine(4, {}) && buggyMine(30, {}) && !buggyMine(3, {}) && buggyMine(1, done(FAVOUR)));
ok('both marks are kept in the save', cleanFolk({ done: done(FAVOUR, FAVOUR_ERA) }).done[FAVOUR] && cleanFolk({ done: done(FAVOUR, FAVOUR_ERA) }).done[FAVOUR_ERA]);
ok('a new trip is marked as one', /rewards\.mark\(FAVOUR_ERA\)/.test(M) && /if \(pos\)[\s\S]{0,1200}else \{[\s\S]{0,1200}rewards\.mark\(FAVOUR_ERA\)/.test(M));
{ const F = src('folk/folk.js'), M2 = src('i18n/ko.js'); // (that it is finished, whatever breaks it off, and kept: folk-test.mjs)
  ok('back with some missing: they say how many', FIRST_BEATS[0].left.ko.some((l) => l.includes('{n}')) && FIRST_BEATS[0].left.en.some((l) => l.includes('{n}')));
  ok('each nut picked up is told, in Korean too', ['Picked up a wheel nut', '{n} still to find', 'That was the last one · take them back to Duri', 'All {m} found · go back to Duri'].every((k) => F.includes(k) && M2.includes(`'${k}':`))); }
{ const st = src('store.js'), body = st.slice(st.indexOf('function joinProgress'), st.indexOf('/** tell the game to re-read'));
  const { joinFolk } = await import('../src/folk/rewards.js'), { joinTonight } = await import('../src/tonight.js'), { joinRacer, joinMaps } = await import('../src/racer/save.js');
  const join = new Function('cells', 'un', 'createCellKeeper', 'unpackCells', 'joinFolk', 'buggyMine', 'FAVOUR', 'joinTonight', 'joinRacer', 'joinMaps', body + '; return joinProgress;')((v) => (Array.isArray(v) ? v : []), (a, b) => [...new Set([...(a || []), ...(b || [])])], () => (s) => [...s], (v) => v || [], joinFolk, buggyMine, FAVOUR, joinTonight, joinRacer, joinMaps);
  const old = { lvl: 12, xp: 5, cells: [1], craft: { axe: 2 } }, fresh = { lvl: 1, xp: 0, cells: [2], craft: { folk: { done: done(FAVOUR_ERA), own: {}, on: {}, seen: {} }, tonight: { due: 5 } } };
  for (const [a, b, n] of [[old, fresh, 'old account, new guest trip'], [fresh, old, 'the other way round']]) { const j = join(a, b), d = j.craft.folk.done; ok(`joined saves never lose the buggy (${n})`, buggyMine(j.lvl, d) && j.lvl === 12 && j.craft.tonight.due === 5); }
  const two = join({ ...fresh, lvl: 2 }, fresh); ok('  nor hand it out', !buggyMine(two.lvl, two.craft.folk.done));
}

/* ---------- the next goal ---------- */
const { nextGoal, GOAL_LINES, GOAL_CALL, goalLine, GOAL_LVL, GOAL_REACH, signOf, SIGN_M, ALTAR_LINE, LOOK_LINES, arrowOf } = await import('../src/goals.js');
const ko = (await import('../src/i18n/ko.js')); const KO = ko.default || ko.ko || Object.values(ko).find((v) => v && typeof v === 'object' && v.Make);
{ const at = { x: 0, z: 0 }, near = [{ kind: 'mine', key: 'a', x: 120, z: 0 }, { kind: 'mine', key: 'b', x: 300, z: 0 }, { kind: 'lookout', key: 'c', x: 700, z: 0 }, { kind: 'person', key: 'd', x: 0, z: 1500 }], friend = { x: 9, z: 9, news: true }, not = { ...friend, news: false };
  ok('first of all the friend at the plaza', nextGoal({ lvl: 1, at, friend, list: near, seen: {} }).kind === 'friend');
  const g = nextGoal({ lvl: 1, at, friend: not, list: near, seen: {} }); ok('then what is nearest', g.id === 'mine:a');
  ok('then another kind before a second mine', nextGoal({ lvl: 2, at, friend: not, list: near.slice(1), seen: { mine: 1 } }).id === 'lookout:c');
  ok('kept to while you are on your way', nextGoal({ lvl: 2, at: { x: 0, z: 700 }, friend: not, list: near, seen: {}, was: g }).id === 'mine:a');
  ok('nothing further off than you would go', nextGoal({ lvl: 1, at, friend: not, list: [{ kind: 'ruin', key: 'z', x: 5000, z: 0 }], seen: {} }) === null);
  ok('and none from Lv.6 on', nextGoal({ lvl: GOAL_LVL, at, friend: not, list: near, seen: {} }) === null); }
{ // shown in the world: from as far off as it can first be met with, till you stand before it; and at an altar, what to do there
  const at = (d) => ({ x: d, z: 0 }), g = { id: 'ruin:q', kind: 'ruin', x: 0, z: 0, n: 0 };
  ok('a light and a mark over the place, from near on till you are there', signOf(g, at(185)) && signOf(g, at(12)) && !signOf(g, at(5)) && !signOf(g, at(SIGN_M + 5)) && signOf({ ...g, kind: 'mine' }, at(60)) && signOf({ ...g, kind: 'lookout' }, at(60)));
  ok('none over people, who have their own ❗', !signOf({ ...g, kind: 'person' }, at(60)) && !signOf({ ...g, kind: 'friend' }, at(60)) && !signOf(null, at(60)));
  const base = { lvl: 2, at: at(5), friend: null, seen: {}, was: g }, here = nextGoal({ ...base, list: [], altar: 'q' });
  ok('by the altar: how it is opened, and no light over it any more', here.here && goalLine(here) === ALTAR_LINE && !signOf(here, at(12)) && !!KO[ALTAR_LINE]);
  ok('opened, or left behind: something else', nextGoal({ ...base, was: here, list: [], altar: null }) === null);
  ok('nothing a long way off while there is something near', GOAL_REACH <= 1600 && nextGoal({ lvl: 1, at: at(0), friend: null, seen: { mine: 1 }, list: [{ kind: 'mine', key: 'a', x: 300, z: 0 }, { kind: 'ruin', key: 'b', x: 1500, z: 0 }] }).id === 'mine:a');
  { const far = { id: 'ruin:b', kind: 'ruin', x: 900, z: 0, n: 0 }, l = [{ kind: 'ruin', key: 'b', x: 900, z: 0 }, { kind: 'mine', key: 'a', x: 100, z: 0 }], go = (x) => nextGoal({ lvl: 1, at: at(x), friend: null, seen: {}, list: l, was: far }).id;
    ok('right by another with the one you head for far off yet: that one; else the one you head for', go(0) === 'mine:a' && go(500) === 'ruin:b'); }
  { // at a treehouse: up the ladder, then the spyglass; it is over once one has looked out, and not before
    const t = { id: 'lookout:t', kind: 'lookout', x: 0, z: 0, n: 0, sign: { x: 6, z: 0 } }, l = [{ kind: 'lookout', key: 't', x: 0, z: 0 }], b = { lvl: 2, at: at(5), friend: null, seen: {}, list: l, was: t }, low = nextGoal({ ...b, look: { key: 't', in: false } }), up = nextGoal({ ...b, was: low, look: { key: 't', in: true } });
    ok('at a treehouse: the ladder, then the spyglass, each in Korean too', goalLine(low) === LOOK_LINES[0] && goalLine(up) === LOOK_LINES[1] && LOOK_LINES.every((q) => KO[q]));
    ok('  the light stands at the ladder till you do', signOf(low, { x: -6, z: 0 }) && !signOf(low, at(5)) && !signOf(up, { x: -6, z: 0 }) && !arrowOf(low, at(5), 1));
    ok('  walked off without a look: it leads back there; looked out: the next', goalLine(nextGoal({ ...b, at: at(40), was: up })) === GOAL_LINES.lookout[0] && nextGoal({ ...b, was: up, list: [] }) === null);
    ok('  seen through at Lv.6 as well', goalLine(nextGoal({ ...b, lvl: GOAL_LVL, look: { key: 't', in: false } })) === LOOK_LINES[0]);
    const { sitesNear, ladderFoot } = await import('../src/lookouts.js'), s = sitesNear(182, -613)[0], f = ladderFoot(s); ok('  the ladder is under the house', Math.hypot(f.x - s.x, f.z - s.z) < 9, Math.hypot(f.x - s.x, f.z - s.z).toFixed(1) + ' m'); }
  ok('an arrow to each of them from any distance, till you are there', ['mine', 'lookout', 'ruin', 'person', 'friend'].every((kind) => arrowOf({ ...g, kind }, at(1500), 1) && arrowOf({ ...g, kind }, at(40), 5) && !arrowOf({ ...g, kind }, at(4), 1)));
  ok('none from Lv.6 on, nor by the altar, nor with nothing to go to', !arrowOf(g, at(500), GOAL_LVL) && !arrowOf({ ...g, here: true }, at(12), 1) && !arrowOf(null, at(5), 1));
  ok('put away with the line, in talks, menus and notices', /!off && arrowOf\(goal/.test(src('goals.js')) && /body\.folk-talk #goalSpot/.test(src('style.css')) && /body:has\(#toast\.on\) #goalSpot\{opacity:0\}/.test(src('style.css')));
  ok('the visit counts only in among the columns', /sitesWithin\('ruin', P\.x, P\.z, 7\)\[0\]/.test(M)); }
const lines = [...Object.values(GOAL_LINES).flat(), GOAL_CALL];
ok('each line in Korean too, none in metres', lines.every((l) => KO[l] && !/\d/.test(l + KO[l])), lines.filter((l) => !KO[l]).join(' | '));
ok('one more of a kind is said otherwise', goalLine({ kind: 'mine', n: 0 }) !== goalLine({ kind: 'mine', n: 1 }) && goalLine({ kind: 'friend', n: 3 }) === GOAL_LINES.friend[0]);

/* ---------- tonight ---------- */
const { dueFrom, dayOf, createTonight } = await import('../src/tonight.js');
const at = (s) => Date.parse(s + '+09:00');
ok('in the morning: this evening at six', dueFrom(at('2026-12-27T10:00:00')) === at('2026-12-27T18:00:00') && dayOf(dueFrom(at('2026-12-27T10:00:00')), at('2026-12-27T10:00:00')) === 'today');
ok('past midnight: the evening of that day', dueFrom(at('2026-12-27T01:30:00')) === at('2026-12-27T18:00:00'));
ok('in the evening: tomorrow', dueFrom(at('2026-12-27T21:00:00')) === at('2026-12-28T18:00:00') && dayOf(dueFrom(at('2026-12-27T21:00:00')), at('2026-12-27T21:00:00')) === 'tomorrow');
{ let now = at('2026-12-27T10:00:00'), said = []; const progress = { state: { lvl: 1, craft: {}, scope: null }, touch() {}, toast: (...a) => said.push(a) }, N = createTonight({ progress, tt: (s) => { if (!KO[s]) ok('in Korean: ' + s, false); return s; }, now: () => now });
  ok('told once', N.promise() && !N.promise() && said.length === 1 && /tonight/.test(said[0][1])); ok('  nothing of it yet', !N.keep() && !N.on && !N.free);
  progress.state.craft = JSON.parse(JSON.stringify(progress.state.craft)); now = at('2026-12-27T19:10:00');
  ok('back in the evening: the aurora is theirs, the telescope free', N.keep() && N.on && N.free && said.length === 2 && !N.keep());
  progress.state.scope = { x: 0, z: 0 }; N.spent(); ok('  once it stands it is spent', !N.free && N.on); progress.state.scope = null; ok('  for good', !N.free);
  now += 25 * 3600e3; ok('  and the sky is everyone\'s again a day later', !N.on);
  const late = { state: { lvl: 2, craft: { tonight: { due: at('2026-12-27T18:00:00') } }, scope: null }, touch() {}, toast() {} }; now = at('2027-01-04T09:00:00'); const L = createTonight({ progress: late, tt: (s) => s, now: () => now }); ok('back a week later: kept all the same', L.keep() && L.on && L.free);
  const vet = createTonight({ progress: { state: { lvl: 20, craft: {}, scope: null }, touch() {}, toast() {} }, tt: (s) => s, now: () => now }); ok('not for one who knows the land', !vet.promise()); }
ok('the sky and the telescope ask for it', /wx\.aurora/.test(src('sky.js')) && /freeScope: \(\) => tonight\.free/.test(M) && (src('camp.js').match(/freeScope\(\)/g) || []).length === 2);

/* ---------- a friend's link ---------- */
const { markOf, inviteLink, readInvite, findFriend, beside, createInvite, KEEP_FOR } = await import('../src/invite.js');
const uid = '0f8c1d2e-1111-4222-8333-abcdefabcdef', link = inviteLink('https://echo.example', uid, -12.4, 903.7), q = readInvite(new URL(link).search);
ok('the link says who and where, not their id', q && q.x === -12 && q.z === 904 && q.who === markOf(uid) && !link.includes(uid.slice(0, 8)), link);
ok('nothing but such a link is read', [null, '', '?with=x', '?with=' + markOf(uid), `?with=${markOf(uid)}.1.<b>`, `?with=${markOf(uid)}.99999999.0`, '?with=../../x.1.2'].every((s) => readInvite(s || '') === null));
ok('the friend is found by any of their tabs', findFriend(q, [{ id: 'g-aaa-x1' }, { id: uid + '-k3j2h1g0', x: 1, z: 2 }], (id) => id.replace(/-[^-]*$/, ''))?.x === 1);
{ const m = new Set(); for (let i = 0; i < 60000; i++) m.add(markOf('g-' + i)); ok('no two marks alike', m.size === 60000 && [...m].every((x) => /^[a-z0-9]{10}$/.test(x))); }
{ const b = beside(100, 100, () => 5), sea = beside(100, 100, () => -4); ok('beside them, looking at them; none in the sea', b && Math.hypot(b.x - 100, b.z - 100) < 5 && Math.abs(wrap(b.face - Math.atan2(100 - b.x, 100 - b.z))) < 1e-9 && sea === null); }
{ const box = globalThis.localStorage; let now = 1e12; const A = createInvite({ search: new URL(link).search, now: () => now, box }); ok('kept over signing in', A.now && createInvite({ search: '', now: () => now + 6e5, box }).now?.who === q.who);
  ok('  for a day', createInvite({ search: '', now: () => now + KEEP_FOR + 1, box }).now === null); A.done(); ok('  and used once', A.now === null && createInvite({ search: '', now: () => now, box }).now === null); }
/* ---------- the first words, and a tip with each level up to Lv.5 ---------- */
{ const { START_KIND, START_WORDS, LEVEL_TIPS, LAST_TIP_LVL, mayCome, startTold, markStart } = await import('../src/firstTips.js');
  const { TIPS } = await import('../src/tips.js'), { BOATS } = await import('../src/raft.js'), { VEHICLES } = await import('../src/vehicles.js'), { createProgress, FISH_LVL } = await import('../src/progress.js');
  const says = [START_KIND, ...START_WORDS, ...Object.values(LEVEL_TIPS).map((l) => l.say)];
  ok('the first words and every tip in Korean too', says.every((l) => KO[l] && /[가-힣]/.test(KO[l])), says.filter((l) => !KO[l]).join(' | '));
  ok('  plain words to somebody: no clipped endings, no 님', says.every((l) => !/님|[음슴함][.!?]?$/.test(KO[l])) && Object.values(LEVEL_TIPS).every((l) => /요[.?]$/.test(KO[l.say])));
  ok('  short enough to read on the way', Object.values(LEVEL_TIPS).every((l) => KO[l.say].length <= 46 && l.say.length <= 96), Object.values(LEVEL_TIPS).map((l) => KO[l.say].length).join(' '));
  ok('a tip at 2, 3, 4 and 5, each true at its level', Object.keys(LEVEL_TIPS).join() === '2,3,4,5' && LAST_TIP_LVL === 5 && FISH_LVL === 2 && VEHICLES.scooter.lvl === 2 && BOATS.rowboat.lvl === 5 && LEVEL_TIPS[5].say.includes(BOATS.rowboat.cost + ' wood') && KO[LEVEL_TIPS[5].say].includes(`목재 ${BOATS.rowboat.cost}개`));
  ok('  by the names on the buttons', KO[LEVEL_TIPS[2].say].includes(KO.Ride) && KO[LEVEL_TIPS[5].say].includes(KO.Make) && KO[LEVEL_TIPS[5].say].includes(KO.Rowboat) && KO[LEVEL_TIPS[4].say].includes(KO.Spyglass));
  ok('none of them says what the next goal says', says.every((l) => !Object.values(GOAL_LINES).flat().includes(l)));
  ok('the little tips leave a level\'s own till the level after', Object.entries(LEVEL_TIPS).every(([l, q]) => TIPS.includes(q.top) && !mayCome(q.top, +l) && !mayCome(q.top, 1) && mayCome(q.top, +l + 1)) && TIPS.filter((q) => mayCome(q, 1)).length === TIPS.length - 4);
  { const m = {}, box = { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; ok('the first words are said once', !startTold(box) && (markStart(box), startTold(box))); }
  ok('  to somebody new only, before the welcome', /first = !pos && !startTold\(\)/.test(M) && /if \(first\) \{ lookOut\(\); markStart\(\); \} if \(welcome\) welcome\(\);/.test(M));
  // the notices themselves, on a page and a clock of our own
  const els = {}, el = () => ({ textContent: '', style: {}, set: new Set(), addEventListener() {}, offsetWidth: 1, classList: null }), get = (id) => { if (!els[id]) { const e = el(); e.classList = { add: (...c) => c.forEach((x) => e.set.add(x)), remove: (...c) => c.forEach((x) => e.set.delete(x)), contains: (c) => e.set.has(c), toggle: (c, v) => (v ? e.set.add(c) : e.set.delete(c)) }; els[id] = e; } return els[id]; };
  const real = { d: globalThis.document, st: globalThis.setTimeout, ct: globalThis.clearTimeout, now: Date.now }; let T0 = 1e12, jobs = [], n = 0;
  globalThis.document = { getElementById: get, body: get('body') }; Date.now = () => T0; globalThis.setTimeout = (f, ms = 0) => { jobs.push({ id: ++n, at: T0 + ms, f }); return n; }; globalThis.clearTimeout = (id) => { jobs = jobs.filter((j) => j.id !== id); };
  const seen = []; const run = (ms) => { for (const end = T0 + ms; T0 < end;) { T0 += 100; for (const j of jobs.filter((q) => q.at <= T0)) { jobs = jobs.filter((q) => q !== j); j.f(); } const now = get('toast').set.has('on') ? get('toastT').textContent + ' / ' + get('toastX').textContent.replace('\n', ' ') : ''; if (seen.at(-1)?.s !== now) seen.push({ s: now, at: T0 }); } };
  const up = (q) => seen.filter((x) => x.s === q).map((x) => (seen[seen.indexOf(x) + 1]?.at ?? T0) - x.at), line = (l) => `Lv.${l} / ${LEVEL_TIPS[l].say}`;
  const fresh = (o = {}) => { jobs = []; seen.length = 0; get('toast').set.clear(); const p = createProgress(), late = []; let cover = false; p.setTips({ covered: () => cover, unread: (l) => late.push(l) }); Object.assign(p.state, o); return { p, late, cover: (v) => { cover = v; } }; };
  { const { p, late } = fresh(); p.gain(100); run(9000); ok('Lv.2 brings its tip, up long enough to read', p.state.lvl === 2 && up(line(2))[0] >= 4500 && !late.length, up(line(2)) + ' ms'); p.gain(175); run(9000); p.gain(280); run(9000); p.gain(415); run(9000); ok('  and so do 3, 4 and 5', [3, 4, 5].every((l) => up(line(l))[0] >= 4500)); p.gain(580); run(9000); ok('  from Lv.6 on it is as it was', seen.some((x) => x.s === 'Lv.6 / You walk a little faster')); }
  { const { p } = fresh(); p.gain(100); p.toast('Weather', 'Rain', ''); p.toast('New terrain', 'Forest', 'x'); run(16000); ok('others waiting do not cut it short, and still come', up(line(2))[0] >= 4500 && seen.some((x) => x.s === 'Forest / x'), up(line(2)) + ' ms'); }
  { const { p } = fresh({ lvl: 3 }); p.toast('Morning', 'Dew on every blade', 'x'); p.toast('Weather', 'Rain', ''); run(6000); const none = !seen.some((x) => x.s); p.toast('Quest complete', 'a', 'b'); run(6000); const own = seen.some((x) => x.s === 'a / b'); p.state.lvl = 4; p.toast('Morning', 'Dew on every blade', 'x'); run(6000);
    ok('before Lv.4 not a word about the dew or the weather, only what you did yourself; from Lv.4 on they come', none && own && seen.some((x) => x.s === 'Dew on every blade / x')); }
  { const { p, late } = fresh(); p.gain(100 + 175); run(20000); ok('two levels at once: one notice, the newer', p.state.lvl === 3 && seen.filter((x) => x.s).length === 1 && seen.some((x) => x.s === line(3)) && late.join() === '2', 'told later: Lv.' + late); }
  { const { p, cover } = fresh(); cover(true); p.gain(100); run(15000); const none = !seen.some((x) => x.s); cover(false); run(3000); ok('under the map or in a talk it waits', none && seen.some((x) => x.s === line(2))); }
  { const { p } = fresh({ lvl: 4, xp: 400 }); run(5000); const quiet = !seen.some((x) => x.s); p.gain(15); run(9000); ok('a save from before is told its next level only', quiet && p.state.lvl === 5 && seen.filter((x) => x.s).length === 1 && up(line(5))[0] >= 4500); }
  { const { p } = fresh(); p.setToastFilter((k) => k === START_KIND || k === 'Welcome'); p.toast(START_KIND, ...START_WORDS, 'start'); p.toast('Welcome', 'Your first walk counts', '+50 XP'); run(14000); const s = seen.filter((x) => x.s); ok('the first words, then the welcome', s.length === 2 && s[0].s.startsWith(START_WORDS[0]) && up(s[0].s)[0] >= 4500 && up(s[1].s)[0] >= 3000); }
  globalThis.document = real.d; globalThis.setTimeout = real.st; globalThis.clearTimeout = real.ct; Date.now = real.now;
}
void T;
console.log(failed ? `\n${failed} failed` : '\nall passed');
setTimeout(() => process.exit(failed ? 1 : 0), 50);
