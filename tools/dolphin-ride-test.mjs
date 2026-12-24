// Riding a dolphin (dolphinRoute.js, dolphinRide.js, and how main.js and net.js take it in):
//   · the way: drawn by lot to a far shore, over deep, safe water all along (never across land or a dangerous water), at ten times a
//     dolphin's pace; one is set down on dry, open ground
//   · the ride itself, frame by frame: climbing on, no jumps on the way, the rider always in the seat, the pod kept together, the last
//     leap onto the sand; getting off on the way leaves one swimming; everything (view, tilt, who moves the dolphins) as it was after
//   · other players: seen on a dolphin; the released 1.1.1 app sees a swimmer; an unknown word in its place is refused
//   · the game stopped halfway goes on from the shore one was bound for
//   node tools/dolphin-ride-test.mjs
import { readFileSync } from 'fs';
const noop = () => {};
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop: noop }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document = { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }), getElementById: () => null, addEventListener: noop };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.Request = class { constructor(u) { this.url = u; } };
globalThis.fetch = () => new Promise(() => {});
const THREE = await import('three');
const { sample, biome } = await import('../src/world.js');
const { zoneAt } = await import('../src/zones.js');
const { createSeaLife } = await import('../src/seaLife.js');
const { findWay, wayFrom, groundFor, TOP, PACE, COME_IN } = await import('../src/dolphinRoute.js');
const { createDolphinRide, seatOn, SEAT, ridePose } = await import('../src/dolphinRide.js');

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const all = (it) => { let q; do q = it.next(); while (!q.done); return q.value; };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/* ---------- the way ---------- */
ok('ten times a dolphin’s own pace', TOP === PACE * 10 && TOP === 40, `${TOP} m/s`);
const starts = []; while (starts.length < 14) { const x = (rnd() - 0.5) * 20000, z = (rnd() - 0.5) * 20000, s = sample(x, z); if (biome(s) === 'sea' && s.h < -3.5 && !zoneAt(x, z)) starts.push([x, z]); }
const ways = starts.map(([x, z]) => { const f = all(findWay(x, z, rnd)); return f && { f, w: wayFrom(f, x, z), x, z }; }).filter((q) => q && q.w);
ok('from nearly anywhere at sea there is somewhere to go', ways.length >= 12, `${ways.length} of ${starts.length}`);
let dry = 0, dang = 0, top = 0, bad = 0, jump = 0, bend = 0;
for (const { w } of ways) { let p = w.at(0, {}); for (let d = 2; d < w.len; d += 2) { const q = w.at(d, {}), s = sample(q.x, q.z), zn = zoneAt(q.x, q.z); if (biome(s) !== 'sea' || s.h > -1.2) dry++; if (zn && zn.kind === 'sea') dang++; top = Math.max(top, q.v); if (Math.hypot(q.x - p.x, q.z - p.z) > 2.6) jump++; bend = Math.max(bend, Math.abs(wrap(q.yaw - p.yaw)) * q.v / 2); p = q; } if (!groundFor(w.land.x, w.land.z)) bad++; }
ok('over deep water all the way, never over land', dry === 0, `${dry} dry places`);
ok('never through a dangerous water', dang === 0);
ok('up to full pace, and no more', top <= TOP + 0.01 && top > TOP - 0.1);
ok('no breaks in it, and no turn too sharp for one', jump === 0 && bend < 2.6, `sharpest ${bend.toFixed(2)} rad/s`);
ok('one is set down on dry, level, open ground', bad === 0);
const fars = ways.map((q) => q.w.far).sort((a, b) => a - b);
ok('far off: half of them over a kilometre and a half', fars[fars.length >> 1] > 1500, `${Math.round(fars[0])} m to ${Math.round(fars[fars.length - 1])} m`);
{ const [x, z] = [ways[0].x, ways[0].z], ends = new Set(); for (let i = 0; i < 8; i++) { const f = all(findWay(x, z, rnd)); ends.add(Math.round(f.land.x / 100) + ',' + Math.round(f.land.z / 100)); } ok('another shore each time (the lot)', ends.size >= 4, `${ends.size} different of 8`); }
{ const it = findWay(ways[1].x, ways[1].z, rnd); let most = [], q; do { const t = performance.now(); q = it.next(); most.push(performance.now() - t); } while (!q.done); most.sort((a, b) => a - b); ok('the search goes in small slices', most[Math.floor(most.length * 0.98)] < 4, `98 % under ${most[Math.floor(most.length * 0.98)].toFixed(2)} ms, ${most.length} slices`); }

/* ---------- in the seat ---------- */
{ let off = 0, tip = 0; for (let i = 0; i < 60; i++) {
  const a = { x: 5, y: 1, z: -3, yaw: rnd() * 6.28, pitch: rnd() - 0.5, roll: rnd() - 0.5, len: 2.6 }, P = {}; seatOn(a, P, 0.5);
  // the body as seaLife.js turns it, and the rider as character.js does
  const h = new THREE.Object3D(); h.rotation.order = 'YZX'; h.position.set(a.x, a.y, a.z); h.rotation.set(a.roll, a.yaw + Math.PI / 2, -a.pitch); h.scale.setScalar(a.len); h.updateMatrixWorld();
  const r = new THREE.Object3D(); r.rotation.order = 'YXZ'; r.position.set(P.x, P.y, P.z); r.rotation.set(P.tiltX, P.face, P.tiltZ); r.updateMatrixWorld();
  const seat = h.localToWorld(new THREE.Vector3(SEAT.x, SEAT.y, 0)), hips = r.localToWorld(new THREE.Vector3(0, 0.5, 0)), up = new THREE.Vector3(0, 1, 0).applyQuaternion(h.quaternion), up2 = new THREE.Vector3(0, 1, 0).applyQuaternion(r.quaternion), nose = new THREE.Vector3(-1, 0, 0).applyQuaternion(h.quaternion), fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(r.quaternion);
  off = Math.max(off, Math.abs(seat.distanceTo(hips) - 0.1)); tip = Math.max(tip, up.angleTo(up2), nose.angleTo(fwd)); }
  ok('the rider sits on its back and turns, tips and rolls with it', off < 1e-6 && tip < 1e-5, `${off.toExponential(1)} m, ${tip.toExponential(1)} rad`); }

/* ---------- a whole ride ---------- */
const box = new THREE.Box3(new THREE.Vector3(-0.5, -0.12, -0.15), new THREE.Vector3(0.5, 0.12, 0.15));
const models = { want: noop, ready: true, has: () => true, get: () => ({ parts: [{ geometry: new THREE.BoxGeometry(1, 0.24, 0.3), material: new THREE.MeshLambertMaterial() }], box }) };
const hero = { hipHeight: 0.88, poseUnit: 0.42 }, dt = 1 / 60;
function game(x, z) {
  const g = { now: 1000, told: [], sprays: 0, P: { x, y: -1.05, z, face: 0, vx: 0, vz: 0, vy: 0, swim: true, grounded: false, riding: false } };
  const scene = new THREE.Scene(), ocean = { spray: () => g.sprays++, heightAt: (a, b) => Math.sin(a * 0.11 + g.now / 900) * 0.25 + Math.sin(b * 0.07) * 0.2 };
  g.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 3600); g.life = createSeaLife(scene, models, ocean);
  g.ride = createDolphinRide({ scene, P: g.P, hero, seaLife: g.life, ocean, camera: g.camera, sfx: { play: noop, make: () => false }, rnd, told: { offer: () => g.told.push('offer'), start: (m) => g.told.push('start', m), arrive: (m) => g.told.push('arrive', m), off: () => g.told.push('off') } });
  g.life.podT = 99;
  g.step = () => { const P = g.P; g.now += dt * 1000; const sw = P.swim; g.ride.update(dt, g.now, sw && biome(sample(P.x, P.z)) === 'sea');
    g.life.update(dt, g.now, P.x, P.z, { py: P.y, swimming: P.swim, diving: false, atSea: biome(sample(P.x, P.z)) === 'sea', inSeaZone: null, harpoon: false, down: false, onBite: noop, onNotice: noop, onSting: noop, face: P.face, speed: Math.hypot(P.vx, P.vz), fast: g.ride.speed > 15 }, true); };
  return g;
}
const long = ways.filter((q) => q.w.len > 1200 && q.w.len < 5000)[0], g = game(long.x, long.z);
for (let i = 0; i < 60 * 40 && !g.ride.ready; i++) g.step();
ok('a dolphin comes to one’s side, and knows a way', g.ride.ready, `after ${((g.now - 1000) / 1000).toFixed(1)} s`);
ok('one is told of it, once', g.told.join() === 'offer');
ok('on it goes', g.ride.mount() === true && g.P.riding && !g.P.swim);
const w = g.ride.way, fast = { top: 0, jump: 0, tilt: 0, seat: 0, spread: 0, low: 9, high: -9, water: 0, out: 0, secs: 0, held: 0, mods: new Set(), acc: 0 };
let p = { ...g.P }, lastMode = 'mount', pv = 0;
for (let i = 0; i < 60 * 300 && g.ride.riding; i++) {
  g.step(); const P = g.P, m = g.ride.mode, step = Math.hypot(P.x - p.x, P.z - p.z), team = g.ride.team; fast.secs += dt; fast.mods.add(m);
  if (m === 'swim' && lastMode === 'swim') {
    fast.top = Math.max(fast.top, step / dt); if (step > TOP * dt * 1.35 + 0.05 || Math.abs(P.y - p.y) > 0.35) fast.jump++; fast.high = Math.max(fast.high, P.y); fast.low = Math.min(fast.low, P.y);
    const s = sample(team.mount.x, team.mount.z); if (s.h > -1.2) fast.water++; if (P.y > 1.3) fast.out++;
    for (const b of team.others) { if (b.state !== 'held') fast.held++; if (g.ride.at > 200) fast.spread = Math.max(fast.spread, Math.hypot(b.x - team.mount.x, b.z - team.mount.z)); if (sample(b.x, b.z).h > -0.7) fast.water++; }
    if (pv) fast.acc = Math.max(fast.acc, Math.abs(g.ride.speed - pv) / dt); pv = g.ride.speed;
  } else if (step > 0.9 && m !== 'off') fast.jump++;
  lastMode = m; p = { ...P };
}
ok('it goes at ten times its pace', fast.top > 39 && fast.top < 48, `${fast.top.toFixed(1)} m/s`);
ok('there in about the time the way takes', Math.abs(fast.secs - w.secs) < w.secs * 0.25 + 6, `${fast.secs.toFixed(0)} s for ${Math.round(w.len)} m`);
ok('nothing jumps from place to place', fast.jump === 0, `${fast.jump} jumps`);
ok('gathering way and slowing without a jerk', fast.acc < 12, `${fast.acc.toFixed(1)} m/s² at most`);
ok('it leaps clear of the water now and then', fast.out > 20 && fast.high < 5, `highest ${fast.high.toFixed(1)} m`);
ok('it and the others keep to deep water', fast.water === 0, `${fast.water}`);
ok('the others race along, close by', fast.held === 0 && fast.spread < 24, `${fast.spread.toFixed(0)} m off at most`);
ok('climbing on, the ride, the last leap: in that order', [...fast.mods].join() === 'mount,swim,hop,off', [...fast.mods].join());
ok('set down where the way ends, on dry ground', Math.hypot(g.P.x - w.land.x, g.P.z - w.land.z) < 15 && sample(g.P.x, g.P.z).h > 0.5 && g.P.grounded && !g.P.swim, `${sample(g.P.x, g.P.z).h.toFixed(1)} m up`);
ok('far from where one got on', Math.hypot(g.P.x - long.x, g.P.z - long.z) > 900, `${Math.round(Math.hypot(g.P.x - long.x, g.P.z - long.z))} m`);
ok('told on setting out and on coming ashore', g.told.filter((q) => typeof q === 'string').join() === 'offer,start,arrive');
ok('upright again, the view as it was', !g.P.riding && !g.P.tiltX && !g.P.tiltZ && g.camera.fov === 60);
for (let i = 0; i < 60 * 6; i++) g.step();
ok('the pod is let go, back out at sea', g.life.pod.every((a) => a.state !== 'held' && sample(a.x, a.z).h < -0.4), g.life.pod.map((a) => sample(a.x, a.z).h.toFixed(1)).join(' '));

/* ---------- off on the way ---------- */
{ const h = game(long.x, long.z); for (let i = 0; i < 60 * 40 && !h.ride.ready; i++) h.step(); h.ride.mount(); for (let i = 0; i < 60 * 12; i++) h.step();
  const v = h.ride.speed, at = { ...h.P }; ok('one may get off whenever one likes', h.ride.canGetOff && h.ride.getOff()); let n = 0; while (h.ride.riding && n < 600) { h.step(); n++; }
  ok('it slows, and one is swimming there', !h.ride.riding && h.P.swim && !h.P.riding && n * dt < 4, `from ${v.toFixed(0)} m/s in ${(n * dt).toFixed(1)} s, ${Math.round(Math.hypot(h.P.x - at.x, h.P.z - at.z))} m on`);
  ok('in deep, safe water', sample(h.P.x, h.P.z).h < -1.2 && !(zoneAt(h.P.x, h.P.z) || {}).kind); ok('the view as it was', h.camera.fov === 60 && !h.P.tiltX);
  let k = 0; while (!h.ride.ready && k < 60 * 40) { h.P.vx = h.P.vz = 0; h.step(); k++; } ok('the pod is still there: on again for another shore', h.ride.ready && h.ride.mount(), `${(k * dt).toFixed(0)} s`);
  h.step(); h.ride.getOff(); let e = 0; while (h.ride.riding && e < 600) { h.step(); e++; } ok('off again before it has even set out', h.P.swim && !h.ride.riding);
  k = 0; while (!h.ride.ready && k < 60 * 40) { h.P.vx = h.P.vz = 0; h.step(); k++; } h.ride.mount(); for (let i = 0; i < 200; i++) h.step(); const land = h.ride.landing; h.ride.abort();
  ok('taken away from it at once (travel, a faint): all let go', !h.ride.riding && !h.P.riding && h.camera.fov === 60 && h.life.pod.every((a) => a.state !== 'held') && !!land); }

/* ---------- others, saving, the old app ---------- */
const MD_RE = new Function('return ' + read('src/net.js').match(/export const MD_RE = (\/.*?\/);/)[1])();
ok('the word for it goes over the wire, and only it', MD_RE.test('d') && !MD_RE.test('dolphin') && !MD_RE.test('d:x'));
{ const h = game(long.x, long.z); for (let i = 0; i < 20; i++) h.step(); const gh = h.ride.ghost(() => hero), PP = {}; let most = 0;
  for (let i = 0; i < 200; i++) { h.step(); const y = 0.1 + Math.max(0, Math.sin(i / 25)) * 2.4, q = { x: long.x + 20 + i * 0.66, y, z: long.z + 9, f: Math.PI / 2, v: 40 }; const pose = gh.place(q, dt, PP); if (!pose) most = 99; most = Math.max(most, Math.hypot(PP.x - q.x, PP.y - q.y, PP.z - q.z)); }
  const st = h.life.list.find((a) => a.stand); ok('another player is seen on a dolphin of their own', !!st && most < 1e-6, `${most.toExponential(1)} m from where they are`);
  gh.show(false); ok('out of sight it is put away', !h.life.list.some((a) => a.stand)); gh.dispose(); ok('and they stand upright after', PP.tiltX === 0 && PP.tiltZ === 0); }
const main = read('src/main.js');
ok('others are told, and the 1.1.1 app draws a swimmer', /dolphins\.riding \? 'd'/.test(main) && /swim: P\.swim \|\| dolphins\.riding/.test(main));
ok('closed on the way, the game goes on from the shore one was bound for', /if \(dolphins\.landing\) \{ progress\.save\(dolphins\.landing\.x, dolphins\.landing\.z\); return; \}/.test(main));
ok('travel and a faint take one off it', /function placeAt[^}]*dolphins\.abort\(\)/s.test(main));
{ const ko = read('src/i18n/ko.js'); const miss = ['Ride the dolphin', 'Get off', 'A dolphin offers its back', 'The dolphins set you down {km} km away'].filter((q) => !ko.includes(`'${q}'`) && !ko.includes(`"${q}"`)); ok('it all has Korean words', !miss.length, miss.join(' | ')); }
ok('a pose for every joint it needs', ['lean', 'legL', 'legR', 'kneeL', 'kneeR', 'armLX', 'armRX', 'headX'].every((k) => Number.isFinite(ridePose(1.2)[k])));
void COME_IN;
console.log(failed ? `${failed} FAILED` : 'all good'); process.exit(failed ? 1 : 0);
