// Player physics, tuned for feel over realism:
// acceleration and inertia, slope-dependent speed, sliding on very steep ground,
// collision with trunks / rocks / cactus / fires, hopping onto rocks, buoyant swimming.
import { sample } from './world.js';

export const WALK = 2.3, RUN = 4.8;
export const SWIM_DEPTH = -1.15, SWIM_Y = -1.1;
const G = 26, RADIUS = 0.35, JUMP_V = 9.5, HEAD = 1.72; // (the top of the head, over the feet)
const RATE = { ground: 9, brake: 12, air: 1.6, water: 3, flung: 0.35 }; // how fast velocity follows input (1/s)
const SLIDE_FROM = 1.15; // grade (rise/run) where the ground starts pushing you down (~49°)
const STICK = 0.6; // stay glued to downhill ground within this gap
/** the flash jump (Lv.10, progress.FLASH_LVL): a second press in the air kicks you up again as hard as a first jump
 *  from the ground (+1.74 m) and flings you forward, once per time off the ground. (The paraglider waits until you
 *  are above where your own jumps reach: glider.js, P.jumpReach.) */
export const FLASH_V = 9.5, FLASH_H = 8.5;
/** how high you jump, by level, as a multiple of the first jump's 1.74 m: as ever up to Lv.9; 2.5 m at Lv.10; then
 *  10 cm higher each level, up to 3.5 m at Lv.20. P.jumpH carries it (main.js). */
export const JUMP_LVL = 10, JUMP_TOP_LVL = 20;
const JUMP_BASE = (9.5 * 9.5) / (2 * 26); // 1.74 m: the first jump (JUMP_V, G below)
export const jumpFor = (lvl) => (lvl < JUMP_LVL ? 1 : (2.5 + 0.1 * (Math.min(lvl, JUMP_TOP_LVL) - JUMP_LVL)) / JUMP_BASE);
/** the highest your feet get over flat ground: one jump of height jumpH, with a flash jump at its top if you have one */
export const jumpReach = (jumpH = 1, flash = false) => (JUMP_V * JUMP_V * jumpH + (flash ? FLASH_V * FLASH_V : 0)) / (2 * G);

const h = (x, z) => sample(x, z).h;

export function createPhysics(world, fires) {
  // the ground as drawn: where a cliff's face is pushed sideways (cliffShape.js) one stands on the rock one sees
  const h = (x, z) => { const g = world.groundAt ? world.groundAt(x, z) : null; return g ?? sample(x, z).h; };
  const solids = [];
  let hulls = null; // () => [{x, z, r}]: raft hulls you walk into but cannot stand on
  let statics = null; // () => [{x, z, r, top}]: fixed walls (mine walls, door posts)
  let ceilings = null; // (x, z) => the underside of a roof over here (world y), or Infinity
  let roofs = null; // (x, z) => the roofs over here as slabs: [{ under, top }] (world y)
  let indoors = null; // () => the walls of a room you are inside (and nothing of the world outside), or null

  /**
   * Hulls are low: a walker or swimmer is pushed off them from any height, and
   * nobody stands on a hull by walking — a raft is boarded with E (see raft.board).
   */
  function collideHulls(P) {
    if (!hulls || P.riding || (indoors && indoors())) return;
    for (const s of hulls()) {
      const dx = P.x - s.x, dz = P.z - s.z, rr = s.r + RADIUS, d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2) || 1e-4, nx = dx / d, nz = dz / d;
      P.x = s.x + nx * rr;
      P.z = s.z + nz * rr;
      const vn = P.vx * nx + P.vz * nz;
      if (vn < 0) { P.vx -= vn * nx; P.vz -= vn * nz; } // slide along the gunwale
    }
  }

  function collide(P) {
    const room = indoors && indoors();
    if (room) { solids.length = 0; for (const s of room) solids.push(s); } else {
      world.solidsNear(P.x, P.z, solids);
      for (const f of fires.colliders()) solids.push(f);
      if (statics) for (const s of statics()) if (Math.abs(s.x - P.x) < 4 + s.r && Math.abs(s.z - P.z) < 4 + s.r) solids.push(s); // (a big rock: its middle may be well off)
    }
    let support = -Infinity;
    for (const s of solids) {
      const dx = P.x - s.x, dz = P.z - s.z, rr = s.r + RADIUS, d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      // above a low obstacle: stand on it instead of bumping into it
      if (P.y > s.top - 0.3) {
        if (d2 < s.r * s.r) support = Math.max(support, s.top);
        continue;
      }
      const d = Math.sqrt(d2) || 1e-4, nx = dx / d, nz = dz / d;
      P.x = s.x + nx * rr;
      P.z = s.z + nz * rr;
      const vn = P.vx * nx + P.vz * nz;
      if (vn < 0) { P.vx -= vn * nx; P.vz -= vn * nz; } // slide along it
    }
    return support;
  }

  return {
    /** rafts register here once they exist: a function returning their hull circles */
    setHulls(fn) { hulls = fn; },
    /** fixed walls that are not part of the terrain (mine walls): a function returning circles */
    setStatics(fn) { statics = fn; },
    /** roofs to bump your head on: a function (x, z) → the height of the roof's underside there, or Infinity */
    setCeilings(fn) { ceilings = fn; },
    /** roofs as slabs: a function (x, z) → [{ under, top }]. Nobody goes into one from the side (a jump at the eaves
     *  stops at their edge instead of passing into the roof), and from above you land and stand on it */
    setRoofs(fn) { roofs = fn; },
    /** a room of its own (the cabin's): a function returning its walls while you are in it, else null — the world outside is skipped */
    setIndoors(fn) { indoors = fn; },
    jump(P) {
      if (!P.grounded || P.swim) return false;
      P.vy = JUMP_V * Math.sqrt(P.jumpH || 1); P.grounded = false; P.jumping = true; P.flashed = false;
      return true;
    },
    /** the second jump, in the air: up again and forward along P.face (dx, dz: another heading, optional) */
    flash(P, dx = Math.sin(P.face), dz = Math.cos(P.face)) {
      if (P.grounded || P.swim || P.riding || P.flashed) return false;
      const l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
      const along = P.vx * ux + P.vz * uz, kick = Math.max(0, FLASH_H - along); // never slower than you were going
      P.vx += ux * kick; P.vz += uz * kick;
      P.vy = Math.max(P.vy, FLASH_V); P.jumping = true; P.flashed = true;
      return true;
    },

    /**
     * wx, wz: wished direction scaled by stick magnitude (0..1).
     * Returns { impact } (downward speed on landing) and { splash } (entry speed into water).
     */
    step(P, dt, wx, wz, run) {
      const out = { impact: 0, splash: 0 };
      const e = 0.6;
      const gx = (h(P.x + e, P.z) - h(P.x - e, P.z)) / (2 * e);
      const gz = (h(P.x, P.z + e) - h(P.x, P.z - e)) / (2 * e);
      const grade = Math.hypot(gx, gz);

      // target velocity
      // pace: level, terrain perks and food buffs (see progress.paceFor, perks.js)
      let top = (run ? RUN * (P.runPace || 1) : WALK) * (P.pace || 1);
      if (P.swim) top *= 0.55 * (P.swimPace || 1);
      let tx = wx * top, tz = wz * top;
      const tl = Math.hypot(tx, tz);
      if (P.grounded && !P.swim && tl > 0) {
        const up = (tx * gx + tz * gz) / tl; // rise per metre along the move
        let f = up > 0 ? 1 / (1 + up * 1.3) : Math.min(1.15, 1 - up * 0.15);
        const wall = P.grip === 'spikes' ? 2.1 : 1.5; // crampons bite into slopes that would stop a boot
        if (grade > wall && up > 0) f *= Math.max(0, 1 - (grade - wall) * 1.5); // walls stop you
        tx *= f; tz *= f;
      }
      // on a grapple wire the wire steers you (grapple.js sets the velocity); flung off one, the air barely
      // slows you, so the swing carries on
      const rate = P.swim ? RATE.water : !P.grounded ? (P.flung ? RATE.flung : RATE.air) : tl > 0 ? RATE.ground : RATE.brake;
      const k = P.hooked ? 0 : Math.min(1, dt * rate);
      P.vx += (tx - P.vx) * k;
      P.vz += (tz - P.vz) * k;

      // very steep ground pushes you downhill
      // snow without crampons slips on far gentler slopes; with them you hold on where bare ground would not
      const slideFrom = P.grip === 'slick' ? 0.55 : P.grip === 'spikes' ? 1.9 : SLIDE_FROM;
      P.sliding = P.grounded && !P.swim && !P.hooked && grade > slideFrom;
      if (P.sliding) {
        const s = (grade - slideFrom) * (P.grip === 'slick' ? 26 : 40) * dt;
        P.vx -= (gx / grade) * s;
        P.vz -= (gz / grade) * s;
      }

      const px = P.x, pz = P.z;
      P.x += P.vx * dt;
      P.z += P.vz * dt;
      const support = collide(P);
      collideHulls(P);
      let onRoof = -Infinity;
      if (roofs && !(indoors && indoors())) {
        // in a roof's slab, side on: back to where you were (and stopped against it) — unless you were in it already
        const inSlab = (x, z) => roofs(x, z).some((r) => P.y < r.top - 0.35 && P.y + HEAD > r.under + 0.02);
        if (inSlab(P.x, P.z) && !inSlab(px, pz)) { P.x = px; P.z = pz; P.vx = P.vz = 0; }
        for (const r of roofs(P.x, P.z)) if (P.y >= r.top - 0.35) onRoof = Math.max(onRoof, r.top); // up on it (or coming down onto it)
      }
      const ground = Math.max(h(P.x, P.z), support, onRoof);

      if (ground < SWIM_DEPTH && P.y < SWIM_Y + 0.6 + (P.surf || 0)) {
        if (!P.swim) out.splash = Math.max(0, -P.vy);
        P.swim = true;
        if (P.dive) { // under the surface (dive.js steers up and down; the water holds you where you stop; the floor stops you)
          P.vy += ((P.diveVy || 0) - P.vy) * Math.min(1, dt * 4);
          P.y += P.vy * dt;
          if (P.y < ground + 0.3) { P.y = ground + 0.3; if (P.vy < 0) P.vy = 0; }
        } else {
          // buoyancy: a damped spring toward the surface (riding the waves: P.surf, ocean.js) gives a natural bob
          P.vy += ((SWIM_Y + (P.surf || 0) - P.y) * 30 - P.vy * 6) * dt;
          P.y += P.vy * dt;
        }
        P.grounded = true; P.jumping = false; P.flashed = false; P.flung = false;
      } else {
        P.swim = false;
        if (!P.hooked) P.vy -= G * dt; // (on a wire, grapple.js pulls and weighs you)
        const y0 = P.y;
        P.y += P.vy * dt;
        // a jump under eaves (or indoors) stops at the roof: the head bumps it instead of going through
        if (ceilings && P.vy > 0) {
          const c = ceilings(P.x, P.z);
          if (c < Infinity && y0 + HEAD <= c + 0.05 && P.y + HEAD > c) { P.y = Math.max(ground, c - HEAD); P.vy = 0; }
        }
        if (P.y <= ground) {
          if (!P.grounded) out.impact = -P.vy / (P.jumping ? Math.sqrt(P.jumpH || 1) : 1); // (a higher jump lands as softly)
          P.y = ground; P.vy = Math.max(0, P.vy); P.grounded = true; P.jumping = false; P.flashed = false; P.flung = false;
        } else if (P.grounded && !P.jumping && P.y - ground < STICK) {
          P.y = ground; P.vy = 0; // follow the slope down instead of hopping
        } else {
          P.grounded = false;
        }
      }
      return out;
    },
  };
}
