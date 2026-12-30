// Writes the opening mark (src/opening.js markup()) into index.html, between its markers: node tools/opening-html.mjs
import { readFileSync, writeFileSync } from 'fs';
import { markup } from '../src/opening.js';
const f = new URL('../index.html', import.meta.url), { css, html } = markup(); let s = readFileSync(f, 'utf8');
const put = (a, b, v) => { const i = s.indexOf(a), j = s.indexOf(b); if (i < 0 || j < i) throw new Error('no ' + a); s = s.slice(0, i + a.length) + v + s.slice(j); };
put('/* opening: tools/opening-html.mjs */', '/* /opening */', '\n' + css + '\n'); put('<!-- opening -->', '<!-- /opening -->', html);
writeFileSync(f, s);
