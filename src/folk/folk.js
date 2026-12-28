// The people of the land, in the world (people.js: who; stories.js: what they say; rewards.js: what they give; doing.js:
// what they are at). A person is drawn only near you, their house stands from further off. Whoever has something to tell
// you wears a ❗ over the head: stand by them for two seconds, or tap them, and the camera goes in close and they talk,
// one bubble after another. Pushing the stick (or the ×) ends it at once, and it does not begin again by itself till
// you have been away. These are the only ones in the land who talk: the bots never do.
import * as THREE from 'three';
import { createCharacter } from '../character/character.js';
import { sample } from '../world.js';
import { seatSpots, stepOff, sitDown, SIT_TIME } from '../seats.js';
import { PEOPLE, byId, homeOf } from './people.js';
import { BEATS, IDLE, STORIES, QUESTS, questOf, storyOf, beatFor, nextStep, ended, isStep, linesOf, wayTo, fillWay } from './stories.js';
import { REWARDS, RESTS, MASKS } from './rewards.js';
import { DOING, STAND, CHAIR, ENDS, lapAt, talkPose } from './doing.js';
import { makeProp, HELD, SOLID } from './props.js';
import { EMOTES } from '../emotes.js';
import { speak, voiceOf } from './voice.js';
import { FRIEND, FIRST_BEATS, BUGGY_BY, settleFriend } from './first.js';
import { makeGlow, pointAt } from '../beacon.js';
import { goId as goOf, begun, underWay, heldBack, questNow, laidDown, downMark, upMarks } from './ladder.js';

export const FAR_HOUSE = 700, SHOW = 110, KEEP = 150, NEAR = 4.5, DWELL = 2, REACH = 13; // m, s: house up; person drawn; let go of; how near counts; how long; how far a tap reaches
const BREAK = 17, AWAY = 9, FIRE_AT = 1.35, FIRE_SEE = 380;
const LAST = 99, RACE_M = 120, STILL = 10, WITH = 1.5, WITH_R = 12, FIND_R = [13, 30], FOUND = 3.2, LEAN = 2.5; // (with: s of an emote together, and how near; find: how far off the things lie, and how near is found)
const FLAG = 2.2, LACE = 1.5, SHOWN = 3.6, OFF_FOOT = 2.5; // s: the one stop for the shoelace; the flag shown before the race; this long off your feet (a jump, a stumble down a bank are nothing) and it is left for another time
const STEP_XP = 30, STORY_XP = 150;
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------------------------------------------------------------- places (pure: tools/folk-test.mjs) */
/** a place given in someone's own frame (x to their left as they face, z ahead) */
export function placeFrom(c, at) { const s = Math.sin(c.face), k = Math.cos(c.face); return { x: c.x + at.x * k + at.z * s, z: c.z - at.x * s + at.z * k, face: c.face + (at.face || 0) }; }
/** where a story's people come together at its end */
export function endCentre(st) { const h = homeOf(byId[st.at]); return st.id === 4 ? { ...placeFrom(h, { x: 0, z: FIRE_AT }), face: h.face } : h; }
/** where Noah's kind keep their fire */
export const fireOf = (p) => (DOING[p.does].fire ? placeFrom(homeOf(p), { x: 0, z: FIRE_AT }) : null);
/** an open stretch for a race: the way (rad) and how long, over the evenest dry ground */
export function raceWay(x, z, h = (a, b) => sample(a, b).h, len = RACE_M) {
  let best = null;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2; let was = h(x, z), rough = 0, d = 0;
    for (let s = 5; s <= len; s += 5) { const y = h(x + Math.sin(a) * s, z + Math.cos(a) * s); if (y < 0.5 || Math.abs(y - was) > 3.2) break; rough += Math.abs(y - was); was = y; d = s; }
    const score = d - rough * 1.4; if (!best || score > best.score) best = { a, d, score };
  }
  return best;
}
/** where the things to look for lie about a place: dry, not steep, well apart; the same each time */
export function findSpots(x, z, n, h = (a, b) => sample(a, b).h) {
  const out = []; const y0 = h(x, z);
  for (let i = 0; i < n; i++) {
    let best = null;
    for (let k = 0; k < 40; k++) {
      const a = ((i + 0.15 + 0.7 * ((k * 0.618 + 0.3) % 1)) / n) * Math.PI * 2, d = FIND_R[0] + (FIND_R[1] - FIND_R[0]) * ((k * 0.414 + i * 0.31) % 1), X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d, y = h(X, Z);
      if (y < 0.45) continue; const tilt = Math.abs(h(X + 1.2, Z) - h(X - 1.2, Z)) + Math.abs(h(X, Z + 1.2) - h(X, Z - 1.2)), s = tilt * 3 + Math.abs(y - y0) * 0.25;
      if (!best || s < best.s) best = { x: X, z: Z, s };
    }
    if (best) out.push({ x: best.x, z: best.z });
  }
  return out;
}
/** how long a bubble stays before the next comes by itself: time to read it at leisure (a tap brings the next at once) */
export const beatTime = (s, ko) => (/^[.…]+$/.test(s) ? 2 : clamp(1.7 + s.length * (ko ? 0.13 : 0.075), 2.4, 8));
const TAP_REST = 0.22; // s: two taps in a row are one

/** kept with what is done (rewards.js): a search promised, and each thing of it found; it goes on from there */
const goId = (q) => goOf(q.id), gotId = (q, i) => q.id + 'n' + i;
export function createFolk(ctx) {
  const { scene, camera, P, world, homes, fires, progress, rewards, bots, tt, ko, sfx, hero } = ctx;
  const now = () => performance.now() / 1000, ground = (x, z) => Math.max(sample(x, z).h, world.groundAt ? world.groundAt(x, z) ?? -1e9 : -1e9, ctx.deck(x, z) ?? -1e9);
  const say = (q) => (ko ? q.ko : q.en), nameOf = (p) => say(p.name);
  byId[FRIEND.id] = FRIEND; settleFriend(P.x, P.z); // (the first friend, at the camp nearest you)
  const spareBuggy = () => !(ctx.hasRide && ctx.hasRide('buggy')); FIRST_BEATS[0].when = spareBuggy; // (whoever has theirs already is not asked for the favour)
  const cast = [...PEOPLE, FRIEND].flatMap((p) => (p.mate ? [p, { ...p, ...p.mate, id: p.id + '2', mateOf: p.id, house: null }] : [p])); // (two in one spot: the second goes by the first)
  const recs = cast.map((p) => ({ p, k: p.mateOf || p.id, st: storyOf(p.story), D: DOING[p.does], char: null, P: { x: 0, y: 0, z: 0, face: 0, grounded: true, swim: false, land: 0, vy: 0, pace: 1 }, slot: '', t: Math.random() * 20, d: Infinity, v: 0, prop: null, held: null, dwell: 0, wait: false, hushed: 0, lace: 0, tag: null, up: false, look: 0, askew: 0 }));
  const recOf = Object.fromEntries(recs.map((r) => [r.p.id, r]));
  for (const q of recs) { q.main = recOf[q.k]; if (q.p.mateOf) q.main.mate = q; }
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), head = new THREE.Vector3(), eul = new THREE.Euler(0, 0, 0, 'YXZ');
  const cine = { w: 0, on: false, pos: new THREE.Vector3(), look: new THREE.Vector3(), hide: false };
  let talk = null, deed = null, scene2 = null, sit = null, slow = 0, build = 0, sky = 2, awake = true, flag = null;
  const groups = new Map(), lit = new Map(), guests = new Map(); // story id → what stands about its people at the end; who → their fire

  /* ---------------------------------------------------------------- on the screen */
  const el = (tag, cls, host, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; if (host) host.append(e); return e; };
  const ui = el('div', '', document.body); ui.id = 'folk';
  const tags = el('div', 'fk-tags', ui), chat = el('div', 'fk-chat', ui), who = el('b', 'fk-who', chat), pile = el('div', 'fk-pile', chat);
  const picks = el('div', 'fk-picks', ui), cap = el('div', 'fk-cap', ui), card = el('div', 'fk-end', ui), veil = el('div', 'fk-veil', ui);
  const shut = el('button', 'fk-shut', ui, '×'); shut.type = 'button'; shut.setAttribute('aria-label', tt('Close'));
  chat.hidden = picks.hidden = cap.hidden = card.hidden = shut.hidden = true; chat.setAttribute('aria-live', 'polite');
  shut.addEventListener('click', () => (scene2 ? (scene2.skip = true) : leave(true)));
  pile.addEventListener('click', () => hurry());
  card.addEventListener('click', () => { if (scene2) scene2.skip = true; });
  const RING = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="3" y="3" width="42" height="42" rx="11"/><path class="go" pathLength="1" d="M24 3h10a11 11 0 0 1 11 11v20a11 11 0 0 1-11 11H14A11 11 0 0 1 3 34V14A11 11 0 0 1 14 3z"/><path class="bang" d="M18.4 12.6a3.4 3.4 0 0 1 3.4-3.6h4.4a3.4 3.4 0 0 1 3.4 3.6l-1.1 13.2a2.9 2.9 0 0 1-2.9 2.6h-3.2a2.9 2.9 0 0 1-2.9-2.6zM19.2 35.4a4.8 4.6 0 1 0 9.6 0a4.8 4.6 0 1 0-9.6 0z"/></svg>';
  function tagFor(r) {
    const t = el('button', 'fk-tag', tags); t.type = 'button'; t.hidden = true;
    const m = el('span', 'fk-mark', t); m.innerHTML = RING; const n = el('span', 'fk-name', t, nameOf(r.p));
    t.addEventListener('click', (e) => { e.stopPropagation(); poke(r); });
    r.tag = { t, m, n, go: m.querySelector('.go'), x: NaN, y: NaN, k: -1, near: null, mark: null };
  }
  const caption = (s) => { if (!s) { cap.hidden = true; return; } if (cap.textContent !== s) cap.textContent = s; cap.hidden = false; };

  /* ---------------------------------------------------------------- where each is now */
  const done = () => rewards.done;
  let trial = 0; // (a story shown as ended just to look at it: main.js ?ending=)
  const over = (st) => st.id === trial || ended(st, done());
  /** each story opens at a level of its own, and one is under way at a time (ladder.js). Whoever cannot ask yet has a word for you
   *  all the same, and says what it waits for */
  let turn = null; const lvl = () => (ctx.lvl ? ctx.lvl() : progress.state.lvl || 1);
  const on = () => turn || (turn = underWay(done(), rewards.now)), hold = (st) => heldBack(st, done(), lvl(), on()), aside = (st) => laidDown(st, done()) && !ended(st, done());
  /** gone on with a step of it: this is the one now, till its end */
  function take(st) { if (aside(st)) for (const k of upMarks(st, done())) rewards.mark(k); turn = null; const id = st.id && begun(st, done()) && !ended(st, done()) ? st.id : 0; if (st.id && rewards.now !== id) rewards.set('now', id); }
  /** given up: laid down as it stands (ladder.js). Whoever is by does not begin about it again by themselves */
  function layDown(st) { rewards.mark(downMark(st, done())); turn = null; if (rewards.now) rewards.set('now', 0); for (const r of recs) if (r.st === st) { r.wait = true; r.left = null; } ctx.onChange(); }
  /** what somebody has to ask or tell now: who has it wears the ❗. In a story begun only whoever comes next */
  function news(r) {
    if (r.p.mateOf || (deed && deed.r !== r) || hold(r.st)) return null;
    const q = beatFor(r.p.id, done()); return q && r.st.id && !isStep(r.st, q.id) && begun(r.st, done()) ? null : q;
  }
  /** their own place, or with the others once their story has ended */
  function placeOf(r) {
    if (r.p.mateOf) { const q = placeOf(r.main), [x, z, face] = r.p.at; return { e: q.e, at: placeFrom(q.at, { x, z, face }) }; }
    const E = ENDS[r.st.id], e = over(r.st) && E.at[r.k] ? E.at[r.k] : null; return { e, at: e ? placeFrom(endCentre(r.st), { ...e, z: e.seat ? seatSpots(CHAIR)[0].z : e.z }) : homeOf(r.p) };
  }
  function stand(r) {
    const { e, at } = placeOf(r); r.slot = e ? 'end' : 'home'; r.v = 0; r.away = false; r.home = at; Object.assign(r.P, { x: at.x, z: at.z, face: at.face, y: ground(at.x, at.z), grounded: true });
    if (e && e.seat) r.P.y = ground(endCentre(r.st).x, endCentre(r.st).z); // (on the one level the chairs stand on)
    outfit(r);
  }
  /** what they hold and have by them, for where they are */
  function outfit(r) {
    for (const k of ['prop', 'held']) if (r[k]) { scene.remove(r[k]); r[k] = null; }
    if (r.ride) { r.ride.dispose(); r.ride = null; }
    if (r.slot !== 'home' || !r.char) return;
    if (r.p === FRIEND && spareBuggy() && ctx.showRide && (r.ride = ctx.showRide('buggy'))) { const q = placeFrom(r.home, BUGGY_BY); r.ride.stand(q.x, ground(q.x, q.z), q.z, q.face); }
    if (r.D.prop && !r.p.mateOf) { r.prop = makeProp(r.D.prop); r.prop.position.set(r.home.x, r.P.y, r.home.z); r.prop.rotation.y = r.home.face; scene.add(r.prop); }
    if (r.D.hold && HELD[r.D.hold]) { r.held = makeProp(r.D.hold); r.held.rotation.order = 'YXZ'; scene.add(r.held); }
  }
  function wake(r) {
    stand(r); r.char = createCharacter(scene, { cull: true }); r.char.root.visible = false;
    r.char.apply(r.p.look, r.p.x3).catch(() => { /* they stay unseen until it works */ }); outfit(r); if (!r.tag && !r.p.mateOf) tagFor(r);
  }
  function rest(r) { r.up = false; if (r.char) { r.char.dispose(); r.char = null; } outfit(r); if (r.tag) r.tag.t.hidden = true; r.dwell = 0; r.wait = false; if (deed && deed.r === r) endDeed(); }
  /** a thing spread on the ground: over its slope */
  function lay(m, c) { const e = 0.9, n = v1.set(ground(c.x - e, c.z) - ground(c.x + e, c.z), 2 * e, ground(c.x, c.z - e) - ground(c.x, c.z + e)).normalize(); m.quaternion.setFromUnitVectors(v2.set(0, 1, 0), n).multiply(new THREE.Quaternion().setFromAxisAngle(v2, c.face)); m.position.y += 0.03; }
  function keepFire(near, who_, id, f, big, ownerName) {
    const is = fires.list.find((q) => q.id === id), old = lit.get(who_);
    if (old && old !== id) { const q = fires.list.find((x) => x.id === old); if (q) fires.remove(q); lit.delete(who_); }
    if (near && !is) { fires.spawn(f.x, ground(f.x, f.z), f.z, { id, hub: true, mine: false, big, ownerName, litUntil: ctx.serverNow() + 1e12 }, true); lit.set(who_, id); }
    if (near && world.hideTreesNear) world.hideTreesNear(f.x, f.z, 5);
  }
  /** the houses, what stands about a story's end, the fires: looked over once a second */
  function tidy() {
    const N = [], pal = recOf[FRIEND.id];
    if (!pal.char) settleFriend(P.x, P.z); else if (pal.slot === 'home' && !(talk && talk.r === pal) && spareBuggy() !== !!pal.ride) outfit(pal); // (their buggy, once its model is here; gone once it is yours)
    for (const r of recs) {
      const h = r.p.house, at = r.char ? r.home : placeOf(r).at; r.d = Math.hypot((r.char ? r.P.x : at.x) - P.x, (r.char ? r.P.z : at.z) - P.z);
      if (h && Math.hypot(h.x - P.x, h.z - P.z) < FAR_HOUSE && !homes.occupied(h.x, h.z)) homes.showOther({ kind: 'house', x: h.x, z: h.z, face: h.face, tier: h.tier, stage: 5, shape: ctx.layout(h.style), name: nameOf(r.p), owner: 'folk:' + r.p.id });
      if (r.d < 260 && world.hideTreesNear) { world.hideTreesNear(at.x, at.z, r.D.prop ? 3.6 : 2.6); }
      if (r.char && r.d < SHOW) N.push(r);
    }
    for (const st of STORIES) {
      const c = endCentre(st), d = Math.hypot(c.x - P.x, c.z - P.z), E = ENDS[st.id], is = over(st), have = groups.get(st.id);
      if (is && E.prop && d < FIRE_SEE && !have) { const m = makeProp(E.prop); m.position.set(c.x, ground(c.x, c.z), c.z); m.rotation.y = c.face; if (E.lies) lay(m, c); scene.add(m); groups.set(st.id, m); }
      else if (have && (!is || d > FIRE_SEE + 60)) { scene.remove(have); groups.delete(st.id); }
      const g = guests.get(st.id);
      if (is && E.guest && d < 160 && !g) { const m = makeProp(E.guest.kind); m.visible = false; m.rotation.order = 'YXZ'; scene.add(m); guests.set(st.id, { m, E, c, t: 0 }); } else if (g && (!is || d > 200)) { scene.remove(g.m); guests.delete(st.id); }
      if (E.campfire) keepFire(is && d < FIRE_SEE, 'end-' + st.id, 'folk-end-' + st.id, c, false, '');
      if (is && d < 260 && world.hideTreesNear) world.hideTreesNear(c.x, c.z, E.R ? E.R + 3 : 4);
    }
    for (const p of PEOPLE) { // a fire of theirs is kept alight, for anyone to sit by; a great one once the story has ended
      const f = fireOf(p); if (!f) continue; const big = over(storyOf(p.story));
      keepFire(Math.hypot(f.x - P.x, f.z - P.z) < FIRE_SEE, p.id, 'folk-' + p.id + (big ? '-great' : ''), f, big, nameOf(p));
    }
    if (N.length && bots.makeRoom) bots.makeRoom(N.length, P);
  }

  /* ---------------------------------------------------------------- talking */
  const free = () => awake && !talk && !deed && !scene2 && !sit && ctx.can();
  function poke(r) { r = r.main; if (deed && deed.r === r && deed.kind === 'find' && !talk && r.d < REACH && ctx.can()) { if (deed.got < deed.spots.length) left(deed); return true; } if (r.d > REACH || (!news(r) && r.d > NEAR + 2)) return false; if (talk && talk.r === r) { hurry(); return true; } if (!free()) return false; begin(r); return true; }
  /** the words with the way in them: to the next of the story, as things will stand once this is heard */
  function words(r, list, id) {
    const d = { ...done(), ...(id ? { [id]: 1 } : {}) }, nx = nextStep(r.st, d), then = r.st.then, to = nx ? homeOf(byId[nx[0]]) : then ? homeOf(byId[then.to]) : null, w = to ? wayTo(r.P, to, ko) : { dir: '', km: '' };
    return list.map((s) => fillWay(s, w));
  }
  /** with nothing new to tell: a word or two, and why they cannot ask yet; and once their story has ended, whom you might look for
   *  next, if they would have you now */
  function small(r) {
    const o = over(r.st), l = say(IDLE[r.p.id][o ? 1 : 0]), n = r.st.then, h = o ? null : hold(r.st);
    if (h) return [...l, h.lvl ? tt('(They will ask you for help from Lv.{n})', { n: h.lvl }) : tt('(First finish the quest you are on: {quest}. Or give it up on the map)', { quest: say(questNow(h.busy, done())) })];
    if (!o && aside(r.st)) return [...l, tt('(The quest you gave up goes on {km} {dir} of here: {quest})', { quest: say(questNow(r.st, done())), km: '{km}', dir: '{dir}' })];
    if (!o) { const q = r.st.id && on().includes(r.st) && beatFor(r.p.id, done()); return q ? linesOf(q, done(), ko) : l; } // (of the story under way, but not their turn: whom to see first)
    const to = n && storyOf(byId[n.to].story); return to && r.p.id === r.st.at && !begun(to, done()) && !hold(to) ? [...l, ...say(n)] : l;
  }
  /** whoever comes next in a story given up asks first whether you want to go on with it (if they would not ask anything by themselves) */
  const goOnAsk = (r) => { const line = (l) => [IDLE[r.p.id][0][l][0], tt('(The quest you gave up: {quest})', { quest: say(questNow(r.st, done())) })];
    return { id: 'goon', goon: true, ko: line('ko'), en: line('en'), ask: { ko: ['이어서 할게요', '다음에요'], en: ["I'll go on with it", 'Maybe later'] }, no: { ko: [], en: [] } }; };
  function begin(r, beat = news(r), stage = 'say', lines = null) {
    if (beat && stage === 'say' && !beat.ask && aside(r.st)) beat = goOnAsk(r);
    const l = lines || (beat ? linesOf(beat, done(), ko) : small(r));
    const had = r.left && beat && stage === 'say' && r.left.id === beat.id ? Math.min(r.left.i, l.length - 1) - 1 : -1; r.left = null; // (broken off before: on from there, and not all of it again)
    talk = { r, beat, stage, lines: words(r, l, beat && beat.id), i: had, t: 0, len: 0.35, gone: false, lean: LEAN }; if (stage === 'after') owed(beat);
    r.dwell = 0; r.wait = true; r.talkFrom = r.P.face; cine.on = true;
    pile.replaceChildren(); who.textContent = nameOf(r.p); chat.hidden = false; shut.hidden = false; picks.hidden = true;
    document.body.classList.add('folk-talk'); ctx.onTalk(true);
  }
  function hurry() { if (talk && talk.stage !== 'ask' && talk.t > TAP_REST) talk.t = Math.max(talk.t, talk.len); }
  /** the talk is over (or left in the middle): the camera back, the screens back */
  function stop() {
    if (!talk) return; const { r, vow } = talk; if (talk.voice) talk.voice.stop(); talk = null; cine.on = false; if (r.char) r.char.speak(0); if (r.mate && r.mate.char) r.mate.char.speak(0);
    chat.hidden = shut.hidden = picks.hidden = true; document.body.classList.remove('folk-talk'); ctx.onTalk(false);
    if (vow) progress.toast('New quest', say(QUESTS[vow]), '');
  }
  /** broken off in the middle (shut: with the ×). What they asked for was done by the time they thank you, so that counts, heard
   *  out or not; so does a talk with nothing to answer once its last words are up, or closed. Otherwise whoever ran up to them,
   *  or on too soon, was told and asked the very same thing over and over. Any other goes on where it was */
  function leave(shut_ = false) {
    const T = talk; if (!T || !T.beat) return stop(); const { r, beat: q } = T;
    if (T.stage === 'after' || (T.stage === 'say' && !q.ask && (shut_ || T.i >= T.lines.length - 1))) return heard(r, q);
    stop(); if (T.stage !== 'no') r.left = { id: q.id, i: T.stage === 'say' ? Math.max(0, T.i) : LAST };
  }
  function bubble(s) {
    for (const q of pile.children) q.classList.remove('wait');
    const act = /^\([^!]*\)$/.test(s); talk.bub = el('p', act ? 'act' : '', pile, s); talk.by = talk.r.mate && talk.i % 2 ? talk.r.mate : talk.r; // (what is done and not said; two of them: turn about)
    while (pile.children.length > 3) pile.firstChild.remove(); // the last three stay up, the older ones fading
    if (talk.voice) talk.voice.stop(); talk.voice = speak(s, talk.by.p.id); talk.len = Math.max(talk.len, talk.voice.dur + 0.9);
  }
  function next() {
    const T = talk;
    if (++T.i < T.lines.length) { T.t = 0; T.told = false; T.len = beatTime(T.lines[T.i], ko); bubble(T.lines[T.i]); return; }
    const q = T.beat;
    if (T.stage === 'say' && q && q.ask) return ask(q);
    if (T.stage === 'no') { T.r.hushed = now() + 300; return stop(); }
    if (T.stage === 'short' || !q) { if (q && !deed) T.r.left = { id: q.id, i: LAST }; return stop(); }
    heard(T.r, q);
  }
  function ask(q) {
    talk.stage = 'ask'; picks.replaceChildren(); picks.hidden = false;
    say(q.ask).forEach((s, k) => { const b = el('button', k ? '' : 'yes', picks, s); b.type = 'button'; b.addEventListener('click', () => answer(q, !k)); });
  }
  function answer(q, yes) {
    if (!talk || talk.stage !== 'ask') return; const r = talk.r; picks.hidden = true; ctx.buzz('light');
    const first = r.st.id && r.st.path[0][1] === q.id; // (a story's first step, said yes to, is under way even while you are off to get what they need; and "later" lays it down again)
    if (!yes) { if (first && on().includes(r.st)) layDown(r.st); r.quietFor = q.id; again(r, q, 'no', say(q.no)); return; }
    if (q.goon) { take(r.st); stop(); ctx.onChange(); return begin(r); }
    const again_ = aside(r.st); if (again_) take(r.st); // (a yes takes up what was given up)
    if (q.deed === 'bring') {
      const has = progress.takeItem(q.bring[0], q.bring[1]); again(r, q, has ? 'after' : 'short', say(has ? q.after : q.short));
      if (!has && first && (again_ || !done()[goId(q)])) { rewards.mark(goId(q)); take(r.st); talk.vow = q.id; ctx.onChange(); } return;
    }
    if (q.deed) { stop(); ({ race, still, emote: together, find: search })[q.deed](r, q); return; }
    heard(r, q);
  }
  /** what they asked for is done: kept at once, before they have thanked you for it (what comes of it: heard) */
  function owed(q) { rewards.mark(q.id); if (talk) take(talk.r.st); ctx.onChange(); }
  /** the same talk goes on with other words */
  function again(r, q, stage, lines) { if (stage === 'after') owed(q); talk.stage = stage; talk.lines = words(r, lines, stage === 'after' ? q.id : null); talk.i = -1; talk.t = 0; talk.len = 0.25; }
  /** a beat heard to its end: it is done, and what comes of it */
  function heard(r, q) {
    const step = isStep(r.st, q.id), was = over(r.st);
    stop(); rewards.mark(q.id); if (step) take(r.st);
    const Q = questOf(q.id), got = q.give && rewards.give(q.give) ? REWARDS[q.give] : null, nx = nextStep(r.st, done());
    if (got) ctx.buzz('heavy'); else if (step) ctx.buzz('medium');
    // one short notice: what is done now, and what you were given for it; or what has begun
    if (Q && !q.end) progress.toast('Quest complete', say(Q), got ? `${tt(got.name)} · ${tt(got.desc)}` : q.ride ? tt('The Trail Buggy is yours · call it from Ride') : `+${STEP_XP} XP`);
    else if (step && !q.end && nx) progress.toast('New quest', say(QUESTS[nx[1]]), '');
    if (step) progress.gain(STEP_XP);
    if (q.ride) { ctx.buzz('heavy'); outfit(r); if (ctx.onRide) ctx.onRide(q.ride); }
    ctx.onChange(); if (step && ctx.onStep) ctx.onStep();
    if (q.end && !was) theEnd(r.st);
  }

  /* ---------------------------------------------------------------- something to do first */
  function endDeed() { if (deed && deed.r) deed.r.v = 0; if (deed && deed.show < SHOWN) shown(); if (deed && deed.spots) for (const q of deed.spots) { if (q.m) scene.remove(q.m, q.glow); if (q.el) q.el.remove(); } if (deed && deed.kind === 'emote') picks.hidden = true; if (flag) { scene.remove(flag); flag = null; } deed = null; caption(''); }
  /** left undone: another time, from the asking on */
  function drop() { const { r, q } = deed; endDeed(); r.wait = true; r.lacing = false; r.left = { id: q.id, i: LAST }; }
  function race(r, q) {
    const w = raceWay(r.P.x, r.P.z), len = Math.max(40, Math.min(RACE_M, w.d));
    const fx = r.P.x + Math.sin(w.a) * len, fz = r.P.z + Math.cos(w.a) * len;
    // a flag you can see from the start: three times a man's height, its cloth square to whoever comes running (it stood edge on to them), a shaft of light up from its top and a mark on the screen that stays on it
    flag = makeProp('flag'); flag.position.set(fx, ground(fx, fz), fz); flag.rotation.y = w.a + Math.PI + 0.25; flag.scale.setScalar(FLAG); scene.add(flag);
    const p = { x: fx, z: fz, m: flag, glow: makeGlow(24), el: el('i', 'fk-spot', tags), got: false }; p.el.append(el('b')); p.glow.position.copy(flag.position); p.glow.position.y += 2.7 * FLAG; p.glow.userData.ring.position.y -= 2.7 * FLAG; scene.add(p.glow);
    if (world.hideTreesNear) for (let s = 0; s <= len + 4; s += 4) world.hideTreesNear(r.P.x + Math.sin(w.a) * s, r.P.z + Math.cos(w.a) * s, 2.6);
    deed = { kind: 'race', r, q, a: w.a, len, x: fx, z: fz, t: -3, gone: 0, lace: 0, tied: false, off: 0, won: null, spots: [p], show: 0 }; r.away = true;
    document.body.classList.add('folk-talk'); ctx.onTalk(true); caption(tt('Run to that flag')); // (first of all, where it is: every button off the screen, and the eye goes there and back: shot)
  }
  /** the flag has been seen: the screens back */
  function shown() { deed.show = SHOWN; if (!talk && !scene2) { document.body.classList.remove('folk-talk'); ctx.onTalk(false); } }
  function raceStep(dt) {
    const D = deed, r = D.r;
    { const k = (D.beam = ((D.beam || 0) + dt * 0.7) % 1), ring = D.spots[0].glow.userData.ring; ring.scale.setScalar(1 + 0.45 * k); ring.material.opacity = 0.95 * (1 - k); }
    if (D.show < SHOWN) { if (D.show < 1.6 && D.show + dt >= 1.6 && ctx.look) ctx.look(D.a); P.vx = P.vz = 0; r.v = 0; r.P.face += wrap(D.a - r.P.face) * Math.min(1, dt * 6); if ((D.show += dt) >= SHOWN) shown(); return; }
    const was = D.t; D.t += dt; D.off = ctx.afoot() ? 0 : D.off + dt;
    if (D.t < 0) { const n = Math.ceil(-D.t); if (n !== Math.ceil(-was) || was === -3) sfx.play('pluck', { vol: 0.3, rate: 1, ui: true }); caption(String(n)); r.P.face += wrap(D.a - r.P.face) * Math.min(1, dt * 6); r.v = 0; return; }
    const toGo = Math.hypot(D.x - P.x, D.z - P.z), v = ctx.ownSpeed() * 1.03;
    if (D.won !== null && (D.off > OFF_FOOT || r.d > 25)) { const { q } = D; drop(); return heard(r, q); } // (run, and off without a word: it is run all the same)
    if (D.off > OFF_FOOT || r.d > 220) return drop(); // (off on a ride, or wandered away: another time)
    const laced = !D.tied && D.gone > D.len * 0.5; if (laced && (D.lace += dt) >= LACE) D.tied = true; // (that shoelace: once, and on)
    r.lacing = laced;
    const at = Math.hypot(D.x - r.P.x, D.z - r.P.z);
    r.v = laced || at < 1.6 ? 0 : Math.min(v, at * 3);
    if (r.v) { const a = Math.atan2(D.x - r.P.x, D.z - r.P.z); r.P.face += wrap(a - r.P.face) * Math.min(1, dt * 8); r.P.x += Math.sin(r.P.face) * r.v * dt; r.P.z += Math.cos(r.P.face) * r.v * dt; r.P.y = ground(r.P.x, r.P.z); D.gone += r.v * dt; }
    if (D.won === null) { if (toGo < 3.2) { D.won = true; sfx.play('levelup', { vol: 0.4 }); ctx.buzz('medium'); } else if (at < 2.4) D.won = false; }
    caption(D.won === null ? (D.t < 1 ? tt('Go!') : tt('To the flag · {n} m', { n: Math.round(toGo) })) : D.won ? tt('You got there first') : tt('They got there first'));
    if (D.won !== null && at < 2.6 && r.d < 9 && Math.hypot(P.vx, P.vz) < 0.8) { const { q, won } = D; endDeed(); r.lacing = false; r.away = true; begin(r, q, 'after', say(won ? q.after : q.lost)); }
  }
  function still(r, q) { deed = { kind: 'still', r, q, t: 0, x: P.x, z: P.z }; }
  function stillStep(dt, inp) {
    const D = deed, off = !ctx.afoot(); D.off = off ? (D.off || 0) + dt : 0; if (D.r.d > 14 || D.off > OFF_FOOT) return drop();
    if (off || inp.mag > 0.15 || Math.hypot(P.x - D.x, P.z - D.z) > 0.25) { D.t = 0; D.x = P.x; D.z = P.z; } else D.t += dt;
    caption(D.t > 0 ? tt('Keep still · {n}', { n: Math.ceil(STILL - D.t) }) : tt('Keep still for {n} seconds', { n: STILL }));
    if (D.t >= STILL) { const { q } = D; endDeed(); ctx.buzz('medium'); begin(D.r, q, 'after', say(q.after)); }
  }

  /** one of these emotes, with them: from the tray, or the button that comes up for the first of them */
  function together(r, q) {
    deed = { kind: 'emote', r, q, t: 0 }; const k = q.emote[0];
    picks.replaceChildren(); const b = el('button', 'yes', picks, tt(EMOTES[k].label)); b.type = 'button'; b.addEventListener('click', () => { ctx.buzz('light'); ctx.doEmote(k); }); picks.hidden = false;
  }
  function togetherStep(dt) {
    const D = deed; D.off = ctx.afoot() ? 0 : (D.off || 0) + dt; if (D.r.d > WITH_R || D.off > OFF_FOOT) return drop();
    const on = D.q.emote.includes(ctx.emote()); D.t = on ? D.t + dt : 0; if (picks.hidden !== on) picks.hidden = on;
    caption(on ? '' : tt('Your turn'));
    if (D.t >= WITH) { const { r, q } = D; endDeed(); ctx.buzz('medium'); begin(r, q, 'after', say(q.after)); }
  }
  /** things that lie about: go up to each, and then back to them */
  function search(r, q) {
    const [kind, n] = q.find, spots = findSpots(r.P.x, r.P.z, n);
    for (const p of spots) { p.m = makeProp(kind); p.m.scale.setScalar(1.7); p.m.position.set(p.x, ground(p.x, p.z), p.z); p.glow = makeGlow(); p.glow.position.copy(p.m.position); p.el = el('i', 'fk-spot', tags); p.el.append(el('b')); scene.add(p.m, p.glow); if (world.hideTreesNear) world.hideTreesNear(p.x, p.z, 2.2); }
    deed = { kind: 'find', r, q, spots, got: 0, t: 0, said: 0, by: 0 };
    if (!done()[goId(q)]) { rewards.mark(goId(q)); ctx.onChange(); } spots.forEach((p, i) => { if (done()[gotId(q, i)]) { lift(p); deed.got++; } }); deed.said = deed.got;
  }
  const lift = (p) => { p.got = true; scene.remove(p.m, p.glow); p.m = null; if (p.el) p.el.remove(); };
  /** a search promised before (a reload, or gone too far off): it goes on where it was, with no second asking */
  function goOn() {
    if (!free()) return; const d = done();
    for (const r of recs) { if (!r.char || r.d > 60) continue; const q = news(r); if (q && q.deed === 'find' && d[goId(q)] && !aside(r.st)) { search(r, q); return; } }
  }
  /** come back to them with some still out there: how many */
  function left(D) { D.said = D.got; D.by = 0; if (!D.q.left) return; const n = D.spots.length - D.got; begin(D.r, D.q, 'short', say(D.q.left).map((s) => s.replace('{n}', n))); }
  function searchStep(dt) {
    const D = deed; if (talk) return; D.t += dt; if (D.r.d > 90 || !D.r.char || !ctx.stay()) return drop();
    let near = Infinity;
    for (const p of D.spots) { if (p.got) continue; const d = Math.hypot(p.x - P.x, p.z - P.z); p.glow.userData.ring.scale.setScalar(1 + 0.45 * ((D.t * 0.7) % 1)); p.glow.userData.ring.material.opacity = 0.95 * (1 - (D.t * 0.7) % 1); if (d < FOUND) { lift(p); D.got++; rewards.mark(gotId(D.q, D.spots.indexOf(p))); ctx.onChange(); if (D.r.p === FRIEND) { const n = D.spots.length - D.got; progress.toast('Found', tt('Picked up a wheel nut'), n ? tt('{n} still to find', { n }) : tt('That was the last one · take them back to Duri')); } sfx.play('pluck', { vol: 0.35, rate: 1 + 0.15 * D.got, ui: true }); ctx.buzz('medium'); } else near = Math.min(near, d); }
    if (D.got < D.spots.length) { caption(D.r.p === FRIEND ? tt('Found {n} of {m} · go to the light', { n: D.got, m: D.spots.length }) : tt('Found {n} of {m} · {d} m', { n: D.got, m: D.spots.length, d: Math.round(near) })); D.by = D.r.d < NEAR && D.got > D.said ? D.by + dt : 0; if (D.by > 0.6 && ctx.can()) left(D); return; }
    caption(D.r.p === FRIEND ? tt('All {m} found · go back to Duri', { m: D.spots.length }) : tt('All found · go back to them'));
    if (D.r.d < 5.5) { const { r, q } = D; endDeed(); begin(r, q, 'after', say(q.after)); }
  }

  /* ---------------------------------------------------------------- the end of a story: everyone together */
  function theEnd(st) { scene2 = { st, t: 0, cut: false, skip: false, held: 0 }; document.body.classList.add('folk-talk'); ctx.onTalk(true); shut.hidden = false; card.replaceChildren(el('small', '', null, tt('A story ends')), el('b', '', null, say(st.name)), el('p', '', null, say(st.end)));
    if (document.fonts && document.fonts.load) document.fonts.load('16px "Gowun Batang"', card.textContent).catch(() => { /* the phone's own then */ }); } // (its letters are in before the notice is)
  const IN = 0.7, HOLD = 8.5;
  function endStep(dt) {
    const S = scene2, E = ENDS[S.st.id], c = endCentre(S.st); S.t += dt;
    const ready = () => recs.every((r) => r.st !== S.st || !E.at[r.k] || (r.char && r.char.ready));
    if (!S.cut) {
      veil.style.opacity = String(Math.min(1, S.t / IN));
      if (S.t < IN) return;
      S.cut = true; S.t = IN; // behind the dark: everyone to their place, and you a few steps before them
      for (const r of recs) if (r.st === S.st && E.at[r.k]) { if (!r.char) wake(r); else stand(r); }
      const y = placeFrom(c, { x: 0.6, z: (E.R || 1.6) + 3.4 }); ctx.moveTo(y.x, y.z, c.face + Math.PI); tidy();
    }
    if (!S.up) { S.held += dt; if (S.held < 0.5 || (!ready() && S.held < 4)) return; S.up = true; S.t = IN; card.hidden = false; }
    const a = c.face + 0.32 + (S.t - IN) * 0.022, g = ground(c.x, c.z), K = E.cam;
    cine.w = 1; const d = K.d * (camera.aspect < 1 ? 1.5 : 1); cine.pos.set(c.x + Math.sin(a) * d, 0, c.z + Math.cos(a) * d); cine.pos.y = Math.max(g + K.h, ground(cine.pos.x, cine.pos.z) + 0.8); cine.look.set(c.x, g + K.y + 0.25, c.z);
    veil.style.opacity = String(Math.max(0, 1 - (S.t - IN) / 0.8));
    if (S.t > IN + HOLD || (S.skip && S.t > IN + 1)) {
      scene2 = null; card.hidden = shut.hidden = true; veil.style.opacity = '0'; cine.on = false; document.body.classList.remove('folk-talk'); ctx.onTalk(false);
      if (S.st.id === trial) { for (const id in E.at) recOf[id].wait = true; return; }
      progress.toast('Quest complete', say(S.st.name), `+${STORY_XP} XP`); progress.gain(STORY_XP); for (const id in E.at) recOf[id].wait = true; masks(); ctx.onChange();
    }
  }

  /* ---------------------------------------------------------------- the folding chair: yours, or the one kept free */
  const OPENS = { chair: ['chair'], bench: ['mybench'], swing: ['swingframe', 'swingseat'], hammock: ['hammock'] };
  function sitDownAt(chair, own, id = 'chair') {
    sit = { chair, own, id, t: 0, x: chair.x, z: chair.z, face: chair.face, y: ground(chair.x, chair.z), mesh: null, fed: false };
    if (own) { const g = sit.mesh = new THREE.Group(), [a, b] = OPENS[id]; g.add(makeProp(a)); if (b) { sit.swing = makeProp(b); sit.swing.position.y = 2.12; g.add(sit.swing); } g.position.set(sit.x, sit.y, sit.z); g.rotation.y = sit.face; scene.add(g); }
    P.vx = P.vz = 0; ctx.onSit(true);
  }
  /** out of the bag: opened behind you, and sat down on */
  function openSeat(id = 'chair') {
    if (sit) { getUp(); return; }
    const name = REWARDS[id].name, room = id === 'swing' ? 1.1 : id === 'hammock' ? 1.4 : 0.7;
    const k = seatSpots(CHAIR)[0].z + stepOff(CHAIR), x = P.x - Math.sin(P.face) * k, z = P.z - Math.cos(P.face) * k;
    if (!ctx.can() || talk || deed || scene2) { progress.toast(name, tt('Not here'), tt('Stand somewhere open first')); return; }
    if (Math.abs(ground(x, z) - P.y) > 0.3 || (room > 1 && [0, 1, 2, 3].some((i) => Math.abs(ground(x + Math.sin(P.face + i * 1.571) * room, z + Math.cos(P.face + i * 1.571) * room) - P.y) > 0.4)) || (world.nearestTree && world.nearestTree(x, z, room))) { progress.toast(name, tt('Not here'), tt('Find a level spot')); return; }
    sitDownAt({ x, z, face: P.face }, true, id);
  }
  function getUp() { if (!sit) return; const S = sit; if (S.mesh) scene.remove(S.mesh); const p = placeFrom(S, { x: 0, z: seatSpots(CHAIR)[0].z + stepOff(CHAIR) }); P.x = p.x; P.z = p.z; P.y = ground(P.x, P.z); sit = null; ctx.onSit(false); }
  function sitStep(dt) {
    const S = sit; S.t += dt; const fit = hero.fit, z0 = seatSpots(CHAIR)[0].z, so = stepOff(CHAIR), q = sitDown(CHAIR, Math.min(S.t, SIT_TIME * 1.4), fit), p = placeFrom(S, { x: 0, z: z0 + so * (1 - q.k) });
    P.x = p.x; P.z = p.z; P.y = S.y; P.face = S.face; P.vx = P.vz = P.vy = 0; P.grounded = true; S.pose = q.pose;
    if (S.swing) { // rocking under the beam: gently in, to and fro, the legs a little ahead of it
      const a = 0.2 * Math.min(1, Math.max(0, S.t - 1) / 3) * Math.sin((S.t - 1) * 2.15); S.swing.rotation.x = a; const o = placeFrom(S, { x: 0, z: z0 + so * (1 - q.k) - 1.72 * Math.sin(a) }); P.x = o.x; P.z = o.z; P.y = S.y + 1.72 * (1 - Math.cos(a));
      S.pose = { ...q.pose, kneeL: (q.pose.kneeL || 0) - 1.4 * a, kneeR: (q.pose.kneeR || 0) - 1.4 * a, lean: (q.pose.lean || 0) + a * 0.8 };
    }
    if (S.id === 'hammock' && S.own) { const k = Math.min(1, S.t / 0.8), sw = 0.05 * Math.sin(S.t * 1.3); P.x = S.x + Math.cos(S.face) * sw; P.z = S.z - Math.sin(S.face) * sw; P.y = S.y + 0.3 * k * k * (3 - 2 * k); S.pose = EMOTES.lie.pose(1 + S.t); }
    const [need, secs] = RESTS[S.id];
    if (!S.fed && S.t > need) { S.fed = true; progress.addBuff('speed', 0.1, secs); progress.toast(REWARDS[S.id].name, tt('Well rested'), tt(secs === 240 ? 'You run 10% faster for 4 minutes' : secs === 180 ? 'You run 10% faster for 3 minutes' : 'You run 10% faster for 2 minutes')); }
  }
  /** the third chair, by Mandeok and Boksun */
  const spare = () => { const st = STORIES[0]; if (!over(st)) return null; const c = placeFrom(endCentre(st), { x: 1.62, z: 0.12, face: -0.22 }); return c; };

  /* ---------------------------------------------------------------- each frame */
  function live(r, dt) {
    const t = (r.t += dt), E = ENDS[r.st.id], ch = r.char, talking = talk && talk.r === r.main, busy = deed && deed.r === r && deed.kind === 'race';
    let pose, face = r.home.face, y = r.P.y, headY = 0;
    // how they turn to you: when you are near they look round; talking, the whole of them (but for those who sit)
    const dx = P.x - r.P.x, dz = P.z - r.P.z, to = Math.atan2(dx, dz), lone = r.p.mateOf ? r.D.mate : r.D.pose, seated = (r.slot === 'end' && !E.run && !E.stand) || (r.slot === 'home' && r.D.sits);
    if (busy) pose = r.lacing ? DOING.warmup.pose(8 + 0.6 + Math.min(1.6, deed.lace)) : r.v > 0.2 ? null : { ...STAND, armLZ: -0.3, armRZ: 0.3, lean: 0.12, elbowL: -0.7, elbowR: -0.7 };
    else if (r.slot === 'end') {
      if (E.run) { // the two of them, lap after lap, side by side
        const c = endCentre(r.st), L = lapAt(t2(r), E.R), R = Math.hypot(E.at[r.p.id].x, E.at[r.p.id].z), stopT = talking || (talk && talk.r.st === r.st);
        if (stopT) r.held2 = (r.held2 || 0) + dt;
        const vx = c.x + Math.sin(L.a) * R, vz = c.z + Math.cos(L.a) * R; r.P.x = vx; r.P.z = vz; y = r.P.y = ground(vx, vz); r.v = stopT ? 0 : L.v * R / E.R; face = L.a + Math.PI / 2;
        pose = r.v > 0.2 ? null : r.p.id === 'taeo' ? { ...STAND, lean: 0.55, armLX: -0.6, armRX: -0.6, elbowL: -0.35, elbowR: -0.35, headX: -0.2 + 0.05 * Math.sin(t * 6), legL: -0.1, legR: -0.1 } : DOING.yawn.pose(t);
      } else pose = E.pose(r.p.id, t, ch.fit);
      ch.doze(E.asleep === r.p.id && !talking);
    } else {
      pose = lone(t, ch.fit); if (r.D.sink) y -= r.D.sink; if (r.D.turn && !talking) face += r.D.turn(t); if (r.D.up && !talking) y += r.D.up(t);
      ch.doze(!!(r.D.eyes && !talking && r.D.eyes(t)));
    }
    if (r.away && !busy) { face = r.P.face; pose = talkPose(t, 0); if (!talking && r.d > 45) stand(r); } // (left where the race ended; back home once you have gone)
    if (talking) {
      const k = talk.by === r && talk.stage !== 'ask' && talk.voice && talk.i >= 0 && talk.t < talk.voice.dur ? 1 : 0; r.look += (k - r.look) * Math.min(1, dt * 8);
      if (!seated) { const T = talkPose(t, r.look), H = r.slot === 'home' && r.D.hold; pose = H ? { ...T, ...keepHold(r.D.hold, lone(t)) } : T; face = to + 0.24 * (talk.side || 0); } else pose = { ...pose, headX: 0.02 + 0.05 * Math.sin(t * 2.7) * r.look };
      const quiet = /^[.…]+$/.test(talk.lines[Math.max(0, talk.i)] || ''); ch.speak(k && !quiet ? 0.12 + 0.88 * Math.abs(Math.sin((talk.t / voiceOf(r.p.id).s) * Math.PI)) * (0.7 + 0.3 * Math.sin(t * 5.1)) : 0); // (in step with the syllables)
    } else { r.look = 0; ch.speak(r.D.yawns && r.slot === 'home' ? r.D.yawns(t) : 0); }
    if (!busy) { const lap = r.slot === 'end' && E.run && !talking; r.P.face += wrap(face - r.P.face) * Math.min(1, dt * (lap ? 12 : 5)); }
    if (pose) {
      if ((talking || (r.d < 7 && !scene2 && !r.D.eyes && !(r.slot === 'home' && r.D.low))) && !(E.asleep === r.p.id && r.slot === 'end' && !talking)) headY = clamp(wrap(to - r.P.face), -1.05, 1.05);
      r.askew += (headY - r.askew) * Math.min(1, dt * 4);
      const st = r.p.x3 && r.p.x3.stoop && !seated ? r.p.x3.stoop : 0;
      if (st || Math.abs(r.askew) > 0.02) pose = { ...pose, lean: (pose.lean || 0) + st * 0.7, headX: (pose.headX || 0) - st * 0.4, headY: (pose.headY || 0) * (1 - Math.min(1, Math.abs(r.askew) * 3)) + r.askew };
    }
    r.P.pace = busy ? Math.max(1, r.v / 4.8) : 1;
    const py = r.P.y; r.P.y = y; ch.animate(dt, r.P, r.v, pose); r.P.y = py;
    if (r.held) carry(r, talking);
  }
  const t2 = (r) => recOf[Object.keys(ENDS[r.st.id].at)[0]].lapT || 0;
  const LOW = { armLX: -0.75, armRX: -0.75, armLZ: 0.14, armRZ: -0.14, elbowL: -1.35, elbowR: -1.35 };
  /** what keeps hold of a thing while they talk: the arm it is on; both, brought down off the face */
  const keepHold = (kind, p) => (HELD[kind] && HELD[kind].both ? LOW : HELD[kind] && HELD[kind].hand === 'L' ? { armLX: p.armLX, armLZ: p.armLZ, elbowL: p.elbowL } : {});
  function carry(r, talking) {
    const H = HELD[r.D.hold], m = r.held, k = r.p.x3 ? r.p.x3.scale : 1, f = r.P.face; r.char.root.updateMatrixWorld(true);
    if (H.both) {
      r.char.point('handL', [0, -0.05, 0], v1); r.char.point('handR', [0, -0.05, 0], v2);
      const both = v1.distanceTo(v2) < 0.62 && !(talking && H.one); if (both) v1.lerp(v2, 0.5);
      if (H.eyes && both) { m.position.copy(r.char.point('head', H.eyes, v1)); eul.set(0.12, f + r.askew, 0, 'YXZ'); m.quaternion.setFromEuler(eul); m.scale.setScalar(k); return; } // (up to the eyes)
      m.position.copy(v1);
    } else m.position.copy(r.char.point(H.hand === 'L' ? 'handL' : 'handR', [0, -0.05, 0], v1));
    const [x, y, z] = H.at; m.position.x += (Math.cos(f) * x + Math.sin(f) * z) * k; m.position.y += y * k; m.position.z += (-Math.sin(f) * x + Math.cos(f) * z) * k;
    eul.set(H.pitch || 0, f + (H.flip ? Math.PI : 0), 0, 'YXZ'); if (H.flip) eul.x = -eul.x; if (H.hand === 'R' && talking) eul.x = 1.1; m.quaternion.setFromEuler(eul); m.scale.setScalar(k);
  }

  /** a mask for each of the first five stories seen to their end, whichever they are */
  function masks() { let n = 0; for (const id of MASKS.slice(0, STORIES.filter((st) => ended(st, done())).length)) if (rewards.keep(id)) { n++; progress.toast(REWARDS[id].name, tt('A mask to turn into an animal'), tt('Double-tap it in your bag to put it on')); } return n; }
  const GIVES = Object.values(BEATS).flat().filter((q) => q.give).map((q) => [q.id, q.give]); let healT = 2;
  function update(dt, inp) {
    if ((healT -= dt) <= 0) { healT = 20; if (!talk && !scene2 && rewards.heal(GIVES) + masks()) ctx.onChange(); } // (a thing an older version of the game dropped from the save)
    turn = null; if (!awake) return;
    if ((slow -= dt) <= 0) { slow = 1; tidy(); }
    if ((build -= dt) <= 0) { build = 0.3; // one of them at a time comes into being
      const w = recs.filter((r) => !r.char && r.d < SHOW + 12).sort((a, b) => a.d - b.d)[0]; if (w) wake(w);
      for (const r of recs) if (r.char && r.d > KEEP && !(scene2 && ENDS[scene2.st.id].at[r.k] && r.st === scene2.st)) rest(r); }
    if (scene2) endStep(dt); else if (!deed) goOn();
    if (deed) (deed.kind === 'race' ? raceStep(dt) : deed.kind === 'still' ? stillStep(dt, inp) : deed.kind === 'emote' ? togetherStep(dt) : searchStep(dt));
    if (sit) { if (inp.mag > 0.35 || !ctx.stay()) getUp(); else sitStep(dt); }
    // who is near, who you stand by
    const can = free(); let best = null;
    for (const r of recs) {
      if (!r.char) continue;
      r.d = Math.hypot(r.P.x - P.x, r.P.z - P.z); r.up = r.char.ready && r.d < SHOW; r.char.root.visible = r.up;
      for (const k of ['prop', 'held']) if (r[k]) r[k].visible = r.up; if (r.ride) r.ride.show(r.up);
      const want = over(r.st) && ENDS[r.st.id].at[r.k] ? 'end' : 'home';
      if (r.slot !== want && !(talk && talk.r === r) && !scene2) stand(r);
      if (r.wait && r.d > AWAY) r.wait = false;
      if (can && !r.wait && r.d < NEAR && Math.abs(P.y - r.P.y) < 3 && now() > r.hushed && news(r) && (!best || r.d < best.d)) best = r;
    }
    for (const r of recs) { if (r === best) r.dwell = Math.min(DWELL, r.dwell + dt); else if (r.dwell > 0) r.dwell = Math.max(0, r.dwell - dt * 2); }
    if (best && best.dwell >= DWELL && inp.mag < 0.15) begin(best);
    // the two runners keep the one clock, and stop it to talk
    for (const st of STORIES) if (ENDS[st.id].run && over(st)) { const a = recOf[Object.keys(ENDS[st.id].at)[0]]; if (!(talk && talk.r.st === st)) a.lapT = (a.lapT || 0) + dt; }
    if ((talk || (deed && deed.kind === 'still')) && inp.mag < 0.15) { P.vx = P.vz = 0; P.wind = null; } // (no gust, and no slow slide down a slope, carries you off in the middle of a word)
    if (talk) {
      const T = talk; T.push = inp.mag > 0.45 ? (T.push || 0) + dt : 0; T.off = ctx.can() ? 0 : (T.off || 0) + dt; // (off the ground for a moment is nothing)
      if (T.lean) { T.lean = inp.mag > 0.45 ? Math.max(0, T.lean - dt) : 0; T.push = 0; } // (you ran up to them and the stick is still held: that is no walking away)
      if (T.push > 0.16 || T.off > 0.4 || T.r.d > BREAK || !T.r.char) leave();
      else if (T.stage !== 'ask') { T.t += dt; if (T.bub && !T.told && T.t > (T.voice ? T.voice.dur : 0) + 0.15) { T.told = true; T.bub.classList.add('wait'); } if (T.t >= T.len) next(); }
    }
    for (const r of recs) if (r.up) live(r, dt);
    for (const g of guests.values()) { const w = g.E.guest.way((g.t += dt)); g.m.visible = !!w; if (w) { const p = placeFrom(g.c, w); g.m.position.set(p.x, ground(p.x, p.z) + w.y, p.z); g.m.rotation.set(w.tip || 0, p.face, 0); } }
    if ((sky -= dt) <= 0) { sky = 6 + Math.random() * 5; const st = STORIES.find((q) => ENDS[q.id].sky && over(q)); if (st) { const c = endCentre(st), d = Math.hypot(c.x - P.x, c.z - P.z); if (d < 260 && ctx.firework) ctx.firework(c.x + (Math.random() - 0.5) * 30, ground(c.x, c.z), c.z + 26 + Math.random() * 14); } }
  }

  /** after the walker's own camera is set: in close on whoever talks. Moves camera and look point (as runeFx.cine) */
  function shot(dt, eye, look) {
    if (scene2) { if (cine.w > 0 && scene2.cut) { eye.copy(cine.pos); look.copy(cine.look); } return !!(scene2.cut && scene2.up); }
    if (deed && deed.show < SHOWN) { // over to the flag, a moment before it, and back
      const D = deed, t = D.show, w = ease(t / 1.1) * ease((SHOWN - t) / 0.9), s = Math.sin(D.a), k = Math.cos(D.a), off = 12 - 2 * (t / SHOWN), y = ground(D.x, D.z);
      v1.set(D.x - s * off + k * 3.4, 0, D.z - k * off - s * 3.4); v1.y = Math.max(y + 4, ground(v1.x, v1.z) + 1.8); v2.set(D.x, y + 3.9, D.z);
      eye.lerp(v1, w); eye.y += Math.sin(Math.PI * w) * 7; look.lerp(v2, Math.min(1, w * 1.5)); return true;
    }
    cine.w = clamp(cine.w + (cine.on ? dt / 0.75 : -dt / 0.6), 0, 1); if (cine.w <= 0) return false;
    if (talk && talk.r.char) {
      const r = talk.r, a0 = Math.atan2(P.x - r.P.x, P.z - r.P.z);
      if (talk.side === undefined) { const c = Math.atan2(eye.x - r.P.x, eye.z - r.P.z); talk.side = wrap(c - a0) < 0 ? -1 : 1; }
      r.char.point('head', [0, 0.1, 0], head); if (talk.fresh === undefined) { cine.look.copy(head); talk.fresh = 1; }
      const tall = camera.aspect < 1, d = tall ? 1.75 : 1.5, a = a0 + 0.5 * talk.side;
      head.y += tall ? 0.2 : 0.12; cine.look.lerp(head, Math.min(1, dt * 5));
      cine.pos.set(cine.look.x + Math.sin(a) * d, cine.look.y + 0.06, cine.look.z + Math.cos(a) * d); cine.pos.y = Math.max(cine.pos.y, ground(cine.pos.x, cine.pos.z) + 0.35);
    }
    const w = ease(cine.w); eye.lerp(cine.pos, w); look.lerp(cine.look, w); return true;
  }
  /** the marks and the bubbles, where they belong on the screen now */
  function draw() {
    const w = innerWidth, h = innerHeight, hide = !!talk || !!scene2 || !awake || ctx.covered() || !!(deed && deed.show < SHOWN);
    for (const r of recs) {
      const T = r.tag; if (!T) continue;
      const q = r.up && !hide && !(deed && deed.r === r) ? news(r) : null, show = r.up && !hide && (q || r.d < 24);
      if (show) { v1.set(r.P.x, r.P.y + (r.slot === 'home' && r.D.low ? 0.95 : (r.slot === 'home' && r.D.sits) || (r.slot === 'end' && !ENDS[r.st.id].run && !ENDS[r.st.id].stand) ? 1.35 : 1.98 * (r.p.x3 ? r.p.x3.scale : 1)), r.P.z).project(camera); }
      if (!show || v1.z > 1 || v1.z < -1) { if (!T.t.hidden) T.t.hidden = true; continue; }
      T.t.hidden = false; const x = Math.round((v1.x + 1) / 2 * w), y = Math.round((1 - v1.y) / 2 * h);
      if (x !== T.x || y !== T.y) { T.x = x; T.y = y; T.t.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`; }
      if (T.mark !== !!q) { T.mark = !!q; T.m.hidden = !q; }
      const near = r.d < 24, reach = r.d < REACH; if (T.near !== near) { T.near = near; T.n.hidden = !near; } if (T.reach !== reach) { T.reach = reach; T.t.classList.toggle('reach', reach); }
      const k = Math.round(r.dwell / DWELL * 40) / 40; if (k !== T.k) { T.k = k; T.go.style.strokeDashoffset = String(1 - k); }
    }
    // each thing still to be found: a mark over it, or at the edge of the screen on the side it lies, pointing to it
    if (deed && deed.spots) for (const p of deed.spots) {
      if (p.got || !p.el) continue; if (p.el.hidden !== hide) p.el.hidden = hide; if (hide) continue;
      pointAt(p.el, v1.set(p.x, p.glow.position.y + 1.5, p.z), camera, w, h);
    }
    if (talk && talk.r.char) {
      talk.r.char.point('head', [0, 0.32, 0], v1).project(camera);
      const x = clamp((v1.x + 1) / 2 * w, w * 0.5 - 60, w * 0.5 + 60), y = clamp((1 - v1.y) / 2 * h, h * 0.24, h * 0.62);
      chat.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
    }
  }

  return {
    update, shot, draw, openSeat, cine,
    /** a tap on the world: them, or on with the talk. True if it was for us */
    tap(cx, cy) {
      if (scene2) { scene2.skip = true; return true; }
      if (talk) { hurry(); return true; }
      if (deed && deed.show < SHOWN) { deed.show = Math.max(deed.show, SHOWN - 0.9); return true; } // (seen it: back)
      let best = null, bd = Infinity;
      for (const r of recs) {
        if (!r.up || r.d > REACH) continue;
        v1.set(r.P.x, r.P.y + 0.1, r.P.z).project(camera); if (v1.z > 1) continue; v2.set(r.P.x, r.P.y + 1.8, r.P.z).project(camera);
        const x = (v1.x + 1) / 2 * innerWidth, y0 = (1 - v1.y) / 2 * innerHeight, y1 = (1 - v2.y) / 2 * innerHeight, y = clamp(cy, Math.min(y0, y1), Math.max(y0, y1)), d = Math.hypot(cx - x, cy - y);
        if (d < Math.max(28, Math.abs(y0 - y1) * 0.3) && d < bd) { bd = d; best = r; }
      }
      return best ? poke(best) : false;
    },
    /** how many stories you have seen to their end */
    get ended() { return STORIES.filter((st) => ended(st, done())).length; },
    get talking() { return !!talk || !!scene2; }, get sitting() { return !!sit; }, get frozen() { return !!sit || !!scene2 || !!(talk && talk.lean) || !!(deed && deed.show < SHOWN); }, get pose() { return sit ? sit.pose : null; }, get racing() { return !!deed; },
    /** the empty chair at your side, to sit down on (the button) */
    nearSeat() { if (sit || !free()) return false; const c = spare(); return !!c && Math.hypot(c.x - P.x, c.z - P.z) < 1.7; },
    takeSeat() { const c = spare(); if (c && !sit) sitDownAt(c, false); }, getUp,
    colliders() {
      const out = []; for (const r of recs) if (r.char && r.d < 40 && !(r.slot === 'end' && ENDS[r.st.id].run) && !(deed && deed.r === r)) { out.push({ x: r.P.x, z: r.P.z, r: 0.34, top: r.P.y + 1.7 }); if (r.ride) { const b = placeFrom(r.home, BUGGY_BY); for (const k of [-0.6, 0, 0.6]) out.push({ x: b.x + Math.sin(b.face) * k, z: b.z + Math.cos(b.face) * k, r: 0.62, top: r.P.y + 1.1 }); } const q = r.prop && SOLID[r.D.prop]; if (q) { const p = placeFrom(r.home, { x: q[0], z: q[1] }); out.push({ x: p.x, z: p.z, r: q[2], top: r.P.y + q[3] }); } }
      for (const st of STORIES) { const q = groups.has(st.id) && SOLID[ENDS[st.id].prop]; if (q) { const c = endCentre(st), p = placeFrom(c, { x: q[0], z: q[1] }); out.push({ x: p.x, z: p.z, r: q[2], top: ground(c.x, c.z) + q[3] }); } }
      return out;
    },
    /** what the map marks: the next one of the story under way */
    pins() { const d = done(), out = []; for (const st of on()) { const n = nextStep(st, d); if (n) { const h = homeOf(byId[n[0]]); out.push({ x: h.x, z: h.z, quest: say(QUESTS[n[1]]), id: st.id }); } } return out; }, // (no names: the quest's own words)
    /** those nearby you have not spoken to yet, and how many you have (goals.js) */
    strangers(R = 3600) { const d = done(), out = []; for (const p of PEOPLE) { const h = homeOf(p); if (Math.hypot(h.x - P.x, h.z - P.z) < R && storyOf(p.story).path[0][0] === p.id && !hold(storyOf(p.story)) && !(BEATS[p.id] || []).some((q) => d[q.id])) out.push({ kind: 'person', key: p.id, x: h.x, z: h.z }); } return out; },
    /** those about you with something to say, nearest first: the ones who wear a ❗. Nobody about, and nothing under way: whoever
     *  is nearest of those a story that is open to you begins with, however far; one given up only when there is no other */
    callers(R = 2500, n = 8) {
      if (!awake) return []; const out = [];
      for (const r of recs) { if (r.p.mateOf || (deed && deed.r === r)) continue; const h = r.char ? r.P : homeOf(r.p), m = Math.hypot(h.x - P.x, h.z - P.z); if (m < R && news(r) && !aside(r.st)) out.push({ x: h.x, z: h.z, d: m }); }
      if (!out.length && !deed && !on().length) for (const st of STORIES) if (!ended(st, done()) && !hold(st)) { const h = homeOf(byId[nextStep(st, done())[0]]); out.push({ x: h.x, z: h.z, d: Math.hypot(h.x - P.x, h.z - P.z), far: true, aside: aside(st) }); }
      out.sort((a, b) => !!a.aside - !!b.aside || a.d - b.d); return out.length && out[0].far ? out.slice(0, 1) : out.slice(0, n);
    },
    /** the quest under way given up (the map's list: map.js), by its story: true if it was */
    giveUp(id) { const st = STORIES[id - 1]; if (!st || talk || scene2 || !on().includes(st)) return false; if (deed && deed.r.st === st) drop(); layDown(st); ctx.buzz('light'); return true; },
    get met() { const d = done(); let n = 0; for (const p of PEOPLE) if ((BEATS[p.id] || []).some((q) => d[q.id])) n++; return n; },
    /** where the first friend is, and whether they have the favour to ask still (goals.js) */
    get friend() { return { x: FRIEND.x, z: FRIEND.z, news: !!news(recOf[FRIEND.id]), asked: !!(deed && deed.r.p === FRIEND) }; },
    /** no building over their houses or where they stand */
    blocks(x, z, R) { for (const p of PEOPLE) { const h = homeOf(p); if (Math.hypot(h.x - x, h.z - z) < R + 5) return true; if (p.house && Math.hypot(p.house.x - x, p.house.z - z) < R + 13) return true; } return false; },
    /** gone to the other side of a lens, or back */
    setAwake(v) { if (v === awake) return; awake = v; if (!v) { leave(); endDeed(); getUp(); if (scene2) { scene2 = null; card.hidden = shut.hidden = true; veil.style.opacity = '0'; document.body.classList.remove('folk-talk'); ctx.onTalk(false); } for (const r of recs) if (r.tag) r.tag.t.hidden = true; } },
    /** testing aid (main.js ?ending=2): a story's end as it will be, with nothing given for it */
    tryEnd(id) { const st = STORIES[id - 1]; if (!st || talk || deed || scene2) return; trial = id; theEnd(st); },
    get debug() { return { recs, talk, deed, scene2, cine, begin: (id) => begin(recOf[id]) }; },
  };
}
