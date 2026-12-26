// What the people of the land are at when you come by (people.js: does): each a pose for a moment t (s), in the channels
// the bots and the emotes use, and what they hold or have about them (props.js). Pure, but for the poses it borrows.
import { EMOTES, FIRE_SIT } from '../emotes.js';
import { seatPose } from '../seats.js';

export const STAND = { drop: 0, back: 0, lean: 0, twist: 0, legL: 0, legR: 0, kneeL: 0.04, kneeR: 0.04, armLX: 0, armRX: 0, armLZ: -0.06, armRZ: 0.06, elbowL: -0.2, elbowR: -0.2 };
const S = Math.sin, ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** 0..1..0 over `on` seconds, once every `every` */
const now_ = (t, every, on, at = 0) => { const u = (((t - at) % every) + every) % every; return u < on ? ease(u / 0.35) * ease((on - u) / 0.35) : 0; };
const breath = (t, o) => ({ ...STAND, ...o, lean: (o.lean || 0) + S(t * 1.5) * 0.012, sway: S(t * 0.5) * 0.02, headY: (o.headY || 0) + S(t * 0.37) * 0.12 });
/** a folding chair's seat (props.js), as seats.js measures one */
export const CHAIR = { use: 'sit', seat: 0.4, front: 0.2, w: 0.46, d: 0.42, h: 0.8 };

/** flat on the back, as the emote has it */
const LIE = (t) => EMOTES.lie.pose(1 + t);
/** something small worked on in the hands: how quick, and whether it is held up to the mouth now and then */
function work(hold, quick = 4, lift = 0) {
  return { hold, pose: (t) => { const u = lift * now_(t, 8, 1.8, 5), a = S(t * quick); return breath(t, { armLX: -0.85 - 0.35 * u, armLZ: 0.22, elbowL: -1.35 - 0.3 * u, armRX: -0.88 - 0.3 * u + 0.05 * a, armRZ: -0.24 + 0.05 * S(t * quick * 0.7), elbowR: -1.35 - 0.3 * u + 0.14 * a * (1 - u), headX: 0.34 - 0.2 * u, headY: 0.35 * now_(t, 11, 2.2, 8) }); } };
}
/** a book on one arm, a pencil in the other hand */
function write(hold, much = 1) { return { hold, pose: (t) => { const w = now_(t, 7, 4.4) * much; return breath(t, { armLX: -0.8, armLZ: 0.18, elbowL: -1.3, armRX: -0.85, armRZ: -0.22 + 0.04 * S(t * 9) * w, elbowR: -1.35 + 0.05 * S(t * 11) * w, headX: 0.36 * Math.min(1, 0.3 + w), headY: 0.4 * now_(t, 7, 2.2, 4.8) }); } }; }
/** bends to pick something, and up again */
function stoop(hold) { return { hold, pose: (t) => { const k = now_(t, 6, 3.2); return breath(t, { lean: 0.85 * k, drop: -0.16 * k, legL: -0.55 * k, legR: -0.35 * k, kneeL: 0.04 + 0.8 * k, kneeR: 0.04 + 0.65 * k, armRX: -0.3 - 0.95 * k, armRZ: 0.05 * S(t * 5) * k, elbowR: -0.5 + 0.3 * k, armLX: -0.6, armLZ: -0.1, elbowL: -1.2, headX: 0.12 + 0.05 * k }); } }; }
function stirs(prop, hold) { return { prop, hold, pose: (t) => { const n = now_(t, 11, 3, 8), a = t * 2.4; return breath(t, { armRX: (-0.95 + 0.16 * S(a)) * (1 - n) - 1.5 * n, armRZ: 0.05 + 0.18 * Math.cos(a) * (1 - n), elbowR: -0.75 - 0.95 * n, armLX: -0.2, armLZ: -0.4, elbowL: -1.4, lean: 0.12 * (1 - n), headX: 0.25 - 0.1 * n + 0.14 * Math.max(0, S(t * 6)) * now_(t, 11, 1.2, 9.8) }); } }; }
function clapping(t, k, o) { const c = Math.max(0, S(t * 13)) * 0.34; return breath(t, { ...o, armLX: (o.armLX || 0) * (1 - k) - 1.25 * k, armRX: (o.armRX || 0) * (1 - k) - 1.25 * k, armLZ: (o.armLZ || -0.06) * (1 - k) + (0.55 - c) * k, armRZ: (o.armRZ || 0.06) * (1 - k) + (-0.55 + c) * k, elbowL: (o.elbowL || -0.2) * (1 - k) - 1.0 * k, elbowR: (o.elbowR || -0.2) * (1 - k) - 1.0 * k }); }
/** points one's own way (d: 1 left, -1 right) and shakes the head at the other's */
function quarrel(t, d) { const k = 0.35 + 0.65 * now_(t, 3.2, 1.9), no = now_(t, 3.2, 1.2, 2); const arm = d > 0 ? { armLX: -1.0 * k, armLZ: -1.0 * k, elbowL: -0.15, armRX: 0.05, armRZ: 0.4, elbowR: -1.4 } : { armRX: -1.0 * k, armRZ: 1.0 * k, elbowR: -0.15, armLX: 0.05, armLZ: -0.4, elbowL: -1.4 }; return breath(t, { ...arm, headY: d * 0.5 * k * (1 - no) - d * 0.5 * no + 0.25 * S(t * 11) * no, lean: 0.06 }); }

export const DOING = {
  /** dusts the empty chair, twice; then stands by it, straight as he can */
  chair: { prop: 'chairBy', pose: (t) => { const k = now_(t, 11, 2.2); return breath(t, { lean: 0.5 * k, armRX: -0.95 * k, armRZ: 0.06 + 0.3 * k, elbowR: -0.2 - 0.3 * k + S(t * 5.7) * 0.35 * k, armLX: 0.25 * k, headX: 0.15 * k, headY: 0.5 * now_(t, 11, 4, 5) }); } },
  /** shells beans out of a basket on her arm */
  beans: { hold: 'basket', pose: (t) => breath(t, { armLX: -0.75, armLZ: 0.12, elbowL: -1.25, armRX: -0.7 + S(t * 6) * 0.06, armRZ: -0.2, elbowR: -1.35 + S(t * 6) * 0.16, headX: 0.32 - 0.3 * now_(t, 9, 2.4) }) },
  /** can't stand still */
  fidget: { pose: (t) => { const k = now_(t, 5, 1.4); return breath(t, { drop: -0.1 * Math.abs(S(t * 7)) * k, kneeL: 0.04 + 0.4 * Math.abs(S(t * 7)) * k, kneeR: 0.04 + 0.4 * Math.abs(S(t * 7)) * k, legL: -0.2 * k, legR: -0.2 * k, armLZ: -0.1 - 0.5 * k, armRZ: 0.1 + 0.5 * k, elbowL: -0.5, elbowR: -0.5, headY: S(t * 1.3) * 0.5, sway: S(t * 2.2) * 0.05 }); } },
  /** trims a wick, the lamp held up before her */
  wick: { hold: 'lamp', pose: (t) => breath(t, { armLX: -1.05, armLZ: 0.1, elbowL: -1.0, armRX: -1.0, armRZ: -0.22, elbowR: -1.1 + S(t * 4) * 0.06 * now_(t, 6, 3), headX: 0.2 }) },
  /** warms up for the next race; stops to see to a lace */
  warmup: { pose: (t) => { const lace = now_(t, 13, 3, 8), j = 1 - lace; const a = S(t * 8.5);
    return { ...STAND, drop: -0.05 * Math.abs(a) * j - 0.45 * lace, lean: 0.05 + 0.6 * lace, legL: (-0.55 * Math.max(0, a)) * j - 1.4 * lace, legR: (-0.55 * Math.max(0, -a)) * j + 0.25 * lace, kneeL: 0.9 * Math.max(0, a) * j + 1.45 * lace + 0.04, kneeR: 0.9 * Math.max(0, -a) * j + 1.3 * lace + 0.04,
      armLX: 0.5 * a * j - 1.0 * lace, armRX: -0.5 * a * j - 1.0 * lace, elbowL: -1.3 * j - 0.5 * lace, elbowR: -1.3 * j - 0.5 * lace, headX: 0.25 * lace }; } },
  /** yawns; stretches */
  yawn: { pose: (t) => { const k = now_(t, 8, 2.8); return breath(t, { armRX: -2.0 * k, armRZ: 0.06 - 0.35 * k, elbowR: -0.2 - 1.5 * k, armLX: -0.2 * k, lean: -0.1 * k, headX: -0.3 * k, headY: 0.15 }); }, yawns: (t) => now_(t, 8, 2.8) },
  /** calls the race to nobody, a megaphone at his mouth */
  announce: { hold: 'megaphone', pose: (t) => { const k = 0.4 + 0.6 * now_(t, 7, 5); return breath(t, { armRX: -1.55, armRZ: -0.25, elbowR: -1.55, armLX: -2.2 * now_(t, 7, 1.6, 2), armLZ: -0.4 * k, twist: S(t * 0.9) * 0.35, headY: S(t * 0.9) * 0.3, lean: -0.05 }); } },
  /** hops on the spot, heel to heel */
  bounce: { pose: (t) => { const k = 0.25 + 0.75 * now_(t, 6, 2.4), h = Math.abs(S(t * 5.5)); return breath(t, { drop: -0.08 * (1 - h) * k, kneeL: 0.04 + 0.45 * (1 - h) * k, kneeR: 0.04 + 0.45 * (1 - h) * k, legL: -0.22 * (1 - h) * k, legR: -0.22 * (1 - h) * k, toeL: 0.5 * h * k, toeR: 0.5 * h * k, armLZ: -0.35, armRZ: 0.35, elbowL: -0.9, elbowR: -0.9 }); }, up: (t) => Math.abs(S(t * 5.5)) * 0.09 * now_(t, 6, 2.4) },
  /** a map held upside down; it is he who turns round */
  map: { hold: 'map', turn: (t) => ease((t % 9) / 1.6) * 1.9 + Math.floor(t / 9) * 1.9, pose: (t) => breath(t, { lean: 0.06, armLX: -0.72, armRX: -0.76, armLZ: 0.12, armRZ: -0.12, elbowL: -1.15, elbowR: -1.1, headX: 0.34 - 0.55 * now_(t, 9, 2.2, 3) }) },
  /** measures how far it is, to anything */
  measure: { pose: (t) => { const k = now_(t, 8, 4.5); return breath(t, { armRX: -1.5 * k, armRZ: 0.02, elbowR: -0.08 - 0.12 * (1 - k), armLX: -0.5 * k, elbowL: -1.4 * k - 0.2, headY: S(t * 0.6) * 0.3 * (1 - k), lean: 0.05 * k }); } },
  /** asks the echo; bows when it answers */
  bow: { pose: (t) => { const u = t % 12; if (u > 6 && u < 8.6) { const k = ease((u - 6) / 0.6) * ease((8.6 - u) / 0.6); return breath(t, { lean: 0.95 * k, headX: 0.35 * k, legL: -0.1 * k, legR: -0.1 * k, back: -0.12 * k }); } return u < 3.4 ? EMOTES.call.pose(u) : breath(t, { headY: 0.35 * now_(t, 12, 2.4, 3.5) }); } },
  /** holds her breath: dead still; then lets it go */
  breath: { pose: (t) => { const k = now_(t, 14, 2.6, 11); return { ...STAND, armLX: -0.25, armRX: -0.25, elbowL: -1.5, elbowR: -1.5, armLZ: 0.2, armRZ: -0.2, lean: 0.18 * k - 0.05, drop: -0.05 * k, headX: 0.2 * k }; } },
  /** minds his fire, nodding off */
  fire: { fire: true, sits: true, pose: (t) => { const k = now_(t, 9, 5.5); return { ...FIRE_SIT, headX: 0.42 * k, lean: FIRE_SIT.lean + 0.12 * k, headY: 0.1 * S(t * 0.4) }; }, eyes: (t) => now_(t, 9, 5.5) > 0.6 },
  /** splits logs */
  chop: { hold: 'axe', prop: 'logs', pose: (t) => { const u = t % 6.5; if (u > 2.6) return breath(t, { armRX: -0.3, elbowR: -0.5, headX: 0.25 * now_(t, 6.5, 2, 4) });
    const w = u % 1.3, a = w < 0.62 ? -0.3 - 2.3 * ease(w / 0.62) : w < 0.8 ? -2.6 + 1.6 * ease((w - 0.62) / 0.18) : -1.0 + 0.7 * ease((w - 0.8) / 0.5);
    return { ...STAND, armRX: a, armLX: a + 0.15, armLZ: 0.35, armRZ: -0.1, elbowL: -0.35, elbowR: -0.15, lean: w > 0.62 && w < 1 ? 0.3 : 0.06, legL: -0.25, kneeL: 0.25, legR: 0.22, kneeR: 0.18, axe: true }; } },
  /** looks down at a fire far below through his field glasses; waves when it flickers */
  lookout: { hold: 'glass', pose: (t) => { const w = now_(t, 12, 2.4, 8); return breath(t, { armLX: -1.62 + 1.5 * w, armRX: -1.62 - 1.0 * w, armLZ: 0.3 - 0.35 * w, armRZ: -0.3 + (0.55 + S(t * 10) * 0.38) * w, elbowL: -1.3 + 1.05 * w, elbowR: -1.3 + 0.95 * w, headX: 0.14, lean: 0.06 }); } },
  /** sews */
  sew: { pose: (t) => { const s = (t % 1.7) / 1.7; return breath(t, { armLX: -0.85, armLZ: 0.2, elbowL: -1.35, armRX: -0.9 - 0.35 * ease(s * 2) * ease((1 - s) * 2), armRZ: -0.12 + 0.35 * ease(s * 2) * ease((1 - s) * 2), elbowR: -1.35 + 0.4 * ease(s * 2) * ease((1 - s) * 2), headX: 0.34 }); } },
  /* ---------- the people of the tales ---------- */
  /** dances, for two, alone */
  dance: { pose: (t) => { const a = S(t * 4.4), b_ = S(t * 2.2), k = Math.abs(a); return { ...STAND, drop: -0.05 * k, sway: b_ * 0.1, twist: b_ * 0.35, legL: -0.4 * Math.max(0, a), legR: -0.4 * Math.max(0, -a), kneeL: 0.08 + 0.7 * Math.max(0, a), kneeR: 0.08 + 0.7 * Math.max(0, -a),
    armLX: -1.0 + 0.5 * b_, armRX: -1.0 - 0.5 * b_, armLZ: -0.75, armRZ: 0.75, elbowL: -0.7 - 0.3 * a, elbowR: -0.7 + 0.3 * a, headY: b_ * 0.3, headZ: b_ * 0.1 }; }, turn: (t) => Math.floor(t / 6) * Math.PI * 2 + ease((t % 6 - 4.4) / 1.5) * Math.PI * 2 },
  tinkerbox: work('musicbox'), carve: work('plate', 5), carvemask: work('mask', 4), float: work('float', 4, 1), compass: work('compass', 2.4), wheel: work('wheel', 3), doll: work('bear', 2), weave: work('blanket', 3), net: work('net', 2.2, 1), stitch: work('sailcloth', 2.4), furcoat: work('fur', 1.8), rocket: work('rocket', 5), grind: { ...work('axehead', 6), prop: 'axes' },
  jot: write('book'), readbook: write('book', 0.4), redpen: write('paper', 1.5),
  /** a hand to the ear, on a peak */
  listen: { pose: (t) => { const k = 0.55 + 0.45 * now_(t, 9, 6); return breath(t, { armRX: -1.75 * k, armRZ: 0.35 * k, elbowR: -2.0 * k, headY: -0.35 + 0.2 * S(t * 0.4), headX: -0.06, lean: 0.05 }); } },
  /** hangs a bell under the eaves, and shakes it to hear */
  hang: { hold: 'chime', pose: (t) => breath(t, { armRX: -2.55, armRZ: 0.12 + S(t * 9) * 0.05 * now_(t, 7, 2), elbowR: -0.25, armLX: -2.2 + 0.1 * S(t * 2), armLZ: -0.2, elbowL: -0.45, headX: -0.35, lean: -0.05 }) },
  /** practises a speech off a crumpled note; loses heart; starts over */
  rehearse: { hold: 'note', turn: (t) => Math.floor(t / 10) * Math.PI + ease((t % 10 - 8.6) / 1.2) * Math.PI, pose: (t) => { const oh = now_(t, 10, 2.2, 6), go = now_(t, 10, 4.5, 1); return breath(t, { armLX: -0.9, elbowL: -1.2, armLZ: 0.15, armRX: -0.9 * go - 1.9 * oh, armRZ: 0.25 * go - 0.3 * oh, elbowR: -0.4 - 1.5 * oh, headX: 0.3 - 0.35 * go + 0.25 * oh, lean: 0.12 * oh }); } },
  /** skims stones */
  toss: { pose: (t) => { const u = t % 5, w = ease(u / 0.9) * (u < 1.1 ? 1 : 0), th = u >= 1.1 && u < 1.9 ? Math.sin((u - 1.1) / 0.8 * Math.PI) : 0; return breath(t, { twist: 0.6 * w - 0.7 * th, armRX: 0.7 * w - 1.5 * th, armRZ: 0.5 * w + 0.3 * th, elbowR: -0.7 * w - 0.1, legL: -0.25 * (w + th), legR: 0.2 * (w + th), kneeL: 0.04 + 0.3 * (w + th), lean: 0.12 * (w + th), headX: 0.05 }); } },
  /** plays asleep in the grass, one eye open now and then */
  pretend: { sits: true, low: true, pose: (t) => LIE(t), eyes: (t) => now_(t, 6, 1.5) < 0.4 },
  /** stoops for flowers, a basket on the arm */
  pick: stoop('flowers'), berries: stoop('berries'), search: stoop(null),
  /** looks out for a bottle, one already in the arms */
  bottle: { hold: 'bottle', pose: (t) => breath(t, { armLX: -0.85, armRX: -0.85, armLZ: 0.3, armRZ: -0.3, elbowL: -1.55, elbowR: -1.55, headY: 0.4 * S(t * 0.4), toeL: 0.35 * now_(t, 8, 2), toeR: 0.35 * now_(t, 8, 2) }) },
  /** blows glass down a pipe, turning it */
  blow: { hold: 'pipe', pose: (t) => { const k = now_(t, 6, 3.6); return breath(t, { armLX: -1.25, armRX: -1.05, armLZ: 0.25, armRZ: -0.25, elbowL: -0.8, elbowR: -1.45, headX: 0.12 + 0.08 * k, lean: -0.05 + 0.1 * k, twist: 0.06 * S(t * 3) }); } },
  /** a sack over the shoulder; stops to look at what the tide brought */
  haul: { hold: 'sack', pose: (t) => { const k = now_(t, 11, 4, 5); return breath(t, { lean: 0.12 + 0.4 * k, armRX: -1.5, armRZ: 0.1, elbowR: -2.0, armLX: -0.7 * k, elbowL: -0.25 - 0.3 * k, headX: 0.25 * k, kneeL: 0.05 + 0.35 * k, kneeR: 0.05 + 0.35 * k, drop: -0.05 * k }); } },
  /** pulls at a shoe that will not come off (or shakes the sand out of it) */
  tug: { pose: (t) => { const p = Math.max(0, S(t * 5)) * now_(t, 5, 3.4), w = S(t * 3.1) * 0.06; return { ...STAND, legR: -1.35, kneeR: 1.5, armLX: -0.95 - 0.2 * p, armRX: -0.95 - 0.2 * p, armLZ: 0.2, armRZ: -0.1, elbowL: -0.55 - 0.4 * p, elbowR: -0.55 - 0.4 * p, lean: 0.32 - 0.25 * p, kneeL: 0.16, drop: -0.02, sway: w, headX: 0.3 }; }, up: (t) => 0.05 * Math.max(0, S(t * 9)) * now_(t, 5, 1.2, 3.6) },
  /** arms folded, not interested */
  slouch: { prop: 'cart', pose: (t) => breath(t, { armLX: -0.75, armRX: -0.8, armLZ: 0.5, armRZ: -0.5, elbowL: -1.75, elbowR: -1.7, lean: -0.08, headX: 0.1, headY: 0.35 * S(t * 0.3), legL: -0.18, kneeR: 0.12 }) },
  /** bids an empty lawn applaud, and does it himself */
  host: { pose: (t) => { const k = now_(t, 8, 3, 4), g = now_(t, 8, 2.6); return clapping(t, k, { armLX: -0.9 * g, armRX: -0.9 * g, armLZ: -0.8 * g, armRZ: 0.8 * g, elbowL: -0.3, elbowR: -0.3 }); } },
  applaud: { pose: (t) => { const k = 0.2 + 0.8 * now_(t, 6, 4); return clapping(t, k, { headX: -0.1 }); } },
  /** by the snowman, an arm about him */
  snowpal: { prop: 'snowman', pose: (t) => breath(t, { armRX: -0.45, armRZ: 0.85, elbowR: -0.2, headY: 0.7 * now_(t, 7, 4), sway: 0.05, armLX: -0.5 * now_(t, 7, 3), elbowL: -0.3 - 0.8 * now_(t, 7, 3) }) },
  /** pours tea, counting */
  pour: { hold: 'teapot', pose: (t) => { const k = now_(t, 7, 3.4); return breath(t, { armRX: -1.0 - 0.2 * k, armRZ: -0.1, elbowR: -0.95, armLX: -0.8, armLZ: 0.2, elbowL: -1.2, headX: 0.22, twist: 0.05 }); } },
  /** counts, a finger out at each tree */
  count: { pose: (t) => { const n = Math.floor(t / 1.4), k = ease((t % 1.4) / 0.4); return breath(t, { armRX: -1.45, armRZ: 0.1 + 0.35 * S(n * 1.7) * k, elbowR: -0.12 - 0.2 * (1 - k), headY: 0.4 * S(n * 1.7), armLX: 0.1, armLZ: -0.35, elbowL: -1.5 }); } },
  clouds: { pose: (t) => { const k = 0.35 + 0.65 * now_(t, 8, 5); return breath(t, { armRX: -2.4 * k, armRZ: 0.2 * S(t * 0.6), elbowR: -0.15, headX: -0.42, headY: 0.25 * S(t * 0.6), armLX: 0.25, armLZ: 0.2, elbowL: -0.7, lean: -0.1 }); } },
  gaze: { pose: (t) => breath(t, { headX: -0.42, lean: -0.07, armLX: 0.3, armRX: 0.3, armLZ: 0.22, armRZ: -0.22, elbowL: -0.75, elbowR: -0.75 }) },
  /** planes a bench, long strokes */
  plane: { prop: 'benchwip', pose: (t) => { const a = S(t * 2.6) * now_(t, 9, 6.4); return { ...STAND, lean: 0.55 + 0.12 * a, armLX: -1.25 - 0.4 * a, armRX: -1.2 - 0.4 * a, armLZ: 0.2, armRZ: -0.2, elbowL: -0.5 + 0.35 * a, elbowR: -0.5 + 0.35 * a, legL: -0.35, kneeL: 0.4, legR: 0.25, kneeR: 0.2, headX: 0.1 }; } },
  /** the two at the fork, each a different way (mate: the other) */
  argue: { pose: (t) => quarrel(t, 1), mate: (t) => quarrel(t + 1.6, -1) },
  /** hand in hand, neither of them first */
  hands: { pose: (t) => { const k = now_(t, 6, 2.4); return breath(t, { armRX: -0.1, armRZ: 0.42, elbowR: -0.12, armLX: -1.0 * k, armLZ: -0.1, elbowL: -0.5, headY: -0.5 * k, lean: -0.08 * k }); }, mate: (t) => { const k = now_(t, 6, 2.4, 3); return breath(t, { armLX: -0.1, armLZ: -0.42, elbowL: -0.12, armRX: -1.0 * k, armRZ: 0.1, elbowR: -0.5, headY: 0.5 * k, lean: -0.08 * k }); } },
  /** sets one flat stone on another, holding a breath */
  stack: { prop: 'cairn', pose: (t) => { const k = now_(t, 9, 6); return { ...STAND, drop: -0.42 * k, lean: 0.35 * k, legL: -1.25 * k, legR: -0.9 * k, kneeL: 1.4 * k + 0.04, kneeR: 1.5 * k + 0.04, armLX: -1.1 * k, armRX: -1.1 * k, armLZ: 0.2 * k, armRZ: -0.2 * k, elbowL: -0.5, elbowR: -0.5, headX: 0.25 * k }; } },
  // looking about on the ground for something small, a hand to the cap now and then
  seek: { pose: (t) => { const k = now_(t, 7, 2.4, 3); return breath(t, { lean: 0.16, headX: 0.3 - 0.25 * k, headY: 0.55 * S(t * 0.7) * (1 - k), armLX: -0.1, armLZ: -0.5, elbowL: -1.5, armRX: -0.1 - 2.2 * k, armRZ: 0.5 - 0.2 * k, elbowR: -1.5 - 0.35 * k, headZ: 0.12 * k }); } },
  squat: { prop: 'weed', pose: (t) => { const k = 1 - now_(t, 13, 3, 10); return { ...STAND, drop: -0.46 * k, lean: 0.3 * k, legL: -1.4 * k, legR: -1.3 * k, kneeL: 1.75 * k + 0.04, kneeR: 1.7 * k + 0.04, armLX: -0.9 * k, armRX: -1.15 * k + 0.12 * S(t * 3) * k, elbowL: -0.9, elbowR: -0.5, headX: 0.15 * k, headY: 0.15 * S(t * 0.8) }; } },
  /** so big; no, so big */
  boast: { pose: (t) => { const u = t % 9, w = u < 2.5 ? 0.45 : u < 7.5 ? 0.45 + 0.75 * ease((u - 2.5) / 2.2) : 1.2 * ease((9 - u) / 1.4); return breath(t, { armLX: -0.75, armRX: -0.75, armLZ: -0.15 - w, armRZ: 0.15 + w, elbowL: -0.3, elbowR: -0.3, headY: 0.3 * S(t * 1.2), lean: -0.05 }); } },
  brag: { pose: (t) => { const w = 0.3 + 0.8 * ease((t % 7) / 5); return breath(t, { armRX: -1.2, armRZ: 0.1 + 0.4 * w, elbowR: -0.5, armLX: 0.05, armLZ: -0.5, elbowL: -1.45, headX: -0.12, lean: -0.1 }); } },
  /** it is not hot at all */
  spicy: { pose: (t) => { const k = now_(t, 6, 4.4), f = S(t * 16) * 0.3 * k, h = Math.abs(S(t * 6)) * k; return breath(t, { armLX: -1.6 * k, armRX: -1.6 * k, armLZ: 0.1 - f, armRZ: -0.1 + f, elbowL: -1.7 * k - 0.2, elbowR: -1.7 * k - 0.2, headX: -0.25 * k, drop: -0.05 * h, kneeL: 0.05 + 0.3 * h, kneeR: 0.05 + 0.3 * h, legL: -0.14 * h, legR: -0.14 * h }); }, up: (t) => Math.abs(S(t * 6)) * 0.05 * now_(t, 6, 4.4), yawns: (t) => 0.8 * now_(t, 6, 4.4) },
  /** round and round the pot; tastes; nods three times */
  stir: stirs('pot', 'ladle'), cauldron: stirs('cauldron', 'paddle'),
  /** holds on tight to a pail */
  hug: { hold: 'pail', pose: (t) => breath(t, { armLX: -1.0, armRX: -1.0, armLZ: 0.42, armRZ: -0.42, elbowL: -1.4, elbowR: -1.4, headX: 0.25, headY: 0.4 * now_(t, 7, 2.5), lean: 0.08, drop: -0.02 * Math.abs(S(t * 9)) * now_(t, 9, 1.6) }) },
  /** on the back in the grass, counting on a finger */
  stars: { sits: true, low: true, pose: (t) => LIE(t) },
  winter: { sits: true, low: true, prop: 'leaves', pose: (t) => LIE(t), eyes: () => true },
  /** by the drying shoes; hides behind his hands */
  bashful: { prop: 'shoerack', pose: (t) => { const k = now_(t, 8, 3.4); return breath(t, { armLX: -1.95 * k, armRX: -1.95 * k, armLZ: 0.5 * k - 0.06, armRZ: -0.5 * k + 0.06, elbowL: -0.2 - 1.75 * k, elbowR: -0.2 - 1.75 * k, headX: 0.25 * k, lean: 0.08 * k }); } },
  tray: { hold: 'tray', pose: (t) => breath(t, { armLX: -0.8, armRX: -0.8, armLZ: 0.05, armRZ: -0.05, elbowL: -0.95, elbowR: -0.95, headY: 0.4 * S(t * 0.7), headX: 0.15 }) },
  /** beats time with an oar */
  drum: { hold: 'oar', pose: (t) => { const k = Math.max(0, S(t * 6)) * (0.4 + 0.6 * now_(t, 6, 4)); return breath(t, { armRX: -1.35 - 0.35 * k, armRZ: 0.1, elbowR: -0.55, armLX: -0.6 * k, armLZ: -0.4, elbowL: -0.9, drop: -0.05 * k, kneeL: 0.05 + 0.25 * k, kneeR: 0.05 + 0.25 * k, headX: 0.12 * k }); } },
  /** pulls a line taut, plucks it, nods */
  twine: { hold: 'line', pose: (t) => { const k = now_(t, 5, 2.4); return breath(t, { armLX: -1.0, armRX: -1.0, armLZ: -0.1 - 0.3 * k, armRZ: 0.1 + 0.3 * k, elbowL: -1.0 + 0.3 * k, elbowR: -1.0 + 0.3 * k, headX: 0.22 + 0.12 * Math.max(0, S(t * 8)) * now_(t, 5, 1, 3) }); } },
  paint: { prop: 'easel', hold: 'brush', pose: (t) => { const b_ = now_(t, 8, 5); return breath(t, { armRX: -1.35 + 0.18 * S(t * 2.1) * b_, armRZ: 0.05 + 0.2 * S(t * 1.3) * b_, elbowR: -0.55, armLX: -0.7, armLZ: 0.15, elbowL: -1.2, headZ: 0.15 * now_(t, 8, 2.4, 5.4), lean: -0.06 * now_(t, 8, 2.4, 5.4) }); } },
  /** bends to every clue with a glass */
  inspect: { hold: 'lens', pose: (t) => { const k = now_(t, 8, 5); return breath(t, { lean: 0.55 * k, armRX: -1.15, armRZ: -0.05, elbowR: -0.9 + 0.3 * k, armLX: 0.35 * k, armLZ: 0.2, elbowL: -0.8, headX: 0.15 * k, headY: 0.3 * S(t * 0.9) * k, kneeL: 0.05 + 0.2 * k, kneeR: 0.05 + 0.2 * k }); } },
  /** the wind in a ribbon; looks to see who saw */
  swagger: { hold: 'ribbon', pose: (t) => { const k = now_(t, 9, 5.5); return breath(t, { armRX: -2.5 * k, armRZ: 0.35 * k, elbowR: -0.2, armLX: 0.05, armLZ: -0.45, elbowL: -1.5, headX: -0.22 * k, headY: 0.6 * now_(t, 9, 2, 6), lean: -0.12 * k, legL: -0.2, kneeR: 0.1 }); } },
  /** tells a joke; waits; begins to explain */
  joke: { pose: (t) => { const a = now_(t, 9, 3), b_ = now_(t, 9, 3, 5.4); return breath(t, { armLX: -1.0 * a - 0.8 * b_, armRX: -1.0 * a - 1.1 * b_, armLZ: -0.65 * a, armRZ: 0.65 * a + 0.2 * S(t * 6) * b_, elbowL: -0.35 - 0.8 * b_, elbowR: -0.35 - 0.8 * b_, lean: 0.12 * a, headX: -0.1 * a, headZ: 0.12 * now_(t, 9, 2, 3.2) }); } },
  /** laughing out loud, as anyone can see */
  deadpan: { prop: 'swing', pose: (t) => ({ ...STAND, headY: 0.05 * S(t * 0.3), armLZ: -0.02, armRZ: 0.02 }) },
  /** a lamp under the chin */
  spook: { hold: 'lamp', pose: (t) => { const k = now_(t, 8, 5); return breath(t, { armLX: -1.35, armLZ: 0.4, elbowL: -1.65, armRX: -1.2 * k, armRZ: 0.35 * k, elbowR: -1.0 * k - 0.2, lean: 0.14 * k, headX: 0.1 }); } },
  shiver: { pose: (t) => { const j = S(t * 41) * 0.035; return { ...STAND, armLX: -0.8, armRX: -0.8, armLZ: 0.5 + j, armRZ: -0.5 + j, elbowL: -1.8, elbowR: -1.8, lean: 0.14, headX: 0.12 + j, headY: j, sway: j * 0.4, kneeL: 0.2 + j, kneeR: 0.2 - j, legL: -0.08, legR: -0.08, drop: -0.02 }; } },
  serve: { hold: 'cup', pose: (t) => { const k = 0.4 + 0.6 * now_(t, 7, 4); return breath(t, { armRX: -0.7 - 0.55 * k, armRZ: 0.02, elbowR: -1.1 + 0.7 * k, armLX: -0.6 * k, armLZ: -0.15, elbowL: -0.6, lean: 0.1 * k }); } },
  /** calls everyone in */
  hail: { prop: 'lanternpole', pose: (t) => { const k = now_(t, 7, 5); return breath(t, { armRX: -1.9 * k + 0.5 * S(t * 7) * k, armRZ: 0.35 * k, elbowR: -0.5 - 0.7 * k, armLX: -0.7 * k, armLZ: -0.5 * k, elbowL: -0.3, lean: 0.06, headY: 0.4 * S(t * 0.8) }); } },
  /** lays a stick along a footprint as big as a room */
  rod: { prop: 'footprint', hold: 'stick', pose: (t) => { const k = now_(t, 8, 4.6); return { ...breath(t, {}), lean: 0.7 * k, drop: -0.12 * k, legL: -0.5 * k, legR: -0.4 * k, kneeL: 0.04 + 0.75 * k, kneeR: 0.04 + 0.7 * k, armRX: -0.5 - 0.6 * k, elbowR: -0.7 + 0.4 * k, armLX: -0.9 * k, elbowL: -0.4, headX: 0.12 * k }; } },
  puff: { hold: 'flippers', pose: (t) => breath(t, { armLX: -0.7, armLZ: 0.1, elbowL: -1.1, headY: 0.25 * S(t * 0.3), headX: 0.12, armRX: 0, sway: 0.05 * S(t * 0.7) }) },
  signal: { hold: 'torch', pose: (t) => { const k = now_(t, 6, 3.4); return breath(t, { armRX: -1.5 * k - 0.2, armRZ: 0.05, elbowR: -0.25 - 0.4 * (1 - k), headX: 0.08, armLX: 0.3, armLZ: 0.2, elbowL: -0.8 }); } },
  /** to the shins in mud, a horn in hand */
  stuck: { hold: 'horn', sink: 0.24, pose: (t) => { const k = now_(t, 6, 3.4), p = S(t * 5) * k; return breath(t, { lean: 0.2 * k, legR: -0.35 * k, kneeR: 0.04 + 0.5 * k + 0.12 * p, sway: 0.08 * p, armRX: -0.6 - 0.8 * k, armRZ: 0.6 * k, elbowR: -0.5, armLX: -0.9 * k, armLZ: -0.6 * k, elbowL: -0.5, headX: 0.3 * k }); } },
  scold: { hold: 'cane', pose: (t) => { const k = now_(t, 5, 3); return breath(t, { armRX: -0.55 - 0.85 * k + 0.14 * S(t * 9) * k, armRZ: 0.05, elbowR: -0.5, armLX: 0.45, armLZ: 0.15, elbowL: -1.0, headX: 0.05, headY: 0.15 * S(t * 2) * k }); } },
  /** conducts frogs, strictly */
  conduct: { hold: 'baton', pose: (t) => { const a = S(t * 3.4), c = Math.cos(t * 3.4), st = now_(t, 12, 2, 10); return breath(t, { armLX: (-1.25 + 0.3 * a) * (1 - st) - 0.4 * st, armRX: -1.35 + 0.35 * a * (1 - st), armLZ: -0.25 + 0.3 * c * (1 - st), armRZ: 0.25 - 0.3 * c * (1 - st), elbowL: -0.8, elbowR: -0.7, headX: 0.12, headY: 0.35 * S(t * 0.8) }); } },
  hark: { prop: 'gramophone', pose: (t) => { const k = 0.3 + 0.7 * now_(t, 7, 5); return breath(t, { armLX: -1.85 * k, armLZ: -0.35 * k, elbowL: -1.95 * k, headY: 0.35 * k, headZ: 0.15 * k, lean: 0.14 * k, armRX: -0.4, elbowR: -0.5 }); } },
  /** won't let go of a rock */
  cling: { prop: 'boulder', pose: (t) => { const j = S(t * 33) * 0.02; return { ...STAND, armLX: -1.3 + j, armRX: -1.3 - j, armLZ: -0.35, armRZ: 0.35, elbowL: -0.45, elbowR: -0.45, lean: 0.3, headX: -0.5, headY: 0.7 + j, legL: 0.05, legR: 0.15, kneeL: 0.25 + j, kneeR: 0.3 - j, drop: -0.05 }; } },
  palm: { hold: 'staff', pose: (t) => breath(t, { armRX: -0.75, armRZ: 0.22, elbowR: -0.85, armLX: -1.1 * now_(t, 10, 4), armLZ: -0.1, elbowL: -0.3, headX: -0.05 }) },
  cradle: { hold: 'nest', pose: (t) => breath(t, { armLX: -0.85, armRX: -0.85, armLZ: 0.32, armRZ: -0.32, elbowL: -1.35, elbowR: -1.35, headX: 0.35, sway: 0.05 * S(t * 1.1) }) },
  tiptoe: { pose: (t) => breath(t, { toeL: 0.55, toeR: 0.55, armLX: 0.25, armRX: 0.25, armLZ: 0.2, armRZ: -0.2, elbowL: -0.7, elbowR: -0.7, headX: 0.04 }), up: () => 0.05 },
  taste: { hold: 'jar', pose: (t) => { const k = now_(t, 5, 2.4); return breath(t, { armLX: -0.85, armLZ: 0.2, elbowL: -1.3, armRX: -0.75 - 0.75 * k, armRZ: -0.2, elbowR: -1.4 - 0.55 * k, headX: 0.2 - 0.25 * k }); } },
  whisper: { hold: 'laundry', pose: (t) => { const k = now_(t, 7, 4); return breath(t, { armLX: -0.6, armLZ: -0.1, elbowL: -1.25, armRX: -1.6 * k, armRZ: 0.1 * k, elbowR: -1.9 * k - 0.2, lean: 0.2 * k, headY: 0.5 * S(t * 0.9) * k, twist: 0.15 * k }); } },
};
/** hears you out and speaks: hands moving a little with the words. k: 0..1 how much is being said right now */
export const talkPose = (t, k) => breath(t, { armLX: -0.25 * k + S(t * 2.3) * 0.14 * k, armRX: -0.55 * k + S(t * 3.1) * 0.22 * k, elbowL: -0.3 - 0.6 * k, elbowR: -0.35 - 0.85 * k + S(t * 3.7) * 0.2 * k, headX: S(t * 2.7) * 0.05 * k, headY: S(t * 1.1) * 0.06 });

/* ---------- how a story ends: where each is, about the place they come together at (its own frame, metres), and at what ---------- */
export const sitOn = (c, fit) => seatPose(c, fit);
const SIT_GRASS = (t, o = {}) => { const p = EMOTES.sit.pose(9 + t); return { ...p, ...o }; };
const ring = (n, r, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * Math.PI * 2; return { x: Math.sin(a) * r, z: Math.cos(a) * r, face: a + Math.PI }; });
const R3 = ring(4, 1.25, 1.1), R4 = ring(4, 1.55, 1.1); // (seen from a little to one side: two near, two beyond, nobody in front of another)
export const ENDS = {
  0: { at: {} }, // (the first friend's favour: nobody moves for it)
  1: { prop: 'chairs3', cam: { d: 4.2, h: 1.5, y: 0.9 }, at: { mandeok: { x: -0.52, z: 0, face: 0, seat: true }, boksun: { x: 0.52, z: 0, face: 0, seat: true } }, pose: (id, t, fit) => ({ ...sitOn(CHAIR, fit), headY: (id === 'boksun' ? -1 : 1) * 0.55 * now_(t, 9, 3, id === 'boksun' ? 1 : 2), headX: 0.06 }) },
  2: { run: true, R: 6.5, cam: { d: 9.5, h: 2.6, y: 0.9 }, at: { taeo: { x: 0, z: 6.5, face: Math.PI / 2 }, miru: { x: 0, z: 7.5, face: Math.PI / 2 } } },
  3: { prop: 'picnic', lies: true, cam: { d: 4.4, h: 2.2, y: 0.5 }, at: { garam: R3[1], seori: R3[2], maru: R3[0], dodam: R3[3] }, pose: (id, t) => SIT_GRASS(t, id === 'garam' || id === 'seori' ? { headX: 0.28, headY: 0.2 * S(t * 0.7) } : { headY: 0.35 * S(t * 0.5 + 2) }) },
  4: { fire: 'big', cam: { d: 5.2, h: 1.9, y: 0.6 }, at: { noah: R4[1], jangsu: R4[0], haeyul: R4[3], geumja: R4[2] }, pose: (id, t) => ({ ...FIRE_SIT, headX: id === 'noah' ? 0.5 : 0.08 + 0.05 * S(t * 0.9), headY: id === 'haeyul' ? 0.6 : id === 'geumja' ? -0.35 * now_(t, 8, 3) : 0.1 * S(t * 0.6), lean: FIRE_SIT.lean + (id === 'noah' ? 0.2 : 0) }), asleep: 'noah' },
};
/* the tales' ends: four about something, sitting or standing, each at what is theirs to do */
const SIT_CAM = { d: 4.6, h: 2.2, y: 0.5 }, UP_CAM = { d: 5.6, h: 1.9, y: 0.85 };
const about = (R, ids) => Object.fromEntries(ids.map((id, i) => [id, R[[1, 0, 3, 2][i]]]));
const look_ = (t, n) => ({ headX: 0.16 + 0.05 * S(t * 0.9 + n), headY: 0.4 * S(t * 0.45 + n * 1.7) });
/** laughing: the shoulders going, the head back */
const LAUGH = (t, n = 0) => { const k = 0.35 + 0.65 * now_(t + n * 1.3, 6, 3.8), j = S(t * 15 + n) * k; return { lean: -0.12 * k + 0.02 * j, headX: -0.22 * k + 0.03 * j, twist: 0.02 * j }; };
const sitting = (ids, o, own = {}) => ({ cam: SIT_CAM, at: about(R4, ids), pose: (id, t, fit) => { const n = ids.indexOf(id); return own[id] ? own[id](t, fit) : SIT_GRASS(t, look_(t, n)); }, ...o });
const standing = (ids, at, o, own = {}) => ({ cam: UP_CAM, stand: true, at: Object.fromEntries(ids.map((id, i) => [id, at[i]])), pose: (id, t, fit) => { const n = ids.indexOf(id); return own[id] ? own[id](t, fit) : clapping(t + n, now_(t + n * 1.9, 7, 3.6), { headY: 0.25 * S(t * 0.5 + n) }); }, ...o });
const F2 = [{ x: 0.5, z: 0.5, face: -Math.PI / 2 }, { x: -0.5, z: 0.5, face: Math.PI / 2 }, { x: 1.35, z: -0.75, face: -0.35 }, { x: -1.35, z: -0.75, face: 0.35 }]; // (two before the others, face to face)
const ROW = [{ x: -0.45, z: 0.1, face: 0 }, { x: 0.45, z: 0, face: 0 }, { x: -1.35, z: -0.1, face: 0.12 }, { x: 1.35, z: -0.1, face: -0.12 }];
const WIDE = [{ x: 0.55, z: 0.75, face: -0.25 }, { x: 1.6, z: -0.1, face: -0.9 }, { x: -1.55, z: -0.1, face: 0.9 }, { x: 0.35, z: -1.35, face: 0 }]; // (room for two in the first place)
/** something that comes and goes: a fox out of the grass to the bowl and away; a machine that will not stop */
const foxWay = (t) => { const u = t % 34; if (u > 26) return null; const k = u < 7 ? 1 - ease(u / 7) : u < 17 ? 0 : ease((u - 17) / 6); return { x: 0.32 + 1.1 * k, z: 0.35 + 9 * k, face: u < 17 ? Math.PI : 0, y: k > 0.01 && k < 0.99 ? 0.04 * Math.abs(S(t * 9)) : 0, tip: u > 7 && u < 17 ? 0.16 + 0.05 * S(t * 7) : 0 }; };
const rollWay = (t) => ({ x: Math.sin(t * 0.8) * 3, z: Math.cos(t * 0.8) * 3, face: t * 0.8 + Math.PI / 2, y: 0.03 * Math.abs(S(t * 13)), tip: 0.03 * S(t * 13) });
Object.assign(ENDS, {
  5: standing(['danbi', 'hanui', 'eunjo', 'chunsam'], F2, {}, { danbi: (t) => DOING.dance.pose(t), hanui: (t) => DOING.dance.pose(t + 0.22) }),
  6: standing(['danu', 'iseo', 'chadol', 'malsuk'], F2, {}, { danu: (t) => breath(t, { armLX: -0.7, armRX: -0.7, armLZ: 0.35, armRZ: -0.35, elbowL: -1.1, elbowR: -1.1, headX: 0.22 * now_(t, 6, 3), lean: 0.03 }), iseo: (t) => breath(t, { armRX: -0.9 * now_(t, 8, 5), elbowR: -0.5, headX: 0.05, headZ: 0.08 }) }),
  7: sitting(['solbi', 'beomsu', 'nuri', 'kkotnim'], { prop: 'bowl', guest: { kind: 'fox', way: foxWay } }),
  8: { ...sitting(['yeoul', 'sora', 'cheongpa', 'yunseul'], { prop: 'bottles' }), at: { yeoul: { x: -0.45, z: 0, face: 0.12 }, sora: { x: 0.45, z: 0, face: -0.12 }, cheongpa: { x: -1.5, z: -0.9, face: 0.4 }, yunseul: { x: 1.5, z: -0.9, face: -0.4 } } },
  9: standing(['ttukttak', 'gicheol', 'bora', 'banjang'], ring(4, 0.85, 0.5).map((p) => ({ ...p, face: p.face + Math.PI })), { cam: { d: 8.6, h: 3, y: 0.7 }, guest: { kind: 'contraption', way: rollWay } }, { ttukttak: (t) => EMOTES.cheer.pose(0.4 + (t % 1.2)), bora: (t) => DOING.slouch.pose(t) }),
  10: sitting(['nunsol', 'seolhui', 'bingo', 'somi'], { prop: 'melted' }),
  11: { cam: UP_CAM, prop: 'brothers', at: { sani: { x: -0.4, z: 0, face: 0, seat: true }, dolsoe: { x: 0.4, z: 0, face: 0, seat: true }, chaeyun: { x: -1.5, z: 0.3, face: 0.7 }, okbun: { x: 1.5, z: 0.3, face: -0.7 } }, some: true, pose: (id, t, fit) => (id === 'sani' || id === 'dolsoe' ? { ...sitOn(CHAIR, fit), headY: (id === 'sani' ? 1 : -1) * 0.5 * now_(t, 8, 3, id === 'sani' ? 1 : 4), armRX: id === 'sani' ? -0.9 * now_(t, 8, 2, 1) - 0.4 : -0.5 } : clapping(t, now_(t + (id === 'okbun' ? 3 : 0), 8, 3), {})) },
  12: standing(['jwau', 'nachim', 'dasom', 'chilbok'], WIDE, { prop: 'signpost' }, { jwau: (t) => quarrel(t, 1), jwau2: (t) => quarrel(t + 1.6, -1), nachim: (t) => breath(t, { armLX: -0.75, armRX: -0.8, armLZ: 0.5, armRZ: -0.5, elbowL: -1.75, elbowR: -1.7 }), chilbok: (t) => DOING.brag.pose(t) }),
  13: standing(['doto', 'pilsun', 'uram', 'miok'], ring(4, 1.35, 0.8), { prop: 'potfire', cam: { d: 5.2, h: 2, y: 0.7 } }, { doto: (t) => DOING.spicy.pose(t), pilsun: (t) => breath(t, { ...LAUGH(t), armLX: -0.7, armRX: -0.7, armLZ: 0.4, armRZ: -0.4, elbowL: -1.4, elbowR: -1.4 }), uram: (t) => breath(t, { ...LAUGH(t, 2), armRX: -1.7 * now_(t, 7, 3), elbowR: -1.8 * now_(t, 7, 3) }), miok: (t) => breath(t, { ...LAUGH(t, 3), armRX: -1.5 * now_(t, 6, 3), armRZ: -0.25, elbowR: -1.9 * now_(t, 6, 3) }) }),
  14: { ...sitting(['dalbo', 'hwaran', 'goyo', 'eunha'], { sky: true, cam: { d: 5.2, h: 1.3, y: 1.0 } }), at: { dalbo: ROW[0], hwaran: ROW[1], goyo: ROW[2], eunha: ROW[3] }, pose: (id, t) => SIT_GRASS(t, { headX: -0.5 + 0.05 * S(t * 0.7 + id.length), headY: 0.12 * S(t * 0.5 + id.length * 2), lean: -0.16 }) },
  15: sitting(['chorom', 'ganghae', 'gureum', 'dubu'], { prop: 'greenbunch' }),
  16: { ...sitting(['wolcheok', 'maengsun', 'yaho', 'bongnam'], { campfire: true, prop: 'fishpail', cam: { d: 5.2, h: 1.9, y: 0.6 } }), pose: (id, t) => ({ ...FIRE_SIT, headY: 0.35 * S(t * 0.5 + id.length), headX: 0.06, ...(id === 'wolcheok' ? { armLX: -0.9, armRX: -0.9, armLZ: -0.2 - 0.7 * now_(t, 7, 4), armRZ: 0.2 + 0.7 * now_(t, 7, 4), elbowL: -0.35, elbowR: -0.35 } : {}) }) },
  17: standing(['noeulmaen', 'hongsi', 'tamjeong', 'yeongi'], ROW, { prop: 'score' }, { tamjeong: (t) => breath(t, { armLX: -0.75, armRX: -1.2, armLZ: 0.5, armRZ: -0.3, elbowL: -1.75, elbowR: -2.0, headX: -0.08 }) }),
  18: standing(['alkong', 'pisik', 'mujin', 'jeongsaek'], [{ x: -1.25, z: 0.25, face: 0.5 }, { x: 0.45, z: 0.85, face: -2.5 }, { x: 1.4, z: 0.1, face: -0.8 }, { x: 0, z: -0.45, face: 0 }], {}, { jeongsaek: (t) => breath(t, { ...LAUGH(t), armLX: -0.75, armRX: -0.75, armLZ: 0.42, armRZ: -0.42, elbowL: -1.5, elbowR: -1.5 }), pisik: (t) => EMOTES.cheer.pose(0.4 + (t % 1.2)), alkong: (t) => ({ ...DOING.hands.pose(t), ...LAUGH(t, 1) }), alkong2: (t) => ({ ...DOING.hands.mate(t), ...LAUGH(t, 2) }), mujin: (t) => breath(t, LAUGH(t, 3)) }),
  19: { ...sitting(['hangi', 'okdam', 'saecham', 'bulssine'], { campfire: true, prop: 'lanternpole', cam: { d: 5.4, h: 2, y: 0.7 } }), pose: (id, t) => ({ ...FIRE_SIT, headY: 0.4 * S(t * 0.5 + id.length), headX: 0.05 }) },
  20: sitting(['parang', 'gipo', 'deungdae', 'morae'], { prop: 'lunch', lies: true }),
  21: standing(['jilpeok', 'geumrye', 'hapju', 'gwidong'], ring(4, 1.45, 0.8), { prop: 'hornstand' }, { hapju: (t) => DOING.conduct.pose(t), gwidong: (t) => breath(t, { armLX: -0.95, armRX: -0.95, elbowL: -0.4, elbowR: -0.4, headX: 0.2, lean: 0.12 }) }),
  22: { ...sitting(['bital', 'yeomdong', 'gitdeun', 'sappun'], { cam: { d: 5.4, h: 1.5, y: 0.6 } }), at: { bital: ROW[0], yeomdong: ROW[1], gitdeun: ROW[2], sappun: ROW[3] }, pose: (id, t) => SIT_GRASS(t, id === 'bital' ? { headX: -0.35, headY: 0.1 * S(t * 31) * now_(t, 7, 1.5), lean: -0.1 } : look_(t, id.length)) },
  23: sitting(['kkuldanji', 'ungsik', 'jambo', 'hansot'], { prop: 'feast', lies: true, asleep: 'jambo' }),
  24: sitting(['teukjong', 'gyoyeol', 'somun', 'mukmuk'], { prop: 'news', lies: true }, { mukmuk: (t) => SIT_GRASS(t, { headX: 0.1 + 0.18 * Math.max(0, S(t * 5)) * now_(t, 6, 1.4) }) }),
});
/** the two runners' lap: round and round at an easy pace, stopping for breath: { a (angle), v (m/s), rest } at time t */
export function lapAt(t, R) {
  const RUN_S = 22, REST = 7, v = 3.9, T = RUN_S + REST, n = Math.floor(t / T), u = t % T;
  const s = (n * RUN_S + Math.min(u, RUN_S)) * v;
  return { a: s / R, v: u < RUN_S ? v : 0, rest: u >= RUN_S ? u - RUN_S : 0 };
}
