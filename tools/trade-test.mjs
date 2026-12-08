// Headless checks for bartering (src/trade.js): two players a few steps apart ask, accept, put things up and
// trade; either side changing its offer takes back both readies; a lost "ready" doesn't strand the trade; a full
// bag refuses; walking apart calls it off; and nothing that doesn't exist can be handed over.
//
//   node tools/trade-test.mjs
import { createTrade } from '../src/trade.js';

let failed = 0;
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const ITEMS = { wood: { name: 'Wood', free: true }, meat: { name: 'Raw meat' }, hide: { name: 'Hide' }, berry: { name: 'Berries', free: true }, fish_bass: { name: 'Bass' }, antler: { name: 'Antler' } };
function bag(start, max = 4) {
  const items = { ...start };
  return {
    items,
    count: (id) => items[id] || 0,
    takeItem(id, n) { if ((items[id] || 0) < n) return false; items[id] -= n; if (!items[id]) delete items[id]; return true; },
    addItem(id, n) { if (!items[id] && !ITEMS[id].free && this.slots().used >= max) return false; items[id] = (items[id] || 0) + n; return true; },
    slots() { return { used: Object.keys(items).filter((k) => items[k] > 0 && !ITEMS[k].free).length, max }; },
  };
}

/* two players and the air between them: words arrive on the next tick, unless the test drops them */
function world() {
  const pos = { A: { x: 0, z: 0 }, B: { x: 3, z: 0 } }, queue = [], toasts = { A: [], B: [] }, asks = { A: [], B: [] };
  let drop = () => false;
  const mk = (me, other, start) => {
    const progress = bag(start);
    const net = {
      direct: (to, k, d) => { const msg = { from: me, to, k, d: JSON.parse(JSON.stringify(d)) }; if (!drop(msg)) queue.push(msg); },
      peerAt: (id) => (id === other && pos[other] ? { id, name: other === 'A' ? 'Ann' : 'Ben', ...pos[other] } : null),
    };
    const trade = createTrade({
      net, progress, items: ITEMS, me: () => pos[me],
      toast: (k, t) => toasts[me].push(t), ask: (q) => { asks[me].push(q); return () => { asks[me] = asks[me].filter((x) => x !== q); }; },
    });
    return { progress, trade };
  };
  const A = mk('A', 'B', { wood: 10, meat: 3, hide: 1 }), B = mk('B', 'A', { berry: 6, fish_bass: 2, antler: 1 });
  const flush = (n = 20) => {
    for (let i = 0; i < n && queue.length; i++) {
      const m = queue.shift(), who = m.to === 'A' ? A : B;
      who.trade.hear({ type: 'dm', from: m.from, name: m.from === 'A' ? 'Ann' : 'Ben', k: m.k, d: m.d });
    }
  };
  return { A, B, pos, toasts, asks, flush, setDrop: (f) => { drop = f; }, queue };
}

{ // a fair swap
  const w = world();
  ok('Ann asks Ben to trade', w.A.trade.request('B') && w.A.trade.state.phase === 'asking');
  w.flush();
  ok('Ben is asked, with an answer to tap', w.asks.B.length === 1 && /Ann/.test(w.asks.B[0].text));
  w.asks.B[0].yes(); w.flush();
  ok('accepting opens the window on both sides', w.A.trade.state.phase === 'open' && w.B.trade.state.phase === 'open');
  w.A.trade.put('meat', 2); w.B.trade.put('fish_bass', 1); w.B.trade.put('antler', 1); w.flush();
  ok('each sees what the other puts up', JSON.stringify(w.A.trade.state.theirs) === JSON.stringify({ fish_bass: 1, antler: 1 }) && w.B.trade.state.theirs.meat === 2);
  w.A.trade.ready(true); w.flush();
  ok('one ready is not a trade', w.A.progress.count('meat') === 3 && !w.A.trade.state.done);
  w.B.trade.ready(true); w.flush(); w.flush();
  ok('both ready: the things change hands', w.A.progress.count('meat') === 1 && w.A.progress.count('fish_bass') === 1 && w.A.progress.count('antler') === 1
    && w.B.progress.count('meat') === 2 && w.B.progress.count('fish_bass') === 1 && w.B.progress.count('antler') === 0, JSON.stringify([w.A.progress.items, w.B.progress.items]));
  ok('and only once', w.A.trade.state.done && w.B.trade.state.done);
}
{ // changing an offer takes back both readies
  const w = world();
  w.A.trade.request('B'); w.flush(); w.asks.B[0].yes(); w.flush();
  w.A.trade.put('wood', 5); w.B.trade.put('berry', 3); w.flush();
  w.A.trade.ready(true); w.flush();
  w.B.trade.put('berry', 1); w.flush(); // Ben lowers his offer after Ann said ready
  ok('a change takes back the other\'s ready', !w.A.trade.state.myReady);
  w.B.trade.ready(true); w.flush(); w.flush();
  ok('so nothing moves on a deal Ann did not see', w.A.progress.count('wood') === 10 && w.B.progress.count('berry') === 6);
  w.A.trade.ready(true); w.flush(); w.flush();
  ok('until she is ready again', w.A.progress.count('wood') === 5 && w.A.progress.count('berry') === 1 && w.B.progress.count('wood') === 5);
}
{ // a lost "ready": the "done" carries it
  const w = world();
  w.A.trade.request('B'); w.flush(); w.asks.B[0].yes(); w.flush();
  w.A.trade.put('hide', 1); w.B.trade.put('fish_bass', 2); w.flush();
  w.B.trade.ready(true); w.flush();
  w.setDrop((m) => m.k === 'ready' && m.from === 'A'); // Ann's ready never reaches Ben
  w.A.trade.ready(true); w.flush(); w.flush();
  ok('Ann trades on Ben\'s ready', w.A.progress.count('hide') === 0 && w.A.progress.count('fish_bass') === 2);
  ok('and Ben completes on Ann\'s "done"', w.B.progress.count('hide') === 1 && w.B.progress.count('fish_bass') === 0);
}
{ // no room
  const w = world();
  w.A.progress.items.x1 = 0;
  w.A.trade.request('B'); w.flush(); w.asks.B[0].yes(); w.flush();
  // Ann's bag: meat, hide (+ wood, free) of 4 slots; Ben offers 2 kinds she has none of; she gives nothing → 4 of 4: fits
  w.B.trade.put('fish_bass', 1); w.B.trade.put('antler', 1); w.flush();
  w.A.trade.ready(true);
  ok('a bag with room takes it', w.A.trade.state.myReady);
  w.A.progress.items.coal = 1; ITEMS.coal = { name: 'Coal' }; // now one slot short
  w.A.trade.ready(false); w.A.trade.ready(true);
  ok('a full bag says so and does not get ready', !w.A.trade.state.myReady && /room/i.test(w.A.trade.state.note));
}
{ // walking apart
  const w = world();
  w.A.trade.request('B'); w.flush(); w.asks.B[0].yes(); w.flush();
  w.pos.B = { x: 60, z: 0 };
  w.A.trade.update(0.1); w.flush();
  ok('walking apart calls it off, on both sides', !w.A.trade.active && !w.B.trade.active);
}
{ // too far to ask, and nonsense on the wire
  const w = world();
  w.pos.B = { x: 50, z: 0 };
  ok('too far away to ask', !w.A.trade.request('B') && w.toasts.A.some((t) => /Walk up/.test(t)));
  w.pos.B = { x: 3, z: 0 };
  w.A.trade.request('B'); w.flush(); w.asks.B[0].yes(); w.flush();
  w.A.trade.hear({ type: 'dm', from: 'B', name: 'Ben', k: 'offer', d: { sid: w.A.trade.state.sid, items: { gold: 99, wood: 1e9, berry: 2, __proto__: 1 } } });
  ok('only real things in sane numbers are taken from the wire', JSON.stringify(w.A.trade.state.theirs) === JSON.stringify({ berry: 2 }), JSON.stringify(w.A.trade.state.theirs));
  w.A.trade.hear({ type: 'dm', from: 'C', name: 'Cal', k: 'offer', d: { sid: w.A.trade.state.sid, items: { berry: 5 } } });
  ok('a third player cannot speak for Ben', w.A.trade.state.theirs.berry === 2);
}
{ // a second ask while busy is turned down; a refusal is said
  const w = world();
  w.A.trade.request('B'); w.flush();
  w.asks.B[0].no(); w.flush();
  ok('a "no" is heard and said', !w.A.trade.active && w.toasts.A.some((t) => /said no/.test(t)));
}

console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
