// The whorled meadow's own part in being there (휘감긴 초원: ../roll/side.js says what each land gives), and the way over: the lone tree in its basin
// at home (../leaTree.js) and the one tree in there. Call out beside it and it lights up and takes one to the other (answer.js). In there one comes to before the tree,
// looking in at the light; calling beside that one brings one back to the basin, as one stands to the tree. Neither is pointed out but by a few specks of light
// rising out of it (motes.js), and, once one has been, by the map.
import * as THREE from 'three';
import { basinTree } from '../greatMeadows.js';
import { nearestTree } from '../leaTree.js';
import { sfx } from '../sfx.js';
import { createRolledSide } from '../roll/side.js';
import * as LAND from './land.js';
import { bends } from './bend.js';
import { createWhorlWorld } from './index.js';
import { createWhorlMap } from './map.js';
import { createMotes } from './motes.js';
import { createAnswer } from './answer.js';

const { TREE, near, fromTree, crestAt } = LAND;
const WAKE = 260, SPECKS = 90, TELL = 15; // m from the basin's tree: the land in there is made ready; its specks are to be seen; one new to it is told a word
export const COME = Object.freeze({ u: -9, z: -90 }); // m from the tree in there one comes to: well before it and to one side: from there one sees all of it, and past it the whole length of the land
const GLOW = new THREE.Color(1.35, 1.05, 0.5);
const NAMES = { tree: 'The Lone Tree', mouth: 'Where the Grass Begins to Turn', ridge: 'The Winding Grass Ridge', hollow: 'The Combed Hollow', light: 'Toward the Round Light' };

/** the tree's voice: a soft chord, k how much of it */
function chord(k) {
  sfx.synth((ctx, out) => {
    const t = ctx.currentTime + 0.02, g = ctx.createGain(); g.gain.value = 0.9 * k; g.connect(out); const last = k < 0.6 ? 2.2 : 4;
    [196, 293.66, 392, 493.88, 587.33, 880].slice(k < 0.6 ? 2 : 0).forEach((f, i) => { const at = t + i * 0.13; for (const [m, a] of [[1, 1], [1.004, 0.5], [2, 0.12]]) { const o = ctx.createOscillator(), q = ctx.createGain(); o.type = 'sine'; o.frequency.value = f * m; q.gain.setValueAtTime(0, at); q.gain.linearRampToValueAtTime((0.3 * a) / (1 + i * 0.25), at + 0.35); q.gain.setTargetAtTime(0, at + 0.6, last / 4); o.connect(q).connect(g); o.start(at); o.stop(at + 0.6 + last * 1.4); } });
  });
}

/** where one comes to at home, for one who stands at (du, dz) from the tree in there, home being turned by `turn` to it. No nearer the trunk than one can stand */
export function homeBy(T, du, dz, turn) { const c = Math.cos(turn), s = Math.sin(turn), r = Math.hypot(du, dz) || 1, k = Math.max(1, 2.2 / r); return { x: T.x + (du * c + dz * s) * k, z: T.z + (dz * c - du * s) * k }; }

/** io: ../roll/side.js: { d, P, cam, cross(at), on, flash, world, base, prepare(ms), ready } */
function way(io) {
  const { d, P, cam, cross } = io; let motes = null, turn = 0, lit = 0, time = 0, hinted = false, field = 0;
  const answer = createAnswer({ sound: chord, cross() { if (io.flash.busy || (!io.on && !d.canCross())) return false; cross(); return true; } });
  const here = () => (io.on ? fromTree(P.x, P.z) : Math.hypot(P.x - at().x, P.z - at().z)), at = () => basinTree(field);
  function shine(k) { if (io.on) io.world.glow(k); else { const T = d.leaTree(); if (T && (k > 0 || lit > 0)) T.glow(k, GLOW); } lit = k; }
  return {
    answer, get turn() { return turn; },
    /** come in: before the tree, going in. How one stood is kept, to come out by */
    arrive(was, enter) {
      field = nearestTree(was.x, was.z); shine(0); const T = at(), e = was.yaw - Math.PI; turn = e; // (as if the tree and all had been turned so that one looks in)
      enter(); P.x = TREE.u + COME.u; P.z = TREE.z + COME.z; P.vx = P.vz = 0; P.face = 0; cam.yaw = Math.PI; cam.pitch = 0.08; cam.dist = Math.min(cam.dist, 10); io.world.tree.turn(field * 1.7 - e); answer.over();
      return { base: { x: was.x, z: was.z } };
    },
    /** back beside the basin's tree, as one stands to this one; from afar (the map's own way back), just before it */
    depart() {
      const b = io.base, T = basinTree(nearestTree(b.x, b.z)); let u = near(P.x - TREE.u), z = P.z - TREE.z, face = P.face + turn, yaw = cam.yaw + turn; shine(0); field = nearestTree(b.x, b.z);
      if (Math.hypot(u, z) > 28) { u = 0; z = -10; face = turn; yaw = turn + Math.PI; }
      const q = homeBy(T, u, z, turn); answer.over(); return { x: q.x, z: q.z, face, yaw, vx: 0, vz: 0 };
    },
    step() {}, gate: () => null, called() { answer.called(here()); }, heard(x, z) { const T = d.leaTree(); if (T && T.at.n >= 0) { field = T.at.n; answer.heard(Math.hypot(x - T.at.x, z - T.at.z), here()); } },
    tick(dt, busy) {
      time += dt; const flash = io.flash;
      if (!io.on) {
        const T = d.leaTree(), there = !!T && T.at.n >= 0 && T.meshes[0].visible; if (there) field = T.at.n; const r = there ? here() : 1e9;
        if (!there && !flash.busy) { if (lit > 0) shine(0); answer.quiet(); if (motes) motes.mesh.visible = false; return; }
        if (!io.ready && !flash.busy && !busy && r < WAKE) io.prepare(answer.taking ? 8 : 2);
        shine(answer.tick(dt, r, !busy && d.canCross(), flash.busy));
        if (r < SPECKS) { if (!motes) motes = createMotes(d.scene, GLOW); motes.update(time, 0.12 + 1.4 * lit, T.at.x, T.at.y, T.at.z, d.renderer.domElement.height, d.camera.fov); } else if (motes) motes.mesh.visible = false;
        if (!hinted && r < TELL && !busy && !flash.busy) { hinted = true; if (!d.progress.knows('ow:whorl')) d.toast(...WHORL.hint(d.tt)); }
      } else { if (motes) motes.mesh.visible = false; shine(answer.tick(dt, here(), !flash.busy, flash.busy)); }
    },
  };
}

const trees = (w, out) => { const T = w.tree.at; if (!out.length) out.push({ key: 'whorl', x: 0, z: 0, y: 0, top: 0, r: 0.75 }); const o = out[0]; o.x = T.x; o.z = T.z; o.y = T.y; o.top = T.y + 11.5; return out; }, foot = [0, 0, 0.75, 0];
export const WHORL = {
  id: 'whorl', known: 'ow:whorl', land: LAND, bends, first: { x: TREE.u + COME.u, z: TREE.z + COME.z }, names: NAMES, country: 'The Whorled Meadow',
  world: createWhorlWorld, map: createWhorlMap, make: way, hooks: trees,
  solids: (w) => { const T = w.tree.at; if (T.x !== T.x) return []; foot[0] = T.x; foot[1] = T.z; foot[3] = T.y; return foot; },
  bed: () => [['amb:grassfield', 0.55]],
  kindAt: (P) => (fromTree(P.x, P.z) < 34 ? 'tree' : P.z > 520 ? 'light' : P.z < 176 ? 'mouth' : crestAt(P.x, P.z) > 0.45 ? 'ridge' : 'hollow'),
  hint: (tt) => ['The Lone Tree', tt('It seems to be listening'), ''],
  told: (tt) => ['Hidden place', tt('The grass winds up and over'), tt('Call out beside the tree to go back')],
  edge: (tt) => ['The Whorled Meadow', tt('The grass winds on, but this is as far as one can go'), ''],
  back: ['Go back to the tree in the basin?', 'You will leave this place and arrive beside the tree.'],
};
export const createWhorlSide = (d) => createRolledSide(d, WHORL);

/** where ?whorl starts one: just come in, before the tree; ?whorl=u,z[,face[,pitch]] anywhere. home: by that field's basin tree */
export function whorlStart(text, x, z) {
  const T = basinTree(nearestTree(x, z)), base = { x: T.x, z: T.z - 9 }, [u, v, face, pitch] = String(text || '').split(',').map(Number);
  if (text && Number.isFinite(u) && Number.isFinite(v)) return { x: u, z: v, face: Number.isFinite(face) ? face : 0, pitch: Number.isFinite(pitch) ? pitch : 0.06, dist: 10, base };
  return { x: TREE.u + COME.u, z: TREE.z + COME.z, face: 0, pitch: 0.08, dist: 10, base };
}
