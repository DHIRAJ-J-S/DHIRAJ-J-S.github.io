/* Flight Log · assembling the island: lights, sky, terrain, places, forest, gates, water.
   Everything solid also gets a collision shape here, so what you see is what you can hit. */
(function () {
  'use strict';
  const FL = window.FL = window.FL || {};

  FL.buildWorld = async function (scene, stage) {
    const T = FL.T, N = FL.TSL, M = FL.mats, K = FL.kit, Tr = FL.terrain, Ph = FL.physics, tx = FL.tex, C = FL.C, PI = Math.PI;
    const PADS = Tr.PADS, ALLPADS = Tr.ALLPADS, FENCE_R = Tr.FENCE_R, SIZE = Tr.SIZE, SEG = Tr.SEG, clamp = Tr.clamp, sst = Tr.sst;
    const W = FL.W = { blobs: [], gates: [], signals: [], kiosks: [], treeChunks: [] };
    const anims = FL.anims, d0 = new T.Object3D(), qa = new T.Quaternion(), qb = new T.Quaternion(), ea = new T.Euler(0, 0, 0, 'YXZ'), va = new T.Vector3();

    // ---------- lights
    scene.add(new T.HemisphereLight(0xffffff, 0xb5a98c, 1.5));
    const sun = W.sunL = new T.DirectionalLight(0xfff1dc, 2.6); sun.position.set(140, 180, -90); sun.castShadow = true;
    const sh = sun.shadow; sh.mapSize.set(4096, 4096);
    sh.camera.left = sh.camera.bottom = -120; sh.camera.right = sh.camera.top = 120; sh.camera.near = 20; sh.camera.far = 520;
    sh.bias = -0.0006; sh.normalBias = 0.5; sh.radius = 3;
    scene.add(sun, sun.target);

    // ---------- sky dome and sun; the same dome is baked into the environment map that lights metal and water
    {
      const g = new T.SphereGeometry(2200, 64, 48), pos = g.attributes.position, col = new Float32Array(pos.count * 3);
      const horizon = new T.Color('#f4dfc3'), mid = new T.Color('#b9d2e2'), top = new T.Color('#5f9bd0'), c = new T.Color();
      for (let i = 0; i < pos.count; i++) {
        const t = clamp(pos.getY(i) / 2200, 0, 1);
        if (t < 0.22) c.copy(horizon).lerp(mid, t / 0.22); else c.copy(mid).lerp(top, (t - 0.22) / 0.78);
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new T.BufferAttribute(col, 3));
      W.sky = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false }));
      const disc = new T.Mesh(new T.SphereGeometry(70, 32, 16), FL.glow(new T.MeshBasicMaterial({ fog: false }), 0xfff3d6, 2.6));
      disc.position.set(900, 520, -1500); W.sky.add(disc);
      scene.add(W.sky);
      try { const pm = new T.PMREMGenerator(FL.renderer), es = new T.Scene(); es.add(W.sky.clone()); scene.environment = pm.fromScene(es, 0.03).texture; scene.environmentIntensity = 0.9; }
      catch (err) { console.warn('Flight Log: no environment lighting', err); }
    }

    await stage('Shaping the terrain');
    const lay = W.layout = Tr.buildLayout();
    FL.carveMaze(W);                                       // uses the same seeded sequence, so it must come right after the layout

    // ---------- terrain mesh: smooth, vertex-coloured, with a fine normal map for close-up detail
    {
      const g = new T.PlaneGeometry(SIZE, SIZE, SEG, SEG); g.rotateX(-PI / 2);
      const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new T.Color(), F = Tr.FIELD;
      const sand = new T.Color('#dccb9f'), seabed = new T.Color('#8fae9c'), g1 = new T.Color('#7fa056'), g2 = new T.Color('#688c4c'), g3 = new T.Color('#9db265'),
            rock = new T.Color('#8c877b'), snow = new T.Color('#f3efe6'), soil = new T.Color('#cdbf98'), turfA = new T.Color('#86ad5c'), turfB = new T.Color('#79a152');
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), h = Tr.groundH(x, z);
        p.setY(i, h);
        const gx = (Tr.groundH(x + 1.2, z) - Tr.groundH(x - 1.2, z)) / 2.4, gz = (Tr.groundH(x, z + 1.2) - Tr.groundH(x, z - 1.2)) / 2.4;
        const ny = 1 / Math.sqrt(1 + gx * gx + gz * gz);
        const v = Math.sin(x * 0.05) * Math.cos(z * 0.06) * 0.5 + Math.sin(x * 0.19 + z * 0.13) * 0.25 + 0.5;
        c.copy(g2).lerp(g1, sst(0.25, 0.6, v)).lerp(g3, sst(0.62, 0.95, v));
        c.lerp(sand, 1 - sst(0.9, 2.4, h)).lerp(seabed, 1 - sst(-1.6, -0.2, h)).lerp(rock, 1 - sst(0.74, 0.88, ny)).lerp(snow, sst(24, 30, h) * sst(0.6, 0.8, ny));
        for (let k = 0; k < ALLPADS.length; k++) { const d = Math.hypot(x - ALLPADS[k].x, z - ALLPADS[k].z); if (d < 30) c.lerp(soil, 1 - sst(16, 30, d)); }
        if (Math.abs(x - F.x) < F.w / 2 + 1.5 && Math.abs(z - F.z) < F.d / 2 + 1.5) c.copy((Math.floor((x - F.x + 100) / 4.5) & 1) ? turfA : turfB);   // mown stripes on the pitch
        const s = Math.sin(i * 12.9898) * 43758.5453, j = 0.97 + 0.06 * (s - Math.floor(s));
        col[i * 3] = c.r * j; col[i * 3 + 1] = c.g * j; col[i * 3 + 2] = c.b * j;
      }
      g.setAttribute('color', new T.BufferAttribute(col, 3));
      g.computeVertexNormals();
      const gn = tx.ground(); gn.repeat.set(64, 64);
      const land = new T.Mesh(g, K.std(0xffffff, { vertexColors: true, roughness: 0.94, normalMap: gn, normalScale: new T.Vector2(0.45, 0.45) }));
      land.receiveShadow = true; scene.add(land);
    }

    // ---------- places: a helper that builds one, parks it in the world and registers its collision shapes
    const place = (id, x, y, z, yaw, pad, extra) => {
      const lm = new T.Group(); lm.position.set(x, y, z); lm.rotation.y = yaw;
      const L = Object.assign({ g: lm, pad: pad, scene: scene, col: [], top: 8, r: 10, anim: (fn) => anims.push(fn),
        sub: (bt, sx, sy, sz) => { const q = bt.build(); q.position.set(sx, sy, sz); lm.add(q); return q; } }, extra || {});
      const bt = new K.Batch(); FL.places[id](bt, L); lm.add(bt.build()); scene.add(lm);
      lm.updateMatrixWorld(true);
      L.col.forEach((c) => {
        va.set(c.p[0], c.p[1], c.p[2]); lm.localToWorld(va); qa.copy(lm.quaternion);
        if (c.e) { ea.set(c.e[0], c.e[1], c.e[2]); qa.multiply(qb.setFromEuler(ea)); }
        Ph.fixed({ s: c.s, a: c.a, b: c.b, c: c.c, p: [va.x, va.y, va.z], q: [qa.x, qa.y, qa.z, qa.w] });
      });
      return L;
    };

    await stage('Building the places');
    const beamG = new T.CylinderGeometry(0.4, 1.6, 150, 18, 1, true), gemG = new T.OctahedronGeometry(1.7), padG = new T.CircleGeometry(9.7, 64);
    ALLPADS.forEach((p) => {
      const pb = new K.Batch();                           // concrete pad with a bevelled lip and edge lights
      pb.lathe(M.concrete, [[0, 0], [10.6, 0], [10.6, 0.25], [10.15, 0.62], [9.72, 0.7], [0, 0.7]], 0, 0, 0, { seg: 72 });
      for (let k = 0; k < 12; k++) { const a = k / 12 * 2 * PI; pb.sph(M.glowSignal, 0.14, Math.cos(a) * 10.38, 0.47, Math.sin(a) * 10.38); }
      const pg = pb.build({ cast: false }); pg.position.set(p.x, p.h, p.z); scene.add(pg);
      const top = new T.Mesh(padG, K.std(0xffffff, { map: tx.padTop(p.num, p.name), roughness: 0.85 }));
      top.rotation.order = 'YXZ'; top.rotation.set(-PI / 2, Math.atan2(-p.dx, -p.dz), 0); top.position.set(p.x, p.h + 0.705, p.z); top.receiveShadow = true; scene.add(top);
      Ph.fixed({ s: 'cyl', a: 0.35, b: 10.5, p: [p.x, p.h + 0.35, p.z], f: 0.9 });
      p.beamMat = new T.MeshBasicMaterial({ color: C.signal, transparent: true, opacity: 0.2, depthWrite: false, side: T.DoubleSide });
      const beam = new T.Mesh(beamG, p.beamMat); beam.position.set(p.x, p.h + 99, p.z); scene.add(beam);   // starts above the gem, so it never hides the drone on the pad
      p.gemMat = FL.glow(new T.MeshBasicMaterial(), C.signal, 2);
      const gem = new T.Mesh(gemG, p.gemMat); gem.position.set(p.x, p.h + 19, p.z); scene.add(gem);
      if (p.secret) beam.visible = gem.visible = false;   // no beacon: you have to find it
      anims.push((t) => {                                 // hidden when you are close, so it never blocks the view of the pad
        gem.rotation.y = t * 1.4; gem.position.y = p.h + 19 + Math.sin(t * 2 + p.x) * 0.8;
        gem.visible = !p.secret && Math.hypot(FL.flight.d.x - p.x, FL.flight.d.z - p.z) > 28;
      });
      const L = place(p.id, p.lx, p.h, p.lz, p.lyaw, p);
      W.blobs.push({ x: p.lx, z: p.lz, r: L.r, top: p.h + Math.min(L.top, 13) });
      p.focus = new T.Vector3(p.x + p.dx * 9, p.h + 4, p.z + p.dz * 9);
    });
    Tr.SCENERY.forEach((q, i) => place(q[0], q[1], Tr.groundH(q[1], q[2]) - 0.7, q[2], q[4], null, { phase: i * 2.1 }));

    await stage('Setting up the games');
    FL.buildPlay(scene, W);                                // maze, payload, pitch, crates: before the clearance map, they stamp it too
    Tr.buildClearance(lay.trees, W.blobs);

    // ---------- Gate Run: ten rings at cruise height, each on a stand, each with a rim you can clip
    {
      const torG = new T.TorusGeometry(6.2, 0.45, 18, 72), n = Tr.GATES.length;
      Tr.GATES.forEach((q) => {
        const y = Tr.cruiseAt(q.x, q.z), mat = K.std(C.ink, { roughness: 0.4, metalness: 0.2, transparent: true });
        const ring = new T.Mesh(torG, mat); ring.position.set(q.x, y, q.z); ring.castShadow = true; scene.add(ring);
        W.gates.push({ x: q.x, y: y, z: q.z, ring: ring, mat: mat, ground: Math.max(Tr.groundH(q.x, q.z), 0) });
      });
      W.gates.forEach((g, i) => {
        const nx = W.gates[(i + 1) % n], yaw = Math.atan2(nx.x - g.x, nx.z - g.z), hgt = g.y - 6.2 - g.ground;
        g.ring.lookAt(nx.x, g.y, nx.z);
        const sb = new K.Batch(); sb.cyl(M.dark, 0.22, 0.3, hgt, 0, hgt / 2, 0).cyl(M.concrete, 1.3, 1.5, 0.4, 0, 0.2, 0).box(M.hazard, 0.9, 0.9, 0.9, 0, hgt - 0.6, 0);
        const sg = sb.build(); sg.position.set(g.x, g.ground, g.z); sg.rotation.y = yaw; scene.add(sg);
        const rx = Math.cos(yaw), rz = -Math.sin(yaw);
        for (let k = 0; k < 12; k++) {
          const a = k / 12 * 2 * PI;
          qa.setFromAxisAngle(va.set(0, 1, 0), yaw); qb.setFromAxisAngle(va.set(0, 0, 1), a); qa.multiply(qb);
          Ph.fixed({ s: 'box', a: 0.45, b: 1.7, c: 0.45, p: [g.x + Math.cos(a) * 6.2 * rx, g.y + Math.sin(a) * 6.2, g.z + Math.cos(a) * 6.2 * rz], q: [qa.x, qa.y, qa.z, qa.w], e: 0.3 });
        }
      });
    }
    // ---------- signals to collect, at the height Easy mode flies
    {
      const sigG = new T.OctahedronGeometry(0.95);
      Tr.SIGNALS.forEach((q) => {
        const y = Tr.cruiseAt(q.x, q.z), m = new T.Mesh(sigG, FL.glow(new T.MeshBasicMaterial({ transparent: true }), C.signal, 2.2));
        m.position.set(q.x, y, q.z); scene.add(m);
        W.signals.push({ mesh: m, x: q.x, y: y, z: q.z, got: false, pop: 0 });
      });
    }
    // ---------- geofence: a dashed line on the sea and a wall that only shows when you get close
    {
      const pts = [];
      for (let i = 0; i <= 120; i++) { const a = i / 120 * 2 * PI; pts.push(new T.Vector3(Math.cos(a) * FENCE_R, 0.9, Math.sin(a) * FENCE_R)); }
      const line = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineDashedMaterial({ color: C.signal, dashSize: 6, gapSize: 5 }));
      line.computeLineDistances(); scene.add(line);
      W.fenceWall = new T.Mesh(new T.CylinderGeometry(FENCE_R + 2, FENCE_R + 2, 60, 96, 1, true), new T.MeshBasicMaterial({ color: C.signal, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, wireframe: true }));
      W.fenceWall.position.y = 26; scene.add(W.fenceWall);
    }
    // ---------- link tokens by the Comms Tower: fly up to one and press Space
    {
      const cp = PADS[6];
      [['GitHub', 'Open GitHub ↗', -19, 6, 'https://github.com/DHIRAJ-J-S'], ['LinkedIn', 'Open LinkedIn ↗', 19, 6, 'https://www.linkedin.com/in/dhiraj-j-s-404c'], ['Email', 'Write an email ↗', 0, 22, 'mailto:jsdhiraj2007@gmail.com']].forEach((d, i) => {
        const x = cp.x + d[2], z = cp.z + d[3], y = Tr.groundH(x, z);
        const kb = new K.Batch(); kb.lathe(M.ink, [[0, 0], [2.2, 0], [2.2, 0.3], [1.2, 0.6], [1.0, 1.6], [0, 1.6]], 0, 0, 0, { seg: 40 });
        const base = kb.build(); base.position.set(x, y, z); scene.add(base);
        const tb = new K.Batch(); tb.cyl(M.ink, 2.9, 2.9, 0.7, 0, 0, 0, { rx: PI / 2, seg: 64 }).tor(M.signal, 2.95, 0.16, 0, 0, 0, { ts: 10, rs: 64 });
        const tok = tb.build(), fm = new T.MeshBasicMaterial({ map: tx.token(d[0]), transparent: true });
        [1, -1].forEach((s) => { const f = new T.Mesh(new T.PlaneGeometry(4.2, 4.2), fm); f.position.z = s * 0.36; if (s < 0) f.rotation.y = PI; tok.add(f); });
        tok.position.set(x, y + 5.6, z); scene.add(tok);
        anims.push((t) => { tok.rotation.y = t * 0.8 + i * 2; tok.position.y = y + 5.6 + Math.sin(t * 1.8 + i) * 0.4; });
        Ph.fixed({ s: 'cyl', a: 0.8, b: 1.6, p: [x, y + 0.8, z] });
        W.kiosks.push({ x: x, z: z, key: 'link:' + d[0], html: d[1] + ' <kbd data-k="Space">Space</kbd>', run() { if (d[4].indexOf('mailto:') === 0) location.href = d[4]; else window.open(d[4], '_blank', 'noopener'); } });
      });
    }

    await stage('Planting the forest');
    // ---------- trees in a 5 x 5 grid of chunks: each chunk has a detailed and a simple version, and off-screen chunks cull themselves
    {
      const natMat = K.std(0xffffff, { vertexColors: true, roughness: 0.92 });
      const G = { p1: FL.nature.pine(true), p0: FL.nature.pine(false), l1: FL.nature.leafy(true), l0: FL.nature.leafy(false) };
      const TINT = [[1, 1, 1], [0.86, 1, 0.9], [1.08, 1.04, 0.84], [0.82, 0.94, 0.9], [1.12, 1.08, 0.9], [0.94, 0.9, 0.78]].map((q) => new T.Color(q[0], q[1], q[2]));
      const CH = 5, CS = 600 / CH, cells = {};
      lay.trees.forEach((t) => {
        const cx = clamp(Math.floor((t.x + 300) / CS), 0, CH - 1), cz = clamp(Math.floor((t.z + 300) / CS), 0, CH - 1), key = cz * CH + cx + (t.type ? 100 : 0);
        (cells[key] || (cells[key] = { type: t.type, x: -300 + (cx + 0.5) * CS, z: -300 + (cz + 0.5) * CS, list: [] })).list.push(t);
        if (t.type) { Ph.fixed({ s: 'ball', a: 2.9 * t.s, p: [t.x, t.y + 6.3 * t.sy, t.z], f: 0.6 }); Ph.fixed({ s: 'cyl', a: 2.2 * t.sy, b: 0.5 * t.s, p: [t.x, t.y + 2.2 * t.sy, t.z] }); }
        else Ph.fixed({ s: 'cone', a: 4.8 * t.sy, b: 2.25 * t.s, p: [t.x, t.y + 6.3 * t.sy, t.z], f: 0.6 });
      });
      const inst = (geo, list) => {
        const m = new T.InstancedMesh(geo, natMat, list.length);
        list.forEach((t, i) => { d0.position.set(t.x, t.y, t.z); d0.rotation.set(0, t.rot, 0); d0.scale.set(t.s, t.sy, t.s); d0.updateMatrix(); m.setMatrixAt(i, d0.matrix); m.setColorAt(i, TINT[(t.tint * TINT.length) | 0]); });
        m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m);
        return m;
      };
      Object.keys(cells).forEach((k) => { const c = cells[k]; W.treeChunks.push({ x: c.x, z: c.z, hi: inst(c.type ? G.l1 : G.p1, c.list), lo: inst(c.type ? G.l0 : G.p0, c.list) }); });
      W.lod = (cx, cz) => { for (let i = 0; i < W.treeChunks.length; i++) { const ch = W.treeChunks[i], near = Math.hypot(cx - ch.x, cz - ch.z) < 215; ch.hi.visible = near; ch.lo.visible = !near; } };
      const rockM = K.std(0xffffff, { vertexColors: true, roughness: 0.96 });
      [0, 1, 2].forEach((v) => {
        const list = lay.rocks.filter((r) => r.v === v); if (!list.length) return;
        const m = new T.InstancedMesh(FL.nature.rock(v), rockM, list.length);
        list.forEach((r, i) => { d0.position.set(r.x, r.y, r.z); d0.rotation.set(r.rx, r.ry, 0); d0.scale.setScalar(r.s); d0.updateMatrix(); m.setMatrixAt(i, d0.matrix); if (r.s > 1.3) Ph.fixed({ s: 'ball', a: r.s * 0.8, p: [r.x, r.y + r.s * 0.1, r.z] }); });
        m.castShadow = m.receiveShadow = true; scene.add(m);
      });
      const bm = new T.InstancedMesh(FL.nature.bush(), natMat, lay.bushes.length);
      lay.bushes.forEach((q, i) => { d0.position.set(q.x, q.y, q.z); d0.rotation.set(0, q.rot, 0); d0.scale.setScalar(q.s); d0.updateMatrix(); bm.setMatrixAt(i, d0.matrix); bm.setColorAt(i, TINT[(q.tint * TINT.length) | 0]); });
      bm.castShadow = bm.receiveShadow = true; scene.add(bm);
    }

    // ---------- terrain data for shaders: height, where grass may grow, a tint. One texture, read by grass and water.
    {
      const NN = Tr.N, grid = Tr.grid(), data = new Uint16Array(NN * NN * 4), hf = T.DataUtils.toHalfFloat, F = Tr.FIELD;
      for (let j = 0; j < NN; j++) for (let i = 0; i < NN; i++) {
        const x = -SIZE / 2 + i * Tr.CELL, z = -SIZE / 2 + j * Tr.CELL, h = grid[j * NN + i];
        let g = (h > 1.7 && h < 25.5 && Tr.slopeAt(x, z) < 0.8) ? 1 : 0;
        for (let k = 0; k < ALLPADS.length && g; k++) if (Math.hypot(x - ALLPADS[k].x, z - ALLPADS[k].z) < 12.5) g = 0;
        for (let k = 0; k < W.blobs.length && g; k++) if (Math.hypot(x - W.blobs[k].x, z - W.blobs[k].z) < W.blobs[k].r - 1) g = 0;
        if (Math.abs(x - F.x) < F.w / 2 + 2 && Math.abs(z - F.z) < F.d / 2 + 2) g = 0;
        const o = (j * NN + i) * 4;
        data[o] = hf(h); data[o + 1] = hf(g); data[o + 2] = hf(clamp(0.5 + 0.5 * Math.sin(x * 0.07) * Math.cos(z * 0.09) + 0.25 * Math.sin(x * 0.31 + z * 0.23), 0, 1)); data[o + 3] = hf(1);
      }
      W.dataTex = new T.DataTexture(data, NN, NN, T.RGBAFormat, T.HalfFloatType);
      W.dataTex.magFilter = W.dataTex.minFilter = T.LinearFilter; W.dataTex.needsUpdate = true;
    }
    // ---------- sea: waves displaced and shaded on the GPU; colour and foam follow the depth of the seabed
    {
      const P = N.positionLocal, t = N.time;
      const a1 = P.x.mul(0.05).add(t.mul(1.1)), a2 = P.z.mul(0.06).add(t.mul(0.9)), a3 = P.x.add(P.z).mul(0.21).add(t.mul(1.7));
      const r1 = P.x.mul(0.9).add(t.mul(2.3)), r2 = P.z.mul(1.3).sub(t.mul(1.9));
      const wm = new T.MeshStandardNodeMaterial({ roughness: 0.1, metalness: 0.15, transparent: true });
      wm.positionNode = N.vec3(P.x, N.sin(a1).mul(0.35).add(N.cos(a2).mul(0.35)).add(N.sin(a3).mul(0.08)), P.z);
      const dx = N.cos(a1).mul(0.0175).add(N.cos(a3).mul(0.0168)).add(N.cos(r1).mul(0.035));
      const dz = N.sin(a2).mul(-0.021).add(N.cos(a3).mul(0.0168)).add(N.cos(r2).mul(0.035));
      wm.normalNode = N.transformNormalToView(N.vec3(dx.negate(), 1, dz.negate()).normalize());
      const depth = N.texture(W.dataTex, N.positionWorld.xz.div(SIZE).add(0.5)).r.negate();
      const deep = N.smoothstep(0.2, 6, depth), foam = N.smoothstep(0.15, 1.1, depth).oneMinus().mul(N.sin(depth.mul(5).sub(t.mul(2.2))).mul(0.35).add(0.65));
      wm.colorNode = N.mix(N.mix(N.color(0x58c2c0), N.color(0x1f6a96), deep), N.color(0xffffff), foam.mul(0.75));
      wm.opacityNode = N.mix(N.float(0.6), N.float(0.93), deep);
      const wg = new T.PlaneGeometry(2600, 2600, 200, 200); wg.rotateX(-PI / 2);
      const water = new T.Mesh(wg, wm); water.receiveShadow = true; scene.add(water);
    }

    await stage('Grass, clouds and birds');
    FL.buildAir(scene, W);

    await stage('Physics');
    W.hfErr = Ph.terrain(Tr.grid(), SEG, SIZE, Tr.groundH);
    return W;
  };
})();
