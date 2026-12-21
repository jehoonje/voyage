// Beacons (beacons.js): stone braziers on the high ground, the same places for everyone; light one and it burns a
// day for everyone with your name on it; lit ones in sight of each other are linked in chains (more XP for joining
// one); the land round a lit beacon is drawn on everyone's map but not added to their own charted land (no XP).
//   node tools/beacons-test.mjs
import { readFileSync } from 'fs';
const noop = () => {};
globalThis.document = { createElement: () => ({ getContext: () => null, style: {} }), getElementById: () => null, addEventListener: noop };
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
const THREE = await import('three');
const B = await import('../src/beacons.js');
const { sample } = await import('../src/world.js');
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const src = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const slope = (x, z, e = 2) => Math.hypot(sample(x + e, z).h - sample(x - e, z).h, sample(x, z + e).h - sample(x, z - e).h) / (2 * e);

// where
const all = [];
for (let ci = -7; ci < 7; ci++) for (let cj = -7; cj < 7; cj++) { const s = B.beaconSite(ci, cj); if (s) all.push(s); }
ok('beacons dot the land (one to a stretch of country, not every one)', all.length > 20 && all.length < 196 * 0.6, `${all.length} in 196 cells`);
ok('...on high ground', all.every((s) => s.y >= 14 && sample(s.x, s.z).h >= 14));
ok('...on a top you can stand on', all.every((s) => slope(s.x, s.z) < 0.45));
ok('...each in its own cell', all.every((s) => { const [ci, cj] = s.key.split(',').map(Number); return Math.floor(s.x / B.BEACON_CELL) === ci && Math.floor(s.z / B.BEACON_CELL) === cj; }));
ok('...the same for everyone (worked out again from scratch, the same)', (() => { const a = B.beaconSite(2, -3); return JSON.stringify(a) === JSON.stringify(B.beaconSite(2, -3)); })());
const near = B.beaconsNear(0, 0, 2000);
ok('the ones near a point, nearest first, all within reach', near.length > 2 && near.every((s, i) => Math.hypot(s.x, s.z) <= 2000 && (i === 0 || Math.hypot(near[i - 1].x, near[i - 1].z) <= Math.hypot(s.x, s.z))));
// enough in sight of each other to make chains
let pairs = 0; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (Math.hypot(all[i].x - all[j].x, all[i].z - all[j].z) <= B.LINK) pairs++;
ok('beacons in sight of one another, for chains', pairs > all.length * 0.5, `${pairs} pairs`);

// chains
const L = [{ key: 'a', x: 0, z: 0 }, { key: 'b', x: 1000, z: 0 }, { key: 'c', x: 2000, z: 0 }, { key: 'd', x: 9000, z: 0 }];
ok('a chain: hop by hop', B.chainOf('a', L).sort().join() === 'a,b,c' && B.chainOf('d', L).join() === 'd');
ok('links: each pair in sight once', B.linksOf(L).length === 2);
ok('XP: more for joining a chain, up to a point', B.xpFor(1) === B.BEACON_XP && B.xpFor(3) === B.BEACON_XP + 2 * B.CHAIN_XP && B.xpFor(100) === B.xpFor(B.CHAIN_MAX + 1));

// as you play
{
  const site = near[0], toasts = []; let xp = 0, clock = Date.UTC(2026, 11, 19, 12), rows = [], lightAnswer = { ok: true };
  const P = { x: site.x + 1, y: site.y, z: site.z };
  const mk = (db) => B.createBeacons({ scene: new THREE.Scene(), P, progress: { toast: (...a) => toasts.push(a), gain: (v) => { xp += v; } }, sfx: { play: noop }, tt: (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => (o && o[k] !== undefined ? o[k] : k)), now: () => clock, name: () => '탐험가1528', db });
  const cam = new THREE.PerspectiveCamera();
  const bc = mk({ load: async () => rows, light: async () => lightAnswer });
  bc.update(0.016, cam); await new Promise((r) => setTimeout(r, 0)); bc.update(1, cam);
  ok('beside an unlit beacon: it can be lit', bc.nearUnlit && bc.nearUnlit.key === site.key);
  const other = near.find((s) => s !== site && Math.hypot(s.x - site.x, s.z - site.z) <= B.LINK);
  if (other) rows = [{ key: other.key, x: other.x, z: other.z, name: '누군가', at: clock - 3600e3, mine: false }];
  clock += 61e3; bc.update(0.016, cam); await new Promise((r) => setTimeout(r, 0));
  const lit = await bc.light();
  ok('lighting it: XP, more if it joins a chain', lit && xp === B.xpFor(other ? 2 : 1), `${xp} XP${other ? ' (linked to ' + other.key + ')' : ''}`);
  ok('...a notice', toasts.some((t) => t[1] === 'You lit the beacon'));
  ok('...it burns now, and can\'t be lit twice', bc.isLit(site.key) && !bc.nearUnlit && !(await bc.light(site)));
  const m = bc.mapList;
  ok('on the map: the lit ones (with who lit them), and their links', m.lit.some((b) => b.name === '탐험가1528') && (!other || m.links.length >= 1));
  ok('the land round it drawn in; far off, not', bc.revealed(site.x + 100, site.z) && !bc.revealed(site.x + 2000, site.z + 2000));
  clock += B.LIT_HOURS * 3600e3 + 1; rows = [];
  clock += 61e3; bc.update(0.016, cam); await new Promise((r) => setTimeout(r, 0));
  ok('a day later it has gone out', !bc.isLit(site.key) && bc.nearUnlit);
  // someone was first
  xp = 0; lightAnswer = { ok: false, name: '먼저온사람', at: clock };
  const bc2 = mk({ load: async () => [], light: async () => lightAnswer });
  bc2.update(0.016, cam); await new Promise((r) => setTimeout(r, 0)); bc2.update(1, cam);
  ok('if someone lit it first: no XP, and it shows whose', !(await bc2.light()) && xp === 0 && bc2.isLit(site.key) && toasts.some((t) => t[2] === 'Lit by 먼저온사람'));
  // a guest: their own fire
  xp = 0;
  const bc3 = mk(null);
  bc3.update(0.016, cam); bc3.update(1, cam);
  ok('a guest lights it on their own screen', (await bc3.light()) && xp > 0 && bc3.isLit(site.key));
}

const mig = src('supabase/migrations/20261219_beacons.sql');
ok('the table: anyone reads, only you light (as yourself), again only once it is out', /for select to anon, authenticated using \(true\)/.test(mig) && /with check \(\(select auth\.uid\(\)\) = lit_by\)/.test(mig) && /using \(lit_at < now\(\) - interval '24 hours'\)/.test(mig));
ok('...who and when are the server\'s, names clean, no flooding', /new\.lit_by := auth\.uid\(\);\s+new\.lit_at := now\(\);/.test(mig) && /text_is_clean\(lit_name\)/.test(mig) && />= 30 then/.test(mig));
const main = src('src/main.js'), map = src('src/map.js'), ko = src('src/i18n/ko.js'), wdb = src('src/worlddb.js');
ok('the button by an unlit beacon lights it', /beacons\.nearUnlit\) \{ mode = 'beacon'; label = tt\('Light the beacon'\)/.test(main) && /mode === 'beacon'\) beacons\.light\(\)/.test(main));
ok('kept up each frame', /beacons\.update\(dt, camera\);/.test(main));
ok('the map draws them, their links and the land round them (not your charted cells)', /extra\.getBeacons/.test(map) && /bc\.links/.test(map) && !/st\.cells\.add/.test(map.slice(map.indexOf('the land round lit beacons'), map.indexOf('the land round lit beacons') + 1500)));
ok('stored and read through the world\'s db', /from\('beacons'\)\.upsert/.test(wdb) && /from\('beacons'\)\.select\('key,x,z,lit_name,lit_at,lit_by'\)/.test(wdb));
for (const k of ['Beacon', 'Light the beacon', 'You lit the beacon', 'Already burning', 'Lit by {name}', '{n} beacons linked', '{n} beacons linked · +{xp} XP']) if (!ko.includes(`'${k}':`)) ok(`Korean for "${k}"`, false);
ok('every word in Korean', true);

// the fire seen whatever the camera's angle
ok('the flame is drawn in front of its bowl\'s rim and logs (never hidden by them)', B.FLAME_PUSH > 0.85 + 0.1 && /uPush: \{ value: FLAME_PUSH \}/.test(src('src/beacons.js')));
ok('...but never past the camera itself', /min\(uPush, length\(mv\.xyz\) \* \.5\)/.test(src('src/beacons.js')));
ok('close by, its glow stays on round the flame (a trunk in the way never hides the fire altogether)', B.glowAlpha(5) > 0.4 && B.glowAlpha(25) > 0.5 && B.glowAlpha(100) > B.glowAlpha(5) && B.glowLift(5) < 3.2);
ok('far off, the glow sits over the trees round it', B.glowLift(400) > 4.4 && B.glowAlpha(3000) > 0.1);
ok(`the hilltop round a beacon is kept open wider (${B.CLEAR} m)`, B.CLEAR >= 15);
console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
