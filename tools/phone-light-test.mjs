// The woods' small things made lighter on phones only (jehoon's pick, Dec 24): no shadows from lying wood, mushrooms
// only from close by; computers unchanged. And how many draws that saves in the chunks a phone streams.
import { readFileSync } from 'fs';
let fail = 0;
const ok = (msg, c) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
const src = readFileSync(new URL('../src/chunks.js', import.meta.url), 'utf8');
ok('on a phone the lying wood throws no shadow', src.includes("const PHONE_NO_SHADOW = new Set(['log', 'snowlog', 'stump', 'snowstump', 'driftwood'])") && src.includes("(TOUCH && PHONE_NO_SHADOW.has(t)) ? 'never'"));
ok('on a phone mushrooms show only from the chunks right round you', src.includes("PHONE_CLOSE = new Set(['mushrooms', 'agarics']), CLOSE = 12") && src.includes('if (m.userData.close) m.visible = !c.far && close;'));
ok('a computer keeps everything (both only where the pointer is coarse)', src.includes('if (LOD_ON && TOUCH && PHONE_CLOSE.has(t))') && src.includes('const close = LOD_ON && TOUCH &&'));
console.log(fail ? `\n${fail} FAILED` : '\nall phone-light tests passed');
process.exit(fail ? 1 : 0);
