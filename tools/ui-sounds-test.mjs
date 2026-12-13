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
  ok(`${key} sits at a quiet level like the rest`, s && s.vol > 0.3 && s.vol <= 0.7, s && String(s.vol));
}

/* ---------- where each plays ---------- */
ok('the flash jump plays its pat!', /sfx\.play\('flashJump'/.test(main));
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
ok('the three tabs are all still there', ['smTabSet', 'smTabFr', 'smTabMe'].every((id) => block.includes(`id="${id}"`)));
ok('every setting is still there', ['setTopOff', 'setToastOff', 'setSfx', 'setHap', 'setCamFollow', 'setCamSteer', 'setFeedback', 'setTerms', 'setExit'].every((id) => block.includes(`id="${id}"`)));
const opens = (block.match(/<div\b/g) || []).length, closes = (block.match(/<\/div>/g) || []).length;
ok('its markup is balanced', opens === closes, `${opens} open / ${closes} close`);
const rule = (sel) => { const i = css.indexOf(sel + '{'); return i < 0 ? '' : css.slice(i, css.indexOf('}', i)); };
const sm = rule('#setMenu');
ok('it covers the whole screen', /position:fixed;inset:0/.test(sm));
ok('the world behind is dimmed and softened', /background:rgba\(4,4,4,\.62\)/.test(sm) && /backdrop-filter:blur\(6px\)/.test(sm));
ok('above the game\'s panels, under the yes/no boxes and the terms it opens', /z-index:39/.test(sm) && /\.ask\{position:fixed;inset:0;z-index:60/.test(css) && /#terms\{inset:0;z-index:60/.test(css));
ok('the panel keeps its look: dark, the amber edge on top', /background:rgba\(10,10,10,\.94\);border-top:3px solid var\(--amber\)/.test(rule('.sm-panel')));
ok('a tap on the dimmed part closes it', /menu\.addEventListener\('pointerdown', \(e\) => \{ if \(e\.target === menu/.test(main));
ok('and so does the ✕', /getElementById\('setClose'\)\.addEventListener\('click'/.test(main));

console.log(failed ? `\n${failed} FAILED` : '\nall interface-sound checks passed');
process.exit(failed ? 1 : 0);
