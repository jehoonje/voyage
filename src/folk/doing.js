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
};
/** hears you out and speaks: hands moving a little with the words. k: 0..1 how much is being said right now */
export const talkPose = (t, k) => breath(t, { armLX: -0.25 * k + S(t * 2.3) * 0.14 * k, armRX: -0.55 * k + S(t * 3.1) * 0.22 * k, elbowL: -0.3 - 0.6 * k, elbowR: -0.35 - 0.85 * k + S(t * 3.7) * 0.2 * k, headX: S(t * 2.7) * 0.05 * k, headY: S(t * 1.1) * 0.06 });

/* ---------- how a story ends: where each is, about the place they come together at (its own frame, metres), and at what ---------- */
export const sitOn = (c, fit) => seatPose(c, fit);
const SIT_GRASS = (t, o = {}) => { const p = EMOTES.sit.pose(9 + t); return { ...p, ...o }; };
const ring = (n, r, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * Math.PI * 2; return { x: Math.sin(a) * r, z: Math.cos(a) * r, face: a + Math.PI }; });
const R3 = ring(4, 1.25, 1.1), R4 = ring(4, 1.55, 1.1); // (seen from a little to one side: two near, two beyond, nobody in front of another)
export const ENDS = {
  1: { prop: 'chairs3', cam: { d: 4.2, h: 1.5, y: 0.9 }, at: { mandeok: { x: -0.52, z: 0, face: 0, seat: true }, boksun: { x: 0.52, z: 0, face: 0, seat: true } }, pose: (id, t, fit) => ({ ...sitOn(CHAIR, fit), headY: (id === 'boksun' ? -1 : 1) * 0.55 * now_(t, 9, 3, id === 'boksun' ? 1 : 2), headX: 0.06 }) },
  2: { run: true, R: 6.5, cam: { d: 9.5, h: 2.6, y: 0.9 }, at: { taeo: { x: 0, z: 6.5, face: Math.PI / 2 }, miru: { x: 0, z: 7.5, face: Math.PI / 2 } } },
  3: { prop: 'picnic', lies: true, cam: { d: 4.4, h: 2.2, y: 0.5 }, at: { garam: R3[1], seori: R3[2], maru: R3[0], dodam: R3[3] }, pose: (id, t) => SIT_GRASS(t, id === 'garam' || id === 'seori' ? { headX: 0.28, headY: 0.2 * S(t * 0.7) } : { headY: 0.35 * S(t * 0.5 + 2) }) },
  4: { fire: 'big', cam: { d: 5.2, h: 1.9, y: 0.6 }, at: { noah: R4[1], jangsu: R4[0], haeyul: R4[3], geumja: R4[2] }, pose: (id, t) => ({ ...FIRE_SIT, headX: id === 'noah' ? 0.5 : 0.08 + 0.05 * S(t * 0.9), headY: id === 'haeyul' ? 0.6 : id === 'geumja' ? -0.35 * now_(t, 8, 3) : 0.1 * S(t * 0.6), lean: FIRE_SIT.lean + (id === 'noah' ? 0.2 : 0) }), asleep: 'noah' },
};
/** the two runners' lap: round and round at an easy pace, stopping for breath: { a (angle), v (m/s), rest } at time t */
export function lapAt(t, R) {
  const RUN_S = 22, REST = 7, v = 3.9, T = RUN_S + REST, n = Math.floor(t / T), u = t % T;
  const s = (n * RUN_S + Math.min(u, RUN_S)) * v;
  return { a: s / R, v: u < RUN_S ? v : 0, rest: u >= RUN_S ? u - RUN_S : 0 };
}
