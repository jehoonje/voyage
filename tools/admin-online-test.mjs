// Headless checks that only the team sees how many explorers are online on the map (src/admin.js, src/map.js):
// the admin account gets the count, every other account and a guest do not, the other explorers' dots are drawn
// for everyone all the same, and today's visits stay where they were.
//
//   node tools/admin-online-test.mjs

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

/* ---------- a stand-in page: elements that take listeners, a canvas that counts what it is asked to draw ---------- */
const W = 390, H = 844;
const draws = { rects: [], n: 0 };
const ctx2d = new Proxy({}, {
  get(t, k) {
    if (k === 'fillRect') return (x, y, w, h) => { draws.n++; draws.rects.push([x, y, w, h]); };
    if (k === 'measureText') return (s) => ({ width: String(s).length * 6 });
    if (k === 'createPattern') return () => ({});
    if (k in t) return t[k];
    return () => {};
  },
  set(t, k, v) { t[k] = v; return true; },
});
const els = new Map();
const el = (id) => {
  if (!els.has(id)) {
    const L = {};
    els.set(id, {
      id, hidden: true, innerHTML: '', textContent: '', clientWidth: W, clientHeight: H, width: 0, height: 0, L,
      addEventListener: (type, f) => { (L[type] ||= []).push(f); },
      getContext: () => ctx2d, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }),
    });
  }
  return els.get(id);
};
let rafQ = [];
globalThis.document = {
  getElementById: el, body: { classList: { toggle() {} } },
  createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }),
};
globalThis.devicePixelRatio = 2;
globalThis.requestAnimationFrame = (f) => { rafQ.push(f); return rafQ.length; };
globalThis.addEventListener = () => {};
globalThis.localStorage = { getItem: () => null, setItem() {} };
const { createMap } = await import('../src/map.js'); // (after the stand-in page: some modules reach for it as they load)
const { CELL } = await import('../src/progress.js');
const flush = () => { const q = rafQ; rafQ = []; q.forEach((f) => f(0)); };
const press = (id, times = 1) => { for (let k = 0; k < times; k++) el(id).L.click.forEach((f) => f()); };

const { isAdmin, ADMIN_UIDS } = await import('../src/admin.js');
const ADMIN = '2da9dde7-24d6-4c1e-b9a2-3aeafdeb5d66';

/* ---------- who counts as the team ---------- */
ok('the admin account is the team', isAdmin(ADMIN));
ok('in capitals too', isAdmin(ADMIN.toUpperCase()));
ok('another account is not', !isAdmin('0b3c1f9e-1111-4222-8333-944455556666'));
ok('a guest (no account) is not', !isAdmin(null) && !isAdmin(undefined) && !isAdmin(''));
ok('a guest presence id is not', !isAdmin('g-abc123'));
ok('the admin list is one place and fixed', ADMIN_UIDS.length === 1 && Object.isFrozen(ADMIN_UIDS));

/* ---------- the map, as each of them sees it ---------- */
const st = { cells: new Set(['0,0']), regions: new Set(), biomes: new Set(), mines: new Set(), ruins: new Set(), spotted: new Set(), visited: new Set() };
const progress = { state: st, areaKm2: () => 0 };
const others = [{ id: 'a-1', name: 'A', x: 10, z: 10 }, { id: 'b-1', name: 'B', x: -20, z: 5 }];
function look(uid, visits = 7) {
  els.clear(); rafQ = []; draws.n = 0;
  let arcs = 0;
  const arc = ctx2d.arc; ctx2d.arc = () => { arcs++; };
  const map = createMap(progress, () => ({ x: 0, z: 0, face: 0 }), {
    getOnline: () => others, getVisits: () => visits, showOnlineCount: () => isAdmin(uid),
  });
  map.toggle(); flush();
  ctx2d.arc = arc;
  const mo = el('mapOnline');
  return { html: mo.innerHTML, hidden: !!mo.hidden, arcs };
}
{
  const a = look(ADMIN);
  ok('the admin sees how many are online (3: two others and you)', /<b>3<\/b>/.test(a.html), a.html);
  ok('the admin still sees today\'s visits', /<b>7<\/b>/.test(a.html));
  ok('the admin\'s count is shown', !a.hidden);
  const u = look('0b3c1f9e-1111-4222-8333-944455556666');
  ok('another account does not see how many are online', !/<b>3<\/b>/.test(u.html), u.html);
  ok('another account still sees today\'s visits', /<b>7<\/b>/.test(u.html));
  const g = look(null);
  ok('a guest does not see how many are online', !/<b>3<\/b>/.test(g.html), g.html);
  ok('the other explorers are drawn for everyone alike', g.arcs > 0 && g.arcs === a.arcs, `admin ${a.arcs}, guest ${g.arcs} dots`);
  const n = look(null, null);
  ok('with nothing to show, the badge is hidden rather than an empty pill', n.hidden && n.html === '', n.html);
}

console.log(failed ? `\n${failed} FAILED` : '\nall admin online-count checks passed');
process.exit(failed ? 1 : 0);
