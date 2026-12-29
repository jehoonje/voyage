// The rides: a kick scooter at Lv.2, a hovercraft at Lv.6, and a trail buggy from the first friend at the plaza, at any level
// (folk/first.js; whoever began before that was so has it at Lv.4, as they were told).
//
// Each one is summoned in front of you (Ride panel, or V), boarded with E, steered with the same
// stick that walks you — camera-relative, so pushing forward always goes where you look — and
// left standing where you step off. They are the first things in the world faster than running:
//
//   Kick Scooter  6.4 m/s   open ground, kicks along, stops at the water
//   Trail Buggy   9.2 m/s   takes rough ground and fords a shallow ford, stops at deep water
//   Hovercraft    8.8 m/s   skims over land and water alike, slowly settles off a ledge
//
// Physics: a ride never sinks into the terrain. Its body is held at the highest ground under its
// hull plus its own clearance, a move is refused when the ground ahead climbs steeper than the
// ride can take (or falls away in a cliff), and trunks, boulders and campfires are circles it is
// pushed out of and slides along — the same solids the walker uses (world.solidsNear).
import * as THREE from 'three';
import { sample, WATER_LEVEL } from './world.js';
import { models } from './glb.js';
import { SWIM_Y, SWIM_DEPTH } from './physics.js';
import { skinGround } from './fallsCliff.js';
import { inSwamp, SWAMP_WHEELS } from './swamp.js';
import { createWake } from './wake.js';
import { UFO_LVL } from './other/ufoFlight.js';
import { buggyMine, FAVOUR_ERA } from './folk/first.js';

const REACH = 2.6; // how close you stand to board
const LAMPED = new Set(['buggy', 'hover']);
const LAMP_BULB = new THREE.SphereGeometry(0.075, 8, 6);
// the beam: an open cone from the lamps forward, its far end soft (vertex alpha fades along it)
const LAMP_BEAM = (() => {
  const g = new THREE.CylinderGeometry(2.1, 0.22, 9, 16, 6, true).rotateX(Math.PI / 2).translate(0, -0.35, 4.5);
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const f = Math.pow(1 - p.getZ(i) / 9, 1.6); c[i * 3] = 1 * f; c[i * 3 + 1] = 0.93 * f; c[i * 3 + 2] = 0.74 * f; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
})();
const LAMP_POOL = (() => {
  const cv = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const g = new THREE.CircleGeometry(2.4, 24); g.scale(1, 1.7, 1);
  if (cv) {
    cv.width = cv.height = 64; const c = cv.getContext('2d'), gr = c.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.55, 'rgba(255,230,180,.45)'); gr.addColorStop(1, 'rgba(255,220,160,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
    g.userData.tex = new THREE.CanvasTexture(cv);
  }
  return g;
})();
// a soft round glare for a lamp seen head-on (and, red, for the tail lights)
const GLARE = (() => {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.08, 'rgba(255,250,235,.9)'); g.addColorStop(0.25, 'rgba(255,240,210,.28)'); g.addColorStop(1, 'rgba(255,230,200,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  // a faint horizontal streak through it, the way a lens catches a headlamp
  const s = c.createLinearGradient(0, 0, 128, 0);
  s.addColorStop(0, 'rgba(255,245,225,0)'); s.addColorStop(0.5, 'rgba(255,245,225,.55)'); s.addColorStop(1, 'rgba(255,245,225,0)');
  c.fillStyle = s; c.fillRect(0, 62, 128, 4);
  return new THREE.CanvasTexture(cv);
})();
// the beam: light hanging in the air — strongest by the lamps and fading out ahead, soft at its edges (it faces
// you there), with dust drifting through it
const BEAM_U = { uTime: { value: 0 }, uK: { value: 0.6 }, uColor: { value: new THREE.Color(0xfff0d2) } };
const LAMP_MAT = {
  bulb: new THREE.MeshBasicMaterial({ color: 0xfff3d2, toneMapped: false }),
  tail: new THREE.MeshBasicMaterial({ color: 0xff2a1c, toneMapped: false }),
  glare: new THREE.SpriteMaterial({ map: GLARE, color: 0xfff1d8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  tailGlare: new THREE.SpriteMaterial({ map: GLARE, color: 0xff3020, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  beam: new THREE.ShaderMaterial({
    uniforms: BEAM_U, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW; varying float vA;
      void main(){ vA = position.z / 9.; vec4 mv = modelViewMatrix * vec4(position, 1.); vV = -mv.xyz; vN = normalMatrix * normal;
        vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uK; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying vec3 vW; varying float vA;
      void main(){
        float face = abs(dot(normalize(vN), normalize(vV)));
        float soft = pow(face, 1.8);
        float along = pow(clamp(1. - vA, 0., 1.), 1.7) * smoothstep(0., .06, vA);
        float dust = .82 + .18 * sin(vW.x * 2.3 + uTime * 1.1) * sin(vW.z * 2.9 - uTime * .8 + vW.y * 3.);
        gl_FragColor = vec4(uColor * soft * along * dust * uK * .5, 1.); }`,
  }),
  pool: new THREE.MeshBasicMaterial({ map: LAMP_POOL.userData.tex || null, color: 0xffe9bf, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }),
};
const SUMMON_REACH = 4.2; // how far ahead a summoned ride will look for room
const BLOCK_SAY = 2.6; // seconds between "too deep" / "too steep" messages

import { t as tt } from './i18n.js';

export const VEHICLE_ORDER = ['scooter', 'buggy', 'hover'];
/** how long calling each ride takes (the work gauge fills meanwhile) */
export const SUMMON_SECS = { scooter: 1.8, buggy: 2.6, hover: 3.0 };

/**
 * speed  top speed (m/s); accel/brake 1/s toward it; turn rad/s; climb  steepest grade
 * (rise/run) it will take; stepUp  highest single ledge; drop  deepest ledge it will roll off;
 * wade  deepest water it will enter (m); clearance  body height above the ground; deck  feet height;
 * hull  half length/width of the ground probe.
 */
/** the rides in the tray */
const RIDE_ICON = {
  scooter: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 18h7M15 18L12 5h3"/>',
  buggy: '<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M9 17h6M4 13l3-4h7l5 4M14 9l2-4M10 9V6"/>',
  ufo: '<path d="M3 10.500l4.500-3 4.500 2 4.500-2 4.500 3v4l-4.500 3-4.500-2-4.500 2-4.500-3zM7.500 7.500v10M16.500 7.500v10"/>', // (the other side's: other/ufo.js)
  hover: '<path d="M3 15h18l-2 4H5zM6 15l2-4h7l3 4M15 11V5M12 5h6"/>',
};
export const VEHICLES = {
  scooter: {
    name: 'Kick Scooter', lvl: 2, art: 'scooter',
    blurb: 'Faster than running · stops at the water',
    speed: 7.8, accel: 3.9, brake: 5.4, turn: 2.6, radius: 0.45,
    climb: 0.62, stepUp: 0.34, drop: 1.1, wade: 0.2, clearance: 0, deck: 0.17,
    hull: { l: 0.44, w: 0.16 }, seat: 'stand',
    bar: { x: 0.19, y: 1.22, z: 0.47 }, // the folding scooter's handlebar, as measured
  },
  buggy: {
    name: 'Trail Buggy', lvl: 4, art: 'quad',
    blurb: 'Rough ground and shallow fords · the fastest',
    speed: 11.0, accel: 2.5, brake: 3.9, turn: 1.9, radius: 0.8,
    climb: 0.9, stepUp: 0.55, drop: 1.6, wade: 0.45, clearance: 0.02, deck: 0.5,
    hull: { l: 0.85, w: 0.45 }, seat: 'sit',
    bar: { x: 0.16, y: 1.25, z: 0.4 }, // handlebars on the quad bike
  },
  hover: {
    name: 'Hovercraft', lvl: 6, art: 'hover',
    blurb: 'Glides over land and water alike',
    speed: 10.2, accel: 2.9, brake: 3.5, turn: 1.5, radius: 1.15,
    climb: 1.05, stepUp: 0.7, drop: Infinity, wade: Infinity, clearance: 0.24, deck: 0.76,
    hull: { l: 1.6, w: 0.85 }, seat: 'stand', amphibious: true,
    // what trees and rocks stop: circles [metres ahead of the origin, radius] along the hull, nose to stern
    // (the model sits 0.95 m ahead of the origin, MODELS.hover.zOff, so one circle there let the nose in)
    body: [[2.25, 0.92], [0.95, 1.15], [-0.3, 1.0]],
    bar: { x: 0.2, y: 1.3, z: 0.26 }, // the tiller bar on the stern deck, measured to the hands
  },
};

const GRADE_E = 0.9; // metres ahead the climb is measured over

/* ------------------------------- materials ------------------------------- */

const M = {
  teal: new THREE.MeshLambertMaterial({ color: 0x2f6f68 }),
  tealDark: new THREE.MeshLambertMaterial({ color: 0x235650 }),
  deckWood: new THREE.MeshLambertMaterial({ color: 0xb98a55 }),
  steel: new THREE.MeshLambertMaterial({ color: 0x9aa3a8 }),
  dark: new THREE.MeshLambertMaterial({ color: 0x2b2d2e }),
  tyre: new THREE.MeshLambertMaterial({ color: 0x232526 }),
  hub: new THREE.MeshLambertMaterial({ color: 0xd8b56a }),
  rust: new THREE.MeshLambertMaterial({ color: 0xb5562f }),
  rustDark: new THREE.MeshLambertMaterial({ color: 0x8b3f22 }),
  canvas: new THREE.MeshLambertMaterial({ color: 0xd9cdb0 }),
  sand: new THREE.MeshLambertMaterial({ color: 0xd9c9a3 }),
  sandDark: new THREE.MeshLambertMaterial({ color: 0xb8a880 }),
  glass: new THREE.MeshLambertMaterial({ color: 0x9fd0e0, transparent: true, opacity: 0.42 }),
  lamp: new THREE.MeshBasicMaterial({ color: 0xffe9ae }),
  fan: new THREE.MeshLambertMaterial({ color: 0x7f8a8d }),
};

const wheelGeo = (r, w, seg = 10) => new THREE.CylinderGeometry(r, r, w, seg).rotateZ(Math.PI / 2);
const hubGeo = (r, w) => new THREE.CylinderGeometry(r * 0.45, r * 0.45, w * 1.06, 8).rotateZ(Math.PI / 2);
const tube = (r, len, seg = 7) => new THREE.CylinderGeometry(r, r, len, seg);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

function mesh(geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}

/** a spoked wheel that spins around local X; returns { spin(rpm) } */
function wheel(r, w, mat = M.tyre, on = M.hub) {
  const g = new THREE.Group();
  mesh(wheelGeo(r, w), mat, [0, 0, 0], [0, 0, 0], g);
  mesh(hubGeo(r, w), on, [0, 0, 0], [0, 0, 0], g);
  for (let i = 0; i < 3; i++) mesh(box(0.02, r * 1.5, w * 0.28), M.steel, [0, 0, 0], [i * Math.PI / 3, 0, 0], g);
  g.userData.roll = 0;
  return g;
}

/* ------------------------------- the models ------------------------------- */
/**
 * The rides are downloaded CC0 models now (see src/glb.js and public/assets/LICENSES.md), stood on
 * their own wheels and fitted to numbers measured off the files themselves (tools/glb-info.py and the
 * headless probe): the bar, the seat, the deck and the footrests are where the model puts them, and
 * the rider's pose is fitted to those points rather than the other way round.
 */
const MODELS = {
  // zOff nudges the model along its own nose so that its bar / seat lands exactly where the rider's
  // hands and feet can actually reach (measured, see the note above)
  scooter: { key: 'scooter', fit: 'z', size: 1.10, zOff: 0.08 },
  quad: { key: 'quadBike', fit: 'z', size: 1.95, zOff: 0.07 },
  hover: { key: 'hovercraft', fit: 'z', size: 4.40, zOff: 0.95 },
};

/** a slim steel control column, so the pilot has something real to hold (the model's own rails are
 *  out at the gunwale, past the end of an arm) */
function tiller(barAt) {
  const g = new THREE.Group();
  const steel = new THREE.MeshLambertMaterial({ color: 0x8e979b });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2b2d2e });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, barAt.y - 0.76 + 0.02, 8), steel);
  post.position.set(0, (barAt.y + 0.76) / 2, barAt.z - 0.03);
  post.rotation.x = -0.1;
  post.castShadow = true;
  g.add(post);
  // a small instrument console under the bar, so the column reads as a helm and not a stray stick
  const console_ = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.2), new THREE.MeshLambertMaterial({ color: 0x39434a }));
  console_.position.set(0, barAt.y - 0.17, barAt.z - 0.02);
  console_.rotation.x = -0.12;
  console_.castShadow = true;
  g.add(console_);
  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.045, 10), new THREE.MeshBasicMaterial({ color: 0xbfe6d8 }));
  dial.position.set(0.1, barAt.y - 0.11, barAt.z + 0.085);
  dial.rotation.x = -1.45;
  g.add(dial);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.045), steel);
  bar.position.set(0, barAt.y, barAt.z);
  bar.castShadow = true;
  bar.userData.tag = 'bar';
  g.add(bar);
  for (const s of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.11, 6), dark);
    grip.position.set(s * barAt.x, barAt.y, barAt.z);
    grip.rotation.z = Math.PI / 2;
    g.add(grip);
  }
  return g;
}

function buildRide(kind) {
  const g = new THREE.Group();
  const spec = MODELS[kind];
  const model = models.make(spec.key, { fit: spec.fit, size: spec.size });
  if (model) {
    model.position.z = spec.zOff || 0;
    model.name = 'rideBody'; // (the driver's seat swaps it for a close-up model: driverView.js)
    g.add(model);
  }
  if (kind === 'hover') g.add(tiller(VEHICLES.hover.bar));
  // wheels spin on their own nodes; the hovercraft's two duct fans turn on the blade hubs
  const wheels = model ? models.parts(model, 'wheel').filter((o) => !o.name.includes('/')) : [];
  const fans = model ? models.parts(model, 'duct-fan').filter((o) => !o.name.includes('/')) : [];
  return { group: g, wheels, steer: [], fans };
}
const BUILDERS = { scooter: () => buildRide('scooter'), quad: () => buildRide('quad'), hover: () => buildRide('hover') };

/* --------------------------------- poses --------------------------------- */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const angle = (d) => Math.atan2(Math.sin(d), Math.cos(d));
const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };

/**
 * standing on the deck, both hands on the bar (bar: 1.22 m up, 0.47 m ahead). u: where the kick is in its
 * cycle; amt: how much kicking (0 = gliding with both feet on the deck). A real kick is a long stroke:
 * reach forward beside the deck and plant, drive the leg right back while the deck knee sinks to let the foot
 * reach the ground, peel the heel up behind, then swing the leg through, bent, for the next one.
 * (legs: negative = forward; knees: positive = bent)
 */
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
function scooterPose(u, lean, amt) {
  let hip, knee;
  if (u < 0.12) { const t = sstep(0, 0.12, u); hip = mix(-0.28, -0.46, t); knee = mix(0.8, 0.38, t); } // reach, plant
  else if (u < 0.56) { const t = sstep(0.12, 0.56, u); hip = mix(-0.46, 0.66, t); knee = mix(0.38, 0.1, t); } // drive back
  else if (u < 0.72) { const t = sstep(0.56, 0.72, u); hip = mix(0.66, 0.6, t); knee = mix(0.1, 0.95, t); } // heel up
  else { const t = sstep(0.72, 1, u); hip = mix(0.6, -0.28, t); knee = mix(0.95, 0.8, t); } // swing through
  const sink = Math.sin(clamp((u - 0.06) / 0.56, 0, 1) * Math.PI) * amt; // the deck knee gives while the foot is down
  return { ...STAND,
    drop: -0.03 - 0.07 * sink, lean: 0.11 + 0.07 * sink + lean, twist: -0.04 + 0.07 * mix(0, hip, amt),
    legL: -0.22 - 0.04 * sink, kneeL: 0.22 + 0.32 * sink,
    legR: mix(0.1, hip, amt), kneeR: mix(0.18, knee, amt),
    armLX: -1.9, armRX: -1.9, elbowL: -0.2 - 0.12 * sink, elbowR: -0.2 - 0.12 * sink, armLZ: 0.15, armRZ: -0.15,
    headX: 0.04,
  };
}
/** astride the quad bike: knees up, feet on the pegs, hands on the bars */
function quadPose(bump, lean) {
  return { ...STAND,
    drop: -0.45 + bump, back: -0.16, lean: 0.2 + lean, twist: -0.05 + lean * 0.6,
    legL: -1.15, legR: -1.08, kneeL: 1.32, kneeR: 1.24,
    armLX: -1.9, armRX: -1.9, elbowL: -0.2, elbowR: -0.2, armLZ: 0.2, armRZ: -0.2,
    headX: 0.03,
  };
}
/** standing on the stern deck, a hand on each rail */
function hoverPose(bob, lean) {
  return { ...STAND,
    drop: -0.06 + bob, lean: 0.12 + lean, twist: -0.04 + lean * 0.8,
    legL: -0.16, legR: -0.13, kneeL: 0.3, kneeR: 0.27,
    armLX: -0.6, armRX: -0.6, elbowL: -0.2, elbowR: -0.2, armLZ: 0.1, armRZ: -0.1,
    headX: 0.05,
  };
}


/* ------------------------------- the system ------------------------------- */

/**
 * build: the work gauge (work.js). mountOnSummon: the game's way — calling a ride fills the gauge for a
 * moment, then you are on it where you stand; stepping off stows it. Without them (the tests) a summoned
 * ride is parked beside you at once, to walk up to and board.
 */
export function createVehicles({ scene, P, progress, world, fires, fx, build = null, mountOnSummon = false, ownSpeed = () => 0, gifts = { call: () => 0, beam: () => 1 } }) {
  /** a ride's top speed: its own, plus the rider's own (ownSpeed, m/s: how fast they run on foot) */
  const topOf = (D) => D.speed + Math.max(0, ownSpeed() || 0);
  const wake = createWake(scene); // a hovercraft's water (wake.js)
  /** a hovercraft over open water: its trail, the ring its skirt's air beats on the water, the spray */
  const hoverWater = (kind, x, z, hdg, spd, turn, dt, key) => {
    const D = VEHICLES[kind];
    if (!D.amphibious || sample(x, z).h > -0.25) return;
    // the craft's own middle, not the ride's origin: the model sits zOff ahead of it (MODELS), and a ring
    // centred on the origin hung out behind the stern like a shadow
    const zo = (MODELS[kind] && MODELS[kind].zOff) || 0;
    wake.emit({ x: x + Math.sin(hdg) * zo, z: z + Math.cos(hdg) * zo, hdg, speed: spd, halfL: D.hull.l * 1.35, halfW: D.hull.w * 1.3, top: topOf(D), turn, hover: true }, dt, key);
  };
  const els = new Map();
  const el = (id) => {
    if (!els.has(id)) {
      const d = document.getElementById(id);
      if (d) els.set(id, d);
    }
    return els.get(id);
  };


  let ride = null; // { kind, g, x, z, y, hdg, spd, kick, bump, seed, wheels, steer, fans }
  let aboard = false;
  let decks = null; // (x, z, y) → a bridge's planks there for a ride at height y, or null (the timber bridges by the plazas: bridges.js rideAt)
  /** the ground for a ride at height y: the land, or a bridge's planks over it */
  const land = (x, z, y = Infinity) => { const h = sample(x, z).h, d = decks ? decks(x, z, y) : null; return d === null ? h : Math.max(h, d); };
  let gate = null; // (x, z, y) → '' or a reason the ride may not go there (hunting.js: a hunting ground below Lv.6)
  let carried = null; // () → true while something else bears one along (a dolphin: main.js)
  let indoors = null; // () → true while inside a home (main.js): no ride is called up there
  let summonKey = 'scooter', lastLvl = progress.state.lvl || 1, blockSay = 0, sayReason = '', dustT = 0;

  const list = (id) => VEHICLES[id];
  const heard = () => { const c = progress.state.craft; return (c && c.folk && c.folk.done) || {}; };
  const unlocked = (id) => (id === 'buggy' ? buggyMine(progress.state.lvl || 1, heard()) : (progress.state.lvl || 1) >= VEHICLES[id].lvl);
  const byFavour = (id) => id === 'buggy' && !!heard()[FAVOUR_ERA];
  /** the circles a ride's hull is made of, [ahead, r]: one round the origin unless the kind lists its own */
  const bodyOf = (D) => D.body || [[0, D.radius]];
  /** gather the solids near the hull (around its middle, so a long nose still finds the tree ahead of it) */
  function solidsFor(D, x, z, hdg, out) {
    const b = bodyOf(D), mid = (b[0][0] + b[b.length - 1][0]) / 2;
    world.solidsNear(x + Math.sin(hdg) * mid, z + Math.cos(hdg) * mid, out);
    if (fires) for (const f of fires.colliders()) out.push(f);
    return out;
  }
  /** how far solid s is into the hull at (x, z) facing hdg, in metres (0 or less: not touching) */
  function bodyDepth(D, x, z, hdg, s) {
    const sh = Math.sin(hdg), ch = Math.cos(hdg);
    let d = -Infinity;
    for (const [lz, r] of bodyOf(D)) d = Math.max(d, r + (s.r || 0.4) - Math.hypot(s.x - (x + sh * lz), s.z - (z + ch * lz)));
    return d;
  }
  /** does solid s stop the hull at (x, z, hdg)? A ride already pressed into one (knocked there, or the nose
   *  swung round) may always ease back out of it, just never further in */
  const bodyHits = (D, x, z, hdg, s, v) => {
    const d = bodyDepth(D, x, z, hdg, s);
    return d > 0 && !(v && d <= bodyDepth(D, v.x, v.z, v.hdg, s) - 1e-4);
  };
  const hullPts = (D) => [[0, D.hull.l], [0, -D.hull.l], [D.hull.w, 0], [-D.hull.w, 0], [0, 0]];

  /** the highest ground under the hull at (x, z) facing hdg */
  function topAt(kind, x, z, hdg, y = Infinity) {
    const D = VEHICLES[kind], c = Math.cos(hdg), s = Math.sin(hdg);
    let top = -Infinity;
    for (const [lx, lz] of hullPts(D)) { const hx = x + lx * c + lz * s, hz = z - lx * s + lz * c; top = Math.max(top, land(hx, hz, y), skinGround(hx, hz)); } // (and the great falls' rock, as it is drawn: fallsCliff.js)
    return top;
  }

  /** is a ride of this kind clear to stand at (x, z) facing hdg? '' when it is */
  function room(kind, x, z, hdg, fromY) {
    const D = VEHICLES[kind];
    const at = fromY === undefined ? P.y : fromY, top = topAt(kind, x, z, hdg, at);
    if (gate && gate(x, z, at) === 'rail') return 'rail';
    if (!D.amphibious && (top < -D.wade || land(x, z, at) < -D.wade)) return 'water'; // its own wheels must stay out of it
    const here = fromY === undefined ? top : fromY;
    const rise = top - here;
    if (rise > D.stepUp) return 'wall';
    if (rise > 0) {
      // measured over the hull's front, so a long buggy feels the hill before its nose does
      const ahead = topAt(kind, x + Math.sin(hdg) * GRADE_E, z + Math.cos(hdg) * GRADE_E, hdg, at);
      if ((ahead - top) / GRADE_E > D.climb) return 'steep';
    }
    if (fromY !== undefined && here - top > D.drop) return 'cliff';
    // trunks, boulders, campfires: pushed out of, never through
    const solids = solidsFor(D, x, z, hdg, []);
    for (const s of solids) {
      if (s.top !== undefined && s.top !== Infinity && s.top < top + 0.25) continue; // low enough to roll over
      if (bodyHits(D, x, z, hdg, s)) return 'rock'; // trunks, boulders, campfires: nose first, never through
    }
    return '';
  }

  /** ground height to sit on: terrain, or the water's surface for a hovercraft over the sea */
  const baseAt = (kind, x, z, y = P.y) => (VEHICLES[kind].amphibious ? Math.max(land(x, z, y), WATER_LEVEL + 0.02) : land(x, z, y));

  function make(kind, x, z, hdg) {
    const built = BUILDERS[VEHICLES[kind].art]();
    built.group.rotation.order = 'YXZ';
    const lamps = LAMPED.has(kind) ? addLamps(built.group) : null;
    scene.add(built.group);
    return {
      kind, x, z, hdg, spd: 0, turnLean: 0, kick: 0, bump: 0, seed: Math.random() * 10,
      g: built.group, wheels: built.wheels, steer: built.steer, fans: built.fans, lamps,
      y: baseAt(kind, x, z) + VEHICLES[kind].clearance,
    };
  }

  /* ---------- headlights (buggy and hovercraft) ----------
     Not a real light (another lamp in the scene would make every material dearer to draw): two glowing lamps
     on the nose, a soft beam of light ahead and a pool of light on the ground (or the water) where it lands. */
  function addLamps(group) {
    const box = new THREE.Box3().setFromObject(group);
    const front = box.max.z - 0.05, back = box.min.z + 0.05, y = box.min.y + (box.max.y - box.min.y) * 0.42, half = Math.max(0.18, box.max.x * 0.5);
    const lamps = new THREE.Group();
    const glares = [];
    for (const sx of [-1, 1]) {
      const bulb = new THREE.Mesh(LAMP_BULB, LAMP_MAT.bulb);
      bulb.position.set(sx * half, y, front);
      const glare = new THREE.Sprite(LAMP_MAT.glare); glare.position.set(sx * half, y, front + 0.06); glare.scale.setScalar(1.1); glare.renderOrder = 6;
      const tail = new THREE.Mesh(LAMP_BULB, LAMP_MAT.tail); tail.scale.setScalar(0.7); tail.position.set(sx * half * 0.95, y + 0.05, back);
      const tg = new THREE.Sprite(LAMP_MAT.tailGlare); tg.position.set(sx * half * 0.95, y + 0.05, back - 0.05); tg.scale.setScalar(0.55); tg.renderOrder = 6;
      lamps.add(bulb, glare, tail, tg);
      glares.push(glare);
    }
    const beam = new THREE.Mesh(LAMP_BEAM, LAMP_MAT.beam);
    beam.position.set(0, y, front);
    lamps.add(beam);
    lamps.visible = false;
    group.add(lamps);
    const pool = new THREE.Mesh(LAMP_POOL, LAMP_MAT.pool);
    pool.visible = false; pool.renderOrder = 2;
    scene.add(pool);
    return { group: lamps, pool, on: false, glares, front, y };
  }
  // one real light for the headlamps (always in the scene, dark when off, so turning it on costs no shader rebuild):
  // it lights the ground, the trees and anything standing in the road
  const head = new THREE.SpotLight(0xfff0d6, 0, 42, 0.48, 0.6, 1.25);
  head.castShadow = false;
  scene.add(head, head.target);
  let lampK = 1;
  function setLamps(v, on) {
    if (!v || !v.lamps) return false;
    v.lamps.on = on; v.lamps.group.visible = on; v.lamps.pool.visible = on;
    if (!on) head.intensity = 0;
    return true;
  }
  /** where the light lands, a few metres ahead on the ground or the water */
  function poolStep(v) {
    if (!v || !v.lamps || !v.lamps.on) return;
    // the light itself: from the nose, reaching out ahead
    const sh = Math.sin(v.hdg), ch = Math.cos(v.hdg), fy = v.y + v.lamps.y * 0.8 + 0.3;
    head.position.set(v.x + sh * v.lamps.front, fy, v.z + ch * v.lamps.front);
    const far = gifts.beam(); // (a headlamp out of the bag: further, and as bright out there)
    head.distance = 42 * far; head.target.position.set(v.x + sh * 14 * far, fy - 1.6, v.z + ch * 14 * far);
    head.intensity = (26 + 70 * lampK) * far * far;
    BEAM_U.uTime.value = performance.now() / 1000;
    const d = 6.5, x = v.x + Math.sin(v.hdg) * d, z = v.z + Math.cos(v.hdg) * d;
    const h = Math.max(land(x, z, v.y), VEHICLES[v.kind].amphibious ? WATER_LEVEL : -Infinity);
    v.lamps.pool.position.set(x, h + 0.08, z);
    v.lamps.pool.rotation.set(-Math.PI / 2, v.hdg, 0, 'YXZ'); // lying flat, its long axis along the heading
  }

  function remove() {
    if (!ride) return;
    if (ride.lamps) { scene.remove(ride.lamps.pool); head.intensity = 0; }
    scene.remove(ride.g); // geometry and materials are per-ride or shared by kind; the GC takes them
    ride = null;
    aboard = false;
    P.riding = false;
    paint();
  }

  /* ---------- where a ride can be put down ---------- */

  /** a clear spot in front of the player (never on top of them, never in the sea) */
  function parkSpot(kind) {
    const D = VEHICLES[kind];
    const bearings = [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2, Math.PI];
    for (let r = REACH - 0.4; r <= SUMMON_REACH; r += 0.5) {
      for (const da of bearings) {
        const a = P.face + da, x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r;
        if (room(kind, x, z, a) !== '') continue;
        // level enough to stand parked (a ride left on a cliff edge would slide off in real life)
        const e = 1.1, gx = land(x + e, z, P.y) - land(x - e, z, P.y), gz = land(x, z + e, P.y) - land(x, z - e, P.y);
        if (Math.hypot(gx, gz) / (2 * e) > 0.5) continue;
        return { x, z, hdg: a };
      }
    }
    return null;
  }

  /* ---------- summoning, boarding, stepping off ---------- */

  function summon(kind = summonKey) {
    if (!VEHICLES[kind]) return false;
    if (models.has && !models.has(MODELS[VEHICLES[kind].art].key)) { // the file is still on its way (a second at start-up)
      progress.toast('Ride', tt('One moment'), tt('That ride is still loading'));
      return false;
    }
    if (!unlocked(kind)) {
      progress.toast('Ride', tt('{ride} is locked', { ride: tt(VEHICLES[kind].name) }), byFavour(kind) ? tt('Someone at the plaza will give it to you for a small favour') : tt('Unlocks at Lv.{n} · you are Lv.{lvl}', { n: VEHICLES[kind].lvl, lvl: progress.state.lvl }));
      return false;
    }
    if (aboard || (carried && carried())) { progress.toast('Ride', tt('Get off first'), tt("You're already riding")); return false; }
    if (indoors && indoors()) { progress.toast('Ride', tt('Not indoors'), tt('Step outside to ride')); return false; }
    summonKey = kind;
    if (mountOnSummon) return call(kind);
    if (ride && ride.kind === kind) { // already out: bring it to your side
      const spot = parkSpot(kind);
      if (!spot) { progress.toast('Ride', tt('No room here'), tt('Try a few steps into the open')); return false; }
      ride.x = spot.x; ride.z = spot.z; ride.hdg = spot.hdg; ride.spd = 0;
      ride.y = baseAt(kind, ride.x, ride.z) + VEHICLES[kind].clearance;
      place(ride, 0);
      progress.toast('Ride', tt('{ride} brought over', { ride: tt(VEHICLES[kind].name) }), '');
      return true;
    }
    const spot = parkSpot(kind);
    if (!spot) { progress.toast('Ride', tt('No room here'), tt('Try a few steps into the open')); return false; }
    if (ride) remove(); // one ride out at a time: the last one goes back in the bag of tricks
    ride = make(kind, spot.x, spot.z, spot.hdg);
    place(ride, 0);
    P.face = spot.hdg;
    if (kind === 'hover') fx.splash(ride.x, ride.y + 0.1, ride.z, 6);
    progress.toast('Ride', tt('{ride} ready', { ride: tt(VEHICLES[kind].name) }), '');
    progress.gain(3);
    paint();
    return true;
  }

  /** the kick scooter hops (the other rides don't): true when it left the ground */
  const HOP_V = 4.6, HOP_G = 18;
  function hop() {
    if (!aboard || !ride || ride.kind !== 'scooter' || ride.hopY > 0.02 || ride.hopV) return false;
    ride.hopV = HOP_V; ride.hopY = 0.001;
    return true;
  }

  /** the game's summon: a few seconds behind the gauge, then you're on it, right where you stand */
  let calling = null;
  function call(kind) {
    if (calling) return false;
    if (P.swim && !VEHICLES[kind].amphibious) { progress.toast('Ride', tt('Get out of the water first'), tt('Call it from dry ground')); return false; }
    if (P.deck === 'rope') { progress.toast('Rope bridge', tt('Not on the rope bridge'), tt('Step onto firm ground first')); return false; }
    const here = !room(kind, P.x, P.z, P.face) ? { x: P.x, z: P.z, hdg: P.face } : null;
    if (!here && !parkSpot(kind)) { progress.toast('Ride', tt('No room here'), tt('Try a few steps into the open')); return false; }
    const D = VEHICLES[kind];
    const arrive = () => {
      calling = null;
      const spot = (!room(kind, P.x, P.z, P.face) && { x: P.x, z: P.z, hdg: P.face }) || parkSpot(kind);
      if (!spot) { progress.toast('Ride', tt('No room here'), tt('Try a few steps into the open')); return; }
      if (ride) remove();
      ride = make(kind, spot.x, spot.z, spot.hdg);
      place(ride, 0);
      fx.smoke(ride.x, ride.y + 0.2, ride.z, 6, 0xd8ccb4);
      if (kind === 'hover') fx.splash(ride.x, ride.y + 0.1, ride.z, 6);
      progress.gain(3);
      board(ride);
    };
    if (!build || !build.start) { arrive(); return true; }
    const ok = build.start({ label: tt('Calling the {ride}', { ride: tt(D.name).toLowerCase() }), secs: (kind === 'scooter' && gifts.call()) || SUMMON_SECS[kind], done: arrive, onCancel: () => { calling = null; }, compact: true });
    if (!ok) { progress.toast('Ride', tt('Your hands are full'), tt('Finish what you are doing first')); return false; }
    calling = kind; build.anchor(P.x, P.z);
    P.vx = P.vz = 0;
    paint();
    return true;
  }

  function nearVehicle() {
    if (!ride || aboard) return null;
    return Math.hypot(ride.x - P.x, ride.z - P.z) <= REACH ? ride : null;
  }

  function board(v = nearVehicle()) {
    if (!v || aboard) return false;
    if (P.swim && !VEHICLES[v.kind].amphibious) { progress.toast('Ride', tt('Get out of the water first'), tt('Wade to the bank to get on')); return false; }
    const D = VEHICLES[v.kind];
    aboard = true;
    P.riding = true;
    P.swim = false; P.grounded = true; P.vy = 0;
    seatRider(v);
    P.vx = Math.sin(v.hdg) * v.spd; P.vz = Math.cos(v.hdg) * v.spd;
    paint();
    return true;
  }

  /** a spot beside the ride on dry, clear ground (else in front, else you wade) */
  function stepSpot(v) {
    const D = VEHICLES[v.kind];
    const side = v.hdg + Math.PI / 2;
    const order = [
      [side, D.hull.w + 0.8], [v.hdg + Math.PI - Math.PI / 2, D.hull.w + 0.8],
      [v.hdg, D.hull.l + 0.9], [v.hdg + Math.PI, D.hull.l + 0.9],
    ];
    for (const [a, r] of order) {
      const x = v.x + Math.sin(a) * r, z = v.z + Math.cos(a) * r;
      if (gate && gate(x, z, v.y) === 'rail') continue; // (nor over a bridge's rail)
      const h = land(x, z, v.y);
      if (h < -0.25 && !VEHICLES[v.kind].amphibious) continue; // don't step into the sea off a scooter
      const solids = [];
      world.solidsNear(x, z, solids);
      let blocked = false;
      for (const s of solids) if ((s.x - x) ** 2 + (s.z - z) ** 2 < (0.5 + (s.r || 0.4)) ** 2 && !(s.top !== Infinity && s.top < h + 0.2)) { blocked = true; break; }
      if (blocked) continue;
      return { x, z, h };
    }
    const a = v.hdg + Math.PI / 2, r = D.hull.w + 0.8;
    const x = v.x + Math.sin(a) * r, z = v.z + Math.cos(a) * r;
    if (gate && gate(x, z, v.y) === 'rail') return { x: v.x, z: v.z, h: land(v.x, v.z, v.y) }; // (no room to either side on a bridge: where it stood)
    return { x, z, h: land(x, z, v.y) };
  }

  /** step off, and the ride is stowed away again: nothing is left standing in the field */
  function dismount() {
    if (!aboard || !ride) return false;
    const v = ride;
    const s = stepSpot(v);
    aboard = false;
    P.riding = false;
    P.tiltX = P.tiltZ = 0; // feet on the ground again: upright
    P.x = s.x; P.z = s.z;
    P.y = Math.max(s.h, SWIM_Y);
    P.swim = s.h < SWIM_DEPTH;
    P.grounded = !P.swim; P.vy = 0; P.vx = P.vz = 0;
    v.spd = 0;
    remove(); // folded away, not parked: summon it again with V
    paint();
    return true;
  }

  /* ---------- the physics of riding ---------- */

  /** the rider sits on the deck and tips with the hull: up a slope, across a camber, into a turn */
  const _seat = new THREE.Vector3();
  function seatRider(v) {
    const D = VEHICLES[v.kind];
    _seat.set(0, D.deck, 0).applyQuaternion(v.g.quaternion);
    P.x = v.x + _seat.x; P.y = v.y + (v.hopY || 0) + _seat.y; P.z = v.z + _seat.z;
    P.face = v.hdg;
    P.tiltX = -(v.pitch || 0); P.tiltZ = v.roll || 0; // the same angles the hull was given (and the same order)
  }

  /** put the body on its hull, following the ground under it (never below it) */
  function place(v, dt) {
    const D = VEHICLES[v.kind];
    const from = dt <= 0 ? P.y : v.y, target = baseAt(v.kind, v.x, v.z, from) + D.clearance;
    const top = topAt(v.kind, v.x, v.z, v.hdg, from);
    const rest = Math.max(target, top + D.clearance);
    if (dt <= 0) v.y = rest;
    // up a rise: quick, but eased (a hard snap reads as a jolt), and never more than a few cm into it
    else if (rest > v.y) v.y = Math.max(rest - 0.04, v.y + (rest - v.y) * Math.min(1, dt * 22));
    else v.y += Math.max((rest - v.y) * Math.min(1, dt * 9), -dt * (D.amphibious ? 6 : 14)); // settle down a slope
    // pitch and roll read the ground under and a little beyond the axles (a wider footprint rides over
    // small bumps), and the hull eases into them like it has suspension
    const c = Math.cos(v.hdg), s = Math.sin(v.hdg), hf = D.hull.l * 1.3, hw = D.hull.w * 1.3;
    const front = land(v.x + s * hf, v.z + c * hf, v.y), back = land(v.x - s * hf, v.z - c * hf, v.y);
    const left = land(v.x - c * hw, v.z + s * hw, v.y), right = land(v.x + c * hw, v.z - s * hw, v.y);
    const pitch = Math.atan2(front - back, hf * 2) * (D.amphibious ? 0.5 : 0.75);
    const roll = Math.atan2(right - left, hw * 2) * 0.55 - clamp(-v.turnLean * 0.5, -0.1, 0.1);
    const k = dt <= 0 ? 1 : Math.min(1, dt * (D.amphibious ? 3 : 6));
    v.pitch = (v.pitch || 0) + (pitch - (v.pitch || 0)) * k;
    v.roll = (v.roll || 0) + (roll - (v.roll || 0)) * k;
    // a hop (the kick scooter): a little ballistic lift on top of where the ground puts it
    if (v.hopV || v.hopY) {
      v.hopV -= HOP_G * Math.max(dt, 0); v.hopY += v.hopV * Math.max(dt, 0);
      if (v.hopY <= 0) { if (v.hopV < -2) fx.smoke(v.x, v.y + 0.05, v.z, 3, 0xd8ccb4); v.hopY = 0; v.hopV = 0; }
    }
    v.g.position.set(v.x, v.y + (v.hopY || 0), v.z);
    v.g.rotation.set(-v.pitch, v.hdg, v.roll);
    poolStep(v);
  }

  function say(v, reason) {
    const D = VEHICLES[v.kind], now = performance.now();
    if (reason === sayReason && now - blockSay < BLOCK_SAY * 1000) return;
    sayReason = reason; blockSay = now;
    const msg = {
      water: ['Deep water', tt('The {ride} stays on dry land', { ride: tt(D.name).toLowerCase() })],
      steep: ['Too steep', tt("The {ride} can't climb that", { ride: tt(D.name).toLowerCase() })],
      wall: ['A wall of ground', tt('Turn aside and find a gentler way up')],
      cliff: ['A drop', tt('The ground falls away · find another way down')],
      rock: ['Blocked', tt('A tree or a boulder is in the way')],
      rail: ['Wooden bridge', tt('Mind the rail')],
      bridge: ['Rope bridge', tt('Too narrow for a ride · cross it on foot')],
      zone: ['Hunting ground', tt('Too dangerous for you yet · it opens at Lv.6')],
    }[reason];
    if (msg) progress.toast(msg[0], msg[1], '');
  }

  /** can the ride be at (x, z) heading hdg? '' when yes */
  function clear(v, x, z, hdg) {
    const D = VEHICLES[v.kind];
    if (gate) { const g = gate(x, z, v.y); if (g) return g; } // (a bridge's rails;) a hunting ground you are not ready for
    const top = topAt(v.kind, x, z, hdg, v.y);
    if (!D.amphibious && (top < -D.wade || land(x, z, v.y) < -D.wade)) return 'water';
    const rise = top - v.y;
    if (rise > D.stepUp) return 'wall';
    if (rise > 0) {
      const ahead = topAt(v.kind, x + Math.sin(hdg) * GRADE_E, z + Math.cos(hdg) * GRADE_E, hdg, v.y);
      if ((ahead - top) / GRADE_E > D.climb) return 'steep';
    }
    if (v.y - top > D.drop) return 'cliff';
    const solids = solidsFor(D, x, z, hdg, []);
    for (const s of solids) {
      if (s.top !== undefined && s.top !== Infinity && s.top < top + 0.25) continue;
      if (bodyHits(D, x, z, hdg, s, v)) return 'rock'; // trunks, boulders, campfires: nose first, never through
    }
    return '';
  }

  /** step forward along hdg by dist, sliding along whatever stops it */
  function advance(v, dist) {
    const sx = Math.sin(v.hdg) * dist, sz = Math.cos(v.hdg) * dist;
    let reason = clear(v, v.x + sx, v.z + sz, v.hdg);
    if (!reason) { v.x += sx; v.z += sz; return ''; }
    // a glancing hit: slip along the x or z axis instead of stopping dead
    const ax = clear(v, v.x + sx, v.z, v.hdg);
    if (!ax) { v.x += sx; return ''; }
    const az = clear(v, v.x, v.z + sz, v.hdg);
    if (!az) { v.z += sz; return ''; }
    if (ax !== reason) reason = ax;
    else if (az !== reason) reason = az;
    v.spd *= 0.25;
    return reason;
  }

  function drive(dt, wish) {
    const v = ride, D = VEHICLES[v.kind];
    const mag = wish ? Math.min(1, wish.mag || 0) : 0;
    let turn = 0;
    if (mag > 0.08) {
      const want = Math.atan2(wish.x, wish.z);
      let d = angle(want - v.hdg);
      const moving = Math.min(1, Math.abs(v.spd) / D.speed);
      const rate = D.turn * (0.55 + 0.45 * moving); // a still ride turns on the spot, a flying one banks wide
      const maxStep = rate * dt;
      // the bars come round with a little weight: the turn rate eases toward what the stick asks, never jerks
      const want2 = clamp(d, -maxStep, maxStep) * (D.seat === 'sit' ? 1 : 0.9) / Math.max(dt, 1e-4);
      v.yawV = (v.yawV || 0) + (want2 - (v.yawV || 0)) * Math.min(1, dt * 7);
      turn = clamp(v.yawV * dt, -Math.abs(d), Math.abs(d));
      // a long hull swings its nose: turning on the spot next to a trunk stops where the nose meets it
      if (D.body && turn && clear(v, v.x, v.z, angle(v.hdg + turn)) === 'rock') { turn = 0; v.yawV = 0; }
      v.hdg = angle(v.hdg + turn);
      const pull = Math.max(0, Math.cos(d)); // thrust only where the nose points
      const reverse = Math.cos(d) < -0.55 && D.seat === 'sit';
      const bog = D.amphibious || !inSwamp(sample(v.x, v.z)) ? 1 : SWAMP_WHEELS; // wheels bog down in a swamp
      const target = (reverse ? -0.32 : 1) * topOf(D) * mag * (0.3 + 0.7 * pull) * bog;
      const uphill = Math.max(0, (topAt(v.kind, v.x + Math.sin(v.hdg) * GRADE_E, v.z + Math.cos(v.hdg) * GRADE_E, v.hdg, v.y) - v.y) / GRADE_E);
      const slope = uphill > 0.18 ? 1 / (1 + uphill * 1.1) : 1 + Math.min(0.12, -uphill * 0.12);
      v.spd += (target * slope - v.spd) * Math.min(1, dt * (Math.abs(target) > Math.abs(v.spd) ? D.accel : D.brake));
    } else {
      v.spd += (0 - v.spd) * Math.min(1, dt * D.brake);
      v.yawV = (v.yawV || 0) * Math.max(0, 1 - dt * 7);
    }
    v.spd = clamp(v.spd, -D.speed * 0.35, topOf(D));
    // the lean into a turn builds and fades over a few tenths of a second (a raw per-frame rate shivers)
    v.turnLean += (turn / Math.max(dt, 1e-4) - v.turnLean) * Math.min(1, dt * 4);

    if (Math.abs(v.spd) > 0.02) {
      const reason = advance(v, v.spd * dt);
      if (reason) { say(v, reason); v.spd *= 0.6; }
      v.lastReason = reason;
    } else v.lastReason = '';
    // knocked by another ride (bumps.js): thrown back along the knock, spinning a little, until it dies away
    if (v.kx || v.kz || v.kspin) {
      const nx = v.x + (v.kx || 0) * dt, nz = v.z + (v.kz || 0) * dt;
      if (!clear(v, nx, nz, v.hdg)) { v.x = nx; v.z = nz; } else { v.kx = 0; v.kz = 0; }
      v.hdg = angle(v.hdg + (v.kspin || 0) * dt);
      const k = Math.exp(-3.2 * dt); v.kx = (v.kx || 0) * k; v.kz = (v.kz || 0) * k; v.kspin = (v.kspin || 0) * Math.exp(-4 * dt);
      if (Math.hypot(v.kx, v.kz) < 0.05 && Math.abs(v.kspin) < 0.05) v.kx = v.kz = v.kspin = 0;
    }
    place(v, dt);

    // a ride is not a walk: it carries you, so your feet go where it goes
    seatRider(v);
    P.vx = Math.sin(v.hdg) * v.spd; P.vz = Math.cos(v.hdg) * v.spd;
    P.vy = 0; P.swim = false; P.grounded = true;

    // wheels and fans turn with the going
    for (const w of v.wheels) w.rotation.x += (v.spd * dt) / 0.26;
    for (const s of v.steer) s.rotation.y = clamp(turn / Math.max(dt, 1e-4) * 0.13, -0.42, 0.42);
    for (const f of v.fans) f.rotation.z += dt * (6 + Math.abs(v.spd) * 2.2);

    // dust off the wheels; on water a hovercraft's spray, trail and the ring under its skirt
    if (v.y < 1) hoverWater(v.kind, v.x, v.z, v.hdg, v.spd, Math.max(-2, Math.min(2, v.turnLean || 0)), dt, v);
    dustT -= dt;
    if (dustT <= 0 && Math.abs(v.spd) > 3) {
      dustT = 0.12;
      const back = v.hdg + Math.PI;
      const bx = v.x + Math.sin(back) * D.hull.l * 0.8, bz = v.z + Math.cos(back) * D.hull.l * 0.8;
      if (!(D.amphibious && v.y < 1 && sample(v.x, v.z).h < -0.2)) fx.smoke(bx, v.y + 0.12, bz, 1, 0xb5a58c); // (on water: wake.js)
    }
    return pose(v, dt);
  }

  function pose(v, dt) {
    const D = VEHICLES[v.kind];
    const leanIn = clamp((v.turnLean || 0) * -0.09 * Math.min(1, Math.abs(v.spd) / 3), -0.28, 0.28);
    if (v.kind === 'scooter') {
      // about one unhurried kick a second (a little quicker at speed): each one carries you several metres.
      // Standing still or rolling backwards, both feet stay on the deck; a kick in progress finishes its swing
      const want = v.spd > 0.3 ? 1 : 0;
      v.kickAmt = (v.kickAmt || 0) + (want - (v.kickAmt || 0)) * Math.min(1, dt * 3);
      if (v.kickAmt > 0.02) v.kick = (v.kick + dt * (0.8 + Math.max(0, v.spd) * 0.07)) % 1;
      return scooterPose(v.kick, leanIn, v.kickAmt);
    }
    if (v.kind === 'buggy') {
      // body rolls a little over the ground under the wheels
      const bump = Math.sin(performance.now() * 0.009 + v.seed) * 0.012 * Math.min(1, Math.abs(v.spd) / 4);
      return quadPose(bump, leanIn);
    }
    const bob = Math.sin(performance.now() * 0.0035 + v.seed) * 0.02 + Math.sin(performance.now() * 0.011 + v.seed) * 0.008 * Math.min(1, Math.abs(v.spd) / 5);
    return hoverPose(bob, leanIn);
  }

  /* ---------- the Ride panel ---------- */

  const btn = el('rideBtn'), menu = el('rideMenu');
  const shortName = (kind) => tt(kind === 'scooter' ? 'Scooter' : kind === 'buggy' ? 'Buggy' : 'Hover');

  function paint() {
    if (btn) {
      btn.textContent = aboard && ride ? shortName(ride.kind) : tt('Ride');
      btn.classList.toggle('on', aboard);
    }
    if (menu && !menu.hidden) renderMenu();
  }

  let away = null; // () => the rides of where you are instead, or null (the other side of a sky lens)
  function items() {
    { const a = away && away(); if (a) return a.items(); }
    return VEHICLE_ORDER.map((kind) => {
      const D = VEHICLES[kind];
      const name = tt(D.name);
      if (!unlocked(kind)) return [kind, name, byFavour(kind) ? tt('Help someone at the plaza') : tt('Unlocks at Lv.{n}', { n: D.lvl }), true];
      if (calling) return [kind, name, tt(calling === kind ? 'On its way…' : 'One ride at a time'), true];
      if (aboard) {
        if (ride && ride.kind === kind) return [kind, name, tt('Riding · {v} km/h · tap to get off', { v: Math.round(Math.abs(ride.spd) * 3.6) }), false];
        return [kind, name, tt('Get off this ride first'), true];
      }
      if (ride && ride.kind === kind) {
        const d = Math.round(Math.hypot(ride.x - P.x, ride.z - P.z));
        return [kind, name, d <= REACH ? tt('Right here · get on') : tt('{d} m away · tap to bring it over', { d }), false];
      }
      return [kind, name, mountOnSummon ? tt('{blurb} · ready in {s} s', { blurb: tt(D.blurb), s: SUMMON_SECS[kind] }) : tt(D.blurb), false];
    });
  }

  function renderMenu() {
    if (!menu) return;
    menu.innerHTML = items().map(([k, b, sm, off]) => `<button class="mi" data-ride="${k}" data-sm="${sm.replace(/"/g, '&quot;')}"${off ? ' disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${RIDE_ICON[k] || ''}</svg><span><b>${b}</b><small>${sm}</small></span></button>`).join('');
  }

  function setMenu(open) {
    if (!menu) return;
    if (open) { renderMenu(); if (el('campMenu')) el('campMenu').hidden = true; if (el('emoteMenu')) el('emoteMenu').hidden = true; }
    menu.hidden = !open;
    if (btn) btn.setAttribute('aria-expanded', open);
  }

  if (menu) menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ride]');
    if (!b || b.disabled) return;
    const kind = b.dataset.ride;
    setMenu(false);
    { const a = away && away(); if (a) { a.pick(kind); return; } }
    if (aboard && ride && ride.kind === kind) dismount();
    else summon(kind);
  });

  /* ---------- unlocks and the loop ---------- */

  function checkUnlocks() {
    const lvl = progress.state.lvl || 1;
    if (lvl === lastLvl) return;
    for (const kind of VEHICLE_ORDER) {
      const D = VEHICLES[kind]; // (the scooter: the notice of Lv.2 itself tells of it, firstTips.js)
      if (D.lvl > lastLvl && D.lvl <= lvl && kind !== 'scooter' && !(kind === 'buggy' && (byFavour(kind) || heard().first1))) progress.toast('New ride', tt(D.name), tt('Unlocked at Lv.{n} · call it from Ride', { n: D.lvl }));
    }
    if (UFO_LVL > lastLvl && UFO_LVL <= lvl) progress.toast('New ride', 'UFO', tt('Unlocked at Lv.{n} · call it on the other side of a sky lens', { n: UFO_LVL }));
    lastLvl = lvl;
    if (menu && !menu.hidden) renderMenu();
  }

  return {
    get riding() { return aboard; },
    /** you, and the ride you are on, are moved so far on the map (round the ring of the blossom hills: curl/loop.js) */
    shift(dx, dz) { if (aboard && ride) { ride.x += dx; ride.z += dz; ride.g.position.x += dx; ride.g.position.z += dz; } },
    /** the ride you are on has headlights (buggy, hovercraft), and whether they are on */
    get hasLamps() { return aboard && !!ride && !!ride.lamps; },
    get lampsOn() { return !!ride && !!ride.lamps && ride.lamps.on; },
    hop,
    /** what you are riding now ('' when you are not) */
    get rideKind() { return aboard && ride ? ride.kind : ''; },
    /** a stand-in for another player's ride: drawn where they are, never driven, no collisions */
    ghost(kind) {
      const D = VEHICLES[kind];
      if (!D) return null;
      const built = BUILDERS[D.art]();
      built.group.rotation.order = 'YXZ';
      scene.add(built.group);
      const v = { kind, spd: 0, turnLean: 0, kick: 0, kickAmt: 0, seed: Math.random() * 10 };
      return {
        place(q, dt) {
          v.spd = q.v;
          built.group.position.set(q.x, q.y - D.deck, q.z);
          built.group.rotation.set(0, q.f, 0);
          for (const w of built.wheels) w.rotation.x += (v.spd * dt) / 0.26;
          for (const f of built.fans) f.rotation.z += dt * (6 + Math.abs(v.spd) * 2.2);
          if (q.y - D.deck < 1) hoverWater(kind, q.x, q.z, q.f, q.v || 0, 0, dt, v); // (not up on a bridge over it)
          return pose(v, dt);
        },
        /** parked: on its wheels at (x, y, z), its nose toward f */
        stand(x, y, z, f) { built.group.position.set(x, y, z); built.group.rotation.set(0, f, 0); },
        show(on) { built.group.visible = on; },
        dispose() { scene.remove(built.group); },
      };
    },
    toggleLamps() { return aboard && ride ? setLamps(ride, !ride.lamps?.on) : false; },
    setGate(f) { gate = f; },
    /** f(x, z, y): the planks of a bridge a ride at height y may go over, or null */
    setDecks(f) { decks = f; },
    /** f(): what is ridden where you are now ({ items(), pick(kind) }), or null: these */
    setAway(f) { away = f; },
    /** f(): true while you are inside a home (a house's room, an igloo): no ride is called up there */
    setIndoors(f) { indoors = f; },
    setCarried(f) { carried = f; },
    /** how strong the light reads: faint by day, bright at night (0..1) */
    lampGlow(k) { lampK = k; BEAM_U.uK.value = 0.25 + 0.95 * k; LAMP_MAT.pool.opacity = 0.12 + 0.5 * k; LAMP_MAT.glare.opacity = 0.45 + 0.55 * k; },
    /** where the headlamps' light lands (for the grass), or null */
    get lampSpot() { return ride && ride.lamps && ride.lamps.on ? ride.lamps.pool.position : null; },
    /** a ride is being called (the gauge is filling) */
    get calling() { return calling; },
    /** may you call it (its level reached, or it was given to you) */
    has: unlocked,
    /** its model is here to be drawn */
    loaded: (kind) => !models.has || models.has(MODELS[VEHICLES[kind].art].key),
    get vehicle() { return ride; },
    get list() { return VEHICLE_ORDER.map((id) => ({ ...VEHICLES[id], id, unlocked: unlocked(id), out: !!ride && ride.kind === id })); },
    /** solid hulls to walk into: [{ x, z, r }] (physics) */
    colliders() {
      if (!ride || aboard) return []; // aboard, the ride carries you: no pushing out of your own seat
      const D = VEHICLES[ride.kind], out = [];
      const c = Math.cos(ride.hdg), s = Math.sin(ride.hdg);
      const parts = D.body || [[D.hull.l * 0.7, D.radius * 0.75], [0, D.radius], [-D.hull.l * 0.7, D.radius * 0.75]];
      for (const [lz, r] of parts) out.push({ x: ride.x + lz * s, z: ride.z + lz * c, r });
      return out;
    },
    summon, board, dismount, nearVehicle,
    /** after a save loads: take the level as read, without a burst of unlock messages */
    syncLevel() { lastLvl = progress.state.lvl || 1; },
    get unlocked() { return VEHICLE_ORDER.filter(unlocked); },
    /** for the Camp menu's disabled reason */
    get outName() { return ride ? VEHICLES[ride.kind].name : ''; },
    toggleMenu() { setMenu(menu ? menu.hidden : false); },
    closeMenu() { setMenu(false); },
    /** step the ride; returns the rider's pose while aboard, else null */
    update(dt, now, wish) {
      wake.update(dt);
      checkUnlocks();
      if (!ride) return null;
      if (!aboard) { // parked: settle and let the fans wind down
        place(ride, dt);
        for (const f of ride.fans) f.rotation.z += dt * 1.2;
        ride.spd += (0 - ride.spd) * Math.min(1, dt * 4);
      }
      if (aboard) return drive(dt, wish || null);
      void now;
      return null;
    },
    /** testing aid: where the ride is and how it sits */
    debug() {
      if (!ride) return null;
      const D = VEHICLES[ride.kind];
      return {
        kind: ride.kind, x: +ride.x.toFixed(2), z: +ride.z.toFixed(2), y: +ride.y.toFixed(2), hdg: +ride.hdg.toFixed(2),
        spd: +ride.spd.toFixed(2), aboard, reason: ride.lastReason || '', ground: +sample(ride.x, ride.z).h.toFixed(2), clearance: +(ride.y - sample(ride.x, ride.z).h).toFixed(2),
        top: +topAt(ride.kind, ride.x, ride.z, ride.hdg).toFixed(2), deck: D.deck,
      };
    },
  };
}
