/* Flight Log · modelling kit. Models are written as code: a Batch collects primitive shapes (bevelled boxes,
   lathes, extrusions, tubes), bakes their transforms and merges everything that shares a material into a
   single mesh. A building made of two hundred parts ends up as a handful of draw calls. */
(function () {
  'use strict';
  const FL = window.FL = window.FL || {};
  const C = FL.C = { paper: 0xefe7d6, ink: 0x25231e, signal: 0xff4a1c, steel: 0x9aa0a6, glass: 0x27506b, red: 0xe5291f };
  const M = FL.mats = {};
  const signs = {};
  let T, _p, _q, _s, _m, _e;

  function std(color, o) { return new T.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.8, metalness: 0 }, o || {})); }
  function uv(m, s) { m.userData.uv = s; return m; }     // texture is projected in world units instead of using the shape's own UVs

  function init() {
    T = FL.T; _p = new T.Vector3(); _q = new T.Quaternion(); _s = new T.Vector3(); _m = new T.Matrix4(); _e = new T.Euler(0, 0, 0, 'YXZ');
    const tx = FL.tex, ns = (v) => new T.Vector2(v, v);
    M.paper = uv(std(C.paper, { roughness: 0.92, normalMap: tx.plaster(), normalScale: ns(0.35) }), 0.22);
    M.white = std(0xf6f1e6, { roughness: 0.5 });
    M.ink = std(C.ink, { roughness: 0.5, metalness: 0.15 });
    M.matte = std(0x1c1b18, { roughness: 0.95 });
    M.signal = std(C.signal, { roughness: 0.42 });
    M.steel = uv(std(C.steel, { roughness: 0.55, metalness: 0.92, roughnessMap: tx.brushed() }), 0.4);
    M.alu = std(0xd3d6d9, { roughness: 0.22, metalness: 1 });
    M.dark = std(0x2d2f33, { roughness: 0.38, metalness: 0.8 });
    M.glass = std(C.glass, { roughness: 0.06, metalness: 0.55, envMapIntensity: 1.6 });
    const cb = tx.carbon(); M.carbon = uv(std(0xffffff, { map: cb.map, normalMap: cb.normalMap, normalScale: ns(0.6), roughness: 0.4, metalness: 0.35 }), 1.3);
    M.rubber = std(0x121212, { roughness: 0.96 });
    const cc = tx.concrete(); M.concrete = uv(std(0xffffff, { map: cc.map, normalMap: cc.normalMap, normalScale: ns(0.5), roughness: 0.95 }), 0.11);
    const wd = tx.wood(); M.wood = uv(std(0xffffff, { map: wd.map, normalMap: wd.normalMap, normalScale: ns(0.5), roughness: 0.78 }), 0.3);
    M.corr = uv(std(C.paper, { normalMap: tx.corrugated(), normalScale: ns(0.9), roughness: 0.5, metalness: 0.35 }), 1.1);
    M.corrInk = uv(std(0x34322c, { normalMap: tx.corrugated(), normalScale: ns(0.9), roughness: 0.5, metalness: 0.4 }), 1.1);
    M.stone = uv(std(0xffffff, { map: tx.stone(), roughness: 0.55 }), 0.09);
    M.gold = std(0xf0b23a, { roughness: 0.2, metalness: 1 });
    M.copper = std(0xb87333, { roughness: 0.35, metalness: 1 });
    M.goldD = std(0xf0b23a, { roughness: 0.2, metalness: 1, side: T.DoubleSide });      // thin shells seen from both sides
    M.whiteD = std(0xf6f1e6, { roughness: 0.5, side: T.DoubleSide });
    M.pcb = std(0x1f7a4a, { roughness: 0.55 }); M.yellow = std(0xf2c230, { roughness: 0.5 }); M.red = std(0xc8362b, { roughness: 0.45 });
    M.leaf = std(0x4f8048, { roughness: 0.9 }); M.trunk = std(0x6b4f3a, { roughness: 1 });
    M.solar = std(0xffffff, { map: tx.solar(), roughness: 0.18, metalness: 0.6 });
    M.hazard = uv(std(0xffffff, { map: tx.hazard(), roughness: 0.6 }), 0.5);
    M.glowSignal = FL.glow(new T.MeshBasicMaterial(), C.signal, 2);
    M.glowRed = FL.glow(new T.MeshBasicMaterial(), C.red, 3);
    M.glowWhite = FL.glow(new T.MeshBasicMaterial(), 0xffffff, 2.4);
    M.glowGreen = FL.glow(new T.MeshBasicMaterial(), 0x3ddc84, 2.4);
    M.glowWarm = FL.glow(new T.MeshBasicMaterial(), 0xffd9a0, 2.2);
  }
  function sign(text, o) {                                // a material with lettering on it
    const key = text + JSON.stringify(o || {});
    return signs[key] || (signs[key] = std(0xffffff, { map: FL.tex.sign(text, o), roughness: 0.6 }));
  }

  // ---------- geometry plumbing ----------
  function norm(g) {                                      // make any geometry mergeable: indexed, with position, normal and uv only
    const n = g.attributes.position.count;
    if (!g.index) { const idx = n > 65535 ? new Uint32Array(n) : new Uint16Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new T.BufferAttribute(idx, 1)); }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2));
    Object.keys(g.attributes).forEach((k) => { if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k); });
    g.morphAttributes = {};
    return g;
  }
  function projUV(g, s) {                                 // box projection: pick the axis the face looks along
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      if (ay >= ax && ay >= az) u.setXY(i, p.getX(i) * s, p.getZ(i) * s);
      else if (ax >= az) u.setXY(i, p.getZ(i) * s, p.getY(i) * s);
      else u.setXY(i, p.getX(i) * s, p.getY(i) * s);
    }
  }
  function merge(list) { return list.length > 1 ? FL.FX.merge(list, false) : list[0]; }

  class Batch {
    constructor() { this.parts = new Map(); this.m = new T.Matrix4(); this.st = []; }
    // local frames, so a sub-assembly can be written around its own origin
    push(x, y, z, ry, rx, rz, s) {
      this.st.push(this.m.clone());
      _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e);
      _m.compose(_p.set(x || 0, y || 0, z || 0), _q, _s.set(s || 1, s || 1, s || 1));
      this.m.multiply(_m);
      return this;
    }
    pop() { this.m.copy(this.st.pop()); return this; }
    add(geo, mat, x, y, z, o) {
      o = o || {};
      _e.set(o.rx || 0, o.ry || 0, o.rz || 0); _q.setFromEuler(_e);
      _m.compose(_p.set(x || 0, y || 0, z || 0), _q, _s.set(o.sx || 1, o.sy || 1, o.sz || 1));
      _m.premultiply(this.m);
      geo.applyMatrix4(_m);
      let a = this.parts.get(mat); if (!a) this.parts.set(mat, a = []);
      a.push(geo);
      return this;
    }
    box(mat, w, h, d, x, y, z, o) {                       // bevelled unless very thin or o.r === 0
      const r = o && o.r !== undefined ? o.r : Math.min(0.12, Math.min(w, h, d) * 0.2);
      return this.add(r > 0.02 ? new FL.FX.RoundedBox(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), mat, x, y, z, o);
    }
    cyl(mat, rt, rb, h, x, y, z, o) {
      const big = Math.max(rt, rb), seg = (o && o.seg) || (big < 0.12 ? 8 : big < 0.7 ? 18 : 36);
      return this.add(new T.CylinderGeometry(rt, rb, h, seg, 1, !!(o && o.open), (o && o.t0) || 0, (o && o.t1) || 6.2832), mat, x, y, z, o);
    }
    sph(mat, r, x, y, z, o) {
      const ws = (o && o.ws) || (r < 0.3 ? 12 : r < 1.5 ? 24 : 40);
      return this.add(new T.SphereGeometry(r, ws, Math.max(8, (ws * 0.66) | 0), 0, 6.2832, (o && o.p0) || 0, (o && o.p1) || Math.PI), mat, x, y, z, o);
    }
    cone(mat, r, h, x, y, z, o) { return this.add(new T.ConeGeometry(r, h, (o && o.seg) || 24), mat, x, y, z, o); }
    tor(mat, R, r, x, y, z, o) { return this.add(new T.TorusGeometry(R, r, (o && o.ts) || 10, (o && o.rs) || 36, (o && o.arc) || 6.2832), mat, x, y, z, o); }
    tube(mat, pts, rad, o) {                              // a pipe through points
      const curve = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(p[0], p[1], p[2])), !!(o && o.closed), 'catmullrom', o && o.tension !== undefined ? o.tension : 0.5);
      return this.add(new T.TubeGeometry(curve, (o && o.seg) || pts.length * 8, rad, (o && o.rs) || 8, !!(o && o.closed)), mat, 0, 0, 0, o);
    }
    lathe(mat, pts, x, y, z, o) { return this.add(new T.LatheGeometry(pts.map((p) => new T.Vector2(p[0], p[1])), (o && o.seg) || 40), mat, x, y, z, o); }
    ext(mat, pts, depth, x, y, z, o) {                    // outline in XY, extruded along Z and centred on it
      const sh = new T.Shape(pts.map((p) => new T.Vector2(p[0], p[1])));
      if (o && o.holes) o.holes.forEach((hp) => sh.holes.push(new T.Path(hp.map((p) => new T.Vector2(p[0], p[1])))));
      const bv = (o && o.bevel) || 0, core = Math.max(0.001, depth - 2 * bv);
      const g = new T.ExtrudeGeometry(sh, { depth: core, bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv, bevelSegments: 2, curveSegments: (o && o.cs) || 12 });
      g.translate(0, 0, -core / 2);
      return this.add(g, mat, x, y, z, o);
    }
    plane(mat, w, h, x, y, z, o) { return this.add(new T.PlaneGeometry(w, h), mat, x, y, z, o); }

    // ---------- small assemblies used all over the island ----------
    win(x, y, z, w, h, ry) {                              // window in a wall that faces local +Z
      this.push(x, y, z, ry);
      this.box(M.white, w + 0.34, h + 0.34, 0.16, 0, 0, 0).box(M.glass, w, h, 0.2, 0, 0, 0.02, { r: 0 })
        .box(M.white, 0.07, h, 0.26, 0, 0, 0.02, { r: 0 }).box(M.white, w, 0.07, 0.26, 0, 0, 0.02, { r: 0 }).box(M.white, w + 0.6, 0.12, 0.42, 0, -h / 2 - 0.2, 0.1);
      return this.pop();
    }
    door(x, y, z, w, h, mat, ry) {                        // y is the floor
      this.push(x, y, z, ry);
      this.box(M.white, w + 0.36, h + 0.2, 0.16, 0, h / 2 + 0.08, 0).box(mat || M.signal, w, h, 0.2, 0, h / 2, 0.03)
        .box(M.glass, w * 0.55, h * 0.26, 0.24, 0, h * 0.72, 0.03, { r: 0 }).cyl(M.alu, 0.05, 0.05, 0.3, w * 0.34, h * 0.46, 0.2, { rx: Math.PI / 2 });
      return this.pop();
    }
    board(text, x, y, z, w, h, ry, o) {                   // a sign plate with lettering on its +Z face
      this.push(x, y, z, ry);
      this.box(M.ink, w + 0.24, h + 0.24, 0.16, 0, 0, 0).plane(sign(text, o), w, h, 0, 0, 0.09);
      return this.pop();
    }
    lamp(x, y, z, h, ry) {
      this.push(x, y, z, ry);
      this.cyl(M.dark, 0.09, 0.13, h, 0, h / 2, 0).cyl(M.dark, 0.2, 0.26, 0.2, 0, 0.1, 0).box(M.dark, 0.16, 0.12, 1.3, 0, h, 0.55)
        .box(M.dark, 0.5, 0.14, 0.7, 0, h - 0.02, 1.2).box(M.glowWarm, 0.36, 0.05, 0.5, 0, h - 0.1, 1.2, { r: 0 });
      return this.pop();
    }
    rail(pts, h) {                                        // handrail along ground points [[x, y, z], ...]
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i]; this.cyl(M.dark, 0.05, 0.05, h, p[0], p[1] + h / 2, p[2]);
        if (i) { const q = pts[i - 1]; this.tube(M.dark, [[q[0], q[1] + h, q[2]], [p[0], p[1] + h, p[2]]], 0.045, { seg: 1, rs: 6 }).tube(M.dark, [[q[0], q[1] + h * 0.5, q[2]], [p[0], p[1] + h * 0.5, p[2]]], 0.03, { seg: 1, rs: 5 }); }
      }
      return this;
    }
    ladder(x, y0, y1, z, ry) {
      this.push(x, y0, z, ry);
      const h = y1 - y0;
      this.cyl(M.steel, 0.04, 0.04, h, -0.3, h / 2, 0).cyl(M.steel, 0.04, 0.04, h, 0.3, h / 2, 0);
      for (let y = 0.4; y < h; y += 0.55) this.cyl(M.steel, 0.03, 0.03, 0.6, 0, y, 0, { rz: Math.PI / 2 });
      return this.pop();
    }
    steps(x, y, z, w, n, rise, run, mat, ry) {            // n steps climbing toward local -Z
      this.push(x, y, z, ry);
      for (let i = 0; i < n; i++) this.box(mat, w, rise, run * (n - i), 0, rise * (i + 0.5), -run * i / 2, { r: 0.03 });
      return this.pop();
    }

    build(o) {                                            // -> Group, one mesh per material
      o = o || {};
      const grp = new T.Group();
      this.parts.forEach((geos, mat) => {
        const list = geos.map(norm), g = merge(list);
        if (!g) { list.forEach((q) => grp.add(new T.Mesh(q, mat))); return; }
        if (list.length > 1) list.forEach((q) => q.dispose());
        if (mat.userData.uv) projUV(g, mat.userData.uv);
        const mesh = new T.Mesh(g, mat);
        mesh.castShadow = o.cast !== false && !mat.transparent && !mat.isMeshBasicMaterial;
        mesh.receiveShadow = o.receive !== false && !mat.isMeshBasicMaterial;
        grp.add(mesh);
      });
      this.parts.clear();
      return grp;
    }
  }

  // a flag or windsock cloth that ripples on the GPU. Pinned along its left edge (x = 0).
  function cloth(w, h, mat, amp) {
    const N = FL.TSL, g = new T.PlaneGeometry(w, h, 18, 6); g.translate(w / 2, 0, 0);
    const m = new T.MeshStandardNodeMaterial({ color: mat.color, map: mat.map || null, roughness: 0.85, side: T.DoubleSide });
    const P = N.positionLocal;
    m.positionNode = N.Fn(() => {
      const k = P.x.div(w).toVar(), ph = P.x.mul(2.4).sub(N.time.mul(5.2)).add(P.y.mul(0.8)).toVar();
      return P.add(N.vec3(0, N.cos(ph.mul(0.7)).mul(k).mul(amp * 0.35), N.sin(ph).mul(k).mul(amp)));
    })();
    const mesh = new T.Mesh(g, m); mesh.castShadow = true;
    return mesh;
  }

  FL.kit = { init: init, Batch: Batch, std: std, sign: sign, cloth: cloth, norm: norm, merge: merge, projUV: projUV };
})();
