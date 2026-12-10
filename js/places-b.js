/* Flight Log · the places, part two: Trophy Ridge, Academy, Comms Tower, the 404 islet,
   plus the maze car and two pieces of scenery (lighthouse, wind turbine). Same conventions as part one. */
(function () {
  'use strict';
  const FL = window.FL = window.FL || {};
  const PI = Math.PI, P = FL.places, arc = FL.shape.arc, cone = FL.shape.cone;

  // ------------------------------------------------------------------ the maze car: a line follower
  // PCB chassis, two geared motors with encoders, ball caster, sixteen reflectance sensors across the nose.
  FL.buildBot = function () {
    const M = FL.mats, b = new FL.kit.Batch();
    b.ext(M.pcb, [[-0.62, -0.95], [0.62, -0.95], [0.7, -0.4], [0.7, 0.75], [0.45, 0.95], [-0.45, 0.95], [-0.7, 0.75], [-0.7, -0.4]], 0.05, 0, 0.32, 0, { rx: -PI / 2 });
    for (let s = -1; s <= 1; s += 2) {
      b.cyl(M.rubber, 0.36, 0.36, 0.22, s * 0.82, 0.36, 0.45, { rz: PI / 2, seg: 24 }).cyl(M.white, 0.22, 0.22, 0.24, s * 0.82, 0.36, 0.45, { rz: PI / 2, seg: 16 });
      b.box(M.alu, 0.5, 0.2, 0.2, s * 0.42, 0.42, 0.45, { r: 0.02 }).box(M.yellow, 0.2, 0.24, 0.24, s * 0.62, 0.42, 0.45, { r: 0.02 });
      b.cyl(M.dark, 0.14, 0.14, 0.03, s * 0.3, 0.42, 0.62, { rz: PI / 2, seg: 12 });
      b.box(M.ink, 0.1, 0.1, 0.24, s * 0.4, 0.29, -0.9, { r: 0 });
    }
    b.sph(M.steel, 0.1, 0, 0.1, -0.6).cyl(M.dark, 0.12, 0.12, 0.14, 0, 0.22, -0.6, { seg: 10 });
    b.box(M.ink, 1.7, 0.05, 0.22, 0, 0.26, -1.02, { r: 0 });
    for (let i = 0; i < 16; i++) b.box(M.dark, 0.06, 0.05, 0.1, -0.795 + i * 0.106, 0.215, -1.02, { r: 0 });
    b.box(M.ink, 0.5, 0.05, 0.9, 0, 0.4, -0.2, { r: 0 }).box(M.dark, 0.26, 0.05, 0.26, 0, 0.44, -0.3, { r: 0 }).box(M.alu, 0.2, 0.08, 0.16, 0, 0.44, 0.2, { r: 0 });
    b.box(M.signal, 0.9, 0.3, 0.5, 0, 0.56, 0.72, { r: 0.05 }).box(M.rubber, 0.96, 0.32, 0.12, 0, 0.56, 0.72, { r: 0.01 });
    b.sph(M.glowWhite, 0.05, -0.5, 0.36, -0.93).sph(M.glowWhite, 0.05, 0.5, 0.36, -0.93).sph(M.glowRed, 0.05, 0, 0.5, 1.0);
    return b.build();
  };

  // ------------------------------------------------------------------ Trophy Ridge (Achievements)
  P.achievements = function (b, L) {
    const M = FL.mats, K = FL.kit;
    b.cyl(M.stone, 9.6, 10.1, 0.5, 0, 0.25, 0, { seg: 64 }).cyl(M.stone, 6.6, 6.8, 0.4, 0, 0.7, 0, { seg: 64 });
    const hs = [2.2, 3.4, 1.5], nm = ['2', '1', '3'];
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 3.1;
      b.box(M.stone, 3, hs[i], 3, x, 0.9 + hs[i] / 2, -0.6, { r: 0.08 }).box(M.ink, 3.1, 0.14, 3.1, x, 0.97 + hs[i], -0.6, { r: 0.02 })
        .plane(K.sign(nm[i], { w: 128, h: 128, bg: '#e2dccf', fg: '#25231e' }), 1.3, 1.3, x, 0.9 + hs[i] * 0.5, 0.91);
    }
    const cb = new K.Batch();                             // the cup turns slowly above the top step
    cb.lathe(M.goldD, [[0, 0], [1.0, 0], [1.05, 0.14], [0.5, 0.32], [0.28, 0.62], [0.26, 1.3], [0.46, 1.5], [1.2, 2.3], [1.55, 3.4], [1.62, 3.95], [1.5, 3.95], [1.42, 3.4], [1.06, 2.46], [0.3, 1.78], [0, 1.72]], 0, 0, 0, { seg: 64 });
    cb.tor(M.gold, 0.62, 0.09, 1.72, 3.0, 0, { arc: PI, rz: -PI / 2 }).tor(M.gold, 0.62, 0.09, -1.72, 3.0, 0, { arc: PI, rz: PI / 2 }).box(M.ink, 1.7, 0.5, 1.7, 0, -0.25, 0);
    const cup = L.sub(cb, 0, 5.1, -0.6);
    const fm = [M.signal, M.ink, K.sign('TOP 7', { w: 256, h: 160, bg: '#efe7d6', fg: '#ff4a1c' }), M.signal, M.ink, K.sign('404', { w: 256, h: 160, bg: '#25231e', fg: '#ff4a1c' })];
    for (let k = 0; k < 6; k++) {                         // flags round the back
      const a = PI + 0.35 + k * (PI - 0.7) / 5, x = Math.cos(a) * 8.7, z = Math.sin(a) * 8.7;
      b.cyl(M.alu, 0.07, 0.1, 8.4, x, 4.7, z).sph(M.gold, 0.16, x, 8.95, z);
      const fl = K.cloth(2.6, 1.6, fm[k], 0.32); fl.position.set(x, 7.9, z); fl.rotation.y = -0.4; L.g.add(fl);
    }
    ['SAE ADDC\nTOP 7', 'AEROTHON 2026\nPHASE 1', 'ARISS\nSSTV AWARD', 'YOUNG\nSCIENTIST'].forEach((txt, i) => {
      const x = [-6.6, -4.0, 4.0, 6.6][i];
      b.box(M.stone, 2.3, 1.9, 0.5, x, 1.45, 6.2, { r: 0.05 }).plane(K.sign(txt, { w: 384, h: 256, bg: '#25231e', fg: '#efe7d6', border: 6 }), 2, 1.4, x, 1.5, 6.46);
    });
    [-2.2, 0, 2.2].forEach((x, i) => b.cyl(M.ink, 0.5, 0.6, 1.2, x, 1.5, 4.2).box(M.signal, 0.24, 0.5, 0.04, x, 2.4, 4.2, { r: 0 }).cyl([M.alu, M.gold, M.copper][i], 0.42, 0.42, 0.08, x, 2.75, 4.2, { rx: PI / 2 }));
    [[-5, 7], [5, 7], [-8, 2], [8, 2]].forEach((q) => b.cyl(M.dark, 0.25, 0.2, 0.4, q[0], 0.7, q[1]).sph(M.glowWarm, 0.16, q[0], 0.92, q[1]));
    b.cyl(M.alu, 0.09, 0.11, 5.2, -4.5, 3.1, 8.2).cyl(M.alu, 0.09, 0.11, 5.2, 4.5, 3.1, 8.2).board('TROPHY RIDGE', 0, 5.3, 8.2, 8.6, 0.66, 0, { w: 1024, h: 88 });
    L.anim((t) => { cup.rotation.y = t * 0.8; cup.position.y = 5.1 + Math.sin(t * 2) * 0.25; });
    for (let i = 0; i < 3; i++) L.col.push({ s: 'box', a: 1.5, b: hs[i] / 2 + 0.1, c: 1.5, p: [(i - 1) * 3.1, 0.9 + hs[i] / 2, -0.6] });
    L.col.push({ s: 'cyl', a: 0.45, b: 9.8, p: [0, 0.45, 0] });
    L.top = 9.5; L.r = 11;
  };

  // ------------------------------------------------------------------ Academy (Certifications)
  P.certs = function (b, L) {
    const M = FL.mats;
    b.steps(0, 0, 4.7, 15.2, 4, 0.3, 0.9, M.stone).box(M.stone, 15.8, 1.2, 9.8, 0, 0.6, -2.0, { r: 0.05 });
    const fl = []; for (let k = 0; k < 72; k++) { const a = k / 72 * 2 * PI, r = 0.52 + 0.045 * Math.cos(a * 12); fl.push([Math.cos(a) * r, Math.sin(a) * r]); }
    for (let i = 0; i < 6; i++) {                         // fluted columns
      const x = -6.25 + i * 2.5;
      b.ext(M.stone, fl, 5.6, x, 4.3, 1.9, { rx: -PI / 2 }).cyl(M.stone, 0.72, 0.8, 0.3, x, 1.35, 1.9).cyl(M.stone, 0.56, 0.66, 0.22, x, 7.05, 1.9).box(M.stone, 1.5, 0.26, 1.5, x, 7.28, 1.9, { r: 0.04 });
    }
    b.box(M.stone, 15.4, 0.9, 5.4, 0, 7.86, 0, { r: 0.04 }).board('ACADEMY', 0, 7.86, 2.74, 5.6, 0.5, 0, { bg: '#ded7c9', fg: '#25231e', w: 768, h: 72 });
    b.ext(M.stone, [[-7.9, 0], [7.9, 0], [0, 2.7]], 5.4, 0, 8.3, 0, { bevel: 0.06 });
    b.ext(M.gold, [[-1.1, 0], [0, 0.42], [1.1, 0], [0, -0.42]], 0.16, 0, 9.4, 2.72).cyl(M.gold, 0.36, 0.42, 0.34, 0, 9.03, 2.72, { seg: 20 }).box(M.gold, 0.05, 0.6, 0.05, 0.8, 9.05, 2.78, { r: 0 });
    b.box(M.paper, 13.6, 6.1, 5.4, 0, 4.25, -4.0).door(0, 1.2, -1.28, 2.2, 3.9, M.wood).win(-4, 4.4, -1.28, 1.4, 2.6).win(4, 4.4, -1.28, 1.4, 2.6);
    b.ext(M.ink, [[-7.5, 0], [7.5, 0], [0, 2.3]], 5.8, 0, 7.3, -4.0);
    [-9.1, 9.1].forEach((x) => b.box(M.stone, 1.9, 1.3, 1.9, x, 0.65, 4.7));
    [[M.signal, 0.15], [M.ink, -0.2], [M.red, 0.05]].forEach((q, i) => b.push(-9.1, 1.45 + i * 0.32, 4.7, q[1]).box(q[0], 1.5, 0.3, 1.1, 0, 0, 0, { r: 0.03 }).box(M.white, 1.42, 0.2, 0.05, 0, 0, 0.54, { r: 0 }).pop());
    b.cyl(M.white, 0.3, 0.3, 1.7, 9.1, 1.62, 4.7, { rz: PI / 2 }).tor(M.red, 0.31, 0.05, 9.1, 1.62, 4.7, { ry: PI / 2, ts: 6, rs: 20 });
    b.lamp(-6.8, 0, 7.4, 4.6, 0).lamp(6.8, 0, 7.4, 4.6, 0);
    L.col.push({ s: 'box', a: 7.9, b: 0.6, c: 4.9, p: [0, 0.6, -2] }, { s: 'box', a: 6.8, b: 3.05, c: 2.7, p: [0, 4.25, -4] }, { s: 'box', a: 7.7, b: 1.6, c: 2.7, p: [0, 8.6, 0] });
    for (let i = 0; i < 6; i++) L.col.push({ s: 'cyl', a: 2.9, b: 0.6, p: [-6.25 + i * 2.5, 4.2, 1.9] });
    L.top = 11; L.r = 12;
  };

  // ------------------------------------------------------------------ Comms Tower (Contact)
  P.contact = function (b, L) {
    const M = FL.mats, K = FL.kit, T = FL.T;
    const H0 = 0.5, HT = 38, B = 3.3, TP = 0.55, LV = 9, cz = -1, hw = (y) => B + (TP - B) * (y - H0) / (HT - H0), cn = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
    b.box(M.concrete, 9.4, 0.5, 9.4, 0, 0.25, cz, { r: 0.04 });
    cn.forEach((c) => b.tube(M.dark, [[c[0] * B, H0, cz + c[1] * B], [c[0] * TP, HT, cz + c[1] * TP]], 0.16, { seg: 1, rs: 8 }).box(M.concrete, 1.1, 0.5, 1.1, c[0] * B, 0.6, cz + c[1] * B));
    for (let k = 0; k <= LV; k++) {                       // a real lattice: rings and cross-braces on all four faces
      const y = H0 + (HT - H0) * k / LV, w = hw(y), y2 = H0 + (HT - H0) * (k + 1) / LV, w2 = hw(y2);
      for (let f = 0; f < 4; f++) {
        const a = cn[f], c = cn[(f + 1) % 4];
        b.tube(M.dark, [[a[0] * w, y, cz + a[1] * w], [c[0] * w, y, cz + c[1] * w]], 0.07, { seg: 1, rs: 6 });
        if (k < LV) b.tube(M.dark, [[a[0] * w, y, cz + a[1] * w], [c[0] * w2, y2, cz + c[1] * w2]], 0.05, { seg: 1, rs: 5 }).tube(M.dark, [[c[0] * w, y, cz + c[1] * w], [a[0] * w2, y2, cz + a[1] * w2]], 0.05, { seg: 1, rs: 5 });
      }
    }
    [[25.5, 1.0], [HT, 0.9]].forEach((q) => { const w = hw(q[0]) + q[1]; b.box(M.dark, 2 * w, 0.12, 2 * w, 0, q[0], cz, { r: 0 }).rail([[w, q[0], cz + w], [w, q[0], cz - w], [-w, q[0], cz - w], [-w, q[0], cz + w], [w, q[0], cz + w]], 0.9); });
    b.ladder(0, 0.5, HT, cz, 0);
    [0, 2.094, 4.189].forEach((a) => b.box(M.white, 0.5, 2.6, 0.25, Math.cos(a) * 1.5, 33, cz + Math.sin(a) * 1.5, { ry: PI / 2 - a }));
    b.cyl(M.white, 1.2, 1.2, 0.6, 2.2, 28.5, cz, { rz: PI / 2 }).cyl(M.signal, 1.26, 1.26, 0.12, 2.52, 28.5, cz, { rz: PI / 2 })
      .cyl(M.white, 1.0, 1.0, 0.5, -1.0, 22, cz + 2.0, { rx: PI / 2 }).cyl(M.signal, 1.06, 1.06, 0.1, -1.0, 22, cz + 2.27, { rx: PI / 2 });
    b.cyl(M.alu, 0.03, 0.03, 3.4, 0.4, HT + 2.6, cz, { seg: 6 }).cyl(M.steel, 0.05, 0.05, 2.2, 0, HT + 2, cz, { seg: 6 });
    const beacon = new T.Mesh(new T.SphereGeometry(0.42, 16, 12), M.glowRed); beacon.position.set(0, HT + 1.2, cz); L.g.add(beacon);
    // equipment shelter and the cable run up to the tower
    b.box(M.concrete, 6.2, 0.4, 5.2, 8.4, 0.2, 2.2, { r: 0.04 }).box(M.paper, 4.6, 3.2, 3.8, 8.4, 2.0, 2.2).box(M.ink, 5.1, 0.3, 4.3, 8.4, 3.75, 2.2)
      .door(8.4, 0.4, 4.12, 1.2, 2.5, M.signal).box(M.alu, 0.5, 0.8, 1.2, 10.95, 2.4, 2.2);
    b.tube(M.dark, [[6.1, 3.2, 1.2], [3.6, 3.6, 0.2], [1.8, 5.5, -0.6]], 0.1);
    // a big red mailbox, because this is the contact pad
    const mb = [[-0.55, 0], [0.55, 0], [0.55, 0.6]].concat(arc(0.55, 0, PI, 12, 0, 0.6).slice(1, -1), [[-0.55, 0.6]]);
    b.box(M.wood, 0.3, 1.7, 0.3, -6.6, 0.85, 5.4).ext(M.red, mb, 1.8, -6.6, 1.7, 5.4, { bevel: 0.04 })
      .plane(K.sign('MAIL', { w: 256, h: 128, bg: '#c8362b', fg: '#efe7d6' }), 0.8, 0.4, -6.6, 2.25, 6.31).box(M.white, 0.5, 0.03, 0.3, -6.6, 2.45, 6.35, { r: 0 }).box(M.signal, 0.06, 0.5, 0.3, -5.98, 2.5, 5.2, { r: 0 });
    // signpost toward the three link tokens
    b.cyl(M.dark, 0.09, 0.11, 4.6, -3.2, 2.3, 8);
    const arrow = [[-1.2, -0.3], [0.8, -0.3], [1.3, 0], [0.8, 0.3], [-1.2, 0.3]];
    [['GITHUB', 4.0, 0.5], ['LINKEDIN', 3.3, -0.6], ['EMAIL', 2.6, 0.1]].forEach((q) => b.push(-3.2, q[1], 8, q[2]).ext(M.ink, arrow, 0.12, 0.6, 0, 0.14).plane(K.sign(q[0], { w: 256, h: 64, mono: true }), 1.7, 0.42, 0.45, 0, 0.21).pop());
    b.rail([[2.2, 0.5, cz + 4.4], [4.4, 0.5, cz + 4.4], [4.4, 0.5, cz - 4.4], [-4.4, 0.5, cz - 4.4], [-4.4, 0.5, cz + 4.4], [-2.2, 0.5, cz + 4.4]], 1.6);
    const rings = [];
    for (let i = 0; i < 3; i++) {
      const r = new T.Mesh(new T.RingGeometry(1, 1.16, 48), new T.MeshBasicMaterial({ color: FL.C.signal, transparent: true, side: T.DoubleSide, depthWrite: false }));
      r.rotation.x = -PI / 2; r.position.set(0, HT + 0.6, cz); L.g.add(r); rings.push(r);
    }
    L.anim((t) => { beacon.visible = Math.sin(t * 5) > 0; rings.forEach((r, i) => { const s = (t * 0.45 + i / 3) % 1; r.scale.setScalar(1 + s * 16); r.material.opacity = 0.75 * (1 - s); }); });
    L.col.push({ s: 'box', a: 1.9, b: 19, c: 1.9, p: [0, 19.5, cz] }, { s: 'box', a: 2.3, b: 1.8, c: 1.9, p: [8.4, 2, 2.2] }, { s: 'box', a: 0.6, b: 1.2, c: 0.9, p: [-6.6, 1.3, 5.4] });
    L.top = 40; L.r = 9;
  };

  // ------------------------------------------------------------------ the 404 islet
  P.e404 = function (b, L) {
    const M = FL.mats, K = FL.kit, T = FL.T;
    const four = [[3, 0], [4.2, 0], [4.2, 1.8], [5, 1.8], [5, 3], [4.2, 3], [4.2, 7], [3, 7], [3, 3], [1.2, 3], [1.2, 7], [0, 7], [0, 1.8], [3, 1.8]];
    const rr = (x0, y0, x1, y1, r) => [].concat(arc(r, -PI / 2, 0, 5, x1 - r, y0 + r), arc(r, 0, PI / 2, 5, x1 - r, y1 - r), arc(r, PI / 2, PI, 5, x0 + r, y1 - r), arc(r, PI, PI * 1.5, 5, x0 + r, y0 + r));
    b.box(M.concrete, 25, 0.6, 5.5, 0, 0.3, 0, { r: 0.05 });
    b.push(0, 0.6, 0, 0, 0, 0, 1.2).ext(M.ink, four, 1.7, -8.5, 0, 0, { bevel: 0.14 }).ext(M.ink, four, 1.7, 3.5, 0, 0, { bevel: 0.14 }).pop();
    const zb = new K.Batch(); zb.ext(M.signal, rr(-2.5, -3.5, 2.5, 3.5, 1.5), 1.7, 0, 0, 0, { holes: [rr(-1.25, -2.25, 1.25, 2.25, 0.8).reverse()], bevel: 0.14 });
    const zero = L.sub(zb, 0, 0.6 + 4.2, 0); zero.scale.setScalar(1.2);
    // a missing-texture cube, a crooked sign, and the 404 guy shrugging
    const cube = new T.Mesh(new T.BoxGeometry(2.2, 2.2, 2.2), K.std(0xffffff, { map: FL.tex.checker(), roughness: 0.6 })); cube.position.set(11, 4.5, 4); cube.castShadow = true; L.g.add(cube);
    b.cyl(M.wood, 0.1, 0.12, 3.4, -11.5, 1.7, 4.2, { rz: 0.07 }).push(-11.5, 2.9, 4.3, 0.25, 0, 0.08).board('ISLAND\nNOT FOUND', 0, 0, 0, 3, 1.3, 0, { w: 384, h: 192, border: 6 }).pop();
    b.push(6.5, 0.6, 4.6, -0.5);
    b.cyl(M.ink, 0.22, 0.26, 0.9, -0.4, 0.45, 0).cyl(M.ink, 0.22, 0.26, 0.9, 0.4, 0.45, 0).box(M.white, 1.7, 1.8, 1.1, 0, 1.8, 0, { r: 0.25 }).box(M.white, 1.5, 1.05, 1.05, 0, 3.35, 0, { r: 0.22 })
      .plane(K.sign('?', { w: 128, h: 96, bg: '#15140f', fg: '#ff4a1c' }), 1.1, 0.7, 0, 3.35, 0.535)
      .tube(M.white, [[0.85, 2.3, 0], [1.5, 2.1, 0.1], [1.8, 2.8, 0.2]], 0.13).tube(M.white, [[-0.85, 2.3, 0], [-1.5, 2.1, 0.1], [-1.8, 2.8, 0.2]], 0.13)
      .sph(M.ink, 0.2, 1.82, 2.9, 0.2).sph(M.ink, 0.2, -1.82, 2.9, 0.2).cyl(M.dark, 0.03, 0.03, 0.5, 0, 4.1, 0, { seg: 6 }).sph(M.glowSignal, 0.09, 0, 4.4, 0).box(M.signal, 0.9, 0.5, 0.04, 0, 1.9, 0.57, { r: 0 });
    b.pop();
    cone(b, 4, 0.6, 3.2);
    L.anim((t) => { zero.rotation.y = Math.sin(t * 0.7) * 0.6; cube.rotation.set(t * 0.5, t * 0.7, 0); cube.position.y = 4.5 + Math.sin(t * 1.3) * 0.5; });
    L.col.push({ s: 'box', a: 12.5, b: 4.5, c: 1.2, p: [0, 4.8, 0] });
    L.top = 9.5; L.r = 13;
  };

  // ------------------------------------------------------------------ scenery
  P.lighthouse = function (b, L) {
    const M = FL.mats, T = FL.T, rad = (y) => 3.4 - (y - 1.2) * 0.0655;
    b.cyl(M.concrete, 4.6, 5.2, 1.2, 0, 0.6, 0, { seg: 40 }).lathe(M.white, [[3.4, 1.2], [3.0, 6], [2.6, 12], [2.3, 18], [2.5, 18.4], [2.5, 18.8]], 0, 0, 0, { seg: 48 });
    [4.5, 10, 15.5].forEach((y) => b.cyl(M.signal, rad(y + 1.1) + 0.02, rad(y - 1.1) + 0.02, 2.2, 0, y, 0, { seg: 48 }));
    b.cyl(M.dark, 3.5, 3.5, 0.2, 0, 18.9, 0, { seg: 40 });
    const gp = []; for (let k = 0; k <= 12; k++) { const a = k / 12 * 2 * PI; gp.push([Math.cos(a) * 3.35, 19, Math.sin(a) * 3.35]); }
    b.rail(gp, 1.0).cyl(M.glass, 1.7, 1.7, 2.4, 0, 20.2, 0, { seg: 24 });
    for (let k = 0; k < 8; k++) { const a = k / 8 * 2 * PI; b.box(M.dark, 0.1, 2.4, 0.1, Math.cos(a) * 1.72, 20.2, Math.sin(a) * 1.72, { r: 0 }); }
    b.cone(M.ink, 2.2, 1.6, 0, 22.2, 0, { seg: 32 }).sph(M.signal, 0.25, 0, 23.1, 0).door(0, 1.2, 3.34, 1.1, 2.3, M.signal);
    [6.5, 11.5, 16].forEach((y) => b.box(M.glass, 0.6, 1.0, 0.3, 0, y, rad(y) - 0.05, { r: 0 }));
    const beamM = new T.MeshBasicMaterial({ color: 0xfff1c8, transparent: true, opacity: 0.14, depthWrite: false, side: T.DoubleSide });
    const cg = new T.ConeGeometry(4.2, 60, 20, 1, true); cg.translate(0, -30, 0);
    const lg = new T.Group(); lg.position.set(0, 20.2, 0);
    [1, -1].forEach((s) => { const c = new T.Mesh(cg, beamM); c.rotation.z = s * PI / 2; lg.add(c); });
    lg.add(new T.Mesh(new T.SphereGeometry(0.8, 16, 12), M.glowWarm)); L.g.add(lg);
    L.anim((t) => { lg.rotation.y = t * 0.7; });
    L.col.push({ s: 'cyl', a: 11.5, b: 3.2, p: [0, 11.5, 0] });
  };
  P.turbine = function (b, L) {
    const M = FL.mats, K = FL.kit;
    b.cyl(M.concrete, 2.2, 2.6, 0.6, 0, 0.3, 0).lathe(M.white, [[1.1, 0.6], [0.95, 9], [0.7, 18], [0.55, 26]], 0, 0, 0, { seg: 28 }).box(M.white, 1.5, 1.5, 4.2, 0, 26.4, 0.6, { r: 0.4 });
    const rb = new K.Batch(); rb.sph(M.white, 0.85, 0, 0, 0.3, { sz: 1.4 });
    const bl = [[-0.5, 0], [0.5, 0], [0.42, 4], [0.2, 9], [0.06, 13], [-0.14, 13], [-0.3, 6]];
    for (let k = 0; k < 3; k++) rb.push(0, 0, 0, 0, 0, k * 2.0944).ext(M.white, bl, 0.16, 0, 0.5, 0, { bevel: 0.04 }).pop();
    const rotor = L.sub(rb, 0, 26.4, 2.9);
    L.anim((t) => { rotor.rotation.z = t * 0.9 + L.phase; });
    L.col.push({ s: 'cyl', a: 13, b: 1, p: [0, 13.3, 0] });
  };
})();
