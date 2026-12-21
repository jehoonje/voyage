// The line under the walk (이야기 문장): now and then, a sentence.
//
// A walk in a book is mostly weather, light, and what the ground is like, and somebody noticing. This is the somebody:
// a line comes up low on the screen in a book's type, stays as long as it takes to read, and goes. It says only what
// is so here and now — the hour, the sky, the kind of land, how far you are, which way the ring's shadow has gone —
// and it is often quiet for minutes together. It never tells you what to do or how to feel about it.
//
// LINES: [id, when(c), words, weight]. c is what is so (main.js fills it in):
//   b  the kind of ground (biome)      t  the time of day 0..1        w  the weather's name    rainbow 0..1
//   alt  your height (m)   floor  the low ground's round you (m)      far  m from the nearest plaza    walked  m on foot this session
//   ring  how many degrees the ring stands higher (+) or lower than at the start     still  s you have stood still
//   fire  near a lit fire   day / night 0..1   hour  echoHour   sea  on or by the sea   shadow  under a cloud's shadow
// A more particular line outweighs a general one; one said lately isn't said again (the last twenty-six, kept).
const at = (t, a, b) => (a <= b ? t >= a && t < b : t >= a || t < b);
export const LINES = [
  // the land
  ['meadow1', (c) => c.b === 'meadow' && c.day > 0.6, 'The grass lies down all one way, then gets up all at once. You always see the wind a little after it has gone.', 1],
  ['meadow2', (c) => c.b === 'meadow' && c.night > 0.5, 'The crickets stop at your feet and start again behind your back.', 1.2],
  ['forest1', (c) => c.b === 'forest' && c.day > 0.6, 'The light came through the leaves and turned green on the way. In a wood even the shade has a colour.', 1],
  ['forest2', (c) => c.b === 'forest' && c.day > 0.4, 'The trees keep just far enough apart not to touch. Look up, and the sky runs between them like a river.', 1],
  ['jungle1', (c) => c.b === 'jungle', 'Everything here is going up, because up is where the light is.', 1],
  ['desert1', (c) => c.b === 'desert' && c.day > 0.6, 'The sand was a mountain once. It took its time.', 1],
  ['desert2', (c) => c.b === 'desert' && c.night > 0.5, 'By night the desert gives back the heat it was lent by day. The soles of your feet hear of it first.', 1.4],
  ['snow1', (c) => c.b === 'snow', 'Snow swallows sound. Your own breath might be somebody else\'s, walking next to you.', 1.1],
  ['mountain1', (c) => c.b === 'mountain' && c.alt > 30, 'Each stripe in the rock is about a thousand years. Put a hand on it and several thousand are cold at once.', 1.1],
  ['high1', (c) => c.alt - c.floor > 45 && c.day > 0.3, 'From up here the mist lies in the low ground like water, and the mountains are islands.', 2],
  ['high2', (c) => c.alt - c.floor > 30 && c.day > 0.6 && c.w !== 'fog', 'That ridge is not a picture. Walk, and you will be standing on it.', 1.8],
  ['beach1', (c) => c.b === 'beach', 'The waves say the same thing over and over. If it sounds different each time, that is on our side.', 1],
  ['sea1', (c) => c.sea && c.b === 'sea', 'Out on the water the only road is the one behind you, and that is gone in a minute.', 1.2],
  ['river1', (c) => c.b === 'river', 'A river picks the lowest way there is. This one took ten thousand years to choose.', 1.2],
  ['swamp1', (c) => c.b === 'swamp', 'The water is in no hurry here, so the sky gets to stay a while.', 1.2],
  ['salt1', (c) => c.b === 'salt' && c.day > 0.4, 'The last thing the sea left behind was its salt. It left it blinding.', 1.5],
  ['salt2', (c) => c.b === 'salt' && c.night > 0.5, 'It looks as if there is no floor. You put your foot down, and it is on a star.', 1.8],
  // the sky's doings
  ['rain1', (c) => c.w === 'rain' && c.b !== 'snow' && c.b !== 'desert', 'Rain, and coming from a long way off. The sound gets here first and waits for your shoulders to be wet.', 1.8],
  ['storm1', (c) => c.w === 'storm' && c.b !== 'snow' && c.b !== 'desert', 'You see the flash and start to count. One, two, three. Thunder on three is a kilometre away.', 2.4],
  ['fog1', (c) => c.w === 'fog', 'In a fog the trees come one at a time. The wood is introduced to you slowly.', 1.8],
  ['rainbow1', (c) => c.rainbow > 0.4, 'You only see a rainbow with your back to the sun. It is for people who happened to look round.', 3],
  ['cloud1', (c) => c.shadow && c.day > 0.7, 'A cloud\'s shadow comes over the field. It is cool for a moment, and then it is warm again.', 1.4],
  // the hours
  ['dawn1', (c) => at(c.t, 0.215, 0.25), 'No sun yet, but the mountaintops know.', 2],
  ['noon1', (c) => at(c.t, 0.48, 0.52) && c.w !== 'rain', 'Your shadow has gone in under your feet. It is the hour of the day you are most alone.', 1.8],
  ['low1', (c) => at(c.t, 0.69, 0.745) && c.w !== 'rain', 'The sun is lying down. Shadows grow past the people, past the trees, past the hills.', 1.8],
  ['belt1', (c) => at(c.t, 0.755, 0.785) && c.w !== 'rain' && c.w !== 'storm', 'Turn your back on the sunset and a blue band is climbing out of the east. That is the shadow of the world you are standing on.', 2.4],
  ['hour1', (c) => at(c.t, 0.8, 0.86), 'The ring has begun to play. Try to hear it and you can\'t. Walk, and there it is.', 2.6],
  ['midnight1', (c) => at(c.t, 0.97, 0.03) && c.w === 'clear' || at(c.t, 0.98, 0.02), 'There is a piece missing from the middle of the ring. The world\'s shadow has come round to the south: it is midnight.', 2.4],
  ['late1', (c) => at(c.t, 0.09, 0.15), 'The shadow on the ring has slid away west. Morning is not far.', 2],
  ['ring1', (c) => at(c.t, 0.33, 0.67) && c.w === 'clear', 'The ring is there by day too. Narrow your eyes, and in the blue there is a paler blue.', 1.4],
  // how far
  ['north1', (c) => c.ring < -4, 'The ring stands lower than it did. You are that much further north.', 2.2],
  ['south1', (c) => c.ring > 4, 'The ring stands higher than it did. The south is getting nearer.', 2.2],
  ['walk1', (c) => c.walked > 1000 && c.walked < 1700, 'A kilometre on foot. That is fourteen hundred steps or so. The ground will have counted every one.', 2],
  ['walk2', (c) => c.walked > 5000, 'Somewhere back there you stopped thinking about your feet.', 1.4],
  ['far1', (c) => c.far > 2500 && c.far < 9000, 'The lights of the camp have gone down under the horizon. From here on there is only what is ahead.', 1.6],
  ['far2', (c) => c.far > 9000, 'Not many have come this far. The grass here hasn\'t learned about people.', 2],
  // stillness
  ['still1', (c) => c.still > 25 && c.night < 0.7, 'You stand still, and the sounds come back one by one. They had been there all along.', 2.4],
  ['fire1', (c) => c.fire && c.night > 0.4, 'The darker it gets, the bigger the fire looks. The fire hasn\'t grown. Everything else has stepped back.', 2.6],
];
/** said when something happens (say), not chosen */
export const SAYINGS = {
  callNone: 'Nothing answers. That means there is nothing in the way. It is a wide place.',
  callOne: 'It comes back once, from about {m} metres away.',
  callMany: 'It comes back {n} times. The furthest wall is about {m} metres off.',
  stone: 'A stone has answered. It is off to the {dir}, about {m} metres.',
  whale: 'A whale is going over. The water has been gone a long time, and it hasn\'t changed its height.',
  self: 'You, from another day, are walking by. You very nearly say something.',
  old: 'Somebody came this way, a very long time ago. Their footsteps are only now getting here.',
  touch: 'You reach out, and it scatters. An echo stops when it is spoken to.',
};
const KEEP = 26, KEY = 'echo-lines';
export const GAP = { first: 28, least: 95, most: 210 }; // s: before the first line; between lines; the longest quiet when there is something to say

/** which line suits best now: the weightiest that is so and not said lately, a little chance among equals */
export function pickLine(c, said, rnd = Math.random) {
  let best = null, bs = 0;
  for (const [id, when, , w] of LINES) { if (said.includes(id) || !when(c)) continue; const s = w * (0.75 + rnd() * 0.5); if (s > bs) { bs = s; best = id; } }
  return best;
}

export function createNarrator({ tt = (s) => s, busy = () => false, store = null, rnd = Math.random } = {}) {
  const st = store || { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* not kept */ } } };
  let said = []; try { const v = JSON.parse(st.get(KEY) || '[]'); if (Array.isArray(v)) said = v.slice(-KEEP); } catch { /* none */ }
  let on = st.get('echo-lines-off') !== '1', wait = GAP.first, look = 0, queue = null, el = null, hideT = 0;
  const doc = typeof document !== 'undefined' ? document : null;
  if (doc) { el = doc.createElement('p'); el.id = 'narr'; el.setAttribute('aria-live', 'polite'); el.hidden = true; doc.body.appendChild(el); }
  function put(text) {
    if (!el) return;
    el.textContent = text; el.hidden = false; void el.offsetWidth; el.classList.add('on');
    clearTimeout(hideT);
    hideT = setTimeout(() => { el.classList.remove('on'); hideT = setTimeout(() => { el.hidden = true; }, 1400); }, 3600 + text.length * (/[가-힣]/.test(text) ? 95 : 48));
  }
  return {
    get on() { return on; },
    set on(v) { on = !!v; st.set('echo-lines-off', on ? '' : '1'); if (!on && el) { el.classList.remove('on'); el.hidden = true; } },
    get said() { return said; },
    /** something has happened: say it (as soon as nothing is in the way); vars fill the {places} */
    say(id, vars = null) { if (on && SAYINGS[id]) { queue = [id, vars, 14]; } },
    /** call every frame; c(): what is so (asked only when it matters) */
    update(dt, c) {
      if (!on) return null;
      wait -= dt;
      if (queue && (queue[2] -= dt) < 0) queue = null; // (too late to say it now)
      if ((look -= dt) > 0) return null;
      look = queue ? 0.2 : 1.5;
      if (busy()) return null;
      if (queue) { const [id, vars] = queue; queue = null; put(tt(SAYINGS[id], vars || undefined)); wait = Math.max(wait, 40); return id; }
      if (wait > 0) return null;
      const id = pickLine(c(), said, rnd);
      if (!id) return null;
      said.push(id); if (said.length > KEEP) said.shift(); st.set(KEY, JSON.stringify(said));
      wait = GAP.least + rnd() * (GAP.most - GAP.least);
      put(tt(LINES.find((l) => l[0] === id)[2]));
      return id;
    },
  };
}
