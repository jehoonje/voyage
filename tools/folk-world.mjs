// A headless world for the people of the land, to play folk.js in: a page, a walker, a save (used by folk-hasty-test.mjs).
const noop = () => {}, byIdEl = {};
const el = (tag = 'div') => { const o = { tag, style: { setProperty: noop }, className: '', _t: '', hidden: false, disabled: false, kids: [], on: {}, dataset: {}, parent: null,
  get textContent() { return o._t + o.kids.map((k) => (typeof k === 'string' ? k : k.textContent)).join(''); }, set textContent(v) { o._t = String(v); o.kids = []; }, get innerHTML() { return ''; }, set innerHTML(v) { o._t = ''; o.kids = v.includes('class="go"') ? [Object.assign(el('circle'), { className: 'go' })] : []; },
  append(...k) { for (const q of k) { if (q && q.tag) q.parent = o; o.kids.push(q); } }, appendChild(k) { o.append(k); return k; }, replaceChildren(...k) { o.kids = []; o._t = ''; o.append(...k); }, remove() { if (o.parent) o.parent.kids = o.parent.kids.filter((q) => q !== o); }, get children() { return o.kids; }, get firstChild() { return o.kids[0]; },
  setAttribute: noop, addEventListener(t, f) { o.on[t] = f; }, click() { if (o.on.click) o.on.click({ stopPropagation: noop, target: o }); }, querySelector: () => o.kids[0] || el(), querySelectorAll: () => [], getContext: () => ctx2d, width: 0, height: 0,
  classList: { s: new Set(), add(...c) { c.forEach((x) => this.s.add(x)); }, remove(...c) { c.forEach((x) => this.s.delete(x)); }, toggle(c, v) { if (v ?? !this.s.has(c)) this.s.add(c); else this.s.delete(c); }, contains(c) { return this.s.has(c); } }, getBoundingClientRect: () => ({ width: 0, height: 0 }), offsetWidth: 0 }; return o; };
const ctx2d = new Proxy({}, { get: (t, k) => (/^create(Radial|Linear|Pattern)/.test(String(k)) ? () => ({ addColorStop: noop }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
const kept = {}, body = el('body');
globalThis.document = { createElement: el, createElementNS: (n, t) => el(t), getElementById: (id) => byIdEl[id] || (byIdEl[id] = el()), addEventListener: noop, body, documentElement: el(), hidden: false, querySelector: () => null };
globalThis.addEventListener = noop; globalThis.innerWidth = 390; globalThis.innerHeight = 844;
globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; }, removeItem: (k) => { delete kept[k]; } }; globalThis.sessionStorage = globalThis.localStorage;
globalThis.location = { search: '', href: 'http://x/', hostname: 'x', origin: 'http://x' };
globalThis.self = globalThis; globalThis.matchMedia = () => ({ matches: false, addEventListener: noop }); globalThis.Request = class { constructor(u) { this.url = u; } }; globalThis.fetch = () => new Promise(noop);
let clock = 0; const real = performance.now.bind(performance); performance.now = () => clock * 1000;

const THREE = await import('three');
const { homeOf, byId } = await import('../src/folk/people.js');
const { createRewards, cleanFolk } = await import('../src/folk/rewards.js');
const { createFolk } = await import('../src/folk/folk.js');
const { sample } = await import('../src/world.js');
const H = (x, z) => sample(x, z).h, DT = 1 / 30;
const find = (cls, root) => { for (const k of root.kids || []) { if (k && k.className && k.className.split(' ').includes(cls)) return k; const q = k && k.kids && find(cls, k); if (q) return q; } return null; };
/** the game opened on a save's folk page ({ done, own, on, seen }) */
export function open(folk = { done: {}, own: {}, on: {}, seen: {} }, items = {}, lvl = 30) {
  body.kids = []; const log = [];
  const pr = { log, state: { items, lvl, craft: { folk: cleanFolk(JSON.parse(JSON.stringify(folk))) } }, touch: noop, toast: (...a) => log.push(a), gain(x) { log.push(['xp', x]); }, addBuff: noop, takeItem(id, k) { if ((this.state.items[id] || 0) < k) return false; this.state.items[id] -= k; return true; } };
  const P = { x: 0, y: 0, z: 0, face: 0, vx: 0, vz: 0, vy: 0, grounded: true, swim: false, pace: 1 }, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 390 / 844, 0.1, 500), rewards = createRewards(pr);
  const W = { P, pr, rewards, log, stick: 0, emote: null, afoot: true };
  const F = createFolk({ scene, camera, P, world: { hideTreesNear: noop, nearestTree: () => null, groundAt: () => null }, homes: { occupied: () => ({}), showOther: noop }, fires: { list: [], spawn(x, y, z, m) { const f = { x, y, z, ...m }; this.list.push(f); return f; }, remove(f) { this.list.splice(this.list.indexOf(f), 1); } }, progress: pr, rewards, bots: { makeRoom: noop }, tt: (s, v = {}) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m), ko: true, sfx: { play: noop }, hero: { fit: { hip: 0.567, unit: 0.61, skirt: false } },
    hasRide: () => !!rewards.done.first1, serverNow: () => 1e12, buzz: noop, deck: () => null, layout: (s) => 'w' + s, can: () => W.afoot, afoot: () => W.afoot, stay: () => true, covered: () => false, ownSpeed: () => 5.4, moveTo: (x, z) => { P.x = x; P.z = z; }, onTalk: noop, onSit: noop, emote: () => W.emote, doEmote: (k) => { W.emote = k; }, firework: noop, onChange: noop });
  const fake = (r) => { r.char.dispose(); r.char = { ready: true, root: { visible: true, updateMatrixWorld: noop }, fit: { hip: 0.567, unit: 0.61, skirt: false }, animate: noop, point: (nm, l, out) => out.set(r.P.x, r.P.y + 1.4, r.P.z), speak: noop, doze: noop, dispose: noop, apply: () => Promise.resolve() }; r.faked = true; };
  const run = (secs, until = () => false) => { for (let t = 0; t < secs; t += DT) { clock += DT; F.update(DT, { mag: W.stick }); for (const r of F.debug.recs) { if (r.char && !r.faked) fake(r); if (!r.char) r.faked = false; } if (until()) return true; } return until(); };
  const put = (x, z) => { P.x = x; P.z = z; P.y = H(x, z); };
  return Object.assign(W, { F, run, put, rec: (id) => F.debug.recs.find((r) => r.p.id === id), ui: (cls) => find(cls, body), save: () => JSON.parse(JSON.stringify(pr.state.craft.folk)),
    go(x, z) { put(x, z); run(1.6); }, by(r, d = 2.4) { put(r.P.x + Math.sin(r.P.face) * d, r.P.z + Math.cos(r.P.face) * d); }, homeOf: (id) => homeOf(byId[id]) });
}
export { H, DT };
