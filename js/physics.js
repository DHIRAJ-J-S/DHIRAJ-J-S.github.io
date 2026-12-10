/* Flight Log · rigid-body physics (Rapier). A thin wrapper: fixed colliders for the world, dynamic bodies
   for everything that can be knocked about, a fixed 120 Hz step with interpolation for rendering. */
(function () {
  'use strict';
  const FL = window.FL = window.FL || {};

  const G = 30;                 // gravity, in world units. The drone is drawn about ten times life size, so 9.81 would look like the moon.
  const H = 1 / 120;            // simulation step
  let R = null, world = null, acc = 0, qa = null, qb = null;
  const dyn = [];               // every dynamic body, with its previous transform for interpolation

  function init(RAPIER) {
    R = RAPIER;
    world = new R.World({ x: 0, y: -G, z: 0 });
    world.timestep = H;
    qa = new FL.T.Quaternion(); qb = new FL.T.Quaternion();
  }

  // shape description: {s, a, b, c} with s = box (half extents a, b, c), cyl (half height a, radius b),
  // cone (half height a, radius b), cap (half height a, radius b) or ball (radius a)
  function shape(d) {
    switch (d.s) {
      case 'box': return R.ColliderDesc.cuboid(d.a, d.b, d.c);
      case 'cyl': return R.ColliderDesc.cylinder(d.a, d.b);
      case 'cone': return R.ColliderDesc.cone(d.a, d.b);
      case 'cap': return R.ColliderDesc.capsule(d.a, d.b);
      default: return R.ColliderDesc.ball(d.a);
    }
  }
  function quat(d) {
    if (d.q) return { x: d.q[0], y: d.q[1], z: d.q[2], w: d.q[3] };
    if (d.ry) return { x: 0, y: Math.sin(d.ry / 2), z: 0, w: Math.cos(d.ry / 2) };
    return null;
  }
  function surface(cd, d) { cd.setFriction(d.f === undefined ? 0.8 : d.f); cd.setRestitution(d.e === undefined ? 0.1 : d.e); return cd; }

  function fixed(d) {                                     // {s, a, b, c, p: [x, y, z], q | ry, f, e}
    const cd = surface(shape(d), d), p = d.p, q = quat(d);
    cd.setTranslation(p[0], p[1], p[2]);
    if (q) cd.setRotation(q);
    return world.createCollider(cd);
  }
  function body(d) {                                      // as fixed(), plus {m, lin, ang, ccd, awake, lock, obj, off, tag}
    const p = d.p, q = quat(d);
    const bd = R.RigidBodyDesc.dynamic().setTranslation(p[0], p[1], p[2])
      .setLinearDamping(d.lin === undefined ? 0.05 : d.lin).setAngularDamping(d.ang === undefined ? 0.4 : d.ang);
    if (q) bd.setRotation(q);
    if (d.ccd) bd.setCcdEnabled(true);
    if (d.awake) bd.setCanSleep(false);
    if (d.lock) bd.lockRotations();
    const b = world.createRigidBody(bd), cd = surface(shape(d), d);
    cd.setMass(d.m || 1);
    if (d.off) cd.setTranslation(d.off[0], d.off[1], d.off[2]);
    world.createCollider(cd, b);
    const r = b.rotation();
    const h = { body: b, obj: d.obj || null, tag: d.tag || '', onSync: null, still: false,
                px: p[0], py: p[1], pz: p[2], qx: r.x, qy: r.y, qz: r.z, qw: r.w,
                hx: p[0], hy: p[1], hz: p[2], hq: [r.x, r.y, r.z, r.w] };
    dyn.push(h);
    return h;
  }
  function addShape(h, d) {                               // a second collider on the same body (compound shape)
    const cd = surface(shape(d), d), p = d.p || [0, 0, 0];
    cd.setTranslation(p[0], p[1], p[2]); cd.setMass(d.m || 0.1);
    return world.createCollider(cd, h.body);
  }
  function reset(h, x, y, z, q) {                         // teleport, at rest
    const b = h.body; q = q || h.hq;
    b.setTranslation({ x: x, y: y, z: z }, true); b.setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    h.px = x; h.py = y; h.pz = z; h.qx = q[0]; h.qy = q[1]; h.qz = q[2]; h.qw = q[3]; h.still = false;
  }
  function home(h) { reset(h, h.hx, h.hy, h.hz, h.hq); }

  // Advance by dt in fixed steps. pre(h) runs before every step (controllers add their forces there).
  // Returns how far we are into the next step, 0..1, for interpolation.
  function step(dt, pre) {
    acc += Math.min(dt, 0.08);
    let n = 0;
    while (acc >= H && n < 8) {
      for (let i = 0; i < dyn.length; i++) {
        const h = dyn[i];
        if (h.body.isSleeping()) continue;
        const t = h.body.translation(), r = h.body.rotation();
        h.px = t.x; h.py = t.y; h.pz = t.z; h.qx = r.x; h.qy = r.y; h.qz = r.z; h.qw = r.w;
      }
      if (pre) pre(H);
      world.step();
      acc -= H; n++;
    }
    if (acc > H) acc = 0;                                 // fell behind: drop the backlog instead of spiralling
    return acc / H;
  }
  function sync(alpha) {                                  // write interpolated transforms to the meshes
    for (let i = 0; i < dyn.length; i++) {
      const h = dyn[i], o = h.obj;
      if (!o) continue;
      const sleeping = h.body.isSleeping();
      if (sleeping && h.still) continue;
      const t = h.body.translation(), r = h.body.rotation();
      o.position.set(h.px + (t.x - h.px) * alpha, h.py + (t.y - h.py) * alpha, h.pz + (t.z - h.pz) * alpha);
      qa.set(h.qx, h.qy, h.qz, h.qw); qb.set(r.x, r.y, r.z, r.w);
      o.quaternion.copy(qa).slerp(qb, alpha);
      h.still = sleeping;
      if (h.onSync) h.onSync(o, h);
    }
  }

  function ray(ox, oy, oz, dx, dy, dz, max, skipBody) {   // distance to the first hit, or -1
    const hit = world.castRay(new R.Ray({ x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz }), max, true, undefined, undefined, undefined, skipBody || undefined);
    if (!hit) return -1;
    return hit.timeOfImpact !== undefined ? hit.timeOfImpact : hit.toi;
  }

  // The ground: one heightfield built from the same grid the terrain mesh uses.
  function terrain(grid, seg, size, check) {
    const n = seg + 1;
    const make = (flip) => {
      const hts = new Float32Array(n * n);                // Rapier stores the matrix column-major: rows run along z, columns along x
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) hts[flip ? i + j * n : j + i * n] = grid[j * n + i];
      return world.createCollider(surface(R.ColliderDesc.heightfield(seg, seg, hts, { x: size, y: 1, z: size }), { f: 0.9, e: 0.05 }));
    };
    const error = () => {                                 // compare a few ray casts with the analytic ground
      let e = 0; const pts = [[-170, -110], [160, -100], [205, 80], [50, 190], [-60, 95], [0, 20], [118, -40]];
      for (let k = 0; k < pts.length; k++) { const t = ray(pts[k][0], 300, pts[k][1], 0, -1, 0, 500); e += t < 0 ? 50 : Math.abs(300 - t - check(pts[k][0], pts[k][1])); }
      return e / pts.length;
    };
    let col = make(false);
    world.step();
    let err = error();
    if (err > 0.6) {                                      // axes the other way round in this build of the library
      world.removeCollider(col, false); col = make(true); world.step();
      const err2 = error();
      if (err2 > err) { world.removeCollider(col, false); col = make(false); world.step(); } else err = err2;
    }
    return err;
  }

  function rope(h1, a1, h2, a2, len) {
    return world.createImpulseJoint(R.JointData.rope(len, { x: a1[0], y: a1[1], z: a1[2] }, { x: a2[0], y: a2[1], z: a2[2] }), h1.body, h2.body, true);
  }
  function unrope(j) { if (j) world.removeImpulseJoint(j, true); }

  FL.physics = {
    G: G, H: H, dyn: dyn,
    init: init, fixed: fixed, body: body, addShape: addShape, reset: reset, home: home,
    step: step, sync: sync, ray: ray, terrain: terrain, rope: rope, unrope: unrope,
    world: () => world
  };
})();
