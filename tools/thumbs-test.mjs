// Headless checks for the thumbs (src/input.js, src/holdBtn.js): stick, view, pinch and held buttons at once.
//   node tools/thumbs-test.mjs
import { readFileSync } from 'node:fs';
class El extends EventTarget { constructor() { super(); this.style = {}; const c = new Set(); this.classList = { add: (k) => c.add(k), remove: (k) => c.delete(k), toggle: (k, v) => (v ? c.add(k) : c.delete(k)), contains: (k) => c.has(k) }; } setPointerCapture() {} setAttribute() {} }
const els = {}, win = new EventTarget(); globalThis.document = { getElementById: (id) => els[id] || (els[id] = new El()), documentElement: new El(), addEventListener() {} }; globalThis.addEventListener = (t, f) => win.addEventListener(t, f); globalThis.innerWidth = 390; globalThis.innerHeight = 844; globalThis.localStorage = { getItem: () => null, setItem() {} }; globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
const { createInput } = await import('../src/input.js'), { holdButton } = await import('../src/holdBtn.js');
let n = 0, bad = 0; const ok = (w, c, x = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${w}${x !== '' ? '  ' + x : ''}`); };
let zoom = 0, look = [0, 0], jumps = 0; const input = createInput({ onJump: () => jumps++, onMap() {}, onLook: (x, y) => { look[0] += x; look[1] += y; }, onZoom: (d) => { zoom += Math.abs(d); } });
const ev = (el, type, id, x, y, t) => { const e = new Event(type, { cancelable: true }); Object.defineProperties(e, { pointerId: { value: id }, clientX: { value: x }, clientY: { value: y }, pointerType: { value: 'touch' }, timeStamp: { value: t } }); el.dispatchEvent(e); }, T = document.getElementById('touch');
const clear = () => { input.reset(); zoom = 0; look = [0, 0]; };
ev(T, 'pointerdown', 1, 90, 700, 1000); ev(T, 'pointerdown', 2, 300, 600, 1080); for (let i = 1; i <= 20; i++) { ev(T, 'pointermove', 1, 90, 700 - i * 3, 1080 + i * 16); ev(T, 'pointermove', 2, 300 - i * 4, 600 + i, 1085 + i * 16); }
{ const r = input.read(); ok('both thumbs down at once, one pushing ahead and one turning the view: the stick is a stick, the view turns, nothing zooms', r.y < -0.9 && zoom === 0 && look[0] < -60, `${r.y.toFixed(2)}, ${look[0]}, ${zoom}`); } clear();
ev(T, 'pointerdown', 1, 90, 700, 2000); ev(T, 'pointerdown', 2, 300, 600, 2060); for (let i = 1; i <= 20; i++) ev(T, 'pointermove', 2, 300 - i * 5, 600, 2060 + i * 16); for (let i = 1; i <= 10; i++) ev(T, 'pointermove', 1, 90, 700 - i * 5, 2400 + i * 16);
ok('nor if the view thumb goes first', input.read().y < -0.8 && zoom === 0 && look[0] <= -99, look[0]); clear();
ev(T, 'pointerdown', 1, 90, 500, 3000); ev(T, 'pointerdown', 2, 300, 500, 3050); for (let i = 1; i <= 20; i++) { ev(T, 'pointermove', 1, 90 + i * 4, 500, 3050 + i * 16); ev(T, 'pointermove', 2, 300 - i * 4, 500, 3055 + i * 16); }
ok('drawn together they still pinch', zoom > 200 && input.read().mag === 0, zoom.toFixed(0)); clear();
ev(T, 'pointerdown', 1, 260, 500, 4000); ev(T, 'pointerdown', 2, 340, 300, 4900); ev(T, 'pointermove', 2, 340, 200, 4950); ok('and two fingers on the view side do at once', zoom > 50); clear();
const b = new El(); let held = false, can = true; holdButton(b, () => can, (v) => { held = v; }); ev(T, 'pointerdown', 1, 90, 700, 5000); ev(T, 'pointermove', 1, 90, 640, 5100); ev(b, 'pointerdown', 7, 340, 780, 5200); ev(T, 'pointermove', 1, 100, 640, 5300); ev(b, 'pointerleave', 7, 300, 700, 5400);
ok('a button is held while the stick is pushed, though the finger rolls off it', held && input.read().y < -0.9); ev(b, 'pointerup', 9, 0, 0, 5500); ok('another finger lifted is not its own', held); ev(b, 'pointerup', 7, 300, 700, 5600); ok('and lets go as it is lifted', !held && input.read().y < -0.9);
ev(T, 'pointercancel', 1, 90, 640, 5700); ok('nothing is left on', input.read().mag === 0);
ok('the page never takes those fingers for a scroll or a pinch', /\.act-btn,#joy,#joy \*\{touch-action:none\}/.test(readFileSync(new URL('../src/style.css', import.meta.url), 'utf8')) && ['src/dive.js', 'src/other/ufo.js'].every((f) => /holdButton\(/.test(readFileSync(new URL('../' + f, import.meta.url), 'utf8'))));
console.log(`\n${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
