// The violet vale's crystals to walk into (cave.js grottoGems): every one just as it is drawn, leaning as it leans, looked at once
// from straight above and kept as two sheets of heights (stand.js): those that stand on the floor, and the tips of those that hang.
import * as THREE from 'three';
import { SHEETS, bakeSheet } from './stand.js';
import { clusterShape } from './crystals.js';
import { grottoGems } from './cave.js';
import { GROTTO, GROTTO_MID } from './vale.js';

const LEAST = 1.35; // m: however low one is it is a wall, and no step up (physics.js walls)
/** how a cluster is turned (valeView.js draws it so) */
const AX = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), Y = new THREE.Quaternion();
export const gemTurn = (q, out) => out.setFromAxisAngle(AX.set(Math.cos(q.way), 0, -Math.sin(q.way)), (q.hang ? Math.PI : 0) + q.lean).multiply(Y.setFromAxisAngle(UP, q.yaw));

/** hang: those from the roof. Their corners in the world, about the middle of the cave and its floor */
function corners(hang) {
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), p = new THREE.Vector3(), out = [], shape = [];
  for (const q of grottoGems()) {
    if (!!q.hang !== hang) continue; const g = shape[q.v] || (shape[q.v] = clusterShape(q.v, 1)), a = g.attributes.position, ix = g.index;
    M.compose(p.set(q.x - GROTTO_MID.x, q.y - GROTTO.y, q.z - GROTTO_MID.z), gemTurn(q, Q), new THREE.Vector3(q.s, q.s, q.s));
    for (let i = 0, n = ix ? ix.count : a.count; i < n; i++) { p.fromBufferAttribute(a, ix ? ix.getX(i) : i).applyMatrix4(M); out.push(p.x, p.y, p.z); }
  }
  return new Float32Array(out);
}
/** a hand's breadth wider all round, so that no shoulder goes into them */
function widen(s, key, pick, none) { const a = s[key], b = a.slice(); for (let j = 1; j < s.nz - 1; j++) for (let i = 1; i < s.nx - 1; i++) { const k = j * s.nx + i; let m = a[k]; for (const d of [-1, 1, -s.nx, s.nx]) if (a[k + d] !== none) m = m === none ? a[k + d] : pick(m, a[k + d]); b[k] = m; } s[key] = b; }
/** v: 0 the standing ones, 1 the hanging */
export function gemSheet(v) {
  if (SHEETS.gems && SHEETS.gems[v]) return; SHEETS.gems = SHEETS.gems || []; const s = bakeSheet(corners(v === 1), null, 250, v === 1, -1), NONE = -1e4;
  if (v === 0) { for (let k = 0; k < s.top.length; k++) if (s.top[k] !== NONE) s.top[k] = s.top[k] < 0.12 ? NONE : Math.max(LEAST, s.top[k]); widen(s, 'top', Math.max, NONE); }
  else { for (let k = 0; k < s.top.length; k++) if (s.top[k] === NONE) s.under[k] = NONE; widen(s, 'under', Math.min, NONE); for (let k = 0; k < s.top.length; k++) s.top[k] = s.under[k] === NONE ? NONE : 30; } // (up to the roof, all of it rock)
  SHEETS.gems[v] = s;
}
