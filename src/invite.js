// Start beside a friend (초대 링크): a link that says who is asking and where they stood. Whoever opens it and is new here
// sets out next to them; whoever has a trip already is asked whether to go. No server of its own: the friend is found
// among the players online (net.onlinePeers), and if they have gone by then one starts where they were.
//
// In the link the friend is a short mark worked out of their id, never the id itself. It is kept on this device from the
// moment the link is opened (signing in leaves the page and comes back without the link's words), for a day.
export const PARAM = 'with', KEEP_FOR = 24 * 3600e3, LOOK_FOR = 12; // s: how long the friend is looked for once in
const KEY = 'echo-invite', RE = /^([a-z0-9]{10})\.(-?\d{1,7})\.(-?\d{1,7})$/;

/** a player's mark: ten letters out of the id they are known by (without the tab at its end) */
export function markOf(id) {
  let a = 0x811c9dc5, b = 0x9e3779b1; for (const c of 'echo:' + id) { const k = c.codePointAt(0); a = Math.imul(a ^ k, 0x01000193) >>> 0; b = Math.imul(b ^ k, 0x5bd1e995) >>> 0; b = (b ^ (b >>> 13)) >>> 0; }
  a = (a ^ (b >>> 7)) >>> 0; return (a.toString(36).padStart(7, '0') + b.toString(36).padStart(7, '0')).slice(0, 14).replace(/^(.{5})..(.{5}).*$/, '$1$2');
}
export const inviteLink = (web, id, x, z) => `${web}/?${PARAM}=${markOf(id)}.${Math.round(x)}.${Math.round(z)}`;
/** what a link's words say: { who, x, z } or null */
export function readInvite(search) {
  const m = RE.exec(new URLSearchParams(search).get(PARAM) || ''); if (!m) return null;
  const x = +m[2], z = +m[3]; return Math.hypot(x, z) < 2e6 ? { who: m[1], x, z } : null;
}
/** the friend among the players online ([{ id: '<theirs>-<tab>', x, z }]), or null */
export function findFriend(inv, online, baseOf) { return online.find((o) => markOf(baseOf(o.id)) === inv.who) || null; }
/** a dry place to stand by (x, z), a step or two off, looking to it; null if there is only water */
export function beside(x, z, height, steps = 40) {
  for (let k = 0; k < steps; k++) { const a = k * 0.9, d = 2.5 + k * 0.6, X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d; if (height(X, Z) > 0.3 && Math.abs(height(X, Z) - height(X + Math.sin(a), Z + Math.cos(a))) < 0.8) return { x: X, z: Z, face: Math.atan2(x - X, z - Z) }; }
  return null;
}

/** what is kept: read once as the page opens (the link's words, else what an earlier page kept) */
export function createInvite({ search = location.search, now = () => Date.now(), box = localStorage } = {}) {
  let inv = readInvite(search);
  try { if (inv) box.setItem(KEY, JSON.stringify({ ...inv, at: now() })); else { const k = JSON.parse(box.getItem(KEY) || 'null'); if (k && now() - k.at < KEEP_FOR && RE.test(`${k.who}.${k.x}.${k.z}`)) inv = { who: k.who, x: k.x, z: k.z }; } } catch { /* only for this page, then */ }
  return {
    get now() { return inv; },
    /** used: not again, not by loading the page anew either */
    done() { inv = null; try { box.removeItem(KEY); } catch { /* it runs out by itself */ } },
  };
}
