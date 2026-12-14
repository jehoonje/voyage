// The house's room, furnished from above (cabin.js decor, the Interior mode): in and out, the view (round, near and
// far, slid about; the roof and the walls on the camera's side stand aside), a piece picked and dragged where a finger
// takes it (what stands on it goes along; not through a wall or into another piece), turned, copied, put away, a piece
// added from the list, undo and redo, a kept set brought back, and the room's layout saved once things settle.
// Also the room itself: 8.1 × 6.4 m now, and a room furnished in 1.1's bigger hall drawn in to fit it.
//   node tools/cabin-interior-test.mjs
import * as THREE from 'three';
// (a page to draw on, enough for the room to be built off-screen: canvases that take any drawing)
const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop() {} }) : k === 'getImageData' || k === 'createImageData' ? () => ({ data: new Uint8ClampedArray(4 * 256 * 256) }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx }), getElementById: () => null };
const { createCabin, ROOM, CODE, FLOOR, DOOR_IN, BY_KEY, MAX_ITEMS, encodeLayout, decodeLayout, snapItem, canPlace, toWall } = await import('../src/cabin.js');

let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const S = (key, x, z, r = 0) => snapItem({ key, x, z, r });

/* ---------- the room's size, and an older hall's room drawn in ---------- */
ok('the room is 8.1 × 6.4 m (a quarter of 1.1’s hall)', Math.abs(ROOM.x1 - ROOM.x0 - 8.1) < 1e-9 && Math.abs(ROOM.z1 - ROOM.z0 - 6.4) < 1e-9 && Math.abs((CODE.x1 - CODE.x0) * (CODE.z1 - CODE.z0) / ((ROOM.x1 - ROOM.x0) * (ROOM.z1 - ROOM.z0)) - 4) < 0.01);
ok('in the middle of the hall the code measures in (so an older app draws each piece where it stands, mid-hall)', Math.abs((ROOM.x0 + ROOM.x1) - (CODE.x0 + CODE.x1)) < 1e-9 && Math.abs((ROOM.z0 + ROOM.z1) - (CODE.z0 + CODE.z1)) < 1e-9);
{
  const hall = [S('bed', 3.9, -5.85), S('diningTable', 1.25, -0.4), S('chair', -0.05, -0.4, Math.PI / 2), S('stove', -5.1, 2.4, 0.6), S('armchair', 7.8, 4.2, -Math.PI / 2),
    snapItem({ key: 'shelves', ...toWall(BY_KEY.shelves, -6.8, -2) }), snapItem({ key: 'clock', ...toWall(BY_KEY.clock, 2.7, -6.3) }), S('pot', 8.5, -5.5), S('crate', -6.0, -5.6), S('rugRound', 1.25, -0.4)];
  const back = decodeLayout(encodeLayout(hall));
  const inside = back.every((it) => { // (its footprint, turned)
    const c = BY_KEY[it.key], co = Math.abs(Math.cos(it.r)), si = Math.abs(Math.sin(it.r)), hx = (co * c.w + si * c.d) / 2, hz = (si * c.w + co * c.d) / 2;
    return it.x - hx > ROOM.x0 - 0.02 && it.x + hx < ROOM.x1 + 0.02 && it.z - hz > ROOM.z0 - 0.02 && it.z + hz < ROOM.z1 + 0.02;
  });
  const placeable = back.every((it, i) => canPlace(back.filter((_, j) => j !== i), it).ok || BY_KEY[it.key].place === 'small');
  ok('a room furnished in the hall: drawn in to fit this room, every piece inside it', back.length >= 8 && inside, `${back.length} of ${hall.length} pieces`);
  ok('  each where it may stand (none in another, none in a wall)', placeable);
  ok('  the same code comes out the same every time (everyone sees the same room)', encodeLayout(decodeLayout(encodeLayout(hall))) === encodeLayout(back));
  const here = [S('bed', 3.5, -2.6), S('chair', 0, 0)];
  ok('a room laid out here reads back just as it was', JSON.stringify(decodeLayout(encodeLayout(here))) === JSON.stringify(here));
}

/* ---------- into the Interior mode ---------- */
const progress = { state: { cabinHint: 1 }, touch() {}, toast() {} };
const P = { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, face: 0, grounded: true };
let saves = 0;
const group = new THREE.Group();
const cabin = createCabin({ group, P, progress, save: () => { saves++; } });
const rec = { kind: 'house', x: 37, z: -12, y: 3, face: 0.7, tier: 2, stage: 5, shape: encodeLayout([S('diningTable', 1.0, -0.6), S('chair', 2.4, -0.6, -Math.PI / 2)]), own: true, name: 'Me' };
const world = (lx, lz) => { const c = Math.cos(rec.face), s = Math.sin(rec.face); return { x: rec.x + lx * c + lz * s, z: rec.z - lx * s + lz * c }; };
P.x = world(DOOR_IN.x, 4).x; P.z = world(DOOR_IN.x, 4).z;
cabin.enter(rec);
const frame = (dt = 1 / 60) => cabin.update(dt, 0, [rec]);
for (let i = 0; i < 40; i++) frame();
const D = cabin.decor;
ok('in your own room: the Interior mode may open', cabin.placed && D.can && !D.on);
ok('it opens', D.begin() && D.on);
frame();
const room = group.children.find((g) => g.name === 'cabinRoom');
const parts = (p) => room.children.filter((m) => m.userData.part === p);
ok('from above: the roof stands aside', parts('roof').length > 0 && parts('roof').every((m) => !m.visible));
ok('and the wall nearest the camera (the front, at first); the far walls stay', parts('front').every((m) => !m.visible) && parts('back').every((m) => m.visible) && parts('floor').every((m) => m.visible));
D.orbit(-Math.PI / 2 / 0.008, 0); frame(); // a quarter turn round: the camera over the right wall now
ok('turning the view round: the wall on its new side stands aside instead', parts('right').every((m) => !m.visible) && parts('front').every((m) => m.visible), `yaw ${D.cam.yaw.toFixed(2)}`);
D.orbit(Math.PI / 2 / 0.008, 0);
D.orbit(0, 1e4); ok('looking down: no further than straight down', D.cam.pitch <= 1.5 + 1e-9);
D.orbit(0, -1e4); ok('nor lower than a low look across the room', D.cam.pitch >= 0.55 - 1e-9);
D.orbit(0, (1.1 - D.cam.pitch) / 0.006);
const d0 = D.cam.dist; D.zoom(0.5); ok('pinching in: nearer', D.cam.dist < d0); D.zoom(100); ok('out: no further than the whole room needs', D.cam.dist <= 30 + 1e-9);
D.zoom(9.2 / D.cam.dist);
const t0 = D.cam; D.pan(200, 0, 800); ok('sliding the view: it moves over the floor', Math.hypot(D.cam.tx - t0.tx, D.cam.tz - t0.tz) > 0.5);
D.pan(1e5, 1e5, 800); ok('and stays over the room', D.cam.tx >= ROOM.x0 && D.cam.tx <= ROOM.x1 && D.cam.tz >= ROOM.z0 && D.cam.tz <= ROOM.z1);
D.pan(-1e5, -1e5, 800); { const c = D.cam; D.pan(0, 0); Object.assign(c, {}); }
// back over the middle, the view where it starts
while (D.cam.tx < (ROOM.x0 + ROOM.x1) / 2 - 0.05 || D.cam.tz < 0.1) D.pan(-20, 20, 800);

/* ---------- a finger on a piece ---------- */
const camera = new THREE.PerspectiveCamera(50, 390 / 844, 0.05, 200);
const eye = new THREE.Vector3(), at = new THREE.Vector3();
const look = () => { D.view(eye, at); camera.position.copy(eye); camera.lookAt(at); camera.updateMatrixWorld(); camera.updateProjectionMatrix(); };
const ray = new THREE.Raycaster();
/** a ray from the camera through a point of the room (house frame, y over the floor's frame) */
const rayTo = (lx, ly, lz) => { look(); room.updateMatrixWorld(); const p = new THREE.Vector3(lx, ly, lz).applyMatrix4(room.matrixWorld); ray.set(eye, p.sub(eye).normalize()); return ray; };
const L = () => decodeLayout(rec.shape);
const table = L()[0];
ok('a finger on the table picks the table', D.pick(rayTo(table.x, FLOOR + 0.76, table.z)) === 0);
ok('on the bare floor: nothing', D.pick(rayTo(-2.2, FLOOR, 2.6)) === -1);
// a lamp onto the table first (it will ride along)
ok('a piece from the list: set down in view, picked', D.add('oilLantern') && D.sel && D.sel.key === 'oilLantern');
{
  const lamp = L()[D.sel.i];
  D.dragStart(D.sel.i, rayTo(lamp.x, FLOOR, lamp.z));
  D.dragMove(rayTo(table.x + 0.3, FLOOR, table.z));
  D.dragEnd(true);
  const l2 = L().find((o) => o.key === 'oilLantern');
  ok('dragged over the table: up onto it', Math.hypot(l2.x - table.x - 0.3, l2.z - table.z) < 0.08 && cabin.decor.sel.key === 'oilLantern');
}
{ // the table dragged across the room: the lamp goes with it
  const i = L().findIndex((o) => o.key === 'diningTable'), t = L()[i], lamp0 = L().find((o) => o.key === 'oilLantern');
  D.dragStart(i, rayTo(t.x, FLOOR, t.z));
  D.dragMove(rayTo(t.x - 1.0, FLOOR, t.z + 1.2));
  ok('mid-drag nothing is written yet', L()[i].x === t.x);
  D.dragEnd(true);
  const t2 = L()[i], lamp2 = L().find((o) => o.key === 'oilLantern');
  ok('the table dragged to where the finger went', Math.hypot(t2.x - (t.x - 1.0), t2.z - (t.z + 1.2)) < 0.08, `(${t2.x.toFixed(2)}, ${t2.z.toFixed(2)})`);
  ok('and the lamp on it went along, still on it', Math.hypot(lamp2.x - lamp0.x + 1.0, lamp2.z - lamp0.z - 1.2) < 0.1);
}
{ // into the chair: no (it goes back)
  const i = L().findIndex((o) => o.key === 'diningTable'), t = L()[i], ch = L().find((o) => o.key === 'chair');
  D.dragStart(i, rayTo(t.x, FLOOR, t.z)); D.dragMove(rayTo(ch.x, FLOOR, ch.z));
  ok('dragged onto the chair: marked as not here', cabin.decor.dragging);
  D.dragEnd(true);
  ok('let go there: back where it was', L()[i].x === t.x && L()[i].z === t.z);
}
{ // through the wall: it stops at the wall
  const i = L().findIndex((o) => o.key === 'chair'), c = L()[i];
  D.dragStart(i, rayTo(c.x, FLOOR, c.z)); D.dragMove(rayTo(ROOM.x1 + 3, FLOOR, c.z)); D.dragEnd(true);
  const c2 = L()[i];
  ok('dragged out past the wall: it stops at the wall, inside', c2.x > c.x + 1 && c2.x + BY_KEY.chair.d / 2 < ROOM.x1 + 0.02, `x ${c2.x.toFixed(2)}`);
}
{ // a picture: along the walls only
  ok('a picture from the list: on a wall', D.add('painting'));
  const i = D.sel.i, p = L()[i];
  D.dragStart(i, rayTo(p.x, FLOOR, p.z)); D.dragMove(rayTo(ROOM.x0 + 0.6, FLOOR, -1.6)); D.dragEnd(true);
  const p2 = L()[i];
  ok('dragged toward the left wall: onto it, facing in', Math.abs(p2.x - (ROOM.x0 + BY_KEY.painting.d / 2 + 0.07)) < 0.05 && Math.abs(p2.r - Math.PI / 2) < 1e-6, `(${p2.x.toFixed(2)}, ${p2.z.toFixed(2)})`);
  ok('a picture does not turn (it hangs flat)', !D.turn(1));
}
{ // turn, copy, put away
  D.select(L().findIndex((o) => o.key === 'chair'));
  const r0 = L()[D.sel.i].r;
  ok('turned: a quarter of a half turn', D.turn(1) && Math.abs(((L()[D.sel.i].r - r0 + Math.PI * 4) % (Math.PI * 2)) - Math.PI / 4) < 1e-6);
  const n0 = L().length;
  ok('copied: another beside it, picked', D.copy() && L().length === n0 + 1 && D.sel.i === n0 && D.sel.key === 'chair');
  const badOnes = L().filter((it, i) => !canPlace(L(), it, i).ok).map((it, i) => `${it.key} ${canPlace(L(), it, L().indexOf(it)).why}`);
  ok('  in a free spot of its own', !badOnes.length, badOnes.join(', '));
  ok('put away', D.remove() && L().length === n0 && !D.sel);
}
{ // undo, redo
  const s0 = rec.shape;
  ok('undo: back a step', D.undo() && rec.shape !== s0);
  ok('redo: forward again', D.redo() && rec.shape === s0);
  let k = 0; while (D.undo()) k++;
  ok('undo all the way: the room as it was when the mode opened', decodeLayout(rec.shape).length === 2 && k >= 8, `${k} steps`);
  while (D.redo());
  ok('and redo all the way back', rec.shape === s0);
}
{ // the list's limits
  let k = 0; while (D.add('chandelier')) k++;
  ok('no more of a piece than it allows', k + L().filter((o) => o.key === 'chandelier').length - k <= BY_KEY.chandelier.max && D.roomFor('chandelier') === 'No more of these');
}
{ // a kept set, brought back
  const kept = rec.shape;
  ok('emptied', D.clear() && L().length === 0);
  ok('a kept set brought back: the room as it was kept', D.load(kept) && rec.shape === kept);
  ok('and that is one undo away too', D.undo() && L().length === 0 && D.redo());
}
{ // saving: once things settle, and on the way out
  for (let i = 0; i < 6; i++) frame(0.5); // (what the steps above left to send)
  saves = 0;
  D.select(L().findIndex((o) => o.key === 'chair'));
  ok('(a chair picked)', D.copy());
  frame(0.5); ok('just changed: not yet sent (more may follow)', saves === 0);
  for (let i = 0; i < 4; i++) frame(0.5);
  ok('a moment later: sent once', saves === 1);
  D.turn(1); D.end();
  ok('closing the mode sends what is left at once', saves === 2 && !D.on);
  ok('the roof and every wall back', room.children.filter((m) => m.userData.part).every((m) => m.visible));
}
ok('in someone else’s room: no Interior mode', (() => { rec.own = false; const r = !D.can && !D.begin(); rec.own = true; return r; })());
ok('room for MAX_ITEMS pieces in the code', MAX_ITEMS === 40);

console.log(bad ? `\n${bad} of ${n} checks FAILED` : `\nall ${n} checks passed`);
process.exit(bad ? 1 : 0);
