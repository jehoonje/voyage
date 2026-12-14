// December at the plazas (src/xmasParty.js, src/plazaSnow.js, src/grapple.js's md):
//   · the Christmas tree is four times the size, ten swings fell it, it fades away once down and grows back slowly
//   · it stands solid while up, and lets you through once gone
//   · the snow falls only over the plazas, twenty hours a day
//   · the plaza's fire can be sat at from the button, and never goes out
//   · another player's grapple is sent and read back, and old apps (which don't know it) take it as nothing
//
//   node tools/plaza-party-test.mjs
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { createXmasParty, TREE_SC, XMAS_SWINGS, BENCH } from '../src/xmasParty.js';
import { existsSync, statSync } from 'node:fs';
import { snowfallAt, plazaNear, plazaSnowAt, SNOW_IN, SNOW_OUT } from '../src/plazaSnow.js';
import { meetingCamps } from '../src/hubs.js';
import { grappleMd, parseGrappleMd, createGrapple } from '../src/grapple.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const M = src('main.js');

/* ---------- the tree ---------- */
const hubs = meetingCamps();
ok('there are plazas', hubs.length >= 2, `${hubs.length}`);
const h = hubs[0];
// the seasons' parts, stood in for: a 9.4 m fir (trunk and needles), the winter set's dressing
const cone = new THREE.ConeGeometry(3, 8.4, 8).translate(0, 5.2, 0), trunk = new THREE.CylinderGeometry(0.3, 0.3, 2).translate(0, 1, 0);
const parts = { fir_trunk: { geo: trunk, mat: new THREE.MeshLambertMaterial() }, fir_leaves: { geo: cone, mat: new THREE.MeshLambertMaterial() } };
const group = new THREE.Group();
const party = createXmasParty({ group, parts: (n) => parts[n] || null, hubs: () => hubs });
let now = 0;
const step = (secs, px = h.x, pz = h.z) => { for (let i = 0; i < secs * 10; i++) { now += 100; party.update(0.1, px, pz, now); } };
step(0.2);
const d = party.debug.find((p) => p.id === h.id);
ok('a tree at the plaza near you', !!(d && d.tree), JSON.stringify(d && d.tree));
ok('four times the little one (0.6): a 22 m tree', TREE_SC === 2.4 && d.tree.H > 20, `${d.tree.H} m`);
const far = party.debug.filter((p) => Math.hypot(hubs.find((q) => q.id === p.id).x - h.x, hubs.find((q) => q.id === p.id).z - h.z) > 600);
ok('plazas far away are not built', far.every((p) => !p.tree));
const away = Math.hypot(d.tree.x - h.x, d.tree.z - h.z);
ok('it stands clear of the fire and the benches', away > 13 && away < 19, `${away.toFixed(1)} m from the fire`);
const tr = party.nearestTree(d.tree.x + 2.2, d.tree.z, 2.8);
ok('you can walk up and chop it', !!tr && tr.xmas);
ok('it takes ten swings', tr.swings === XMAS_SWINGS && XMAS_SWINGS === 10);
ok('it is solid while it stands', party.colliders(h.x, h.z).some((s) => Math.hypot(s.x - tr.x, s.z - tr.z) < 0.01 && s.r >= 0.8));
// felled (actions.js: when it lies still, tree.down)
tr.pose(tr, 1.45, 1, 0);
ok('it falls over (lies along the ground)', Math.abs(new THREE.Euler().setFromQuaternion(tr.g.quaternion).z) > 1.3 || Math.abs(new THREE.Euler().setFromQuaternion(tr.g.quaternion).x) > 1.3);
tr.down(tr);
step(1.2);
const mid = tr.fade.find(([, k]) => k === 'aFade')[0].geometry.attributes.aFade.array[0];
ok('down: it fades away gradually, not all at once', mid > 0.1 && mid < 0.9, `fade ${mid.toFixed(2)} after 1.2 s`);
ok('and can no longer be chopped', !party.nearestTree(tr.x + 2, tr.z, 2.8));
step(2);
ok('then it is gone', tr.state === 'gone' && !tr.g.visible);
ok('and you can walk through where it stood', !party.colliders(h.x, h.z).some((s) => Math.hypot(s.x - tr.x, s.z - tr.z) < 0.01));
step(60);
ok('it stays gone a while', tr.state === 'gone');
step(25);
ok('then it grows back', tr.state === 'grow' && tr.g.visible, tr.state);
const sc = tr.g.scale.x;
ok('slowly: part way up, standing straight', sc > 0.1 && sc < 0.95 && Math.abs(tr.g.quaternion.w) > 0.999, `scale ${sc.toFixed(2)}`);
step(15);
ok('and stands again, dressed, to be chopped again', tr.state === 'up' && tr.g.scale.x === 1 && !!party.nearestTree(tr.x + 2, tr.z, 2.8));

/* ---------- the tree's dressing, and the party's pieces ---------- */
const big = tr.g, stars = [];
group.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.type === 'ExtrudeGeometry') stars.push(o); });
ok('one star on the plaza, on top of the big tree', stars.length === 1 && stars[0].parent === big && stars[0].position.y > tr.H, `${stars.length}`);
ok('white lights that sparkle, as well as the coloured garland', tr.sparkle && tr.sparkle.geometry.attributes.position.count >= 300 && tr.sparkle.userData.base.every((c) => c[0] === 1 && c[2] === 1));
ok('one tree only (no small firs)', group.children.filter((g) => g.isGroup && g.children.some((m) => m.isPoints)).length === 1);
ok('the tree wears the downloaded baubles and candy canes, and wreaths', /hang\(tr, balls,/.test(src('xmasParty.js')) && /hang\(tr, canes,/.test(src('xmasParty.js')) && /hang\(tr, \[\{ geo: wreath\(\)/.test(src('xmasParty.js')));
ok('no candy canes stuck in the ground any more', !/put\(g, 'canes'/.test(src('xmasParty.js')));
ok('the presents are solid', /pick: 'gift_extra'[^\n]*\n\s*S\.push\(\{ x, z, r: 1\.0/.test(src('xmasParty.js')) && /pick: 'gift_0'[^\n]*\n\s*S\.push/.test(src('xmasParty.js')));
ok('the street lights glow brighter, with a pool of light under each', /emissiveIntensity = 2\.2/.test(src('xmasParty.js')) && /P\.pools\.push\(pool\)/.test(src('xmasParty.js')));
const X = src('xmasParty.js');
ok('no soldiers, reindeer or old lamp posts now', !/nutcracker|reindeer|'lantern'/.test(X));
ok('presents under the tree, canes, the sleigh, street lights, gingerbread men, benches', ['gift_extra', "'canes'", "'sleigh'", "'light'", "'ginger'", "'bench'"].every((k) => X.includes(k)));
const PIECES = ['gifts', 'canes', 'balls', 'sleigh', 'bench', 'light', 'ginger'];
const sizes = PIECES.map((k) => { const f = new URL('../public/assets/models/xmas/' + k + '.glb', import.meta.url); return existsSync(f) ? statSync(f).size : -1; });
ok('every piece is in, and light (each well under 2 MB)', sizes.every((b) => b > 0 && b < 600e3), sizes.map((b) => Math.round(b / 1024) + 'k').join(' '));
ok('all together about a megabyte', sizes.reduce((a, b) => a + b, 0) < 1.5e6);
const LIC = readFileSync(new URL('../public/assets/LICENSES.md', import.meta.url), 'utf8');
ok('each is credited', PIECES.every((k) => LIC.includes('`' + k + '.glb`')) && /Saritasa/.test(LIC) && /unleasharun/.test(LIC) && /tkkjee/.test(LIC) && /WillowBoxArt/.test(LIC) && /Junagara/.test(LIC));

/* ---------- sitting on a bench ---------- */
const me = { x: h.x + 3, z: h.z, face: 0, vx: 1, vz: 0 };
const seat = { x: h.x + 2, z: h.z + 1, face: 1.2, y: BENCH.seat, bench: {} };
party.sit(seat, me);
ok('sat down: the stick goes quiet', party.seated && me.vx === 0);
let pose = null;
for (let i = 0; i < 30; i++) pose = party.seatPose(1 / 30, me);
ok('a step to the seat, turned to the bench\'s front', Math.hypot(me.x - seat.x, me.z - seat.z) < 0.01 && Math.abs(me.face - 1.2) < 0.01);
ok('hips on the seat', pose && Math.abs(pose.drop - (BENCH.seat + 0.06 - 0.93)) < 0.03 && pose.kneeL > 1.2, pose && pose.drop.toFixed(2));
party.stand();
ok('and up again', !party.seated && party.seatPose(0.1, me) === null);
ok('the bench\'s seat is at its model\'s seat height', BENCH.seat > 0.45 && BENCH.seat < 0.6 && BENCH.spots.length === 2);
ok('the button offers to sit, the stick stands you up', /mode = 'sitBench'; label = tt\('Sit on the bench'\)/.test(M) && /seasons\.party\.sit\(nearSeat, P\)/.test(M) && /seasons\.party\.seated && inp\.mag > 0\.35\) \{ seasons\.party\.stand\(\)/.test(M) && /'Sit on the bench': '벤치에 앉기'/.test(src('i18n/ko.js')));

/* ---------- actions.js: the Christmas tree takes its own swing count, and goes down to fade (not hidden) ---------- */
const A = src('actions.js');
ok('chopping counts the tree\'s own swings', /tree\.swings \|\| chopSwings\(\)/.test(A));
ok('and lays a Christmas tree down to fade', /tree\.xmas\)[\s\S]{0,200}tree\.down\(tree\)/.test(A));
ok('the plaza tree is offered to chop', /seasons\.party\.nearestTree\(P\.x, P\.z, 2\.8\)/.test(M));
ok('and is solid to walk into', /seasons\.party\.colliders\(P\.x, P\.z\)/.test(M));

/* ---------- the plaza's fire ---------- */
ok('the button offers to sit at the plaza fire', /nearFire\.hub\) \{ mode = 'sitFire'; label = tt\('Sit by the fire'\)/.test(M) && /mode === 'sitFire'\) \{ emotes\.stop\(\); actions\.startCamp\(\); \}/.test(M));
ok('the plaza fire never goes out (lit for ever, not yours to douse)', /hub: true, mine: false, ownerName: tt\('Everyone'\), litUntil: serverNow\(\) \+ 1e12/.test(M));

/* ---------- the snow ---------- */
const KST = (hh, mm = 0) => Date.UTC(2026, 11, 14, hh - 9, mm);
ok('it snows in the morning and at night (KST)', snowfallAt(KST(9)) === 1 && snowfallAt(KST(22)) === 1 && snowfallAt(KST(3)) === 1);
ok('and stops for the afternoon', snowfallAt(KST(14)) === 0 && snowfallAt(KST(16, 30)) === 0);
ok('easing off and coming back, not at a stroke', snowfallAt(KST(13)) > 0.05 && snowfallAt(KST(13)) < 0.95 && snowfallAt(KST(17)) > 0.05 && snowfallAt(KST(17)) < 0.95);
let hours = 0;
for (let m = 0; m < 24 * 60; m++) hours += snowfallAt(KST(0, m)) / 60;
ok('twenty hours of snow a day', Math.abs(hours - 20) < 0.3, `${hours.toFixed(2)} h`);
ok('over the plaza: all of it', plazaNear(h.x + 30, h.z) === 1 && plazaNear(h.x, h.z + SNOW_IN - 1) === 1);
ok('out past it: none', plazaNear(h.x + SNOW_OUT + 5, h.z) === 0 || hubs.some((q) => q !== h && Math.hypot(q.x - h.x - SNOW_OUT - 5, q.z - h.z) < SNOW_OUT), `${plazaNear(h.x + SNOW_OUT + 5, h.z)}`);
ok('and none in the wilds', plazaSnowAt(h.x + 400, h.z + 400, KST(9)) === 0 && plazaSnowAt(h.x, h.z, KST(9)) === 1);
ok('the falling snow follows that (not the whole snowy ground)', /plazaSnowAt\(px, pz, Date\.now\(\)\)/.test(src('seasons.js')));

/* ---------- the grapple, for the others ---------- */
const NEW_RE = src('net.js').match(/export const MD_RE = (\/.*\/);/)[1];
const re = eval(NEW_RE);
const OLD_RE = /^(?:r:(?:scooter|buggy|hover)|b:(?:raft|rowboat|motor):[0-9](?::p:[A-Za-z0-9_-]{1,64})?|g)$/; // what 1.1.1 and before accept
for (const [st, a] of [['winding', { x: 1234.56, y: 17.04, z: -987.65 }], ['flying', { x: -0.04, y: 3, z: 0 }], ['hooked', { x: 3200.2, y: -2.5, z: 15 }]]) {
  const md = grappleMd(st, a), back = parseGrappleMd(md);
  ok(`${st}: sent as ${md}`, re.test(md) && back && back.k === (st === 'hooked' ? 'k' : 't') && Math.abs(back.x - a.x) <= 0.05 && Math.abs(back.y - a.y) <= 0.05 && Math.abs(back.z - a.z) <= 0.05);
  ok('  an old app takes it as nothing (no ride, no crash)', !OLD_RE.test(md));
}
ok('nothing sent while idle', grappleMd('idle', { x: 1, y: 2, z: 3 }) === '' && grappleMd('hooked', null) === '');
ok('the old md values still pass', ['r:buggy', 'b:raft:1', 'b:motor:0:p:abc', 'g'].every((m) => re.test(m)));
ok('junk does not', ['h:x:1:2:3', 'h:k:1:2', 'h:k:1e9:2:3', 'h:k:1:2:3;', 'h:t:1.25:2:3'].every((m) => !re.test(m)));
ok('a grapple is not a ride to bump into', /o\.md\[0\] !== 'h'/.test(src('net.js')));

// the ghost: the throw then the hang on their body, the line drawn from their fists, the sounds where they are
const played = [], sounds = [];
const char = { play(n, o) { played.push(n); }, point(name, l, out) { return out.set(10, 2.5, 10); }, get clipDone() { return false; } };
const scene = new THREE.Scene();
const g = createGrapple({ scene, P: { x: 0, y: 0, z: 0 }, world: {}, fx: null, sfx: { play: (n, o) => sounds.push([n, o && o.at]) } });
const before = scene.children.length;
const peerP = { x: 10, y: 1, z: 10, face: 0 };
let gh = g.ghost(grappleMd('winding', { x: 10, y: 9, z: 22 }), () => char);
ok('their throw plays on their body', played[0] === 'grThrow');
for (let i = 0; i < 6; i++) { gh.place({ x: 10, y: 1, z: 10, f: 0, v: 0 }, 1 / 30, peerP); gh.after(); }
ok('the hook leaves with the cast sound, where they are', sounds.some(([n, at]) => n === 'fishCast' && at && at.x === 10));
ok('and its line is drawn', scene.children.slice(before).some((o) => o.visible));
gh.dispose();
gh = g.ghost(grappleMd('hooked', { x: 10, y: 9, z: 22 }), () => char);
ok('it bites (the sound at the tree)', sounds.some(([n, at]) => n === 'chop' && at && at.z === 22));
ok('and they hang from it', played.at(-1) === 'grHang');
gh.place({ x: 10, y: 3, z: 12, f: 0, v: 4 }, 1 / 30, peerP); gh.after();
ok('their chest turns to the rope', typeof peerP.ropeYaw === 'number');
const n = scene.children.length;
gh.dispose();
ok('let go: hands open, line put away', played.at(-1) === 'grLetGo' && scene.children.length < n && peerP.ropeYaw === undefined);
ok('main.js sends it and draws others\' with it', /: grapple\.md,/.test(M) && /k === 'h' \? grapple\.ghost\(md, char\)/.test(M));

/* ---------- the leather's name no longer the Hide button's ---------- */
const inv = src('inventory.js'), ko = src('i18n/ko.js');
ok('the leather is called "Leather hide"', /ITEMS\.hide = \{ name: 'Leather hide'/.test(inv) && /'Leather hide': '가죽'/.test(ko) && /'Hide': '숨기기'/.test(ko));

console.log(failed ? `\n${failed} failed` : '\nall passed');
setTimeout(() => process.exit(failed ? 1 : 0), 50);
