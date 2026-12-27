// The first friend (광장의 첫 친구): whoever starts out at a plaza finds one person by its fire with a small trouble, and
// the trail buggy they are mending is yours for the help. One person at every camp: they stand by the one nearest you.
// Apart from the ninety-six of people.js, they have no story of the four, only this one favour; how they are drawn, met
// and talked to is folk.js, the same as anyone's.
import { sample } from '../world.js';
import { nearestCamp } from '../hubs.js';

/** kept with what you have done for the others (rewards.js done): the favour done; and begun in a version that has it: from
 *  then on it is the favour that brings the buggy, and no longer a level */
export const FAVOUR = 'first1', FAVOUR_ERA = 'bgfr';
/** ... and how far it has come: promised, and each nut picked up. It goes on from there after a reload, or a while away */
export const PROMISED = 'first1go', NUTS = ['first1n0', 'first1n1', 'first1n2'];
/** is the trail buggy yours? done: { beat: 1 }. Whoever began before this keeps the Lv.4 they were promised */
export const buggyMine = (lvl, done = {}) => !!done[FAVOUR] || (lvl >= 4 && !done[FAVOUR_ERA]);

export const FRIEND = { id: 'duri', story: 0, name: { ko: '두리', en: 'Duri' }, x: 0, z: 0, face: 0, does: 'seek',
  look: { body: 'f', skin: 0xe0a882, eyes: 'smile', iris: 0x3a2a1c, freckles: true, hair: 'ponytail', hairColor: 0x6a4026, hat: 'ballcap', hatColor: 0xf2b53c, top: 'tee', topColor: 0xf0ead8, bottom: 'jeans', bottomColor: 0x2c4e78, shoes: 'boot', shoesColor: 0x8a5a34, soleColor: 0xe8e4da, acc: { gloves: { c: 0x9a7440 } } },
  x3: { scale: 0.98, wide: 1, marks: ['SB'], add: ['dungarees'] } };

export const FIRST = { id: 0, name: { ko: '굴러간 너트 세 개', en: 'Three Runaway Nuts' }, path: [['duri', FAVOUR]], at: 'duri', who: ['duri'], then: null };
export const FIRST_QUEST = { ko: '굴러간 바퀴 너트 찾아 주기', en: 'Find the runaway wheel nuts' };
export const FIRST_BEATS = [{ id: FAVOUR, need: [], ride: 'buggy',
  ko: ['어, 안녕! 여기 처음이지?', '마침 잘 왔다. 나 좀 도와줄래?', '트레일 버기를 다 고쳤는데, 바퀴 너트 세 개가 굴러가 버렸어.', '멀리는 안 갔을 거야. 불 주위 어딘가에서 반짝일 텐데.'],
  en: ['Oh, hi! First time here?', 'You came at just the right time. Can you help me out?', "I finished fixing this trail buggy, and then three wheel nuts rolled away.", "They can't have gone far. Look for something shining around the fire."],
  ask: { ko: ['같이 찾아 줄게', '나중에'], en: ["I'll help you look", 'Later'] },
  no: { ko: ['그래, 천천히 둘러봐.', '나 여기 있을게.'], en: ['Sure, take a look around first.', "I'll be right here."] },
  deed: 'find', find: ['nut', 3],
  left: { ko: ['아직 {n}개 남았어.', '주황색 빛이 나는 데로 가 봐!'], en: ['Still {n} to go.', 'Head for the orange light!'] },
  after: { ko: ['세 개 다 찾았네! 고마워.', '잠깐만, 이것만 조이면...', '됐다! 이 버기, 이제 네가 타.', '나는 고치는 게 더 재밌거든. 멀리까지 가 보고 와!'], en: ['You found all three! Thank you.', 'Hold on, let me just tighten these...', "There! The buggy's yours now.", 'I like fixing them more than riding them. Go and see how far it takes you!'] } }];
export const FIRST_IDLE = [
  { ko: ['버기는 흙길이랑 얕은 물도 잘 건너.', '언덕에서는 살살 몰아야 해.'], en: ['The buggy is good on dirt, and in shallow water too.', 'Go easy on the hills, though.'] },
  { ko: ['버기 잘 나가지?', '어디까지 가 봤는지 나중에 얘기해 줘.'], en: ['Runs well, doesn\'t it?', 'Tell me how far you got sometime.'] }];

const spots = new Map();
/** where they stand at a camp: a few steps out from its fire on level, dry ground, facing it (clear of the December tree,
 *  the sleigh and the signpost: xmasParty.js, hubs.js), the buggy at their side */
export function friendAt(h, g = (x, z) => sample(x, z).h) {
  if (spots.has(h.id)) return spots.get(h.id);
  let best = null;
  for (const da of [-0.3, 0, -0.6, 0.25, -0.85]) for (const r of [10.5, 9.5, 11.5]) {
    const a = h.face + da, x = h.x + Math.sin(a) * r, z = h.z + Math.cos(a) * r, y = g(x, z);
    let rough = Math.abs(y - g(h.x, h.z)) * 0.3; for (let k = 0; k < 8; k++) { const q = g(x + Math.sin(k * 0.785) * 2.6, z + Math.cos(k * 0.785) * 2.6); rough = Math.max(rough, Math.abs(q - y)); if (q < 0.4) rough += 9; }
    const s = rough + Math.abs(da) * 0.12; if (!best || s < best.s) best = { x, z, face: Math.atan2(h.x - x, h.z - z), s };
  }
  spots.set(h.id, best); return best;
}
/** ... and their buggy: in their own frame */
export const BUGGY_BY = { x: -1.75, z: -0.35, face: 0.5 };
/** put them at the camp nearest (x, z); true if they had to move */
export function settleFriend(x, z) {
  const h = nearestCamp(x, z); if (!h) return false; const at = friendAt(h); if (FRIEND.x === at.x && FRIEND.z === at.z) return false;
  FRIEND.x = at.x; FRIEND.z = at.z; FRIEND.face = at.face; return true;
}
