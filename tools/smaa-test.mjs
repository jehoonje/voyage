// Headless checks for the edge smoothing (SMAA, post.js): the last pass, after the finished picture, on Auto and High
// (not Low), with three's own SMAA pass (no new package), sized to the screen, and ?smaa=0 to switch it off.
//   node tools/smaa-test.mjs
import { readFileSync } from 'fs';
const post = readFileSync(new URL('../src/post.js', import.meta.url), 'utf8');
const q = readFileSync(new URL('../src/quality.js', import.meta.url), 'utf8');
let failed = 0;
const ok = (name, cond) => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`); };
ok('three\'s own SMAA pass, no new package', post.includes("import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';") && !JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).dependencies.postprocessing);
ok('on for High and for Auto on a computer, off for Low and for Auto on a phone', /low: \{[^}]*smaa: 0/.test(q) && /auto: \{[^}]*smaa: touch \? 0 : 1/.test(q) && /high: \{[^}]*smaa: 1/.test(q));
ok('off on Low\'s plain pipeline, without WebGL 2, or with ?smaa=0', post.includes('const SMAA = !plain && Q.smaa > 0 && !!renderer.capabilities.isWebGL2 && !(typeof location !== \'undefined\' && /[?&]smaa=0/.test(location.search));'));
ok('the finished picture goes into its own target, then is smoothed on its way to the screen', post.includes('renderer.setRenderTarget(fin); renderer.render(postScene, postCam);') && post.includes('smaa.render(renderer, null, fin);') && post.includes('smaa.renderToScreen = true;'));
ok('sized with the screen (the drawing buffer, not the scene\'s scaled target)', post.includes('fin.setSize(Math.max(1, size.x), Math.max(1, size.y)); smaa.setSize(Math.max(1, size.x), Math.max(1, size.y));'));
// the module still loads without a page (its shaders are compiled by the tools)
const { POST_SHADERS } = await import('../src/post.js');
ok('post.js still loads without a page', !!POST_SHADERS.final);
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
