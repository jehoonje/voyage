// What each of the nine terrains gives you the first time you set foot on it.
// Perks are worked out from the terrains you've found, so older saves get them too.
export const PERKS = {
  meadow: { text: '더 멀리 보기 · 지도 밝히는 범위 +1', reveal: 1 },
  forest: { text: '나무 다루기 · 벌목으로 최대 4개', woodMax: 1 },
  jungle: { text: '큰 가방 · 칸 +3', slots: 3 },
  beach: { text: '해변 줍기 · 가방 칸 +3', slots: 3 },
  desert: { text: '긴 걸음 · 달리기 +5%', run: 0.05 },
  river: { text: '끈기 있는 낚시 · 입질이 20% 빨라져요', bite: 0.2 },
  sea: { text: '강한 헤엄 · 수영 +20%', swim: 0.2 },
  mountain: { text: '망루 · 지도 밝히는 범위 +1', reveal: 1 },
  snow: { text: '차분한 손 · 입질 때 여유가 늘어요', strike: 0.35 },
};
export const BASE_SLOTS = 6, BASE_REVEAL = 3;

/** totals for a set of found terrains */
export function perksFor(biomes) {
  const o = { slots: BASE_SLOTS, reveal: BASE_REVEAL, woodMax: 3, run: 1, swim: 1, bite: 1, strike: 0 };
  for (const b of biomes) {
    const p = PERKS[b];
    if (!p) continue;
    o.slots += p.slots || 0; o.reveal += p.reveal || 0; o.woodMax += p.woodMax || 0;
    o.run += p.run || 0; o.swim += p.swim || 0; o.bite -= p.bite || 0; o.strike += p.strike || 0;
  }
  return o;
}
