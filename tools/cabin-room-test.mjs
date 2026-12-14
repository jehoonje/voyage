// In a house's room (cabin.js): its walls are walls — walking, running or jumping into any of them, or into a
// corner, you stay on the floor where you are, never falling through and being put back by the door — and the room
// is one place: someone else in the same house is drawn in there with you (net.js asks cabin.roomPos).
//   node tools/cabin-room-test.mjs
import * as THREE from 'three';
// (a page to draw on, enough for the room to be built off-screen: canvases that take any drawing)
const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop() {} }) : k === 'getImageData' || k === 'createImageData' ? () => ({ data: new Uint8ClampedArray(4 * 256 * 256) }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx }), getElementById: () => null };
const { createCabin, ROOM, FLOOR, DOOR_IN } = await import('../src/cabin.js');
const { createPhysics } = await import('../src/physics.js');

let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

const progress = { state: { cabinHint: 1 }, touch() {}, toast() {} };
const P = { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, pace: 1 };
const cabin = createCabin({ group: new THREE.Group(), P, progress });
const rec = { kind: 'house', x: 37, z: -12, y: 3, face: 0.7, tier: 2, stage: 5, shape: '0', own: true, name: 'Me' };
const phys = createPhysics({ solidsNear(x, z, out) { out.length = 0; } }, { colliders: () => [] });
phys.setIndoors(() => (cabin.placed ? cabin.colliders(cabin.inside, []) : null));
const DT = 1 / 60;
const local = () => { const c = Math.cos(rec.face), s = Math.sin(rec.face), dx = P.x - rec.x, dz = P.z - rec.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; };
const world = (lx, lz) => { const c = Math.cos(rec.face), s = Math.sin(rec.face); return { x: rec.x + lx * c + lz * s, z: rec.z - lx * s + lz * c }; };
const frame = (wx, wz, run = false, t = 0) => { cabin.update(DT, t, [rec]); phys.step(P, DT, wx, wz, run); cabin.keep(); };

P.x = world(DOOR_IN.x, 4).x; P.z = world(DOOR_IN.x, 4).z;
ok('through the door', cabin.enter(rec));
for (let i = 0; i < 40; i++) frame(0, 0);
const floor = rec.y + 60 + FLOOR;
ok('in the room, on its floor', cabin.placed && Math.abs(P.y - floor) < 0.05, `y ${P.y.toFixed(2)} / ${floor.toFixed(2)}`);

/* every wall and every corner, from the middle, walking, running and jumping */
const targets = { back: [1.25, ROOM.z0 - 3], front: [1.25, ROOM.z1 + 3], left: [ROOM.x0 - 3, 0], right: [ROOM.x1 + 3, 0], 'front left': [ROOM.x0 - 3, ROOM.z1 + 3], 'front right': [ROOM.x1 + 3, ROOM.z1 + 3], 'back left': [ROOM.x0 - 3, ROOM.z0 - 3], 'back right': [ROOM.x1 + 3, ROOM.z0 - 3], 'by the door': [DOOR_IN.x, ROOM.z1 + 3] };
for (const how of ['walk', 'run', 'jump']) {
  for (const [name, [tx, tz]] of Object.entries(targets)) {
    const m = world(1.25, 0); P.x = m.x; P.z = m.z; P.y = floor; P.vx = P.vz = P.vy = 0; P.grounded = true;
    let low = Infinity, out = false, reset = false, lastD = Infinity;
    for (let i = 0; i < 60 * 6; i++) {
      const l = local(), g = world(tx, tz), dx = g.x - P.x, dz = g.z - P.z, d = Math.hypot(dx, dz) || 1;
      if (how === 'jump' && P.grounded && i % 50 === 0) { P.vy = 6; P.grounded = false; }
      frame(dx / d, dz / d, how !== 'walk', i * DT);
      const k = local();
      low = Math.min(low, P.y);
      if (k.x < ROOM.x0 + 0.3 || k.x > ROOM.x1 - 0.3 || k.z < ROOM.z0 + 0.3 || k.z > ROOM.z1 - 0.3) out = true;
      if (Math.hypot(k.x - DOOR_IN.x, k.z - DOOR_IN.z) < 0.05 && lastD > 1) reset = true;
      lastD = Math.hypot(k.x - DOOR_IN.x, k.z - DOOR_IN.z);
      void l;
    }
    const k = local();
    ok(`${how} into the ${name} wall: held there, on the floor`, cabin.placed && !out && !reset && low > floor - 0.05 && Math.abs(P.y - floor) < 0.05, `at (${k.x.toFixed(2)}, ${k.z.toFixed(2)}), lowest ${(low - floor).toFixed(2)} m`);
  }
}

/* one room, together */
const netMe = cabin.netPos();
ok('the others are told where in the room you are', netMe && Array.isArray(netMe.rm) && Math.abs(netMe.rm[0] - local().x) < 0.01 && Math.abs(netMe.rm[1] - local().z) < 0.01);
ok('…and see you in the cabin itself from outside', netMe && Math.abs(netMe.y - (P.y - 60)) < 1e-6 && Math.hypot(netMe.x - rec.x, netMe.z - rec.z) < 4);
const friend = { lx: -1.9, lz: 1.6 }, seen = cabin.roomPos(netMe.x, netMe.z, friend.lx, friend.lz), fw = world(friend.lx, friend.lz);
ok('a friend in the same house is drawn in the room with you, where they stand', seen && Math.hypot(seen.x - fw.x, seen.z - fw.z) < 1e-6 && seen.up === 60);
ok('someone in another house is not', cabin.roomPos(rec.x + 30, rec.z, friend.lx, friend.lz) === null);
cabin.leave();
for (let i = 0; i < 40; i++) frame(0, 0);
ok('out of the house: nobody is drawn in a room', !cabin.placed && cabin.roomPos(netMe.x, netMe.z, friend.lx, friend.lz) === null && cabin.netPos() === null);

console.log(bad ? `\n${bad} of ${n} checks failed` : `\nall ${n} checks passed`);
process.exit(bad ? 1 : 0);
