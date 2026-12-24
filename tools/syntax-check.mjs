// Every source file parses (a slip in a hand edit can pass the tests, which only import some of them, and still break
// the build): node --check on each file in src/.
import { readdirSync } from 'fs';
import { execFileSync } from 'child_process';
const dir = new URL('../src/', import.meta.url).pathname, bad = [];
const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = d + e.name; if (e.isDirectory()) walk(p + '/'); else if (p.endsWith('.js')) { try { execFileSync(process.execPath, ['--check', p], { stdio: 'pipe' }); } catch { bad.push(p.slice(dir.length)); } } } };
walk(dir);
console.log(bad.length ? 'FAIL these do not parse: ' + bad.join(', ') : 'ok   every source file parses');
process.exit(bad.length ? 1 : 0);
