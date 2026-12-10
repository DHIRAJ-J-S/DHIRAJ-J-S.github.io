/* Flight Log · the things you play with and the things that make the air feel alive.
   buildPlay: line maze and its car, payload and targets, drone-soccer pitch, crates and cones (all real rigid bodies).
   buildAir:  GPU grass that follows the camera, clouds that part around the drone, birds, drifting motes. */
(function () {
  'use strict';
  const FL = window.FL = window.FL || {};
  const PI = Math.PI;

  // ---------------------------------------------------------------- the maze plan (data only)
  FL.carveMaze = function (W) {
    const Tr = FL.terrain, MZ = Tr.MAZE, n = MZ.n, cs = MZ.cell, half = n * cs / 2, open = [];
    const DIRS = [['N', -1, 0, 'S'], ['E', 0, 1, 'W'], ['S', 1, 0, 'N'], ['W', 0, -1, 'E']];
    for (let r = 0; r < n; r++) { open[r] = []; for (let c = 0; c < n; c++) open[r][c] = { N: false, E: false, S: false, W: false, seen: false }; }
    const stack = [[0, 0]]; open[0][0].seen = true;       // depth-first carve: a perfect maze, so the left-hand rule always gets there
    while (stack.length) {
      const r = stack[stack.length - 1][0], c = stack[stack.length - 1][1];
      const opts = DIRS.filter((d) => { const rr = r + d[1], cc = c + d[2]; return rr >= 0 && cc >= 0 && rr < n && cc < n && !open[rr][cc].seen; });
      if (!opts.length) { stack.pop(); continue; }
      const d = opts[(Tr.rnd() * opts.length) | 0];
      open[r][c][d[0]] = true; open[r + d[1]][c + d[2]][d[3]] = true; open[r + d[1]][c + d[2]].seen = true;
      stack.push([r + d[1], c + d[2]]);
    }
    let top = 0;
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) top = Math.max(top, Tr.groundH(MZ.cx - half + i / 6 * n * cs, MZ.cz - half + j / 6 * n * cs));
    const m = W.maze = {
      n: n, cs: cs, half: half, cx: MZ.cx, cz: MZ.cz, top: top + 1.2, floor: top + 1.26, open: open, lineW: 0.5, start: [0, 0], goal: [n - 1, n - 1],
      cell: (r, c) => [MZ.cx - half + (c + 0.5) * cs, MZ.cz - half + (r + 0.5) * cs],
      at: (x, z) => [Tr.clamp(Math.floor((z - (MZ.cz - half)) / cs), 0, n - 1), Tr.clamp(Math.floor((x - (MZ.cx - half)) / cs), 0, n - 1)],
      onLine(x, z) {                                      // what a reflectance sensor over this point would see
        const lx = x - (MZ.cx - half), lz = z - (MZ.cz - half);
        if (lx < 0 || lz < 0 || lx >= n * cs || lz >= n * cs) return false;
        const c = Math.floor(lx / cs), r = Math.floor(lz / cs), u = lx - (c + 0.5) * cs, v = lz - (r + 0.5) * cs, w = m.lineW / 2, o = open[r][c];
        if (r === n - 1 && c === n - 1 && Math.abs(u) < 1.5 && Math.abs(v) < 1.5) return true;       // the finish box is solid white
        if (Math.abs(u) <= w && Math.abs(v) <= w) return true;
        if (Math.abs(v) <= w) return u > 0 ? o.E : o.W;
        if (Math.abs(u) <= w) return v > 0 ? o.S : o.N;
        return false;
      }
    };
  };

  // ---------------------------------------------------------------- playthings
  FL.buildPlay = function (scene, W) {
    const T = FL.T, M = FL.mats, K = FL.kit, Tr = FL.terrain, Ph = FL.physics, tx = FL.tex, anims = FL.anims, PADS = Tr.PADS, HOME = Tr.HOME;

    // ---- line maze on a raised deck: white line on a dark floor, low kerbs so you can see the whole track
    {
      const mz = W.maze, n = mz.n, cs = mz.cs, half = mz.half, size = n * cs, mb = new K.Batch();
      mb.box(M.concrete, size + 4, 16, size + 4, 0, -8.06, 0, { r: 0.06 }).box(M.matte, size + 2.6, 0.12, size + 2.6, 0, 0, 0, { r: 0 });
      const kerb = (x, z, horiz) => {
        const len = cs + 0.36, w = horiz ? len : 0.36, dp = horiz ? 0.36 : len;
        mb.box(M.paper, w, 0.7, dp, x, 0.41, z, { r: 0.08 });
        Ph.fixed({ s: 'box', a: w / 2, b: 0.5, c: dp / 2, p: [mz.cx + x, mz.top + 0.45, mz.cz + z], f: 0.1 });
      };
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        const x = (c + 0.5) * cs - half, z = (r + 0.5) * cs - half, o = mz.open[r][c];
        if (!o.N) kerb(x, z - cs / 2, true);
        if (!o.W) kerb(x - cs / 2, z, false);
        if (r === n - 1) kerb(x, z + cs / 2, true);
        if (c === n - 1) kerb(x + cs / 2, z, false);
        if (o.E) mb.box(M.white, cs + mz.lineW, 0.02, mz.lineW, x + cs / 2, 0.075, z, { r: 0 });
        if (o.S) mb.box(M.white, mz.lineW, 0.02, cs + mz.lineW, x, 0.075, z + cs / 2, { r: 0 });
      }
      const gq = [(n - 0.5) * cs - half, (n - 0.5) * cs - half], sq = [0.5 * cs - half, 0.5 * cs - half];
      mb.box(M.white, 3, 0.02, 3, gq[0], 0.078, gq[1], { r: 0 }).box(M.signal, 2.4, 0.02, 0.5, sq[0], 0.078, sq[1] - 1.7, { r: 0 });
      mb.cyl(M.dark, 0.09, 0.11, 4, -6, 2, half + 2.6).cyl(M.dark, 0.09, 0.11, 4, 6, 2, half + 2.6).board('MAZE RUN', 0, 3.6, half + 2.6, 11.6, 0.8, 0, { w: 1024, h: 80 });
      const mg = mb.build(); mg.position.set(mz.cx, mz.top, mz.cz); scene.add(mg);
      Ph.fixed({ s: 'box', a: size / 2 + 2, b: 8, c: size / 2 + 2, p: [mz.cx, mz.floor - 8, mz.cz], f: 0.6 });
      const flag = new T.Mesh(new T.OctahedronGeometry(0.8), M.glowSignal); scene.add(flag);
      const g = mz.cell(n - 1, n - 1);
      anims.push((t) => { flag.position.set(g[0], mz.floor + 3.2 + Math.sin(t * 2) * 0.3, g[1]); flag.rotation.y = t * 1.5; });
      const model = FL.buildBot(); model.scale.setScalar(1.5); scene.add(model);
      const s = mz.cell(0, 0);
      const h = Ph.body({ s: 'cyl', a: 0.3, b: 0.95, p: [s[0], mz.floor + 0.32, s[1]], m: 0.6, f: 0, e: 0, lin: 0, ang: 0, lock: true, awake: true, tag: 'bot' });
      mz.bot = { h: h, model: model, x: s[0], z: s[1], yaw: 0, speed: 0 };
      W.blobs.push({ x: mz.cx, z: mz.cz, r: half + 5, top: mz.top + 2 });
    }

    // ---- payload: a crate on a stand, three bullseye platforms to deliver it to
    {
      const st = Tr.STAND, sy = Tr.groundH(st.x, st.z), sb = new K.Batch();
      sb.lathe(M.concrete, [[0, 0], [2.6, 0], [2.4, 0.5], [1.5, 0.7], [1.4, 1.1], [0, 1.1]], 0, 0, 0, { seg: 40 }).cyl(M.hazard, 1.46, 1.46, 0.3, 0, 0.9, 0, { seg: 40 });
      const sg = sb.build(); sg.position.set(st.x, sy, st.z); scene.add(sg);
      Ph.fixed({ s: 'cyl', a: 0.55, b: 1.5, p: [st.x, sy + 0.55, st.z] });
      const cb = new K.Batch(); cb.box(M.wood, 1.44, 1.44, 1.44, 0, 0, 0, { r: 0.05 }).box(M.signal, 1.5, 0.36, 1.5, 0, 0, 0, { r: 0.02 }).tor(M.steel, 0.2, 0.05, 0, 0.84, 0, { ts: 8, rs: 20 });
      for (let sx = -1; sx <= 1; sx += 2) for (let sz = -1; sz <= 1; sz += 2) cb.box(M.ink, 0.14, 1.5, 0.14, sx * 0.69, 0, sz * 0.69, { r: 0.02 });
      const crate = cb.build(); scene.add(crate);
      const h = Ph.body({ s: 'box', a: 0.74, b: 0.74, c: 0.74, p: [st.x, sy + 1.86, st.z], m: 0.35, f: 0.9, e: 0.25, ang: 0.8, obj: crate, tag: 'payload' });
      const rope = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 1, 6), M.matte); rope.visible = false; scene.add(rope);
      const bull = K.std(0xffffff, { map: tx.bullseye(), roughness: 0.8 }), targets = [];
      Tr.TARGETS.forEach((d) => {
        let top = Tr.groundH(d[1], d[2]);
        for (let a = 0; a < 8; a++) top = Math.max(top, Tr.groundH(d[1] + Math.cos(a * 0.785) * 7, d[2] + Math.sin(a * 0.785) * 7));
        top += 0.5;
        const tb = new K.Batch(); tb.lathe(M.ink, [[0, -12], [8.2, -12], [7.9, -0.3], [7.5, 0], [0, 0]], 0, 0, 0, { seg: 56 }).plane(bull, 14.8, 14.8, 0, 0.03, 0, { rx: -PI / 2 });
        const tg = tb.build({ cast: false }); tg.position.set(d[1], top, d[2]); scene.add(tg);
        Ph.fixed({ s: 'cyl', a: 6, b: 7.8, p: [d[1], top - 6, d[2]], f: 0.9 });
        W.blobs.push({ x: d[1], z: d[2], r: 9, top: top + 1 });
        targets.push({ name: d[0], x: d[1], z: d[2], y: top });
      });
      W.payload = { state: 'idle', h: h, crate: crate, rope: rope, joint: null, target: null, targets: targets, t: 0 };
    }

    // ---- drone soccer: push the ball into the goal
    {
      const F = Tr.FIELD, gx = F.x + F.w / 2 - 2, gb = new K.Batch();
      const lines = new T.Mesh(new T.PlaneGeometry(F.w, F.d), new T.MeshBasicMaterial({ map: tx.pitch(), transparent: true, depthWrite: false }));
      lines.rotation.x = -PI / 2; lines.position.set(F.x, F.h + 0.09, F.z); scene.add(lines);
      gb.cyl(M.white, 0.22, 0.22, 6, 0, 3, -6).cyl(M.white, 0.22, 0.22, 6, 0, 3, 6).cyl(M.white, 0.22, 0.22, 12.4, 0, 6, 0, { rx: PI / 2 });
      gb.cyl(M.white, 0.1, 0.1, 6, 3.4, 3, -6, { seg: 8 }).cyl(M.white, 0.1, 0.1, 6, 3.4, 3, 6, { seg: 8 }).cyl(M.white, 0.1, 0.1, 12.2, 3.4, 6, 0, { rx: PI / 2, seg: 8 });
      for (let k = 0; k <= 6; k++) gb.cyl(M.white, 0.03, 0.03, 6, 3.4, 3, -6 + k * 2, { seg: 5 }).cyl(M.white, 0.03, 0.03, 3.4, 1.7, 6, -6 + k * 2, { rz: PI / 2, seg: 5 });
      for (let k = 1; k <= 2; k++) gb.cyl(M.white, 0.03, 0.03, 12, 3.4, k * 2, 0, { rx: PI / 2, seg: 5 });
      const gg = gb.build(); gg.position.set(gx, F.h, F.z); scene.add(gg);
      [-6, 6].forEach((z) => { Ph.fixed({ s: 'cyl', a: 3, b: 0.25, p: [gx, F.h + 3, F.z + z] }); Ph.fixed({ s: 'box', a: 1.7, b: 3, c: 0.12, p: [gx + 1.7, F.h + 3, F.z + z] }); });
      Ph.fixed({ s: 'box', a: 0.25, b: 0.25, c: 6.2, p: [gx, F.h + 6, F.z] }); Ph.fixed({ s: 'box', a: 0.12, b: 3, c: 6, p: [gx + 3.4, F.h + 3, F.z] }); Ph.fixed({ s: 'box', a: 1.7, b: 0.12, c: 6, p: [gx + 1.7, F.h + 6, F.z] });
      const sb = new K.Batch(); sb.cyl(M.dark, 0.09, 0.11, 4, -7.2, 2, 0).cyl(M.dark, 0.09, 0.11, 4, 7.2, 2, 0).board('DRONE SOCCER', 0, 3.6, 0, 13.8, 0.8, 0, { w: 1024, h: 72 });
      const sg = sb.build(); sg.position.set(F.x, F.h, F.z - F.d / 2 - 3); scene.add(sg);
      const bb = new K.Batch(); bb.sph(M.white, 2, 0, 0, 0, { ws: 40 }).tor(M.signal, 2.0, 0.07, 0, 0, 0, {}).tor(M.signal, 2.0, 0.07, 0, 0, 0, { rx: PI / 2 }).tor(M.ink, 2.0, 0.07, 0, 0, 0, { ry: PI / 2 });
      const ball = bb.build(); scene.add(ball);
      const h = Ph.body({ s: 'ball', a: 2, p: [F.x - 6, F.h + 2.05, F.z], m: 0.3, f: 0.6, e: 0.6, lin: 0.25, ang: 0.5, obj: ball, tag: 'ball' });
      W.soccer = { h: h, x0: gx + 0.6, x1: gx + 3.4, z0: F.z - 5.8, z1: F.z + 5.8, y1: F.h + 6, cool: 0 };
    }

    // ---- crates to knock over (one instanced mesh) and traffic cones
    {
      const wd = tx.wood(), crM = K.std(0xffffff, { map: wd.map, normalMap: wd.normalMap, roughness: 0.8 }), spots = [];
      const wp = PADS[2], bx = wp.x - wp.dz * 18, bz = wp.z + wp.dx * 18;                         // a pyramid beside the workshop pad
      for (let row = 0; row < 4; row++) for (let k = 0; k < 4 - row; k++) { const o = (k - (3 - row) / 2) * 1.7; spots.push({ p: [bx + wp.dx * o, wp.h + 0.82 + row * 1.62, bz + wp.dz * o], ry: wp.lyaw, tint: 0 }); }
      const hx = HOME.x - HOME.dx * 17, hz = HOME.z - HOME.dz * 17;                              // a wall in front of Home Base to fly through
      for (let row = 0; row < 3; row++) for (let k = 0; k < 4; k++) { const o = (k - 1.5) * 1.7; spots.push({ p: [hx - HOME.dz * o, HOME.h + 0.82 + row * 1.62, hz + HOME.dx * o], ry: HOME.lyaw, tint: 1 }); }
      const inst = new T.InstancedMesh(new FL.FX.RoundedBox(1.6, 1.6, 1.6, 2, 0.08), crM, spots.length);
      inst.castShadow = inst.receiveShadow = true; inst.frustumCulled = false; scene.add(inst);
      const tints = [new T.Color(1, 1, 1), new T.Color(1.25, 1.12, 0.92)];
      W.crates = spots.map((s, i) => {
        const o = new T.Object3D(); o.position.set(s.p[0], s.p[1], s.p[2]); o.rotation.y = s.ry; o.updateMatrix(); inst.setMatrixAt(i, o.matrix); inst.setColorAt(i, tints[s.tint]);
        const h = Ph.body({ s: 'box', a: 0.8, b: 0.8, c: 0.8, p: s.p, ry: s.ry, m: 0.3, f: 0.7, e: 0.1, ang: 0.5, obj: o, tag: 'crate' });
        h.onSync = (ob) => { ob.updateMatrix(); inst.setMatrixAt(i, ob.matrix); inst.instanceMatrix.needsUpdate = true; };
        return h;
      });
      const cb = new K.Batch(); cb.lathe(M.signal, [[0.32, -0.38], [0.07, 0.42], [0, 0.44]], 0, 0, 0, { seg: 16 }).box(M.signal, 0.74, 0.06, 0.74, 0, -0.41, 0, { r: 0 });
      const cg = cb.build().children[0].geometry, cones = new T.InstancedMesh(cg, M.signal, 6);
      cones.castShadow = true; cones.frustumCulled = false; scene.add(cones);
      W.cones = [];
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * 2 * PI + 0.5, x = HOME.x + Math.cos(a) * 13.6, z = HOME.z + Math.sin(a) * 13.6, o = new T.Object3D();
        o.position.set(x, HOME.h + 0.44, z); o.updateMatrix(); cones.setMatrixAt(k, o.matrix);
        const h = Ph.body({ s: 'cone', a: 0.44, b: 0.34, p: [x, HOME.h + 0.45, z], m: 0.08, f: 0.8, e: 0.2, ang: 0.6, obj: o, tag: 'cone' });
        h.onSync = (ob) => { ob.updateMatrix(); cones.setMatrixAt(k, ob.matrix); cones.instanceMatrix.needsUpdate = true; };
        W.cones.push(h);
      }
    }
  };

  // ---------------------------------------------------------------- atmosphere
  FL.buildAir = function (scene, W) {
    const T = FL.T, N = FL.TSL, K = FL.kit, Tr = FL.terrain, d0 = new T.Object3D();

    // ---- grass: one triangle per blade, 150 x 150 m of it that wraps around the camera. Height and where it may
    //      grow come from the terrain data texture; wind and the drone's prop wash bend it in the vertex shader.
    {
      const MAX = 150000, S = 150, pos = new Float32Array(MAX * 9), rn = new Float32Array(MAX * 9);
      for (let i = 0; i < MAX; i++) {
        const x = Math.random() * S, z = Math.random() * S, a = Math.random(), b = Math.random(), c = Math.random();
        for (let k = 0; k < 3; k++) { const o = (i * 3 + k) * 3; pos[o] = x; pos[o + 2] = z; rn[o] = a; rn[o + 1] = b; rn[o + 2] = c; }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aRnd', new T.BufferAttribute(rn, 3));
      g.boundingSphere = new T.Sphere(new T.Vector3(), 1e5);
      const uCen = N.uniform(new T.Vector2()), uDrone = N.uniform(new T.Vector3(0, 999, 0)), uWash = N.uniform(0);
      const vi = N.vertexIndex.toFloat().mod(3), tip = N.varying(N.step(vi, 0.5)), vTint = N.varying(N.float(0));   // vertex 0 of each triangle is the tip
      const aRnd = N.attribute('aRnd', 'vec3'), base = N.positionGeometry, half = S * 0.5;
      const m = new T.MeshStandardNodeMaterial({ roughness: 1, side: T.DoubleSide });
      m.positionNode = N.Fn(() => {
        const wx = N.mod(base.x.sub(uCen.x).add(half), S).sub(half).add(uCen.x).toVar();      // each blade keeps its world position until it wraps to the far side
        const wz = N.mod(base.z.sub(uCen.y).add(half), S).sub(half).add(uCen.y).toVar();
        const data = N.texture(W.dataTex, N.vec2(wx, wz).div(Tr.SIZE).add(0.5)).toVar();
        const fade = N.smoothstep(half * 0.7, half, N.vec2(wx, wz).sub(uCen).length()).oneMinus();
        const grow = N.smoothstep(0.35, 0.8, data.g).mul(fade).toVar();
        const h = aRnd.x.mul(0.9).add(0.7).mul(grow).mul(data.b.mul(0.6).add(0.7)).toVar();
        const ang = N.atan(N.cameraPosition.x.sub(wx), N.cameraPosition.z.sub(wz)).add(aRnd.z.sub(0.5).mul(0.9)).toVar();   // face the camera, roughly
        const side = N.step(0.5, vi).mul(vi.mul(2).sub(3)).mul(aRnd.y.mul(0.1).add(0.14)).mul(grow).toVar();
        const gust = N.sin(wx.mul(0.11).add(wz.mul(0.07)).add(N.time.mul(1.7))).mul(0.5).add(N.sin(N.time.mul(3.1).add(aRnd.z.mul(6.283))).mul(0.25)).toVar();
        const bend = tip.mul(h).mul(0.36).toVar();
        const dv = N.vec2(wx, wz).sub(uDrone.xz).toVar(), dl = dv.length().max(0.001).toVar();
        const wash = N.smoothstep(2.5, 11, dl).oneMinus().mul(uWash).mul(tip).mul(h).toVar();   // blown flat under the drone
        vTint.assign(data.b);
        return N.vec3(
          wx.add(N.cos(ang).mul(side)).add(gust.mul(bend)).add(dv.x.div(dl).mul(wash).mul(0.9)),
          data.r.sub(0.06).add(tip.mul(h)).sub(wash.mul(0.65)),
          wz.sub(N.sin(ang).mul(side)).add(gust.mul(bend).mul(0.6)).add(dv.y.div(dl).mul(wash).mul(0.9)));
      })();
      m.normalNode = N.transformNormalToView(N.vec3(0, 1, 0));
      m.colorNode = N.mix(N.color(0x3c6a38), N.color(0xa8c468), tip).mul(vTint.mul(0.5).add(0.75));
      const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);
      W.grass = {
        max: MAX,
        set(n) { g.setDrawRange(0, Math.min(MAX, n) * 3); mesh.visible = n > 0; },
        update(cx, cz, d, wash) { uCen.value.set(cx, cz); uDrone.value.set(d.x, d.y, d.z); uWash.value = wash; }
      };
    }

    // ---- clouds: every puff is an instance. A few sit low enough for Easy mode to fly through; all of them
    //      are pushed aside and thinned by the drone, then drift back together.
    {
      const list = []; let total = 0;
      for (let i = 0; i < 20; i++) {
        const low = i < 5, sc = low ? 0.55 : 1, n = 5 + ((Math.random() * 4) | 0);
        const c = { x: low ? Math.random() * 400 - 200 : Math.random() * 1000 - 500, y: low ? 31 + Math.random() * 12 : 85 + Math.random() * 55, z: low ? Math.random() * 400 - 200 : Math.random() * 1000 - 500, v: 2 + Math.random() * 3, puffs: [] };
        for (let t = 0; low && t < 40 && Tr.ALLPADS.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < 60); t++) { c.x = Math.random() * 400 - 200; c.z = Math.random() * 400 - 200; }   // never parked on a pad
        for (let k = 0; k < n; k++) c.puffs.push({ ox: ((k - n / 2) * 8 + Math.random() * 4) * sc, oy: Math.random() * 3 * sc, oz: (Math.random() * 8 - 4) * sc, sx: (8 + Math.random() * 8) * sc, sy: (3.5 + Math.random() * 3) * sc, sz: (6 + Math.random() * 5) * sc, dx: 0, dy: 0, dz: 0, k: 1 });
        total += n; list.push(c);
      }
      const inst = new T.InstancedMesh(new T.SphereGeometry(1, 20, 14), K.std(0xffffff, { roughness: 1 }), total);
      inst.frustumCulled = false; scene.add(inst);
      W.clouds = {
        update(dt, px, py, pz, speed) {                   // returns how deep inside a cloud the drone is, 0..1
          let idx = 0, inside = 0;
          for (let i = 0; i < list.length; i++) {
            const c = list[i]; c.x += c.v * dt; if (c.x > 540) c.x = -540;
            for (let j = 0; j < c.puffs.length; j++) {
              const p = c.puffs[j], wx = c.x + p.ox + p.dx, wy = c.y + p.oy + p.dy, wz = c.z + p.oz + p.dz;
              const ex = wx - px, ey = wy - py, ez = wz - pz, dist = Math.hypot(ex, ey * 1.6, ez), reach = p.sx * 0.9 + 7;
              if (dist < reach) {
                const f = 1 - dist / reach, s = (20 + speed * 0.6) * f * dt / Math.max(dist, 0.5);
                p.dx += ex * s; p.dy += ey * s * 0.5; p.dz += ez * s; p.k += (0.4 - p.k) * Math.min(1, dt * 3 * f);
                if (f > inside) inside = f;
              } else { const r = Math.min(1, dt * 0.22); p.dx -= p.dx * r; p.dy -= p.dy * r; p.dz -= p.dz * r; p.k += (1 - p.k) * Math.min(1, dt * 0.2); }
              d0.position.set(wx, wy, wz); d0.scale.set(p.sx * p.k, p.sy * p.k, p.sz * p.k); d0.updateMatrix(); inst.setMatrixAt(idx++, d0.matrix);
            }
          }
          inst.instanceMatrix.needsUpdate = true;
          return inside;
        }
      };
    }

    // ---- birds: three flocks circling over the island and a few gulls along the coast. They scatter from the drone.
    {
      const BN = 44, parts = FL.nature.birdParts(), bm = K.std(0xffffff, { roughness: 0.85, side: T.DoubleSide });
      const bodies = new T.InstancedMesh(parts.body, bm, BN), wings = new T.InstancedMesh(parts.wing, bm, BN * 2), db = new T.Object3D();
      db.rotation.order = 'YXZ'; bodies.frustumCulled = wings.frustumCulled = false; scene.add(bodies, wings);
      const flocks = [{ cx: -60, cz: 40, r: 70, y: 44, w: 0.16, n: 14, col: 0x2a2824 }, { cx: 120, cz: -40, r: 55, y: 52, w: -0.2, n: 12, col: 0x2a2824 },
                      { cx: 20, cz: 160, r: 60, y: 40, w: 0.18, n: 10, col: 0x3a332c }, { cx: 0, cz: 0, r: 262, y: 24, w: 0.045, n: 8, col: 0xf2efe8 }];
      const birds = [], col = new T.Color();
      flocks.forEach((f) => { for (let k = 0; k < f.n; k++) birds.push({ f: f, a0: Math.random() * (f.r > 200 ? 6.28 : 0.6), off: (Math.random() - 0.5) * 20, oy: (Math.random() - 0.5) * 9, flap: 7 + Math.random() * 3, ph: Math.random() * 6.28, sx: 0, sy: 0, sz: 0, panic: 0, size: f.r > 200 ? 2.1 : 1.5 }); });
      birds.forEach((b, i) => { col.setHex(b.f.col); bodies.setColorAt(i, col); wings.setColorAt(i * 2, col); wings.setColorAt(i * 2 + 1, col); });
      W.birds = {
        flocks: flocks,
        update(t, dt, px, py, pz) {
          for (let i = 0; i < birds.length; i++) {
            const b = birds[i], f = b.f, a = t * f.w + b.a0, R = f.r + b.off + Math.sin(t * 0.3 + b.ph) * 4, sg = f.w > 0 ? 1 : -1;
            const x = f.cx + Math.cos(a) * R + b.sx, y = f.y + b.oy + Math.sin(t * 0.7 + b.ph) * 2 + b.sy, z = f.cz + Math.sin(a) * R + b.sz;
            const ex = x - px, ey = y - py, ez = z - pz, dist = Math.hypot(ex, ey, ez);
            if (dist < 30) { const k = (30 - dist) * 2.4 * dt / Math.max(dist, 1); b.sx += ex * k; b.sy += ey * k * 0.6 + dt * 4; b.sz += ez * k; b.panic = 1; }
            else { const r = Math.min(1, dt * 0.3); b.sx -= b.sx * r; b.sy -= b.sy * r; b.sz -= b.sz * r; b.panic *= 1 - Math.min(1, dt * 0.8); }
            const gliding = b.panic < 0.2 && Math.sin(t * 0.4 + b.ph) > 0.72, fl = gliding ? 0.18 : Math.sin(t * b.flap * (1 + b.panic * 0.8) + b.ph) * 0.75;
            const yaw = Math.atan2(Math.sin(a) * sg, -Math.cos(a) * sg), bank = -0.3 * sg;
            db.position.set(x, y + (gliding ? 0 : Math.sin(t * b.flap + b.ph) * 0.12), z); db.scale.setScalar(b.size);
            db.rotation.set(0, yaw, bank); db.updateMatrix(); bodies.setMatrixAt(i, db.matrix);
            db.rotation.set(0, yaw, bank + fl); db.updateMatrix(); wings.setMatrixAt(i * 2, db.matrix);
            db.scale.set(-b.size, b.size, b.size); db.rotation.set(0, yaw, bank - fl); db.updateMatrix(); wings.setMatrixAt(i * 2 + 1, db.matrix);
          }
          bodies.instanceMatrix.needsUpdate = wings.instanceMatrix.needsUpdate = true;
        }
      };
    }

    // ---- motes drifting in the air, for depth
    {
      const NM = 260, base = new Float32Array(NM * 3), mm = new T.Matrix4();
      for (let i = 0; i < NM * 3; i++) base[i] = Math.random() * 120;
      const inst = new T.InstancedMesh(new T.IcosahedronGeometry(0.07, 0), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }), NM);
      inst.frustumCulled = false; scene.add(inst);
      W.motes = {
        mesh: inst,
        update(t, cp) {
          for (let i = 0; i < NM; i++) {
            const bx = base[i * 3] + t * 2.4, by = base[i * 3 + 1] * 0.4 + Math.sin(t * 0.6 + i) * 1.5, bz = base[i * 3 + 2] + t * 0.8;
            mm.makeTranslation(cp.x + ((bx - cp.x) % 120 + 120) % 120 - 60, cp.y + ((by - cp.y) % 48 + 48) % 48 - 24, cp.z + ((bz - cp.z) % 120 + 120) % 120 - 60);
            inst.setMatrixAt(i, mm);
          }
          inst.instanceMatrix.needsUpdate = true;
        }
      };
    }
  };
})();
