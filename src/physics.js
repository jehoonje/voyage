// Player physics, tuned for feel over realism:
// acceleration and inertia, slope-dependent speed, sliding on very steep ground,
// collision with trunks / rocks / cactus / fires, hopping onto rocks, buoyant swimming.
import { sample } from './world.js';
import { skinGround, offCliff, rockBetween } from './fallsCliff.js';
import { fallsCurrent, fallsWater } from './wonders.js';

export const WALK = 2.3, RUN = 4.8;
export const SWIM_DEPTH = -1.15, SWIM_Y = -1.1;
export const JUMP_V = 9.5, GRAVITY = 26;
const G = GRAVITY, RADIUS = 0.35, HEAD = 1.72; // (the top of the head, over the feet)
const SUB = 0.22; // m: the longest step taken between two looks at the walls
const RATE = { ground: 9, brake: 12, air: 1.6, water: 3, flung: 0.35 }; // how fast velocity follows input (1/s)
const SLIDE_FROM = 1.15; // grade (rise/run) where the ground starts pushing you down (~49°)
// the great falls' water (wonders.js fallsCurrent). Swimming in the pool below you go with all of it; wading the river up
// top your feet hold you: standing still you stay where you are, walking you feel some of it, and in the last few metres
// before the lip it takes your feet from under you
const WADE_FEEL = 0.35, WADE_LIP = 0.75;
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

/** plain: another land than home's (other/land.js): only what `world` says is there, none of home's falls or cliffs */
export function createPhysics(world, fires, { plain = false } = {}) {
  // the ground as drawn: where a cliff's face is pushed sideways (cliffShape.js) one stands on the rock one sees
  let feet = 0; // (plain: how high the feet are, as what one may walk beneath asks it: other/stand.js)
  const land = plain ? (x, z) => world.groundAt(x, z, feet) : (x, z) => { const g = world.groundAt ? world.groundAt(x, z) : null; return g ?? sample(x, z).h; };
  // (and on the great falls' cliffs, whose face stands out from the ground's own fall: fallsCliff.js)
  const h = plain ? land : (x, z) => Math.max(land(x, z), skinGround(x, z));
  const solids = [];
  let hulls = null; // () => [{x, z, r}]: raft hulls you walk into but cannot stand on
  let statics = null; // () => [{x, z, r, top}]: fixed walls (mine walls, door posts)
  let ceilings = null; // (x, z) => the underside of a roof over here (world y), or Infinity
  let roofs = null; // (x, z) => the roofs over here as slabs: [{ under, top }] (world y)
  let decks = null; // the rope bridges (bridges.js): { grade(P, out), hold(P, x0, z0) }: the lie of the deck under you, and its side ropes
  const lean = [0, 0];
  let indoors = null; // () => the walls of a room you are inside (and nothing of the world outside), or null
  const flow = [0, 0];
  let held = null; // statics() looked up once for the short steps of one move (they don't move in a frame)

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
      if (statics) for (const s of (held || statics())) if (Math.abs(s.x - P.x) < 4 + s.r && Math.abs(s.z - P.z) < 4 + s.r) solids.push(s); // (a big rock: its middle may be well off)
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

  /* ---- a land whose rock is ground like any other, as steep as it likes (plain: the other side, other/stand.js) ---- */
  const BODY = 0.34, LIP = 0.32, RAMP = 1.7; // m: half a body's width; a step up; and past that, how steep a rise is still a way up and not a wall
  /** gone from (ox, oz) to where P is: stopped at whatever rises too steeply, and along it */
  function walls(P, ox, oz) {
    const hit = (x, z) => h(x, z) > P.y + LIP + RAMP * Math.hypot(x - ox, z - oz);
    const front = (x, z, ux, uz) => hit(x, z) || hit(x + ux * BODY, z + uz * BODY) || hit(x + (ux * 0.7 - uz * 0.7) * BODY, z + (uz * 0.7 + ux * 0.7) * BODY) || hit(x + (ux * 0.7 + uz * 0.7) * BODY, z + (uz * 0.7 - ux * 0.7) * BODY);
    let dx = P.x - ox, dz = P.z - oz; const d = Math.hypot(dx, dz);
    if (h(ox, oz) > P.y + 1.4) { // in the rock already (it came to be here after you): out by the shortest way, or up on top of it
      for (let r = 0.5; r < 30; r += r < 3 ? 0.5 : 1.5) for (let a = 0; a < 6.28; a += r < 3 ? 0.785 : 0.393) { const x = ox + Math.cos(a) * r, z = oz + Math.sin(a) * r; if (h(x, z) <= P.y + 0.6) { P.x = x; P.z = z; P.vx = P.vz = 0; return; } }
      P.y = h(ox, oz); P.x = ox; P.z = oz; return;
    }
    if (d < 1e-6 || !front(P.x, P.z, dx / d, dz / d)) return;
    let nx = 0, nz = 0; // the way out of it: away from where it stands highest about you
    for (let a = 0; a < 8; a++) { const c = Math.cos(a * 0.7854), s = Math.sin(a * 0.7854), up = h(P.x + c * 0.5, P.z + s * 0.5) - P.y - LIP; if (up > 0) { const k = Math.min(1.5, up); nx -= c * k; nz -= s * k; } }
    const l = Math.hypot(nx, nz); if (l < 1e-6) { nx = -dx / d; nz = -dz / d; } else { nx /= l; nz /= l; }
    const into = dx * nx + dz * nz, vn = P.vx * nx + P.vz * nz;
    if (vn < 0) { P.vx -= vn * nx; P.vz -= vn * nz; }
    if (into < 0) { dx -= into * nx; dz -= into * nz; }
    const e = Math.hypot(dx, dz);
    if (e > 1e-6 && !front(ox + dx, oz + dz, dx / e, dz / e)) { P.x = ox + dx; P.z = oz + dz; return; }
    P.x = ox; P.z = oz;
  }
  /** the ground about P for the lie of it: a wall is no slope, and an edge only so steep */
  const lie = (P, x, z, e) => { const y = h(x, z), g = P.y; return y > g + LIP + RAMP * e ? g : Math.max(y, g - 2.2 * e); };

  let near = null; // (the fixed walls, looked up once a frame for the little one that goes along)
  return {
    /** what a small animal that goes after you has to stand on and to keep out of (pets/): the same land, walls, roofs and decks as yours. Look() once a frame */
    footing: {
      look() { near = statics && !(indoors && indoors()) ? statics() : null; },
      /** where one stands at (x, z), having come from about the height y (the ground, or a deck or a roof it is up on) */
      floor(x, z, y) { let g = h(x, z); if (roofs && !(indoors && indoors())) for (const r of roofs(x, z)) if (y >= r.top - 0.4) g = Math.max(g, r.top); return g; },
      /** q { x, y, z, vx, vz } put out of whatever is in its way: returns the top of what it stands on, or -Infinity */
      nudge(q) { const was = held; held = near; const top = collide(q); held = was; return top; },
    },
    /** rafts register here once they exist: a function returning their hull circles */
    setHulls(fn) { hulls = fn; },
    /** fixed walls that are not part of the terrain (mine walls): a function returning circles */
    setStatics(fn) { statics = fn; },
    /** roofs to bump your head on: a function (x, z) → the height of the roof's underside there, or Infinity */
    setCeilings(fn) { ceilings = fn; },
    /** roofs as slabs: a function (x, z) → [{ under, top }]. Nobody goes into one from the side (a jump at the eaves
     *  stops at their edge instead of passing into the roof), and from above you land and stand on it */
    setRoofs(fn) { roofs = fn; },
    /** the rope bridges' decks: their tops are slabs (setRoofs); this is their lie underfoot, and the ropes at their sides */
    setDecks(d) { decks = d; },
    /** a room of its own (the cabin's): a function returning its walls while you are in it, else null — the world outside is skipped */
    setIndoors(fn) { indoors = fn; },
    /**
     * Something built in the way of the straight line from (ax, ay, az) to (bx, by, bz)? A wall's circle (a mine's,
     * the museum's, a home's, a tent...) the line crosses below its top, a roof's slab it passes through, or — from
     * under a roof — a way out through the roof. (The grapple's wire: no hooking a tree through a wall.)
     */
    lineBlocked(ax, ay, az, bx, by, bz) {
      if (indoors && indoors()) return true; // (in a room: nothing outside it to hook)
      if (rockBetween(ax, ay, az, bx, by, bz, h)) return true; // the great falls' cliffs: no tree up on the tableland hooked through the rock
      const dx = bx - ax, dz = bz - az, dy = by - ay, a = dx * dx + dz * dz;
      if (statics) {
        const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz);
        for (const s of statics()) {
          if (s.x + s.r < x0 || s.x - s.r > x1 || s.z + s.r < z0 || s.z - s.r > z1) continue;
          // where the line (flat) is inside the circle: t0..t1 along it
          const fx = ax - s.x, fz = az - s.z, b = 2 * (fx * dx + fz * dz), c = fx * fx + fz * fz - s.r * s.r;
          if (a < 1e-9) { if (c < 0 && Math.min(ay, by) < s.top) return true; continue; }
          const disc = b * b - 4 * a * c;
          if (disc < 0) continue;
          const q = Math.sqrt(disc), t0 = Math.max(0, (-b - q) / (2 * a)), t1 = Math.min(1, (-b + q) / (2 * a));
          if (t0 > t1) continue;
          if (Math.min(ay + dy * t0, ay + dy * t1) < s.top) return true; // below its top there: through the wall
        }
      }
      if (ceilings || roofs) {
        const len = Math.hypot(dx, dy, dz), n = Math.max(2, Math.min(160, Math.ceil(len / 0.5)));
        const cA = ceilings ? ceilings(ax, az) : Infinity, under = cA < Infinity && ay < cA;
        for (let k = 1; k < n; k++) {
          const f = k / n, x = ax + dx * f, y = ay + dy * f, z = az + dz * f;
          if (under && ceilings) { const c = ceilings(x, z); if (c < Infinity && y > c) return true; } // up through the roof over you
          if (roofs) for (const r of roofs(x, z)) if (y > r.under && y < r.top) return true; // through a roof's slab
        }
      }
      return false;
    },
    /**
     * Move P toward (x, y, z) as the walls allow (the grapple's wire drawing you in): in short steps, each stopped
     * at the walls; not into a roof's slab from the side, not up through a roof over you, not under the ground.
     */
    moveTo(P, x, y, z) {
      const dx = x - P.x, dz = z - P.z, n = Math.min(60, Math.max(1, Math.ceil(Math.hypot(dx, dz) / SUB)));
      const inSlab = (qx, qz, qy) => !!roofs && !(indoors && indoors()) && roofs(qx, qz).some((r) => qy < r.top - 0.35 && qy + HEAD > r.under + 0.02);
      held = statics ? statics() : null;
      for (let k = 0; k < n; k++) {
        const px = P.x, pz = P.z;
        P.x += dx / n; P.z += dz / n;
        collide(P); collideHulls(P);
        offCliff(P, h); // (up against the great falls' cliffs: along them, not into them)
        if (inSlab(P.x, P.z, P.y) && !inSlab(px, pz, P.y)) { P.x = px; P.z = pz; break; }
      }
      held = null;
      if (ceilings) { const c = ceilings(P.x, P.z); if (c < Infinity && P.y + HEAD <= c + 0.05 && y + HEAD > c) y = c - HEAD; }
      P.y = Math.max(h(P.x, P.z), y);
    },
    jump(P) {
      if (!P.grounded || P.swim) return false;
      P.vy = JUMP_V * Math.sqrt((P.jumpH || 1) * (P.light || 1)); P.grounded = false; P.jumping = true; P.flashed = false;
      return true;
    },
    /** the second jump, in the air: up again and forward along P.face (dx, dz: another heading, optional) */
    flash(P, dx = Math.sin(P.face), dz = Math.cos(P.face)) {
      if (P.grounded || P.swim || P.riding || P.flashed) return false;
      const l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
      const leap = Math.sqrt((P.leap || 1) * (P.light || 1)); // (where one jumps higher: other/side.js)
      const along = P.vx * ux + P.vz * uz, kick = Math.max(0, FLASH_H * leap - along); // never slower than you were going
      P.vx += ux * kick; P.vz += uz * kick;
      P.vy = Math.max(P.vy, FLASH_V * leap); P.jumping = true; P.flashed = true;
      return true;
    },

    /**
     * wx, wz: wished direction scaled by stick magnitude (0..1).
     * Returns { impact } (downward speed on landing) and { splash } (entry speed into water).
     */
    step(P, dt, wx, wz, run) {
      const out = { impact: 0, splash: 0 };
      const e = 0.6;
      feet = P.y;
      const g0 = plain ? (x, z) => lie(P, x, z, e) : h;
      const deck = !!decks && P.grounded && !P.swim && !(indoors && indoors()) && decks.grade(P, lean); // (on a rope bridge: its planks, not the gorge under it)
      let gx = deck ? lean[0] : (g0(P.x + e, P.z) - g0(P.x - e, P.z)) / (2 * e);
      let gz = deck ? lean[1] : (g0(P.x, P.z + e) - g0(P.x, P.z - e)) / (2 * e);
      const swell = P.swell && P.grounded && !P.swim && !P.hooked; if (swell) { gx += P.swell.gx; gz += P.swell.gz; } // (the great meadows' land in waves, leaRide.js: how it truly lies just now)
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
      // the great falls' currents
      if ((P.swim || P.grounded) && !P.hooked && !plain && !(indoors && indoors())) {
        const where = fallsCurrent(P.x, P.z, flow);
        let feel = 0;
        if (where === 2) feel = P.swim ? (P.dive ? Math.max(0.35, 1 + (P.y + 1.5) * 0.12) : 1) : 0; // (slower down under)
        else if (where && fallsWater(P.x, P.z) - P.y > 0.3) feel = where === 3 ? WADE_LIP : tl > 0.1 ? WADE_FEEL : 0;
        if (feel) { tx += flow[0] * feel; tz += flow[1] * feel; }
      }
      // a gust that shoves you along the ground (a dust devil's swirl: main.js sets P.wind, m/s)
      if (P.wind && P.grounded && !P.swim && !P.hooked) { tx += P.wind.x; tz += P.wind.z; }
      if (swell) { const s = P.swell.slip / Math.max(1, grade); tx -= gx * s; tz -= gz * s; } // (down its slopes, and no firm footing)
      // on a grapple wire the wire steers you (grapple.js sets the velocity); flung off one, the air barely
      // slows you, so the swing carries on
      const rate = P.swim ? RATE.water : !P.grounded ? (P.flung ? RATE.flung : RATE.air) : (tl > 0 ? RATE.ground : RATE.brake) * (swell ? 0.45 : 1);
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
      // fast (a wire hauling you, a fling, a flash jump): in short steps, each one stopped at the walls, so a thin
      // wall's circles are not stepped over between two frames (most of all on a slow frame)
      const steps = Math.min(8, Math.max(1, Math.ceil(Math.hypot(P.vx, P.vz) * dt / SUB)));
      let support = -Infinity;
      held = steps > 1 && statics ? statics() : null;
      for (let k = 0; k < steps; k++) {
        const x0 = P.x, z0 = P.z;
        P.x += P.vx * dt / steps;
        P.z += P.vz * dt / steps;
        if (plain) { walls(P, x0, z0); feet = P.y; continue; }
        support = Math.max(support, collide(P));
        if (decks && !P.hooked && !(indoors && indoors())) decks.hold(P, x0, z0); // (between a rope bridge's side ropes)
        if (!(indoors && indoors())) offCliff(P, h); // the great falls' cliffs are walls: walking, jumping, swimming, falling past them
      }
      held = null;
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
          if (plain && ceilings && P.vy > 0) { const c = ceilings(P.x, P.z, P.y - P.vy * dt); if (P.y + HEAD > c) { P.y = c - HEAD; P.vy = 0; } } // (rock overhead: an arch, a cave)
          if (P.y < ground + 0.3) { P.y = ground + 0.3; if (P.vy < 0) P.vy = 0; }
        } else {
          // buoyancy: a damped spring toward the surface (riding the waves: P.surf, ocean.js) gives a natural bob
          P.vy += ((SWIM_Y + (P.surf || 0) - P.y) * 30 - P.vy * 6) * dt;
          P.y += P.vy * dt;
        }
        P.grounded = true; P.jumping = false; P.flashed = false; P.flung = false;
      } else {
        P.swim = false;
        if (!P.hooked) P.vy -= G * (P.light || 1) * dt; // (on a wire, grapple.js pulls and weighs you; P.light: where one weighs less, other/side.js)
        const y0 = P.y;
        P.y += P.vy * dt;
        // a jump under eaves (or indoors) stops at the roof: the head bumps it instead of going through
        if (ceilings && P.vy > 0) {
          const c = ceilings(P.x, P.z, y0);
          if (c < Infinity && y0 + HEAD <= c + 0.05 && P.y + HEAD > c) { P.y = Math.max(ground, c - HEAD); P.vy = 0; }
        }
        if (P.y <= ground) {
          if (!P.grounded) out.impact = -P.vy / (P.jumping ? Math.sqrt((P.jumpH || 1) * (P.light || 1)) : 1); // (a higher jump lands as softly)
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
