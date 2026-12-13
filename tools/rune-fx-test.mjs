// Headless checks for the altar's great light (src/runeFx.js): every draft plays from start to end and then
// tidies itself away; the third rune plays it whole with the camera standing back, the first two smaller and
// without moving the camera; walking off gives the camera back; and the ruins call it as each rune lights.
//
//   node tools/rune-fx-test.mjs
import * as THREE from 'three';
import { createRuneFx, pickRuneFx, RUNE_FX_KINDS } from '../src/runeFx.js';
import { createRuins, sitesNear } from '../src/ruins.js';
import { sample } from '../src/world.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

ok('the address holds one, or leaves it to chance', pickRuneFx('?runefx=2') === 2 && pickRuneFx('?runefx=3&runedemo') === 3 && pickRuneFx('') === 0 && pickRuneFx('?runefx=9') === 0);

const veil = { style: { opacity: '0', background: '' } };
const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 320);
camera.position.set(10, 8, 10);
for (let v = 1; v <= RUNE_FX_KINDS; v++) {
  const scene = new THREE.Scene();
  const fx = createRuneFx({ scene, camera, variant: v, ground: () => 0, pxHeight: () => 900, veil });
  ok(`draft ${v}: nothing is built before it first plays`, scene.children.length === 1 && scene.children[0].children.length === 0);
  fx.play(0, 1, 0, 1, { from: { x: 5, z: 0 } });
  let t = 0, peakW = 0, peakVeil = 0, calls = 0, bad = false;
  while (fx.active && t < 20) {
    fx.update(1 / 60); t += 1 / 60;
    peakW = Math.max(peakW, fx.cine.w);
    peakVeil = Math.max(peakVeil, +veil.style.opacity);
    let n = 0;
    scene.traverse((o) => { if (o.visible && (o.isMesh || o.isPoints)) n++; });
    calls = Math.max(calls, n);
    if (!isFinite(fx.cine.pos.x) || !isFinite(fx.cine.look.y)) bad = true;
  }
  ok(`draft ${v}: plays to its end and goes away`, !fx.active && t > 4 && t < 10 && !scene.children[0].visible, `${t.toFixed(1)} s`);
  ok(`draft ${v}: the whole one moves the camera back to watch`, peakW > 0.99 && fx.cine.w === 0 && !bad, `peak ${peakW.toFixed(2)}`);
  ok(`draft ${v}: the camera stands on the player's side, looking up`, fx.cine.pos.x > 15 && fx.cine.look.y > 8, `cam ${fx.cine.pos.x.toFixed(1)}, look ${fx.cine.look.y.toFixed(1)}`);
  ok(`draft ${v}: the screen flashes, and the flash clears`, peakVeil > 0.3 && veil.style.opacity === '0', `peak ${peakVeil.toFixed(2)}`);
  ok(`draft ${v}: at most nine things drawn at once`, calls <= 9, `${calls}`);

  // the first rune: smaller, shorter, and the camera stays with you
  fx.play(0, 1, 0, 1 / 3, { from: { x: 5, z: 0 } });
  let t1 = 0, w1 = 0;
  while (fx.active && t1 < 20) { fx.update(1 / 60); t1 += 1 / 60; w1 = Math.max(w1, fx.cine.w); }
  ok(`draft ${v}: the first rune's is shorter and leaves the camera alone`, t1 < t && w1 === 0, `${t1.toFixed(1)} s`);

  // walking off mid-way gives the camera back
  fx.play(0, 1, 0, 1, { from: { x: 5, z: 0 } });
  for (let i = 0; i < 90; i++) fx.update(1 / 60);
  const before = fx.cine.w;
  fx.release();
  for (let i = 0; i < 40; i++) fx.update(1 / 60);
  ok(`draft ${v}: walking off gives the camera back`, before > 0.9 && fx.cine.w < 0.01 && fx.active, `${before.toFixed(2)} → ${fx.cine.w.toFixed(2)}`);
}

/* ---------- left to chance: a different one each time, and only the one playing shows ---------- */
{
  const scene = new THREE.Scene();
  const fx = createRuneFx({ scene, camera, ground: () => 0, pxHeight: () => 900, veil });
  const seen = [];
  let onlyOne = true;
  for (let i = 0; i < 12; i++) {
    fx.play(0, 1, 0, i % 3 === 2 ? 1 : 0.5, { from: { x: 5, z: 0 } });
    seen.push(fx.playing);
    for (let k = 0; k < 30; k++) fx.update(1 / 60);
    const shown = scene.children[0].children.filter((g) => g.visible).length;
    if (shown !== 1) onlyOne = false;
  }
  ok('at random, all three come up', new Set(seen).size === 3, seen.join(''));
  ok('at random, never the same one twice running', seen.every((k, i) => i === 0 || k !== seen[i - 1]));
  ok('a new one cuts off the one still playing', onlyOne);
  while (fx.active) fx.update(1 / 60);
  ok('and when it ends, nothing is left showing', !scene.children[0].visible && fx.cine.w === 0);
}

/* ---------- the ruins call it as each rune lights ---------- */
{
  let found = null;
  for (let i = 0; i < 6000 && !found; i++) {
    const a = Math.random() * 6.283, r = 150 + Math.random() * 5000;
    found = sitesNear(Math.cos(a) * r, Math.sin(a) * r, 1)[0] || null;
  }
  const progress = { state: { lvl: 6 }, addItem() { return true; }, gain() {}, toast() {}, findRuin() { return true; } };
  const P = { x: found.x, y: sample(found.x, found.z).h, z: found.z, vx: 0, vz: 0, face: 0 };
  const lit = [];
  const ruins = createRuins({ scene: new THREE.Scene(), world: { hideTreesNear() {} }, P, progress, fx: { sparkle() {} }, onLit: (r, step, n) => lit.push([r.key, step, n, r.altarY]) });
  ruins.update(1 / 60);
  const ruin = ruins.list.find((r) => r.key === found.key);
  for (let i = 0; i < 3; i++) {
    const w = ruin.runes[i].getWorldPosition(new THREE.Vector3());
    ruins.use({ ruin, i, x: w.x, z: w.z, y: w.y, name: '' });
    for (let k = 0; k < 70; k++) ruins.update(1 / 60);
  }
  for (let k = 0; k < 1200; k++) ruins.update(1 / 60); // twenty seconds by the open altar
  ok('an open altar never calls it again', lit.length === 3 && ruins.nearest(ruin.runes[2].getWorldPosition(new THREE.Vector3()).x, ruin.runes[2].getWorldPosition(new THREE.Vector3()).z, 3) === null);
  ok('each rune that lights calls the great light, the third at full', lit.length === 3 && lit.map((l) => l[1]).join() === '1,2,3' && lit.every((l) => l[2] === 3 && l[0] === found.key && isFinite(l[3])), JSON.stringify(lit.map((l) => l[1])));
}

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
