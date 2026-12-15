// The plazas' music: four quiet jazz and piano pieces (assets/music/plaza/) played only round the meeting plazas,
// one after another in a shuffled order (never the same one twice in a row), at 1 % at the plaza and softer the
// further you walk from it, gone a little way out. sfx.js plays them (sfx.plaza(level)); main.js asks for the
// level from where you stand (levelAt: how far the nearest plaza's fire is).

export const PLAZA_TRACKS = ['merry-christmas-jazz-piano', 'fireside-cafe-jazz', 'fuyu-no-danro', 'fireside-jazz'];
export const PLAZA_MUSIC = {
  level: 0.01, // at the plaza: 1 % (under the settings' background volume): a whisper under the plaza's sounds
  near: 16, // full level out to here from the plaza's fire (the party round it: tree, benches, street lights)
  far: 70, // and nothing from here on
};
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** how loud the plaza music is d metres from the nearest plaza's fire (0..PLAZA_MUSIC.level) */
export function levelAt(d) {
  if (!Number.isFinite(d)) return 0;
  const { level, near, far } = PLAZA_MUSIC;
  return level * (1 - ease((d - near) / (far - near)));
}
/** the next piece: any but the one just played (rnd: 0..1) */
export function nextTrack(last, rnd = Math.random()) {
  const n = PLAZA_TRACKS.length;
  if (n < 2) return 0;
  const i = Math.floor(rnd * (n - 1)) % (n - 1);
  return last >= 0 && i >= last ? i + 1 : i;
}
