// What the things the people of the land give do in the world (src/folk/gifts.js), and that the parts of the game they
// touch ask for them: flowers, smoke, fireworks, the buoy, the music box, and what stands before your own house.
//   node tools/gifts-test.mjs
import { readFileSync } from 'fs';
const noop = () => {}, g2d = new Proxy({}, { get: (t, k) => (/^create(Radial|Linear)/.test(String(k)) ? () => ({ addColorStop: noop }) : k === 'measureText' ? () => ({ width: 100 }) : () => ({})), set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => g2d, width: 0, height: 0, style: {} }), addEventListener: noop }; globalThis.localStorage = { getItem: () => null, setItem: noop }; globalThis.location = { search: '' };
const THREE = await import('three');
const { createGifts, homeSpots, HOME_PIECES, TUNE } = await import('../src/folk/gifts.js');
const { REWARDS, MASKS, createRewards, cleanFolk, joinFolk, HUES, RESTS } = await import('../src/folk/rewards.js');
const { KINDS } = await import('../src/folk/props.js');
const { createFalls } = await import('../src/falls.js');
const { STORIES, BEATS } = await import('../src/folk/stories.js');
let n = 0, bad = 0; const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + info : ''}`); };

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), P = { x: 0, y: 5, z: 0, face: 0, vx: 0, vy: 0, vz: 0, grounded: true, swim: false }, log = [], told = [], heard = [];
const pr = { state: { items: {} }, touch: noop, toast: (...a) => log.push(a) }, rewards = createRewards(pr); let night = 0, sit = false, air = false, hidden = false, house = null, sea = null, ended = 3, radio = false, head = null;
const G = createGifts({ scene, P, camera, progress: pr, rewards, tt: (s) => s, sfx: { play: noop, make: (f) => { heard.push(f); return true; } }, hero: { headgear: (o) => { head = o; } }, radio: { get on() { return radio; }, rideOn: () => { radio = true; }, rideOff: () => { radio = false; } }, plotR: 7,
  ground: () => 5, sea: () => sea, night: () => night, wind: () => 0.5, name: () => '바람이', sitting: () => sit, inAir: () => air, riding: () => false, hidden: () => hidden, house: () => house, stories: () => ended, free: () => true, tell: (d) => told.push(d) });
const run = (s, f = noop) => { for (let t = 0; t < s; t += 1 / 30) { f(1 / 30); G.update(1 / 30); } };

run(1, (dt) => { P.x += 4 * dt; }); ok('with nothing owned nothing is made', scene.children.length === 0, scene.children.length);
for (const id in REWARDS) rewards.give(id);
run(4, (dt) => { P.x += 4 * dt; }); const grown = G.debug.blooms.count; ok('flowers open where you walk', grown > 15 && grown < 40, grown);
run(12); ok('  and stay a while', G.debug.blooms.count === grown); run(10); ok('  and close after twenty seconds', G.debug.blooms.count === 0);
air = true; P.vx = 20; run(3, (dt) => { P.x += 20 * dt; }); const puffs = G.debug.puffs.length; ok('smoke behind you in the air', puffs > 40, puffs); air = false; P.vx = 0; run(10); ok('  gone by and by', G.debug.puffs.length === 0);
ok('a firework goes up, and those near you are told', G.sendUp() && told.length === 1 && Number.isFinite(told[0].x + told[0].y + told[0].z)); run(2); ok('  it opens', G.debug.shows.length === 1 && G.debug.shows[0].bang); run(4); ok('  and is over', G.debug.shows.length === 0);
for (let i = 0; i < 4; i++) G.firework(i, 5, 0); ok('no more than four at a time', G.firework(9, 5, 0) === false); run(6);
for (const k of ['foxmask', ...MASKS]) { rewards.wear(k, true); run(0.1); ok(`${REWARDS[k].name}: on your face`, !!head); } rewards.wear(MASKS[4], false); run(0.1); ok('  and off it', head === null);
ok('a buoy needs the water', !G.leaveBuoy() && !rewards.buoy); sea = 0.2; ok('  and is left on it', G.leaveBuoy() && rewards.buoy.length === 2); sea = null;
heard.length = 0; sit = true; run(20); ok('the music box plays while you sit', heard.length >= 2, heard.length); sit = false; run(1);
ok('its tune keeps to its bars', TUNE.every(([b, l]) => b >= 0 && b < 16 && l > 0));

house = { x: P.x + 20, z: P.z, face: 0.7 }; run(2);
ok('all the pieces stand before your house', HOME_PIECES.length === 7 && HOME_PIECES.every((id) => G.debug.yard.has(id)), [...G.debug.yard.keys()].join(' '));
{ const s = homeSpots(house, 7, () => 5), pts = Object.values(s); ok('  outside its plot, apart, clear of the way to the door', pts.length === 7 && pts.every((p) => Math.hypot(p.x - house.x, p.z - house.z) > 7.5) && pts.every((p, i) => pts.every((q, k) => i === k || Math.hypot(p.x - q.x, p.z - q.z) > 1.4)) && pts.every((p) => { const a = Math.atan2(p.x - house.x, p.z - house.z) - house.face; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > 0.19; }));
  const wet = homeSpots(house, 7, (x) => (x > house.x ? -2 : 5)); ok('  never in the water', Object.values(wet).length > 0 && Object.values(wet).every((p) => p.x <= house.x), Object.keys(wet).length); }
{ const g = G.debug.yard.get('gramophone').p; P.x = g.x + 1; P.z = g.z; run(1); ok('the gramophone plays when you come near', radio); P.x = g.x + 40; run(1); ok('  and stops when you go', !radio); }
night = 1; P.x = house.x + 2000; camera.position.set(P.x, 8, P.z); run(3); const L = G.debug.yard.get('lantern'); ok('at night the lantern is seen from far off, and it alone', !!L && G.debug.yard.size === 1 && L.halo.material.opacity > 0.5 && L.halo.scale.x > 20, L && L.halo.scale.x.toFixed(0));
night = 0; run(1); ok('  by day it is not', !G.debug.yard.size); P.x = house.x + 12; run(1); ended = 9; run(2); ok('a new story, a new book', G.debug.yard.get('shelf').books === 9);
ok('they are in the walker’s way', G.colliders(G.debug.yard.get('shelf').p.x, G.debug.yard.get('shelf').p.z, 3, []).length > 0);
hidden = true; run(1); ok('all put by on the other side', !G.debug.yard.size); hidden = false;

/* ---------- the numbers ---------- */
const only = (...ids) => { const R = createRewards({ state: {}, touch: noop, toast: noop }); for (const id of ids) R.give(id); return R; };
ok('shoes made for one ground help there alone', only('rivershoes').pace(1.1, { river: true }) === 1.3 && only('rivershoes').pace(1.1, { river: false }) === 1.1 && only('sandshoes').pace(1.1, { sand: true }) === 1.3 && only('sandshoes').pace(1.1) === 1.1);
ok('each of the others is worth what it says', only('keenaxe').value('chop', 3) === 1 && only().value('chop', 3) === 3 && only('sail').value('sail', 0) === 9 && only('scooter').value('call', 0) === 0.6 && only('flippers').value('swim', 1) === 1.3 && only('glowfloat').value('bite', 1) === 0.8 && only('spice').value('season', 1) === 2 && only('blanket').value('warm', 1) === 2 && only('bearcoat').value('bear', 1) === 0.7);
{ const R = only('blueember', 'buoy'); R.set('hue', HUES[2]); R.set('buoy', [12.34, -5]); const c = cleanFolk(JSON.parse(JSON.stringify({ done: {}, own: { blueember: 1, buoy: 1 }, on: {}, seen: {}, set: { hue: 'green', buoy: [12.34, -5] } })));
  ok('a color and a place are kept', R.hue === 'green' && R.buoy[1] === -5 && c.set.hue === 'green' && c.set.buoy[0] === 12.3 && joinFolk(c, cleanFolk({ set: { hue: 'blue' } })).set.hue === 'blue' && !cleanFolk({ set: { hue: 'x', buoy: ['a', 1] } }).set); }
{ const st = { craft: { folk: { done: { bs1: 1 }, own: {}, on: {}, seen: {} } } }, R = createRewards({ state: st, touch: noop, toast: noop }), gives = Object.values(BEATS).flat().filter((b) => b.give).map((b) => [b.id, b.give]); ok('a thing the save has lost is yours again, once', R.heal(gives) === 1 && R.own('chair') && R.heal(gives) === 0); }
{ const F = (soft) => { const Q = { y: 60, grounded: false, jumpReach: 3 }; let hard = 0; const f = createFalls(Q, () => { hard++; }, () => soft); f.update(0.1, true); Q.y = 0; Q.grounded = true; f.update(0.1, true); return [hard, f.pace]; }; ok('feather shoes: no hard landing', F(false)[0] === 1 && F(false)[1] < 1 && F(true)[0] === 0 && F(true)[1] === 1); }
ok('every rest is worth having', Object.entries(RESTS).every(([k, [a, b]]) => REWARDS[k].at === 'use' && b >= a));
ok('every reward has a picture and a place', Object.values(REWARDS).every((r) => /^<svg/.test(r.icon) && ['feet', 'body', 'charm', 'face', 'use', 'on', 'home', 'ever'].includes(r.at)) && KINDS.includes('wornmask'));
{ const m = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), miss = ["value('chop'", "value('pick'", "value('bite'", "value('strain'", "value('sail'", "value('call'", "value('beam'", "on('lighttent')", "value('warm'", "value('bear'", "value('dress'", "on('bigpot')", "value('season'", "on('feathershoes')", "on('bogboots')", "on('snowgrips')", "on('goatshoes')", "value('swim'", "on('treats')", "own('pocket')", "on('rivershoes')", "on('sandshoes')", 'rewards.hue', 'rewards.buoy', 'ruincompass', 'gifts.sendUp', "'bloom'"].filter((k) => !m.includes(k)); ok('the game asks for each of them', !miss.length, miss.join(' ')); }
console.log(`\n${n - bad}/${n} passed`); if (bad) process.exitCode = 1;
