/* Flight Log · trees, bushes, rocks and birds. Shapes are generated, pushed around with a little noise so no
   two silhouettes read as a primitive, and shaded with baked vertex colour (darker inside and underneath),
   which stands in for ambient occlusion at no run-time cost. */
(function () {
  'use strict';
  const FL = window.FL = window.FL || {};
  const sat = (v) => Math.max(0, Math.min(1, v));
  function wob(x, y, z) { return Math.sin(x * 1.7 + 1.3) * Math.sin(y * 2.1 + 0.7) * Math.sin(z * 1.9 + 2.9) + 0.5 * Math.sin(x * 3.9 + y * 2.3) * Math.sin(z * 4.1 + y * 1.1); }

  function paint(T, g, fn) {                              // vertex colours from position
    const p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const v = fn(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = v[0]; c[i * 3 + 1] = v[1]; c[i * 3 + 2] = v[2]; }
    g.setAttribute('color', new T.BufferAttribute(c, 3));
    if (g.attributes.uv) g.deleteAttribute('uv');
    return g;
  }
  function blob(T, det) {                                 // a smooth unit sphere we can displace
    let g = new T.IcosahedronGeometry(1, det);
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    return FL.FX.mergeVertices(g);
  }
  const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  function pine(hi) {
    const T = FL.T, parts = [], tiers = hi ? 6 : 3, seg = hi ? 18 : 7, dark = [0.07, 0.17, 0.11], light = [0.24, 0.42, 0.21];
    for (let k = 0; k < tiers; k++) {
      const f = k / (tiers - 1), R = 2.5 * (1 - 0.72 * f), h = 3.4 - f, y0 = 1.5 + f * 7.2;
      const g = new T.ConeGeometry(R, h, seg, hi ? 3 : 1); g.translate(0, y0 + h / 2, 0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {                 // scalloped, drooping skirt
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x), t = 1 - (y - y0) / h;
        if (r < 1e-4) continue;
        const s = 1 + (0.13 * Math.sin(a * 5 + k * 1.9) + 0.06 * Math.sin(a * 11 + k)) * t;
        p.setXYZ(i, x * s, y - t * t * 0.45, z * s);
      }
      g.computeVertexNormals();
      paint(T, g, (x, y, z) => mix3(dark, light, (0.3 + 0.7 * sat(Math.hypot(x, z) / R * 1.1)) * (0.62 + 0.38 * f) * (0.8 + 0.2 * sat((y - y0) / h))));
      parts.push(g);
    }
    const tr = new T.CylinderGeometry(0.26, 0.5, 2.6, hi ? 10 : 5); tr.translate(0, 1.2, 0);
    parts.push(paint(T, tr, () => [0.2, 0.13, 0.085]));
    return FL.FX.merge(parts, false);
  }

  function leafy(hi) {
    const T = FL.T, parts = [], dark = [0.1, 0.22, 0.09], light = [0.36, 0.54, 0.2];
    const blobs = [[0, 6.4, 0, 3.0], [1.9, 5.4, 0.6, 2.1], [-1.7, 5.6, -0.8, 2.2], [0.3, 5.2, -1.9, 1.9], [-0.5, 5.0, 1.9, 1.9], [0.4, 8.0, 0.2, 1.9]];
    (hi ? blobs : blobs.slice(0, 4)).forEach((q, n) => {
      const g = blob(T, hi ? 2 : 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = 1 + 0.22 * wob(x * 2 + n, y * 2, z * 2 - n);
        p.setXYZ(i, q[0] + x * q[3] * d, q[1] + y * q[3] * d * 0.85, q[2] + z * q[3] * d);
      }
      g.computeVertexNormals();
      paint(T, g, (x, y, z) => mix3(dark, light, sat(0.15 + 0.85 * sat((y - 3.4) / 6) * (0.45 + 0.55 * sat(Math.hypot(x, y - 6, z) / 3.4)))));
      parts.push(g);
    });
    const brown = () => [0.22, 0.15, 0.1];
    const tr = new T.CylinderGeometry(0.34, 0.62, 5, hi ? 10 : 5); tr.translate(0, 2.4, 0); tr.deleteAttribute('normal'); tr.computeVertexNormals(); parts.push(paint(T, tr, brown));
    if (hi) [[0.9, 0.7], [-0.8, -0.6]].forEach((v) => { const br = new T.CylinderGeometry(0.14, 0.24, 2.6, 6); br.rotateZ(-v[0]); br.rotateY(v[1] * 3); br.translate(v[0] * 0.9, 4.4, v[1] * 0.8); parts.push(paint(T, br, brown)); });
    return FL.FX.merge(parts, false);
  }

  function bush() {
    const T = FL.T, parts = [];
    [[0, 0.7, 0, 1.0], [0.8, 0.55, 0.3, 0.75], [-0.6, 0.5, -0.5, 0.7]].forEach((q, n) => {
      const g = blob(T, 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = 1 + 0.2 * wob(x * 2.4 + n, y * 2.4, z * 2.4); p.setXYZ(i, q[0] + x * q[3] * d, q[1] + y * q[3] * d * 0.8, q[2] + z * q[3] * d); }
      g.computeVertexNormals();
      parts.push(paint(T, g, (x, y) => mix3([0.12, 0.25, 0.1], [0.4, 0.58, 0.24], sat(y / 1.5))));
    });
    return FL.FX.merge(parts, false);
  }

  function rock(v) {
    const T = FL.T, g = blob(T, 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = 1 + 0.3 * wob(x * 1.5 + v * 3.1, y * 1.5 + v, z * 1.5 - v * 2);
      p.setXYZ(i, x * d * (1 + 0.25 * v), Math.max(-0.42, y * d * 0.72), z * d);
    }
    g.computeVertexNormals();
    const n = g.attributes.normal;
    let i = 0;
    return paint(T, g, (x, y, z) => {                     // grey stone, a little moss where it faces up
      const up = n.getY(i++), q = 0.5 + 0.25 * wob(x * 3, y * 3, z * 3), base = mix3([0.3, 0.29, 0.27], [0.56, 0.54, 0.5], sat(0.35 + y * 0.6) * (0.7 + 0.3 * q));
      return mix3(base, [0.33, 0.42, 0.22], sat((up - 0.75) * 3) * 0.55);
    });
  }

  // A bird is three instances: a body and two wings, so the flapping can be done with plain matrices.
  function birdParts() {
    const T = FL.T;
    const body = blob(T, 1); body.scale(0.16, 0.14, 0.5);
    const p = body.attributes.position;
    for (let i = 0; i < p.count; i++) { const z = p.getZ(i); if (z < -0.3) p.setY(i, p.getY(i) * 0.5); }   // slimmer toward the beak (birds fly along -Z)
    body.computeVertexNormals();
    const wing = new T.BufferGeometry();                  // root at the origin, tip out along +X, swept back
    wing.setAttribute('position', new T.Float32BufferAttribute([0, 0, -0.2, 0, 0, 0.22, 0.75, 0, 0.3, 1.25, 0, 0.12, 0.7, 0, -0.12], 3));
    wing.setIndex([0, 1, 2, 0, 2, 4, 4, 2, 3]); wing.computeVertexNormals();
    return { body: body, wing: wing };
  }

  FL.nature = { pine: pine, leafy: leafy, bush: bush, rock: rock, birdParts: birdParts, blob: blob, wob: wob };
})();
