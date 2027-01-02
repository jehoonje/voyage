// MIRROR MEADOW as it is seen (초원과 소금사막): a great meadow on a clear morning, and the salt flat with the sky lying in it. What it is made of is the home
// world's: its land (meadowLand.js), its grass and wind (sward.js), its firs (leaFirs.js' pictures).
import { landscape } from './landscape.js';
import { groundMaterial } from './sward.js';
import { createSaltMirror, lightOnly } from './saltMirror.js';
import * as LAND from './meadowLand.js';
import { MEADOW, FLAT, lie } from './meadowLand.js';
import { ease } from './way.js';

export function createMeadowPlace({ renderer, C, Q }) {
  const P = landscape({ renderer, C, Q, LAND: { ...LAND, at: MEADOW }, time: 0.265, light: 1, grass: true, ground: (way) => groundMaterial({ way, at: MEADOW, U: P0.U }),
    sky(x, z, o) { const k = ease(FLAT.r - 120, FLAT.r + 420, Math.hypot(x - FLAT.x, z - FLAT.z)); o.meadow = 0.3 + 0.7 * k; o.near = 200; o.far = 2300; o.clear = 1500; o.end = 1900; } }), P0 = P; let mirror = null;
  P.add(function* () { mirror = createSaltMirror({ renderer, env: P.env, lie, at: FLAT, U: P.U }); P.scene.add(mirror.mesh); P.hide.push(P.env.water, ...P.scene.children.filter((o) => o.name === 'sky' || o.isPoints)); yield; }, 1);
  P.firs((x, z) => LAND.meadowAt(x, z) >= 0.98); P.stones(0x6f6a62);
  P.raced = () => lightOnly(P.scene);
  P.ticked = (dt, now, cam, all, me) => { if (mirror) mirror.wakes(all, me, cam); };
  P.before = (cam) => { if (!mirror) return; if (!mirror.near(cam)) { mirror.off(); return; } P.whole.value = 1; mirror.take(P.scene, cam, P.hide, P.air); P.whole.value = 0; }; // (whole: in the water's picture there are no edges to be softened: a fir is there or it is not)
  const gone = P.dispose; P.dispose = () => { if (mirror) mirror.dispose(); gone(); }; P.mirror = () => mirror; P.leave(); return P;
}
