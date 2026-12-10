/* Flight Log · the places, part one: Home Base, Drone Hangar, Build Workshop, Ground Station.
   Each place is written facing local +Z (toward its landing pad) with the ground at y = 0.
   b is the Batch for everything static; L gives the place its pad, a way to add moving parts (L.sub),
   per-frame callbacks (L.anim) and a list for collision shapes (L.col). */
(function () {
  'use strict';
  const FL = window.FL = window.FL || {};
  const PI = Math.PI, P = FL.places = {};
  function arc(r, a0, a1, n, ox, oy) { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([(ox || 0) + Math.cos(a) * r, (oy || 0) + Math.sin(a) * r]); } return o; }
  function cone(b, x, y, z) {                             // traffic cone
    const M = FL.mats;
    b.lathe(M.signal, [[0.32, 0.06], [0.07, 0.86], [0, 0.88]], x, y, z, { seg: 16 }).box(M.signal, 0.74, 0.06, 0.74, x, y + 0.03, z, { r: 0 }).cyl(M.white, 0.19, 0.235, 0.14, x, y + 0.42, z, { seg: 16 });
  }
  FL.shape = { arc: arc, cone: cone };

  // ------------------------------------------------------------------ Home Base (About)
  P.about = function (b, L) {
    const M = FL.mats, K = FL.kit;
    b.box(M.concrete, 15, 0.4, 11.5, 0, 0.2, 0.4, { r: 0.04 });
    b.box(M.paper, 10.6, 4.4, 7.2, 0, 2.6, -0.6).box(M.ink, 10.8, 0.55, 7.4, 0, 0.68, -0.6, { r: 0.02 });
    b.box(M.ink, 12.2, 0.3, 9, 0, 4.95, -0.3).box(M.signal, 12.3, 0.1, 9.1, 0, 4.76, -0.3, { r: 0 }).box(M.white, 11.4, 0.22, 8.2, 0, 5.2, -0.3);
    b.win(-0.5, 2.9, 3.02, 1.7, 1.5).win(1.9, 2.9, 3.02, 1.7, 1.5).win(4.05, 2.9, 3.02, 1.2, 1.5).door(-3.4, 0.4, 3.02, 1.5, 2.9, M.signal);
    b.win(5.32, 2.9, -0.6, 2.4, 1.5, PI / 2).win(-5.32, 2.9, -0.6, 2.4, 1.5, -PI / 2);
    b.box(M.ink, 2.6, 0.12, 1.5, -3.4, 3.62, 3.7).box(M.signal, 1.5, 0.04, 0.8, -3.4, 0.42, 3.9, { r: 0 });
    b.board('HOME BASE', 1.7, 4.22, 3.05, 4.4, 0.46, 0, { w: 768, h: 80 });
    // roof: air conditioner, two solar panels, a mast with a yagi
    b.box(M.alu, 1.7, 0.9, 1.1, 3.4, 5.76, -2).cyl(M.dark, 0.36, 0.36, 0.06, 3.4, 6.24, -2);
    for (let i = 0; i < 2; i++) {
      b.push(-2.9 + i * 2.6, 5.8, -1.5, 0, -0.45).box(M.alu, 2.3, 0.08, 1.5, 0, 0, 0, { r: 0 }).plane(M.solar, 2.2, 1.4, 0, 0.05, 0, { rx: -PI / 2 }).pop();
      b.box(M.dark, 0.08, 0.6, 0.08, -2.9 + i * 2.6, 5.6, -2.1, { r: 0 });
    }
    b.cyl(M.steel, 0.09, 0.12, 6.4, -4.6, 8.5, -3).box(M.alu, 0.08, 0.08, 2.8, -4.6, 11.2, -3, { r: 0 }).sph(M.glowRed, 0.12, -4.6, 11.8, -3);
    for (let i = 0; i < 6; i++) b.cyl(M.alu, 0.025, 0.025, 1.6 - i * 0.16, -4.6, 11.2, -4.3 + i * 0.5, { rz: PI / 2, seg: 6 });
    // outside: bench, planters, lamps, flag pole, windsock mast
    b.box(M.wood, 2.4, 0.12, 0.7, 2.7, 1.0, 3.9).box(M.wood, 2.4, 0.5, 0.1, 2.7, 1.5, 3.56).box(M.dark, 0.1, 0.6, 0.6, 1.7, 0.7, 3.9, { r: 0 }).box(M.dark, 0.1, 0.6, 0.6, 3.7, 0.7, 3.9, { r: 0 });
    [-6.3, 6.3].forEach((x) => b.box(M.ink, 1.3, 0.8, 1.3, x, 0.8, 4.8).sph(M.leaf, 0.8, x, 1.6, 4.8, { sy: 0.8 }));
    b.lamp(6.9, 0.4, 2.2, 5, 0).lamp(-6.9, 0.4, 2.2, 5, 0);
    b.cyl(M.alu, 0.06, 0.09, 7.6, -8.6, 3.8, 4.6).sph(M.gold, 0.14, -8.6, 7.7, 4.6);
    const flag = K.cloth(2.4, 1.5, K.sign('DJS', { w: 256, h: 160, bg: '#ff4a1c', fg: '#15140f' }), 0.3); flag.position.set(-8.6, 6.7, 4.6); L.g.add(flag);
    b.cyl(M.steel, 0.1, 0.14, 10.6, 9.4, 5.3, 3).cyl(M.signal, 0.15, 0.15, 0.5, 9.4, 1.4, 3);
    const ws = new K.Batch();
    ws.tor(M.steel, 0.95, 0.04, 0.05, 0, 0, { ry: PI / 2, ts: 6, rs: 24 });
    for (let i = 0; i < 5; i++) ws.cyl(i % 2 ? M.white : M.signal, 0.93 - (i + 1) * 0.15, 0.93 - i * 0.15, 1.2, 0.65 + i * 1.2, 0, 0, { rz: -PI / 2, seg: 20 });
    const sock = L.sub(ws, 9.4, 10.3, 3);
    L.anim((t) => { sock.rotation.y = Math.sin(t * 1.3) * 0.45 + 0.5; sock.rotation.z = Math.sin(t * 2.3) * 0.1 - 0.12; });
    L.col.push({ s: 'box', a: 5.3, b: 2.5, c: 3.6, p: [0, 2.7, -0.6] }, { s: 'cyl', a: 5.3, b: 0.2, p: [9.4, 5.3, 3] });
    L.top = 6; L.r = 9;
  };

  // ------------------------------------------------------------------ Drone Hangar (UAV work)
  P.uav = function (b, L) {
    const M = FL.mats, K = FL.kit, T = FL.T;
    b.box(M.concrete, 19, 0.4, 21, 0, 0.2, 0.5, { r: 0.04 });
    // corrugated arch you can fly into, ribs, end walls
    const skin = K.std(FL.C.paper, { normalMap: FL.tex.corrugatedV(), normalScale: new T.Vector2(0.9, 0.9), roughness: 0.5, metalness: 0.35, side: T.DoubleSide });
    b.add(new T.CylinderGeometry(8, 8, 17, 56, 1, true, PI / 2, PI), skin, 0, 0.4, -0.5, { rx: PI / 2 });
    for (let i = 0; i < 6; i++) b.tor(M.ink, 8.06, 0.13, 0, 0.4, -8.9 + i * 3.36, { arc: PI, ts: 8, rs: 40 });
    const half = arc(8, 0, PI, 28);
    b.ext(M.paper, half, 0.3, 0, 0.4, -9.05);
    b.ext(M.paper, half.concat([[-5, 0], [-5, 5.2], [5, 5.2], [5, 0]]), 0.3, 0, 0.4, 7.95);
    b.box(M.dark, 17.6, 0.2, 0.2, 0, 5.75, 8.25, { r: 0 });
    [-6.5, 6.5].forEach((x) => b.box(M.corrInk, 3, 5.2, 0.18, x, 3.0, 8.3, { r: 0.02 }).box(M.signal, 3, 0.3, 0.2, x, 0.75, 8.31, { r: 0 }));
    b.board('IGNITE KNIGHTS', 0, 6.55, 8.14, 6.6, 0.6, 0, { w: 1024, h: 96 });
    b.ext(M.signal, [[-0.7, 0.9], [0.7, 0.9], [0.7, 0.1], [0, -0.9], [-0.7, 0.1]], 0.12, -6.5, 3.6, 8.46, { bevel: 0.03 })
      .plane(K.sign('IK', { w: 128, h: 128, bg: '#ff4a1c', fg: '#15140f' }), 0.9, 0.9, -6.5, 3.78, 8.53);
    // inside: taxi lines, workbench and pegboard, charging rack, tool cart
    b.box(M.signal, 0.2, 0.02, 15, -2.6, 0.415, 0, { r: 0 }).box(M.signal, 0.2, 0.02, 15, 2.6, 0.415, 0, { r: 0 });
    b.box(M.wood, 4.4, 0.14, 1.3, -4.6, 1.55, -6.6).box(M.wood, 5, 2.2, 0.08, -4.6, 3.1, -8.75, { r: 0 });
    [[-6.6, -6.1], [-2.6, -6.1], [-6.6, -7.1], [-2.6, -7.1]].forEach((q) => b.box(M.dark, 0.12, 1.1, 0.12, q[0], 0.95, q[1], { r: 0 }));
    b.box(M.red, 1.0, 0.5, 0.5, -5.6, 1.87, -6.7).box(M.alu, 0.3, 0.3, 0.5, -3.4, 1.77, -6.5).cyl(M.signal, 0.12, 0.12, 0.5, -4.4, 1.87, -6.9, { seg: 12 });
    for (let i = 0; i < 4; i++) b.box(M.dark, 0.08, 0.7 - i * 0.1, 0.05, -6.2 + i * 0.5, 3.2, -8.68, { r: 0 });
    for (let i = 0; i < 2; i++) b.push(-3.6 + i * 1.3, 3.2, -8.66, 0, 0, 0.5 + i).box(M.matte, 1.5, 0.12, 0.03, 0, 0, 0, { r: 0 }).box(M.matte, 0.12, 1.5, 0.03, 0, 0, 0, { r: 0 }).pop();
    b.box(M.dark, 2.8, 2.6, 0.9, 5.0, 1.7, -7.2);
    for (let i = 0; i < 6; i++) {
      const x = 4.1 + (i % 3) * 0.9, y = 1.25 + ((i / 3) | 0) * 1.0;
      b.box(M.ink, 0.7, 0.34, 0.7, x, y, -6.9, { r: 0.04 }).box(M.signal, 0.72, 0.08, 0.2, x, y, -6.6, { r: 0 }).sph(i === 4 ? M.glowSignal : M.glowGreen, 0.06, x + 0.25, y + 0.3, -6.74);
    }
    b.box(M.red, 1.5, 0.9, 0.8, -5.4, 1.15, 2.5).box(M.dark, 1.6, 0.06, 0.9, -5.4, 1.65, 2.5, { r: 0 });
    [[-6, 2.2], [-4.8, 2.2], [-6, 2.8], [-4.8, 2.8]].forEach((q) => b.cyl(M.rubber, 0.16, 0.16, 0.1, q[0], 0.56, q[1], { rz: PI / 2, seg: 12 }));
    b.cyl(M.red, 0.15, 0.15, 0.62, 5.6, 0.75, 7.4, { seg: 14 }).cyl(M.dark, 0.06, 0.06, 0.16, 5.6, 1.12, 7.4, { seg: 8 });
    cone(b, 9.2, 0.4, 9.6); cone(b, -9.2, 0.4, 9.6); cone(b, 7.6, 0.4, 10.4);
    b.lamp(8.9, 0.4, 8.6, 5.4, 0).lamp(-8.9, 0.4, 8.6, 5.4, 0);
    // a second airframe parked inside
    const parked = FL.droneModel.g.clone();
    parked.traverse((o) => { if (o.material === FL.droneModel.discMat) o.visible = false; });
    parked.scale.setScalar(0.85); parked.position.set(1.6, 0.4 + 0.93 * 0.85, -2.5); parked.rotation.y = 0.6; L.g.add(parked);
    for (let k = 0; k < 5; k++) { const a = (k + 0.5) * PI / 5; L.col.push({ s: 'box', a: 0.3, b: 2.6, c: 8.5, p: [Math.cos(a) * 8, 0.4 + Math.sin(a) * 8, -0.5], e: [0, 0, a] }); }
    L.col.push({ s: 'box', a: 8, b: 4, c: 0.3, p: [0, 4.4, -9.05] }, { s: 'box', a: 1.6, b: 4, c: 0.3, p: [-6.5, 4.4, 8] }, { s: 'box', a: 1.6, b: 4, c: 0.3, p: [6.5, 4.4, 8] }, { s: 'box', a: 5, b: 1.5, c: 0.3, p: [0, 7.1, 8] });
    L.top = 9; L.r = 12;
  };

  // ------------------------------------------------------------------ Build Workshop (Projects)
  P.projects = function (b, L) {
    const M = FL.mats, K = FL.kit, T = FL.T;
    b.box(M.concrete, 22, 0.4, 18, 0, 0.2, 2, { r: 0.04 });
    b.box(M.paper, 14, 6, 9, 0, 3.4, -1.5).box(M.ink, 14.2, 0.7, 9.2, 0, 0.75, -1.5, { r: 0.02 });
    for (let i = 0; i < 3; i++) {                         // north-light sawtooth roof
      const x0 = -7 + i * 4.667;
      b.ext(M.ink, [[0, 0], [4.667, 0], [0.3, 2.2], [0, 2.2]], 9.2, x0, 6.4, -1.5).box(M.glass, 0.1, 1.6, 8.4, x0 - 0.03, 7.45, -1.5, { r: 0 });
    }
    b.box(M.white, 5, 4.7, 0.16, -3.9, 2.75, 3.0).box(M.matte, 4.6, 2.3, 0.1, -3.9, 1.55, 3.05, { r: 0 }).box(M.corrInk, 4.6, 2.2, 0.22, -3.9, 3.8, 3.06, { r: 0.02 }).box(M.signal, 4.6, 0.16, 0.26, -3.9, 2.72, 3.07, { r: 0 });
    b.door(0.2, 0.4, 3.02, 1.4, 2.8, M.signal).win(2.5, 3.5, 3.02, 1.5, 1.6);
    b.board('AURA PROJECT LABS', -0.6, 5.72, 3.05, 8, 0.5, 0, { w: 1024, h: 72 });
    b.cyl(M.dark, 0.55, 0.7, 4.2, 5.4, 8.5, -3.6).cyl(M.signal, 0.72, 0.72, 0.2, 5.4, 10.5, -3.6);
    b.tube(M.signal, [[7.2, 0.6, 2], [7.2, 4.8, 2], [7.2, 5.4, 1.4], [7.2, 5.4, -4.4], [7.2, 6.2, -5]], 0.14, { tension: 0.15 }).cyl(M.steel, 0.2, 0.2, 0.12, 7.2, 2.6, 2);
    b.lamp(-8.2, 0.4, 3.4, 5, 0).lamp(8.6, 0.4, 3.4, 5, 0);
    b.box(M.wood, 2.6, 0.2, 2.2, 5.6, 0.5, 4.6, { r: 0.02 }).box(M.wood, 1.2, 1.2, 1.2, 5.1, 1.2, 4.4).box(M.wood, 1.2, 1.2, 1.2, 6.3, 1.2, 4.8, { ry: 0.3 }).box(M.wood, 1.1, 1.1, 1.1, 5.6, 2.35, 4.6, { ry: -0.2 });
    // the gear on the facade turns, and so does the extractor fan
    const gp = []; for (let k = 0; k < 48; k++) { const a = k / 48 * 2 * PI, r = (k % 4 < 2) ? 1.62 : 1.28; gp.push([Math.cos(a) * r, Math.sin(a) * r]); }
    const gb = new K.Batch(); gb.ext(M.signal, gp, 0.5, 0, 0, 0, { bevel: 0.05 }).cyl(M.ink, 0.62, 0.62, 0.7, 0, 0, 0, { rx: PI / 2 }).cyl(M.alu, 0.2, 0.2, 0.9, 0, 0, 0, { rx: PI / 2 });
    const gear = L.sub(gb, 5.2, 3.5, 3.4);
    b.cyl(M.dark, 1.15, 1.15, 0.3, -7.1, 4.6, -1.5, { rz: PI / 2 });
    const fb = new K.Batch(); for (let k = 0; k < 4; k++) fb.box(M.alu, 0.05, 0.95, 0.34, 0, 0, 0, { rx: k * PI / 2, r: 0 });
    const fan = L.sub(fb, -7.3, 4.6, -1.5);
    // EyeKey: an eye on a tripod that follows the drone
    b.cyl(M.dark, 0.5, 0.6, 0.2, -8, 0.5, 7).tube(M.dark, [[-8, 0.6, 7], [-8, 3.3, 7]], 0.12, { seg: 1 });
    [0, 2.1, 4.2].forEach((a) => b.tube(M.dark, [[-8, 2.4, 7], [-8 + Math.cos(a) * 1.3, 0.45, 7 + Math.sin(a) * 1.3]], 0.06, { seg: 1, rs: 6 }));
    b.board('EYEKEY', -8, 1.5, 7.2, 1.7, 0.36, 0, { w: 256, h: 56 });
    const eb = new K.Batch(); eb.sph(M.white, 1.3, 0, 0, 0, { ws: 40 }).sph(M.ink, 0.72, 0, 0, 0.82, { ws: 24 }).sph(M.glowSignal, 0.32, 0, 0, 1.32).tor(M.dark, 1.33, 0.07, 0, 0, 0, { rx: PI / 2 });
    const eye = L.sub(eb, -8, 4.6, 7);
    // the maze robot doing laps on its test track
    b.cyl(M.matte, 4.3, 4.4, 0.16, 9, 0.48, 9.5, { seg: 48 }).tor(M.white, 3.3, 0.07, 9, 0.57, 9.5, { rx: PI / 2, ts: 6, rs: 48 });
    const bot = FL.buildBot(); bot.scale.setScalar(0.9); L.g.add(bot);
    // Lumi, the electric vehicle
    b.push(1.2, 0.4, 9, 0.5);
    b.ext(M.ink, [[-2.1, 0.32], [2.1, 0.32], [2.16, 0.92], [1.5, 1.06], [0.85, 1.66], [-1.0, 1.66], [-1.72, 1.06], [-2.16, 0.96]], 1.9, 0, 0, 0, { bevel: 0.12 });
    b.box(M.glass, 1.75, 0.46, 1.96, -0.07, 1.33, 0, { r: 0 }).box(M.signal, 4.3, 0.1, 1.98, 0, 0.72, 0, { r: 0 });
    [[-1.3, 0.96], [1.3, 0.96], [-1.3, -0.96], [1.3, -0.96]].forEach((q) => b.cyl(M.rubber, 0.42, 0.42, 0.3, q[0], 0.42, q[1], { rx: PI / 2, seg: 24 }).cyl(M.alu, 0.24, 0.24, 0.32, q[0], 0.42, q[1], { rx: PI / 2, seg: 16 }));
    b.box(M.glowWhite, 0.06, 0.14, 0.4, 2.17, 0.8, 0.6, { r: 0 }).box(M.glowWhite, 0.06, 0.14, 0.4, 2.17, 0.8, -0.6, { r: 0 }).box(M.glowRed, 0.06, 0.12, 1.5, -2.17, 0.86, 0, { r: 0 });
    b.plane(K.sign('LUMI', { w: 256, h: 64, bg: '#ff4a1c', fg: '#15140f' }), 1, 0.25, 0.3, 0.98, 0.992);
    b.pop();
    // AURA, the assistive robot; it waves
    const face = new T.MeshBasicMaterial({ map: FL.tex.screen('face') });
    b.push(-3.6, 0.4, 9.4, -0.3);
    b.cyl(M.ink, 0.95, 1.05, 0.5, 0, 0.3, 0).lathe(M.white, [[0, 0], [0.72, 0], [0.82, 0.4], [0.76, 1.5], [0.5, 1.95], [0, 2.0]], 0, 0.55, 0, { seg: 32 })
      .sph(M.glowSignal, 0.14, 0, 1.75, 0.74).cyl(M.dark, 0.16, 0.16, 0.3, 0, 2.7, 0).box(M.white, 1.25, 0.9, 0.9, 0, 3.3, 0, { r: 0.22 })
      .cyl(M.dark, 0.03, 0.03, 0.5, 0.3, 4.0, 0, { seg: 6 }).sph(M.glowSignal, 0.08, 0.3, 4.28, 0)
      .tube(M.white, [[-0.8, 2.2, 0], [-1.25, 1.7, 0.2], [-1.2, 1.1, 0.6]], 0.13).sph(M.ink, 0.19, -1.2, 1.05, 0.62).plane(face, 0.95, 0.62, 0, 3.3, 0.46);
    b.pop();
    const ab = new K.Batch(); ab.tube(M.white, [[0, 0, 0], [0.55, 0.45, 0], [0.75, 1.05, 0]], 0.13).sph(M.ink, 0.19, 0.76, 1.12, 0);
    const arm = L.sub(ab, -2.836, 2.6, 9.636); arm.rotation.y = -0.3;
    const dw = new T.Vector3();
    L.anim((t) => {
      gear.rotation.z = t * 0.9; fan.rotation.x = t * 7; arm.rotation.z = Math.sin(t * 4) * 0.35;
      dw.set(FL.flight.d.x, FL.flight.d.y, FL.flight.d.z); eye.lookAt(dw);
      const a = t * 1.1; bot.position.set(9 + Math.cos(a) * 3.3, 0.56, 9.5 + Math.sin(a) * 3.3); bot.rotation.y = PI - a;
    });
    L.col.push({ s: 'box', a: 7, b: 4.2, c: 4.5, p: [0, 4.6, -1.5] }, { s: 'box', a: 2.2, b: 0.9, c: 1, p: [1.2, 1.3, 9], e: [0, 0.5, 0] },
               { s: 'cyl', a: 2, b: 1, p: [-3.6, 2.4, 9.4] }, { s: 'cyl', a: 2.9, b: 1.3, p: [-8, 3, 7] }, { s: 'box', a: 1.4, b: 1.3, c: 1.3, p: [5.7, 1.5, 4.6] });
    L.top = 10; L.r = 13;
  };

  // ------------------------------------------------------------------ Ground Station (RF and space)
  P.rf = function (b, L) {
    const M = FL.mats, K = FL.kit, T = FL.T;
    b.cyl(M.concrete, 6.4, 6.8, 0.6, 0, 0.3, -1, { seg: 56 }).cyl(M.ink, 2.45, 2.45, 0.3, 0, 0.75, -1).cyl(M.paper, 1.7, 2.3, 4.0, 0, 2.9, -1)
      .cyl(M.dark, 3.5, 3.5, 0.14, 0, 4.95, -1, { seg: 40 }).cyl(M.steel, 1.5, 1.7, 0.5, 0, 5.25, -1);
    const rp = []; for (let k = 0; k <= 12; k++) { const a = k / 12 * 2 * PI + 0.26; rp.push([Math.cos(a) * 3.3, 5.02, -1 + Math.sin(a) * 3.3]); }
    b.rail(rp, 1.0).ladder(0, 0.6, 5.0, 2.55, 0);
    // the dish: yoke that turns, reflector that tilts
    const yb = new K.Batch();
    yb.box(M.dark, 5.4, 0.5, 1.3, 0, 0.25, 0).box(M.dark, 0.5, 2.9, 1.3, -2.45, 1.7, 0).box(M.dark, 0.5, 2.9, 1.3, 2.45, 1.7, 0).cyl(M.steel, 0.28, 0.28, 5.6, 0, 2.7, 0, { rz: PI / 2 });
    const yaw = L.sub(yb, 0, 5.5, -1);
    const db = new K.Batch(), f = 3.2, prof = [];
    for (let i = 0; i <= 10; i++) { const r = i * 0.52; prof.push([r, r * r / (4 * f)]); }
    prof.push([5.3, 2.11], [5.3, 1.98]);
    for (let i = 10; i >= 0; i--) { const r = i * 0.52; prof.push([r + (i ? 0.06 : 0), r * r / (4 * f) - 0.14]); }
    db.lathe(M.whiteD, prof, 0, 0, 0, { seg: 64 });
    for (let k = 0; k < 8; k++) { const a = k / 8 * 2 * PI, c = Math.cos(a), s = Math.sin(a); db.tube(M.dark, [[c * 0.7, -0.22, s * 0.7], [c * 2.8, 0.42, s * 2.8], [c * 5.1, 1.82, s * 5.1]], 0.07, { rs: 6 }); }
    db.cyl(M.dark, 1.0, 0.7, 0.6, 0, -0.5, 0);
    [PI / 2, PI * 7 / 6, PI * 11 / 6].forEach((a) => db.tube(M.steel, [[Math.cos(a) * 5.15, 2.08, Math.sin(a) * 5.15], [Math.cos(a) * 0.3, f + 0.25, Math.sin(a) * 0.3]], 0.05, { seg: 1, rs: 6 }));
    db.cyl(M.dark, 0.42, 0.2, 0.7, 0, f - 0.05, 0).sph(M.glowSignal, 0.16, 0, f - 0.45, 0);
    const tilt = new T.Group(), dish = db.build(); tilt.position.set(0, 2.7, 0); dish.position.y = 0.85; tilt.add(dish); yaw.add(tilt);
    // operations hut with a QFH and a yagi on the roof
    b.box(M.concrete, 6.4, 0.4, 5.4, -9.4, 0.2, 1.4, { r: 0.04 }).box(M.paper, 5, 3.2, 4, -9.4, 2.0, 1.4).box(M.ink, 5.5, 0.3, 4.5, -9.4, 3.75, 1.4);
    b.door(-10.4, 0.4, 3.42, 1.2, 2.5, M.signal).win(-8.5, 2.2, 3.42, 1.4, 1.2).board('VU37DP', -9.1, 3.34, 3.46, 2.2, 0.34, 0, { w: 384, h: 56 });
    b.cyl(M.steel, 0.07, 0.09, 3.4, -11, 5.6, 0.4);
    for (let n = 0; n < 2; n++) {                         // quadrifilar helix: two twisted loops
      const hp = [];
      for (let i = 0; i <= 24; i++) { const u = i / 24, a = u * PI + n * PI / 2; hp.push([-11 + Math.cos(a) * 0.36, 7.3 + u * 1.3, 0.4 + Math.sin(a) * 0.36]); }
      for (let i = 24; i >= 0; i--) { const u = i / 24, a = u * PI + PI + n * PI / 2; hp.push([-11 + Math.cos(a) * 0.36, 7.3 + u * 1.3, 0.4 + Math.sin(a) * 0.36]); }
      b.tube(M.copper, hp, 0.035, { seg: 96, rs: 6, closed: true });
    }
    b.cyl(M.steel, 0.07, 0.09, 2.6, -7.8, 5.2, 2.4).box(M.dark, 0.3, 0.3, 0.3, -7.8, 6.5, 2.4);
    b.push(-7.8, 6.8, 2.4, 0.6, -0.5).box(M.alu, 0.07, 0.07, 2.6, 0, 0, 0, { r: 0 });
    for (let i = 0; i < 6; i++) b.cyl(M.alu, 0.025, 0.025, 1.5 - i * 0.14, 0, 0, 1.1 - i * 0.44, { rz: PI / 2, seg: 6 });
    b.pop();
    // operating table: laptop showing an SSTV frame, the SDR dongle, a stool
    const scr = new T.MeshBasicMaterial({ map: FL.tex.screen('sstv') });
    b.box(M.wood, 2.4, 0.1, 1.2, -5.4, 1.35, 4.6).box(M.dark, 0.1, 1.3, 1.0, -6.4, 0.65, 4.6, { r: 0 }).box(M.dark, 0.1, 1.3, 1.0, -4.4, 0.65, 4.6, { r: 0 });
    b.box(M.dark, 0.9, 0.04, 0.6, -5.6, 1.42, 4.6, { r: 0 }).push(-5.6, 1.44, 4.3, 0, -0.25).box(M.dark, 0.9, 0.6, 0.04, 0, 0.3, 0, { r: 0 }).plane(scr, 0.82, 0.52, 0, 0.3, 0.025).pop();
    b.box(M.ink, 0.3, 0.08, 0.12, -4.8, 1.44, 4.5).cyl(M.rubber, 0.3, 0.3, 0.9, -5.5, 0.45, 5.7, { seg: 16 });
    // a weather satellite on a low pass, and a station much higher up
    const sb = new K.Batch();
    sb.box(M.gold, 1.5, 1.5, 2.2, 0, 0, 0).box(M.solar, 4.4, 0.06, 1.7, -3.2, 0, 0, { r: 0 }).box(M.solar, 4.4, 0.06, 1.7, 3.2, 0, 0, { r: 0 })
      .lathe(M.whiteD, [[0, 0], [0.5, 0.12], [0.8, 0.4]], 0, 0.78, 0.4, { seg: 20 }).cyl(M.alu, 0.03, 0.03, 1.2, 0.5, 0, -1.6, { rx: PI / 2, seg: 6 });
    const sat = sb.build({ cast: false }); L.scene.add(sat);
    const ib = new K.Batch(); ib.box(M.alu, 11, 0.3, 0.3, 0, 0, 0, { r: 0 });
    [-4.4, -2.9, 2.9, 4.4].forEach((x) => ib.box(M.solar, 1.2, 0.05, 4, x, 0, 2.4, { r: 0 }).box(M.solar, 1.2, 0.05, 4, x, 0, -2.4, { r: 0 }));
    [-1, 0, 1].forEach((k) => ib.cyl(M.white, 0.5, 0.5, 1.9, 0, 0, k * 2.0, { rx: PI / 2 }));
    ib.box(M.white, 0.06, 1.6, 1, 1.2, -0.9, 0, { r: 0 }).box(M.white, 0.06, 1.6, 1, -1.2, -0.9, 0, { r: 0 });
    const iss = ib.build({ cast: false }); L.scene.add(iss);
    L.anim((t) => {
      yaw.rotation.y = Math.sin(t * 0.2) * 0.9; tilt.rotation.x = 0.7 + Math.sin(t * 0.13) * 0.14;
      const a = t * 0.2, p = L.pad; sat.position.set(p.x + Math.cos(a) * 62, p.h + 58 + Math.sin(a * 2) * 6, p.z + Math.sin(a) * 62); sat.rotation.y = -a;
      const c = t * 0.05 + 2; iss.position.set(Math.cos(c) * 230, 150 + Math.sin(c * 3) * 12, Math.sin(c) * 230); iss.rotation.set(0.3, -c, 0.2);
    });
    L.col.push({ s: 'cyl', a: 2.6, b: 2.5, p: [0, 2.8, -1] }, { s: 'ball', a: 4.8, p: [0, 9.8, 0.4] }, { s: 'box', a: 2.5, b: 1.8, c: 2, p: [-9.4, 2, 1.4] });
    L.top = 13; L.r = 12;
  };
})();
