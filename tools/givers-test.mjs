// The gear people give, as the crafting panel lists it (src/folk/givers.js, src/crafting.js): everything has somebody who
// gives it or a way to get it, the tip says the true next step all through a story, and what is yours is not greyed.
//   node tools/givers-test.mjs   (and once more in Korean by itself)
import { spawnSync } from 'child_process';
const ko = process.argv[2] === 'ko';
const els = new Map(), stub = () => ({ hidden: true, innerHTML: '', textContent: '', dataset: {}, addEventListener() {}, setAttribute() {}, getAttribute: () => null });
globalThis.document = { getElementById: (id) => { if (!els.has(id)) els.set(id, stub()); return els.get(id); }, createElement: stub };
globalThis.location = { search: ko ? '?lang=ko' : '?lang=en' }; globalThis.localStorage = { getItem: () => null, setItem() {} }; globalThis.window = globalThis; globalThis.self = globalThis; globalThis.addEventListener = () => {}; globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.Request = class { constructor(u) { this.url = u; } }; globalThis.fetch = () => new Promise(() => {});

const { REWARDS, MASKS, createRewards } = await import('../src/folk/rewards.js');
const { BEATS, STORIES, storyOf, nextStep } = await import('../src/folk/stories.js');
const { byId, homeOf } = await import('../src/folk/people.js');
const { GIVERS, PARTS, partOf, howToGet, giftParts, giftHead } = await import('../src/folk/givers.js');
const { LADDER } = await import('../src/folk/ladder.js');
const { createCrafting, GEAR_ORDER } = await import('../src/crafting.js');
const { default: KO } = await import('../src/i18n/ko.js');

let failed = 0; const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const ids = Object.keys(REWARDS), at = { x: 0, z: 0 }, name = (id) => (ko ? byId[id].name.ko : byId[id].name.en);
console.log(ko ? '--- Korean' : '--- English');

/* ---------- who gives what ---------- */
const lost = ids.filter((id) => !GIVERS[id] && !MASKS.includes(id));
ok('every reward has somebody who gives it, or is one of the masks', lost.length === 0, lost.join(', '));
const gives = Object.values(BEATS).flat().filter((q) => q.give).map((q) => q.give);
ok('nothing is given twice, and nothing unknown is given', new Set(gives).size === gives.length && gives.every((id) => REWARDS[id]), `${gives.length} given + ${MASKS.length} masks = ${ids.length}`);
ok('no mask is given by a person too', MASKS.every((id) => !GIVERS[id]));
ok('whoever gives it does so at a step of their own story', Object.values(GIVERS).every((g) => storyOf(byId[g.who].story).path.some(([w, k]) => w === g.who && k === g.beat)));
ok('there are as many stories as masks, at least', STORIES.length >= MASKS.length);

/* ---------- the tip, all the way through each story ---------- */
let wrong = [];
for (const id in GIVERS) {
  const G = GIVERS[id], st = storyOf(byId[G.who].story), done = {};
  for (const [who, beat] of st.path) {
    const h = howToGet(id, done, at, ko);
    if (!h.from.includes(name(G.who))) wrong.push(id + ': no giver');
    if (beat === G.beat) { if (h.next.includes('{') || !(ko ? /^지금 찾아가면/ : /^Go to them now/).test(h.next)) wrong.push(id + ' at ' + beat + ': ' + h.next); break; }
    if (!h.next.includes(name(who)) || !/\d\s?k?m$/.test(h.next)) wrong.push(id + ' at ' + beat + ': ' + h.next);
    const p = homeOf(byId[who]); if (Math.abs(h.d - Math.hypot(p.x, p.z)) > 1) wrong.push(id + ' at ' + beat + ': distance');
    done[beat] = 1;
  }
}
ok('the tip names the giver, and whom to see next at every step', wrong.length === 0, wrong.slice(0, 4).join(' | '));
ok('on the other side of a lens it names no way there', !/\d/.test(howToGet('wind', {}, null, ko).next));
{ const done = {}; const n = MASKS.map((id) => howToGet(id, done, at, ko)); ok('the masks say how many stories, one to five', n.every((h, i) => (i === 0 || h.from.includes(String(i + 1))) && !h.from.includes('{')), n[4].from);
  for (const st of STORIES.slice(5, 7)) for (const [, k] of st.path) done[k] = 1; ok('  and count the ones seen, whichever', /2/.test(howToGet(MASKS[4], done, at, ko).next)); }

/* ---------- the panel ---------- */
const progress = { state: { lvl: 3, craft: {} }, count: () => 0, takeItem: () => false, gain() {}, toast() {}, touch() {} }, rewards = createRewards(progress);
const craft = createCrafting({ progress, gifts: () => { const q = { own: rewards.own, done: rewards.done, at, ko, lvl: progress.state.lvl, now: rewards.now }; return { parts: giftParts(q), ...giftHead(q) }; } });
const html = () => els.get('craftList').innerHTML, rowOf = (id) => html().match(new RegExp(`<li class="([^"]*)" data-gift="${id}">(.*?)</li>`)), note = () => els.get('craftNote').textContent;
craft.open();
ok('the six you make are there as before, with their button', GEAR_ORDER.every((id) => html().includes(`data-make="${id}"`)) && /0.*6/.test(note()), note());
ok('and every reward under them, greyed, with a tip', ids.every((id) => { const r = rowOf(id); return r && r[1] === 'gift off' && /class="getby"/.test(r[2]); }));
ok('none of them has a button', !/data-gift[^]*data-make/.test(html()));
ok('below Lv.6 it says when people begin to ask', /Lv\.6/.test(html())); progress.state.lvl = 6; craft.render(); ok('  and from Lv.6 on, what to look for, and when more of them ask', !/Lv\.6\b/.test(html()) && /❗/.test(html()) && /❗[^<]*Lv\.7\b/.test(html()));
{ const tip = (id) => rowOf(id)[2].match(/class="getby">(.*)<\/small>/)[1], gated = ids.filter((id) => GIVERS[id]), lv = (id) => LADDER[byId[GIVERS[id].who].story];
  ok('  a tip says the level it opens at, if you are not there yet', gated.every((id) => (lv(id) > 6) === new RegExp(`Lv\\.${lv(id)}\\b`).test(tip(id))), tip('goatshoes').replace(/<[^>]+>/g, ''));
  const order = [...html().matchAll(/data-gift="(\w+)"/g)].map((m) => m[1]).filter((id) => GIVERS[id] && partOf(id) === 'wear').map(lv); ok('  what is open now at the top, then level by level', order.every((l, i) => !i || order[i - 1] <= l), order.join(' '));
  rewards.mark('md1'); craft.render(); const Q = ko ? '콩 까는 할머니' : 'the bean lady';
  ok('one under way: said at the top, and the tips of the others say it comes first', html().includes(Q) && !/❗/.test(html()) && !/Lv\.|퀘스트|quest/.test(tip('chair')) && /퀘스트 다음에|After the quest/.test(tip('fireworks')) && /Lv\.30/.test(tip('goatshoes')), tip('fireworks').replace(/<[^>]+>/g, ''));
  delete rewards.done.md1; progress.state.lvl = 30; craft.render(); ok('at Lv.30 nothing waits for a level any more', !/Lv\./.test(html())); }
{ const p = giftParts({ own: () => false, done: {}, at, ko }); ok('each part has the nearest to get at the top', p.every((q) => q.rows.every((r, i) => !i || q.rows[i - 1].how.d <= r.how.d))); ok('the parts hold all of them once', p.length === PARTS.length && p.flatMap((q) => q.rows).length === ids.length && ids.every((id) => PARTS.some(([k]) => k === partOf(id)))); }
rewards.give('chair'); rewards.keep('rabbitmask'); craft.render();
ok('what is yours is not greyed, and needs no tip', ['chair', 'rabbitmask'].every((id) => { const r = rowOf(id); return r[1] === 'gift' && !/class="getby"/.test(r[2]); }));
ok('  it is counted, but not among the six', html().includes(`2/${ids.length}`) && craft.made.length === 0 && /0.*6/.test(note()));
for (const id of GEAR_ORDER) progress.state.craft[id] = true; craft.render(); ok('all six made: said without calling the whole list complete', note() === (ko ? KO['You have made all there is to make.'] : 'You have made all there is to make.'));
if (ko) { const bare = html().replace(/<svg.*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').match(/[A-Za-z]{3,}/g) || []; ok('no English is left in the Korean panel', bare.length === 0, bare.slice(0, 5).join(' ')); }
ok('no place left unfilled', !/\{\w+\}|undefined|NaN/.test(html()));
{ const t0 = performance.now(); for (let i = 0; i < 50; i++) craft.render(); console.log(`      ${((performance.now() - t0) / 50).toFixed(2)} ms to write the list`); }

if (!ko) { const r = spawnSync(process.execPath, [process.argv[1], 'ko'], { encoding: 'utf8' }); process.stdout.write(r.stdout + r.stderr); if (r.status) failed++; }
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed'); process.exit(failed ? 1 : 0);
