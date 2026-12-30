// The people of the land (외딴집과 길 위의 사람들): that every story can be played from its first word to its end, in both
// languages; that what they give does what it says and is kept; and a run through the four of them as they are met.
//   node tools/folk-test.mjs
import { readFileSync } from 'fs';
const noop = () => {}, byIdEl = {};
const el = (tag = 'div') => { const o = { tag, style: { setProperty: noop }, className: '', _t: '', hidden: false, disabled: false, kids: [], on: {}, dataset: {}, parent: null,
  get textContent() { return o._t + o.kids.map((k) => (typeof k === 'string' ? k : k.textContent)).join(''); }, set textContent(v) { o._t = String(v); o.kids = []; }, get innerHTML() { return ''; }, set innerHTML(v) { o._t = ''; o.kids = v.includes('class="go"') ? [Object.assign(el('circle'), { className: 'go' })] : []; },
  append(...k) { for (const q of k) { if (q && q.tag) q.parent = o; o.kids.push(q); } }, appendChild(k) { o.append(k); return k; }, replaceChildren(...k) { o.kids = []; o._t = ''; o.append(...k); }, remove() { if (o.parent) o.parent.kids = o.parent.kids.filter((q) => q !== o); }, get children() { return o.kids; }, get firstChild() { return o.kids[0]; },
  setAttribute: noop, addEventListener(t, f) { o.on[t] = f; }, click() { if (o.on.click) o.on.click({ stopPropagation: noop, target: o }); }, querySelector: () => o.kids[0] || el(), querySelectorAll: () => [], getContext: () => ctx2d, width: 0, height: 0,
  classList: { s: new Set(), add(...c) { c.forEach((x) => this.s.add(x)); }, remove(...c) { c.forEach((x) => this.s.delete(x)); }, toggle(c, v) { if (v ?? !this.s.has(c)) this.s.add(c); else this.s.delete(c); }, contains(c) { return this.s.has(c); } }, getBoundingClientRect: () => ({ width: 0, height: 0 }), offsetWidth: 0 }; return o; };
const ctx2d = new Proxy({}, { get: (t, k) => (/^create(Radial|Linear|Pattern)/.test(String(k)) ? () => ({ addColorStop: noop }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
const kept = {}, body = el('body');
globalThis.document = { createElement: el, createElementNS: (n, t) => el(t), getElementById: (id) => byIdEl[id] || (byIdEl[id] = el()), addEventListener: noop, body, documentElement: el(), hidden: false, querySelector: () => null };
globalThis.addEventListener = noop; globalThis.innerWidth = 390; globalThis.innerHeight = 844;
globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; }, removeItem: (k) => { delete kept[k]; } }; globalThis.sessionStorage = globalThis.localStorage;
globalThis.location = { search: '', href: 'http://x/', hostname: 'x', origin: 'http://x' };
globalThis.self = globalThis; globalThis.matchMedia = () => ({ matches: false, addEventListener: noop }); globalThis.Request = class { constructor(u) { this.url = u; } }; globalThis.fetch = () => new Promise(noop);
let clock = 0; const real = performance.now.bind(performance); performance.now = () => clock * 1000;

const THREE = await import('three');
const { PEOPLE, byId, homeOf } = await import('../src/folk/people.js');
const { BEATS, IDLE, STORIES, QUESTS, storyOf, beatFor, nextStep, ended, isStep, linesOf, wayTo, fillWay } = await import('../src/folk/stories.js');
const { REWARDS, MASKS, cleanFolk, joinFolk, createRewards } = await import('../src/folk/rewards.js');
const { DOING, ENDS, STAND, lapAt, talkPose } = await import('../src/folk/doing.js');
const { makeProp, HELD } = await import('../src/folk/props.js');
const { createFolk, endCentre, raceWay, fireOf, placeFrom, beatTime, FAR_HOUSE } = await import('../src/folk/folk.js');
const { syllables, phrase, VOICES, VOWELS, MOST } = await import('../src/folk/voice.js');
const { packCells, unpackCells, cellBytes, createCellKeeper } = await import('../src/cellPack.js');
const { sample } = await import('../src/world.js');
const { zonesNear } = await import('../src/zones.js');
const { createCharacter, sanitize } = await import('../src/character/character.js');
const { isClean } = await import('../src/clean.js');
const ko = (await import('../src/i18n/ko.js')).default || (await import('../src/i18n/ko.js')).KO || Object.values(await import('../src/i18n/ko.js'))[0];
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + info : ''}`); };
const H = (x, z) => sample(x, z).h;

/* ---------- who they are ---------- */
ok('ninety-six people, twenty-four stories of four', PEOPLE.length === 96 && STORIES.length === 24 && STORIES.every((s) => PEOPLE.filter((p) => p.story === s.id).length === 4));
ok('forty-eight houses, all on dry ground, all short of the volcanoes', PEOPLE.filter((p) => p.house).length === 48 && PEOPLE.every((p) => { const h = homeOf(p); return H(h.x, h.z) > 0.3 && Math.hypot(h.x, h.z) < (p.story <= 4 ? 4000 : 22000); }));
ok('none of them stands in a hunting ground', PEOPLE.every((p) => { const h = homeOf(p); return !zonesNear(h.x, h.z, 12).length; }), PEOPLE.filter((p) => { const h = homeOf(p); return zonesNear(h.x, h.z, 12).length; }).map((p) => p.id).join(' '));
ok('each with a look of their own the wardrobe knows, and something to be at', new Set(PEOPLE.map((p) => JSON.stringify(p.look))).size === 96 && PEOPLE.every((p) => DOING[p.does] && JSON.stringify(sanitize(p.look)) === JSON.stringify(sanitize(sanitize(p.look)))));
ok('names in both languages, clean', PEOPLE.every((p) => /^[가-힣]{2,4}( [가-힣]{2,4})?$/.test(p.name.ko) && /^[A-Z][a-z]+( and [A-Z][a-z]*)?$/.test(p.name.en) && isClean(p.name.ko) && isClean(p.name.en)));

/* ---------- what they say ---------- */
const beats = Object.values(BEATS).flat(), HAN = /[가-힣ㄱ-ㅎㅏ-ㅣ]/;
ok('every beat has its own id', new Set(beats.map((b) => b.id)).size === beats.length && beats.every((b) => /^[a-z0-9]{2,12}$/.test(b.id)));
const talks = [...beats.flatMap((b) => [b, b.no, b.after, b.lost, b.short, b.ask].filter(Boolean).map((q) => [b.id, q])), ...Object.entries(IDLE).flatMap(([k, a]) => a.map((q) => [k, q])), ...STORIES.flatMap((s) => [[s.id, { ko: [s.name.ko, s.end.ko], en: [s.name.en, s.end.en] }]])];
ok('all of it in Korean and in English, neither in the other’s place', talks.every(([, q]) => q.ko.length && q.en.length && q.en.every((s) => s && !HAN.test(s)) && q.ko.every((s) => s && (!/[a-zA-Z]{4,}/.test(s)))), talks.filter(([, q]) => q.en.some((s) => HAN.test(s)) || q.ko.some((s) => /[a-zA-Z]{4,}/.test(s))).map((t) => t[0]).join(' '));
ok('about as many bubbles in each', talks.every(([, q]) => Math.abs(q.ko.length - q.en.length) <= 2), talks.filter(([, q]) => Math.abs(q.ko.length - q.en.length) > 2).map((t) => t[0]).join(' '));
ok('short enough for a bubble', talks.every(([, q]) => q.ko.every((s) => s.length <= 48) && q.en.every((s) => s.length <= 86)), talks.flatMap(([k, q]) => [...q.ko.filter((s) => s.length > 48), ...q.en.filter((s) => s.length > 86)].map((s) => k + ': ' + s)).join(' | '));
ok('nobody says a word that is not for all ages', talks.every(([, q]) => [...q.ko, ...q.en].every((s) => isClean(s))), talks.flatMap(([, q]) => [...q.ko, ...q.en].filter((s) => !isClean(s))).join(' | '));
ok('the first with news waits for you in each story', STORIES.every((s) => beatFor(s.path[0][0], {})?.id === s.path[0][1]));
for (const s of STORIES) {
  const d = {}; let good = true, given = [], why = '';
  for (const [who, id] of s.path) {
    const q = beatFor(who, d); if (!q || q.id !== id) { good = false; why = `${who}: ${q && q.id} for ${id}`; break; }
    for (const lang of ['ko', 'en']) for (const l of [linesOf(q, d, lang === 'ko'), (q.after || {})[lang] || [], (q.lost || {})[lang] || []]) for (const t of l) { const nx = nextStep(s, { ...d, [id]: 1 }); if (/\{(dir|km)\}/.test(t) && !nx) { good = false; why = id + ' points nowhere'; } }
    if (q.give) given.push(q.give); d[id] = 1;
  }
  ok(`"${s.name.en}" runs from its first word to its end`, good && ended(s, d) && byId[s.at] && s.who.every((w) => ENDS[s.id].at[w]) && BEATS[s.path.at(-1)[0]][0].end === s.id, why || given.join(', '));
}
ok('and met in any other order nobody is stuck', (() => { // everyone in turn, whoever has something: it always ends
  for (let k = 0; k < 40; k++) { const d = {}, order = [...PEOPLE].sort((a, b) => Math.sin(k * 91 + a.x * 7 + (a.house || a).x) - Math.sin(k * 91 + b.x * 7 + (b.house || b).x)); for (let r = 0; r < 12; r++) for (const p of order) { const q = beatFor(p.id, d); if (q) d[q.id] = 1; } if (!STORIES.every((s) => ended(s, d))) return false; } return true; })());
const gives = beats.map((b) => b.give).filter(Boolean);
ok('forty-eight rewards, each given once', gives.length === 48 && new Set(gives).size === 48 && gives.every((g) => REWARDS[g]) && Object.keys(REWARDS).filter((k) => !REWARDS[k].beast).length === 48, gives.join(' '));
ok('the way is told right', wayTo({ x: 0, z: 0 }, { x: 0, z: -1200 }, true).dir === '북쪽' && wayTo({ x: 0, z: 0 }, { x: 900, z: 900 }, false).dir === 'southeast' && wayTo({ x: 0, z: 0 }, { x: 0, z: -1200 }, true).km === '1.2km' && wayTo({ x: 0, z: 0 }, { x: -400, z: 10 }, false).km === '400 m' && fillWay('{km} {dir}', { km: 'a', dir: 'b' }) === 'a b');

/* ---------- the quests ---------- */
const PLAIN = new Set(['nachim', 'yeongi', 'deungdae', 'somun']); // (their names are also the plain words for a compass, smoke, a lighthouse, a rumor)
const names = PEOPLE.flatMap((p) => (PLAIN.has(p.id) ? [p.name.en] : [p.name.ko, p.name.en])), steps = STORIES.flatMap((s) => s.path.map(([, id], i) => [id, i, BEATS[s.path[i][0]].find((b) => b.id === id)]));
ok('each step but a mere first word is a quest, in both languages', steps.every(([id, i, b]) => (QUESTS[id] ? HAN.test(QUESTS[id].ko) && !HAN.test(QUESTS[id].en) : i === 0 && !b.deed)) && Object.keys(QUESTS).every((k) => steps.some((s) => s[0] === k)), Object.keys(QUESTS).length);
ok('short, and with nobody named', Object.values(QUESTS).every((q) => q.ko.length <= 22 && q.en.length <= 44 && !names.some((x) => q.ko.includes(x) || q.en.includes(x))), Object.values(QUESTS).filter((q) => q.ko.length > 22 || q.en.length > 44 || names.some((x) => q.ko.includes(x) || q.en.includes(x))).map((q) => q.ko + ' / ' + q.en).join(' | '));
{ const mapSrc = readFileSync(new URL('../src/map.js', import.meta.url), 'utf8'), css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  ok('the map lists them very small, and puts no name by the mark', /mapQuest/.test(mapSrc) && !/pinLabel\(f\./.test(mapSrc) && /#mapQuest\{[^}]*font-size:10\.5px/.test(css) && /id="mapQuest"/.test(readFileSync(new URL('../index.html', import.meta.url), 'utf8')));
  ok('the mark: a square with its corners rounded, the ring along its edge', /<rect[^>]*rx=\\?"11/.test(readFileSync(new URL('../src/folk/folk.js', import.meta.url), 'utf8')) && !/❗<\/i>/.test(readFileSync(new URL('../src/folk/folk.js', import.meta.url), 'utf8'))); }

/* ---------- their voices ---------- */
ok('everyone has a voice of their own', PEOPLE.every((p) => VOICES[p.id]) && new Set(Object.values(VOICES).map((v) => v.f)).size === 99 && PEOPLE.every((p) => !p.mate || VOICES[p.id + '2']));
ok('a syllable for each written, none for a pause', syllables('사십 년째 맡아 둔 거라.').length === 9 && !syllables('...').length && !syllables('.........').length && syllables('race you to that flag').length === 5 && syllables('ㅋㅋㅋㅋ').every((q) => q.laugh) && syllables('(하품)')[0].yawn === 1 && syllables('(yawns)')[0].yawn === 1, syllables('사십 년째 맡아 둔 거라.').length);
ok('a question goes up at its end', syllables('저랑 같이 가실래요?').at(-1).up === 1 && !syllables('갔어요.').at(-1).up);
{ const all = [], slow = []; for (const [who, a] of Object.entries(BEATS)) for (const q of a) for (const l of [q, q.after, q.lost, q.short, q.no].filter(Boolean)) for (const lang of ['ko', 'en']) for (const t of l[lang]) { const P2 = phrase(fillWay(t, { km: '1.2km', dir: '북쪽' }), who); all.push(P2); if (P2.dur > 5.2) slow.push(t + ' ' + P2.dur.toFixed(1)); if (P2.notes.some((n2) => !VOWELS[n2.v] || !(n2.f > 120 && n2.f < 1200) || !(n2.d > 0.05))) slow.push('odd: ' + t); }
  ok('every line can be said, and none goes on and on', !slow.length && all.length > 250, slow.join(' | ')); }
ok('a mumble: every vowel half swallowed, no hiss or click in it', Object.values(VOWELS).every(([a, b]) => a < 600 && b < 1300) && !/createBufferSource|Math\.random/.test(readFileSync(new URL('../src/folk/voice.js', import.meta.url), 'utf8')) && Object.values(VOICES).every((v) => v.f > 230 && v.z > 1.1));
ok('time to read each at leisure', beatTime('님', true) >= 2.4 && beatTime('나머지 반쪽은 제가 갖고 있어요. 달라고만 하면 줄 건데, 삼 년째 안 오네요.', true) > 6 && beatTime('hey', false) >= 2.4);

/* ---------- the words of the screens ---------- */
const src = ['folk.js', 'rewards.js', 'gifts.js'].map((f) => readFileSync(new URL('../src/folk/' + f, import.meta.url), 'utf8')).join('\n');
const keys = [...src.matchAll(/tt\('((?:[^'\\]|\\.)+)'/g)].map((m) => m[1]).concat(Object.values(REWARDS).flatMap((r) => [r.name, r.desc]), 'Quests', 'Quest complete', 'New quest', 'Taken off', 'Stowed in your bag', 'Worn · double-tap to take it off', 'In use · double-tap to put it away', 'Double-tap to put it on', 'Double-tap to use it', 'Double-tap to sit down on it', 'You got there first', 'They got there first', 'Sit on the empty chair', "Too close to someone's home", 'Turned up bright · you can see further for 6 minutes', 'Double-tap to light it for 6 minutes');
ok('every notice about them has its Korean', keys.length > 30 && keys.every((k) => HAN.test(ko[k] || '')), keys.filter((k) => !HAN.test(ko[k] || '')).join(' | '));

/* ---------- what is kept ---------- */
const mk = (state = {}) => { const log = []; return { log, state: { items: {}, lvl: 30, ...state }, touch: noop, toast: (...a) => log.push(a), gain(x) { log.push(['xp', x]); }, addBuff: (...a) => log.push(['buff', ...a]), takeItem(id, k) { if ((this.state.items[id] || 0) < k) return false; this.state.items[id] -= k; return true; } }; };
{
  const pr = mk(), R = createRewards(pr);
  ok('with nothing owned nothing changes', R.pace(1.1) === 1.1 && R.jump() === 0 && R.hurt() === 1 && R.breath() === 0 && R.sight() === 0 && R.lamp() === 1 && R.burn(5) === 5 && !R.bigFire() && !R.list().length && !pr.state.craft);
  for (const g of gives) R.give(g);
  ok('one thing to the feet, one to the charm', ['feet', 'body', 'charm', 'face'].every((at) => Object.keys(REWARDS).filter((g) => REWARDS[g].at === at && R.on(g)).length === 1) && R.list().length === 48);
  R.wear('wind', true); R.wear('tank', true); R.wear('quilt', true);
  ok('and they do what they say', R.pace(1.1) === 1.2 && R.jump() === 0 && R.hurt() === 0.8 && R.breath() === 30 && R.sight() === 0 && R.lamp() === 3 && R.burn(5) === 15 && R.bigFire());
  R.tap('folk:bouncy'); ok('a double tap changes shoes', R.jump() === 0.4 && R.pace(1) === 1 && !R.on('wind'));
  R.mark('md1'); const back = cleanFolk(JSON.parse(JSON.stringify(pr.state.craft.folk)));
  ok('all of it comes back from the save', JSON.stringify(back) === JSON.stringify(cleanFolk(pr.state.craft.folk)) && back.done.md1 && back.on.wind === 0);
  const j = joinFolk({ done: { a1: 1 }, own: { oil: 1 }, on: { oil: 1 }, seen: {} }, { done: { b1: 1 }, own: { oil: 1, log: 1 }, on: { oil: 0, log: 1 }, seen: {} });
  ok('two devices: heard and won on either, worn as on the later', j.done.a1 && j.done.b1 && j.own.log && j.on.oil === 0);
  ok('a spoilt save is no trouble', [null, 5, 'x', [], { done: 5, own: { nope: 1 } }].every((v) => Object.keys(cleanFolk(v).own).length === 0));
}
{ // the map in the save, when it has grown too big for the server
  const cells = new Set(); for (let j = 0; j < 420; j++) for (let i = 0; i < 420; i++) if ((i * 31 + j * 17) % 23) cells.add((i - 200) + ',' + (j - 200));
  const small = [...cells].slice(0, 5000), keep = createCellKeeper(), as = keep(new Set(small));
  ok('an ordinary map is saved as it always was', as.length === 5000 && as.every((c, i) => c === small[i]));
  const big = createCellKeeper(1_700_000)(cells), back = new Set(unpackCells(big));
  ok('a map near the limit is packed, and comes back whole', cellBytes(cells) > 1_700_000 && cellBytes(big) < 0.5 * cellBytes(cells) && back.size === cells.size && [...cells].every((c) => back.has(c)), `${(cellBytes(cells) / 1e6).toFixed(2)} → ${(cellBytes(big) / 1e6).toFixed(2)} MB`);
  ok('unpacking what was never packed changes nothing', unpackCells(small).length === 5000 && unpackCells(undefined).length === 0);
}

/* ---------- the ground they come together on ---------- */
for (const s of STORIES) {
  const c = endCentre(s), E = ENDS[s.id], pts = E.R ? Array.from({ length: 24 }, (_, i) => ({ x: c.x + Math.sin(i / 24 * 6.283) * (E.R + 0.5), z: c.z + Math.cos(i / 24 * 6.283) * (E.R + 0.5) })) : Object.values(E.at).map((a) => placeFrom(c, a)).concat(s.id === 1 ? [placeFrom(c, { x: 1.62, z: 0.12 })] : []);
  const hs = pts.map((p) => H(p.x, p.z)), dh = Math.max(...hs) - Math.min(...hs), step = E.R ? Math.max(...hs.map((h, i) => Math.abs(h - hs[(i + 1) % hs.length]))) : 0;
  ok(`level enough for the end of "${s.name.en}"`, Math.min(...hs) > 0.4 && (E.R ? step < 0.75 : dh < (s.id === 1 ? 0.12 : 0.6)), `${dh.toFixed(2)} m over it${E.R ? ', ' + step.toFixed(2) + ' m a step' : ''}`);
}
{ const t = homeOf(byId.taeo), w = raceWay(t.x, t.z); ok('an open stretch for Taeo’s race', w.d >= 100, `${w.d} m`); }
{ const L = lapAt(0, 6.5), M = lapAt(23, 6.5), N = lapAt(29, 6.5); ok('the two run their laps and rest', L.v > 3 && M.v === 0 && N.v > 3 && Math.abs(N.a - M.a) < 0.01); }

/* ---------- a run through it all ---------- */
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 390 / 844, 0.1, 500), P = { x: 0, y: 0, z: 0, face: 0, vx: 0, vz: 0, vy: 0, grounded: true, swim: false, pace: 1 };
const pr = mk({ items: { wood: 0 } }), rewards = createRewards(pr), shown = [], fires = { list: [], spawn(x, y, z, m) { const f = { x, y, z, ...m }; this.list.push(f); return f; }, remove(f) { this.list.splice(this.list.indexOf(f), 1); } };
let sparks = 0, emote = null, can = true, saves = 0, moved = null, room = 0;
const homes = { occupied: (x, z) => shown.some((h) => Math.hypot(h.x - x, h.z - z) < 7) ? {} : null, showOther: (h) => shown.push(h) };
const F = createFolk({ scene, camera, P, world: { hideTreesNear: noop, nearestTree: () => null, groundAt: () => null }, homes, fires, progress: pr, rewards, bots: { makeRoom: (k) => { room = k; } }, tt: (s, v = {}) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m), ko: true, sfx: { play: noop }, hero: { fit: { hip: 0.567, unit: 0.61, skirt: false } },
  serverNow: () => 1e12, buzz: noop, deck: () => null, layout: (s) => 'w' + s, can: () => can, afoot: () => true, stay: () => true, covered: () => false, ownSpeed: () => 5.4, moveTo: (x, z, f) => { moved = { x, z, f }; P.x = x; P.z = z; P.face = f; }, onTalk: noop, onSit: noop, emote: () => emote, doEmote: (k) => { emote = k; }, firework: () => { sparks++; }, onChange: () => { saves++; } });
const fake = (r) => { const at = new THREE.Vector3(); r.char.dispose(); r.char = { ready: true, root: { visible: true, updateMatrixWorld: noop }, fit: { hip: 0.567, unit: 0.61, skirt: false }, mouth: 0, slept: false, animate(dt, p, v, pose) { at.set(p.x, p.y, p.z); this.pose = pose; this.v = v; }, point: (nm, l, out) => out.set(at.x + (nm === 'handL' ? -0.2 : nm === 'handR' ? 0.2 : 0), at.y + (nm === 'head' ? 1.5 : 1), at.z), speak(k) { this.mouth = Math.max(this.mouth, k); }, doze(on) { this.slept = on; }, dispose: noop, apply: () => Promise.resolve() }; r.faked = true; };
const { recs } = F.debug, rec = (id) => recs.find((r) => r.p.id === id), idle = { mag: 0 }, DT = 1 / 30;
let steer = idle; const nan = [];
const run = (secs, until = () => false) => { for (let t = 0; t < secs; t += DT) { clock += DT; F.update(DT, steer); for (const r of recs) { if (r.char && !r.faked) fake(r); if (!r.char) r.faked = false; } camera.position.set(P.x, P.y + 3, P.z + 6); const look = new THREE.Vector3(P.x, P.y + 1.3, P.z); F.shot(DT, camera.position, look); camera.lookAt(look); camera.updateMatrixWorld(); F.draw(); for (const r of recs) if (r.char && ![r.P.x, r.P.y, r.P.z, r.P.face].every(Number.isFinite)) nan.push(r.p.id); if (!Number.isFinite(camera.position.x)) nan.push('camera'); if (until()) return true; } return until(); };
const goTo = (x, z) => { P.x = x; P.z = z; P.y = H(x, z); run(1.6); };
const by = (r, d = 2.4) => { const a = r.P.face; P.x = r.P.x + Math.sin(a) * d; P.z = r.P.z + Math.cos(a) * d; P.y = H(P.x, P.z); };
const find = (cls, root = body) => { for (const k of root.kids || []) { if (k && k.className && k.className.split(' ').includes(cls)) return k; const q = k && k.kids && find(cls, k); if (q) return q; } return null; };
const pile = () => find('fk-pile').kids.map((k) => k.textContent);

{ const h = homeOf(byId.mandeok); goTo(h.x + 40, h.z); const r = rec('mandeok');
  ok('someone near is drawn, with a ❗ over them', !!r.char && !r.tag.t.hidden && !r.tag.m.hidden && recs.filter((q) => q.char).length === 1 && room === 1);
  by(r); run(1.5); const early = !!F.debug.talk; run(1); ok('two seconds by them and they begin to talk', !early && !!F.debug.talk && F.debug.talk.r === r);
  run(1.2); ok('the first bubble is up, the camera on its way in', pile()[0] === BEATS.mandeok.at(-1).ko[0] && F.cine.w > 0.9, pile().join(' / '));
  ok('the way they tell is to the next one, not to themselves', /남서쪽|서쪽/.test(F.debug.talk.lines.at(-1)) && / ([5-9]\d\dm|\d.*km)/.test(F.debug.talk.lines.at(-1)), F.debug.talk.lines.at(-1));
  { const at = F.debug.talk.i; F.tap(1, 1); run(0.1); ok('a tap brings the next bubble at once', F.debug.talk.i === at + 1); }
  steer = { mag: 1 }; run(0.1); steer = idle; run(0.1); ok('a brush of the stick does not end it', !!F.debug.talk);
  steer = { mag: 1 }; run(0.25); ok('pushing the stick ends it', !F.debug.talk); steer = idle; run(4); ok('and it does not start again by itself while you stay', !F.debug.talk && F.cine.w === 0);
  ok('nor is it counted as heard', !rewards.done.md1);
  goTo(r.P.x + 12, r.P.z); by(r); run(2.4); ok('gone off and come back, it does', !!F.debug.talk); F.tap(1, 1); run(40, () => F.debug.talk && F.debug.talk.stage === 'ask');
  { const L = BEATS.mandeok.at(-1).ko.length; ok('only the last three bubbles stay up', L > 3 && pile().length === 3 && pile()[2] === F.debug.talk.lines.at(-1), `${pile().length} of ${L}`); }
  const picks = find('fk-picks'); ok('and at the end, two answers to choose from', !picks.hidden && picks.kids.length === 2, picks.kids.map((k) => k.textContent).join(' | '));
  picks.kids[1].click(); run(12, () => !F.debug.talk); ok('"later" leaves it open, and they do not press you', !rewards.done.md1 && (goTo(r.P.x + 12, r.P.z), by(r), run(3), !F.debug.talk));
  ok('though a tap still works', F.debug.recs && (by(r), run(0.1), r.tag.t.click(), !!F.debug.talk)); run(40, () => F.debug.talk && F.debug.talk.stage === 'ask'); picks.kids[0].click(); run(1);
  ok('and then it is done', rewards.done.md1 && !F.debug.talk && saves > 0); }
/** go to someone and hear out what they have to say; do what they ask */
function hear(id) {
  const h = homeOf(byId[id]); goTo(h.x + 30, h.z); const r = rec(id); by(r); run(0.2); const q = beatFor(id, rewards.done); if (!q) return 'nothing to say'; r.tag.t.click(); if (!F.debug.talk) return 'would not talk';
  for (let k = 0; k < 6; k++) { run(60, () => !F.debug.talk || F.debug.talk.stage === 'ask'); if (F.debug.talk) { find('fk-picks').kids[0].click(); if (q.deed === 'bring' && !rewards.done[q.id] && F.debug.talk.stage === 'short') { run(20, () => !F.debug.talk); pr.state.items[q.bring[0]] = q.bring[1] + 2; by(r); r.tag.t.click(); continue; } }
    if (F.debug.deed) { const D = F.debug.deed; if (D.kind === 'race') { for (let t = 0; t < 60 && F.debug.deed; t += DT) { const d = F.debug.deed, a = Math.atan2(d.x - P.x, d.z - P.z), toGo = Math.hypot(d.x - P.x, d.z - P.z); if (d.t > 0 && toGo > 1) { P.x += Math.sin(a) * 5.4 * DT; P.z += Math.cos(a) * 5.4 * DT; } run(DT / 2); } } else if (D.kind === 'emote') { emote = null; run(0.5); const pick = find('fk-picks'); if (pick.hidden) return 'no button for the emote'; pick.kids[0].click(); run(3, () => !F.debug.deed); emote = null; } else if (D.kind === 'find') { for (const p of [...D.spots]) { if (F.debug.deed !== D) break; P.x = p.x; P.z = p.z; P.y = H(p.x, p.z); run(0.2); } if (F.debug.deed === D) { by(r); run(0.3); } } else run(12, () => !F.debug.deed); continue; }
    if (!F.debug.talk) break; }
  return rewards.done[q.id] ? '' : 'not done: ' + q.id;
}
for (const s of STORIES) {
  const why = []; for (const [who, id] of s.path) if (!rewards.done[id]) { const w = hear(who); if (w || !rewards.done[id]) why.push(who + ' ' + (w || 'other')); if (F.debug.scene2) break; }
  ok(`  a short notice for each quest done`, s.path.filter(([, id], i) => QUESTS[id] && i < s.path.length - 1).every(([, id]) => pr.log.filter((l) => l[0] === 'Quest complete' && l[1] === QUESTS[id].ko).length === 1));
  const S = F.debug.scene2; ok(`"${s.name.en}": heard out, person by person`, !why.length && ended(s, rewards.done) && !!S, why.join(', '));
  if (!S) continue; run(6); const E = ENDS[s.id], there = Object.keys(E.at).map(rec);
  ok('  and at its end they are all together', there.every((r) => r.char && r.slot === 'end' && Math.hypot(r.P.x - endCentre(s).x, r.P.z - endCentre(s).z) < (E.R || 2.2) + 1.6) && !!moved && !find('fk-end').hidden, there.map((r) => r.p.id).join(', '));
  if (E.asleep) ok('  one of them asleep at last', rec(E.asleep).char.slept);
  run(12, () => !F.debug.scene2); ok('  then the world is yours again', !F.debug.scene2 && find('fk-end').hidden && !body.classList.contains('folk-talk') && find('fk-veil').style.opacity === '0');
  goTo(endCentre(s).x + 400, endCentre(s).z); const none = there.every((q) => !q.char); goTo(endCentre(s).x + 30, endCentre(s).z); run(2); ok('  and there they stay, for whenever you come back', none && there.every((q) => q.char && q.slot === 'end'));
  const r = there[0]; goTo(r.P.x + 40, r.P.z); by(r); run(0.1); ok('  and no one of them wears a ❗ any more', there.every((q) => !beatFor(q.p.id, rewards.done))); 
}
ok('five animal masks too, one for each of the first five stories, left in the bag', MASKS.length === 5 && MASKS.every((k) => rewards.own(k) && !rewards.on(k)) && MASKS.every((k) => pr.log.filter((l) => l[0] === REWARDS[k].name).length === 1));
ok('all forty-eight rewards are yours', gives.every((g) => rewards.own(g)));
ok('XP for each step and each story', pr.log.filter((l) => l[0] === 'xp').reduce((s, l) => s + l[1], 0) === STORIES.reduce((s, q) => s + q.path.length * 30 + 150, 0), pr.log.filter((l) => l[0] === 'xp').length);
ok('only what was asked for was taken', beats.filter((b) => b.deed === 'bring').every((b) => pr.state.items[b.bring[0]] === 2), JSON.stringify(pr.state.items));
ok('fireworks over the four who watch the stars', sparks > 0, sparks);
ok('each house was put up once', shown.length === 48 && new Set(shown.map((h) => h.x)).size === 48, shown.length);
ok('a great fire burns for the four of them', fires.list.some((f) => f.big && f.id === 'folk-noah-great') && !fires.list.some((f) => f.id === 'folk-noah'));
{ F.openSeat(); run(1.5); ok('the folding chair: sat on where you are', F.sitting && F.pose && F.pose.legL < -1.2); run(60); ok('a minute on it and you are quicker', pr.log.some((l) => l[0] === 'buff' && l[1] === 'speed' && l[2] === 0.1)); steer = { mag: 1 }; run(0.1); steer = idle; ok('up again with the stick', !F.sitting); }
for (const [id, need, secs] of [['bench', 31, 120], ['swing', 61, 240], ['hammock', 31, 180]]) { F.openSeat(id); run(2); const sat = F.sitting && !!F.pose; pr.log.length = 0; run(need); ok(`  and the ${id}`, sat && pr.log.some((l) => l[0] === 'buff' && l[3] === secs), pr.log.map((l) => l[0]).join(' ')); F.getUp(); }
{ const c = placeFrom(endCentre(STORIES[0]), { x: 1.62, z: 1 }); goTo(c.x, c.z); ok('the third chair is for whoever comes by', F.nearSeat()); F.takeSeat(); run(1); ok('  and one can sit there', F.sitting); F.getUp(); }
can = false; goTo(homeOf(byId.garam).x, homeOf(byId.garam).z + 3); run(4); ok('nobody starts talking to someone who is busy', !F.debug.talk); can = true;
F.setAwake(false); ok('all of it is put by on the other side of a lens', recs.every((r) => !r.tag || r.tag.t.hidden)); F.setAwake(true);
ok('no place or view ever went astray', nan.length === 0, [...new Set(nan)].join(' '));
{ // poses: nothing missing, nothing wild
  const wild = []; for (const [k, D] of Object.entries(DOING)) for (let t = 0; t < 40; t += 0.21) { const p = D.pose(t); for (const c in p) if (typeof p[c] === 'number' && (!Number.isFinite(p[c]) || Math.abs(p[c]) > 3.4)) wild.push(k + '.' + c); }
  ok('what they are at is a pose at every moment', !wild.length, [...new Set(wild)].join(' ')); }
{ // a bubble that is lifted into a layer of its own (opacity) while it moves up leaves its picture behind on an iPhone
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), rules = [...css.matchAll(/(\.fk-pile p[^{}]*)\{([^}]*)\}/g)].filter((m) => !/::after/.test(m[1]));
  ok('the older bubbles fade by their colours, never by opacity', rules.length > 3 && rules.every((m) => !/opacity/.test(m[2])) && rules.some((m) => /nth-last-child\(2\)/.test(m[1]) && /--k/.test(m[2])), rules.map((m) => m[1]).join(' | ')); }
performance.now = real;
console.log(`\n${n - bad}/${n} passed`); if (bad) process.exitCode = 1;
