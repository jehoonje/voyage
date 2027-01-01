// Still in there (말린 채로): the rolled land does not come undone because the game was shut, reloaded, or put away till the phone let go of
// it. Where one was and one's place at home are kept on this device, and one is put back just so.
// One's save keeps the place at home (main.js saveAll: `base`), as ever: on another device one is at the end of the walk, by the way in.
const NEAR = 3; // (m: a save rounds a place)
const fine = (v) => typeof v === 'number' && Number.isFinite(v), box = () => { try { return localStorage; } catch { return null; } }, tab = () => { try { return sessionStorage; } catch { return null; } };
const asked = () => (typeof location === 'undefined' ? '' : location.search);

/** KEY: the land's own name for it */
export function createKept(KEY) {
  function keepIn(o) { try { box()?.setItem(KEY, JSON.stringify({ ...o, q: asked() })); tab()?.setItem(KEY, '1'); } catch { /* not kept */ } }
  function forget() { try { box()?.removeItem(KEY); tab()?.removeItem(KEY); } catch { /* nothing kept */ } }
  /** for one whose place at home is (x, z): where they are in there, or null. at: the address asks for a place of its own; then only if this very
   *  page, in this very tab, was in there with that same address (it was reloaded) */
  function keptIn(x, z, at = false) {
    let o = null; try { o = JSON.parse(box()?.getItem(KEY) || 'null'); } catch { return null; }
    if (!o || !['x', 'z', 'face', 'yaw', 'pitch', 'dist'].every((k) => fine(o[k])) || !o.base || !fine(o.base.x) || !fine(o.base.z)) return null;
    const same = o.q === asked() && tab()?.getItem(KEY) === '1'; if (at ? !same : !same && Math.hypot(o.base.x - x, o.base.z - z) > NEAR) return null;
    return { x: o.x, z: o.z, face: o.face, yaw: o.yaw, pitch: o.pitch, dist: o.dist, base: { x: o.base.x, z: o.base.z } };
  }
  return { keepIn, keptIn, forget };
}
export const { keepIn, keptIn, forget } = createKept('echo-roll'); // (the rolled autumn's)
