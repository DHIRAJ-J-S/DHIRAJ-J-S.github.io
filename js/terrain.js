/* Flight Log · world layout and terrain maths.
   No rendering and no physics here. This file only knows where things are and how high the ground is;
   the models, the physics and the game all read from it, so they can never disagree. */
(function () {
  'use strict';
  const FL = window.FL = window.FL || {};

  const SIZE = 700, SEG = 320, CELL = SIZE / SEG, N = SEG + 1;
  const FENCE_R = 285, HOVER = 8;

  const PADS = [
    { id: 'about',        name: 'Home Base',      short: 'About',    x: 0,    z: 20 },
    { id: 'uav',          name: 'Drone Hangar',   short: 'UAV',      x: -170, z: -110 },
    { id: 'projects',     name: 'Build Workshop', short: 'Projects', x: 160,  z: -100 },
    { id: 'rf',           name: 'Ground Station', short: 'RF',       x: 205,  z: 80 },
    { id: 'achievements', name: 'Trophy Ridge',   short: 'Awards',   x: 50,   z: 190, lift: 9 },
    { id: 'certs',        name: 'Academy',        short: 'Certs',    x: -185, z: 120 },
    { id: 'contact',      name: 'Comms Tower',    short: 'Contact',  x: 0,    z: -195 }
  ];
  PADS.forEach((p, i) => { p.num = (i < 9 ? '0' : '') + (i + 1); });
  const HOME = PADS[0];
  // A waypoint that is not in the index. Fitting for the 404 guy.
  const SECRET = { id: 'e404', name: 'Not Found', short: '404', num: '404', x: -205, z: -185, secret: true };
  const ALLPADS = PADS.concat([SECRET]);

  const FIELD = { x: 150, z: 150, w: 54, d: 34, r0: 36, r1: 62, h: 0 };             // drone soccer pitch
  const MAZE = { cx: 118, cz: -150, n: 7, cell: 5 };
  const TARGETS = [['north field', -40, -95], ['south meadow', 95, 105], ['west ridge', -70, 150]];
  const SCENERY = [['lighthouse', -95, -243, 10, 0.6], ['turbine', 250, -42, 6, -1.9], ['turbine', 259, -12, 6, -1.9], ['turbine', 249, 18, 6, -1.9]];   // id, x, z, clear radius, yaw

  // ---------- helpers ----------
  let seed = 20261114;
  function rnd() {                                         // seeded, so the island is the same on every visit
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  function sst(e0, e1, x) { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
  function angDiff(a, b) { return Math.atan2(Math.sin(a - b), Math.cos(a - b)); }

  // ---------- analytic height ----------
  const BUMPS = [[-95, -250, 40, 46], [262, -15, 30, 40], [-262, 5, 34, 44], [130, 262, 22, 38], [-60, 95, 9, 30]];
  function baseH(x, z) {
    let h = 5 + Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017 - 0.4) * 6 + Math.sin(x * 0.047 + z * 0.031) * 2.6 +
            Math.cos(x * 0.09 - z * 0.07) * 1.1 + Math.sin((x + z) * 0.012) * 3.5;
    for (let i = 0; i < BUMPS.length; i++) {
      const b = BUMPS[i], dx = x - b[0], dz = z - b[1];
      h += b[2] * Math.exp(-(dx * dx + dz * dz) / (2 * b[3] * b[3]));
    }
    const f = sst(300, 225, Math.hypot(x, z));
    return h * f - (1 - f) * 9;
  }
  ALLPADS.forEach((p) => {
    p.h = Math.max(baseH(p.x, p.z), 2.5) + (p.lift || 0);
    // each pad has a landmark set back from it, on the side away from Home Base, facing the pad
    let dx = p.x - HOME.x, dz = p.z - HOME.z;
    if (p === HOME) { dx = -0.8; dz = -0.6; }
    const dl = Math.hypot(dx, dz);
    p.dx = dx / dl; p.dz = dz / dl;
    p.lx = p.x + p.dx * 23; p.lz = p.z + p.dz * 23;
    p.lyaw = Math.atan2(p.x - p.lx, p.z - p.lz);
  });
  FIELD.h = Math.max(baseH(FIELD.x, FIELD.z), 2.5) + 0.4;
  function heightAt(x, z) {
    let h = baseH(x, z);
    for (let i = 0; i < ALLPADS.length; i++) {
      const p = ALLPADS[i], d = Math.hypot(x - p.x, z - p.z);
      if (d < 66) h = lerp(h, p.h, 1 - sst(34, 66, d));                       // level ground around every pad
    }
    const fd = Math.hypot(x - FIELD.x, z - FIELD.z);
    if (fd < FIELD.r1) h = lerp(h, FIELD.h, 1 - sst(FIELD.r0, FIELD.r1, fd));
    return h;
  }

  // ---------- fixed points of interest ----------
  const GATES = [];
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2 + 0.5, r = 100 + 28 * Math.sin(i * 1.9);
    GATES.push({ x: Math.sin(a) * r, z: 12 + Math.cos(a) * r });
  }
  const SIGNALS = [];
  for (let j = 1; j < PADS.length; j++) for (let i = 0; i < 3; i++) {
    const t = 0.28 + i * 0.22;
    SIGNALS.push({ x: lerp(HOME.x, PADS[j].x, t), z: lerp(HOME.z, PADS[j].z, t) });
  }
  [[-95, 60], [110, 40], [-60, -150], [120, 150], [-230, 0], [215, -30]].forEach((s) => SIGNALS.push({ x: s[0], z: s[1] }));
  const STAND = { x: PADS[1].x - PADS[1].dx * 24, z: PADS[1].z - PADS[1].dz * 24 };   // payload pick-up, on the hangar apron

  // ---------- sampled height grid (fast lookups, physics heightfield, shader data) ----------
  let grid = null;
  function buildGrid() {
    grid = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) grid[j * N + i] = heightAt(-SIZE / 2 + i * CELL, -SIZE / 2 + j * CELL);
    return grid;
  }
  function groundH(x, z) {
    const fx = (x + SIZE / 2) / CELL, fz = (z + SIZE / 2) / CELL;
    if (fx < 0 || fz < 0 || fx > SEG || fz > SEG) return -9;
    const i = Math.min(SEG - 1, fx | 0), j = Math.min(SEG - 1, fz | 0), tx = fx - i, tz = fz - j, k = j * N + i;
    return (grid[k] * (1 - tx) + grid[k + 1] * tx) * (1 - tz) + (grid[k + N] * (1 - tx) + grid[k + N + 1] * tx) * tz;
  }
  function slopeAt(x, z) { return Math.max(Math.abs(groundH(x + 2, z) - groundH(x - 2, z)), Math.abs(groundH(x, z + 2) - groundH(x, z - 2))) / 4; }

  // ---------- where trees, bushes and rocks stand ----------
  function keepClear(x, z, pad) {
    for (let k = 0; k < ALLPADS.length; k++) {
      const p = ALLPADS[k];
      if (Math.hypot(x - p.x, z - p.z) < pad + 34 || Math.hypot(x - p.lx, z - p.lz) < pad + 18) return true;
    }
    if (Math.hypot(x - FIELD.x, z - FIELD.z) < pad + 42) return true;
    if (Math.abs(x - MAZE.cx) < pad + 27 && Math.abs(z - MAZE.cz) < pad + 27) return true;
    for (let k = 0; k < GATES.length; k++) {               // gates stand in clearings joined by a cleared corridor, so you can line up
      const a = GATES[k], b = GATES[(k + 1) % GATES.length];
      if (Math.hypot(x - a.x, z - a.z) < pad + 34) return true;
      const ex = b.x - a.x, ez = b.z - a.z, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez), 0, 1);
      if (Math.hypot(x - a.x - ex * t, z - a.z - ez * t) < pad + 20) return true;
    }
    for (let k = 0; k < TARGETS.length; k++) if (Math.hypot(x - TARGETS[k][1], z - TARGETS[k][2]) < pad + 13) return true;
    for (let k = 0; k < SIGNALS.length; k++) if (Math.hypot(x - SIGNALS[k].x, z - SIGNALS[k].z) < pad + 6) return true;
    for (let k = 0; k < SCENERY.length; k++) if (Math.hypot(x - SCENERY[k][1], z - SCENERY[k][2]) < pad + SCENERY[k][3]) return true;
    return Math.hypot(x - STAND.x, z - STAND.z) < pad + 9;
  }
  function buildLayout() {
    const trees = [], rocks = [], bushes = [];
    let tries = 0;
    while (trees.length < 900 && tries++ < 20000) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 272, x = Math.cos(a) * r, z = Math.sin(a) * r, h = groundH(x, z);
      const s = 0.7 + rnd() * 0.9, sy = s * (0.85 + rnd() * 0.4), rot = rnd() * 6.283, tint = rnd(), pick = rnd();
      if (h < 2.2 || h > 25 || slopeAt(x, z) > 0.75 || keepClear(x, z, 0)) continue;
      const leafy = pick < 0.24 && h < 15;
      trees.push({ x: x, y: h - 0.25, z: z, s: s, sy: sy, rot: rot, tint: tint, type: leafy ? 1 : 0,
                   top: h + (leafy ? 9.2 : 11.6) * sy, r: (leafy ? 3.6 : 2.4) * s });
    }
    tries = 0;
    while (bushes.length < 420 && tries++ < 8000) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 275, x = Math.cos(a) * r, z = Math.sin(a) * r, h = groundH(x, z);
      const s = 0.6 + rnd() * 1.1, rot = rnd() * 6.283, tint = rnd();
      if (h < 1.9 || h > 22 || slopeAt(x, z) > 0.8 || keepClear(x, z, -8)) continue;
      bushes.push({ x: x, y: h - 0.1, z: z, s: s, rot: rot, tint: tint });
    }
    for (let i = 0; i < 150; i++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 288, x = Math.cos(a) * r, z = Math.sin(a) * r, h = groundH(x, z);
      const s = 0.6 + rnd() * 2.4, rx = rnd() * 3, ry = rnd() * 6.283, v = (rnd() * 3) | 0;
      if (h < -1.5 || keepClear(x, z, -4)) continue;
      rocks.push({ x: x, y: h + 0.1 * s, z: z, s: s, rx: rx * 0.15, ry: ry, v: v });
    }
    return { trees: trees, rocks: rocks, bushes: bushes };
  }

  // ---------- clearance: a smooth surface over the ground, the tree tops and the roofs.
  //            Easy mode and the autopilot fly a fixed height above it, so they never clip a tree. ----------
  const CN = 200, CC = SIZE / CN, CM = CN + 1;
  let clr = null;
  function buildClearance(trees, blobs) {
    let a = new Float32Array(CM * CM), b = new Float32Array(CM * CM);
    for (let j = 0; j < CM; j++) for (let i = 0; i < CM; i++) a[j * CM + i] = Math.max(groundH(-SIZE / 2 + i * CC, -SIZE / 2 + j * CC), 0);
    const stamp = (x, z, rad, top) => {
      const i0 = Math.max(0, Math.floor((x - rad + SIZE / 2) / CC)), i1 = Math.min(CN, Math.ceil((x + rad + SIZE / 2) / CC));
      const j0 = Math.max(0, Math.floor((z - rad + SIZE / 2) / CC)), j1 = Math.min(CN, Math.ceil((z + rad + SIZE / 2) / CC));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (Math.hypot(-SIZE / 2 + i * CC - x, -SIZE / 2 + j * CC - z) <= rad + CC * 0.5 && a[j * CM + i] < top) a[j * CM + i] = top;
      }
    };
    trees.forEach((t) => stamp(t.x, t.z, t.r + 3, t.top));
    blobs.forEach((q) => stamp(q.x, q.z, q.r, q.top));
    for (let pass = 0; pass < 4; pass++) {                                    // widen, then soften the edges
      for (let j = 0; j < CM; j++) for (let i = 0; i < CM; i++) {
        let s = 0, n = 0, mx = -99;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const jj = j + dj, ii = i + di;
          if (jj < 0 || ii < 0 || jj > CN || ii > CN) continue;
          const v = a[jj * CM + ii]; s += v; n++; if (v > mx) mx = v;
        }
        b[j * CM + i] = pass < 2 ? mx : Math.max(a[j * CM + i] * 0.4 + s / n * 0.6, a[j * CM + i] - 1.5);
      }
      const t = a; a = b; b = t;
    }
    clr = a;
  }
  function clearAt(x, z) {
    const fx = (x + SIZE / 2) / CC, fz = (z + SIZE / 2) / CC;
    if (!clr || fx < 0 || fz < 0 || fx > CN || fz > CN) return 0;
    const i = Math.min(CN - 1, fx | 0), j = Math.min(CN - 1, fz | 0), tx = fx - i, tz = fz - j, k = j * CM + i;
    return (clr[k] * (1 - tx) + clr[k + 1] * tx) * (1 - tz) + (clr[k + CM] * (1 - tx) + clr[k + CM + 1] * tx) * tz;
  }
  // the height Easy mode holds over a point
  function cruiseAt(x, z) { return Math.max(Math.max(groundH(x, z), 0) + HOVER, clearAt(x, z) + 3.5); }

  FL.terrain = {
    SIZE: SIZE, SEG: SEG, CELL: CELL, N: N, FENCE_R: FENCE_R, HOVER: HOVER,
    PADS: PADS, SECRET: SECRET, ALLPADS: ALLPADS, HOME: HOME, FIELD: FIELD, MAZE: MAZE, TARGETS: TARGETS,
    GATES: GATES, SIGNALS: SIGNALS, STAND: STAND, SCENERY: SCENERY,
    rnd: rnd, clamp: clamp, lerp: lerp, sst: sst, angDiff: angDiff,
    heightAt: heightAt, buildGrid: buildGrid, groundH: groundH, slopeAt: slopeAt, grid: () => grid,
    buildLayout: buildLayout, buildClearance: buildClearance, clearAt: clearAt, cruiseAt: cruiseAt
  };
})();
