// Bot explorers: a handful of computer-run hikers wandering the land around you, so the world never
// feels empty. They are meant to be mistaken for people: handles like a real nickname (milo_k, jun.w,
// tea_time) rather than "Explorer 1234", ordinary outfits, and a day that stops and starts — walking
// somewhere with a reason, pausing to look around, standing still over a map, running a few steps,
// hopping a rock, sitting by a fire, skimming stones or fishing at the water's edge, and picking over
// the things that grow on the ground. Come close and one may look up after a beat and wave, or say
// something short; most of the time they just carry on.
//
// Bots are local to each player (nobody else sees yours), and they're not counted as players nearby.
import * as THREE from 'three';
import { sample } from './world.js';
import { zoneAt, zonesNear } from './zones.js';
import { createCharacter, sanitize } from './character/character.js';
import { SKIN_TONES, HAIR_COLORS, IRIS_COLORS, GEAR_COLORS, EYES, HAIR, HATS, TOPS, BOTTOMS, SHOES, BODY_KEYS, forBody } from './character/parts.js';
import { EMOTES, FIRE_SIT } from './emotes.js';
import { WALK, RUN } from './physics.js';
import { t as tt } from './i18n.js';

/** handles that read like someone's own name, not a label handed out by a machine */
const HANDLES = [
  'milo_k', 'sooa', 'jun.w', 'nora99', 'kai_v', 'tea_time', 'hana.p', 'rune', 'mossy', 'sol', 'yuna_b', 'dune',
  'pip', 'elias', 'miki', 'river_j', 'tobi', 'sena', 'lew', 'gogo', 'ari', 'bory', 'cass', 'doy', 'eun_k', 'finn',
  'gyul', 'haru', 'ivo', 'jet', 'ko', 'lumi', 'momo', 'nes', 'oda', 'pia', 'rena', 'sae', 'tam', 'ugo', 'vera',
  'woo', 'yen', 'zoe_k', 'minu', 'dal', 'sori', 'ollie', 'pebble', 'noa', 'hazel', 'juno_7', 'koda', 'remy',
  'sana', 'tessa', 'vivi', 'wren', 'yul', 'ziggy', 'daon', 'hae', 'marlo', 'sloan', 'feya', 'nari', 'otto',
];
const GREET_LINES = ['hey', 'hey there', 'hi', 'oh — hey', 'morning'];
const SPOT_LINES = ['nice spot', 'quiet out here', 'good light today'];
const WATER_LINES = ['any luck?', 'nothing biting', 'saw a big one', 'cold water'];
const FIRE_LINES = ['brb', 'warm one', 'nice fire'];
const FIND_LINES = ['oh, nice', 'found some', 'these are good'];

const ONSET = ['', 'b', 'd', 'h', 'j', 'k', 'l', 'm', 'n', 'r', 's', 't', 'v', 'y'];
const VOWEL = ['a', 'e', 'i', 'o', 'u', 'ai', 'ei'];
const CODA = ['', '', 'n', 'l', 'r', 's'];

const SPAWN = [12, 50], KEEP = 260, SHOW = 110, GREET = 7;
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const chance = (p) => Math.random() < p;
const keys = (o) => Object.keys(o);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };
/** holding a folded map in both hands, head down over it */
const MAP_POSE = { ...STAND, lean: 0.12, armLX: -1.05, armRX: -1.1, armLZ: 0.16, armRZ: -0.16, elbowL: -1.45, elbowR: -1.35, headX: 0.42, drop: -0.04 };
/** a rod held out over the water */
const FISH_POSE = { ...STAND, lean: 0.06, armRX: -1.15, armLX: -1.0, armLZ: 0.2, armRZ: -0.1, elbowL: -0.45, elbowR: -0.35, headX: 0.12 };

/** a random, coherent outfit, on either body (and only what that body is offered) */
function randomLook() {
  const body = pick(BODY_KEYS), keys = (o) => forBody(o, body);
  const top = pick(keys(TOPS)), bottom = pick(keys(BOTTOMS)), shoes = pick(keys(SHOES)), hat = pick(keys(HATS));
  const acc = {};
  const bag = pick(['daypack', 'bigpack', 'campack', 'sling', null, null]);
  if (bag) acc[bag] = { c: bag === 'campack' ? 0xffffff : pick(GEAR_COLORS), c2: 0x1c1e20 };
  if (chance(0.3)) acc.phones = { c: pick([0x1c1c1e, 0xe8e4da, 0x2c4e78]) };
  if (chance(0.2)) acc[pick(['socks', 'longsocks'])] = { c: pick(GEAR_COLORS) };
  if (chance(0.12)) acc.gloves = { c: pick(GEAR_COLORS) };
  return sanitize({
    body,
    skin: pick(SKIN_TONES), eyes: pick(Object.keys(EYES)), iris: pick(IRIS_COLORS), freckles: chance(0.25),
    hair: pick(keys(HAIR)), hairColor: pick(HAIR_COLORS),
    hat: chance(0.18) ? null : hat, hatColor: HATS[hat] && HATS[hat].tex ? 0xffffff : pick(GEAR_COLORS),
    top, topColor: chance(0.5) ? TOPS[top].c : pick(GEAR_COLORS), topAccent: TOPS[top].accent,
    bottom, bottomColor: BOTTOMS[bottom].c === 0xffffff ? 0xffffff : chance(0.5) ? BOTTOMS[bottom].c : pick(GEAR_COLORS),
    shoes, shoesColor: SHOES[shoes].c, soleColor: SHOES[shoes].sole,
    acc,
  });
}

/** solid, not too steep ground a bot can stand on */
function walkable(x, z) {
  const h = sample(x, z).h;
  if (h < 0.25) return false; // water and wet sand
  const dx = sample(x + 1, z).h - h, dz = sample(x, z + 1).h - h;
  return Math.hypot(dx, dz) < 0.7;
}

/** inside a hunting ground (or just at its edge): wolves and bears — no place for a stroll, so bots keep out */
function wild(x, z) { return zonesNear(x, z, 6).length > 0; }

/** walkable and properly inland: no water within ~7 m, so a re-entering bot never appears strung along a beach */
function inland(x, z) {
  if (!walkable(x, z)) return false;
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    if (sample(x + Math.sin(a) * 7, z + Math.cos(a) * 7).h < 0.25) return false;
  }
  return true;
}

/** a land point just back from the water, and the water beyond it (null if there's none nearby) */
function shoreFrom(x, z, maxD = 55) {
  let best = null;
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2 + Math.random() * 0.2;
    let edge = null;
    for (let d = 5; d <= maxD; d += 3) {
      const h = sample(x + Math.sin(a) * d, z + Math.cos(a) * d).h;
      if (h < -0.35) { edge = d; break; }
    }
    if (edge === null) continue;
    const d = Math.max(3, edge - 3);
    const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
    if (!walkable(px, pz)) continue;
    if (!best || Math.abs(d - 18) < Math.abs(best.d - 18)) best = { x: px, z: pz, d, a };
  }
  return best;
}

export function createBots({ scene, camera, world, fx, props, count = 5 }) {
  const bots = [], labels = document.getElementById('names'), tmpV = new THREE.Vector3(), handV = new THREE.Vector3();
  const rodEuler = new THREE.Euler(-0.62, 0, 0, 'YXZ');
  const names = new Set();
  const rodGeo = new THREE.CylinderGeometry(0.012, 0.022, 1.95, 5).translate(0, 0.95, 0);
  const rodMat = new THREE.MeshLambertMaterial({ color: 0x8a5a32 });
  let started = false, rafts = null, lastRaft = null, tryRaft = 0;

  function randomName() {
    for (let i = 0; i < 40; i++) {
      let n = pick(HANDLES);
      const r = Math.random();
      if (r < 0.16) n = n.replace(/[._].*$/, '') + pick(['_', '.']) + pick(['w', 'k', 'x', 'm', 'b']);
      else if (r < 0.24) n = n.replace(/[._].*$/, '') + (10 + Math.floor(Math.random() * 90));
      if (!names.has(n)) return n;
    }
    for (let i = 0; i < 200; i++) { // everyone already taken: a made-up leaning syllable name
      let n = '';
      const syl = 2 + (Math.random() < 0.3 ? 1 : 0);
      for (let k = 0; k < syl; k++) n += pick(ONSET) + pick(VOWEL) + (k === syl - 1 ? pick(CODA) : '');
      n = n.slice(0, 9);
      n = n[0].toUpperCase() + n.slice(1);
      if (!names.has(n)) return n;
    }
    return 'traveller' + Math.floor(Math.random() * 1000);
  }

  function rename(b) {
    names.delete(b.name);
    b.name = randomName();
    names.add(b.name);
    b.label.textContent = b.name;
    b.say = ''; b.sayT = 0;
    b.label.classList.remove('say');
  }

  /** set a bot down somewhere around (px, pz): inland, apart from the others, and — when coming back in —
   *  out of shot (behind or beside the camera, or well off), so nobody pops up in front of you */
  function place(b, px, pz, unseen = false) {
    camera.getWorldDirection(tmpV);
    for (let k = 0; k < 40; k++) {
      const a = Math.random() * Math.PI * 2, r = SPAWN[0] + Math.random() * (SPAWN[1] - SPAWN[0]);
      const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
      if (!inland(x, z) || world.nearestTree(x, z, 1.2) || wild(x, z)) continue;
      if (bots.some((o) => o !== b && !o.away && Math.hypot(o.P.x - x, o.P.z - z) < 10)) continue;
      if (unseen && r < 38) {
        const dx = x - camera.position.x, dz = z - camera.position.z, d = Math.hypot(dx, dz) || 1;
        if ((dx * tmpV.x + dz * tmpV.z) / (d * Math.hypot(tmpV.x, tmpV.z) || 1) > 0.25) continue; // in front of the lens
      }
      b.P.x = x; b.P.z = z; b.P.y = sample(x, z).h; b.P.face = Math.random() * Math.PI * 2;
      b.state = 'idle'; b.t = 1 + Math.random() * 3; b.speed = 0; b.fire = null;
      b.pendingGreet = 0; b.reactIn = 0; b.lookYou = false; b.sayT = 0; b.say = ''; b.label.classList.remove('say');
      b.hopT = 0; b.pause = 0; b.blocks = 0; b.away = false;
      rename(b); // someone new each time a bot (re)appears
      if (unseen) next(b); // already on their way somewhere, not standing there to stare
      return true;
    }
    return false;
  }

  function make(px, pz) {
    const char = createCharacter(scene, { cull: true });
    char.root.visible = false;
    char.apply(randomLook()).catch(() => {});
    const label = document.createElement('div');
    label.className = 'name'; label.hidden = true;
    labels.appendChild(label);
    const rod = new THREE.Mesh(rodGeo, rodMat);
    rod.castShadow = true; rod.visible = false;
    scene.add(rod);
    const b = {
      char, label, rod, name: '', fire: null, seat: null, away: false, backT: 0, ride: null,
      P: { x: 0, y: 0, z: 0, face: 0, grounded: true, swim: false, land: 0, vy: 0, pace: 0.86 + Math.random() * 0.22 },
      state: 'idle', t: 0, tx: 0, tz: 0, speed: 0, run: false, emote: null, emoteT: 0, greeted: -99,
      sitFor: 0, pendingGreet: 0, say: '', sayT: 0, hopT: 0, pause: 0, blocks: 0,
      lookT: Math.random() * 6, after: null, water: null, stoneAt: 0, castT: 3 + Math.random() * 6,
    };
    place(b, px, pz);
    bots.push(b);
  }

  /** what this bot says when it has something to say */
  function lineFor(b) {
    if (b.fire) return pick(FIRE_LINES);
    if (b.state === 'fish' || b.state === 'shore') return pick(WATER_LINES);
    if (b.nearProp === 'ancientstone') return pick(['weird carvings', 'who made this?']);
    if (b.nearProp) return pick(FIND_LINES);
    if (chance(0.5)) return pick(SPOT_LINES);
    return pick(GREET_LINES);
  }
  function say(b, text) { b.say = tt(text); b.sayT = 3.6 + Math.random() * 1.4; }

  /** walk somewhere with a reason: a thing growing nearby, the water, or just further along */
  function pickSpot(b) {
    const near = props ? props.list.filter((p) => Math.hypot(p.x - b.P.x, p.z - b.P.z) < 55) : [];
    if (near.length && chance(0.45)) {
      const p = pick(near);
      const a = Math.random() * Math.PI * 2;
      const x = p.x + Math.sin(a) * 1.8, z = p.z + Math.cos(a) * 1.8;
      if (walkable(x, z) && !wild(x, z)) return { x, z, run: false, after: 'look', prop: p.kind };
    }
    if (chance(0.35)) {
      const s = shoreFrom(b.P.x, b.P.z);
      if (s && !wild(s.x, s.z)) return { x: s.x, z: s.z, run: false, after: chance(0.5) ? 'fish' : 'shore', water: { x: s.x + Math.sin(s.a) * 12, z: s.z + Math.cos(s.a) * 12 } };
    }
    if (chance(0.5) && world.nearestTree(b.P.x, b.P.z, 30)) { // under a tree, out of the sun
      const a = Math.random() * Math.PI * 2, d = 6 + Math.random() * 16;
      const x = b.P.x + Math.sin(a) * d, z = b.P.z + Math.cos(a) * d;
      if (walkable(x, z) && !wild(x, z)) return { x, z, run: d > 18 && chance(0.2), after: chance(0.4) ? 'look' : null };
    }
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * Math.PI * 2, d = 8 + Math.random() * 35;
      const x = b.P.x + Math.cos(a) * d, z = b.P.z + Math.sin(a) * d;
      if (walkable(x, z) && !wild(x, z)) return { x, z, run: d > 25 && chance(0.22), after: null };
    }
    return null;
  }

  /** pick what to do next */
  function next(b) {
    b.emote = null; b.nearProp = null; b.water = null;
    b.rod.visible = false;
    const r = Math.random();
    if (r < 0.17) { b.state = 'map'; b.t = 2.5 + Math.random() * 3.5; return; } // standing over a map
    if (r < 0.31) { b.state = 'look'; b.t = 2 + Math.random() * 3.5; b.lookT = Math.random() * 6; return; }
    if (r < 0.39) { emote(b, pick(['wave', 'cheer', 'clap'])); return; }
    if (r < 0.44) { emote(b, 'sit'); b.sitFor = 8 + Math.random() * 14; return; }
    const spot = pickSpot(b);
    if (!spot) { b.state = 'idle'; b.t = 1.5; return; }
    b.state = 'walk'; b.tx = spot.x; b.tz = spot.z; b.run = spot.run; b.after = spot.after || null;
    b.water = spot.water || null; b.nearProp = spot.prop || null;
    b.t = 35; b.blocks = 0;
  }

  function emote(b, k) { b.state = 'emote'; b.emote = k; b.emoteT = 0; b.t = EMOTES[k].dur || b.sitFor || 10; }

  function turnTo(b, x, z, dt, rate = 5) {
    const want = Math.atan2(x - b.P.x, z - b.P.z);
    const d = wrap(want - b.P.face);
    b.P.face += d * Math.min(1, dt * rate);
    return Math.abs(d);
  }

  /** standing still, looking about — the small pause that reads as a person */
  function lookPose(b, dt) {
    b.lookT += dt;
    return { ...STAND, headY: Math.sin(b.lookT * 0.8) * 0.55, headX: Math.sin(b.lookT * 0.5) * 0.08, sway: Math.sin(b.lookT * 0.45) * 0.05, lean: 0.03, armLZ: -0.1, armRZ: 0.1 };
  }

  function hop(b) { if (b.hopT <= 0 && b.P.grounded) b.hopT = 0.45; }

  return {
    get list() { return bots; },
    /** seat n bots at a fire straight away (a camp already going when you arrive); returns their names */
    sitAt(f, n, isLit) {
      const out = [];
      bots.slice(0, n).forEach((b, i) => {
        const a = (i / Math.max(1, n)) * Math.PI * 2 + 0.6;
        b.fire = f; b.isLit = isLit; b.seat = { x: f.x + Math.sin(a) * 1.4, z: f.z + Math.cos(a) * 1.4 };
        b.P.x = b.seat.x; b.P.z = b.seat.z; b.P.y = sample(b.P.x, b.P.z).h;
        b.P.face = Math.atan2(f.x - b.P.x, f.z - b.P.z);
        b.state = 'fireSit'; b.sitT = 1; b.t = 150 + Math.random() * 150; b.emote = null; b.rod.visible = false;
        out.push(b.name);
      });
      return out;
    },
    onFire(f, P, isLit) {
      const r = Math.random(), want = r < 0.5 ? 1 : r < 0.75 ? 2 : 0;
      if (wild(f.x, f.z)) return; // nobody strolls into a hunting ground for a fire
      const free = bots.filter((b) => !b.fire && Math.hypot(b.P.x - f.x, b.P.z - f.z) < 90)
        .sort((a, b) => Math.hypot(a.P.x - f.x, a.P.z - f.z) - Math.hypot(b.P.x - f.x, b.P.z - f.z));
      const a0 = Math.atan2(P.x - f.x, P.z - f.z); // your seat; theirs are round the ring from it
      free.slice(0, want).forEach((b, i) => {
        const a = a0 + (i === 0 ? 2.1 : -2.1) + (Math.random() - 0.5) * 0.4;
        b.fire = f; b.isLit = isLit; b.seat = { x: f.x + Math.sin(a) * 1.4, z: f.z + Math.cos(a) * 1.4 };
        b.state = 'toFire'; b.t = 4 + Math.random() * 8 + i * 4; // a little while before they notice
        b.emote = null; b.rod.visible = false;
      });
    },
    start(P) {
      if (started) return;
      started = true;
      for (let i = 0; i < count; i++) make(P.x, P.z);
    },
    /** you waved: bots close by wave back (or say something) after a beat */
    react(name, P) {
      if (name !== 'wave' && name !== 'cheer') return;
      for (const b of bots) {
        const d = Math.hypot(b.P.x - P.x, b.P.z - P.z);
        if (d > 14 || b.fire || b.state === 'emote') continue;
        if (!chance(0.55)) continue; // not everyone answers
        b.pendingGreet = 0;
        // people don't answer on the instant, nor all together: each one takes a moment to notice you
        // (a glance over, a beat) — anywhere from about one to four and a half seconds
        if (!(b.reactIn > 0)) { b.reactIn = 1 + Math.random() * 3.5 + (d / 14) * 0.6; b.reactTo = name; }
      }
    },
    /** the raft module, so a bot can now and then hop on your raft */
    setRafts(r) { rafts = r; },
    update(dt, P) {
      if (!started) return;
      const w = innerWidth, h = innerHeight, wall = performance.now() / 1000;
      const onLand = !P.swim && sample(P.x, P.z).h > 0.3 && !(rafts && rafts.aboard);
      const raftNow = rafts && rafts.aboard ? rafts.raft : null;
      // you just stepped onto a raft at the bow-free oar seat: now and then someone nearby asks to come along
      if (raftNow !== lastRaft) {
        lastRaft = raftNow;
        if (raftNow && rafts.seat === 0 && chance(0.45)) tryRaft = 1.5 + Math.random() * 2;
      }
      if (tryRaft > 0 && (tryRaft -= dt) <= 0 && raftNow && rafts.seat === 0 && !rafts.seatsOf(raftNow).find((q) => q.id === 1 && q.rider)) {
        const cand = bots.filter((b) => !b.away && !b.fire && !b.ride && Math.hypot(b.P.x - P.x, b.P.z - P.z) < 30)
          .sort((a, c) => Math.hypot(a.P.x - P.x, a.P.z - P.z) - Math.hypot(c.P.x - P.x, c.P.z - P.z))[0];
        if (cand) { cand.state = 'toRaft'; cand.ride = raftNow; cand.emote = null; cand.rod.visible = false; say(cand, 'mind if I ride along?'); }
      }
      for (const b of bots) {
        const dp = Math.hypot(b.P.x - P.x, b.P.z - P.z);
        // left far behind: step out of the world, and come back in one at a time — only once you're on land
        // again, from out of shot, on their way somewhere (never all at once along the nearest beach)
        if (dp > KEEP && !b.fire && !b.ride && !b.away) { b.away = true; b.backT = 3 + Math.random() * 18; }
        // in a hunting ground (a raft put them ashore there, the ground came up round them): out of shot they're
        // simply gone; in plain sight they head straight out of it
        if (!b.away && !b.ride && (b.wildT = (b.wildT || 0) - dt) <= 0) {
          b.wildT = 0.5;
          const zq = zoneAt(b.P.x, b.P.z), zn = zq && !zq.ring ? zq : null; // (the burning ring has no edge near by to walk to)
          if (zn) {
            camera.getWorldDirection(tmpV);
            const dx = b.P.x - camera.position.x, dz = b.P.z - camera.position.z, d = Math.hypot(dx, dz) || 1;
            const seen = dp < 45 && (dx * tmpV.x + dz * tmpV.z) / (d * (Math.hypot(tmpV.x, tmpV.z) || 1)) > 0.45;
            if (!seen) { b.away = true; b.backT = 4 + Math.random() * 10; b.fire = null; }
            else if (b.state !== 'walk' || !b.leaving) {
              const ox = b.P.x - zn.x, oz = b.P.z - zn.z, od = Math.hypot(ox, oz) || 1;
              b.fire = null; b.emote = null; b.rod.visible = false; b.state = 'walk'; b.run = true; b.after = null; b.leaving = true;
              b.tx = zn.x + ox / od * (zn.r + 14); b.tz = zn.z + oz / od * (zn.r + 14); b.t = 60; b.blocks = -99;
            }
          } else b.leaving = false;
        }
        if (b.away) {
          b.char.root.visible = false; b.label.hidden = true; b.rod.visible = false;
          if (onLand && (b.backT -= dt) <= 0 && !place(b, P.x, P.z, true)) b.backT = 2 + Math.random() * 3;
          continue;
        }
        b.t -= dt;
        let pose = null, speed = 0;
        if (b.state !== 'fish') b.rod.visible = false;

        // you came close: after a beat, maybe a wave or a word — or nothing at all
        if (dp < GREET && !b.fire && !b.ride && !b.pendingGreet && wall - b.greeted > 45) {
          b.greeted = wall;
          b.pendingGreet = 1.4 + Math.random() * 3;
        }
        if (b.pendingGreet > 0) {
          b.pendingGreet -= dt;
          if (b.pendingGreet <= 0) {
            b.pendingGreet = 0;
            if (dp < GREET + 4 && b.state !== 'emote' && b.state !== 'fireSit') {
              const r = Math.random();
              if (r < 0.38) { b.state = 'greet'; b.t = 0.35 + Math.random() * 0.5; b.reply = 'wave'; }
              else if (r < 0.62) { b.lookYou = true; b.state = 'look'; b.t = 2.2; say(b, pick(GREET_LINES)); }
            }
          }
        }

        // answering your wave or cheer, once they've noticed it
        if (b.reactIn > 0) {
          b.reactIn -= dt;
          if (b.reactIn <= 0) {
            b.reactIn = 0;
            if (dp < 18 && !b.fire && !b.ride && b.state !== 'emote' && b.state !== 'fireSit') {
              if (chance(0.75)) { b.state = 'greet'; b.t = 0.7 + Math.random() * 1.1; b.reply = chance(0.7) ? 'wave' : b.reactTo; }
              else { b.lookYou = true; b.state = 'look'; b.t = 2.2; b.lookY = 0; say(b, pick(GREET_LINES)); }
            }
          }
        }

        if (b.sayT > 0) b.sayT -= dt;
        if (b.hopT > 0) { b.hopT -= dt; b.P.grounded = b.hopT <= 0; }
        if (b.fire && !b.isLit(b.fire) && b.state !== 'toFire') { b.fire = null; b.rod.visible = false; next(b); } // the fire's out: get up and go

        if (b.state === 'toRaft' || b.state === 'raftRide') {
          const r = b.ride, alive = rafts && rafts.aboard && rafts.raft === r;
          if (!alive) { // you got off (or rowed away): step ashore and carry on
            if (b.state === 'raftRide') {
              rafts.clearSeat(r, 1); say(b, 'thanks for the ride');
              let spot = null;
              for (let k = 0; k < 24 && !spot; k++) { const a = Math.random() * Math.PI * 2, d = 2 + k * 0.8, x = b.P.x + Math.sin(a) * d, z = b.P.z + Math.cos(a) * d; if (walkable(x, z)) spot = { x, z }; }
              if (spot) { b.P.x = spot.x; b.P.z = spot.z; } else { b.away = true; b.backT = 5 + Math.random() * 10; }
            }
            b.ride = null; next(b);
          } else {
            const seat = rafts.seatPos(r, 1);
            if (b.state === 'toRaft') {
              const dist = Math.hypot(seat.x - b.P.x, seat.z - b.P.z);
              if (dist > 45 || rafts.seat !== 0) { b.ride = null; next(b); } // you were off before they got there
              else if (dist < 1.6) {
                b.state = 'raftRide'; rafts.setSeat(r, 1, { kind: 'bot', name: b.name });
              } else {
                turnTo(b, seat.x, seat.z, dt);
                speed = (dist > 14 ? RUN : WALK) * 0.9; // straight in, wading the last stretch
                b.P.x += Math.sin(b.P.face) * speed * dt; b.P.z += Math.cos(b.P.face) * speed * dt;
              }
            }
            if (b.state === 'raftRide') {
              b.P.x = seat.x; b.P.z = seat.z; b.P.face = seat.hdg; speed = 0;
              pose = rafts.bowPose(performance.now());
              if (chance(dt * 0.01)) say(b, 'nice raft');
            }
          }
        } else if (b.state === 'toFire') {
          b.rod.visible = false;
          if (!b.isLit(b.fire)) { b.fire = null; next(b); }
          else if (b.t <= 0) { // on the way: walk (run if it's far), straight to the seat
            const dx = b.seat.x - b.P.x, dz = b.seat.z - b.P.z, dist = Math.hypot(dx, dz);
            turnTo(b, b.seat.x, b.seat.z, dt);
            speed = (dist > 20 ? RUN : WALK) * 0.9;
            const ax = b.P.x + Math.sin(b.P.face) * 1.2, az = b.P.z + Math.cos(b.P.face) * 1.2;
            if (sample(ax, az).h < 0.1 && dist > 2) { b.fire = null; b.state = 'idle'; b.t = 1; speed = 0; } // water in the way: give up
            else { b.P.x += Math.sin(b.P.face) * speed * dt; b.P.z += Math.cos(b.P.face) * speed * dt; }
            if (dist < 0.25 + speed * dt) { b.P.x = b.seat.x; b.P.z = b.seat.z; b.state = 'fireSit'; b.sitT = 0; b.pause = 0; b.t = 60 + Math.random() * 150; speed = 0; }
          }
        } else if (b.state === 'fireSit') {
          b.sitT += dt;
          turnTo(b, b.fire.x, b.fire.z, dt, 4);
          const k = Math.min(1, b.sitT / 0.8), o = {};
          for (const c in FIRE_SIT) o[c] = FIRE_SIT[c] * k; // ease down onto the ground
          pose = o;
          if (b.t <= 0) { b.fire = null; next(b); } // had enough rest
        } else if (b.state === 'walk') {
          const dx = b.tx - b.P.x, dz = b.tz - b.P.z, dist = Math.hypot(dx, dz);
          const off = turnTo(b, b.tx, b.tz, dt);
          // now and then they stop on the way and have a look around
          if (b.pause > 0) {
            b.pause -= dt;
            pose = lookPose(b, dt);
            if (b.pause <= 0) b.lookT = Math.random() * 6;
          } else {
            if (chance(dt * 0.07) && dist > 6) { b.pause = 1 + Math.random() * 2; pose = lookPose(b, dt); }
            else if (chance(dt * 0.05) && !b.run) hop(b);
            if (!pose) {
              speed = (b.run ? RUN * 0.86 : WALK * b.P.pace) * (off > 0.8 ? 0.3 : 1);
              const ax = b.P.x + Math.sin(b.P.face) * 1.2, az = b.P.z + Math.cos(b.P.face) * 1.2;
              if (!walkable(ax, az) || world.nearestTree(ax, az, 0.7) || (wild(ax, az) && !wild(b.P.x, b.P.z))) {
                // something in the way: try going round it, else give up
                if (++b.blocks > 3) { b.state = 'idle'; b.t = 0.6 + Math.random(); speed = 0; }
                else {
                  const a = b.P.face + (chance(0.5) ? 1 : -1) * (0.6 + Math.random() * 0.5);
                  b.tx = b.P.x + Math.sin(a) * (6 + Math.random() * 8); b.tz = b.P.z + Math.cos(a) * (6 + Math.random() * 8);
                }
              } else { b.P.x += Math.sin(b.P.face) * speed * dt; b.P.z += Math.cos(b.P.face) * speed * dt; }
            }
          }
          if (dist < 1.2 || b.t <= 0) {
            // arrived: do the thing they came for
            speed = 0;
            if (b.after === 'look' && chance(0.8)) { b.state = 'look'; b.t = 2 + Math.random() * 3; b.lookT = Math.random() * 6; }
            else if (b.after === 'fish' && b.water) { b.state = 'fish'; b.t = 25 + Math.random() * 45; b.P.face = Math.atan2(b.water.x - b.P.x, b.water.z - b.P.z); b.castT = 2 + Math.random() * 3; }
            else if (b.after === 'shore' && b.water) { b.state = 'shore'; b.t = 14 + Math.random() * 25; b.P.face = Math.atan2(b.water.x - b.P.x, b.water.z - b.P.z); b.stoneAt = 2 + Math.random() * 4; }
            else next(b);
          }
        } else if (b.state === 'look') {
          if (b.lookYou) turnTo(b, P.x, P.z, dt, 3); // turned your way to say something
          pose = lookPose(b, dt);
          if (b.t <= 0) { b.lookYou = false; next(b); }
        } else if (b.state === 'map') {
          pose = MAP_POSE;
          if (b.t <= 0) next(b);
        } else if (b.state === 'fish') {
          b.rod.visible = true;
          b.lookT += dt * 0.6;
          pose = { ...FISH_POSE, armRX: FISH_POSE.armRX + Math.sin(b.lookT) * 0.04 };
          const wp = b.water;
          if (wp) turnTo(b, wp.x, wp.z, dt, 2.5);
          // a cast now and then: a flick of the rod and a splash out on the water
          if ((b.castT -= dt) <= 0) {
            b.castT = 9 + Math.random() * 16;
            pose = { ...FISH_POSE, armRX: -2.1, elbowR: -0.3, lean: -0.05 };
            if (fx && chance(0.7)) {
              const a = b.P.face, d = 7 + Math.random() * 4;
              const sx = b.P.x + Math.sin(a) * d, sz = b.P.z + Math.cos(a) * d, sh = sample(sx, sz).h;
              if (sh < 0.2) fx.splash(sx, Math.max(sh, 0) + 0.15, sz, 5);
            }
            if (chance(0.25)) say(b, pick(WATER_LINES));
          }
          if (b.t <= 0) next(b);
        } else if (b.state === 'shore') {
          // standing at the edge, skimming stones
          pose = { ...STAND, headX: 0.1, armLZ: -0.12, armRZ: 0.12 };
          const wp = b.water;
          if (wp) turnTo(b, wp.x, wp.z, dt, 2);
          if ((b.stoneAt -= dt) <= 0) {
            b.stoneAt = 3 + Math.random() * 6;
            const a = b.P.face, d = 6 + Math.random() * 6;
            const sx = b.P.x + Math.sin(a) * d, sz = b.P.z + Math.cos(a) * d, sh = sample(sx, sz).h;
            if (fx && sh < 0.2) fx.splash(sx, Math.max(sh, 0) + 0.15, sz, 4);
          }
          if (b.t <= 0) next(b);
        } else if (b.state === 'greet') {
          turnTo(b, P.x, P.z, dt, 3); // an unhurried turn toward you before the wave
          if (b.t <= 0) emote(b, b.reply || 'wave');
        } else if (b.state === 'emote') {
          b.emoteT += dt;
          pose = EMOTES[b.emote].pose(b.emoteT);
          if (b.t <= 0) next(b);
        } else if (b.t <= 0) next(b);

        b.speed += (speed - b.speed) * Math.min(1, dt * 8);
        const ground = b.state === 'raftRide' ? rafts.seatPos(b.ride, 1).y : Math.max(sample(b.P.x, b.P.z).h, b.state === 'toRaft' ? -0.6 : -99);
        b.P.y = ground + (b.hopT > 0 ? Math.sin(Math.PI * (1 - b.hopT / 0.45)) * 0.45 : 0);

        // draw nearby bots only
        const vis = dp < SHOW && b.char.ready;
        b.char.root.visible = vis;
        if (!vis) { b.label.hidden = true; b.rod.visible = false; continue; }
        b.char.animate(dt, b.P, b.speed, pose);
        if (b.rod.visible) { // the rod rides in their right hand
          b.char.hand('R', handV);
          b.rod.position.copy(handV);
          rodEuler.y = b.P.face;
          b.rod.quaternion.setFromEuler(rodEuler);
        }
        tmpV.set(b.P.x, b.P.y + 2.05, b.P.z).project(camera);
        if (tmpV.z > 1 || dp > 60) { b.label.hidden = true; continue; }
        b.label.hidden = false;
        if (b.sayT > 0) {
          b.label.textContent = `${b.name} · ${b.say}`;
          b.label.classList.add('say');
        } else if (b.label.classList.contains('say')) {
          b.label.textContent = b.name;
          b.label.classList.remove('say');
        }
        b.label.style.transform = `translate(${((tmpV.x + 1) / 2) * w}px, ${((1 - tmpV.y) / 2) * h}px) translate(-50%, -100%)`;
        b.label.style.opacity = String(Math.max(0.35, 1 - dp / 60));
      }
    },
  };
}
