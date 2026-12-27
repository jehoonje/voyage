// Whoever is in a hurry: runs up to people with the stick held, closes the talk, walks off in the middle, reloads. What was
// asked is done once and never asked again, and what they give is given once.
//   node tools/folk-hasty-test.mjs
import { open, DT } from './folk-world.mjs';
const { BEATS, STORIES, FIRST, beatFor, storyOf } = await import('../src/folk/stories.js');
const { byId } = await import('../src/folk/people.js');
let bad = 0, n = 0; const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + info : ''}`); };
const all = Object.entries(BEATS).flatMap(([who, l]) => l.map((q) => ({ who, q })));
/** as things stand when this is what they have to say */
const before = (who, q) => { const done = {}, path = storyOf(byId[who].story).path, k = path.findIndex(([, id]) => id === q.id); for (const [, id] of k > 0 ? path.slice(0, k) : []) done[id] = 1; for (const id of q.need) done[id] = 1; if (beatFor(who, done) !== q) for (const p of BEATS[who]) if (p !== q && p.not === undefined && !p.need.length) done[p.id] = 1; return { done, own: {}, on: {}, seen: {} }; };
const start = (who, folk, items) => { const W = open(folk, items), h = W.homeOf(who); W.go(h.x + 30, h.z); W.r = W.rec(who); return W; };
const speak = (W) => { W.by(W.r); W.run(0.2); W.r.tag.t.click(); return !!W.F.debug.talk; };
const toAsk = (W) => { W.run(70, () => !W.F.debug.talk || W.F.debug.talk.stage === 'ask'); return !!W.F.debug.talk; };
const yes = (W) => W.ui('fk-picks').kids[0].click();
/** do what was asked, up to the moment they begin to thank you, with the stick held from before it */
function doIt(W, q) {
  const thanks = () => !!W.F.debug.talk && W.F.debug.talk.stage === 'after', D = W.F.debug.deed;
  if (q.deed === 'bring') return thanks();
  if (q.deed === 'race') { for (let t = 0; t < 60 && W.F.debug.deed && D.won === null; t += DT) { const a = Math.atan2(D.x - W.P.x, D.z - W.P.z); if (D.t > 0) { W.P.x += Math.sin(a) * 5.4 * DT; W.P.z += Math.cos(a) * 5.4 * DT; } W.run(DT / 2); } return W.run(20, thanks); }
  if (q.deed === 'emote') { W.run(0.3); W.ui('fk-picks').kids[0].click(); return W.run(4, thanks); }
  if (q.deed === 'still') return W.run(13, thanks);
  for (const p of D.spots) { W.put(p.x, p.z); W.run(0.1); } W.stick = 1; W.by(W.r, 5); W.run(0.1); return thanks();
}
const again = (W, q, who) => { const S = start(who, W.save(), {}), c = beatFor(who, S.rewards.done); S.by(S.r); S.run(4); const T = S.F.debug.talk; return c !== q && !(T && T.beat === q) && !S.F.debug.deed; };
const count = (W, k) => W.log.filter((l) => l[0] === k).length;

const part = process.argv[2]; // (deeds | words: one half alone)
if (part !== 'words') for (const { who, q } of all.filter((b) => b.q.deed)) {
  const why = []; const items = q.bring ? { [q.bring[0]]: q.bring[1] } : {};
  for (const how of ['ran on', 'closed', 'reloaded']) {
    const W = start(who, before(who, q), { ...items }); if (!speak(W) || !toAsk(W)) { why.push('no ask'); break; } yes(W); if (!doIt(W, q)) { why.push(how + ': no thanks'); continue; }
    if (how === 'ran on') { W.stick = 1; W.run(3.2); W.put(W.r.P.x + 20, W.r.P.z); W.run(0.3); W.stick = 0; } else if (how === 'closed') { W.stick = 0; W.run(0.5); W.ui('fk-shut').click(); }
    if (!W.rewards.done[q.id]) why.push(how + ': not done'); const S = how === 'reloaded' ? start(who, W.save(), {}) : W; S.run(3);
    if (how !== 'reloaded' && (W.F.debug.talk || W.F.debug.deed)) why.push(how + ': still at it');
    if (how !== 'reloaded' && count(W, 'xp') !== 1) why.push(`${how}: XP ${count(W, 'xp')} times`);
    if (q.give && !S.rewards.own(q.give)) why.push(how + ': no reward'); if (!again(S, q, who)) why.push(how + ': asked again');
  }
  if (q.deed === 'find') { const W = start(who, before(who, q)); speak(W); toAsk(W); yes(W); const p = W.F.debug.deed.spots[1]; W.put(p.x, p.z); W.run(0.2); const S = start(who, W.save()); S.run(1); const D = S.F.debug.deed; if (!D || D.got !== 1 || !D.spots[1].got || S.F.debug.talk) why.push('a search is not gone on with after a reload');
    S.go(S.r.P.x + 100, S.r.P.z); const off = !S.F.debug.deed; S.go(S.r.home.x + 30, S.r.home.z); S.run(0.5); if (!off || !S.F.debug.deed || S.F.debug.deed.got !== 1) why.push('nor after going far off'); }
  if (q.deed === 'race') { // that shoelace: one short stop, about half way, and on to the flag
    const L = start(who, before(who, q)); speak(L); toAsk(L); yes(L); const D = L.F.debug.deed; let stops = 0, was = false, s = 0; for (let t = 0; t < 90 && L.F.debug.deed && D.won === null; t += DT) { const a = Math.atan2(D.x - L.P.x, D.z - L.P.z); if (D.t > 0 && Math.hypot(D.x - L.P.x, D.z - L.P.z) > 8) { L.P.x += Math.sin(a) * 4 * DT; L.P.z += Math.cos(a) * 4 * DT; } L.run(DT / 2); if (L.r.lacing) s += DT; if (L.r.lacing && !was) stops++; was = !!L.r.lacing; } if (stops !== 1 || s > 2 || D.won !== false) why.push(`stops ${stops}, ${s.toFixed(1)} s, won ${D.won}`); }
  if (q.deed === 'race') { const W = start(who, before(who, q)); speak(W); toAsk(W); yes(W); const D = W.F.debug.deed; for (let t = 0; t < 60 && D.won === null; t += DT) { const a = Math.atan2(D.x - W.P.x, D.z - W.P.z); if (D.t > 0) { W.P.x += Math.sin(a) * 5.4 * DT; W.P.z += Math.cos(a) * 5.4 * DT; } W.P.vx = 5; W.run(DT / 2); } W.put(D.x + 40, D.z); W.run(0.3); if (!W.rewards.done[q.id] || W.F.debug.deed) why.push('run, and gone on: not done');
    const V = start(who, before(who, q)); speak(V); toAsk(V); yes(V); V.run(7.5); if (V.F.debug.deed.show < 3.6 || V.F.debug.deed.t < 0) why.push('the flag shown, a count of three, and still not off');
    V.afoot = false; V.run(1); V.afoot = true; V.run(0.2); if (!V.F.debug.deed) why.push('a jump on the way calls it off'); // (it did: and they asked all over again)
    V.afoot = false; V.run(3); V.afoot = true; if (V.rewards.done[q.id] || V.F.debug.deed) why.push('left in the middle: done'); V.go(V.r.P.x + 60, V.r.P.z); speak(V); V.run(0.5); if (!V.F.debug.talk || V.F.debug.talk.i !== V.F.debug.talk.lines.length - 1) why.push('and all of it told again'); }
  ok(`${who} (${q.deed}): done once, thanked or not, and not asked again`, !why.length, why.join(', '));
}
if (part !== 'deeds') { const why = { last: [], shut: [], mid: [] };
  for (const { who, q } of all.filter((b) => !b.q.deed)) {
    if (!q.ask) { let W = start(who, before(who, q)); if (!speak(W)) { why.last.push(who + ' silent'); continue; } W.run(80, () => !W.F.debug.talk || W.F.debug.talk.i >= W.F.debug.talk.lines.length - 1); W.run(0.1); W.stick = 1; W.run(3.2); if (!W.rewards.done[q.id]) why.last.push(q.id);
      W = start(who, before(who, q)); speak(W); W.run(1); W.ui('fk-shut').click(); if (!W.rewards.done[q.id] || (q.give && !W.rewards.own(q.give))) why.shut.push(q.id); }
    const W = start(who, before(who, q)); speak(W); if (W.F.debug.talk.lines.length < 3) continue; W.run(60, () => !W.F.debug.talk || W.F.debug.talk.i === 1); W.stick = 1; W.run(0.3); W.stick = 0; const off = !W.F.debug.talk && !W.rewards.done[q.id]; W.go(W.r.P.x + 12, W.r.P.z); speak(W); W.run(0.5); if (!off || !W.F.debug.talk || W.F.debug.talk.i !== 1) why.mid.push(q.id);
  }
  ok('gone on at the last words: heard', !why.last.length, why.last.join(' ')); ok('closed: heard, and what they give is yours', !why.shut.length, why.shut.join(' ')); ok('walked off in the middle: on from there, not from the start', !why.mid.length, why.mid.join(' ')); }
{ // before Lv.6: a word and no more, but for the first friend and what is begun already
  const none = { done: {}, own: {}, on: {}, seen: {} }, early = open(none, {}, 3), later = open(none, {}, 6), h = early.homeOf('taeo'); early.go(h.x + 30, h.z); later.go(h.x + 30, h.z);
  ok('to begin with nobody but the first friend has anything to ask; from Lv.6 on they do', !early.F.callers(3000).some((q) => Math.hypot(q.x - h.x, q.z - h.z) < 5) && later.F.callers(3000).some((q) => Math.hypot(q.x - h.x, q.z - h.z) < 5) && !early.F.strangers().length && later.F.strangers().length > 0 && early.F.friend.news);
  const r = early.rec('taeo'); early.by(r); early.run(0.2); r.tag.t.click(); const T = early.F.debug.talk; ok('spoken to all the same, they have a word and ask for nothing', !T || !T.beat);
  const begun = open({ ...none, done: { [storyOf(byId.taeo.story).path[0][1]]: 1 } }, {}, 3); begun.go(h.x + 30, h.z); ok('a story begun already goes on', begun.F.pins().length > 0 && begun.F.callers(1e5, 99).length > early.F.callers(1e5, 99).length); }
console.log(`\n${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
