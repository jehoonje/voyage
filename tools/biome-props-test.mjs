// Headless check of the terrain props: one kind of thing grows on each terrain, you can walk up and
// use it, it gives what it promises, and it is not there again a moment later.
//
//   node tools/biome-props-test.mjs
import * as THREE from 'three';
import { createBiomeProps, KINDS } from '../src/biomeProps.js';
import { sample, biome } from '../src/world.js';

const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
let failed = 0;

const scene = new THREE.Scene();
const world = { nearestTree: () => null };
const toasts = [];
let xp = 0;
const items = {}, buffs = {};
const progress = {
  addItem(id, n) { items[id] = (items[id] || 0) + n; return true; },
  count: (id) => items[id] || 0,
  gain(n) { xp += n; },
  addBuff(k, v, s) { buffs[k] = { k: v, s }; },
  toast(k, t, x) { toasts.push([k, t, x]); },
};
const flashes = [], effects = [];
const fx = {
  sparkle: (x, y, z, n) => effects.push(['sparkle', n]),
  chips: (x, y, z, n) => effects.push(['chips', n]),
  smoke: () => effects.push(['smoke', 1]),
  steam: (x, y, z, n) => effects.push(['steam', n]),
  splash: (x, y, z, n) => effects.push(['splash', n]),
};

/* ---------- find one point on each terrain ---------- */
const WANT = ['beach', 'meadow', 'forest', 'jungle', 'desert', 'mountain', 'snow'];
const found = {};
for (let r = 60; r < 9000 && Object.keys(found).length < WANT.length; r += 60) {
  for (let a = 0; a < 6.283; a += 0.12) {
    const x = Math.cos(a) * r, z = Math.sin(a) * r, s = sample(x, z), b = biome(s);
    if (!found[b] && WANT.includes(b) && s.h > 1.5) found[b] = { x, z };
  }
}
ok('a point on every terrain', WANT.every((b) => found[b]), WANT.filter((b) => !found[b]).join(',') || 'all found');

/* ---------- per terrain: something grows there, and you can pick it ---------- */
const seen = new Set();
for (const b of WANT) {
  const at = found[b];
  if (!at) continue;
  const P = { x: at.x, y: 0, z: at.z, face: 0 };
  const props = createBiomeProps({ scene: new THREE.Scene(), world, P, progress, fx, onPickup: (t) => flashes.push(t) });
  props.update(1 / 60, 0); // first update builds the cells around the player
  const list = props.list;
  const mine = list.filter((p) => KINDS[p.kind].biomes.includes(b));
  ok(`${b}: something to find nearby`, mine.length > 0, `${list.length} props in all, ${mine.length} of its own`);
  for (const p of mine) seen.add(p.kind);
  if (!mine.length) continue;

  // walk up to one and use it
  const p = mine[0];
  const before = { xp, toasts: toasts.length, items: JSON.stringify(items), buffs: JSON.stringify(buffs) };
  P.x = p.x + 0.9; P.z = p.z; P.face = Math.atan2(p.x - P.x, p.z - P.z);
  ok(`${b}: it is in reach and in front`, props.nearest(P.x, P.z, 2.7, P.face) === p);
  ok(`${b}: using it starts the action`, props.use(p) === true && props.busy);
  let posed = 0;
  for (let t = 0; t < KINDS[p.kind].dur + 0.4; t += 1 / 60) if (props.update(1 / 60, t * 1000)) posed++;
  ok(`${b}: the hands are busy for a moment`, posed > 10 && !props.busy, `${posed} frames posed`);
  const gained = xp > before.xp || toasts.length > before.toasts.length || JSON.stringify(items) !== before.items || JSON.stringify(buffs) !== before.buffs;
  ok(`${b}: ${p.kind} gives something back`, gained, `xp ${before.xp}→${xp}, ${toasts.slice(before.toasts).map((t) => t[1]).join(' / ')}`);
  ok(`${b}: not there to take again at once`, props.use(p) === false && toasts[toasts.length - 1][1] !== '');
}

ok('most kinds turn up on some terrain', seen.size >= 8, [...seen].join(' '));

/* ---------- every kind can be found somewhere ---------- */
{
  const spots = {};
  for (let z = -9000; z <= 9000; z += 150) for (let x = -9000; x <= 9000; x += 150) {
    const s = sample(x, z), b = biome(s);
    if (!WANT.includes(b) || s.h < 1.5) continue;
    const list = spots[b] || (spots[b] = []);
    if (list.length < 40) list.push({ x, z });
  }
  const near = {};
  for (const b of WANT) for (const at of spots[b] || []) {
    const P = { x: at.x, y: 0, z: at.z, face: 0 };
    const props = createBiomeProps({ scene: new THREE.Scene(), world, P, progress, fx, onPickup: () => {} });
    props.update(1 / 60, 0);
    for (const p of props.list) if (KINDS[p.kind].biomes.includes(b)) near[p.kind] = (near[p.kind] || 0) + 1;
  }
  const missing = Object.keys(KINDS).filter((k) => !near[k]);
  ok('every kind is somewhere in the world', missing.length === 0, missing.length ? `missing: ${missing.join(', ')}` : Object.keys(near).map((k) => `${k}×${near[k]}`).join(' '));
}

/* ---------- nothing in the water, nothing floating ---------- */
{
  const P = { x: found.forest ? found.forest.x : 0, y: 0, z: found.forest ? found.forest.z : 0, face: 0 };
  const props = createBiomeProps({ scene: new THREE.Scene(), world, P, progress, fx, onPickup: () => {} });
  props.update(1 / 60, 0);
  const list = props.list;
  ok('nothing stands in the water', list.every((p) => sample(p.x, p.z).h > 0.5), `${list.length} props`);
  ok('nothing floats above the ground', list.every((p) => Math.abs(p.y - sample(p.x, p.z).h) < 0.2));
  ok('a place is not crowded', list.length > 0 && list.length < 40, `${list.length} within 110 m`);
  ok('each prop is one or two meshes', list.every((p) => p.root.children.length <= 3), `${Math.max(...list.map((p) => p.root.children.length))} at most`);
}

console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
