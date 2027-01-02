// Bot explorers: a handful of computer-run hikers wandering the land around you, so the world never
// feels empty. They are meant to be mistaken for people: names people really give themselves (botNames.js),
// ordinary outfits, and a day that stops and starts — walking somewhere with a reason, breaking into a run, a jump for
// no reason at all, standing about, turning round halfway, sitting down, following somebody for a bit, skimming stones or
// fishing at the water's edge, and picking over the things that grow on the ground.
//
// They never say anything: no words, no mark over the head. What they have to tell is an emoji (the players' own,
// emoji.js) or a move (emotes.js), after a beat, and often nothing at all. Most of the time you pass, they just carry on.
//
// What keeps them from looking like machines: each has its own nature (one jumps a lot, one mostly sits), how long a thing
// lasts has no usual length (`long`), nobody does the same thing twice running, and a bot does not start on what
// another has only just begun — unless it has seen it and joins in.
//
// Bots are local to each player (nobody else sees yours), and they're not counted as players nearby.
import * as THREE from 'three';
import { sample } from './world.js';
import { zoneAt, zonesNear } from './zones.js';
import { createCharacter, sanitize } from './character/character.js';
import { SKIN_TONES, HAIR_COLORS, IRIS_COLORS, GEAR_COLORS, EYES, HAIR, HATS, TOPS, BOTTOMS, SHOES, BODY_KEYS, forBody } from './character/parts.js';
import { EMOTES, FIRE_SIT } from './emotes.js';
import { createEmojiPops } from './emoji.js';
import { createNames } from './botNames.js';
import { WALK, RUN, JUMP_V, FLASH_V, FLASH_H, GRAVITY } from './physics.js';

// (only when it changes: setting it again to the same value still made the browser look at the page anew, a few times every frame)
const setHidden = (el, v) => { if (el.hidden !== v) el.hidden = v; };

const SPAWN = [12, 50], KEEP = 260, SHOW = 110, PASS = 7, TAG = 60; // (TAG: how far a name is read)
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const chance = (p) => Math.random() < p;
const keys = (o) => Object.keys(o);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const rnd = (a, b) => a + Math.random() * (b - a);
/** how long something lasts: at least `min`, mostly near min + mean, now and then far longer — never "about 4 s" */
const long = (min, mean, max) => Math.min(max, min - Math.log(1 - Math.random()) * mean);
/** one of [[weight, value], ...] */
function weigh(list) {
  let r = Math.random() * list.reduce((s, e) => s + Math.max(0, e[0]), 0);
  for (const e of list) if ((r -= Math.max(0, e[0])) < 0) return e[1];
  return list[list.length - 1][1];
}
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** what someone does back, once they have noticed: [weight, move or null, emoji or null]. (❓ is left to the players:
 *  a mark over a head is for the people who have something to tell you.) */
const HI = [[34, 'wave', null], [16, 'wave', 'hi'], [14, null, 'hi'], [9, null, 'smile'], [9, 'jump', null], [5, 'bow', null], [4, 'shy', null], [3, 'jump', 'hi']];
const FUN = [[20, 'cheer', null], [10, 'cheer', 'party'], [14, 'clap', null], [14, 'jump', null], [12, null, 'party'], [10, null, 'lol'], [8, null, 'good'], [5, 'dance', null]];
const KIND = [[26, null, 'heart'], [18, null, 'smile'], [14, 'shy', null], [12, null, 'love'], [10, 'wave', null], [8, 'bow', null], [8, null, 'good']];
const ANSWERS = {
  wave: HI, hi: HI, cheer: FUN, party: FUN, dance: [[34, 'dance', null], [18, 'clap', null], [14, 'cheer', null], [12, null, 'lol'], [10, null, 'party'], [8, 'jump', null]],
  clap: [[24, 'bow', null], [20, 'shy', null], [18, 'clap', null], [14, null, 'smile'], [12, null, 'good']],
  bow: [[56, 'bow', null], [14, 'wave', null], [12, null, 'smile']],
  heart: KIND, love: KIND, smile: KIND, good: [[30, null, 'good'], [20, null, 'smile'], [14, 'bow', null], [10, 'jump', null]],
  lol: [[40, null, 'lol'], [16, 'shrug', null], [12, null, 'smile']], wow: [[30, null, 'wow'], [16, 'shrug', null], [14, null, 'smile']],
  sad: [[34, null, 'heart'], [18, null, 'sad'], [12, 'shrug', null]], angry: [[24, 'shrug', null], [22, null, 'sad'], [16, null, 'wow']],
  sleepy: [[36, null, 'sleepy'], [24, 'stretch', null]], stretch: [[50, 'stretch', null], [16, null, 'sleepy']], what: [[60, 'shrug', null], [16, null, 'smile']],
  shrug: [[40, 'shrug', null], [20, null, 'lol']], jump: [[80, 'jump', null], [8, null, 'lol']],
  call: [[24, null, 'wow'], [22, 'wave', null], [16, null, 'hi'], [12, 'jump', null]],
  pass: [[20, null, 'hi'], [18, 'wave', null], [14, null, 'smile'], [10, 'jump', null], [5, 'bow', null], [4, 'shy', null]],
};

const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };
/** holding a folded map in both hands, head down over it */
const MAP_POSE = { ...STAND, lean: 0.12, armLX: -1.05, armRX: -1.1, armLZ: 0.16, armRZ: -0.16, elbowL: -1.45, elbowR: -1.35, headX: 0.42, drop: -0.04 };
/** a rod held out over the water */
const FISH_POSE = { ...STAND, lean: 0.06, armRX: -1.15, armLX: -1.0, armLZ: 0.2, armRZ: -0.1, elbowL: -0.45, elbowR: -0.35, headX: 0.12 };

/** a random, coherent outfit, on either body (and only what that body is offered) */
export function randomLook() {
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

export function createBots({ scene, camera, world, fx, props, count = 5, keepOut = null, plain = undefined, plainLang = undefined }) {
  const bots = [], labels = document.getElementById('names'), tmpV = new THREE.Vector3(), handV = new THREE.Vector3();
  const rodEuler = new THREE.Euler(-0.62, 0, 0, 'YXZ');
  const rodGeo = new THREE.CylinderGeometry(0.012, 0.022, 1.95, 5).translate(0, 0.95, 0);
  const rodMat = new THREE.MeshLambertMaterial({ color: 0x8a5a32 });
  const names = createNames({ plain, lang: plainLang }), pops = createEmojiPops(labels), solids = [];
  let started = false, resting = false, rafts = null, lastRaft = null, tryRaft = 0, now = 0, lastHello = -99, wasUp = false, jumpsSeen = 0, jumpSeenAt = -99;

  /* ---------- who they are ---------- */

  /** someone's own way of being: 1 is ordinary */
  const nature = () => ({ jumpy: rnd(0.25, 2.2), emo: rnd(0.35, 1.7), social: rnd(0.3, 1.7), quick: rnd(0.4, 1.7), rest: rnd(0.3, 1.8),
    spring: chance(0.55) ? 1 : rnd(1.45, 2) }); // (how high they jump: from Lv.10 on higher, and with the flash jump, as players do)

  function rename(b) {
    const o = names.next(bots.filter((q) => q !== b));
    b.name = o.name; b.lang = o.lang; b.plain = !!o.plain;
    b.label.textContent = b.name;
    b.label.lang = b.lang; // (Japanese and Chinese characters each in their own shapes)
  }

  /** set a bot down somewhere around (px, pz): inland, apart from the others, and — when coming back in —
   *  out of shot (behind or beside the camera, or well off), so nobody pops up in front of you */
  function place(b, px, pz, unseen = false) {
    camera.getWorldDirection(tmpV);
    for (let k = 0; k < 40; k++) {
      const a = Math.random() * Math.PI * 2, r = SPAWN[0] + Math.random() * (SPAWN[1] - SPAWN[0]);
      const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
      if (!inland(x, z) || blocked(x, z, 0.8) || !allowed(x, z)) continue;
      if (bots.some((o) => o !== b && !o.away && Math.hypot(o.P.x - x, o.P.z - z) < 10)) continue;
      if (unseen && r < 38) {
        const dx = x - camera.position.x, dz = z - camera.position.z, d = Math.hypot(dx, dz) || 1;
        if ((dx * tmpV.x + dz * tmpV.z) / (d * Math.hypot(tmpV.x, tmpV.z) || 1) > 0.25) continue; // in front of the lens
      }
      Object.assign(b.P, { x, z, y: sample(x, z).h, face: Math.random() * Math.PI * 2, vy: 0, grounded: true, land: 0 });
      b.v = 0; b.fire = null; b.away = false; b.ground = null;
      quiet(b);
      if (unseen) { b.last.length = 0; go(b); } // already on their way somewhere, not standing there to stare
      else if (chance(0.6)) go(b); else stand(b, long(0.5, 3, 12));
      return true;
    }
    return false;
  }

  /** nothing pending: no answer owed, no emoji about to go up */
  function quiet(b) {
    b.re = null; b.emoji = null; b.mate = null; b.withT = 0; b.hops = 0; b.flashIn = 0; b.pause = 0; b.blocks = 0; b.side = null; b.glance = null; b.then = null;
    pops.drop(b.id);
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
      id: 'bot' + bots.length, char, label, rod, name: '', lang: '', fire: null, seat: null, away: false, backT: 0, ride: null, nature: nature(),
      P: { x: 0, y: 0, z: 0, face: 0, grounded: true, swim: false, land: 0, vy: 0, pace: 0.86 + Math.random() * 0.22 },
      state: 'stand', t: 0, tx: 0, tz: 0, v: 0, run: false, gaitT: 0, drift: 0, driftTo: 0, driftT: 0, seeT: 0, wayClear: true,
      emote: null, emoteT: 0, last: [], began: -99, after: null, water: null, stoneAt: 0, throwT: 9, castT: 5, castFor: 0,
      hy: 0, hx: 0, sway: 0, hyTo: 0, hxTo: 0, swayTo: 0, headT: Math.random() * 3, breath: Math.random() * 6,
      emoAt: rnd(6, 40), passAt: rnd(4, 60), copyAt: 0, answeredAt: -99, newAt: 0, lx: NaN, ly: NaN, op: -1,
    };
    rename(b); quiet(b);
    place(b, px, pz);
    bots.push(b);
  }

  /* ---------- the ground ---------- */

  /** a trunk, a rock, a pillar standing there */
  function blocked(x, z, pad) {
    if (!world.solidsNear) return !!world.nearestTree(x, z, pad);
    for (const s of world.solidsNear(x, z, solids)) if (Math.hypot(s.x - x, s.z - z) < s.r + pad) return true;
    return false;
  }
  /** neither a hunting ground nor somebody's plot */
  const allowed = (x, z) => !wild(x, z) && !(keepOut && keepOut(x, z));
  /** somewhere to go and stand */
  const open = (x, z) => walkable(x, z) && allowed(x, z) && !blocked(x, z, 0.5);
  /** may a bot at P step to (x, z)? (one that is already where it shouldn't be may walk out of it) */
  const clear = (P, x, z) => walkable(x, z) && !blocked(x, z, 0.42) && (allowed(x, z) || !allowed(P.x, P.z));
  /** room for a flash jump: clear all the way along and where it comes down */
  function roomAhead(b, len) {
    for (let d = 1.5; d <= len; d += 1.5) if (!clear(b.P, b.P.x + Math.sin(b.P.face) * d, b.P.z + Math.cos(b.P.face) * d)) return false;
    return true;
  }
  /** flat enough to sit or lie down on */
  function level(b) {
    const { x, z } = b.P;
    return Math.hypot(sample(x + 0.7, z).h - sample(x - 0.7, z).h, sample(x, z + 0.7).h - sample(x, z - 0.7).h) / 1.4 < 0.22;
  }

  /* ---------- moves ---------- */

  /** put an emoji up over their head in a moment (k: one of emoji.js) */
  const show = (b, k, wait = rnd(0.2, 1.4)) => { if (k) b.emoji = { k, t: wait }; };
  /** something worth an emoji happened: most times nobody bothers */
  function feel(b, p, kinds) {
    if (now < b.emoAt || !chance(p * b.nature.emo)) return;
    b.emoAt = now + long(14, 45, 240) / b.nature.emo;
    show(b, pick(kinds));
  }

  function stand(b, t = long(1.2, 3.5, 24)) { b.state = 'stand'; b.t = t; b.emote = null; b.headT = Math.min(b.headT, 0.6); }
  function emote(b, k, t = 0) { b.state = 'emote'; b.emote = k; b.emoteT = 0; b.t = EMOTES[k].dur || t || long(3, 4, 16); }
  /** n jumps, one after another with no two gaps alike */
  function jumps(b, n) { b.state = 'hops'; b.t = long(0.2, 0.5, 2.5); b.hops = n; b.emote = null; }
  const someJumps = () => weigh([[56, 1], [22, 2], [11, 3], [6, 4], [3, 6]]);

  function leap(b) {
    if (!b.P.grounded) return;
    b.P.vy = JUMP_V * Math.sqrt(b.nature.spring); b.P.grounded = false;
    // a second kick at the top of it, now and then, for those who can and with the room for it
    b.flashIn = b.nature.spring > 1.4 && chance(0.3) ? rnd(0.18, 0.5) : 0;
  }

  /** a move, an emoji, both: toward someone (to) or just so */
  function act(b, move, emo, to) {
    show(b, emo, move ? rnd(0.1, 1.1) : rnd(0, 0.5));
    if (!move && !to) return;
    if (to) { b.state = 'face'; b.to = to; b.t = rnd(0.25, 1.1); b.move = move; b.emote = null; b.rod.visible = false; } else if (move === 'jump') jumps(b, someJumps()); else emote(b, move);
  }

  /** they saw something done (kind: ANSWERS) by someone at `to`, and will answer in a while — or have better things to do */
  function notice(b, kind, to, p, wait = long(0.7, 1.1, 5)) {
    if (!ANSWERS[kind] || b.re || b.away || b.ride) return;
    if (now - b.answeredAt < 12) p *= 0.3; // (waved at again and again: they lose interest)
    if (chance(p)) b.re = { kind, to, t: wait };
  }
  function answer(b) {
    const { kind, to } = b.re; b.re = null;
    if (near(b.P, to) > 20) return;
    b.answeredAt = now;
    let [move, emo] = weigh(ANSWERS[kind].map((e) => [e[0], [e[1], e[2]]]));
    b.glance = { to, t: rnd(0.8, 2.5) };
    // sitting, fishing, halfway through something: they look up, and that or an emoji is all
    if (b.fire || b.ride || b.state === 'emote' || b.state === 'fish') { show(b, emo || (chance(0.5) ? pick(['hi', 'smile', 'good']) : null)); return; }
    if (b.state === 'walk' && !move && chance(0.6)) { show(b, emo); return; } // up it goes, without stopping
    act(b, move, emo, to);
  }

  /** what's over there to look at: another explorer, the water, something growing, or just that way */
  function view(b) {
    const r = Math.random();
    if (r < 0.3) { const o = bots.filter((q) => q !== b && !q.away && near(q.P, b.P) < 35); if (o.length) return pick(o).P; }
    if (r < 0.5 && b.water) return b.water;
    if (r < 0.62 && props) { const l = props.list.filter((p) => Math.hypot(p.x - b.P.x, p.z - b.P.z) < 20); if (l.length) return pick(l); }
    const a = b.P.face + rnd(-2.2, 2.2);
    return { x: b.P.x + Math.sin(a) * 20, z: b.P.z + Math.cos(a) * 20 };
  }

  /** walk somewhere with a reason: a thing growing nearby, the water, or just further along */
  function pickSpot(b) {
    const list = props ? props.list.filter((p) => Math.hypot(p.x - b.P.x, p.z - b.P.z) < 55) : [];
    if (list.length && chance(0.4)) {
      const p = pick(list), a = Math.random() * Math.PI * 2, x = p.x + Math.sin(a) * 1.8, z = p.z + Math.cos(a) * 1.8;
      if (open(x, z)) return { x, z, after: 'thing', see: { x: p.x, z: p.z } };
    }
    if (chance(0.3) && !b.last.includes('water')) {
      const s = shoreFrom(b.P.x, b.P.z);
      if (s && allowed(s.x, s.z)) return { x: s.x, z: s.z, after: pick(['fish', 'shore', 'shore', 'gaze']), water: { x: s.x + Math.sin(s.a) * 12, z: s.z + Math.cos(s.a) * 12 } };
    }
    if (chance(0.4) && world.nearestTree(b.P.x, b.P.z, 30)) { // under a tree, out of the sun
      const t = world.nearestTree(b.P.x + rnd(-14, 14), b.P.z + rnd(-14, 14), 18), a = Math.random() * Math.PI * 2;
      if (t) { const x = t.x + Math.sin(a) * 1.9, z = t.z + Math.cos(a) * 1.9; if (open(x, z)) return { x, z, after: chance(0.35) ? 'sit' : chance(0.5) ? 'gaze' : null }; }
    }
    for (let k = 0; k < 14; k++) {
      // (mostly on the way they were going: people don't bounce about a spot)
      const a = b.P.face + (chance(0.7) ? rnd(-1, 1) : rnd(-3.1, 3.1)), d = long(6, 14, 60), x = b.P.x + Math.sin(a) * d, z = b.P.z + Math.cos(a) * d;
      if (open(x, z)) return { x, z, after: null };
    }
    return null;
  }
  function walkTo(b, s) {
    b.state = 'walk'; b.tx = s.x; b.tz = s.z; b.after = s.after || null; b.water = s.water || null; b.see = s.see || null;
    b.t = 45; b.blocks = 0; b.side = null; b.pause = 0; b.seeT = 0;
    b.run = Math.hypot(s.x - b.P.x, s.z - b.P.z) > 9 && chance(0.4 * b.nature.quick); b.gaitT = long(1.5, 5, 25);
    b.emote = null; b.rod.visible = false;
  }
  function go(b) { const s = pickSpot(b); if (s) walkTo(b, s); else stand(b, 1.5); }

  /** what to do next. Not what they have just done, nor what another here has only just started on */
  function next(b) {
    b.emote = null; b.rod.visible = false; b.mate = null; b.withT = 0; b.hops = 0; b.to = null; b.leg = null;
    if (b.then) { const k = b.then; b.then = null; if (k === 'up') { stand(b, long(0.9, 0.8, 4)); return; } }
    const N = b.nature, w = (k, v) => [v * (b.last.includes(k) ? (k === 'walk' ? 0.6 : 0.05) : 1) * (k !== 'walk' && bots.some((o) => o !== b && !o.away && o.last[0] === k && now - o.began < 8) ? 0.03 : 1), k];
    const k = weigh([w('walk', 5.5), w('stand', 1.7), w('pace', 0.9), w('jump', 0.4 * N.jumpy), w('move', 0.6 * N.emo), w('mate', 1.3 * N.social),
      w('sit', 0.45 * N.rest), w('lie', 0.14 * N.rest), w('map', 0.35), w('round', 0.22 * N.jumpy), w('turn', 0.35)]);
    b.last.unshift(k); b.last.length = Math.min(3, b.last.length); b.began = now;
    if (k === 'stand') { stand(b); b.to = chance(0.6) ? view(b) : null; feel(b, 0.12, ['smile', 'love', 'wow', 'sleepy', 'good']); return; }
    if (k === 'pace') { b.state = 'pace'; b.legs = weigh([[3, 2], [3, 3], [2, 4], [1, 6]]); b.t = 0; b.run = chance(0.25 * N.quick); return; }
    if (k === 'jump') { jumps(b, someJumps()); return; }
    if (k === 'move') { emote(b, weigh([[4, 'stretch'], [2.5, 'dance'], [1.4, 'cheer'], [1, 'clap'], [1.2, 'shrug'], [0.7, 'wave'], [0.6, 'bow'], [0.5, 'shy']])); feel(b, 0.18, b.emote === 'stretch' ? ['sleepy'] : ['party', 'lol', 'smile']); return; }
    if (k === 'mate') {
      const o = bots.filter((q) => q !== b && !q.away && !q.fire && !q.ride && q.mate !== b && near(q.P, b.P) < 45).sort((p, q) => near(p.P, b.P) - near(q.P, b.P))[0];
      if (o) { b.mate = o; b.gap = rnd(1.6, 3.4); b.state = 'follow'; b.t = long(5, 9, 40); b.meet = chance(0.65); b.run = false; b.stoodT = 0; return; }
      go(b); return;
    }
    if ((k === 'sit' || k === 'lie') && level(b)) { emote(b, k, long(9, 18, 110)); b.then = 'up'; return; }
    if (k === 'map') { b.state = 'map'; b.t = long(2.5, 4, 18); return; } // standing over a map
    if (k === 'round') { b.state = 'round'; b.t = rnd(1.6, 6); b.spin = (chance(0.5) ? 1 : -1) * rnd(1.7, 3); b.run = chance(0.6); return; }
    if (k === 'turn') { b.state = 'turn'; b.t = 0; b.legs = weigh([[3, 1], [3, 2], [1, 4]]); return; }
    go(b);
  }

  function turnTo(b, x, z, dt, rate = 5) {
    const d = wrap(Math.atan2(x - b.P.x, z - b.P.z) - b.P.face);
    b.P.face += d * Math.min(1, dt * rate);
    return Math.abs(d);
  }

  /** on their feet and still: the head goes somewhere, stays there a while, goes somewhere else; the weight shifts */
  function stillPose(b, dt, base = STAND) {
    b.breath += dt;
    if (b.glance && ((b.glance.t -= dt) <= 0)) { b.glance = null; b.headT = Math.min(b.headT, rnd(0, 0.5)); }
    if ((b.headT -= dt) <= 0) {
      b.headT = long(0.5, 1.7, 9);
      b.hyTo = chance(0.35) ? 0 : rnd(-0.85, 0.85); b.hxTo = rnd(-0.12, 0.16);
      if (chance(0.3)) b.swayTo = rnd(-0.06, 0.06);
    }
    let to = b.hyTo;
    if (b.glance) { const a = wrap(Math.atan2(b.glance.to.x - b.P.x, b.glance.to.z - b.P.z) - b.P.face); if (Math.abs(a) < 1.7) to = Math.max(-0.95, Math.min(0.95, a)); }
    b.hy += (to - b.hy) * Math.min(1, dt * 4.5); b.hx += (b.hxTo - b.hx) * Math.min(1, dt * 3); b.sway += (b.swayTo - b.sway) * Math.min(1, dt * 1.6);
    return { ...base, headY: (base.headY || 0) + b.hy, headX: (base.headX || 0) + b.hx, sway: b.sway, lean: base.lean + 0.02 + Math.sin(b.breath * 1.7) * 0.012 };
  }

  /** walk (or run) on toward (x, z); wish: the speed asked for. False when something stands in the way */
  function step(b, x, z, wish, dt, straight = false) {
    // nobody holds a perfectly straight line: the heading wanders a little, less as they close in
    if ((b.driftT -= dt) <= 0) { b.driftT = long(0.4, 1.2, 5); b.driftTo = chance(0.3) ? 0 : rnd(-0.4, 0.4); }
    b.drift += (b.driftTo - b.drift) * Math.min(1, dt * 1.6);
    const dist = Math.hypot(x - b.P.x, z - b.P.z), a = Math.atan2(x - b.P.x, z - b.P.z) + (straight ? 0 : b.drift * Math.min(1, dist / 9));
    const off = Math.abs(wrap(a - b.P.face));
    b.P.face += wrap(a - b.P.face) * Math.min(1, dt * (dist < 2 ? 8 : 5));
    if ((b.seeT -= dt) <= 0) { // (looked at a few times a second, not every frame)
      b.seeT = 0.12;
      const l = Math.max(1, b.v * 0.36);
      b.wayClear = straight || clear(b.P, b.P.x + Math.sin(b.P.face) * l, b.P.z + Math.cos(b.P.face) * l);
      if (!straight) apart(b);
    }
    move(b, b.wayClear ? wish * (off > 0.9 ? 0.3 : 1) : 0, dt, b.wayClear ? undefined : 18);
    return b.wayClear || off > 0.4; // (still turning: the way they are turning to may be clear)
  }
  /** pick up speed, or lose it, and go that way */
  function move(b, wish, dt, rate = wish > b.v ? 7 : 11) {
    b.v += (wish - b.v) * Math.min(1, dt * rate);
    if (b.v < 0.03 && !wish) b.v = 0;
    if (!b.v) return;
    const x = b.P.x + Math.sin(b.P.face) * b.v * dt, z = b.P.z + Math.cos(b.P.face) * b.v * dt, h = sample(x, z).h;
    if (h < 0.2 && !b.ride && h < sample(b.P.x, b.P.z).h) { b.v = 0; b.seeT = 0; return; } // (carried on into the water by their own pace: no)
    b.P.x = x; b.P.z = z; b.ground = h;
  }
  /** up against a trunk or a rock: beside it, not in it */
  function apart(b) {
    if (!world.solidsNear) return;
    for (const s of world.solidsNear(b.P.x, b.P.z, solids)) {
      const dx = b.P.x - s.x, dz = b.P.z - s.z, d = Math.hypot(dx, dz) || 1e-4, l = s.r + 0.3;
      if (d < l) { b.P.x = s.x + dx / d * l; b.P.z = s.z + dz / d * l; b.ground = null; }
    }
  }
  const gait = (b) => (b.run ? RUN * 0.94 : WALK) * b.P.pace;

  /** off the ground: nothing else until they are down */
  function airborne(b, dt, dp) {
    const P = b.P;
    if (b.flashIn > 0 && (b.flashIn -= dt) <= 0 && roomAhead(b, 10)) { // the flash jump, as physics.js has it
      P.vy = Math.max(P.vy, FLASH_V); b.v = Math.max(b.v, FLASH_H);
      if (fx && fx.flash && dp < 45) fx.flash(P.x, P.y + 0.05, P.z, Math.sin(P.face), Math.cos(P.face));
    }
    if (b.v > 0 && (b.seeT -= dt) <= 0) { b.seeT = 0.08; const l = Math.max(0.8, b.v * 0.16); if (!clear(P, P.x + Math.sin(P.face) * l, P.z + Math.cos(P.face) * l)) b.v = 0; }
    move(b, 0, dt, b.v > RUN ? 1.6 : 0.15);
    P.vy -= GRAVITY * dt; P.y += P.vy * dt;
    const g = b.ground ?? (b.ground = sample(P.x, P.z).h);
    if (P.y > g) return;
    const hit = -P.vy / Math.sqrt(b.nature.spring);
    P.y = g; P.vy = 0; P.grounded = true; b.seeT = 0; apart(b);
    if (hit > 11) P.land = Math.min(1, (hit - 9) / 10);
    b.v = Math.min(b.v, RUN);
  }

  return {
    get list() { return bots; },
    makeRoom,
    /** somebody to look at through the glass: up to n of them about P, on their way somewhere (the ones far off or away come in,
     *  out of shot; whoever sits by a fire or rides along stays there). How many there are now */
    gather(P, n = 3) {
      const here = () => bots.filter((b) => !b.away && near(b.P, P) < 85).length;
      for (const b of bots) { if (here() >= n) break; if (b.ride || (!b.away && near(b.P, P) < 85) || (b.fire && !b.away && near(b.P, P) < KEEP)) continue; b.fire = null; if (place(b, P.x, P.z)) go(b); }
      return here();
    },
    /** seat n bots at a fire straight away (a camp already going when you arrive); returns their names */
    sitAt(f, n, isLit) {
      const out = [];
      bots.slice(0, n).forEach((b, i) => {
        const a = (i / Math.max(1, n)) * Math.PI * 2 + 0.6;
        quiet(b);
        b.fire = f; b.isLit = isLit; b.seat = { x: f.x + Math.sin(a) * 1.4, z: f.z + Math.cos(a) * 1.4 };
        b.P.x = b.seat.x; b.P.z = b.seat.z; b.P.y = sample(b.P.x, b.P.z).h; b.P.grounded = true; b.P.vy = 0; b.v = 0; b.ground = null;
        b.P.face = Math.atan2(f.x - b.P.x, f.z - b.P.z);
        b.state = 'fireSit'; b.sitT = 1; b.t = 150 + Math.random() * 150; b.emote = null; b.rod.visible = false;
        out.push(b.name);
      });
      return out;
    },
    onFire(f, P, isLit) {
      const r = Math.random(), want = r < 0.5 ? 1 : r < 0.75 ? 2 : 0;
      if (wild(f.x, f.z)) return; // nobody strolls into a hunting ground for a fire
      const free = bots.filter((b) => !b.fire && !b.ride && !b.away && Math.hypot(b.P.x - f.x, b.P.z - f.z) < 90)
        .sort((a, b) => Math.hypot(a.P.x - f.x, a.P.z - f.z) - Math.hypot(b.P.x - f.x, b.P.z - f.z));
      const a0 = Math.atan2(P.x - f.x, P.z - f.z); // your seat; theirs are round the ring from it
      free.slice(0, want).forEach((b, i) => {
        const a = a0 + (i === 0 ? 2.1 : -2.1) + (Math.random() - 0.5) * 0.4;
        b.fire = f; b.isLit = isLit; b.seat = { x: f.x + Math.sin(a) * 1.4, z: f.z + Math.cos(a) * 1.4 };
        b.state = 'toFire'; b.t = 4 + Math.random() * 8 + i * 4; // a little while before they notice
        b.emote = null; b.rod.visible = false; b.mate = null; b.then = null; b.hops = 0;
      });
    },
    start(P) {
      if (started) return;
      started = true;
      for (let i = 0; i < count; i++) make(P.x, P.z);
    },
    /** you made a move (emotes.js) or put an emoji up (emoji.js): someone close by may answer, after a beat, in their own way */
    react(name, P) {
      for (const b of bots) {
        const d = near(b.P, P);
        // people don't answer on the instant, nor all together, and not everyone answers
        if (d < 15) notice(b, name, P, 0.6 * (1 - d / 40) * Math.min(1.3, 0.55 + b.nature.social * 0.5), long(0.8, 1.2, 5) + d * 0.05);
      }
    },
    /** the raft module, so a bot can now and then hop on your raft */
    setRafts(r) { rafts = r; },
    /** you are off elsewhere (the other side of a sky lens, up in a tornado), and nothing here moves on: their names and emojis off the page */
    rest() { if (resting) return; resting = true; for (const b of bots) { setHidden(b.label, true); pops.drop(b.id); } },
    update(dt, P) {
      if (!started) return;
      resting = false;
      now += dt;
      const w = innerWidth, h = innerHeight;
      const onLand = !P.swim && sample(P.x, P.z).h > 0.3 && !(rafts && rafts.aboard);
      const raftNow = rafts && rafts.aboard ? rafts.raft : null;
      // you jumped: it is catching, the more so when you keep at it
      const up = !P.grounded && P.vy > 3 && !P.swim;
      if (up && !wasUp) {
        jumpsSeen = now - jumpSeenAt < 3 ? jumpsSeen + 1 : 1; jumpSeenAt = now;
        for (const b of bots) if (now > b.copyAt && near(b.P, P) < 10 && !b.fire && !b.ride && b.state !== 'emote' && b.state !== 'fish' && chance((jumpsSeen > 2 ? 0.3 : 0.07) * b.nature.jumpy)) {
          b.copyAt = now + long(20, 40, 180); notice(b, 'jump', P, 1, long(0.35, 0.7, 3));
        }
      }
      wasUp = up;
      // you just stepped onto a raft at the bow-free oar seat: now and then someone nearby comes along
      if (raftNow !== lastRaft) {
        lastRaft = raftNow;
        if (raftNow && rafts.seat === 0 && chance(0.45)) tryRaft = 1.5 + Math.random() * 2;
      }
      if (tryRaft > 0 && (tryRaft -= dt) <= 0 && raftNow && rafts.seat === 0 && !rafts.seatsOf(raftNow).find((q) => q.id === 1 && q.rider)) {
        const cand = bots.filter((b) => !b.away && !b.fire && !b.ride && Math.hypot(b.P.x - P.x, b.P.z - P.z) < 30)
          .sort((a, c) => Math.hypot(a.P.x - P.x, a.P.z - P.z) - Math.hypot(c.P.x - P.x, c.P.z - P.z))[0];
        if (cand) { quiet(cand); cand.state = 'toRaft'; cand.ride = raftNow; cand.emote = null; cand.rod.visible = false; show(cand, 'hi'); }
      }
      for (const b of bots) {
        const dp = Math.hypot(b.P.x - P.x, b.P.z - P.z);
        // left far behind: step out of the world, and come back in one at a time — only once you're on land
        // again, from out of shot, on their way somewhere (never all at once along the nearest beach)
        if (dp > KEEP && !b.fire && !b.ride && !b.away) leave(b, 3 + Math.random() * 18);
        // in a hunting ground (a raft put them ashore there, the ground came up round them): out of shot they're
        // simply gone; in plain sight they head straight out of it
        if (!b.away && !b.ride && (b.wildT = (b.wildT || 0) - dt) <= 0) {
          b.wildT = 0.5;
          const zq = zoneAt(b.P.x, b.P.z), zn = zq && !zq.ring ? zq : null; // (the burning ring has no edge near by to walk to)
          if (zn) {
            camera.getWorldDirection(tmpV);
            const dx = b.P.x - camera.position.x, dz = b.P.z - camera.position.z, d = Math.hypot(dx, dz) || 1;
            const seen = dp < 45 && (dx * tmpV.x + dz * tmpV.z) / (d * (Math.hypot(tmpV.x, tmpV.z) || 1)) > 0.45;
            if (!seen) { b.fire = null; leave(b, 4 + Math.random() * 10); }
            else if (b.state !== 'walk' || !b.leaving) {
              const ox = b.P.x - zn.x, oz = b.P.z - zn.z, od = Math.hypot(ox, oz) || 1;
              quiet(b); b.fire = null;
              walkTo(b, { x: zn.x + ox / od * (zn.r + 14), z: zn.z + oz / od * (zn.r + 14) });
              b.run = true; b.gaitT = 99; b.leaving = true; b.t = 60; b.blocks = -99;
            }
          } else b.leaving = false;
        }
        if (b.away) {
          b.char.root.visible = false; setHidden(b.label, true); b.rod.visible = false;
          b.backT -= dt;
          // someone you had not met (another name in other clothes), or the one from before, catching up
          if (b.stranger && b.backT < 2.5) { b.stranger = false; b.newAt = now + 90; b.nature = nature(); rename(b); b.char.apply(randomLook()).catch(() => {}); }
          if (onLand && b.backT <= 0 && !place(b, P.x, P.z, true)) b.backT = 2 + Math.random() * 3;
          continue;
        }
        const pose = live(b, dt, P, dp);
        if (b.P.grounded) { // (the ground under them, worked out as they move)
          if (b.state === 'raftRide') { b.P.y = rafts.seatPos(b.ride, 1).y; b.ground = null; }
          else b.P.y = Math.max(b.ground ?? (b.ground = sample(b.P.x, b.P.z).h), b.state === 'toRaft' ? -0.6 : -99);
        }
        b.P.land = Math.max(0, b.P.land - dt * 3);

        // draw nearby bots only
        const vis = dp < SHOW && b.char.ready;
        b.char.root.visible = vis;
        if (!vis) { setHidden(b.label, true); b.rod.visible = false; pops.drop(b.id); continue; }
        b.char.animate(dt, b.P, b.v, pose);
        if (b.rod.visible) { // the rod rides in their right hand
          b.char.hand('R', handV);
          b.rod.position.copy(handV);
          rodEuler.y = b.P.face;
          b.rod.quaternion.setFromEuler(rodEuler);
        }
        tmpV.set(b.P.x, b.P.y + 2.05, b.P.z).project(camera);
        if (tmpV.z > 1 || dp > TAG) { setHidden(b.label, true); pops.place(b.id, dt); continue; }
        setHidden(b.label, false);
        const lx = Math.round(((tmpV.x + 1) / 2) * w), ly = Math.round(((1 - tmpV.y) / 2) * h);
        if (lx !== b.lx || ly !== b.ly) { b.lx = lx; b.ly = ly; b.label.style.transform = `translate(${lx}px, ${ly}px) translate(-50%, -100%)`; } // (whole pixels, as net.js does it)
        pops.place(b.id, dt, lx, ly - 26); // an emoji: just above the name
        const op = Math.round(Math.max(0.35, 1 - dp / TAG) * 50) / 50;
        if (op !== b.op) { b.op = op; b.label.style.opacity = String(op); }
      }
    },
  };

  /** n of the people of the land (folk/) are drawn: as many of the hikers furthest off stand aside meanwhile, so no more
   *  figures are drawn than ever (one always stays) */
  function makeRoom(n, p) {
    const on = bots.filter((b) => !b.away), want = Math.max(1, bots.length - n);
    for (const b of bots) if (b.away) b.backT = Math.max(b.backT, on.length >= want ? 3 : 0);
    if (on.length <= want) return;
    const b = on.map((o) => ({ o, d: Math.hypot(o.P.x - p.x, o.P.z - p.z) })).sort((a, c) => c.d - a.d)[0];
    if (b.d > 24 && !b.o.ride && !b.o.fire) leave(b.o, 5);
  }

  /** out of the world for a while */
  function leave(b, backIn) {
    quiet(b); b.away = true; b.backT = backIn; b.stranger = now > b.newAt && chance(0.45);
    if (b.stranger) b.backT = Math.max(b.backT, 6);
    b.P.grounded = true; b.P.vy = 0; b.v = 0;
  }

  /** one bot's moment: what they do, and the pose for it (null: walking, jumping, standing as anyone does) */
  function live(b, dt, P, dp) {
    if (b.emoji && (b.emoji.t -= dt) <= 0) { if (dp < TAG && b.char.root.visible) pops.show(b.id, b.emoji.k); b.emoji = null; }
    if (b.state !== 'fish') b.rod.visible = false;
    if (!b.P.grounded) { airborne(b, dt, dp); return null; }
    b.t -= dt;

    // you came by: mostly nothing at all, sometimes a look up, now and then a small hello
    if (dp < PASS && now > b.passAt && !b.ride) {
      b.passAt = now + long(80, 140, 600);
      if (now - lastHello > 30 && chance(0.26 * b.nature.social)) { lastHello = now; notice(b, 'pass', P, 1, long(0.8, 1.6, 6)); }
      else if (chance(0.5)) b.glance = { to: P, t: long(0.7, 1, 4) };
    }
    if (b.re && (b.re.t -= dt) <= 0) answer(b);
    if (b.fire && !b.isLit(b.fire) && b.state !== 'toFire') { b.fire = null; next(b); } // the fire's out: get up and go

    switch (b.state) {
      case 'toRaft': case 'raftRide': {
        const r = b.ride, alive = rafts && rafts.aboard && rafts.raft === r;
        if (!alive) { // you got off (or rowed away): step ashore and carry on
          const rode = b.state === 'raftRide';
          b.ride = null;
          if (rode) {
            rafts.clearSeat(r, 1);
            let spot = null;
            for (let k = 0; k < 24 && !spot; k++) { const a = Math.random() * Math.PI * 2, d = 2 + k * 0.8, x = b.P.x + Math.sin(a) * d, z = b.P.z + Math.cos(a) * d; if (walkable(x, z)) spot = { x, z }; }
            if (!spot) { leave(b, 5 + Math.random() * 10); return null; }
            b.P.x = spot.x; b.P.z = spot.z; b.v = 0; b.ground = null;
            if (chance(0.7)) { act(b, pick(['bow', 'wave', null]), pick(['heart', 'good', 'party', null]), P); return null; } // thanks for the ride
          }
          next(b); return null;
        }
        const seat = rafts.seatPos(r, 1);
        if (b.state === 'toRaft') {
          const dist = Math.hypot(seat.x - b.P.x, seat.z - b.P.z);
          if (dist > 45 || rafts.seat !== 0) { b.ride = null; next(b); return null; } // you were off before they got there
          if (dist < 1.6) { b.state = 'raftRide'; rafts.setSeat(r, 1, { kind: 'bot', name: b.name }); }
          else { step(b, seat.x, seat.z, (dist > 14 ? RUN : WALK) * 0.9, dt, true); return null; } // straight in, wading the last stretch
        }
        b.P.x = seat.x; b.P.z = seat.z; b.P.face = seat.hdg; b.v = 0;
        feel(b, dt * 0.03, ['love', 'smile', 'good', 'wow']);
        return rafts.bowPose(performance.now());
      }
      case 'toFire': {
        if (!b.isLit(b.fire)) { b.fire = null; next(b); return null; }
        if (b.t > 0) { move(b, 0, dt); return b.v > 0.3 ? null : stillPose(b, dt); }
        const dist = Math.hypot(b.seat.x - b.P.x, b.seat.z - b.P.z); // on the way: walk (run if it's far), straight to the seat
        const ax = b.P.x + Math.sin(b.P.face) * 1.2, az = b.P.z + Math.cos(b.P.face) * 1.2;
        if (dist > 2 && sample(ax, az).h < 0.1) { b.fire = null; stand(b, 1); return null; } // water in the way: give up
        step(b, b.seat.x, b.seat.z, dist < 1.2 ? WALK * 0.6 : (dist > 20 ? RUN : WALK) * 0.9, dt, true);
        if (dist < 0.25 + b.v * dt) { b.P.x = b.seat.x; b.P.z = b.seat.z; b.v = 0; b.ground = null; b.state = 'fireSit'; b.sitT = 0; b.t = 60 + Math.random() * 150; feel(b, 0.3, ['smile', 'love', 'hi']); }
        return null;
      }
      case 'fireSit': {
        b.sitT += dt;
        turnTo(b, b.fire.x, b.fire.z, dt, 4);
        const k = Math.min(1, b.sitT / 0.8), o = stillPose(b, dt, FIRE_SIT);
        for (const c in o) o[c] *= k; // ease down onto the ground
        feel(b, dt * 0.02, ['sleepy', 'smile', 'heart', 'love']);
        if (b.t <= 0) { b.fire = null; b.then = 'up'; next(b); } // had enough rest
        return o;
      }
      case 'walk': return walking(b, dt);
      case 'follow': return following(b, dt);
      case 'stand': case 'gaze': {
        move(b, 0, dt);
        if (b.to) { if (turnTo(b, b.to.x, b.to.z, dt, 2.4) < 0.15) b.to = null; }
        if (b.t <= 0) { b.to = null; next(b); }
        return b.v > 0.3 ? null : stillPose(b, dt);
      }
      case 'map': {
        move(b, 0, dt); b.breath += dt;
        if (b.t <= 0) { feel(b, 0.1, ['good', 'sad']); next(b); }
        return { ...MAP_POSE, headX: MAP_POSE.headX + Math.sin(b.breath * 0.6) * 0.03 };
      }
      case 'pace': { // a few steps this way, a few that way
        if (b.t > 0) { move(b, 0, dt); return b.v > 0.3 ? null : stillPose(b, dt); }
        if (!b.leg) { const a = b.P.face + rnd(-2.6, 2.6), d = rnd(1.2, 5); b.leg = { x: b.P.x + Math.sin(a) * d, z: b.P.z + Math.cos(a) * d, t: 5 }; b.seeT = 0; }
        const dist = Math.hypot(b.leg.x - b.P.x, b.leg.z - b.P.z);
        if (dist < 0.5 || (b.leg.t -= dt) <= 0 || !step(b, b.leg.x, b.leg.z, gait(b), dt)) {
          b.leg = null; b.t = chance(0.3) ? 0.05 : long(0.2, 0.9, 5);
          if (--b.legs <= 0) next(b); else if (chance(0.12 * b.nature.jumpy)) leap(b);
        }
        return null;
      }
      case 'round': { // running a little ring for the fun of it
        b.P.face += b.spin * dt;
        if ((b.seeT -= dt) <= 0) { b.seeT = 0.12; b.wayClear = clear(b.P, b.P.x + Math.sin(b.P.face) * 1.3, b.P.z + Math.cos(b.P.face) * 1.3); }
        if (!b.wayClear || b.t <= 0) { next(b); return null; }
        move(b, gait(b), dt);
        if (chance(dt * 0.25 * b.nature.jumpy)) leap(b);
        return null;
      }
      case 'turn': { // round to face another way, and maybe another, as when one looks about for where to go
        move(b, 0, dt);
        if (!b.to) { const a = b.P.face + rnd(0.7, 2.9) * (chance(0.5) ? 1 : -1); b.to = { x: b.P.x + Math.sin(a) * 9, z: b.P.z + Math.cos(a) * 9 }; b.rate = rnd(3, 9); }
        if (b.t <= 0 && turnTo(b, b.to.x, b.to.z, dt, b.rate) < 0.2) { b.to = null; b.t = long(0.2, 0.9, 5); if (--b.legs <= 0) next(b); }
        return b.v > 0.3 ? null : stillPose(b, dt);
      }
      case 'hops': {
        move(b, 0, dt);
        if (b.t > 0) return null;
        if (b.hops-- <= 0) { b.hops = 0; settle(b); return null; }
        leap(b); b.t = chance(0.5) ? rnd(0.01, 0.12) : long(0.1, 0.35, 2.2);
        if (chance(0.35)) b.P.face += rnd(-0.9, 0.9);
        return null;
      }
      case 'face': { // an unhurried turn toward someone, then the wave, the bow, the hop — or only the emoji
        move(b, 0, dt);
        turnTo(b, b.to.x, b.to.z, dt, 3.4);
        if (b.t <= 0) {
          b.to = null;
          if (b.move === 'jump') jumps(b, someJumps()); else if (b.move) emote(b, b.move); else { if (!b.withT) stand(b, long(0.8, 1.2, 6)); else settle(b); }
        }
        return b.v > 0.3 ? null : stillPose(b, dt);
      }
      case 'with': { // standing about with someone
        const o = b.mate;
        move(b, 0, dt);
        if (!o || o.away || near(o.P, b.P) > 7) { b.withT = 0; next(b); return null; }
        turnTo(b, o.P.x, o.P.z, dt, 2.6);
        if ((b.withT -= dt) <= 0) { b.withT = 0; if (chance(0.3)) act(b, 'wave', null, o.P); else next(b); return null; }
        if (b.t <= 0) {
          b.t = long(1.6, 3.4, 14);
          const k = weigh([[5, null], [2, 'smile'], [1.6, 'lol'], [1, 'love'], [1, 'good'], [1, 'heart'], [0.7, 'wow'], [1.1 * b.nature.jumpy, 'jump'], [1, 'cheer'], [0.9, 'clap'], [0.8, 'shrug'], [0.7, 'dance'], [0.5, 'bow'], [0.5, 'shy']]);
          if (k) { if (EMOTES[k] || k === 'jump') act(b, k, null, o.P); else show(b, k, 0.05); notice(o, k, b.P, 0.6, long(0.7, 1.1, 4)); }
        }
        return b.v > 0.3 ? null : stillPose(b, dt);
      }
      case 'fish': return fishing(b, dt);
      case 'shore': return skimming(b, dt);
      case 'emote': {
        move(b, 0, dt); b.emoteT += dt;
        const pose = EMOTES[b.emote].pose(b.emoteT);
        if (b.emote === 'sit' && b.emoteT > 1) { // sat in the grass, looking about
          const o = stillPose(b, dt, pose);
          feel(b, dt * 0.02, ['sleepy', 'smile', 'love']);
          if (b.t <= 0) next(b);
          return o;
        }
        if (b.emote === 'lie' && b.emoteT > 6) feel(b, dt * 0.02, ['sleepy']);
        if (b.t <= 0) settle(b);
        return pose;
      }
      default: next(b); return null;
    }
  }
  /** done with a move: back to whoever they were standing with, or on to something else */
  function settle(b) {
    if (b.withT > 0 && b.mate && !b.mate.away) { b.state = 'with'; b.t = long(0.8, 2.5, 9); b.emote = null; } else next(b);
  }

  function walking(b, dt) {
    if (b.pause > 0) { // stopped on the way to look round
      b.pause -= dt; move(b, 0, dt);
      if (b.pause <= 0 && chance(0.18) && !b.leaving) { go(b); return null; } // thought better of it
      return b.v > 0.3 ? null : stillPose(b, dt);
    }
    const dist = Math.hypot(b.tx - b.P.x, b.tz - b.P.z);
    if (dist < 1.1 || b.t <= 0) { arrive(b); return null; }
    if ((b.gaitT -= dt) <= 0) { b.gaitT = long(1.2, 5, 25); if (!b.leaving) b.run = dist > 6 && chance((b.run ? 0.35 : 0.4) * b.nature.quick); }
    const at = b.side || { x: b.tx, z: b.tz };
    if (b.side && Math.hypot(at.x - b.P.x, at.z - b.P.z) < 1) b.side = null;
    if (!step(b, at.x, at.z, gait(b), dt)) { // something in the way: round it, then on; after a few tries leave it be
      if (++b.blocks > 5) { stand(b, long(0.4, 1.2, 6)); return null; }
      const a = b.P.face + (b.blocks > 1 && b.sideWas ? b.sideWas : (b.sideWas = chance(0.5) ? 1 : -1)) * rnd(0.7, 1.5), d = rnd(2.5, 6);
      b.side = { x: b.P.x + Math.sin(a) * d, z: b.P.z + Math.cos(a) * d }; b.seeT = 0;
      return null;
    }
    // a jump on the way, for no reason; running, often two or three
    if (b.v > 1 && chance(dt * (b.run ? 0.07 : 0.02) * b.nature.jumpy)) { b.hops = b.run ? weigh([[5, 0], [3, 1], [1.5, 2], [0.6, 4]]) : 0; leap(b); }
    else if (b.hops > 0 && b.v > 1 && chance(dt * 6)) { b.hops--; leap(b); }
    else if (dist > 5 && chance(dt * 0.045) && !b.leaving) { b.pause = long(0.5, 1.5, 10); b.hops = 0; }
    return null;
  }

  /** where they were going: do the thing they came for */
  function arrive(b) {
    const k = b.after; b.after = null; b.hops = 0;
    if ((k === 'fish' || k === 'shore') && b.water) {
      b.last.unshift('water'); b.last.length = Math.min(3, b.last.length);
      b.state = k; b.t = k === 'fish' ? long(20, 30, 140) : long(6, 12, 50); b.castT = rnd(1.5, 5); b.stoneAt = rnd(0.8, 4); b.throwT = 9; b.castFor = 0;
      return;
    }
    if (k === 'thing' && chance(0.85)) { stand(b, long(1, 2.4, 12)); b.to = b.see; feel(b, 0.3, ['love', 'wow', 'good', 'smile']); return; }
    if (k === 'gaze') { stand(b, long(2, 6, 40)); b.to = b.water || view(b); feel(b, 0.16, ['love', 'smile', 'wow']); return; }
    if (k === 'sit' && level(b)) { emote(b, 'sit', long(9, 20, 110)); b.then = 'up'; return; }
    next(b);
  }

  /** tagging along behind another, or going over to them */
  function following(b, dt) {
    const o = b.mate;
    if (!o || o.away || o.ride || b.t <= 0 || near(o.P, b.P) > 60) { b.mate = null; next(b); return null; }
    const d = near(o.P, b.P);
    b.stoodT = d < b.gap + 0.8 && o.v < 0.5 ? b.stoodT + dt : 0;
    if (b.stoodT > 0.5 && b.meet && !o.fire) { // caught up with them, and they are standing there
      b.state = 'with'; b.withT = long(5, 9, 45); b.t = long(0.4, 1.2, 4);
      if ((o.state === 'stand' || o.state === 'pace' || o.state === 'turn' || o.state === 'hops') && chance(0.75)) { o.state = 'with'; o.mate = b; o.withT = b.withT * rnd(0.6, 1.3); o.t = long(1.5, 3, 8); o.to = null; } // (they may take no notice)
      return null;
    }
    if (b.stoodT > 6 && !b.meet) { next(b); return null; }
    const far = d > b.gap + (b.v > 0.4 ? 0 : 1.3); // (they let them get a few steps ahead before going after them)
    if (!far) { move(b, 0, dt); if (b.v < 0.3) { turnTo(b, o.P.x, o.P.z, dt, 2); return stillPose(b, dt); } return null; }
    b.run = d > 11 || (b.run && d > 5);
    if (!step(b, o.P.x, o.P.z, Math.max(gait(b), Math.min(RUN, o.v)), dt)) { b.t -= 1; b.P.face += rnd(-1.4, 1.4); if (chance(0.2)) next(b); return null; }
    if (b.v > 1 && chance(dt * 0.06 * b.nature.jumpy)) leap(b);
    return null;
  }

  function fishing(b, dt) {
    b.rod.visible = true;
    move(b, 0, dt);
    if (b.water) turnTo(b, b.water.x, b.water.z, dt, 2.5);
    // a cast now and then: a flick of the rod and a splash out on the water
    if ((b.castT -= dt) <= 0) {
      b.castT = long(5, 14, 60); b.castFor = 0.45;
      if (chance(0.3)) feel(b, 0.8, ['party', 'wow', 'love', 'sad', 'sad']); // (something bit, or got away)
    }
    let pose = stillPose(b, dt, FISH_POSE);
    if (b.castFor > 0) {
      const was = b.castFor; b.castFor -= dt;
      pose = { ...FISH_POSE, armRX: -2.1, elbowR: -0.3, lean: -0.05 };
      if (was > 0.12 && b.castFor <= 0.12 && fx) {
        const a = b.P.face, d = 7 + Math.random() * 4, sx = b.P.x + Math.sin(a) * d, sz = b.P.z + Math.cos(a) * d, sh = sample(sx, sz).h;
        if (sh < 0.2) fx.splash(sx, Math.max(sh, 0) + 0.15, sz, 5);
      }
    }
    if (b.t <= 0) next(b);
    return pose;
  }

  /** standing at the edge, skimming stones: a swing of the arm, and one to four taps going out over the water */
  function skimming(b, dt) {
    move(b, 0, dt);
    if (b.water) turnTo(b, b.water.x, b.water.z, dt, 2);
    if ((b.stoneAt -= dt) <= 0) { b.stoneAt = long(1.8, 3.6, 18); b.throwT = 0; b.taps = weigh([[4, 1], [3, 2], [2, 3], [1, 4]]); b.tap = 0; }
    b.throwT += dt;
    if (fx && b.tap < b.taps && b.throwT > 0.62 + b.tap * 0.24) {
      const a = b.P.face, d = 5 + b.tap * 2.6, sx = b.P.x + Math.sin(a) * d, sz = b.P.z + Math.cos(a) * d, sh = sample(sx, sz).h;
      if (sh < 0.2) fx.splash(sx, Math.max(sh, 0) + 0.15, sz, 4 - Math.min(2, b.tap));
      if (++b.tap === 4) feel(b, 0.8, ['party', 'wow']);
    }
    const o = stillPose(b, dt), t = b.throwT;
    if (t < 0.95) { // back, then through
      const back = Math.min(1, t / 0.2), thru = Math.max(0, Math.min(1, (t - 0.34) / 0.1)), off = Math.max(0, (t - 0.7) / 0.25);
      o.armRX = (1.25 * back - 3 * thru) * (1 - off); o.armRZ = 0.06 + 0.8 * back * (1 - off); o.elbowR = -0.2 - 0.9 * (back - thru); o.twist = (-0.5 * back + 1.1 * thru) * (1 - off); o.lean = 0.14;
    }
    if (b.t <= 0) next(b);
    return o;
  }
}
