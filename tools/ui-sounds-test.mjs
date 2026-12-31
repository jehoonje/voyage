// Headless checks for the interface sounds and the settings screen:
//   · the four sounds the project supplied are in the pack and wired to their moments — the flash jump, stats going
//     up (a new terrain's perk, a buff), a menu item that can't be chosen, the settings opening
//   · settings is a screen of its own over the game: the world dimmed behind, the panel in the middle, a ✕ and a tap
//     on the dimmed part to close it
//
//   node tools/ui-sounds-test.mjs
import { readFileSync, existsSync } from 'node:fs';
import { SOUNDS } from '../src/sfx.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const main = read('src/main.js'), prog = read('src/progress.js'), html = read('index.html'), css = read('src/style.css'), lic = read('public/assets/LICENSES.md');

/* ---------- the sounds ---------- */
for (const [key, file] of [['flashJump', '17_flash_jump.mp3'], ['statUp', '18_stat_up.mp3'], ['menuDenied', '19_menu_denied.mp3'], ['openSettings', '20_open_settings.mp3']]) {
  const s = SOUNDS[key];
  ok(`${key} is in the pack as ${file}`, s && s.file === file && !s.loop && existsSync(new URL('../public/assets/sfx/' + file, import.meta.url)));
  ok(`${file} is credited`, lic.includes(`| ${file} |`));
  ok(`${key} sits at a quiet level like the rest`, s && s.vol > 0.1 && s.vol <= 0.7, s && String(s.vol));
}

/* ---------- where each plays ---------- */
ok('the flash jump plays its pat!', /sfx\.play\('flashJump'/.test(main));
ok('the flash jump at 30 % of where it was (0.6 → 0.18)', SOUNDS.flashJump.vol === 0.18);
ok('stats going up: a buff (food, coffee, a rest) plays it', /addBuff\(kind, k, secs\) \{[\s\S]{0,400}statUp\(\);/.test(prog));
ok('stats going up: a new terrain\'s perk plays it', /statUp\(\);\s*\n\s*toast\('New terrain'/.test(prog));
ok('one sound for a burst of buffs (coffee gives two)', /now - statAt < 800/.test(prog));
ok('a disabled menu item pressed plays the "no" sound', /const DENIED = '\.mi/.test(main) && /if \(!b \|\| !b\.disabled\) return;\s*\n\s*const now = performance\.now\(\);[\s\S]{0,120}sfx\.play\('menuDenied'/.test(main));
ok('it listens before the menus do, on pointerdown with click as a backstop', /addEventListener\('pointerdown', denied, \{ capture: true/.test(main) && /addEventListener\('click', denied, \{ capture: true/.test(main));
ok('a working menu item stays silent', /if \(!b \|\| !b\.disabled\) return;/.test(main));
ok('opening settings plays its sound, only as it opens', /if \(on && menu\.hidden\) sfx\.play\('openSettings'/.test(main));

/* ---------- the settings screen ---------- */
const at = html.indexOf('<div id="setMenu"'), end = html.indexOf('<div id="terms"');
const block = html.slice(at, end);
ok('settings is a modal dialog', /role="dialog" aria-modal="true"/.test(block.slice(0, 200)));
ok('its panel sits inside the dimmed screen', block.includes('<div class="sm-panel">') && block.indexOf('sm-panel') < block.indexOf('sm-tabs'));
ok('with a title and a close button', /<div class="sm-head"><h2 data-i18n>Settings<\/h2><button type="button" id="setClose"/.test(block));
const tabs = [...block.matchAll(/role="tab" id="(\w+)" data-smtab="(\w+)"[^>]*>(?:<span data-i18n>)?([^<]+)/g)].map((m) => [m[1], m[2], m[3]]);
ok('five tabs: General · Sound · Graphics · Friends · My info', JSON.stringify(tabs.map((t) => t[2])) === JSON.stringify(['General', 'Sound', 'Graphics', 'Friends', 'My info']), tabs.map((t) => t[2]).join(' · '));
const pane = (name) => { const i = block.indexOf(`data-pane="${name}"`); return block.slice(i, block.indexOf('<div class="sm-pane"', i + 10) > 0 ? block.indexOf('<div class="sm-pane"', i + 10) : undefined); };
const holds = (name, ids) => ids.every((id) => pane(name).includes(id));
ok('General: language, a letter to the team, terms, back to the main screen', holds('set', ['data-setlang', 'setFeedback', 'setTerms', 'setExit']) && !pane('set').includes('setSfx') && !pane('set').includes('data-setq'));
ok('Sound: effects and background on/off, and their levels', holds('sound', ['id="setSfx"', 'id="setBg"', 'id="setSfxVol"', 'id="setBgVol"']));
ok('Graphics: quality, interface and notice size, the top display, centre notices, the two camera switches', holds('gfx', ['data-setq', 'data-setui', 'data-setnt', 'setTopOff', 'setToastOff', 'setCamFollow', 'setCamSteer']));
ok('the tour rings the camera switches on the Graphics tab', read('src/tour.js').includes("$('smTabGfx')"));
ok('and its line shows in front of the dimmed screen, under the panel', /body\.tour-lock #tour\{z-index:41;top:auto;bottom:calc\(16px \+ var\(--sb\)\)\}/.test(css));
ok('every setting is still there', ['setBg', 'setSfxVol', 'setBgVol', 'setTopOff', 'setToastOff', 'setSfx', 'setHap', 'setCamFollow', 'setCamSteer', 'setFeedback', 'setTerms', 'setExit'].every((id) => block.includes(`id="${id}"`)));
const opens = (block.match(/<div\b/g) || []).length, closes = (block.match(/<\/div>/g) || []).length;
ok('its markup is balanced', opens === closes, `${opens} open / ${closes} close`);
const rule = (sel) => { const i = css.indexOf(sel + '{'); return i < 0 ? '' : css.slice(i, css.indexOf('}', i)); };
const sm = rule('#setMenu');
ok('one size for every tab: My info on a phone (≈560 px tall, 400 px wide at most)', /width:min\(400px,100%\);height:min\(var\(--sm-h,560px\),100%\)/.test(rule('.sm-panel')));
ok('a longer tab scrolls inside, under the title and tabs', /overflow-y:auto/.test(rule('.sm-pane')) && /overflow:hidden/.test(rule('.sm-panel')));
ok('it covers the whole screen', /position:fixed;inset:0/.test(sm));
ok('the world behind is dimmed and softened', /background:rgba\(4,4,4,\.62\)/.test(sm) && /backdrop-filter:blur\(6px\)/.test(sm));
ok('above the game\'s panels, under the yes/no boxes and the terms it opens', /z-index:39/.test(sm) && /\.ask\{position:fixed;inset:0;z-index:60/.test(css) && /#terms\{inset:0;z-index:60/.test(css));
ok('the panel keeps its look: dark, the amber edge on top', /background:rgba\(10,10,10,\.94\);border-top:3px solid var\(--amber\)/.test(rule('.sm-panel')));
ok('a tap on the dimmed part closes it', /menu\.addEventListener\('pointerdown', \(e\) => \{ if \(e\.target === menu/.test(main));
ok('and so does the ✕', /getElementById\('setClose'\)\.addEventListener\('click'/.test(main));

/* ---------- Friends and My info show at once, the first time too ---------- */
ok('the open tab is known from the moment the page loads (declared before the settings pick the remembered tab)', main.indexOf("let socialTab = 'set';") > 0 && main.indexOf("let socialTab = 'set';") < main.indexOf("const pick = (name) =>"));
ok('Friends and My info draw whenever their tab is open', /if \(\$s\('setMenu'\)\.hidden \|\| !SOCIAL\.has\(socialTab\)\) return;/.test(main));
const fr = read('src/friends.js');
ok('the friend list and code are kept per account on this device and shown at once', /const cached = backend && readCache\(\);/.test(fr) && /loaded = true; writeCache\(\);/.test(fr));

/* ---------- the sound settings, in sfx.js ---------- */
const sx = read('src/sfx.js');
ok('the background (menu music and place ambiences) has its own switch and level', /get bgEnabled\(\)/.test(sx) && /get bgVolume\(\)/.test(sx) && /bed\.gain\.connect\(S\.sea \? seaBed : isBg\(name\) \? ambBus : master\)/.test(sx));
ok('the effects have a level as well as their switch', /get sfxVolume\(\)/.test(sx) && /fxLevel = \(\) => \(on \? MASTER \* sfxVol : 0\)/.test(sx));
ok('all four are remembered on this device', ['echo-sfx-off', 'echo-bg-off', 'echo-sfx-vol', 'echo-bg-vol'].every((k) => sx.includes(k)));

/* ---------- My info: your jump and your running speed ---------- */
ok('My info shows your jump height and running speed first', /<dl class="me-stats">\s*<div class="me-ab"><dt data-i18n>Jump height<\/dt><dd id="meJump"><\/dd><\/div>\s*<div class="me-ab"><dt data-i18n>Run speed<\/dt><dd id="meSpeed">/.test(html));
ok('jump in metres from your level, speed in km/h as you run now, both shown at half', /jumpReach\(jumpFor\(st\.lvl\)\) \* ME_SCALE\)\.toFixed\(1\) \+ '<small>m<\/small>'/.test(main) && /\(RUN \* \(P\.pace \|\| 1\) \* \(P\.runPace \|\| 1\) \* 3\.6 \* ME_SCALE\)\.toFixed\(1\) \+ '<small>km\/h<\/small>'/.test(main) && /const ME_SCALE = 0\.5;/.test(main));
ok('eight figures in four columns, so the panel stays the same size', /\.me-stats\{display:grid;grid-template-columns:repeat\(4,1fr\)/.test(css));

/* ---------- in the settings, the world sounds far off ---------- */
ok('opening or closing settings muffles or clears the world (effects, places, radio)', /sfx\.muffle\(on\); radio\.muffle\(on\);/.test(main));
ok('muffled: quieter and the highs cut (a low-pass), gliding in', /MUFFLE_GAIN = 0\.4, MUFFLE_HZ = 600/.test(sx) && /world\.frequency\.setTargetAtTime\(muffled \? MUFFLE_HZ : 20000/.test(sx));
ok('the effects and the place sounds both pass through it', /airV = veil\(world\);/.test(sx) && /master\.connect\(airV\.in\)/.test(sx) && /ambBus\.connect\(airV\.in\)/.test(sx));
ok('the settings screen\'s own sounds stay clear', SOUNDS.openSettings.ui && SOUNDS.menuDenied.ui && /end\.connect\(S\.ui \|\| ui \? uiBus : /.test(sx) && /sfx\.play\(sample, \{ jitter: 0, ui: true \}\)/.test(main));
const rd = read('src/radio.js');
ok('the radio too, through a low-pass of its own', /muffle\(v\) \{/.test(rd) && /vol\.connect\(filt\)\.connect\(filt2\)\.connect\(ac\.destination\)/.test(rd));

console.log(failed ? `\n${failed} FAILED` : '\nall interface-sound checks passed');
process.exit(failed ? 1 : 0);
