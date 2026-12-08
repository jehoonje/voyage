// Small pooled effects: wood chips, smoke and steam puffs, and a sparkle for a lucky find.
import * as THREE from 'three';

export function createFx(scene) {
  const chipGeo = new THREE.BoxGeometry(0.12, 0.05, 0.08);
  const chipMat = new THREE.MeshLambertMaterial({ color: 0xc8955a });
  const chips = Array.from({ length: 28 }, () => {
    const m = new THREE.Mesh(chipGeo, chipMat);
    m.visible = false;
    scene.add(m);
    return { m, life: 0, vx: 0, vy: 0, vz: 0, floor: 0 };
  });

  const dropMat = new THREE.MeshBasicMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.85 });
  const dropGeo = new THREE.IcosahedronGeometry(0.07, 0);
  const drops = Array.from({ length: 20 }, () => {
    const m = new THREE.Mesh(dropGeo, dropMat);
    m.visible = false;
    scene.add(m);
    return { m, life: 0, vx: 0, vy: 0, vz: 0, floor: 0 };
  });

  const puffGeo = new THREE.IcosahedronGeometry(0.3, 0);
  const puffs = Array.from({ length: 24 }, () => {
    const mat = new THREE.MeshLambertMaterial({ color: 0x9a9690, transparent: true, opacity: 0, depthWrite: false });
    const m = new THREE.Mesh(puffGeo, mat);
    m.visible = false;
    scene.add(m);
    return { m, life: 0, max: 1, delay: 0, vx: 0, vz: 0 };
  });

  const sparkGeo = new THREE.TetrahedronGeometry(0.055, 0);
  const sparks = Array.from({ length: 32 }, () => {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    const m = new THREE.Mesh(sparkGeo, mat);
    m.visible = false;
    scene.add(m);
    return { m, life: 0, max: 1, vx: 0, vy: 0, vz: 0, spin: 0 };
  });

  return {
    chips(x, y, z, n = 7, floor = y - 1) {
      let k = 0;
      for (const c of chips) {
        if (c.life > 0) continue;
        const a = Math.random() * 6.283, s = 1.5 + Math.random() * 2;
        Object.assign(c, { life: 0.9, vx: Math.cos(a) * s, vy: 2 + Math.random() * 2.5, vz: Math.sin(a) * s, floor });
        c.m.position.set(x, y, z);
        c.m.visible = true;
        if (++k >= n) break;
      }
    },
    splash(x, y, z, n = 10) {
      let k = 0;
      for (const c of drops) {
        if (c.life > 0) continue;
        const a = Math.random() * 6.283, s = 1 + Math.random() * 2;
        Object.assign(c, { life: 0.8, vx: Math.cos(a) * s, vy: 3 + Math.random() * 3, vz: Math.sin(a) * s, floor: y - 0.1 });
        c.m.position.set(x, y, z);
        c.m.visible = true;
        if (++k >= n) break;
      }
    },
    /** color: pale grey for woodsmoke, near-white for steam */
    smoke(x, y, z, n = 8, color = 0x9a9690) {
      let k = 0;
      for (const p of puffs) {
        if (p.life > 0 || p.delay > 0) continue;
        Object.assign(p, { delay: k * 0.18, life: 0, max: 3 + Math.random() * 1.5, vx: (Math.random() - 0.5) * 0.3, vz: (Math.random() - 0.5) * 0.3 });
        p.m.material.color.setHex(color);
        p.m.position.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4);
        if (++k >= n) break;
      }
    },
    steam(x, y, z, n = 6) { this.smoke(x, y, z, n, 0xe8eef0); },
    /** a little burst of light for something worth finding */
    sparkle(x, y, z, n = 6, color = 0xffe6a0) {
      let k = 0;
      for (const s of sparks) {
        if (s.life > 0) continue;
        const a = Math.random() * 6.283, v = 0.5 + Math.random() * 1.1;
        Object.assign(s, { life: 0.7 + Math.random() * 0.5, max: 1.2, vx: Math.cos(a) * v, vy: 1.2 + Math.random() * 1.6, vz: Math.sin(a) * v, spin: 3 + Math.random() * 6 });
        s.m.material.color.setHex(color);
        s.m.position.set(x, y, z);
        s.m.scale.setScalar(0.6 + Math.random() * 0.8);
        s.m.visible = true;
        if (++k >= n) break;
      }
    },
    /** eye: the camera's position — a puff right in front of it (the buggy's driver's seat) thins away */
    update(dt, eye = null) {
      for (const c of [...chips, ...drops]) {
        if (c.life <= 0) continue;
        c.life -= dt;
        c.vy -= 14 * dt;
        const p = c.m.position;
        p.x += c.vx * dt; p.y = Math.max(c.floor, p.y + c.vy * dt); p.z += c.vz * dt;
        c.m.rotation.x += dt * 9; c.m.rotation.z += dt * 7;
        if (c.life <= 0) c.m.visible = false;
      }
      for (const s of sparks) {
        if (s.life <= 0) continue;
        s.life -= dt;
        s.vy -= 2.6 * dt;
        const q = s.m.position;
        q.x += s.vx * dt; q.y += s.vy * dt; q.z += s.vz * dt;
        s.m.rotation.x += dt * s.spin; s.m.rotation.y += dt * s.spin * 0.7;
        s.m.material.opacity = Math.max(0, s.life / s.max);
        if (s.life <= 0) s.m.visible = false;
      }
      for (const p of puffs) {
        if (p.delay > 0) {
          p.delay -= dt;
          if (p.delay <= 0) { p.life = p.max; p.m.visible = true; }
          continue;
        }
        if (p.life <= 0) continue;
        p.life -= dt;
        const age = 1 - p.life / p.max;
        p.m.position.x += p.vx * dt; p.m.position.z += p.vz * dt; p.m.position.y += (0.9 - age * 0.4) * dt;
        p.m.scale.setScalar(0.6 + age * 2.2);
        let k = 1;
        if (eye) { const d = p.m.position.distanceTo(eye) - 0.3 * p.m.scale.x; k = d <= 0.5 ? 0 : d >= 2.2 ? 1 : (d - 0.5) / 1.7; }
        p.m.material.opacity = 0.55 * Math.sin(Math.PI * Math.min(1, age * 1.4 + 0.05)) * (1 - age) * k;
        if (p.life <= 0) p.m.visible = false;
      }
    },
  };
}
