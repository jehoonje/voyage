// The sea maps worked out off the main thread (seaMap.js), so walking along a coast never stalls a frame.
import { coarseJob, fineJob, runJob } from './seaMap.js';

self.onmessage = (ev) => {
  const m = ev.data;
  if (m.kind === 'coarse') {
    const r = runJob(coarseJob(m.x0, m.z0, m.span, m.n));
    self.postMessage({ kind: 'coarse', id: m.id, x0: m.x0, z0: m.z0, ...r }, [r.open.buffer, r.shore.buffer, r.depth.buffer]);
  } else if (m.kind === 'fine') {
    const r = runJob(fineJob(m.x0, m.z0, m.span, m.n, m.c));
    self.postMessage({ kind: 'fine', id: m.id, x0: m.x0, z0: m.z0, depth: r.depth, tau: r.tau, wave: r.wave }, [r.depth.buffer, r.tau.buffer, r.wave.buffer]);
  }
};
