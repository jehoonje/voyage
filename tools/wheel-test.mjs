// The wheel and its tray (wheel.js), emoji (emoji.js) and the five newer moves (emotes.js): what a tap does in each
// state, that only names on our list ever show, that apps from before know nothing of it and come to no harm, and that
// every word has its Korean.
//   node tools/wheel-test.mjs
import { readFileSync } from 'fs';
import { wheelNext, TRAYS } from '../src/wheel.js';
import { EMOJI, isEmoji, createEmojiPops, EMOJI_SECS } from '../src/emoji.js';
import { EMOTES } from '../src/emotes.js';
import CLIPS from '../src/character/emoteClips.js';
import MOCAP from '../src/character/mocap.js';
import ko from '../src/i18n/ko.js';
let n = 0, bad = 0;
const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

const run = (evs, t) => evs.reduce((s, e) => wheelNext(s, e, t), 'shut');
ok('a tap opens it, another shuts it', run(['tap']) === 'out' && run(['tap', 'tap']) === 'shut');
ok('one of the four opens its tray', run(['tap', 'menu']) === 'tray');
ok('choosing something (its menu closes) puts all of it away', run(['tap', 'menu', 'none']) === 'shut');
ok('✕ with the tray up shuts everything', run(['tap', 'menu', 'tap', 'none']) === 'shut');
ok('‹ goes back to the four, and they stay out as the menu closes', run(['tap', 'menu', 'back', 'none']) === 'out');
ok('a tap elsewhere shuts the four', run(['tap', 'away']) === 'shut');
ok('a menu opened by a key brings the tray without the wheel', run(['menu']) === 'tray');
ok('the first-visit walk: no wheel to open or go back to', run(['tap'], true) === 'shut' && run(['menu', 'back'], true) === 'shut');

const html = read('index.html'), main = read('src/main.js'), net = read('src/net.js'), css = read('src/style.css');
for (const [m, [b, t]] of Object.entries(TRAYS)) ok(`${t}: its button and its menu are there, the menu in the tray`, html.includes(`id="${b}"`) && html.indexOf(`id="${m}"`) > html.indexOf('id="tray"') && !!ko[t]);
ok('the action button stays in sight with the tray up', /body:has\(\.menu:not\(\.tray\):not\(\[hidden\]\)\) #ctxBtn/.test(css));

const names = Object.keys(EMOJI);
ok('12 emoji, each with its character and a Korean label', names.length === 12 && names.every((k) => EMOJI[k][0] && ko[EMOJI[k][1]]), names.filter((k) => !ko[EMOJI[k][1]]).join());
ok('only names on the list count', isEmoji('love') && !isEmoji('😍') && !isEmoji('toString') && !isEmoji('__proto__') && !isEmoji(null) && !isEmoji({}));
ok('an emoji from another player is checked on arrival', /e === 'emoji' && isEmoji\(m\.k\)/.test(net));
ok('it goes out as an event of its own (apps from before let it pass)', /net\.event\('emoji', \{ k \}\)/.test(main));
{ // the bubble: one a person, gone after its time
  let live = 0;
  globalThis.document = { createElement: () => ({ style: {}, classList: { toggle() {} }, append() {}, remove() { live--; } }) };
  const pops = createEmojiPops({ append() { live++; } });
  pops.show('a', 'love'); pops.show('a', 'party'); pops.show('b', 'hi'); pops.show('c', 'nope');
  ok('one bubble a person; a new one takes the old one\'s place', live === 2, String(live));
  for (let t = 0; t < EMOJI_SECS + 0.2; t += 0.1) { pops.place('a', 0.1, 5, 5); pops.place('b', 0.1); }
  ok('and it goes by itself, in sight or not', live === 0 && !pops.has('a'), String(live));
}

const NEW = ['dance', 'bow', 'shrug', 'shy', 'stretch'], per = MOCAP.walk.q.length / MOCAP.walk.n;
ok('11 moves; the six from before unchanged', Object.keys(EMOTES).join() === 'wave,cheer,sit,clap,lie,call,' + NEW.join());
for (const k of NEW) {
  const e = EMOTES[k], c = CLIPS[e.clip];
  ok(`${k}: a whole clip on the walk's bones`, c && c.q.length === c.n * per && c.p.length === c.n * 3 && c.q.every(Number.isFinite) && c.p.every(Number.isFinite));
  ok(`${k}: stands a moment, then plays; lasts its clip${e.dur ? '' : ' (over and over)'}`, e.pose(0.01).clip === null && e.pose(0.3).clip === e.clip && (e.dur === 0 ? k === 'dance' : Math.abs(e.dur - c.duration) < 0.1));
}
ok('every move has a picture and a Korean name', Object.entries(EMOTES).every(([k, e]) => new RegExp(`\\n  ${k}: '<`).test(main.slice(main.indexOf('const EMOTE_ICON'))) && ko[e.label]), Object.values(EMOTES).filter((e) => !ko[e.label]).map((e) => e.label).join());
ok('an unknown move from a newer app is let pass', /e === 'emote' && EMOTES\[m\.k\]/.test(net));
console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
