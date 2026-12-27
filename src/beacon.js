// What shows the way to a thing in the world: a shaft of light over it, and a mark on the screen that stays on it, seen
// through trees and all, or stands at the edge of the screen on the side it lies. For what the people ask you to find
// (folk/folk.js) and for the next thing to go and see (goals.js).
import * as THREE from 'three';

/** a tall shaft of light over something to be found. Laid over what is behind it and not added to it: light added to snow by
 *  day is white on white, and the plazas lie under snow. A pale heart in an orange coat, so it stands out on either */
export const BEAM_H = 16;
export function makeGlow(BEAM = BEAM_H) {
  const coat = (r0, r1, hex, a) => {
    const g = new THREE.CylinderGeometry(r1, r0, BEAM, 14, 8, true); g.translate(0, BEAM / 2, 0); const p = g.attributes.position, c = new Float32Array(p.count * 4), q = new THREE.Color(hex);
    for (let i = 0; i < p.count; i++) c.set([q.r, q.g, q.b, a * (1 - p.getY(i) / BEAM) ** 1.2], i * 4); g.setAttribute('color', new THREE.BufferAttribute(c, 4));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false })); m.renderOrder = 5; return m;
  };
  const g = new THREE.Group(), ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.86, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff8a1c, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
  ring.position.y = 0.12; ring.renderOrder = 5; g.add(coat(0.5, 0.34, 0xff7a10, 0.68), coat(0.2, 0.14, 0xffe27a, 0.95), ring); g.userData.ring = ring; return g;
}

/** the mark (el: .fk-spot, a <b> in it) put over the world point v (changed), or at the edge of the screen pointing to it (pad:
 *  px kept free at the sides, above and below). True if it is off the screen */
export function pointAt(el, v, camera, w, h, pad = [60, 190, 210]) {
  v.project(camera); const back = v.z > 1; let x = v.x, y = v.y; if (back) { x = -x; y = -Math.abs(y) - 0.4; }
  const mx = 1 - 2 * Math.min(pad[0], w * 0.2) / w, top = 1 - 2 * Math.min(pad[1], h * 0.36) / h, low = -1 + 2 * Math.min(pad[2], h * 0.36) / h, off = back || Math.abs(x) > mx || y > top || y < low;
  if (off) { const k = Math.max(Math.abs(x) / mx, y > 0 ? y / Math.max(0.1, top) : y / Math.min(-0.1, low), 1e-3); if (back || k > 1) { x /= k; y /= k; } }
  const X = Math.round((x + 1) / 2 * w), Y = Math.round((1 - y) / 2 * h); el.classList.toggle('off', off);
  el.style.transform = `translate(${X}px, ${Y}px)`; el.firstChild.style.transform = off ? `rotate(${Math.round(Math.atan2(X - w / 2, h / 2 - Y) * 57.3)}deg)` : ''; return off;
}
