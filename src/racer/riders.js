// Who sits in the craft (타고 있는 사람들): oneself, as one is dressed, in whichever craft one is choosing and then in one's own; in everybody else's somebody of Echo, each in a look made up for the
// day (bots.js randomLook). They are made once, while the title is up. Far off, and till they are dressed, the
// little figure of the crew stands in (craft.js buildDoll): it costs next to nothing to draw.
import * as THREE from 'three';
import { createCharacter } from '../character/character.js';
import { randomLook } from '../bots.js';
import { ridePose } from '../other/ufo.js';

export const RIDERS = 7;
const p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
/** hero: oneself (main.js); scene: where they are kept between times */
export function createRiders(hero, scene) {
  const all = [], body = () => ({ x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, face: 0, grounded: true, swim: false, land: 0, pace: 1, tiltX: 0, tiltZ: 0, tiltPivot: 0.6 }), me = { char: hero, P: body() };
  const get = (k) => { const i = k % RIDERS; if (!all[i]) { const char = createCharacter(scene, { cull: true }); char.root.visible = false; char.apply({ ...randomLook(), freckles: false }).catch(() => {}); all[i] = { char, P: body() }; } return all[i]; };
  return {
    me, get, prepare() { for (let i = 0; i < RIDERS; i++) get(i); },
    ready: (n) => all.slice(0, n).every((r) => r.char.ready),
    /** in the chair of a craft, as it stands this frame; into: the scene it is in; on: seen or not. → whether there is anyone to see */
    sit(r, chair, into, dt, now, steer, on) {
      const { char, P } = r, root = char.root; if (!on || (r !== me && !char.ready)) { root.visible = false; return false; }
      if (root.parent !== into) into.add(root); chair.getWorldPosition(p); chair.getWorldQuaternion(q); e.setFromQuaternion(q, 'YXZ'); P.x = p.x; P.y = p.y - 0.6; P.z = p.z; P.face = e.y; P.tiltX = e.x; P.tiltZ = e.z; root.visible = true; char.animate(dt, P, 0, ridePose(steer, 0, now)); return true;
    },
    /** out of their seats, and oneself back in the world */
    up() { hero.lite?.(false); for (const r of all) if (r) { r.char.lite(false); r.char.root.visible = false; if (r.char.root.parent !== scene) scene.add(r.char.root); } if (hero.root.parent !== scene) scene.add(hero.root); },
    dispose() { this.up(); for (const r of all) if (r) { scene.add(r.char.root); r.char.dispose(); } all.length = 0; },
  };
}
