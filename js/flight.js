/* Flight Log · the drone as a rigid body with a small flight controller on top.
   Nothing is faked: thrust acts along the airframe's up axis, so the drone has to lean to move, and an
   attitude loop (the same idea as a real flight controller) turns stick input into the torque that leans it.
   Three modes, named after the ArduPilot ones they imitate:
     loiter   sticks ask for a velocity, height is held over the terrain and tree tops
     althold  sticks ask for a lean angle, throttle asks for a climb rate
     acro     sticks ask for a rotation rate, throttle is raw thrust; nothing levels the drone for you */
(function () {
  'use strict';
  const FL = window.FL = window.FL || {};

  const TWR = 2.6;                        // thrust-to-weight at full throttle
  const LEAN = 0.61;                      // maximum lean in the levelled modes, about 35 degrees
  const MAX_SPD = 46, REV = 22, SIDE = 26, TURN = 1.9;
  const K1 = 0.22, K2 = 0.0052;           // air drag per unit mass: linear and quadratic terms
  const KP = 81, KD = 16.2;               // attitude loop: natural frequency 9 rad/s, damping 0.9
  let T, P, Tr, G, body = null, hnd = null;
  let qCur, qDes, qInv, qErr, vUp, vA, eul;

  // flight state the rest of the game reads (HUD, camera, audio)
  const d = {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, speed: 0, vf: 0,
    yaw: 0, heading: 0, turn: 0, pitchCmd: 0, rollCmd: 0, upY: 1, agl: 0,
    armed: false, spool: 0, stun: 0, hit: 0, fence: 0, altHold: 0, thrust: 0, motors: [0, 0, 0, 0],
    ex: 0, ey: 0, ez: 0, handle: null
  };

  function yawQuat(yaw) { return [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]; }

  function create(obj, x, y, z, yaw) {
    T = FL.T; P = FL.physics; Tr = FL.terrain; G = P.G;
    qCur = new T.Quaternion(); qDes = new T.Quaternion(); qInv = new T.Quaternion(); qErr = new T.Quaternion();
    vUp = new T.Vector3(); vA = new T.Vector3(); eul = new T.Euler(0, 0, 0, 'YXZ');
    // collision shape: a flat disc that covers the four propellers, plus a box for the landing gear. 1.9 kg in all.
    hnd = P.body({ s: 'cyl', a: 0.32, b: 2.7, off: [0, 0.3, 0], p: [x, y, z], q: yawQuat(yaw), m: 1.5, f: 0.5, e: 0.2,
                   ccd: true, lin: 0, ang: 0.6, awake: true, obj: obj, tag: 'drone' });
    P.addShape(hnd, { s: 'box', a: 0.98, b: 0.4, c: 1.25, p: [0, -0.52, 0], m: 0.4, f: 0.9, e: 0.05 });
    body = hnd.body; d.handle = hnd; d.yaw = yaw;
    read();
  }
  function teleport(x, y, z, yaw) {
    P.reset(hnd, x, y, z, yawQuat(yaw));
    d.yaw = yaw; d.turn = 0; d.pitchCmd = d.rollCmd = 0; d.altHold = y; d.stun = 0; d.hit = 0; d.ex = d.ey = d.ez = 0;
    read();
  }
  function arm() { d.armed = true; d.spool = 0; d.altHold = body.translation().y + 5; }
  function disarm() { d.armed = false; }

  // One controller step. c: sticks {thr, yaw, pitch, roll} in -1..1.
  // auto (optional): {vf, vs} velocity to hold in the heading frame, and {alt} or {vy} for the vertical axis.
  function control(h, c, mode, auto) {
    const tr = body.translation(), lv = body.linvel(), av = body.angvel(), rq = body.rotation();
    // anything that changed our velocity other than our own thrust and gravity was a contact
    const imp = Math.hypot(lv.x - d.ex, lv.y - d.ey, lv.z - d.ez);
    if (imp > 1.5 && imp > d.hit) d.hit = imp;
    if (!d.armed) {
      d.ex = lv.x; d.ey = lv.y - G * h; d.ez = lv.z;
      d.thrust *= 1 - Math.min(1, h * 5);
      for (let i = 0; i < 4; i++) d.motors[i] *= 1 - Math.min(1, h * 3);
      return;
    }
    d.spool = Math.min(1, d.spool + h * 1.7);
    if (d.stun > 0) d.stun -= h;
    qCur.set(rq.x, rq.y, rq.z, rq.w);
    vUp.set(0, 1, 0).applyQuaternion(qCur);
    const sy = Math.sin(d.yaw), cy = Math.cos(d.yaw);
    const vf = -lv.x * sy - lv.z * cy, vs = lv.x * cy - lv.z * sy;        // speed along and across the heading
    let acc = 0, ax = 0, ay = 0, az = 0;                                 // thrust along body up; angular acceleration asked for

    if (mode === 'acro' && !auto) {
      vA.set(-c.pitch * 5.6, c.yaw * 3.2, -c.roll * 5.6).applyQuaternion(qCur);      // sticks are body rates
      ax = 20 * (vA.x - av.x); ay = 20 * (vA.y - av.y); az = 20 * (vA.z - av.z);
      acc = G * (c.thr >= 0 ? 1 + 1.25 * c.thr : 1 + 0.93 * c.thr);
      if (vUp.y > 0.5) { vA.set(0, 0, -1).applyQuaternion(qCur); d.yaw = Math.atan2(-vA.x, -vA.z); }
      d.altHold = tr.y; d.pitchCmd = d.rollCmd = 0; d.turn = 0;
    } else {
      d.turn += (c.yaw - d.turn) * Math.min(1, h * 8);
      d.yaw += d.turn * TURN * h;
      let pT, rT;
      if (auto || mode === 'loiter') {                                   // velocity hold: lean as far as needed, with drag fed forward
        const wf = auto ? auto.vf : (c.pitch >= 0 ? c.pitch * MAX_SPD : c.pitch * REV), ws = auto ? auto.vs : c.roll * SIDE;
        let af = 1.7 * (wf - vf) + (K1 + K2 * Math.abs(wf)) * wf, as = 2.2 * (ws - vs) + (K1 + K2 * Math.abs(ws)) * ws;
        const amax = G * Math.tan(LEAN), al = Math.hypot(af, as);
        if (al > amax) { af *= amax / al; as *= amax / al; }
        pT = Math.atan2(af, G); rT = Math.atan2(as, G);
      } else { pT = c.pitch * LEAN; rT = c.roll * LEAN; }
      d.pitchCmd += Tr.clamp(pT - d.pitchCmd, -3.4 * h, 3.4 * h);
      d.rollCmd += Tr.clamp(rT - d.rollCmd, -3.4 * h, 3.4 * h);

      let vyDes;                                                         // vertical axis: a climb rate, then thrust
      if (auto && auto.vy !== undefined) { vyDes = auto.vy; d.altHold = tr.y; }
      else if (auto || mode === 'loiter') {
        let tgt = auto && auto.alt !== undefined ? auto.alt
          : Math.max(Tr.cruiseAt(tr.x, tr.z), Tr.cruiseAt(tr.x + lv.x * 0.35, tr.z + lv.z * 0.35), Tr.cruiseAt(tr.x + lv.x * 0.8, tr.z + lv.z * 0.8));
        let gain = 2.4;
        if (!auto && FL.flight.attract) {                                // Easy mode lines up with the next gate, signal or pickup
          const a = FL.flight.attract(tr.x, tr.z, lv.x, lv.z);
          if (a && a.w > 0) {
            // stay above the tree tops on the way in; only close to the target (nothing tall stands there) drop to its height
            const trees = Math.max(Tr.clearAt(tr.x, tr.z), Tr.clearAt(tr.x + lv.x * 0.35, tr.z + lv.z * 0.35), Tr.clearAt(tr.x + lv.x * 0.8, tr.z + lv.z * 0.8)) + 1.5;
            const floor = Tr.lerp(Tr.groundH(tr.x, tr.z) + 2.2, Math.max(trees, Tr.groundH(tr.x, tr.z) + 2.2), Tr.sst(14, 32, a.d));
            tgt = Math.max(Tr.lerp(tgt, a.y, a.w), floor); gain = 2.4 + 1.6 * a.w;
          }
        }
        vyDes = Tr.clamp(gain * (tgt - tr.y), -18, 20);
        d.altHold = tr.y;
      } else if (Math.abs(c.thr) > 0.05) { vyDes = c.thr * 17; d.altHold = tr.y + vyDes * 0.2; }
      else vyDes = Tr.clamp(2.5 * (d.altHold - tr.y), -8, 8);
      const up = Tr.clamp(7 * (vyDes - lv.y), -G * 0.85, G * 1.3);
      acc = vUp.y > 0.25 ? Tr.clamp((G + up) / Math.max(0.5, vUp.y), 0.08 * G, TWR * G) : 0.15 * G;

      // attitude: rotation that takes the airframe from where it is to where it should be, as a world-space vector
      eul.set(-d.pitchCmd, d.yaw, -d.rollCmd); qDes.setFromEuler(eul);
      qErr.copy(qDes).multiply(qInv.copy(qCur).invert());
      if (qErr.w < 0) { qErr.x = -qErr.x; qErr.y = -qErr.y; qErr.z = -qErr.z; qErr.w = -qErr.w; }
      const sn = Math.sqrt(Math.max(0, 1 - qErr.w * qErr.w)), k = sn > 1e-5 ? 2 * Math.acos(Math.min(1, qErr.w)) / sn : 2;
      ax = KP * qErr.x * k - KD * av.x;
      ay = KP * 0.5 * qErr.y * k + 9 * (d.turn * TURN - av.y);
      az = KP * qErr.z * k - KD * av.z;
    }
    if (d.stun > 0) { ax = ay = az = 0; acc = 0.3 * G; }                 // knocked out of control for a moment after a hard hit
    const am = Math.hypot(ax, ay, az);
    if (am > 95) { ax *= 95 / am; ay *= 95 / am; az *= 95 / am; }
    acc *= d.spool;

    const hs = Math.hypot(lv.x, lv.z), dk = K1 + K2 * hs;
    let lx = vUp.x * acc - dk * lv.x, ly = vUp.y * acc - (0.08 + 0.004 * Math.abs(lv.y)) * lv.y, lz = vUp.z * acc - dk * lv.z;
    // geofence: a soft wall that brakes and pushes back
    const r = Math.hypot(tr.x, tr.z), edge = Tr.FENCE_R - 12;
    if (r > edge) {
      const nx = tr.x / r, nz = tr.z / r, push = (r - edge) * 4 + Math.max(0, lv.x * nx + lv.z * nz) * 2.5;
      lx -= nx * push; lz -= nz * push; d.fence = r - edge;
    } else d.fence = 0;
    if (tr.y > 403) ly -= (tr.y - 403) * 40 + Math.max(0, lv.y) * 6;      // service ceiling, 404 m

    const nvx = lv.x + lx * h, nvy = lv.y + ly * h, nvz = lv.z + lz * h;
    body.setLinvel({ x: nvx, y: nvy, z: nvz }, true);
    body.setAngvel({ x: av.x + ax * h, y: av.y + ay * h, z: av.z + az * h }, true);
    d.ex = nvx; d.ey = nvy - G * h; d.ez = nvz;

    // what each motor is doing (front-left, rear-left, front-right, rear-right): drives the sound and the propellers
    vA.set(ax, ay, az).applyQuaternion(qInv.copy(qCur).invert());
    const base = acc / (TWR * G), kp = vA.x * 0.0022, kr = vA.z * 0.0022, kyw = vA.y * 0.0035, s = Math.min(1, h * 30);
    d.thrust = base;
    d.motors[0] += (base + kp - kr + kyw - d.motors[0]) * s;
    d.motors[1] += (base - kp - kr - kyw - d.motors[1]) * s;
    d.motors[2] += (base + kp + kr - kyw - d.motors[2]) * s;
    d.motors[3] += (base - kp + kr + kyw - d.motors[3]) * s;
  }

  function read() {                                                      // after stepping: refresh the readable state
    const tr = body.translation(), lv = body.linvel(), rq = body.rotation();
    d.x = tr.x; d.y = tr.y; d.z = tr.z; d.vx = lv.x; d.vy = lv.y; d.vz = lv.z; d.speed = Math.hypot(lv.x, lv.z);
    qCur.set(rq.x, rq.y, rq.z, rq.w);
    vUp.set(0, 1, 0).applyQuaternion(qCur); d.upY = vUp.y;
    vA.set(0, 0, -1).applyQuaternion(qCur);
    if (vUp.y > 0.2 && Math.hypot(vA.x, vA.z) > 0.2) d.heading = Math.atan2(-vA.x, -vA.z);
    d.agl = tr.y - Math.max(Tr.groundH(tr.x, tr.z), 0);
    d.vf = -lv.x * Math.sin(d.yaw) - lv.z * Math.cos(d.yaw);
  }

  // Autopilot helper. cruise: turn toward the point and fly at it. Otherwise: hold position over it, without turning.
  function autoTo(tx, tz, c, cruise) {
    const dx = tx - d.x, dz = tz - d.z, dist = Math.hypot(dx, dz);
    if (cruise) {
      const err = Tr.angDiff(Math.atan2(-dx, -dz), d.yaw);
      c.yaw = Tr.clamp(err * 2.2, -1, 1);
      return { vf: Math.min(MAX_SPD, dist * 1.1 + 2) * Math.max(0.12, Math.cos(err)), vs: 0, dist: dist };
    }
    const sp = Math.min(14, dist * 1.6), ux = dist > 1e-3 ? dx / dist : 0, uz = dist > 1e-3 ? dz / dist : 0, sy = Math.sin(d.yaw), cy = Math.cos(d.yaw);
    c.yaw = 0;
    return { vf: (-ux * sy - uz * cy) * sp, vs: (ux * cy - uz * sy) * sp, dist: dist };
  }

  FL.flight = { d: d, MAX_SPD: MAX_SPD, create: create, teleport: teleport, arm: arm, disarm: disarm, control: control, read: read, autoTo: autoTo };
})();
