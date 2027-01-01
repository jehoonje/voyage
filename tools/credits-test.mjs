// The credits page (public/credits/) names what LICENSES.md and package.json say the game uses: node tools/credits-test.mjs
import fs from 'node:fs';
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let bad = 0;
const ok = (name, pass, more = '') => { if (!pass) bad++; console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${more ? ' · ' + more : ''}`); };

const page = read('public/credits/index.html'), lic = read('public/assets/LICENSES.md');
// every Sketchfab model but the CC0 ones needs its credit
const urls = [...new Set([...lic.matchAll(/https:\/\/sketchfab\.com\/3d-models\/[\w-]+/g)].filter((m) => !/CC0 <?$/.test(lic.slice(0, m.index))).map((m) => m[0]))];
const missing = urls.filter((u) => page.split(`"${u}"`).length !== 3);
ok('every CC BY model is credited, in Korean and in English', urls.length > 0 && !missing.length, missing.join(' ') || `${urls.length}`);

const OF = { three: 'three', '@supabase/supabase-js': 'supabase-js', '@capacitor/core': 'capacitor', '@capacitor/ios': 'capacitor', '@capacitor/app': 'capacitor-plugins', '@capacitor/haptics': 'capacitor-plugins', '@capacitor/splash-screen': 'capacitor-plugins', '@capgo/capacitor-social-login': 'capacitor-social-login', '@fontsource/anton': 'anton', '@fontsource/black-han-sans': 'black-han-sans', '@fontsource/gowun-batang': 'gowun-batang', '@fontsource/michroma': 'michroma', '@fontsource/oxanium': 'oxanium', '@fontsource/press-start-2p': 'press-start-2p' };
for (const d of Object.keys(JSON.parse(read('package.json')).dependencies)) ok(`${d} is on the page`, !!OF[d] && page.includes(`/credits/licenses/${OF[d]}.txt`));
for (const f of new Set([...page.matchAll(/\/credits\/licenses\/[\w-]+\.txt/g)].map((m) => m[0]))) ok(`${f} is there`, read('public' + f).length > 500);

const cabin = fs.readdirSync(new URL('../public/assets/models/cabin', import.meta.url)).filter((f) => !lic.includes('`' + f + '`'));
ok('every piece of furniture is in LICENSES.md', !cabin.length, cabin.join(' '));
ok('Settings links to it, in both languages', /id="setCredits" href="\/credits\/"/.test(read('index.html')) && /'Open source and credits': '/.test(read('src/i18n/ko.js')));
console.log(bad ? `\n${bad} failed` : '\nall passed');
process.exit(bad ? 1 : 0);
