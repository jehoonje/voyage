// Someone else's sign: its board goes to the graphics card as an ImageBitmap made ready off the page's thread, and
// shows once that is done (handed over as a canvas, the frame it first came into view stopped while the 1024×536
// board was copied: ~0.3 s for two on a phone). Your own sign shows at once, as before. Same picture either way.
let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const ctx = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : typeof k === 'string' && /^[a-z]/.test(k) ? (t[k] ?? (() => {})) : undefined), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
let resolveBm; const bms = [];
globalThis.createImageBitmap = (src) => new Promise((res) => { resolveBm = () => { const b = { src, closed: false, close() { this.closed = true; } }; bms.push(b); res(b); }; });
const THREE = await import('three');
const { createSigns } = await import('../src/signs.js');
const scene = new THREE.Scene();
const signs = createSigns(scene);
const board = (o) => o.g.children[1];
const theirs = signs.add({ id: 'a', x: 0, y: 0, z: 0, text: 'hello', ownerName: 'Mira' });
ok("someone else's board waits, hidden, while its picture is made ready", board(theirs).visible === false && theirs.g.children[0].visible === true);
resolveBm(); await new Promise((r) => setTimeout(r, 0));
const t = theirs.tex;
ok('...then shows, its picture the bitmap, turned by its coordinates (a bitmap is not flipped on upload)', board(theirs).visible && t.image === bms[0] && t.flipY === false && t.repeat.y === -1 && t.offset.y === 1);
const mine = signs.add({ id: 'b', x: 1, y: 0, z: 0, text: 'mine', ownerName: 'me', mine: true });
ok('your own sign shows at once, a canvas as before', board(mine).visible && mine.tex.flipY === true && !mine.bitmap);
const gone = signs.add({ id: 'c', x: 2, y: 0, z: 0, text: 'bye', ownerName: 'Ko' });
signs.remove('c'); resolveBm(); await new Promise((r) => setTimeout(r, 0));
ok('a sign taken down before its picture is ready lets the picture go', bms[1].closed && !gone.bitmap);
signs.remove('a');
ok('taking a sign down lets its picture go', bms[0].closed);
if (failed) { console.log(`\n${failed} failed`); process.exitCode = 1; } else console.log('\nall passed');
