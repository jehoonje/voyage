// crowns.html, run in a headless Chrome: node crowns.mjs <list.json> <out.glb> [url of the folder it is served from]
import fs from 'fs';
import { chromium } from 'playwright';
const list = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 300)));
await p.goto(process.argv[4] || 'http://127.0.0.1:4198/bake/crowns.html'); await p.waitForFunction('window.ready', null, { timeout: 60000 });
const r = await p.evaluate((l) => window.bake(l), list);
console.log(r.log.join('\n')); fs.writeFileSync(process.argv[3], Buffer.from(r.glb, 'base64')); console.log('bytes', fs.statSync(process.argv[3]).size); await b.close();
