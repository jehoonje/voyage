// A source file's text, for the tests that look for a line in it; what was moved out of it (chunks.js: growth.js, where each
// plant stands; vegetation.js: vegPick.js, which one is picked) is read along with it.
import { readFileSync } from 'node:fs';
const WITH = { 'chunks.js': ['growth.js'], 'vegetation.js': ['vegPick.js'] };
export const readSrc = (f) => [f, ...(WITH[f] || [])].map((n) => readFileSync(new URL('../src/' + n, import.meta.url), 'utf8')).join('\n');
