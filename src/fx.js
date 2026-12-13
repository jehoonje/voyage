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

  /* the flash jump's burst: what a hard kick against the air would leave — a soft vapour ring snapping open under
     your feet, a second fainter one after it, a quick pale flash where the foot pushed, and puffs of vapour blown out
     and down that swell and thin away. Soft textures drawn once on a canvas;
     no light is added (a new light would make every material recompile). */
  const canvasTex = (size, draw) => {
    if (typeof document === 'undefined' || !document.createElement) return null; // (headless tests: plain shapes)
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext && c.getContext('2d');
    if (!g) return null;
    draw(g, size);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  // the ring: clear in the middle, a soft bright band near the rim, feathered both ways
  const ringTex = canvasTex(128, (g, n) => {
    const r = n / 2, grd = g.createRadialGradient(r, r, 0, r, r, r);
    grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.04)');
    grd.addColorStop(0.74, 'rgba(255,255,255,0.55)'); grd.addColorStop(0.84, 'rgba(255,255,255,0.9)');
    grd.addColorStop(0.93, 'rgba(255,255,255,0.3)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, n, n);
  });
  // a puff of vapour: a soft, uneven cloud (a few overlapping blobs, so no two angles look like a perfect disc)
  const puffTex = canvasTex(64, (g, n) => {
    const blob = (x, y, rad, a) => {
      const grd = g.createRadialGradient(x, y, 0, x, y, rad);
      grd.addColorStop(0, `rgba(255,255,255,${a})`); grd.addColorStop(0.55, `rgba(255,255,255,${a * 0.45})`); grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    };
    blob(n * 0.5, n * 0.5, n * 0.46, 0.75);
    for (const [x, y, rr, a] of [[0.36, 0.42, 0.24, 0.5], [0.62, 0.38, 0.22, 0.45], [0.58, 0.64, 0.26, 0.45], [0.38, 0.62, 0.2, 0.4]]) blob(n * x, n * y, n * rr, a);
  });
  // the flash where the foot pushed: a small hot centre in a wide soft glow
  const glowTex = canvasTex(64, (g, n) => {
    const r = n / 2, grd = g.createRadialGradient(r, r, 0, r, r, r);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.18, 'rgba(235,246,255,0.75)');
    grd.addColorStop(0.5, 'rgba(200,228,255,0.18)'); grd.addColorStop(1, 'rgba(200,228,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, n, n);
  });
  const ringGeo = new THREE.PlaneGeometry(1, 1);
  ringGeo.rotateX(-Math.PI / 2);
  const rings = Array.from({ length: 4 }, () => {
    const mat = ringTex
      ? new THREE.MeshBasicMaterial({ map: ringTex, color: 0xf4f9fc, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: true })
      : new THREE.MeshBasicMaterial({ color: 0xf4f9fc, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(ringTex ? ringGeo : new THREE.RingGeometry(0.4, 0.5, 24).rotateX(-Math.PI / 2), mat);
    m.visible = false; m.renderOrder = 2;
    scene.add(m);
    return { m, life: 0, max: 0.34, delay: 0, from: 0.5, to: 2.4, peak: 0.7 };
  });
  const sprite = (tex, color, blending = THREE.NormalBlending) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity: 0, depthWrite: false, blending, fog: true }));
    s.visible = false; s.renderOrder = 3;
    scene.add(s);
    return s;
  };
  const vapour = Array.from({ length: 28 }, () => ({ m: sprite(puffTex, 0xf1f5f8), life: 0, max: 0.5, vx: 0, vy: 0, vz: 0, s0: 0.3, s1: 1.2, a: 0.5, spin: 0 }));
  const glows = Array.from({ length: 2 }, () => ({ m: sprite(glowTex, 0xeef7ff, THREE.AdditiveBlending), life: 0, max: 0.12 }));
  const ease = (t) => 1 - (1 - t) ** 3;
  function puff(x, y, z, vx, vy, vz, max, s0, s1, a) {
    const p = vapour.find((q) => q.life <= 0);
    if (!p) return;
    Object.assign(p, { life: max, max, vx, vy, vz, s0, s1, a, spin: (Math.random() - 0.5) * 2.5 });
    p.m.material.color.setHex(0xf1f5f8);
    p.m.position.set(x, y, z); p.m.scale.setScalar(s0); p.m.material.rotation = Math.random() * 6.283; p.m.material.opacity = 0; p.m.visible = true;
  }

  return {
    /** the flash jump: a burst of vapour under your feet as you kick off the air (dx, dz: the way you go) */
    flash(x, y, z, dx = 0, dz = 1) {
      const l = Math.hypot(dx, dz) || 1, fx = dx / l, fz = dz / l;
      // two rings: the first snaps wide, a fainter one follows a beat later
      for (const [delay, to, peak, max] of [[0, 2.6, 0.8, 0.34], [0.05, 1.7, 0.42, 0.3]]) {
        const r = rings.find((q) => q.life <= 0 && q.delay <= 0) || rings[0];
        Object.assign(r, { life: 0, delay: delay || 1e-4, max, from: 0.45, to, peak });
        r.m.material.color.setHex(0xf4f9fc);
        r.m.position.set(x, y - 0.02, z);
      }
      // the flash where the foot pushed
      const g = glows.find((q) => q.life <= 0) || glows[0];
      g.life = g.max; g.m.position.set(x, y + 0.1, z); g.m.scale.setScalar(1.3); g.m.visible = true;
      // vapour blown out round your feet and down, heavier behind you (the kick pushes the air back)
      const n = 14;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + Math.random() * 0.4, cx = Math.cos(a), cz = Math.sin(a);
        const back = Math.max(0, -(cx * fx + cz * fz)); // 1 straight behind
        const sp = 2.2 + Math.random() * 1.6 + back * 1.6;
        puff(x + cx * 0.25, y + 0.05 + Math.random() * 0.15, z + cz * 0.25, cx * sp, -1.2 - Math.random() * 1.2, cz * sp,
          0.42 + Math.random() * 0.25, 0.28 + Math.random() * 0.12, 0.9 + Math.random() * 0.5 + back * 0.3, 0.42 + back * 0.15);
      }
    },
    /** a hard landing: a low ring of dust kicked out round your feet, and dust rolling out along the ground */
    dust(x, y, z) {
      const r = rings.find((q) => q.life <= 0 && q.delay <= 0) || rings[0];
      Object.assign(r, { life: 0, delay: 1e-4, max: 0.6, from: 0.6, to: 3.8, peak: 0.7 });
      r.m.material.color.setHex(0xb9ab92); r.m.position.set(x, y + 0.05, z);
      const n = 18;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + Math.random() * 0.4, sp = 2.6 + Math.random() * 2.4;
        puff(x + Math.cos(a) * 0.3, y + 0.15 + Math.random() * 0.2, z + Math.sin(a) * 0.3, Math.cos(a) * sp, 0.4 + Math.random() * 0.6, Math.sin(a) * sp,
          0.9 + Math.random() * 0.5, 0.5, 1.9 + Math.random() * 0.8, 0.7);
      }
      for (const p of vapour) if (p.life > 0 && p.max >= 0.8) p.m.material.color.setHex(0xa89a82); // (the vapour sprites, in dust's colour)
    },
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
      for (const r of rings) {
        if (r.delay > 0) { r.delay -= dt; if (r.delay <= 0) { r.life = r.max; r.m.visible = true; } else continue; }
        if (r.life <= 0) continue;
        r.life -= dt;
        const age = 1 - Math.max(0, r.life) / r.max;
        r.m.scale.setScalar(r.from + (r.to - r.from) * ease(age)); // snaps open, then slows as the air gives
        r.m.material.opacity = r.peak * Math.min(1, age * 8) * (1 - age) ** 1.6;
        if (r.life <= 0) r.m.visible = false;
      }
      for (const q of glows) {
        if (q.life <= 0) continue;
        q.life -= dt;
        const k = Math.max(0, q.life) / q.max;
        q.m.material.opacity = 0.85 * k * k; q.m.scale.setScalar(0.5 + 0.8 * k);
        if (q.life <= 0) q.m.visible = false;
      }
      const drag = Math.exp(-5 * dt);
      for (const p of vapour) {
        if (p.life <= 0) continue;
        p.life -= dt;
        const age = 1 - Math.max(0, p.life) / p.max;
        p.vx *= drag; p.vz *= drag; p.vy = p.vy * drag + 0.6 * dt; // slowed by the air, the last of it rising a little
        const q = p.m.position;
        q.x += p.vx * dt; q.y += p.vy * dt; q.z += p.vz * dt;
        p.m.scale.setScalar(p.s0 + (p.s1 - p.s0) * ease(age));
        p.m.material.rotation += p.spin * dt;
        p.m.material.opacity = p.a * Math.min(1, age * 10) * (1 - age) ** 1.4;
        if (p.life <= 0) p.m.visible = false;
      }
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
