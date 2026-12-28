// Which story opens when, and one at a time (src/folk/ladder.js, folk.js): the levels go by what the things given can do; while one
// is under way nobody else asks; whoever had several begun loses nothing; and nobody is ever left with nothing they can do.
//   node tools/ladder-test.mjs
import { open } from './folk-world.mjs';
const { FIRST } = await import('../src/folk/first.js');
const { STORIES, BEATS, QUESTS, beatFor, nextStep, ended, storyOf } = await import('../src/folk/stories.js');
const { byId, PEOPLE, homeOf } = await import('../src/folk/people.js');
const { REWARDS, MASKS, cleanFolk, joinFolk } = await import('../src/folk/rewards.js');
const { LADDER, POWER, FOLK_LVL, underWay, heldBack, nextOpening, begun, laidDown, downMark, upMarks } = await import('../src/folk/ladder.js');
const KO = (await import('../src/i18n/ko.js')).default;
let bad = 0, n = 0; const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + info : ''}`); };
const gives = (st) => st.path.map(([p, k]) => BEATS[p].find((b) => b.id === k).give).filter(Boolean), power = (st) => Math.max(...gives(st).map((g) => POWER[g])), far = (st) => { const h = homeOf(byId[st.path[0][0]]); return Math.hypot(h.x, h.z); };
const rungs = [...STORIES].sort((a, b) => LADDER[a.id] - LADDER[b.id] || far(a) - far(b)), S = (id) => STORIES[id - 1];

/* ---------- the levels ---------- */
if (process.argv[2] === 'table') { for (const st of rungs) console.log(`Lv.${LADDER[st.id]} | ${st.name.ko} | ${st.path.slice(0, 4).map(([p]) => byId[p].name.ko).join(' · ')} | ${gives(st).map((g) => KO[REWARDS[g].name] + ' (' + KO[REWARDS[g].desc] + ')').join(' / ')} | ${(far(st) / 1000).toFixed(1)}`); process.exit(0); }
ok('every story has a level, from 6 to 30, and every reward its weight', STORIES.every((st) => LADDER[st.id] >= FOLK_LVL && LADDER[st.id] <= 30) && Object.keys(LADDER).length === STORIES.length && Object.keys(REWARDS).every((k) => (MASKS.includes(k) ? !POWER[k] : POWER[k] >= 1 && POWER[k] <= 5)) && Math.min(...Object.values(LADDER)) === 6 && Math.max(...Object.values(LADDER)) === 30);
ok('the more it can do, the later it opens (but for the very first)', rungs.slice(1).every((st, i) => !i || power(rungs[i]) <= power(st)) && LADDER[1] === 6, rungs.map((st) => power(st)).join(' '));
{ const gap = []; for (let l = 6; l < 30; l++) if (!Object.values(LADDER).includes(l) && !Object.values(LADDER).includes(l + 1)) gap.push(l); ok('no two levels in a row open nothing, and to Lv.25 none at all', !gap.length && Array.from({ length: 20 }, (_, i) => i + 6).every((l) => Object.values(LADDER).includes(l)), gap.join(' ')); }
ok('two to choose from to begin with, both within 4 km', rungs.filter((st) => LADDER[st.id] === 6).length === 2 && rungs.slice(0, 2).every((st) => far(st) < 4000));
ok('the next level that opens some', nextOpening(1) === 6 && nextOpening(6) === 7 && nextOpening(25) === 27 && nextOpening(30) === 0 && nextOpening(99) === 0);

/* ---------- one at a time ---------- */
const doneTo = (st, k) => Object.fromEntries(st.path.slice(0, k).map(([, id]) => [id, 1])), held = (st, d, lvl, now = 0) => heldBack(st, d, lvl, underWay(d, now));
ok('nothing begun: each by its level', STORIES.every((st) => (held(st, {}, 15) === null) === (LADDER[st.id] <= 15) && (LADDER[st.id] <= 15 || held(st, {}, 15).lvl === LADDER[st.id])));
ok('one begun: all others wait for it, at any step of it', STORIES.every((st) => st.path.slice(0, -1).every((_, i) => { const d = doneTo(st, i + 1); return held(st, d, 30) === null && STORIES.every((q) => q === st || held(q, d, 30).busy === st); })));
ok('its end opens the others', STORIES.every((st) => STORIES.every((q) => held(q, doneTo(st, 9), 30) === null)));
ok('begun above your level: it goes on all the same', held(S(22), doneTo(S(22), 2), 7) === null && underWay(doneTo(S(22), 2)).length === 1);
{ const d = { ...doneTo(S(2), 2), ...doneTo(S(3), 1), ...doneTo(S(22), 3) };
  ok('several from before: go on with any of them, but begin none', [2, 3, 22].every((i) => held(S(i), d, 6) === null) && held(S(1), d, 30).busy);
  ok('  gone on with one, the others wait', held(S(3), d, 6, 3) === null && held(S(2), d, 6, 3).busy === S(3) && held(S(22), d, 6, 3).busy === S(3));
  ok('  and come back after it', [2, 22].every((i) => held(S(i), { ...d, ...doneTo(S(3), 9) }, 6, 3) === null)); }
ok('the first friend: always in the first days; later, not in the middle of a story', held(FIRST, doneTo(S(2), 1), 3) === null && held(FIRST, {}, 9) === null && !!held(FIRST, doneTo(S(2), 1), 9).busy);
ok('which one it is is kept in the save, and joined', cleanFolk({ set: { now: 7 } }).set.now === 7 && !cleanFolk({ set: { now: 'x' } }).set && joinFolk({ set: { now: 3 } }, { set: { now: 5 } }).set.now === 5);

/* ---------- never left with nothing to do ---------- */
{ let stuck = ''; // from any mess of steps done, at any level from 6: someone has the next step of a story to give, until all that your level opens is done
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < 400 && !stuck; t++) {
    const lvl = 6 + Math.floor(rnd() * 25), d = {}; let now = 0; for (const st of STORIES) if (rnd() < 0.25) Object.assign(d, doneTo(st, 1 + Math.floor(rnd() * 5))); const had = Object.keys(d), were = STORIES.filter((st) => begun(st, d));
    for (let k = 0; k < 130; k++) { const o = STORIES.filter((st) => !ended(st, d) && !held(st, d, lvl, now)); if (!o.length) break; const st = o[Math.floor(rnd() * o.length)], nx = nextStep(st, d), q = beatFor(nx[0], d); if (!q) { stuck = `${st.id} ${nx}`; break; } d[q.id] = 1; if (nextStep(st, d) !== nx) now = ended(st, d) ? 0 : st.id; if (underWay(d, now).length > 1 && now) stuck = 'two at once'; }
    if (!STORIES.every((st) => ended(st, d) || (LADDER[st.id] > lvl && !were.includes(st))) || !had.every((k) => d[k])) stuck ||= 'left over at Lv.' + lvl;
  }
  ok('400 saves in any state, at any level: all that is open can be played to its end, nothing lost', !stuck, stuck); }

/* ---------- in the world ---------- */
const none = { done: {}, own: {}, on: {}, seen: {} }, near = (W, id, R = 60) => { const h = homeOf(byId[id]); return W.F.callers(1e5, 200).some((q) => Math.hypot(q.x - h.x, q.z - h.z) < R); };
const meet = (W, id) => { const h = W.homeOf(id); W.go(h.x + 30, h.z); const r = W.rec(id); W.by(r); W.run(0.2); r.tag.t.click(); return r; };
const said = (W) => (W.F.debug.talk ? W.F.debug.talk.lines : []), hearOut = (W) => W.run(90, () => !W.F.debug.talk || W.F.debug.talk.stage === 'ask'), pick = (W, k) => W.ui('fk-picks').kids[k].click(), toasts = (W, k) => W.log.filter((l) => l[0] === k).map((l) => l[1]);
{ const W = open(none, {}, 3); ok('before Lv.6 nobody but the first friend asks', !W.F.callers(1e5, 200).some((q) => PEOPLE.some((p) => Math.hypot(homeOf(p).x - q.x, homeOf(p).z - q.z) < 3)) && !W.F.strangers().length && W.F.friend.news);
  meet(W, 'mandeok'); ok('  spoken to all the same: a word, no asking, and from which level', !!W.F.debug.talk && !W.F.debug.talk.beat && /Lv\.6/.test(said(W).at(-1)), said(W).join(' / ')); }
{ const W = open(none, {}, 12); W.go(0, 0); ok('at Lv.12 those of its stories and below ask, the others not', near(W, 'noah') && near(W, 'mandeok') && !near(W, 'taeo') && !near(W, 'garam'));
  const r = meet(W, 'taeo'); W.run(0.2); ok('  above it: no ❗ over them, and they say Lv.23', !W.F.debug.talk.beat && /Lv\.23/.test(said(W).at(-1)) && (hearOut(W), !W.rewards.done.to1), said(W).at(-1)); void r;
  meet(W, 'mandeok'); hearOut(W); pick(W, 0); W.run(1); ok('a yes: it is under way, and on the map alone', W.rewards.done.md1 && W.rewards.now === 1 && W.F.pins().length === 1 && W.F.pins()[0].quest === QUESTS.bs1.ko);
  ok('  only the next of it has a ❗: nobody of another story, nor those of its own whose turn it is not', W.F.callers(1e5, 200).length === 1 && near(W, 'boksun') && !near(W, 'noah') && !near(W, 'yeonhwa') && !W.F.strangers(1e5).length);
  meet(W, 'noah'); ok('  another cannot be taken: they say which comes first', !W.F.debug.talk.beat && said(W).at(-1).includes(QUESTS.bs1.ko), said(W).at(-1)); hearOut(W); W.run(1); W.by(W.rec('noah')); W.run(4); ok('    and do not begin by themselves', !W.F.debug.talk && !W.F.debug.deed);
  meet(W, 'yeonhwa'); ok('  of its own story, too early: whom to see first', !W.F.debug.talk.beat && /{|}/.test(said(W).join('')) === false && said(W).length > 1, said(W).at(-1)); hearOut(W);
  const V = open(W.save(), {}, 12); V.go(0, 0); ok('  the same after a reload', V.F.callers(1e5, 200).length === 1 && near(V, 'boksun'));
  for (const id of ['boksun', 'eden', 'yeonhwa', 'mandeok']) { meet(W, id); hearOut(W); W.run(1); } W.run(20, () => !W.F.debug.scene2); W.run(1);
  ok('  seen to its end, the others ask again', ended(S(1), W.rewards.done) && !W.rewards.now && near(W, 'noah') && near(W, 'danbi') && !near(W, 'taeo') && !W.F.pins().length); }
{ const W = open(none, {}, 12); meet(W, 'noah'); hearOut(W); pick(W, 0); hearOut(W); W.run(0.5);
  ok('a yes with nothing in hand yet: it is under way while you fetch it', !W.rewards.done.no1 && W.rewards.now === 4 && W.F.pins()[0].quest === QUESTS.no1.ko && toasts(W, 'New quest').length === 1 && !near(W, 'mandeok') && near(W, 'noah'), toasts(W, 'New quest').join());
  const kept = W.save();
  W.go(0, 0); meet(W, 'noah'); hearOut(W); pick(W, 1); hearOut(W); W.run(1); ok('  "later" lays it down, and the others ask again', !W.rewards.now && !W.F.pins().length && near(W, 'mandeok') && laidDown(S(4), W.rewards.done)); W.go(0, 0); meet(W, 'noah'); hearOut(W); pick(W, 0); ok('    and a yes takes it up again', W.rewards.now === 4 && !laidDown(S(4), W.rewards.done) && !near(W, 'mandeok'));
  const V = open(kept, { wood: 5 }, 12); V.go(0, 0); ok('  after a reload too', V.F.pins().length === 1 && !near(V, 'mandeok')); meet(V, 'noah'); hearOut(V); pick(V, 0); hearOut(V); V.run(1); ok('  brought: on to the next', V.rewards.done.no1 && V.F.pins()[0].quest === QUESTS.js1.ko); }
{ const W = open({ ...none, done: { ...doneTo(S(2), 2), ...doneTo(S(3), 1) } }, {}, 8); W.go(0, 0); ok('two begun before this, above your level: both go on', W.F.pins().length === 2 && near(W, 'bonggu') && near(W, 'seori') && !near(W, 'mandeok'));
  meet(W, 'seori'); hearOut(W); W.run(1); ok('  the one you go on with is the one', W.F.pins().length === 1 && W.F.pins()[0].quest === QUESTS.ma1.ko && !near(W, 'bonggu')); meet(W, 'bonggu'); ok('  the other says so', said(W).at(-1).includes(QUESTS.ma1.ko)); hearOut(W); }
/* ---------- given up (포기) ---------- */
{ const d = doneTo(S(3), 2), down = (q) => { q[downMark(S(3), q)] = 1; }, up = (q) => { for (const k of upMarks(S(3), q)) q[k] = 1; }; down(d);
  ok('given up: nothing under way, all the others open again, its steps still done', laidDown(S(3), d) && !underWay(d, 3).length && held(S(1), d, 30) === null && held(S(3), d, 6) === null && d.gr1 && d.se1);
  const old = doneTo(S(3), 2), J = (a, b) => joinFolk({ done: a, set: { now: 3 } }, { done: b, set: { now: 3 } }).done;
  ok('  another device or the server still has it under way: joined either way round, it stays given up', laidDown(S(3), J(old, d)) && laidDown(S(3), J(d, old)) && !underWay(J(d, old), 3).length);
  const e = { ...d }; up(e); ok('  taken up again on one: under way on both', !laidDown(S(3), J(d, e)) && !laidDown(S(3), J(e, d)) && underWay(J(e, d)).length === 1); const f = { ...e }; down(f); ok('  and given up once more', laidDown(S(3), J(e, f)) && laidDown(S(3), J(f, d)));
  const g = { ...d }; for (let i = 0; i < 12; i++) { up(g); down(g); } ok('  as often as you like, and it is kept in the save', laidDown(S(3), g) && laidDown(S(3), cleanFolk(JSON.parse(JSON.stringify({ done: g }))).done) && !Object.values(BEATS).flat().some((b) => /^q\d/.test(b.id))); }
{ const W = open({ ...none, done: { first1: 1 } }, {}, 30); W.go(0, 0); meet(W, 'garam'); hearOut(W); pick(W, 0); W.run(1); meet(W, 'seori'); hearOut(W); W.run(1); const xp = W.log.filter((l) => l[0] === 'xp').length;
  ok('the glasses won, and then given up: they are yours still', W.rewards.own('glasses') && W.F.pins()[0].id === 3 && W.F.giveUp(3) && W.rewards.own('glasses') && !W.F.pins().length && !W.rewards.now); ok('  a second press does nothing, nor one for a story not under way', !W.F.giveUp(3) && !W.F.giveUp(1) && !W.F.giveUp(0) && !W.F.giveUp(NaN));
  W.go(0, 0); ok('  the others ask again; the map does not send you back to it', near(W, 'mandeok') && near(W, 'taeo') && !near(W, 'maru'));
  meet(W, 'seori'); ok('  who gave it does not begin again', !W.F.debug.talk.beat); hearOut(W); W.run(1); ok('    and gives nothing a second time', W.log.filter((l) => l[0] === 'xp').length === xp && !W.F.debug.talk);
  const at3 = W.save();
  meet(W, 'mandeok'); hearOut(W); pick(W, 0); W.run(1); ok('  another taken meanwhile: the one given up waits for it', W.F.pins().length === 1 && W.F.pins()[0].id === 1 && held(S(3), W.rewards.done, 30, W.rewards.now).busy === S(1));
  const V = open(at3, {}, 30); V.go(0, 0); meet(V, 'garam'); ok('  the one it began with does not begin it anew, and says where it goes on', !V.F.debug.talk.beat && said(V).at(-1).includes(QUESTS.ma1.ko) && !/[{}]/.test(said(V).at(-1)), said(V).at(-1)); hearOut(V);
  meet(V, 'maru'); ok('  whoever comes next has a ❗ and asks first whether to go on', !!V.F.debug.talk.beat.goon && (hearOut(V), V.F.debug.talk.stage === 'ask'), said(V).join(' / ')); pick(V, 1); V.run(1); ok('    "later": still given up, and nothing heard', !V.F.debug.talk && laidDown(S(3), V.rewards.done) && !V.rewards.done.ma1);
  V.go(0, 0); meet(V, 'maru'); hearOut(V); pick(V, 0); V.run(0.3); ok('    "go on": it is under way again, from this step', V.F.pins()[0].id === 3 && !!V.F.debug.talk && V.F.debug.talk.beat.id === 'ma1' && !near(V, 'mandeok')); hearOut(V); V.run(1); ok('    and on it goes', V.rewards.done.ma1 && V.F.pins()[0].quest === QUESTS.dd1.ko); }
{ const W = open(none, { wood: 5 }, 12); meet(W, 'noah'); hearOut(W); pick(W, 0); hearOut(W); W.run(1); W.F.giveUp(4); W.go(0, 0); W.pr.state.items.wood = 5; meet(W, 'noah'); hearOut(W); W.run(1); ok('what was handed over is not asked for again, nor given back', W.rewards.done.no1 && W.pr.state.items.wood === 5 && laidDown(S(4), W.rewards.done)); }
{ const W = open({ ...none, done: { first1: 1, ...doneTo(S(7), 2) } }, {}, 12); meet(W, 'nuri'); hearOut(W); pick(W, 0); W.run(0.5); const D = W.F.debug.deed; W.put(D.spots[1].x, D.spots[1].z); W.run(0.3); const had = D.got, r = W.rec('nuri');
  ok('in the middle of a search: put by, and not taken up by itself', W.F.giveUp(7) && !W.F.debug.deed && (W.go(r.home.x + 30, r.home.z), W.run(2), !W.F.debug.deed && !W.F.debug.talk));
  W.go(0, 0); meet(W, 'nuri'); hearOut(W); pick(W, 0); W.run(0.5); ok('  asked anew and agreed to: what was found stays found', had === 1 && !!W.F.debug.deed && W.F.debug.deed.got === 1 && !laidDown(S(7), W.rewards.done)); }
{ const W = open(none, {}, 30); meet(W, 'taeo'); hearOut(W); pick(W, 0); W.run(5); ok('a race is run or left, it is no quest yet: nothing to give up', !W.F.pins().length && !W.F.giveUp(2) && !!W.F.debug.deed);
  const V = open({ ...none, done: { first1: 1, ...doneTo(S(2), 2), ...doneTo(S(3), 1) } }, {}, 30); V.go(0, 0); ok('two begun from before: each can be given up by itself', V.F.pins().length === 2 && V.F.giveUp(2) && V.F.pins().length === 1 && V.F.pins()[0].id === 3 && !near(V, 'mandeok') && V.F.giveUp(3) && near(V, 'mandeok')); }
{ const all = Object.assign({ first1: 1 }, ...STORIES.filter((s) => s.id !== 9).map((s) => doneTo(s, 9)), doneTo(S(9), 2), { q9off1: 1 }), W = open({ ...none, done: all }, {}, 30); W.go(0, 0); const c = W.F.callers(2500, 8), h = homeOf(byId.bora); ok('nothing else left: the map shows the way back to the one given up', c.length === 1 && Math.hypot(c[0].x - h.x, c[0].z - h.z) < 1); }
{ const W = open(none, {}, 9); W.go(0, 0); W.run(1); ok('the first friend’s favour is no quest to give up', !W.F.pins().length && !W.F.giveUp(0)); }
{ const own = {}, on = {}; for (const k in REWARDS) { own[k] = 1; on[k] = 1; } const why = []; // (everything owned beforehand: every story still runs, nothing given twice)
  for (const st of STORIES.filter((q) => q.path.every(([p, k]) => !BEATS[p].find((b) => b.id === k).deed || BEATS[p].find((b) => b.id === k).deed === 'bring'))) { const W = open({ ...none, own, on }, { wood: 50, flowers: 9, berry: 9, mushroom: 9 }, 34);
    for (const [who, k] of st.path) { meet(W, who); hearOut(W); if (W.F.debug.talk) { pick(W, 0); hearOut(W); } W.run(1); if (!W.rewards.done[k]) { why.push(k); break; } } if (W.F.debug.scene2) W.run(20, () => !W.F.debug.scene2); if (!ended(st, W.rewards.done) || Object.keys(W.save().own).length !== Object.keys(REWARDS).length || W.log.some((l) => /undefined/.test(l.join(' ')))) why.push(st.id); }
  ok('owning every reward beforehand breaks no step', !why.length, why.join(' ')); }
{ const W = open({ ...none, done: Object.assign({ first1: 1 }, ...STORIES.filter((s) => LADDER[s.id] <= 7).map((s) => doneTo(s, 9))) }, {}, 8); W.go(-9000, -9000); const c = W.F.callers(2500, 8); ok('nobody near: the map still shows whom to go to', c.length === 1 && c[0].far && Math.hypot(c[0].x - homeOf(byId.solbi).x, c[0].z - homeOf(byId.solbi).z) < 1, c[0] && Math.round(c[0].d) + ' m');
  const Z = open({ ...none, done: Object.assign({ first1: 1 }, ...STORIES.filter((s) => LADDER[s.id] <= 8).map((s) => doneTo(s, 9))) }, {}, 8); Z.go(0, 0); ok('  nor anybody at all when all your level opens is done', !Z.F.callers(1e5, 200).length); }
{ const W = open({ ...none, done: { first1: 1 } }, {}, 30); W.go(0, 0); W.run(1); const real = process.hrtime.bigint; const t0 = real(); W.run(20); console.log(`      ${(Number(real() - t0) / 1e6 / 600).toFixed(3)} ms a frame, away from everyone`); }
ok('what they say and what the panel says is there in Korean', ['(They will ask you for help from Lv.{n})', '(First finish the quest you are on: {quest}. Or give it up on the map)', 'Give up', 'Give up this quest?', 'Keep going', '(The quest you gave up: {quest})', '(The quest you gave up goes on {km} {dir} of here: {quest})', 'You keep everything you were given. Go back to them any time to carry on from here.', 'Opens at Lv.{n}', 'After the quest you are on', 'more of them ask at Lv.{n}', 'Finish the quest you are on, and you can take another · {quest}'].every((k) => /[가-힣]/.test(KO[k] || '')));
void storyOf;
console.log(`\n${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
