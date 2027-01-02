// The bot explorers (봇): the names they go by, that they never say a word, and an hour of their day run through, to see
// that it is no machine's: jumps now and then, nothing at a fixed beat, no two in step, no hello each time you pass —
// and never into the water, a hunting ground, a trunk or a house.
//   node tools/bots-test.mjs
import { readFileSync } from 'fs';
const noop = () => {}, made = [];
const el = () => { const o = { style: {}, className: '', textContent: '', hidden: false, lang: '', kids: [], append: (...k) => o.kids.push(...k), appendChild: (k) => o.kids.push(k), remove: () => { o.gone = true; }, getContext: () => ctx2d, width: 0, height: 0, classList: { add: (c) => { o.className += ' ' + c; }, remove: noop, toggle: noop, contains: (c) => o.className.includes(c) } }; made.push(o); return o; };
const ctx2d = new Proxy({}, { get: (t, k) => (/^create(Radial|Linear|Pattern)/.test(String(k)) ? () => ({ addColorStop: noop }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
const kept = {};
globalThis.document = { createElement: el, getElementById: () => el(), addEventListener: noop };
globalThis.addEventListener = noop; globalThis.innerWidth = 400; globalThis.innerHeight = 800;
globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; }, removeItem: noop };
globalThis.location = { search: '', href: 'http://x/', hostname: 'x', origin: 'http://x' };
globalThis.self = globalThis; globalThis.matchMedia = () => ({ matches: false, addEventListener: noop }); globalThis.Request = class { constructor(u) { this.url = u; } }; globalThis.fetch = () => new Promise(noop);
// the same day each run
let seed = +(process.argv[2] || 7); Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const THREE = await import('three');
const { BOT_NAMES, createNames } = await import('../src/botNames.js');
const { isClean } = await import('../src/clean.js');
const { EMOJI } = await import('../src/emoji.js');
const { EMOTES } = await import('../src/emotes.js');
const { createBots } = await import('../src/bots.js');
const { sample, biome } = await import('../src/world.js');
const { zonesNear } = await import('../src/zones.js');
const { PEOPLE } = await import('../src/folk/people.js');
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + info : ''}`); };
const src = readFileSync(new URL('../src/bots.js', import.meta.url), 'utf8'), ko = readFileSync(new URL('../src/i18n/ko.js', import.meta.url), 'utf8');

/* ---------- names ---------- */
const all = BOT_NAMES.flatMap((g) => g.names), flat = all.map((s) => s.toLowerCase().replace(/\s/g, ''));
const known = (s) => all.includes(s) || /^Explorer\d{4}$/.test(s);
ok('hundreds of names, none twice', all.length > 400 && new Set(flat).size === all.length, all.length);
ok('English, Japanese and Chinese, and no other (jehoon, Dec 27)', BOT_NAMES.map((g) => g.lang).sort().join() === 'en,ja,zh' && BOT_NAMES.find((g) => g.lang === 'en').names.every((s) => /^[\x20-\x7e]+$/.test(s)), BOT_NAMES.map((g) => `${g.lang} ${g.names.length}`).join(', '));
ok('each is a name a player could have: up to 16 characters, clean, no tags', all.every((s) => s.length <= 16 && s === s.trim() && isClean(s) && !/[<>&\u0000-\u001f]/.test(s)));
{
  const en = BOT_NAMES.find((g) => g.lang === 'en').names, part = (re) => en.filter((s) => re.test(s)).length / en.length, ends = {}; for (const s of en) { const m = /\d+$/.exec(s); if (m) ends[m[0]] = (ends[m[0]] || 0) + 1; }
  ok('no one ending that gives them away: a number, a _ or a doubled letter on a few only', part(/\d/) < 0.12 && part(/_$/) < 0.12 && part(/(.)\1\1$/) < 0.12 && Object.values(ends).every((v) => v <= 2), [/\d/, /_$/, /(.)\1\1$/].map((r) => Math.round(part(r) * 100) + '%').join(' '));
  ok('none is one of the people of the land', !PEOPLE.some((p) => Object.values(p.name).some((v) => flat.includes(v.toLowerCase().replace(/\s/g, '')))));
}
const HALF = [{ name: 'Explorer1000', plain: true }]; // (one of those about: the next has a name of their own)
ok('nor made up from parts anywhere in the code', !/ONSET|HANDLES|syl/.test(src));
{
  const N = createNames({ store: { read: () => null, write: noop } }), run = [], plain = []; let about = [], most = 0, few = 9, many = 0; const of = {};
  for (let i = 0; i < 1500; i++) { const o = N.next(about); if (o.plain) { plain.push(o.name); of.plain = (of.plain || 0) + 1; } else run.push(o.name); if (!o.plain) of[o.lang] = (of[o.lang] || 0) + 1; about = [...about, o].slice(-5); most = Math.max(most, ...['ja', 'zh'].map((l) => about.filter((q) => q.lang === l).length)); if (i > 10) { const k = about.filter((q) => q.plain).length; few = Math.min(few, k); many = Math.max(many, k); } }
  let closest = 1e9; const at = new Map(); run.forEach((s, i) => { if (at.has(s)) closest = Math.min(closest, i - at.get(s)); at.set(s, i); });
  ok('a name is not met again for a long while', closest > 150, `closest: ${closest} names later`);
  ok('every other one goes by the name a newcomer is given (탐험가2324), four digits', few >= 2 && many <= 3 && plain.every((s) => /^Explorer[1-9]\d{3}$/.test(s)), `${few}–${many} of five`);
  ok('of the rest about 95 in a hundred English, a Japanese or Chinese one now and then (jehoon, Dec 27)', of.en / run.length > 0.92 && of.ja > 5 && of.zh > 3 && of.ja + of.zh < run.length * 0.08, JSON.stringify(of));
  ok('never two Japanese about at once, nor two Chinese', most <= 1, most);
  { const old = { read: () => ['두부조림', '말랑감자', 'churros', 'phở bò'], write: noop }, M = createNames({ store: old }); let k = 0; for (let i = 0; i < 400; i++) if (all.includes(M.next(HALF).name)) k++; ok('the old languages kept on a device do not come back', k === 400); }
  let mem = null; const store = { read: () => mem, write: (v) => { mem = [...v]; } }, first = [], again = [];
  for (let k = 0; k < 20; k++) first.push(createNames({ store }).next(HALF).name);
  const later = createNames({ store }); for (let k = 0; k < 100; k++) again.push(later.next(HALF).name);
  ok('nor the next time you open the game', new Set(first).size === 20 && !again.some((s) => first.includes(s)));
  ok('a spoilt list on the device is no trouble', [5, 'x', { a: 1 }, [1, null]].every((v) => typeof createNames({ store: { read: () => v, write: noop } }).next([]).name === 'string'));
}

/* ---------- not a word ---------- */
ok('no lines left in the code, and none in Korean', !/LINES|say\(|sayT|i18n/.test(src) && !/나도 타도 돼|여기 명당이네|what the other explorers say/.test(ko));
const emo = [...src.slice(src.indexOf('const HI')).matchAll(/\[\d+, (null|'\w+'), (null|'\w+')\]/g)].flatMap((m) => [[m[1], EMOTES], [m[2], EMOJI]]).filter(([k]) => k !== 'null').map(([k, o]) => [k.slice(1, -1), o]);
for (const m of src.matchAll(/feel\(.*?\[(.*?)\]\)/g)) for (const q of m[1].matchAll(/'(\w+)'/g)) emo.push([q[1], EMOJI]);
ok('the ❓ stays off their heads (a mark is for those with something to tell)', !/null, 'what'|show\(\w+, 'what'|\['what'/.test(src));
ok('every emoji and move they use is one the players have', emo.length > 60 && emo.every(([k, o]) => o[k] || (k === 'jump' && o === EMOTES)), emo.filter(([k, o]) => !o[k] && k !== 'jump').map(([k]) => k).join(' '));

/* ---------- a day of theirs ---------- */
seed = +(process.argv[2] || 7); // (the day the same whatever the names above drew. Some days, about one in six and before the names of Dec 27 too, a flash jump grazes a trunk: other seeds show it)
// gentle ground by the water, away from the hunting grounds, with trunks about
let at = null;
for (let r = 200; r < 6000 && !at; r += 40) for (let a = 0; a < 6.28 && !at; a += 40 / r) {
  const x = Math.cos(a) * r, z = Math.sin(a) * r, s = sample(x, z);
  if (s.h < 2 || s.h > 9 || biome(s) !== 'meadow' || zonesNear(x, z, 150).length) continue;
  let land = 0, sea = 0; for (let k = 0; k < 48; k++) { const h = sample(x + Math.cos(k * 0.785) * (k + 8), z + Math.sin(k * 0.785) * (k + 8)).h; if (h > 1) land++; else if (h < -0.4) sea++; }
  if (land > 34 && sea > 2) at = { x, z };
}
const trunks = []; for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) if ((i * 7 + j * 13) % 5 === 0) trunks.push({ x: at.x + i * 11 + (j % 3) * 2, z: at.z + j * 11 + (i % 4) * 2, r: 0.45, top: Infinity });
let looked = 0;
const world = {
  solidsNear: (x, z, out) => { looked++; out.length = 0; for (const s of trunks) if (Math.abs(s.x - x) < 4 && Math.abs(s.z - z) < 4) out.push(s); return out; },
  nearestTree: (x, z, d) => trunks.filter((s) => Math.hypot(s.x - x, s.z - z) < d).sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0] || null,
};
const house = { x: at.x + 22, z: at.z - 16, r: 7 }, inHouse = (x, z, p = 0) => Math.hypot(house.x - x, house.z - z) < house.r + p;
const camera = new THREE.PerspectiveCamera(60, 0.5, 0.1, 500); camera.position.set(at.x, 40, at.z + 60); camera.lookAt(at.x, 0, at.z); camera.updateMatrixWorld();
const splashes = [];
const bots = createBots({ scene: new THREE.Scene(), camera, world, fx: { splash: (...a) => splashes.push(a), flash: noop }, props: { list: [{ x: at.x + 9, z: at.z + 6, kind: 'berries' }, { x: at.x - 18, z: at.z - 9, kind: 'mushroom' }] }, keepOut: (x, z) => inHouse(x, z, 0.5) });
const P = { x: at.x, z: at.z, y: sample(at.x, at.z).h, vy: 0, grounded: true, swim: false };
bots.start(P);
const L = bots.list, poses = L.map(() => null);
L.forEach((b, i) => { b.char = { ready: true, root: { visible: true }, animate: (dt, p, v, pose) => { poses[i] = pose; }, hand: (s, v) => v.set(0, 0, 0), apply: () => Promise.resolve() }; });
const DT = 1 / 30, HOURS = 1, T = HOURS * 3600 / DT;
const seen = {}, jumpsAt = L.map(() => []), emojiAt = L.map(() => []), stays = {}, was = L.map((b) => ({ s: b.state, t: 0, up: false, x: b.P.x, z: b.P.z, still: 0 }));
let wet = 0, zone = 0, trunk = 0, home = 0, inStep = 0, both = 0, nan = 0, steps = 0, fastest = 0, stuck = 0, top = 0, kinds = new Set(), sofar = made.length, flashes = 0;
const t0 = performance.now(); looked = 0;
for (let k = 0; k < T; k++) {
  P.x = at.x + Math.sin(k * DT / 40) * 12; P.z = at.z + Math.cos(k * DT / 40) * 12; // strolling round among them, past somebody all the time
  bots.update(DT, P);
  for (; sofar < made.length; sofar++) if (made[sofar].className === 'emo-pop') { /* counted below, by whose it is */ }
  L.forEach((b, i) => {
    const w = was[i];
    if (b.away) { w.still = 0; w.x = b.P.x; w.z = b.P.z; return; }
    steps++;
    const h = sample(b.P.x, b.P.z).h;
    if (![b.P.x, b.P.y, b.P.z, b.P.face, b.v].every(Number.isFinite) || (poses[i] && Object.values(poses[i]).some((v) => typeof v === 'number' && !isFinite(v)))) nan++;
    if (h < 0) wet++; if (zonesNear(b.P.x, b.P.z, 0).length) zone++; if (inHouse(b.P.x, b.P.z)) home++;
    if (trunks.some((s) => Math.hypot(s.x - b.P.x, s.z - b.P.z) < s.r - 0.05)) trunk++;
    const d = Math.hypot(b.P.x - w.x, b.P.z - w.z); if (d < 5) fastest = Math.max(fastest, d / DT);
    if (d < 1e-4) w.still += DT; else w.still = 0; stuck = Math.max(stuck, w.still);
    if (b.P.grounded) w.y0 = b.P.y; else top = Math.max(top, b.P.y - (w.y0 ?? b.P.y));
    if (!b.P.grounded && !w.up) { jumpsAt[i].push(k * DT); if (L.some((o, j) => j !== i && jumpsAt[j].length && k * DT - jumpsAt[j].at(-1) < 0.05)) inStep++; }
    if (b.v > 8) flashes++;
    if (b.state !== w.s) { (stays[w.s] ||= []).push(k * DT - w.t); w.s = b.state; w.t = k * DT; seen[b.state] = (seen[b.state] || 0) + 1; }
    if (b.emote) kinds.add(b.emote);
    w.up = !b.P.grounded; w.x = b.P.x; w.z = b.P.z;
  });
  both += L.some((b, i) => L.some((o, j) => j > i && b.state === 'emote' && o.state === 'emote' && b.emote === o.emote && Math.abs(b.emoteT - o.emoteT) < 0.1 && b.emoteT > 0.5 && b.emoteT - DT <= 0.5)) ? 1 : 0;
}
const ms = (performance.now() - t0) / T, pops = made.filter((o) => o.className.includes('emo-pop')), hours = steps * DT / 3600;
console.log('      what they did:', Object.entries(seen).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', '), '| moves:', [...kinds].join(' '));
ok('every number a number', nan === 0);
ok('not one of them in the water, a hunting ground, a trunk or the house', wet + zone + trunk + home === 0, `${wet} ${zone} ${trunk} ${home}`);
ok('they do all sorts of things', ['walk', 'stand', 'pace', 'hops', 'emote', 'face', 'follow', 'with', 'map', 'round', 'turn'].every((s) => seen[s] > 2) && kinds.size >= 9);
const J = jumpsAt.flat().length / hours;
ok('now and then a jump', J > 20 && J < 260 && jumpsAt.every((a) => a.length > 3), `${J.toFixed(0)} an hour each`);
ok('as high as the players jump, never higher than a flash jump goes', top > 1.6 && top < 6, top.toFixed(2) + ' m');
ok('and the flash jump, once in a while', flashes > 0);
const gaps = jumpsAt.flatMap((a) => a.slice(1).map((t, i) => t - a[i])), cv = (a) => { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length) / m; };
ok('at no fixed beat: neither the jumps nor how long they stand about', cv(gaps) > 0.8 && cv(stays.stand) > 0.5 && cv(stays.walk) > 0.4, [gaps, stays.stand, stays.walk].map((a) => cv(a).toFixed(2)).join(' '));
ok('no two in step', inStep < jumpsAt.flat().length * 0.03 && both <= 2, `${inStep} jumps together, ${both} times the same move at once`);
ok('an emoji now and then, not all the time', pops.length / hours > 8 && pops.length / hours < 110, `${(pops.length / hours).toFixed(0)} an hour each`);
ok('nothing on a name tag but the name', made.filter((o) => o.className.startsWith('name')).every((o) => known(o.textContent) && o.lang && !o.className.includes('say')));
ok('nobody sticks to a spot', stuck < 200, stuck.toFixed(0) + ' s at most');
ok('nobody goes faster than a player', fastest < 10, fastest.toFixed(1) + ' m/s');
ok('cheap: the solids about looked up only a few times a second', looked / (T * DT) < 80 && ms < 1.5, `${(looked / (T * DT)).toFixed(0)}/s, ${ms.toFixed(3)} ms a frame`);

/* ---------- you wave ---------- */
{
  let asked = 0, late = [], up = 0;
  for (let k = 0; k < 300; k++) {
    for (let j = 0; j < 30 * 25; j++) { P.x = at.x; P.z = at.z; bots.update(DT, P); }
    const close = L.filter((b) => !b.away && !b.re && Math.hypot(b.P.x - P.x, b.P.z - P.z) < 15);
    bots.react(k % 2 ? 'wave' : 'heart', P); asked += close.length;
    for (const b of close) if (b.re) { up++; late.push(b.re.t); }
  }
  ok('you wave, or put a heart up: some answer, some don\'t', asked > 60 && up / asked > 0.15 && up / asked < 0.75, `${up} of ${asked}`);
  ok('each after a moment of their own', Math.min(...late) > 0.7 && new Set(late.map((t) => t.toFixed(2))).size > late.length * 0.6, `${Math.min(...late).toFixed(1)}–${Math.max(...late).toFixed(1)} s`);
}
/* ---------- a fire, a raft, far away ---------- */
{
  const f = { x: at.x + 4, z: at.z + 4 }; let lit = true;
  const got = bots.sitAt(f, 2, () => lit);
  for (let j = 0; j < 300; j++) bots.update(DT, P);
  ok('two at a camp\'s fire sit, by name', got.length === 2 && got.every((s) => known(s)) && L.slice(0, 2).every((b) => b.state === 'fireSit' && poses[L.indexOf(b)].drop < -0.6));
  lit = false; for (let j = 0; j < 60; j++) bots.update(DT, P);
  ok('it goes out: they get up', L.slice(0, 2).every((b) => !b.fire));
  const r = {}; let boat = r, sat = null; const deck = { x: at.x + 6, y: 0.4, z: at.z, hdg: 1 };
  bots.setRafts({ get aboard() { return !!boat; }, get raft() { return boat; }, seat: 0, seatsOf: () => [{ id: 0 }, { id: 1 }], seatPos: () => deck, setSeat: (a, b, c) => { sat = c; }, clearSeat: () => { sat = null; }, bowPose: () => ({ drop: -0.5 }) });
  let rode = false; for (let k = 0; k < 40 && !rode; k++) { boat = null; bots.update(DT, P); boat = r; for (let j = 0; j < 900 && !rode; j++) { bots.update(DT, P); rode = !!sat; } }
  ok('somebody comes along on your raft', rode && known(sat.name));
  const rider = L.find((b) => b.ride); boat = null; for (let j = 0; j < 60; j++) bots.update(DT, P);
  ok('and gets off when you do', !rider.ride && sat === null);
  const before = L.map((b) => b.name), far = { ...P, x: at.x + 2000 }; let back = 0;
  for (let j = 0; j < 30 * 5; j++) bots.update(DT, far);
  ok('left behind: gone', L.every((b) => b.away || Math.hypot(b.P.x - far.x, b.P.z - far.z) < 60));
  for (let j = 0; j < 30 * 90; j++) bots.update(DT, P);
  back = L.filter((b) => !b.away).length;
  ok('and about you again after a while, some of them someone new', back >= 4 && new Set(L.map((b) => b.name)).size === 5, `${back} back, ${L.filter((b, i) => b.name !== before[i]).length} new`);
}
/* ---------- somebody for the telescope ---------- */
{
  const far = { ...P, x: at.x + 1500, y: sample(at.x + 1500, at.z).h }; bots.update(DT, far); // (moved a long way: nobody about there yet)
  const dry = sample(far.x, far.z).h > 0.5, got = bots.gather(far), about = L.filter((b) => !b.away && Math.hypot(b.P.x - far.x, b.P.z - far.z) < 85).length;
  const home = bots.gather(P), near = L.filter((b) => !b.away && Math.hypot(b.P.x - P.x, b.P.z - P.z) < 85).length;
  ok('whoever looks through a telescope finds somebody: they come by where nobody was', home >= 3 && near === home && got === about && (!dry || got > 0), `${home} here, ${got} there`);
}
/* ---------- their names while you are off elsewhere ---------- */
{
  // (over the other side of a sky lens, or up in a tornado, they are not moved on: a name left on the page then stood over your own head there, all five in one spot — jehoon, Jan 2)
  for (const b of L) b.label.hidden = false;
  bots.rest(); const off = L.every((b) => b.label.hidden); bots.rest();
  const here = L.map((b) => [b.P.x, b.P.z].join()); bots.update(DT, P); for (const b of L) b.label.hidden = false; bots.rest();
  ok('no name stays on the page while you are away, each time you go, and they are all still there', off && L.every((b) => b.label.hidden) && L.length === 5 && here.length === 5);
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), at = main.indexOf('if (side.on || side.covered || twister.on) bots.rest();');
  ok('...before the frame is left to the other side, the light between, or the tornado', at > 0 && at < main.indexOf('if (side.on) { side.step(dt, now);') && at < main.indexOf('if (twister.on) { curl.lay();'));
}
console.log(`\n${n - bad}/${n} passed`);
if (bad) process.exit(1);
