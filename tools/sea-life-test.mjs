// What lives in the sea (src/seaLife.js, seaFlora.js) and the sea's dangerous waters (zones.js, kind 'sea'):
//   · the dangerous waters lie well out, deep, away from the plazas, and no wolf or bear is put in them
//   · the floor's plants and the animals of each patch of sea are the same for every player, and only in the water
//   · sharks come only from the dangerous waters, and come for a diver there: a rush and a bite
//   · out on the safe sea a pod of dolphins comes and circles you, and they leap now and then, spray flying
//   · lobsters, hermit crabs and turtles come up onto the beach, and go back in
//   · the harpoon hits sharks and the like (seafood, a shark's tooth), never dolphins, turtles, whales, seahorses or
//     jellyfish; a jellyfish stings close to
//   node tools/sea-life-test.mjs
import { readFileSync } from 'fs';
const noop = () => {};
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop: noop }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document = { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0, style: {} }), getElementById: () => null, addEventListener: noop };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.Request = class { constructor(u) { this.url = u; } };
globalThis.fetch = () => new Promise(() => {});

const THREE = await import('three');
const { zonesNear, zoneAt } = await import('../src/zones.js');
const { meetingCamps } = await import('../src/hubs.js');
const { sample, biome } = await import('../src/world.js');
const { seaCell } = await import('../src/seaFlora.js');
const { createSeaLife, lifeCell, SEA_SPECIES } = await import('../src/seaLife.js');
await (await import('./sea/read.mjs')).seaModels(); // (the schools' fish, taken in)
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

// 1. the dangerous waters
const seaZones = zonesNear(0, 0, 9000).filter((z) => z.kind === 'sea');
ok('the sea has dangerous waters', seaZones.length >= 3, `${seaZones.length} within 9 km`);
ok('...each deep in the middle', seaZones.every((z) => sample(z.x, z.z).h < -7));
ok('...well away from the plazas', seaZones.every((z) => meetingCamps().every((h) => Math.hypot(h.x - z.x, h.z - z.z) > 600 + z.r)));
ok('...found where you are (zoneAt), as a hunting ground', seaZones.every((z) => { const f = zoneAt(z.x, z.z); return f && f.kind === 'sea'; }));
const animalsSrc = readFileSync(new URL('../src/animals.js', import.meta.url), 'utf8');
ok('no wolves or bears are put in them (animals.js leaves any ground with a kind to its own)', (animalsSrc.match(/\.kind \? null :/g) || []).length === 2 && /!!z && !z\.kind/.test(animalsSrc));

// 2. the floor and its animals: the same for everyone, and in the water
let deep = null;
for (let r = 150; r < 3000 && !deep; r += 25) for (let k = 0; k < 48; k++) {
  const x = Math.cos(k * 0.131) * r, z = Math.sin(k * 0.131) * r, s = sample(x, z);
  if (biome(s) !== 'sea' || s.h > -9 || zoneAt(x, z)) continue;
  let open = true; for (let q = 0; q < 12; q++) if (sample(x + Math.cos(q) * 45, z + Math.sin(q) * 45).h > -4) open = false;
  if (open) { deep = [x, z]; break; }
}
ok('found open safe sea to test in', !!deep);
// (off the plazas, where every reef is as it was, and in a warm sea ~5 km west-south-west of them)
for (const [where, OI, OJ] of [['off the plazas', 0, 0], ['a warm sea', -125, 94]]) {
  console.log(`      (${where})`);
  let same = true, dry = 0, kinds = new Set(), floor = { kelp: 0, reef: 0 };
  for (let j = OJ - 30; j < OJ + 30; j++) for (let i = OI - 30; i < OI + 30; i++) {
    const a = JSON.stringify(lifeCell(i, j)), b = JSON.stringify(lifeCell(i, j));
    if (a !== b) same = false;
    for (const e of lifeCell(i, j)) { kinds.add(e.kind); if (sample(e.x, e.z).h > -0.5) dry++; }
    const c = seaCell(i, j); if (c.kind) floor[c.kind]++;
  }
  ok('each patch of sea holds the same animals for every player', same);
  ok('...all of them in the water', dry === 0, `${dry} on land`);
  ok('...no sharks among them (those keep to the dangerous waters)', !kinds.has('shark'));
  ok('the floor has kelp forests and reefs', floor.kelp > 10 && floor.reef > 10, JSON.stringify(floor));
  ok('the patches have their many kinds', ['school', 'hermitcrab', 'lobster', 'turtle', 'ray', 'octopus', 'squid', 'jellyfish', 'seahorse', 'moray'].every((k) => kinds.has(k)), [...kinds].join(' '));
}

// 3. the animals on stand-in bodies
const box = new THREE.Box3(new THREE.Vector3(-0.5, -0.12, -0.15), new THREE.Vector3(0.5, 0.12, 0.15));
const models = { want: noop, ready: true, has: () => true, get: () => ({ parts: [{ geometry: new THREE.BoxGeometry(1, 0.24, 0.3), material: new THREE.MeshLambertMaterial() }], box }) };
let sprays = 0;
const ocean = { spray: () => { sprays++; }, heightAt: () => 0 };
const scene = new THREE.Scene();
const life = createSeaLife(scene, models, ocean);
const P = { x: deep[0], z: deep[1] }, dt = 1 / 20;
let bites = 0, notices = 0, stings = 0;
const ctx = (o = {}) => ({ py: -1.1, swimming: true, diving: false, atSea: true, inSeaZone: null, harpoon: true, down: false,
  onBite: (d) => { bites++; }, onNotice: () => { notices++; }, onSting: () => { stings++; }, ...o });
let now = 1000;
const sim = (secs, c, px = P.x, pz = P.z) => { for (let t = 0; t < secs; t += dt) { now += dt * 1000; life.update(dt, now, px, pz, c, true); } };

// the harpoon
{
  const y = -4;
  const shark = life.spawnHere('shark', P.x + 10, y, P.z, { frozen: true, yaw: 0 });
  const dolphin = life.spawnHere('dolphin', P.x + 5, y, P.z, { frozen: true, yaw: 0 });
  const o = new THREE.Vector3(P.x, y, P.z), d = new THREE.Vector3(1, 0, 0);
  const hit = life.hitTest(o, d, 45);
  ok('the harpoon passes a dolphin by and strikes the shark behind it', hit && hit.a === shark, hit ? hit.a.kind : 'nothing');
  for (const k of ['turtle', 'whale', 'seahorse', 'jellyfish']) {
    const a = life.spawnHere(k, P.x, y, P.z + 6, { frozen: true });
    const h = life.hitTest(o, new THREE.Vector3(0, 0, 1), 45);
    ok(`...and never a ${k}`, !h || h.a !== a);
    a.frozen = true; a.x = 1e6;
  }
  for (const k of ['ray', 'octopus', 'squid', 'moray', 'lobster', 'hermitcrab', 'anglerfish']) ok(`a ${k} can be taken`, !SEA_SPECIES[k].safe && SEA_SPECIES[k].loot && SEA_SPECIES[k].loot.seafood > 0);
  let fell = false; for (let i = 0; i < 6 && !fell; i++) fell = life.hurt(shark, 2);
  ok('a shark takes a few spears', fell && shark.dead);
  const c = life.nearestCarcass(shark.x - 1, shark.z, 2.8);
  const got = life.butcher(c);
  ok('dressed: seafood and a shark tooth', got && got.seafood === 2 && got.sharkTooth === 1 && got.xp > 0, JSON.stringify(got));
  dolphin.x = 1e6; dolphin.frozen = true;
}

// sharks in the dangerous water come for a diver there
{
  const zone = { x: P.x, z: P.z, r: 120, key: 'test', kind: 'sea' };
  const shark = life.spawnHere('shark', P.x + 20, -4, P.z + 5, { zone, ring: 20, ang: 0 });
  const before = bites;
  sim(25, ctx({ diving: true, swimming: false, py: -5, inSeaZone: zone }));
  ok('a shark circles in on a diver in its water, and bites', bites > before && notices > 0, `${bites - before} bites in 25 s`);
  const b2 = bites;
  sim(25, ctx({ diving: true, swimming: false, py: -5, inSeaZone: null }));
  ok('...but leaves alone anyone outside it (or not in the water)', bites === b2);
  shark.x = 1e6; shark.frozen = true;
}

// a pod of dolphins round you on the safe sea, leaping
{
  const s0 = sprays;
  sim(40, ctx());
  const pod = life.pod;
  ok('out on the safe sea a pod of dolphins comes', pod.length >= 3, `${pod.length} dolphins`);
  const near = pod.filter((a) => Math.hypot(a.x - P.x, a.z - P.z) < 14).length;
  ok('...and circles round you', near >= 3, `${near} within 14 m`);
  let leapt = 0, top = -9;
  for (let t = 0; t < 30; t += dt) { now += dt * 1000; life.update(dt, now, P.x, P.z, ctx(), true); for (const a of pod) { if (a.state === 'leap') leapt++; top = Math.max(top, a.y); } }
  ok('...leaping clear of the water now and then', leapt > 0 && top > 0.5, `up to ${top.toFixed(1)} m`);
  ok('...in a burst of spray', sprays > s0);
  // into the dangerous water they do not follow
  const zone = { x: P.x, z: P.z, r: 120, key: 'z2', kind: 'sea' };
  sim(60, ctx({ inSeaZone: zone }));
  ok('into the dangerous waters the pod does not follow', life.pod.length === 0);
}

// up onto the beach and back
{
  let shore = null;
  for (let r = 4; r < 900 && !shore; r += 4) for (let k = 0; k < 36; k++) {
    const x = deep[0] + Math.cos(k / 36 * 6.283) * r, z = deep[1] + Math.sin(k / 36 * 6.283) * r, s = sample(x, z);
    if (biome(s) === 'sea' && s.h < -1.5 && s.h > -3) { let land = false; for (let q = 0; q < 8; q++) if (sample(x + Math.cos(q) * 18, z + Math.sin(q) * 18).h > 0.6) land = true; if (land) { shore = [x, z]; break; } }
  }
  ok('found the shallows by a beach', !!shore);
  for (const kind of ['hermitcrab', 'lobster', 'turtle']) {
    const a = life.spawnHere(kind, shore[0], sample(shore[0], shore[1]).h, shore[1], { cellD: 2, home: { x: shore[0], z: shore[1] } });
    let landed = false, back = false, t = 0;
    for (; t < 600 && !back; t += dt) {
      if (!landed && t > 1 && a.state === 'roam' && (a.age || 0) > 2) { a.goal = null; a.t = 99; a.age = 99; a.shoreNext = 0; } // (sooner or later it goes: here, sooner)
      now += dt * 1000; life.update(dt, now, shore[0], shore[1], ctx({ swimming: false, atSea: false }), true);
      if (a.state === 'ashore' && sample(a.x, a.z).h > 0.2) landed = true;
      if (landed && a.state === 'roam') back = true;
    }
    ok(`a ${kind} comes up onto the sand`, landed, landed ? '' : a.state);
    ok(`...and goes back into the sea`, back && sample(a.x, a.z).h < 0, `${Math.round(t)} s`);
    a.frozen = true; a.x = 1e6;
  }
}

// the school fish: boids round a reef, banking into their turns; a diver scatters them, and they gather again
{
  // a school's members on stand-in bodies (the instanced fish need the scans' parts: the stand-in has them)
  let school = null;
  for (let k = 0; k < 400 && !school; k++) { now += 50; life.update(0.05, now, P.x, P.z, ctx({ swimming: false, atSea: false, py: 50 }), true); school = life.schools.find((sc) => sc.members.length >= 12 && Math.hypot(sc.x - P.x, sc.z - P.z) < 90); }
  ok('schools of fish about the reefs', !!school, school ? `${school.members.length} ${school.kind}` : '');
  const spread = () => { let d = 0; for (const m of school.members) d += Math.hypot(m.x - school.x, m.y - school.y, m.z - school.z); return d / school.members.length; };
  const far = ctx({ swimming: false, atSea: false, py: 50 });
  let rolled = 0, homeD = 0, n2 = 0, closest = 1e9;
  for (let t = 0; t < 40; t += dt) {
    now += dt * 1000; life.update(dt, now, P.x, P.z, far, true);
    for (const m of school.members) { if (Math.abs(m.roll) > 0.08) rolled++; }
    homeD = Math.max(homeD, Math.hypot(school.x - school.home.x, school.z - school.home.z)); n2++;
    for (const m of school.members) for (const o of school.members) if (m !== o) closest = Math.min(closest, Math.hypot(m.x - o.x, m.y - o.y, m.z - o.z));
  }
  const s0 = spread();
  ok('...keeping together (cohesion)', s0 < 3.5, `${s0.toFixed(2)} m from their middle on average`);
  ok('...not on top of one another (separation)', closest > 0.05, `closest ${closest.toFixed(2)} m`);
  ok('...going round their reef', homeD < school.orbit + 6, `never more than ${homeD.toFixed(1)} m from it`);
  ok('...banking into the turns', rolled > 50);
  // a diver swims into the school: it scatters away from him
  const at = { x: school.x, y: school.y, z: school.z };
  const away0 = school.members.reduce((a, m) => a + Math.hypot(m.x - at.x, m.y - at.y, m.z - at.z), 0) / school.members.length;
  for (let t = 0; t < 1.5; t += dt) { now += dt * 1000; life.update(dt, now, at.x, at.z, ctx({ diving: true, swimming: false, py: at.y - 0.8 }), true); }
  const away1 = school.members.reduce((a, m) => a + Math.hypot(m.x - at.x, m.y - at.y, m.z - at.z), 0) / school.members.length;
  ok('a diver in among them scatters them', away1 > away0 + 1.5 && school.scare > 0, `${away0.toFixed(1)} → ${away1.toFixed(1)} m from him`);
  for (let t = 0; t < 25; t += dt) { now += dt * 1000; life.update(dt, now, P.x, P.z, far, true); }
  ok('...and once he has gone, they gather again', spread() < 3.5 && school.scare === 0, `${spread().toFixed(2)} m`);
}

// a jellyfish's sting
{
  const j = life.spawnHere('jellyfish', P.x, -3, P.z);
  const s0 = stings;
  sim(1, ctx({ diving: true, swimming: false, py: -3.8 }));
  ok('a jellyfish stings a diver close to it', stings > s0);
  j.x = 1e6;
}

console.log(`\n${n - bad}/${n} passed`);
if (bad) process.exit(1);
