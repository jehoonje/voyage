// Emotes from Mixamo clips (emotes.js, character/emoteClips.js, main.js): 18 motions in four groups plus sitting and
// lying down, played over the body; your own camera comes round in front for them; other players (and old apps) are
// fine with names they don't know.
//
//   node tools/emote-motions-test.mjs
import fs from 'fs';
import { EMOTES } from '../src/emotes.js';
import EMOTE_CLIPS from '../src/character/emoteClips.js';
import MOCAP from '../src/character/mocap.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

const names = Object.keys(EMOTES);
ok('20 emotes (18 motions + sit + lie down)', names.length === 20, String(names.length));
ok('the names old apps know are all still here', ['wave', 'cheer', 'sit', 'clap', 'lie'].every((k) => EMOTES[k]));
ok('keys 1–5 still do wave, cheer, sit, clap, lie down', EMOTES.wave.key === 'Digit1' && EMOTES.cheer.key === 'Digit2' && EMOTES.sit.key === 'Digit3' && EMOTES.clap.key === 'Digit4' && EMOTES.lie.key === 'Digit5');
const groups = { greet: 0, mood: 0, play: 0, rest: 0 };
for (const k of names) groups[EMOTES[k].group]++;
ok('every emote in one of the four groups', names.every((k) => EMOTES[k].group in groups), JSON.stringify(groups));

/* the clips */
const perFrame = MOCAP.walk.q.length / MOCAP.walk.n;
const clipEm = names.filter((k) => EMOTES[k].clip);
ok('18 emotes play a clip', clipEm.length === 18, String(clipEm.length));
for (const k of clipEm) {
  const e = EMOTES[k], c = EMOTE_CLIPS[e.clip];
  const good = c && c.n > 8 && c.duration > 0.8 && c.q.length === c.n * perFrame && c.p.length === c.n * 3 && c.q.every(Number.isFinite) && c.p.every(Number.isFinite);
  ok(`${k}: clip ${e.clip} is whole (same bones as the walk)`, !!good, c ? `${c.n} frames, ${c.duration}s` : 'missing');
  ok(`${k}: stands for a moment, then plays the clip`, e.pose(0.01).clip === null && e.pose(0.3).clip === e.clip);
  ok(`${k}: lasts its clip (or until you move)`, e.dur === 0 || (e.dur > c.duration * 0.9 && e.dur < c.duration * 2.1 + 0.1), `${e.dur}`);
  ok(`${k}: the camera comes round for it`, e.cam === true);
}
ok('the dances go on until you move', EMOTES.chicken.dur === 0 && EMOTES.dance.dur === 0);
ok('sit and lie down are poses (no camera swing)', !EMOTES.sit.cam && !EMOTES.lie.cam);
ok('the clips are in the hiker\'s clip set', /import EMOTE_CLIPS from '\.\/emoteClips\.js'/.test(read('src/character/character.js')) && /Object\.assign\(MOCAP,[^)]*EMOTE_CLIPS\)/.test(read('src/character/character.js')));
ok('clips stay under 450 KB', read('src/character/emoteClips.js').length < 450e3);

/* Korean */
const ko = read('src/i18n/ko.js');
for (const k of names) ok(`ko: ${EMOTES[k].label}`, ko.includes(`'${EMOTES[k].label}':`));
for (const g of ['Say hello', 'Feelings', 'Fun', 'Take it easy']) ok(`ko: ${g}`, ko.includes(`'${g}':`));

/* other players, old apps */
const net = read('src/net.js');
ok('a name this app doesn\'t know is let pass', /e === 'emote' && EMOTES\[m\.k\]/.test(net));
ok('other players\' emotes draw through the same pose (clip and all)', /const e = EMOTES\[p\.emote\]; pose = e\.pose\(p\.emoteT\)/.test(net));

/* main: the menu, the camera */
const main = read('src/main.js'), html = read('index.html'), css = read('src/style.css');
ok('the menu is built from emotes.js by group', /for \(const \[g, title\] of \[\['greet', 'Say hello'\]/.test(main) && /b\.dataset\.emote = k/.test(main));
ok('the menu is a grid', /id="emoteMenu" class="hud menu em-grid"/.test(html) && /#emoteMenu\.em-grid\{grid-template-columns:repeat\(4/.test(css));
ok('the emote camera is applied after the drink camera', /drinkCam\(camera\.position, drinkV\);[^\n]*\n\s*emoteCam\(camera\.position, drinkV, dt, headY\)/.test(main));
ok('turning the view yourself leaves it be', /cam\.yaw -= dx \* 0\.006; emCamOk = false;/.test(main));
ok('a new emote brings it back', /emCamOk = true;\n\s*emotes\.play\(name\)/.test(main));
ok('never closer than about 4 m', /Math\.max\(4\.2,/.test(main));

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
