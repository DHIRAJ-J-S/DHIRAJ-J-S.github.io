/* Flight Log · the quadcopter, modelled in code. Loosely the team's real airframe: carbon plates on
   standoffs, flight controller and companion computer in the stack, 4S pack on top, gimbal camera and a
   lidar under the nose, GPS on a mast. Propellers are lofted aerofoils, not flat paddles. */
(function () {
  'use strict';
  const FL = window.FL = window.FL || {};
  const PI = Math.PI;

  // one blade: aerofoil sections along the span, widest a third of the way out, twisted more at the root
  function bladeGeo(T, len, dir) {
    const K = 12, MN = 10, pos = [], idx = [];
    for (let k = 0; k <= K; k++) {
      const t = k / K, r = 0.12 + t * (len - 0.12);
      const chord = (0.15 + 0.3 * Math.sin(Math.min(1, t * 1.3) * PI * 0.6)) * (1 - 0.6 * t * t * t);
      const tw = (0.62 - 0.45 * t) * dir, thick = 0.034 * (1 - 0.6 * t), ct = Math.cos(tw), st = Math.sin(tw);
      for (let m = 0; m < MN; m++) {
        const a = m / MN * 2 * PI, cz = Math.cos(a) * chord * 0.5, cy = Math.sin(a) * thick * (0.65 + 0.35 * Math.cos(a));
        pos.push(r, cy * ct + cz * st, cz * ct - cy * st);
      }
    }
    for (let k = 0; k < K; k++) for (let m = 0; m < MN; m++) {
      const a = k * MN + m, b = k * MN + (m + 1) % MN, c = (k + 1) * MN + m, e = (k + 1) * MN + (m + 1) % MN;
      idx.push(a, c, b, b, c, e);
    }
    const tip = pos.length / 3; pos.push(len + 0.02, 0, 0);
    for (let m = 0; m < MN; m++) idx.push(K * MN + m, tip, K * MN + (m + 1) % MN);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  FL.buildDrone = function () {
    const T = FL.T, M = FL.mats, K = FL.kit, b = new K.Batch();
    const propMat = K.std(0x1b1a18, { roughness: 0.32, metalness: 0.25, side: T.DoubleSide });
    const discMat = new T.MeshBasicMaterial({ map: FL.tex.propBlur(), transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide });

    // ---- frame: two carbon plates on anodised standoffs
    const plate = [[-0.5, -1.3], [0.5, -1.3], [0.82, -0.85], [0.82, 0.85], [0.5, 1.3], [-0.5, 1.3], [-0.82, 0.85], [-0.82, -0.85]];
    b.ext(M.carbon, plate, 0.07, 0, -0.14, 0, { rx: -PI / 2, bevel: 0.012 });
    b.ext(M.carbon, plate.map((p) => [p[0] * 0.86, p[1] * 0.84]), 0.06, 0, 0.2, 0, { rx: -PI / 2, bevel: 0.012 });
    [[-0.62, -0.95], [0.62, -0.95], [-0.68, 0], [0.68, 0], [-0.62, 0.95], [0.62, 0.95]].forEach((p) => {
      b.cyl(M.signal, 0.045, 0.045, 0.3, p[0], 0.03, p[1], { seg: 8 }).cyl(M.alu, 0.04, 0.04, 0.03, p[0], 0.245, p[1], { seg: 6 });
    });
    // ---- the stack: ESC board, flight controller, power leads
    b.box(M.pcb, 0.64, 0.04, 0.64, 0, -0.08, 0.1, { r: 0 }).box(M.ink, 0.56, 0.15, 0.56, 0, 0.02, 0.1).box(M.signal, 0.3, 0.02, 0.3, 0, 0.1, 0.1, { r: 0 });
    b.box(M.dark, 0.3, 0.1, 0.2, 0, 0, 0.62).cyl(M.alu, 0.07, 0.07, 0.22, 0.3, 0, 0.6, { rz: PI / 2, seg: 12 });
    // ---- companion computer (the Pi) on the top plate, with heat sink and ports
    b.box(M.pcb, 0.6, 0.035, 0.86, 0, 0.25, -0.02, { r: 0 }).box(M.dark, 0.22, 0.05, 0.22, 0.05, 0.29, -0.12, { r: 0 })
      .box(M.alu, 0.17, 0.13, 0.2, -0.18, 0.33, 0.3).box(M.alu, 0.17, 0.13, 0.2, 0.04, 0.33, 0.3).box(M.alu, 0.13, 0.1, 0.16, 0.22, 0.31, 0.32);
    for (let i = 0; i < 5; i++) b.box(M.alu, 0.2, 0.09, 0.022, 0.05, 0.345, -0.2 + i * 0.045, { r: 0 });
    // ---- canopy over the nose
    b.sph(M.white, 1, 0, 0.24, -0.66, { sx: 0.58, sy: 0.33, sz: 0.66, ws: 40 });
    b.tor(M.signal, 1, 0.045, 0, 0.26, -0.66, { rx: PI / 2, sx: 0.6, sy: 0.68, ts: 8, rs: 48 });
    // ---- 4S battery, strapped down, with its XT60 and leads
    b.box(M.ink, 0.8, 0.36, 1.2, 0, 0.47, 0.72, { r: 0.06 });
    b.plane(K.sign('4S 5200mAh\n16.8 V  IK-404', { w: 512, h: 256, bg: '#ff4a1c', fg: '#15140f', mono: true }), 0.62, 0.34, 0, 0.652, 0.72, { rx: -PI / 2 });
    b.box(M.rubber, 0.86, 0.38, 0.15, 0, 0.47, 0.42, { r: 0.02 }).box(M.rubber, 0.86, 0.38, 0.15, 0, 0.47, 1.02, { r: 0.02 });
    b.box(M.yellow, 0.2, 0.12, 0.16, 0.2, 0.42, 1.38);
    b.tube(M.red, [[0.25, 0.42, 1.4], [0.3, 0.2, 1.46], [0.18, 0, 1.15]], 0.028).tube(M.matte, [[0.15, 0.42, 1.4], [0.1, 0.2, 1.46], [0.06, 0, 1.15]], 0.028);
    // ---- GPS puck on a mast, telemetry whips
    b.cyl(M.carbon, 0.03, 0.03, 0.8, 0, 1.04, 1.05, { seg: 8 }).cyl(M.white, 0.26, 0.26, 0.08, 0, 1.46, 1.05).cone(M.signal, 0.07, 0.16, 0, 1.51, 0.92, { rx: -PI / 2, seg: 3 });
    for (let s = -1; s <= 1; s += 2) b.cyl(M.rubber, 0.022, 0.022, 0.8, s * 0.56, 0.42, 1.52, { rx: -0.55, rz: -s * 0.35, seg: 6 }).sph(M.rubber, 0.04, s * 0.7, 0.76, 1.73);
    // ---- lidar under the nose, front lights
    b.box(M.dark, 0.34, 0.14, 0.22, 0, -0.25, -0.58).cyl(M.glass, 0.045, 0.045, 0.03, -0.08, -0.33, -0.58, { seg: 10 }).cyl(M.glass, 0.045, 0.045, 0.03, 0.08, -0.33, -0.58, { seg: 10 });
    b.sph(M.glowWhite, 0.065, -0.4, -0.02, -1.22).sph(M.glowWhite, 0.065, 0.4, -0.02, -1.22);
    // ---- gimbal mount (the camera itself is a separate part so it can tilt)
    b.box(M.carbon, 0.5, 0.05, 0.4, 0, -0.2, -1.05, { r: 0.01 }).cyl(M.dark, 0.1, 0.1, 0.12, 0, -0.27, -1.1)
      .box(M.dark, 0.78, 0.07, 0.1, 0, -0.34, -1.1, { r: 0.02 }).box(M.dark, 0.07, 0.34, 0.1, -0.37, -0.48, -1.1, { r: 0.02 }).box(M.dark, 0.07, 0.34, 0.1, 0.37, -0.48, -1.1, { r: 0.02 });

    // ---- arms and motors. Order matters: front-left, rear-left, front-right, rear-right (the mixer uses it)
    const ARM = [[-1.7, -1.7], [-1.7, 1.7], [1.7, -1.7], [1.7, 1.7]], L = Math.hypot(1.7, 1.7);
    ARM.forEach((a) => {
      b.push(0, 0.04, 0, Math.atan2(-a[1], a[0]));                         // local +X now points along the arm
      b.cyl(M.carbon, 0.11, 0.085, L - 0.75, 0.6 + (L - 0.75) / 2, 0, 0, { rz: PI / 2, seg: 20 });
      b.box(M.carbon, 0.62, 0.05, 0.62, L, 0.02, 0, { r: 0.02 });
      b.box(M.ink, 0.5, 0.07, 0.2, L * 0.55, 0.115, 0, { r: 0.02 }).cyl(M.alu, 0.05, 0.05, 0.13, L * 0.55 + 0.12, 0.17, 0, { seg: 10 });   // ESC and its capacitor
      b.cyl(M.dark, 0.3, 0.33, 0.1, L, 0.1, 0).tor(M.copper, 0.2, 0.06, L, 0.19, 0, { rx: PI / 2, ts: 8, rs: 24 })
        .cyl(M.alu, 0.31, 0.31, 0.2, L, 0.33, 0, { open: true }).cyl(M.alu, 0.2, 0.31, 0.06, L, 0.46, 0)
        .cyl(a[1] < 0 ? M.signal : M.white, 0.316, 0.316, 0.04, L, 0.26, 0).cyl(M.steel, 0.04, 0.04, 0.24, L, 0.56, 0, { seg: 10 });
      b.sph(a[0] < 0 ? M.glowRed : M.glowGreen, 0.07, L, -0.06, 0);       // navigation lights: red to port, green to starboard
      b.pop();
    });
    // ---- landing gear: bowed carbon legs down to two skids with foam grips
    for (let s = -1; s <= 1; s += 2) {
      b.cyl(M.carbon, 0.055, 0.055, 2.5, s * 0.95, -0.845, 0, { rx: PI / 2, seg: 12 });
      b.cyl(M.rubber, 0.08, 0.08, 0.6, s * 0.95, -0.845, -0.62, { rx: PI / 2, seg: 12 }).cyl(M.rubber, 0.08, 0.08, 0.6, s * 0.95, -0.845, 0.62, { rx: PI / 2, seg: 12 });
      b.sph(M.rubber, 0.07, s * 0.95, -0.845, -1.25).sph(M.rubber, 0.07, s * 0.95, -0.845, 1.25);
      for (let f = -1; f <= 1; f += 2) b.tube(M.carbon, [[s * 0.55, -0.12, f * 0.55], [s * 0.72, -0.46, f * 0.62], [s * 0.95, -0.82, f * 0.68]], 0.05, { seg: 10 });
    }
    const g = b.build();

    // ---- camera on the gimbal
    const gb = new K.Batch();
    gb.box(M.ink, 0.56, 0.4, 0.44, 0, 0, 0, { r: 0.08 }).cyl(M.dark, 0.17, 0.19, 0.2, 0, 0, -0.3, { rx: PI / 2 })
      .cyl(M.signal, 0.2, 0.2, 0.04, 0, 0, -0.22, { rx: PI / 2 }).sph(M.glass, 0.15, 0, 0, -0.37, { sz: 0.5 })
      .cyl(M.dark, 0.08, 0.08, 0.1, -0.31, 0, 0, { rz: PI / 2 }).cyl(M.dark, 0.08, 0.08, 0.1, 0.31, 0, 0, { rz: PI / 2 });
    const gimbal = gb.build(); gimbal.position.set(0, -0.5, -1.1); g.add(gimbal);

    // ---- tail light (blinks) and propellers
    const led = new T.Mesh(new T.BoxGeometry(0.5, 0.06, 0.05), M.glowRed); led.position.set(0, 0.04, 1.32); g.add(led);
    const props = [];
    ARM.forEach((a, i) => {
      const dir = (i === 0 || i === 3) ? 1 : -1, pg = new T.Group(), pb = new K.Batch();
      for (let k = 0; k < 3; k++) pb.add(bladeGeo(T, 1.16, dir), propMat, 0, 0, 0, { ry: k * 2 * PI / 3 });
      const blades = pb.build(); pg.add(blades);
      const hb = new K.Batch(); hb.cyl(M.signal, 0.1, 0.14, 0.12, 0, 0, 0, { seg: 14 }).cone(M.alu, 0.08, 0.1, 0, 0.11, 0, { seg: 12 }); pg.add(hb.build());
      const disc = new T.Mesh(new T.CircleGeometry(1.2, 48), discMat); disc.rotation.x = -PI / 2; disc.position.y = 0.02; pg.add(disc);
      pg.position.set(a[0], 0.72, a[1]); pg.userData.dir = dir;
      g.add(pg); props.push({ g: pg, blades: blades, disc: disc, dir: dir });
    });
    return { g: g, props: props, led: led, gimbal: gimbal, discMat: discMat };
  };
})();
