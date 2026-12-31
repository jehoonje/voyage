// The rolled autumn's own part in being there (말려 올라간 가을: side.js says what each land gives). One goes in by the hidden way at the end of the autumn walk
// (gate.js): in the white one is on the same avenue, as far along it and as far to its side, going the same way as quickly, and the land is all the way up ahead and
// behind already. The way out is on the road where one came in, and it leads out from either side; the map (map.js), nothing in the land or on the screen, shows the way to it.
import { createRollWorld } from './index.js';
import * as LAND from './land.js';
import { bends } from './bend.js';
import { byGate, fromGate, crosses, through, gate, inward, outward, sideIn, TURN, LIP } from './gate.js';
import { createGateView } from './gateView.js';
import { createRollMap } from './map.js';
import { createRolledSide } from './side.js';

const { drawn, near, ROAD, roadY, roadZ, offRoad, lakeAt } = LAND;
const WAKE = 260; // m from the way in: from here on it is made ready
const NAMES = { avenue: 'Where the Avenue Rises', ridge: 'The Winding Ridge', lake: 'Lake That Hangs Overhead', wood: 'The Wood Without a Sky', far: 'Toward the Blue Opening' };

/** io: side.js: { d, P, cam, cross(at), on, flash, world, base, prepare(ms), ready } */
function way(io) {
  const { d, P, cam, cross } = io, view = createGateView(); let was0 = null, px = P.x, pz = P.z, set = false;
  return {
    view, begin() { was0 = null; },
    /** come in: from where one was at home (was), and enter() changes the lands over */
    arrive(was, enter) {
      const q = byGate(was.x, was.z), f = fromGate(-6.5, 0), a = TURN(), sp = Math.hypot(was.vx, was.vz), h = Math.atan2(was.vx, was.vz);
      enter(); P.x = Math.max(q.on + LIP * 2, LIP + 0.1); P.z = ROAD - sideIn(q.side); P.face = inward(was.face); cam.yaw = was.yaw + a; P.vx = Math.sin(h + a) * sp; P.vz = Math.cos(h + a) * sp;
      return { base: { x: f.x, z: f.z }, moving: was.moving };
    },
    /** by the way out: just as far along the avenue, and as one was going, whichever side one came to it from. Otherwise: before it, looking down the avenue */
    depart() {
      const u = near(P.x), by = Math.abs(u) < 6 && Math.abs(P.z - ROAD) < 9, on_ = P.vx > 0 ? Math.max(u + LIP * 2, LIP + 0.1) : Math.min(u - LIP * 2, -LIP - 0.1);
      const a = TURN(), f = fromGate(by ? on_ : -6.5, by ? sideIn(ROAD - P.z) : 0), sp = by ? Math.hypot(P.vx, P.vz) : 0, h = Math.atan2(P.vx, P.vz);
      return { x: f.x, z: f.z, face: by ? outward(P.face) : gate().a, yaw: by ? cam.yaw - a : gate().a + Math.PI, vx: Math.sin(h - a) * sp, vz: Math.cos(h - a) * sp };
    },
    step() {
      if (!io.flash.busy && was0 !== null && Math.abs(P.x - was0) < 5) { const a = near(was0), b = near(P.x), s = P.z - roadZ(0), y = P.y - roadY(0); if (through(a, b, s, y) || through(-a, -b, s, y)) cross(); } // (from either side)
      was0 = P.x;
    },
    /** what of the way out one sees */
    gate: (eye) => view.inside(0.016, eye, io.flash.mode !== 'open'),
    /** once a frame, wherever one is; busy: something else has one, or one is on one's way in already */
    tick(dt, busy, eye) {
      if (!io.on) {
        const q = byGate(P.x, P.z), may = !busy && d.canCross(), flash = io.flash; if (!busy && q.d < WAKE && !io.ready && !flash.busy) io.prepare(2);
        if (q.d < 90 || flash.busy) { d.post.setGate(view.home(dt, eye, may || flash.held)); set = true; } else if (set) { d.post.setGate(null); set = false; }
        if (may && !flash.busy && view.k > 0.4 && crosses(px, pz, P.x, P.z, P.y)) cross(); // (only one who sees it can go through it)
      } else set = true;
      px = P.x; pz = P.z;
    },
  };
}

export const AUTUMN = {
  id: 'roll', known: 'ow:roll', land: LAND, bends, first: { x: 0, z: ROAD }, lake: lakeAt, names: NAMES, country: 'The Rolled Autumn',
  world: createRollWorld, map: createRollMap, make: way, solids: (w) => w.trees.solids, bed: () => [['amb:forest', 0.55]], again: (w) => w.trees.again(),
  kindAt: (P) => (offRoad(P.x, P.z) < 26 ? 'avenue' : P.z > 1560 || P.z < 420 ? 'far' : lakeAt(P.x, P.z) > -0.6 ? 'lake' : drawn(P.x, P.z) > 15 ? 'ridge' : 'wood'),
  told: (tt) => ['Hidden place', tt('The land curls up'), tt('The map shows the way out')],
  edge: (tt) => ['Autumn', tt('Only mist from here on'), tt('The land draws in toward the light from here')],
  back: ['Go back to the autumn walk?', 'You will leave this place and arrive at the end of the walk.'],
};
export const createRollSide = (d) => createRolledSide(d, AUTUMN);

/** where ?roll starts one: out on the road, the land all the way up; ?roll=u,z[,face[,pitch]] anywhere; ?roll=in just come in */
export function rollStart(text) {
  const [x, z, face, pitch] = String(text || '').split(',').map(Number);
  if (Number.isFinite(x) && Number.isFinite(z) && text) return { x, z, face: Number.isFinite(face) ? face : 0, pitch: Number.isFinite(pitch) ? pitch : 0.06, dist: 11 };
  if (text === 'gate' || text === 'in') return { x: 6, z: ROAD, face: Math.PI / 2, pitch: 0.12, dist: 8.5 };
  return { x: 300, z: roadZ(300), face: Math.PI / 2, pitch: 0.02, dist: 10 };
}
