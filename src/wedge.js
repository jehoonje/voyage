// What stands wholly beside a tall phone's narrow picture, or behind it, need not be drawn: over half of what is near. For things
// gathered into one mesh only now and then (seaFlora.js, wonderFlora.js): the wedge is as wide as the picture, and wider by how
// far the eye may turn, lean and walk before the next look round, so nothing that could be seen goes. No three.js here.

/** the wedge the camera looks into, on the ground, or null: looking well down, or up, or from high up it is all round. pitch: how steeply it
 *  looks (rad); turn, lean: how far it may turn and lean till next time; top: m, higher than this it is all round */
export function wedgeOf(camera, pitch, turn, lean, top) {
  const tv = Math.tan(camera.fov * Math.PI / 360) / (camera.zoom || 1), p = Math.abs(pitch) + lean, f = Math.cos(p) - Math.sin(p) * tv, e = camera.matrixWorld.elements;
  if (f < 0.35 || e[13] > top) return null;
  const h = Math.atan(tv * camera.aspect / f) + turn + 0.05, l = Math.hypot(e[8], e[10]) || 1;
  return h < 1.45 ? { x: e[12], z: e[14], fx: -e[8] / l, fz: -e[10] / l, sin: Math.sin(h), cos: Math.cos(h) } : null;
}
/** does something of radius r at (x, z) stand wholly outside it? (r: with what the eye may have walked by then) */
export function outside(w, x, z, r) {
  const ax = x - w.x, az = z - w.z, along = ax * w.fx + az * w.fz;
  return along < 0 ? ax * ax + az * az > r * r : Math.abs(ax * w.fz - az * w.fx) * w.cos - along * w.sin > r;
}
