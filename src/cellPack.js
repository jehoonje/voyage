// The charted ground, small enough to keep (지도 칸 줄여 담기). A save holds every 16 m cell you have seen as "i,j". After a
// great deal of walking that alone fills the 2 MB a save may be, and the server turns the whole save away: nothing new
// is kept. So a save that is getting that big is written with its cells in runs: "i,j.007" is the seven cells from
// (i, j) up to (i, j + 6). A save of ordinary size is written exactly as it always was.
//
// It is still a list of short strings in the same field, on purpose: an app from before this reads a run as one cell
// (at j.007: its first), keeps the string as it is and hands it back, so nothing is lost by playing there; only the map
// it draws has holes until it is opened in a newer one.
export const PACK_OVER = 1_700_000; // bytes: about what the cells may come to before they are packed (the save's limit is 2,000,000)
const RUN = 999;

/** the bytes the server counts for these cells: each a short string and its place in the list */
export function cellBytes(cells) { let n = 0; for (const k of cells) n += k.length + 4; return n; }

/** "i,j" strings → fewer strings, the lone cells first */
export function packCells(cells) {
  const cols = new Map(), one = [], runs = [];
  for (const k of cells) {
    const c = k.indexOf(','), i = k.slice(0, c), j = +k.slice(c + 1);
    if (c < 1 || !Number.isInteger(j)) { one.push(k); continue; } // (not a plain cell: kept as it is)
    let l = cols.get(i); if (!l) cols.set(i, (l = [])); l.push(j);
  }
  for (const [i, l] of cols) {
    l.sort((a, b) => a - b);
    for (let a = 0; a < l.length;) {
      let b = a + 1; while (b < l.length && b - a < RUN && l[b] === l[b - 1] + 1) b++;
      if (b - a === 1) one.push(i + ',' + l[a]);
      else { const n = String(b - a).padStart(3, '0'); runs.push(i + ',' + l[a] + '.' + n); }
      a = b;
    }
  }
  return one.concat(runs);
}
/** a save's cells, packed or not, as plain "i,j" strings */
export function unpackCells(list) {
  if (!Array.isArray(list)) return [];
  let any = false; for (let k = list.length - 1; k >= 0 && !any; k--) any = typeof list[k] === 'string' && list[k].includes('.');
  if (!any) return list;
  const out = [];
  for (const k of list) {
    const d = typeof k === 'string' ? k.indexOf('.') : -1;
    if (d < 0) { out.push(k); continue; }
    const c = k.indexOf(','), i = k.slice(0, c), j = parseInt(k.slice(c + 1, d), 10), n = Math.min(RUN, parseInt(k.slice(d + 1), 10) || 1);
    if (!Number.isInteger(j)) continue;
    for (let q = 0; q < n; q++) out.push(i + ',' + (j + q));
  }
  return out;
}

/** what a save should hold for this Set of cells: the plain list, or packed once it is too big. Asked every few seconds,
 *  so the packing is kept and only what is new since is added on behind it (a Set keeps its order and only grows) */
export function createCellKeeper(over = PACK_OVER) {
  // The cells come in the order they were found (a Set keeps it), and none is ever taken out but by starting over. So
  // what was found since the last save is read from a place kept in the list, not looked for from its start: every
  // five seconds while you explore, a map of 200,000 cells was gone through twice over (its size, and what is new since
  // it was last packed), the most of a save's time (jehoon's phone, Dec 28). The same list comes out.
  let of = null, bytes = 0, counted = 0, packed = null, upTo = 0, it = null, tail = [];
  const restart = (set) => { of = set; bytes = counted = 0; packed = null; upTo = 0; it = null; tail = []; };
  return (set) => {
    if (set !== of || set.size < counted) restart(set);
    if (!it) it = set.values(); // (after a start over: from the top)
    // the cells found since the last call, read on from the kept place (never past the last: a finished reader stays finished)
    for (let n = set.size - counted; n > 0; n--) { const c = it.next().value; bytes += c.length + 4; if (packed) tail.push(c); }
    counted = set.size;
    if (bytes <= over) return [...set];
    if (!packed || set.size - upTo > 6000) { packed = packCells(set); upTo = set.size; tail = []; return packed.slice(); }
    return packed.concat(tail);
  };
}
