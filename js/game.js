/* Flight Log · the game itself: boot, renderer and effects, input, flight states, mini-games, HUD, loop.
   Rendering is three.js WebGPURenderer (falls back to WebGL 2). Physics is Rapier. The world is built in world.js. */
(function () {
  'use strict';
  const FL = window.FL, Site = window.Site, Tr = FL.terrain, A = FL.audio, Ph = FL.physics, F = FL.flight;
  const $ = (s) => document.querySelector(s), $$ = (s) => Array.prototype.slice.call(document.querySelectorAll(s));
  const canvas = $('#world');
  const PADS = Tr.PADS, ALLPADS = Tr.ALLPADS, HOME = Tr.HOME, clamp = Tr.clamp, lerp = Tr.lerp, angDiff = Tr.angDiff;

  // ---------- state ----------
  let T, TSL, FX, renderer, scene, camera, W, D, pipeline = null, buildPipeline = null, backendName = '';
  const anims = FL.anims = [], glowMats = [];
  let mode = 'menu';                 // menu | fly | landing | landed | rover
  let flightMode = 'loiter';         // loiter | althold | acro
  const FMODES = ['loiter', 'althold', 'acro'], FNAME = { loiter: 'LOITER', althold: 'ALT HOLD', acro: 'ACRO' }, FLABEL = { loiter: 'Easy', althold: 'Pilot', acro: 'Acro' };
  let activePad = HOME, nearPad = null, autopilot = null, prompt = null, landT = 0, settle = 0, airborne = false, padTimer = 0;
  const visited = {}; let visitedCount = 0, signalCount = 0, fenceAt = -10, crashes = 0, inverted = false, stuck = 0, shake = 0, safeT = 0;
  const safe = { x: HOME.x, y: 0, z: HOME.z, yaw: 0 };
  const keys = {}; let joy = null, sticks = { thr: 0, yaw: 0, pitch: 0, roll: 0 }, curAuto = null;
  const gp = { on: false, seen: false, lx: 0, ly: 0, rx: 0, ry: 0, prev: [], id: '' };
  const cam = { yaw: 0, oy: 0, op: 0, idle: 9, vy: 0 }, view = { w: 0, h: 0, off: 0 };
  let look = null, time = 0, last = 0, running = false, ready = false, paused = false, raf = 0, moved = false, frameN = 0, hudT = 0, chirpT = 4, mistV = 0;
  const race = { active: false, next: 0, t: 0, best: null, label: null }, pois = [];
  try { race.best = parseFloat(localStorage.getItem('flightlog-best')) || null; } catch (e) { /* storage blocked */ }
  const ACH = [
    ['wp', 'Logged all seven waypoints'], ['404', 'Found waypoint 404'], ['alt', 'Climbed to 404 m'], ['race', 'Finished the Gate Run'], ['ace', 'Gate Run in under 60 s'],
    ['maze', 'Solved the maze by hand'], ['solver', 'Watched the robot reduce and replay the maze'], ['drop', 'Payload within 2 m of the target'], ['sig', 'Received all 24 signals'],
    ['pilot', 'Landed by hand in a pilot mode'], ['goal', 'Scored at drone soccer'], ['smash', 'Knocked a crate stack flat'], ['flip', 'Flipped the drone in Acro and flew on']
  ];
  let eggs = {}, eggCount = 0;
  try { eggs = JSON.parse(localStorage.getItem('flightlog-ach') || '{}') || {}; } catch (e) { eggs = {}; }
  ACH.forEach((a) => { if (eggs[a[0]]) eggCount++; });
  const QUALITY = {
    ultra:  { label: 'Ultra',  pr: 3,    shadow: 4096, post: true,  ao: true,  tilt: 1, grass: 150000, air: true },
    high:   { label: 'High',   pr: 2,    shadow: 4096, post: true,  ao: false, tilt: 1, grass: 90000,  air: true },
    medium: { label: 'Medium', pr: 1.5,  shadow: 2048, post: true,  ao: false, tilt: 0, grass: 45000,  air: true },
    low:    { label: 'Low',    pr: 1.25, shadow: 0,    post: false, ao: false, tilt: 0, grass: 0,      air: false }
  };
  const QORDER = ['ultra', 'high', 'medium', 'low'];
  let quality = 'high', qualityChosen = false; const perf = { t: 0, n: 0, scale: 1, slow: 0 };

  // ---------- DOM ----------
  const hud = $('#hud'), boot = $('#boot'), panel = $('#panel'), landBtn = $('#landBtn'), toastEl = $('#toast'), menu = $('#menu'), mist = $('#mist');
  const joyEl = $('#joy'), joyKnob = joyEl.firstElementChild, radar = $('#radar'), rctx = radar.getContext('2d'), compassStrip = $('#compassStrip');
  const el = { alt: $('#rAlt'), spd: $('#rSpd'), wp: $('#rWp'), sig: $('#rSig'), egg: $('#rEgg'), mode: $('#rMode'), hdg: $('#hdg'), race: $('#race'), hint: $('#hint'),
               mzHud: $('#mazeHud'), mzPhase: $('#mzPhase'), mzPath: $('#mzPath'), mzSens: $('#mzSens') };
  let toastTimer = 0;
  function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2800); }
  function updateStats() {
    el.wp.textContent = visitedCount + '/' + PADS.length; el.sig.textContent = signalCount + '/' + Tr.SIGNALS.length; el.egg.textContent = eggCount + '/' + ACH.length;
    $('#achList').innerHTML = ACH.map((a) => '<li' + (eggs[a[0]] ? ' class="done"' : '') + '>' + a[1] + '</li>').join('');
    $('#achCount').textContent = eggCount + ' of ' + ACH.length;
  }
  function egg(key, msg) {
    if (eggs[key]) return;
    eggs[key] = true; eggCount++; updateStats(); A.play('achieve');
    try { localStorage.setItem('flightlog-ach', JSON.stringify(eggs)); } catch (e) { /* storage blocked */ }
    const a = ACH.filter((q) => q[0] === key)[0];
    toast(msg || ('Achievement: ' + (a ? a[1] : key)));
  }
  function addPoi(tag, text, pos, show, sticky) {
    const l = document.createElement('div'); l.className = 'wp gate off';
    l.innerHTML = '<i>' + tag + '</i><span>' + text + '</span><em></em>'; $('#labels').appendChild(l);
    pois.push({ el: l, pos: pos, show: show, sticky: !!sticky });
    return l;
  }
  (function buildHud() {
    const nav = $('#missions'), labels = $('#labels');
    PADS.forEach((p) => {
      const b = document.createElement('button'); b.type = 'button';
      b.setAttribute('aria-label', 'Auto-fly to waypoint ' + p.num + ', ' + p.name + ' (' + p.short + ')');
      b.innerHTML = '<i>' + p.num + '</i><span>' + p.name + '</span><em>' + p.short + '</em>';
      b.addEventListener('click', () => { b.blur(); A.play('click'); flyTo(p); });
      nav.appendChild(b); p.btn = b;
      const l = document.createElement('div'); l.className = 'wp off';
      l.innerHTML = '<i>' + p.num + '</i><span>' + p.name + '</span><em></em>'; labels.appendChild(l); p.label = l;
    });
    let html = '';
    for (let d = -180; d <= 540; d += 15) { const n = ((d % 360) + 360) % 360, card = n % 90 === 0 ? 'NESW'[n / 90] : (n % 30 === 0 ? ('0' + n / 10).slice(-2) : ''); html += '<span' + (n % 90 === 0 ? ' class="c"' : '') + '>' + card + '</span>'; }
    compassStrip.innerHTML = html;
    let s = ''; for (let i = 0; i < 16; i++) s += '<i></i>'; el.mzSens.innerHTML = s;
  })();

  // ---------- glow registry: materials that should bloom ----------
  function glow(m, hex, k) { glowMats.push({ m: m, hex: hex, k: k }); m.color.setHex(hex); return m; }
  function setGlow(m, hex, k) { for (let i = 0; i < glowMats.length; i++) if (glowMats[i].m === m) { glowMats[i].hex = hex; glowMats[i].k = k; } applyGlow(); }
  function applyGlow() { const on = QUALITY[quality].post && pipeline; glowMats.forEach((g) => { g.m.color.setHex(g.hex).multiplyScalar(on ? g.k : 1); }); }
  FL.glow = glow;

  // ---------- effects and quality ----------
  function setupPost() {
    const N = TSL;
    pipeline = new T.RenderPipeline(renderer);
    pipeline.outputColorTransform = false;
    const scenePass = N.pass(scene, camera); scenePass.options.samples = 4;
    let aoNode = null;
    buildPipeline = (q) => {
      if (q.ao && !aoNode) {                               // ambient occlusion from a depth + normal pre-pass
        const pre = N.pass(scene, camera); pre.transparent = false;
        pre.setMRT(N.mrt({ output: N.packNormalToRGB(N.normalView) }));
        const nrm = N.sample((uv) => N.unpackRGBToNormal(pre.getTextureNode().sample(uv)));
        aoNode = FX.ssao(pre.getTextureNode('depth'), nrm, camera);
        aoNode.radius.value = 2.2; aoNode.intensity.value = 1.3;
      }
      scenePass.contextNode = q.ao ? N.builtinAOContext(aoNode.getTextureNode().sample(N.screenUV).r) : null;
      scenePass.needsUpdate = true;
      const color = scenePass.getTextureNode('output');
      let node = color.add(FX.bloom(color, 0.3, 0.5, 1.0));
      if (q.tilt) {                                        // soft focus toward the top and bottom, like a miniature
        const tex = N.convertToTexture(node);
        node = N.Fn(() => { const k = N.uv().y.sub(0.52).abs().smoothstep(0.2, 0.5); return N.mix(tex, FX.hashBlur(tex, k.mul(0.0035), { repeats: N.float(18), premultipliedAlpha: true }), k); })();
      }
      node = node.mul(N.uv().sub(0.5).mul(N.vec2(1, 0.9)).length().smoothstep(0.35, 0.9).mul(-0.17).add(1));   // vignette
      pipeline.outputNode = N.renderOutput(node); pipeline.needsUpdate = true;
    };
  }
  function setQuality(name, quiet) {
    quality = name; const q = QUALITY[name], soft = !!q.shadow, sun = W.sunL;
    if (sun.castShadow !== soft) { sun.castShadow = soft; scene.traverse((o) => { if (o.material && !Array.isArray(o.material)) o.material.needsUpdate = true; }); }
    if (soft) sun.shadow.mapSize.set(q.shadow, q.shadow);
    W.grass.set(q.grass); W.motes.mesh.visible = q.air;
    if (q.post) buildPipeline(q);
    perf.scale = 1; applyGlow(); resize();
    $$('#gfx button').forEach((b) => b.classList.toggle('on', b.getAttribute('data-q') === name));
    if (!quiet) toast('Graphics: ' + q.label + ' · ' + backendName);
  }
  function chooseQuality(name) { qualityChosen = true; try { localStorage.setItem('flightlog-gfx-webgpu', name); } catch (e) { /* storage blocked */ } setQuality(name); }
  function draw() { if (QUALITY[quality].post) pipeline.render(); else renderer.render(scene, camera); }
  function resize() {
    if (!renderer) return;
    const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return;
    view.w = r.width; view.h = r.height;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALITY[quality].pr) * perf.scale);
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height; camera.fov = camera.aspect < 0.8 ? 74 : 58; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  // ---------- flight actions ----------
  function setFlightMode(m, quiet) {
    flightMode = m;
    el.mode.textContent = FNAME[m]; $('#modeName').textContent = FLABEL[m];
    const mb = $('#modeBtn'); mb.classList.remove('pulse'); void mb.offsetWidth; mb.classList.add('pulse');
    setHint(); el.hint.classList.remove('gone'); moved = false; F.d.altHold = F.d.y;
    if (!quiet) {
      A.play('mode', { n: FMODES.indexOf(m) }); A.say('Mode changed to ' + FNAME[m].toLowerCase());
      toast(m === 'loiter' ? 'Easy mode (Loiter): speed and height are held for you' : m === 'althold' ? 'Pilot mode (Alt Hold): you fly lean angle and climb rate' : 'Acro: rate mode, raw throttle, nothing levels the drone. Good luck.');
    }
  }
  function cycleMode() { setFlightMode(FMODES[(FMODES.indexOf(flightMode) + 1) % 3]); }
  function arm() { if (F.d.armed) return; F.arm(); if (flightMode !== 'loiter') F.d.altHold = F.d.y; A.play('arm'); A.say('Armed'); }
  function toggleArm() {
    if (mode !== 'fly') return;
    if (F.d.armed) {
      if (flightMode === 'loiter' && F.d.agl > 2.4) { toast('Easy mode will not disarm in the air. Land first, or switch mode.'); A.play('warn'); return; }
      F.disarm(); setTarget(null); A.play('disarm'); A.say('Disarmed'); toast('Disarmed');
    } else { arm(); toast('Armed'); }
  }
  function takeOff() {
    if (!ready) return;
    A.unlock(); A.resume();
    panel.hidden = true; boot.classList.add('away'); hud.hidden = false;
    if (mode === 'menu') cam.yaw = F.d.yaw;
    if (mode === 'landed') A.play('close');
    arm();
    mode = 'fly'; nearPad = null; airborne = false; padTimer = 0;
    canvas.focus({ preventScroll: true });
  }
  function setTarget(p) { if (autopilot) autopilot.btn.classList.remove('target'); autopilot = p; if (p) p.btn.classList.add('target'); }
  function flyTo(p) {
    if (!ready || mode === 'landing' || mode === 'rover' || paused) return;
    if (mode !== 'fly') takeOff();
    arm(); setTarget(p); toast('Autopilot to ' + p.num + ' ' + p.name);
  }
  function rtl() { if (mode === 'fly') { arm(); setTarget(HOME); toast('RTL: returning to Home Base'); A.say('Return to launch'); } }
  function beginLanding(p) {
    if (mode !== 'fly') return;
    if (W.payload.state === 'carry') resetPayload();
    if (race.active) { race.active = false; race.next = 0; raceUi(); }
    mode = 'landing'; landT = 0; settle = 0; activePad = p; setTarget(null); setPrompt(null); nearPad = null; arm();
  }
  function touchDown(byHand) {
    F.disarm(); A.play('land'); A.play('disarm');
    if (byHand && flightMode !== 'loiter') egg('pilot');
    mode = 'landed'; airborne = false; openPanel(activePad);
  }
  function nextPad(from) { const i = PADS.indexOf(from); for (let k = 1; k < PADS.length; k++) { const p = PADS[(i + k) % PADS.length]; if (!visited[p.id]) return p; } return null; }
  function openPanel(p) {
    const sec = document.getElementById(p.id), pb = $('#panelBody');
    $('#panelPad').textContent = 'Waypoint ' + p.num + ' / ' + p.name;
    $('#panelTitle').textContent = sec.querySelector('h2').textContent;
    pb.innerHTML = sec.querySelector('.sec-body').innerHTML;
    Array.prototype.forEach.call(pb.children, (c, i) => { c.removeAttribute('data-rv'); c.classList.remove('in'); c.style.setProperty('--i', Math.min(i, 14)); });
    pb.scrollTop = 0;
    if (p.secret) egg('404');
    else if (!visited[p.id]) {
      visited[p.id] = true; visitedCount++; p.btn.classList.add('done'); p.label.classList.add('done');
      p.beamMat.opacity = 0.07; setGlow(p.gemMat, FL.C.paper, 1); updateStats();
      if (visitedCount === PADS.length) egg('wp', 'All 7 waypoints logged. Thanks for flying.');
    }
    const next = nextPad(p), nb = $('#panelNext');
    if (next) { nb.hidden = false; nb.textContent = 'Next: ' + next.num + ' ' + next.name + ' →'; nb.onclick = () => flyTo(next); }
    else if (p.id !== 'contact') { nb.hidden = false; nb.textContent = 'All logged. Fly to Contact →'; nb.onclick = () => flyTo(PADS[6]); }
    else nb.hidden = true;
    panel.hidden = false; A.play('open');
    $('#panelClose').focus({ preventScroll: true });
  }
  function respawn(why) {
    crashes++; inverted = false; stuck = 0;
    F.teleport(safe.x, safe.y + 2.5, safe.z, safe.yaw); F.arm(); F.d.spool = 0.6;
    if (W.payload.state === 'carry') resetPayload();
    setTarget(null); $('#flash').classList.remove('go'); void $('#flash').offsetWidth; $('#flash').classList.add('go');
    toast(why + ' Respawned at the last safe position.');
  }
  function setPrompt(pr) { if ((pr && pr.key) === (prompt && prompt.key)) return; prompt = pr; landBtn.hidden = !pr; if (pr) { landBtn.innerHTML = pr.html; relabel(landBtn); } }

  // ---------- Gate Run ----------
  function raceUi() {
    W.gates.forEach((g, i) => { g.mat.color.setHex(i === race.next ? FL.C.signal : i < race.next ? FL.C.paper : FL.C.ink); g.mat.opacity = i === race.next ? 1 : i < race.next ? 0.3 : 0.6; g.mat.emissive.setHex(i === race.next ? FL.C.signal : 0); });
    el.race.hidden = !(race.active || W.maze.active);
    race.label.children[1].textContent = race.active ? 'Gate ' + (race.next + 1) + '/' + W.gates.length : 'Gate Run' + (race.best ? ' · best ' + race.best.toFixed(1) + ' s' : ' · start');
  }
  function raceStep(dt, d) {
    if (race.active) { race.t += dt; if (race.t > 150) { race.active = false; race.next = 0; toast('Gate Run timed out'); raceUi(); return; } }
    const g = W.gates[race.next];
    if (Math.hypot(g.x - d.x, g.y - d.y, g.z - d.z) > 6.6) return;
    if (race.next === 0) { race.active = true; race.t = 0; A.play('start'); toast('Gate Run started. ' + W.gates.length + ' gates, follow the orange ring.'); }
    else A.play('gate', { n: race.next });
    race.next++;
    if (race.next === W.gates.length) {
      const t = race.t, best = !race.best || t < race.best;
      if (best) { race.best = t; try { localStorage.setItem('flightlog-best', t.toFixed(2)); } catch (e) { /* storage blocked */ } }
      race.active = false; race.next = 0; A.play('finish'); egg('race'); if (t < 60) egg('ace');
      toast('Gate Run complete: ' + t.toFixed(1) + ' s' + (best ? ' · new best' : ' · best ' + race.best.toFixed(1) + ' s'));
    }
    raceUi();
  }

  // ---------- Maze Run: drive the line follower, or watch it solve the maze the way the real one does ----------
  // Dry run with the left-hand rule, recording a turn at every junction; dead ends are reduced on the fly
  // (x B y becomes the single turn with the same total angle); then the shortened list is replayed at speed.
  const LSRB = ['L', 'S', 'R', 'B'], ANG = { L: 3, S: 0, R: 1, B: 2 }, FROM = ['S', 'R', 'B', 'L'], DIRK = 'NESW', DR = [-1, 0, 1, 0], DC = [0, 1, 0, -1];
  const yawOf = (dir) => -dir * Math.PI / 2;
  function reduce(path) { let did = null; while (path.length >= 3 && path[path.length - 2] === 'B') { const y = path.pop(); path.pop(); const x = path.pop(), r = FROM[(ANG[x] + 2 + ANG[y]) % 4]; did = x + 'B' + y + ' → ' + r; path.push(r); } return did; }
  function mazeHud() {
    const mz = W.maze, run = mz.run;
    el.mzHud.hidden = !mz.active;
    if (!mz.active) return;
    el.mzPhase.textContent = !run ? 'MANUAL · drive to the white box' : run.phase === 'explore' ? 'DRY RUN · left-hand rule' : run.phase === 'reduce' ? 'REDUCED · ' + run.raw + ' turns down to ' + run.path.length : 'FINAL RUN · replaying ' + run.path.length + ' turns';
    el.mzPath.innerHTML = run ? run.path.map((c, i) => (run.phase === 'replay' && i < run.idx ? '<s>' + c + '</s>' : c)).join(' ') + (run.note ? ' <b>' + run.note + '</b>' : '') : 'Press <kbd data-k="X">X</kbd> and the robot solves it';
    relabel(el.mzPath);
  }
  function resetBot() {
    const mz = W.maze, b = mz.bot, s = mz.cell(0, 0);
    Ph.reset(b.h, s[0], mz.floor + 0.32, s[1], [0, 0, 0, 1]);
    b.x = s[0]; b.z = s[1]; b.speed = 0; b.dir = mz.open[0][0].S ? 2 : 1; b.yaw = yawOf(b.dir);
  }
  function startMaze() {
    if (mode !== 'fly') return;
    const mz = W.maze;
    mode = 'rover'; mz.active = true; mz.t = 0; mz.run = null; mz.usedAuto = false; resetBot(); mz.camYaw = mz.bot.yaw;
    setTarget(null); setPrompt({ key: 'maze-auto', html: 'Let the robot solve it <kbd data-k="X">X</kbd>', run: mazeAuto });
    raceUi(); mazeHud(); toast('Maze Run: W S drive, A D steer. X runs the solver, Esc exits.');
  }
  function exitMaze() { if (mode !== 'rover') return; const mz = W.maze; mz.active = false; mz.run = null; mz.bot.speed = 0; A.robot(0); mode = 'fly'; setPrompt(null); raceUi(); mazeHud(); }
  function mazeAuto() {
    const mz = W.maze; if (!mz.active || mz.run) return;
    resetBot(); mz.t = 0; mz.usedAuto = true; setPrompt(null);
    mz.run = { phase: 'explore', path: [], raw: 0, idx: 0, r: 0, c: 0, tr: 0, tc: 0, turn: null, wait: 0.4, pe: 0, v: 9, note: '', bits: 0 };
    decide(); mazeHud();
  }
  function decide() {                                      // at a node: pick the next branch
    const mz = W.maze, b = mz.bot, run = mz.run, o = mz.open[run.r][run.c];
    if (run.r === mz.goal[0] && run.c === mz.goal[1]) {
      if (run.phase === 'explore') { run.phase = 'reduce'; run.wait = 2.6; run.note = ''; A.play('solve'); }
      else { const t = mz.t; exitMaze(); A.play('finish'); egg('solver'); toast('Shortest path replayed in ' + t.toFixed(1) + ' s. Now try it by hand.'); }
      mazeHud(); return;
    }
    const can = (k) => o[DIRK[(b.dir + [3, 0, 1, 2][k]) % 4]];      // L, S, R, B relative to the heading
    const junction = can(0) || can(2) || !can(1);
    let pick;
    if (run.phase === 'explore') {
      pick = can(0) ? 0 : can(1) ? 1 : can(2) ? 2 : 3;
      if (junction) { run.path.push(LSRB[pick]); run.raw++; const did = reduce(run.path); if (did) run.note = did; }
    } else pick = junction ? LSRB.indexOf(run.path[run.idx++]) : 1;
    if (pick < 0 || !can(pick)) pick = can(1) ? 1 : can(0) ? 0 : can(2) ? 2 : 3;      // never drive into a kerb
    const nd = (b.dir + [3, 0, 1, 2][pick]) % 4;
    if (nd !== b.dir) { run.turn = b.yaw + angDiff(yawOf(nd), b.yaw); A.play('turn'); }
    b.dir = nd; run.tr = run.r + DR[nd]; run.tc = run.c + DC[nd];
    mazeHud();
  }
  function sense() {                                       // sixteen sensors across the nose: weighted centroid of the ones on the line
    const mz = W.maze, b = mz.bot, fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw);
    let sum = 0, n = 0, bits = 0;
    for (let i = 0; i < 16; i++) { const off = (i - 7.5) * 0.159; if (mz.onLine(b.x + fx * 1.53 + rx * off, b.z + fz * 1.53 + rz * off)) { sum += off; n++; bits |= 1 << i; } }
    if (mz.run) mz.run.bits = bits; else mz.bits = bits;
    return n ? sum / n : null;
  }
  function botPre(h) {
    const mz = W.maze, b = mz.bot, run = mz.run, tr = b.h.body.translation();
    b.x = tr.x; b.z = tr.z; mz.t += h;
    let want = 0;
    if (run) {
      if (run.wait > 0) {
        run.wait -= h;
        if (run.wait <= 0 && run.phase === 'reduce') { resetBot(); run.phase = 'replay'; run.r = run.c = 0; run.idx = 0; run.v = 14; run.wait = 0.5; mz.t = 0; decide(); }
      } else if (run.turn !== null) {                      // pivot on the spot, like the encoder-counted turns on the real robot
        const dq = run.turn - b.yaw, st = Math.sign(dq) * Math.min(Math.abs(dq), (run.phase === 'replay' ? 11 : 7) * h);
        b.yaw += st; if (Math.abs(dq) < 0.01) { b.yaw = run.turn; run.turn = null; run.pe = 0; }
      } else {
        const tg = mz.cell(run.tr, run.tc), dx = tg[0] - b.x, dz = tg[1] - b.z, dist = Math.hypot(dx, dz);
        if (dist < 0.3 || (dist < 1.2 && (dx * -Math.sin(b.yaw) + dz * -Math.cos(b.yaw)) < 0)) { run.r = run.tr; run.c = run.tc; decide(); }
        else {
          const e = sense(), bearing = angDiff(Math.atan2(-dx, -dz), b.yaw);
          if (e === null) b.yaw += bearing * 6 * h;
          else { b.yaw -= (2.4 * e + 0.09 * (e - run.pe) / h) * h; b.yaw += bearing * 1.2 * h; run.pe = e; }   // PD on the line position
          want = run.v * (dist < 1.6 ? 0.55 : 1);
        }
      }
    } else {
      const c = readInput(); want = (c.pitch || c.thr) * 9; b.yaw += (c.yaw || -c.roll) * 2.9 * h; sense();
    }
    b.speed += (want - b.speed) * Math.min(1, h * 9);
    const lv = b.h.body.linvel();
    b.h.body.setLinvel({ x: -Math.sin(b.yaw) * b.speed, y: lv.y, z: -Math.cos(b.yaw) * b.speed }, true);
  }
  function botPost() {
    const mz = W.maze, b = mz.bot, tr = b.h.body.translation();
    b.x = tr.x; b.z = tr.z; b.model.position.set(tr.x, tr.y - 0.32, tr.z); b.model.rotation.y = b.yaw;
    if (!mz.active) return;
    A.robot(b.speed);
    const g = mz.cell(mz.goal[0], mz.goal[1]);
    if (!mz.run && Math.hypot(b.x - g[0], b.z - g[1]) < 1.4) { const t = mz.t; exitMaze(); A.play('finish'); egg('maze'); toast('Maze solved by hand in ' + t.toFixed(1) + ' s'); }
  }

  // ---------- Payload Drop: the crate hangs from a real rope joint ----------
  function resetPayload() { const p = W.payload; Ph.unrope(p.joint); p.joint = null; p.state = 'idle'; p.rope.visible = false; Ph.home(p.h); }
  function pickUp() {
    const p = W.payload, d = F.d; if (p.state !== 'idle') return;
    Ph.reset(p.h, d.x, d.y - 4.0, d.z, [0, 0, 0, 1]);
    p.joint = Ph.rope(d.handle, [0, -0.55, 0], p.h, [0, 0.76, 0], 2.7);
    p.state = 'carry'; p.target = p.targets[(Math.random() * p.targets.length) | 0]; p.rope.visible = true; A.play('pick');
    toast('Payload on board. Deliver it to the ' + p.target.name + ' target.');
  }
  function release() { const p = W.payload; if (p.state !== 'carry') return; Ph.unrope(p.joint); p.joint = null; p.state = 'fall'; p.t = 0; p.rope.visible = false; A.play('drop'); setPrompt(null); }
  function payloadStep(dt) {
    const p = W.payload, c = p.crate.position;
    if (p.state === 'carry') {
      const a = D.g.position, dx = c.x - a.x, dy = c.y + 0.76 - (a.y - 0.55), dz = c.z - a.z, len = Math.hypot(dx, dy, dz);
      p.rope.position.set(a.x + dx / 2, a.y - 0.55 + dy / 2, a.z + dz / 2); p.rope.scale.set(1, len, 1);
      p.rope.quaternion.setFromUnitVectors(up, tmp.set(dx, dy, dz).normalize());
    } else if (p.state === 'fall') {
      p.t += dt;
      const lv = p.h.body.linvel();
      if ((p.t > 0.7 && Math.hypot(lv.x, lv.y, lv.z) < 0.5) || p.t > 8) {
        const t = p.target, dist = Math.hypot(c.x - t.x, c.z - t.z), on = dist < 7.6 && Math.abs(c.y - t.y - 0.74) < 1.2;
        p.state = 'done'; p.t = 0;
        if (on && dist < 2) egg('drop');
        toast(on ? 'Payload came to rest ' + dist.toFixed(1) + ' m from the centre.' + (dist < 2 ? ' Bullseye.' : '') : 'Payload missed the target by ' + Math.round(dist) + ' m.');
      }
    } else if (p.state === 'done') { p.t += dt; if (p.t > 6) resetPayload(); }
    else if (c.y < -1 || Math.hypot(c.x, c.z) > 300) Ph.home(p.h);
  }

  // Easy mode: the height to line up with near the next gate, an uncollected signal, the payload or its drop zone
  function attract(x, z, vx, vz) {
    if (mode !== 'fly' || autopilot || flightMode !== 'loiter') return null;
    let y = null, w = 0;
    let dist = 999;
    const pull = (ox, oz, oy, r0, r1) => {                  // judged by time to arrive, so a fast approach starts lining up sooner
      const dd = Math.hypot(ox - x, oz - z), closing = dd > 0.1 ? Math.max(0, (vx * (ox - x) + vz * (oz - z)) / dd) : 0, eff = dd - closing * 0.9;
      if (eff > r1) return; const k = 1 - Tr.sst(r0, r1, eff); if (k > w) { w = k; y = oy; dist = dd; }
    };
    const g = W.gates[race.next]; pull(g.x, g.z, g.y, 22, 64);
    for (let i = 0; i < W.signals.length; i++) { const s = W.signals[i]; if (!s.got) pull(s.x, s.z, s.y, 5, 26); }
    const p = W.payload, c = p.crate.position;
    if (p.state === 'idle') pull(c.x, c.z, c.y + 5.5, 6, 30);
    else if (p.state === 'carry') pull(p.target.x, p.target.z, p.target.y + 9.5, 14, 60);
    return y === null ? null : { y: y, w: w, d: dist };
  }
  F.attract = attract;

  // ---------- minimap: the island drawn once from the terrain, then panned under the drone ----------
  let mapImg = null; const MAP_PX = 512, MAP_M = 600;
  function buildMapImage() {
    const cv = document.createElement('canvas'); cv.width = cv.height = MAP_PX;
    const x = cv.getContext('2d'), img = x.createImageData(MAP_PX, MAP_PX), px = img.data, k = MAP_M / MAP_PX;
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    for (let j = 0; j < MAP_PX; j++) for (let i = 0; i < MAP_PX; i++) {
      const wx = -MAP_M / 2 + (i + 0.5) * k, wz = -MAP_M / 2 + (j + 0.5) * k, h = Tr.groundH(wx, wz);
      let col;
      if (h < -0.3) col = mix([120, 196, 198], [52, 120, 160], Tr.clamp(-h / 7, 0, 1));
      else if (h < 1.6) col = [222, 206, 160];
      else {
        const sl = Tr.slopeAt(wx, wz); col = mix([134, 168, 92], [96, 134, 72], Tr.clamp((h - 2) / 18, 0, 1));
        if (sl > 0.75) col = [146, 140, 128]; if (h > 26) col = [240, 236, 228];
        const hs = Tr.groundH(wx - 2, wz - 2) - h; col = col.map((v) => Tr.clamp(v + hs * 9, 0, 255));       // hill shading from the north-west
      }
      const o = (j * MAP_PX + i) * 4; px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2]; px[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    const s = MAP_PX / MAP_M, toP = (v) => (v + MAP_M / 2) * s;
    x.fillStyle = 'rgba(38,70,44,.55)';
    W.layout.trees.forEach((t) => { x.beginPath(); x.arc(toP(t.x), toP(t.z), Math.max(1, t.r * s * 0.8), 0, 6.283); x.fill(); });
    x.fillStyle = 'rgba(37,35,30,.8)';
    W.blobs.forEach((b) => { x.beginPath(); x.arc(toP(b.x), toP(b.z), Math.max(2, b.r * s * 0.5), 0, 6.283); x.fill(); });
    mapImg = cv;
  }

  // ---------- key hints follow the device you are using: keyboard, or a gamepad (Xbox-style labels) ----------
  let device = 'kb';
  const KEYS = { Space: ['Space', 'A'], M: ['M', 'Y'], P: ['P', 'Select'], R: ['R', 'Start'], X: ['X', 'X'], H: ['H', 'X'], Esc: ['Esc', 'B'] };
  const kk = (n) => '<kbd data-k="' + n + '">' + n + '</kbd>';
  function relabel(root) {
    const pad = device === 'pad';
    Array.prototype.forEach.call((root || document).querySelectorAll('kbd[data-k]'), (k) => {
      const lab = KEYS[k.getAttribute('data-k')]; if (!lab) return;
      const t = lab[pad ? 1 : 0]; k.textContent = t;
      k.classList.toggle('pad', pad); k.classList.toggle('wide', pad && t.length > 1);
    });
  }
  function setHint() {
    const pad = device === 'pad', easy = flightMode === 'loiter';
    el.hint.innerHTML = pad
      ? (easy ? '<b>Left stick</b> fly ' + kk('Space') + ' land ' + kk('M') + ' mode ' + kk('P') + ' menu'
              : '<b>Left stick</b> throttle, yaw <b>Right stick</b> pitch, roll ' + kk('R') + ' arm ' + kk('P') + ' menu')
      : (easy ? '<kbd>W</kbd><kbd>S</kbd> fly <kbd>A</kbd><kbd>D</kbd> turn ' + kk('Space') + ' land ' + kk('M') + ' mode ' + kk('P') + ' menu'
              : '<kbd>W</kbd><kbd>S</kbd> throttle <kbd>A</kbd><kbd>D</kbd> yaw <kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> pitch, roll ' + kk('R') + ' arm ' + kk('P') + ' menu');
    relabel(el.hint);
  }
  function setDevice(dv) {
    if (dv === device) return;
    device = dv;
    const pad = dv === 'pad';
    $('#modeHelp').textContent = 'mode · press ' + (pad ? 'Y' : 'M') + ' to switch';
    $('#modeBtn').title = 'Switch flight mode (' + (pad ? 'Y' : 'M') + ')';
    $('#menuBtn').title = 'Controls, achievements and settings (' + (pad ? 'Select' : 'P') + ')';
    $('#bootKeys').innerHTML = pad
      ? '<b>Fly</b> left stick · <b>Land</b> A · <b>Arm</b> Start · <b>Look</b> D-pad · <b>Menu</b> Select<br><b>Modes</b> Y cycles Easy, Pilot and Acro · <b>Pilot</b> left stick throttle and yaw, right stick pitch and roll'
      : bootKeysKb;
    setHint(); relabel(document);
  }
  const bootKeysKb = $('#bootKeys').innerHTML;

  // ---------- input ----------
  const KEYMAP = { ' ': 'Space', Spacebar: 'Space' }; 'wasdqeijklrmhgnpx'.split('').forEach((k) => { KEYMAP[k] = KEYMAP[k.toUpperCase()] = 'Key' + k.toUpperCase(); });
  const HOLD = {}; 'ArrowUp ArrowDown ArrowLeft ArrowRight KeyW KeyA KeyS KeyD KeyQ KeyE KeyI KeyJ KeyK KeyL'.split(' ').forEach((k) => { HOLD[k] = 1; });
  const keyCode = (e) => e.code || KEYMAP[e.key] || e.key;
  window.addEventListener('keydown', (e) => {
    if (Site.mode() !== 'game' || e.ctrlKey || e.metaKey || e.altKey) return;
    const code = keyCode(e);
    A.unlock(); setDevice('kb');
    if (code === 'Escape') { if (paused) closeMenu(); else if (mode === 'landed') takeOff(); else if (mode === 'rover') exitMaze(); return; }
    if (code === 'KeyP' && mode !== 'menu' && !e.repeat) { if (paused) closeMenu(); else openMenu('controls'); return; }
    if (paused || (mode !== 'fly' && mode !== 'rover' && mode !== 'landing')) return;
    if (HOLD[code]) { keys[code] = true; e.preventDefault(); return; }
    if (e.repeat) return;
    if (code === 'KeyM') cycleMode();
    else if (code === 'KeyR') toggleArm();
    else if (code === 'KeyH') rtl();
    else if (code === 'KeyG') chooseQuality(QORDER[(QORDER.indexOf(quality) + 1) % QORDER.length]);
    else if (code === 'KeyN') setSound(!A.isEnabled());
    else if (code === 'KeyX' && mode === 'rover') mazeAuto();
    else if (code === 'Space' || code === 'Enter') { if (e.target.closest && e.target.closest('button,a')) return; e.preventDefault(); if (prompt) prompt.run(); }
  });
  window.addEventListener('keyup', (e) => { delete keys[keyCode(e)]; });
  window.addEventListener('blur', () => { for (const k in keys) delete keys[k]; endJoy(); });
  canvas.tabIndex = -1;
  canvas.addEventListener('pointerdown', (e) => {
    A.unlock();
    if (mode !== 'fly' && mode !== 'rover') return;
    joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 };
    joyEl.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'; joyKnob.style.transform = 'none'; joyEl.classList.add('on');
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!joy || e.pointerId !== joy.id) return;
    let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy; const m = Math.hypot(dx, dy);
    if (m > 55) { dx *= 55 / m; dy *= 55 / m; }
    joy.dx = dx / 55; joy.dy = dy / 55; joyKnob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  });
  function endJoy(e) { if (joy && (!e || e.pointerId === joy.id)) { joy = null; joyEl.classList.remove('on'); } }
  canvas.addEventListener('pointerup', endJoy); canvas.addEventListener('pointercancel', endJoy);

  function dead(v) { return Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86; }
  function pollGamepad(dt) {
    gp.on = false; let g = null;
    try { const list = navigator.getGamepads ? navigator.getGamepads() : []; for (let i = 0; i < list.length; i++) if (list[i] && list[i].connected) { g = list[i]; break; } } catch (e) { return; }
    if (!g) { if (gp.seen && gp.id) { gp.id = ''; $('#padState').textContent = 'No gamepad detected. Plug one in and press a button.'; } return; }
    gp.on = true; gp.lx = dead(g.axes[0] || 0); gp.ly = dead(g.axes[1] || 0); gp.rx = dead(g.axes[2] || 0); gp.ry = dead(g.axes[3] || 0);
    if (gp.id !== g.id) { gp.id = g.id; $('#padState').textContent = 'Connected: ' + g.id; }
    if (!gp.seen) { gp.seen = true; toast('Gamepad connected. Sticks are Mode 2. Press Select for the controls menu.'); }
    if (gp.lx || gp.ly || gp.rx || gp.ry || g.buttons.some((b) => b && b.pressed)) setDevice('pad');
    const dn = (i) => !!(g.buttons[i] && g.buttons[i].pressed), edge = (i) => { const v = dn(i), e = v && !gp.prev[i]; gp.prev[i] = v; return e; };
    const a = edge(0), b = edge(1), x = edge(2), y = edge(3), sel = edge(8), st = edge(9);
    if (a || st || sel) A.unlock();
    if (sel && mode !== 'menu') { if (paused) closeMenu(); else openMenu('controls'); }
    if (paused) { if (b) closeMenu(); return; }
    if (a) { if (mode === 'menu' || mode === 'landed') takeOff(); else if (prompt) prompt.run(); }
    if (st) { if (mode === 'menu' || mode === 'landed') takeOff(); else toggleArm(); }
    if (b) { if (mode === 'landed') takeOff(); else if (mode === 'rover') exitMaze(); }
    if (y) cycleMode();
    if (x) { if (mode === 'rover') mazeAuto(); else rtl(); }
    const cy = (dn(14) ? 1 : 0) - (dn(15) ? 1 : 0) + (flightMode === 'loiter' ? -gp.rx : 0), cp = (dn(12) ? 1 : 0) - (dn(13) ? 1 : 0) + (flightMode === 'loiter' ? -gp.ry : 0);
    if (cy || cp) lookBy(cy * dt, cp * dt);
  }
  function lookBy(dy, dp) { cam.oy = clamp(cam.oy + dy * 1.8, -Math.PI, Math.PI); cam.op = clamp(cam.op + dp * 1.2, -0.45, 1.0); cam.idle = 0; }
  const IN = { thr: 0, yaw: 0, pitch: 0, roll: 0, active: false };
  function readInput() {
    const c = IN, up = keys.ArrowUp, dn = keys.ArrowDown, lf = keys.ArrowLeft, rt = keys.ArrowRight;
    c.thr = c.yaw = c.pitch = c.roll = 0;
    if (flightMode === 'loiter' || mode === 'rover') {
      if (keys.KeyW || up) c.pitch += 1; if (keys.KeyS || dn) c.pitch -= 1;
      if (keys.KeyA || lf) c.yaw += 1; if (keys.KeyD || rt) c.yaw -= 1;
      if (keys.KeyQ) c.roll -= 1; if (keys.KeyE) c.roll += 1;
    } else {
      if (keys.KeyW) c.thr += 1; if (keys.KeyS) c.thr -= 1;
      if (keys.KeyA) c.yaw += 1; if (keys.KeyD) c.yaw -= 1;
      if (up) c.pitch += 1; if (dn) c.pitch -= 1;
      if (lf) c.roll -= 1; if (rt) c.roll += 1;
    }
    if (joy) { if (Math.abs(joy.dy) > 0.12) c.pitch = -joy.dy; if (Math.abs(joy.dx) > 0.12) c.yaw = -joy.dx; }
    if (gp.on) {
      if (flightMode === 'loiter' || mode === 'rover') { if (gp.ly) c.pitch = -gp.ly; if (gp.lx) c.yaw = -gp.lx; }
      else if (gp.lx || gp.ly || gp.rx || gp.ry) { c.thr = -gp.ly; c.yaw = -gp.lx; c.pitch = -gp.ry; c.roll = gp.rx; }
    }
    c.active = !!(c.thr || c.yaw || c.pitch || c.roll);
    return c;
  }

  // ---------- menu ----------
  function openMenu(tab) {
    if (!ready) return;
    paused = true; menu.hidden = false; A.play('open');
    $$('#menu [data-tab]').forEach((b) => b.classList.toggle('on', b.getAttribute('data-tab') === tab));
    $$('#menu .tab').forEach((s) => { s.hidden = s.id !== 'tab-' + tab; });
    for (const k in keys) delete keys[k];
    $('#menuResume').focus({ preventScroll: true });
  }
  function closeMenu() { paused = false; menu.hidden = true; A.play('close'); last = 0; canvas.focus({ preventScroll: true }); }
  function setSound(on) { A.setEnabled(on); $$('#snd button').forEach((b) => b.classList.toggle('on', (b.getAttribute('data-s') === 'on') === on)); toast(on ? 'Sound on' : 'Sound off'); }
  function setVoice(on) { A.setVoice(on); $$('#voc button').forEach((b) => b.classList.toggle('on', (b.getAttribute('data-s') === 'on') === on)); }
  $$('#menu [data-tab]').forEach((b) => b.addEventListener('click', () => { A.play('click'); openMenu(b.getAttribute('data-tab')); }));
  $('#menuBtn').addEventListener('click', (e) => { e.currentTarget.blur(); openMenu('controls'); });
  $('#menuResume').addEventListener('click', closeMenu); $('#menuClose').addEventListener('click', closeMenu);
  $('#bootControls').addEventListener('click', () => { A.unlock(); openMenu('controls'); });
  $$('#snd button').forEach((b) => b.addEventListener('click', () => setSound(b.getAttribute('data-s') === 'on')));
  $$('#voc button').forEach((b) => b.addEventListener('click', () => setVoice(b.getAttribute('data-s') === 'on')));
  $$('#gfx button').forEach((b) => b.addEventListener('click', () => { b.blur(); chooseQuality(b.getAttribute('data-q')); }));
  $$('#rnd button').forEach((b) => b.addEventListener('click', () => {
    const want = b.getAttribute('data-r');
    if (want === 'webgpu' && !navigator.gpu) { toast('This browser has no WebGPU'); return; }
    if ((want === 'webgpu') === (backendName === 'WebGPU')) return;
    const u = new URL(location.href); u.searchParams.delete('webgl'); u.searchParams.delete('webgpu');
    if (want === 'webgl') u.searchParams.set('webgl', '');
    location.href = u.href.replace('webgl=', 'webgl');
  }));
  $('#startBtn').addEventListener('click', takeOff);
  $('#panelClose').addEventListener('click', takeOff); $('#panelTakeoff').addEventListener('click', takeOff);
  landBtn.addEventListener('click', () => { if (prompt) prompt.run(); });
  $('#modeBtn').addEventListener('click', (e) => { e.currentTarget.blur(); cycleMode(); });

  // ---------- simulation ----------
  let up, tmp, v3;
  function preStep(h) {
    F.control(h, sticks, flightMode, curAuto);
    if (mode === 'rover') botPre(h);
    // prop wash: light things under the drone get blown away from it
    const d = F.d; if (!d.armed || d.thrust < 0.1) return;
    const tr = d.handle.body.translation();
    for (let i = 0; i < Ph.dyn.length; i++) {
      const q = Ph.dyn[i]; if (q.tag === 'drone' || q.tag === 'bot' || (q.tag === 'payload' && W.payload.state === 'carry')) continue;
      const t = q.body.translation(), dx = t.x - tr.x, dz = t.z - tr.z, dist = Math.hypot(dx, dz), below = tr.y - t.y;
      if (dist > 7 || below < 0 || below > 12) continue;
      const k = 34 * d.thrust * (1 - dist / 7) * (1 - below / 12) * q.body.mass() * h, n = Math.max(dist, 0.6);
      if (k > 0.002) q.body.applyImpulse({ x: dx / n * k, y: -k * 0.3, z: dz / n * k }, true);
    }
  }
  function update(dt) {
    time += dt; pollGamepad(dt);
    const d = F.d; let c = ZERO, auto = null;
    if (keys.KeyJ || keys.KeyL || keys.KeyI || keys.KeyK) lookBy(((keys.KeyJ ? 1 : 0) - (keys.KeyL ? 1 : 0)) * dt, ((keys.KeyI ? 1 : 0) - (keys.KeyK ? 1 : 0)) * dt);
    if (mode === 'fly') {
      c = readInput();
      if (c.active) { if (autopilot) setTarget(null); if (!moved) { moved = true; el.hint.classList.add('gone'); } if (!d.armed && flightMode === 'loiter') arm(); }
      if (autopilot) { const a = F.autoTo(autopilot.x, autopilot.z, c, true); auto = { vf: a.vf, vs: 0 }; if (a.dist < 3.2) beginLanding(autopilot); }
      else if (flightMode === 'loiter' && !keys.KeyQ && !keys.KeyE) {
        const gt = W.gates[race.next], dx = gt.x - d.x, dz = gt.z - d.z, dist = Math.hypot(dx, dz);
        const fwd = -dx * Math.sin(d.yaw) - dz * Math.cos(d.yaw), side = dx * Math.cos(d.yaw) - dz * Math.sin(d.yaw);
        if (dist < 34 && fwd > 3 && Math.abs(side) < 9 && c.pitch > 0.2) c.roll = clamp(side * 0.16, -0.7, 0.7);
      }
    }
    if (mode === 'landing') {
      landT += dt;
      const a = F.autoTo(activePad.x, activePad.z, ZERO2, false), above = d.y - 0.93 - (activePad.h + 0.7);
      auto = { vf: a.vf, vs: a.vs };
      if (a.dist > 1.8 && above < 4) auto.alt = activePad.h + 6.5; else auto.vy = above > 2.5 ? -6 : -2.4;
      if (d.armed && above < 0.15 && Math.abs(d.vy) < 1.5) { F.disarm(); A.play('land'); }
      if (!d.armed) { settle += dt; if (settle > 0.45) touchDown(false); }
      else if (landT > 10) { F.teleport(activePad.x, activePad.h + 1.65, activePad.z, d.yaw); touchDown(false); }
      c = ZERO2;
    } else if (mode === 'rover') auto = { vf: 0, vs: 0 };
    sticks = c; curAuto = auto;

    const alpha = Ph.step(dt, preStep);
    F.read(); Ph.sync(alpha); botPost();

    if (mode === 'fly') flyLogic(dt, d);
    if (mode !== 'fly' && mode !== 'landing' && mode !== 'rover') { /* parked */ }
    payloadStep(dt);
    // knocks: anything loose that changed speed sharply made a noise
    for (let i = 0; i < Ph.dyn.length; i++) {
      const q = Ph.dyn[i]; if (q.tag === 'drone' || q.tag === 'bot' || q.body.isSleeping()) { q.lv = 0; continue; }
      const lv = q.body.linvel(), s = Math.hypot(lv.x, lv.y, lv.z);
      if (q.lv !== undefined && Math.abs(s - q.lv) > 2.2) A.play('knock', { v: Math.min(1, Math.abs(s - q.lv) / 12) });
      q.lv = s;
    }
    // soccer and crates
    const sc = W.soccer, bt = sc.h.body.translation();
    if (sc.cool > 0) { sc.cool -= dt; if (sc.cool <= 0) Ph.home(sc.h); }
    else if (bt.x > sc.x0 && bt.x < sc.x1 && bt.z > sc.z0 && bt.z < sc.z1 && bt.y < sc.y1) { sc.cool = 2.5; A.play('goal'); egg('goal'); toast('GOAL!'); }
    else if (bt.y < -1 || Math.hypot(bt.x - Tr.FIELD.x, bt.z - Tr.FIELD.z) > 75) Ph.home(sc.h);
    if (frameN % 30 === 0 && !eggs.smash) { let n = 0; W.crates.forEach((q) => { const t = q.body.translation(); if (Math.hypot(t.x - q.hx, t.y - q.hy, t.z - q.hz) > 2.2) n++; }); if (n >= 7) egg('smash'); }

    // drone model, sound, world
    const rot = d.armed ? 0.25 + d.thrust : 0;
    for (let i = 0; i < 4; i++) { const p = D.props[i], s = d.armed ? 0.3 + d.motors[i] * 1.3 : d.motors[i]; p.g.rotation.y += p.dir * s * 60 * dt; p.blades.visible = s < 0.55; }
    D.discMat.opacity = clamp(rot * 0.9, 0, 0.85);
    D.led.visible = Math.sin(time * 8) > 0 || !d.armed;
    D.gimbal.rotation.x += ((nearPad || mode === 'landing' ? -0.9 : -0.25 - d.pitchCmd * 0.6) - D.gimbal.rotation.x) * Math.min(1, dt * 3);
    A.motors(d.motors, d.armed);
    A.ambient(Math.hypot(d.vx, d.vy, d.vz), clamp(1 - Math.max(0, Tr.groundH(d.x, d.z)) / 6, 0, 1) * clamp(1 - d.agl / 70, 0.15, 1));
    for (let i = 0; i < anims.length; i++) anims[i](time, dt);
    for (let i = 0; i < W.signals.length; i++) {
      const s = W.signals[i];
      if (s.got) { if (s.pop < 1) { s.pop += dt * 2.6; s.mesh.scale.setScalar(1 + s.pop * 3); s.mesh.material.opacity = Math.max(0, 1 - s.pop); if (s.pop >= 1) s.mesh.visible = false; } }
      else { s.mesh.rotation.y = time * 2 + i; s.mesh.position.y = s.y + Math.sin(time * 2.4 + i) * 0.5; }
    }
    for (let i = 0; i < W.gates.length; i++) W.gates[i].ring.scale.setScalar(i === race.next ? 1 + Math.sin(time * 5) * 0.04 : 1);
    const dp = D.g.position;
    const inside = W.clouds.update(dt, dp.x, dp.y, dp.z, d.speed);
    if (inside > 0.5 && mistV <= 0.5) A.play('whoosh');
    mistV += (inside - mistV) * Math.min(1, dt * 4); mist.style.opacity = (mistV * 0.8).toFixed(2);
    W.birds.update(time, dt, dp.x, dp.y, dp.z);
    chirpT -= dt;
    if (chirpT < 0) { chirpT = 2.5 + Math.random() * 5; let near = 999; W.birds.flocks.forEach((f) => { if (f.r < 200) near = Math.min(near, Math.hypot(f.cx - dp.x, f.cz - dp.z) - f.r); }); if (near < 70) A.play('chirp', { v: clamp(1 - near / 70, 0.2, 1) }); }
    if (QUALITY[quality].air) W.motes.update(time, camera.position);
    W.fenceWall.material.opacity = clamp((Math.hypot(d.x, d.z) - 225) / 60, 0, 1) * 0.35;
    updateCamera(dt, d);
    W.grass.update(look.x, look.z, dp, d.armed ? clamp(1 - d.agl / 14, 0, 1) * clamp(d.thrust * 2.2, 0, 1) : 0);
    if (frameN % 20 === 0) W.lod(camera.position.x, camera.position.z);
    W.sunL.target.position.set(look.x, 0, look.z); W.sunL.position.set(look.x + 140, 180, look.z - 90);
  }
  const ZERO = { thr: 0, yaw: 0, pitch: 0, roll: 0, active: false }, ZERO2 = { thr: 0, yaw: 0, pitch: 0, roll: 0, active: false };

  function flyLogic(dt, d) {
    // impacts
    if (d.hit > 0) {
      const v = d.hit; d.hit = 0;
      if (v > 2.5) A.play(v > 14 ? 'crash' : 'thud', { v: v / 14 });
      if (v > 14) { shake = Math.min(1.2, v / 20); if (flightMode !== 'loiter' && !autopilot) { d.stun = 0.6; toast('Hard hit. Recovering.'); } }
    }
    if (d.y < 0.5 && Tr.groundH(d.x, d.z) < -0.2) { A.play('splash'); respawn('Water landing.'); return; }
    // crashed on the ground, or wedged on its side in a tree or against a wall
    if (d.armed && ((d.upY < 0.25 && d.agl < 3 && d.speed < 3) || (d.upY < 0.6 && d.speed < 2 && Math.abs(d.vy) < 2))) { stuck += dt; if (stuck > 1.5) { A.play('disarm'); respawn('Crashed.'); return; } } else stuck = 0;
    if (Math.hypot(d.x, d.z) > 330 || d.y < -12) { respawn('Out of bounds.'); return; }
    safeT += dt;
    if (safeT > 0.5 && d.armed && d.upY > 0.9 && d.agl > 3.5 && Math.hypot(d.x, d.z) < Tr.FENCE_R - 20) { safeT = 0; safe.x = d.x; safe.y = d.y; safe.z = d.z; safe.yaw = d.yaw; }
    if (flightMode === 'acro') { if (d.upY < -0.5 && d.agl > 3) inverted = true; else if (inverted && d.upY > 0.85 && d.agl > 2) { inverted = false; egg('flip'); } }
    if (d.y > 402) egg('alt', 'Altitude 404 m. Sky not found.');
    if (d.fence > 5 && time - fenceAt > 4) { fenceAt = time; A.play('warn'); toast('Geofence. Turning you back.'); }
    if (d.agl > 2.5) airborne = true;

    for (let i = 0; i < W.signals.length; i++) {
      const s = W.signals[i];
      if (!s.got && Math.hypot(s.x - d.x, s.y - d.y, s.z - d.z) < 5.2) { s.got = true; A.play('signal', { n: signalCount }); signalCount++; updateStats(); if (signalCount === W.signals.length) egg('sig', 'All 24 signals received. 73!'); }
    }
    raceStep(dt, d);

    let best = null, bd = 11.5, pr = null;
    for (let i = 0; i < ALLPADS.length; i++) { const q = Math.hypot(ALLPADS[i].x - d.x, ALLPADS[i].z - d.z); if (q < bd) { bd = q; best = ALLPADS[i]; } }
    nearPad = best;
    // setting it down on a pad by hand counts as landing
    if (best && airborne && bd < 8.5 && d.y - 0.93 - (best.h + 0.7) < 0.3 && d.speed < 1.5 && Math.abs(d.vy) < 1 && (!d.armed || (flightMode !== 'loiter' && sticks.thr <= 0))) {
      padTimer += dt; if (padTimer > 0.6) { activePad = best; setPrompt(null); setTarget(null); touchDown(true); return; }
    } else padTimer = 0;
    if (!autopilot) {
      const p = W.payload, c = p.crate.position, mz = W.maze;
      if (best && d.armed) pr = { key: 'pad:' + best.id, html: 'Land at ' + best.num + ' ' + best.name + ' <kbd data-k="Space">Space</kbd>', run: () => beginLanding(best) };
      else if (!best) for (let i = 0; i < W.kiosks.length; i++) if (Math.hypot(W.kiosks[i].x - d.x, W.kiosks[i].z - d.z) < 7.5) { pr = W.kiosks[i]; break; }
      if (!pr && Math.hypot(mz.cx - d.x, mz.cz - d.z) < mz.half + 9) pr = { key: 'maze', html: 'Drive the maze robot <kbd data-k="Space">Space</kbd>', run: startMaze };
      if (!pr && p.state === 'idle' && Math.hypot(c.x - d.x, c.z - d.z) < 7 && d.y > c.y) pr = { key: 'pickup', html: 'Pick up the payload <kbd data-k="Space">Space</kbd>', run: pickUp };
      if (!pr && !d.armed) pr = { key: 'arm', html: 'Arm motors <kbd data-k="R">R</kbd>', run: toggleArm };
      if (p.state === 'carry') pr = { key: 'drop', html: 'Release payload <kbd data-k="Space">Space</kbd>', run: release };
    }
    if (mode === 'fly') setPrompt(pr);
  }

  const camT = { x: 0, y: 0, z: 0 }, lookT = { x: 0, y: 0, z: 0 };
  function updateCamera(dt, d) {
    let kPos = 4.5, kLook = 7; const p = D.g.position;
    cam.idle += dt;
    if (cam.idle > 3) { const r = Math.min(1, dt * 2); cam.oy -= cam.oy * r; cam.op -= cam.op * r; }       // the look-around eases back by itself
    if (mode === 'menu') {
      const a = time * 0.07 + 0.6; camT.x = Math.sin(a) * 135; camT.z = 15 + Math.cos(a) * 135; camT.y = 62; lookT.x = 0; lookT.y = 12; lookT.z = 10; kPos = 2; kLook = 3;
    } else if (mode === 'rover') {
      const mz = W.maze, b = mz.bot, el2 = clamp(0.95 + cam.op, 0.3, 1.5), R = 15;
      mz.camYaw += angDiff(b.yaw, mz.camYaw) * Math.min(1, dt * 2.5);
      camT.x = b.x + Math.sin(mz.camYaw + cam.oy) * R * Math.cos(el2); camT.z = b.z + Math.cos(mz.camYaw + cam.oy) * R * Math.cos(el2); camT.y = mz.floor + R * Math.sin(el2);
      lookT.x = b.x - Math.sin(b.yaw) * 1.5; lookT.y = mz.floor + 0.5; lookT.z = b.z - Math.cos(b.yaw) * 1.5;
    } else if (mode === 'landed') {
      const q = activePad, a = time * 0.12 + cam.oy;
      camT.x = q.focus.x + Math.sin(a) * 36; camT.z = q.focus.z + Math.cos(a) * 36; camT.y = q.h + 15 + cam.op * 14; lookT.x = q.focus.x; lookT.y = q.focus.y + 1; lookT.z = q.focus.z; kPos = 1.6; kLook = 3;
    } else {
      const tgt = flightMode === 'acro' && !curAuto ? (d.speed > 8 ? Math.atan2(-d.vx, -d.vz) : cam.yaw) : d.yaw;
      cam.yaw += angDiff(tgt, cam.yaw) * Math.min(1, dt * 3.2);
      const R = camera.aspect < 0.8 ? 20.5 : 18.5, el2 = clamp(0.42 + cam.op, -0.08, 1.45), y = cam.yaw + cam.oy;
      camT.x = p.x + Math.sin(y) * R * Math.cos(el2); camT.z = p.z + Math.cos(y) * R * Math.cos(el2); camT.y = p.y + 0.4 + R * Math.sin(el2);
      const fw = Math.abs(cam.oy) < 0.5 && cam.op < 0.5 ? 6 : 0;
      lookT.x = p.x - Math.sin(d.yaw) * fw; lookT.z = p.z - Math.cos(d.yaw) * fw; lookT.y = p.y + 1.2;
    }
    const kp = last ? 1 - Math.exp(-dt * kPos) : 1, kl = last ? 1 - Math.exp(-dt * kLook) : 1, cp = camera.position;
    cp.x += (camT.x - cp.x) * kp; cp.y += (camT.y - cp.y) * kp; cp.z += (camT.z - cp.z) * kp;
    const floor = Math.max(Tr.groundH(cp.x, cp.z), 0) + 2.5; if (cp.y < floor) cp.y = floor;
    look.x += (lookT.x - look.x) * kl; look.y += (lookT.y - look.y) * kl; look.z += (lookT.z - look.z) * kl;
    if (shake > 0.01) { cp.x += (Math.random() - 0.5) * shake; cp.y += (Math.random() - 0.5) * shake; shake *= Math.exp(-dt * 6); }
    camera.lookAt(look); W.sky.position.copy(cp);
    const want = (!panel.hidden && view.w > 900) ? panel.offsetWidth / 2 : 0;
    view.off += (want - view.off) * Math.min(1, dt * 4);
    if (view.off > 1) camera.setViewOffset(view.w, view.h, view.off, 0, view.w, view.h); else if (camera.view) camera.clearViewOffset();
  }

  // ---------- HUD ----------
  function placeLabel(l, x, y, z, mx, top, bot, hideAtEdge) {
    v3.set(x, y, z).project(camera);
    const behind = v3.z > 1; let sx = (v3.x * 0.5 + 0.5) * view.w, sy = (-v3.y * 0.5 + 0.5) * view.h;
    if (behind) { sx = view.w - sx; sy = view.h * 2; }
    const cx = clamp(sx, mx, view.w - mx), cy = clamp(sy, top, bot), edge = behind || cx !== sx || cy !== sy;
    l.classList.toggle('edge', edge); l.classList.toggle('off', edge && hideAtEdge);
    l.lastElementChild.textContent = Math.round(Math.hypot(x - F.d.x, z - F.d.z)) + ' m';
    l.style.transform = 'translate(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px) translate(-50%,-100%)';
  }
  function updateHud(dt) {
    if (hud.hidden) return;
    const d = F.d, small = view.w < 640, mx = small ? 26 : 70, top = small ? 170 : 118, bot = view.h - (small ? 130 : 70), flying = mode === 'fly' || mode === 'landing';
    const hdg = ((-d.heading * 180 / Math.PI) % 360 + 360) % 360;
    compassStrip.style.transform = 'translateX(' + (-(hdg + 180) * 3).toFixed(1) + 'px)';
    hudT += dt;
    if (hudT > 0.1) {                                      // text only ten times a second
      hudT = 0;
      el.hdg.textContent = ('00' + Math.round(hdg) % 360).slice(-3); el.alt.textContent = Math.max(0, Math.round(d.y)); el.spd.textContent = Math.round(Math.hypot(d.vx, d.vz));
      el.mode.textContent = d.armed || mode !== 'fly' ? FNAME[flightMode] : 'DISARMED';
      const mz = W.maze;
      if (mz.active) { el.race.textContent = 'Maze · ' + mz.t.toFixed(1) + ' s'; const bits = mz.run ? mz.run.bits : mz.bits, ch = el.mzSens.children; for (let i = 0; i < 16; i++) ch[i].className = bits & (1 << i) ? 'on' : ''; }
      else if (race.active) el.race.textContent = 'Gate ' + (race.next + 1) + '/' + W.gates.length + ' · ' + race.t.toFixed(1) + ' s';
    }
    for (let i = 0; i < PADS.length; i++) {
      const p = PADS[i];
      if (!flying || (mode === 'landing' && p === activePad)) { p.label.classList.add('off'); continue; }
      placeLabel(p.label, p.x, p.h + 24, p.z, mx, top, bot, !!visited[p.id] && p !== autopilot);
    }
    const g = W.gates[race.next];
    if (mode !== 'fly') race.label.classList.add('off'); else placeLabel(race.label, g.x, g.y + 9, g.z, mx, top, bot, !race.active);
    for (let i = 0; i < pois.length; i++) { const q = pois[i]; if (mode !== 'fly' || !q.show()) { q.el.classList.add('off'); continue; } const w = q.pos(); placeLabel(q.el, w[0], w[1], w[2], mx, top, bot, !q.sticky); }
    if (frameN % 2 === 0) drawRadar(d);
  }
  function drawRadar(d) {
    const c = rctx, R = 130;
    c.clearRect(0, 0, 260, 260);
    c.fillStyle = 'rgba(236,231,220,.92)'; c.strokeStyle = '#15140f'; c.lineWidth = 2; c.beginPath(); c.arc(R, R, 124, 0, 6.283); c.fill(); c.stroke();
    if (mode === 'rover') {                                // in the maze the radar becomes the track map
      const mz = W.maze, n = mz.n, s = 190 / n, o = R - 95, b = mz.bot;
      c.strokeStyle = '#15140f'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath();
      for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) { const x = o + (q + 0.5) * s, y = o + (r + 0.5) * s, op = mz.open[r][q]; if (op.E) { c.moveTo(x, y); c.lineTo(x + s, y); } if (op.S) { c.moveTo(x, y); c.lineTo(x, y + s); } }
      c.stroke();
      c.fillStyle = '#ff4a1c'; c.fillRect(o + (n - 0.5) * s - 9, o + (n - 0.5) * s - 9, 18, 18);
      const bx = o + (b.x - (mz.cx - mz.half)) / mz.cs * s, by = o + (b.z - (mz.cz - mz.half)) / mz.cs * s;
      c.save(); c.translate(bx, by); c.rotate(-b.yaw); c.fillStyle = '#ff4a1c'; c.strokeStyle = '#15140f'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -11); c.lineTo(8, 8); c.lineTo(-8, 8); c.closePath(); c.fill(); c.stroke(); c.restore();
      return;
    }
    // north-up map, 230 m across, centred on the drone
    const VR = 115, s = 122 / VR, ps = MAP_PX / MAP_M, cx = d.x, cz = d.z;
    c.save(); c.beginPath(); c.arc(R, R, 122, 0, 6.283); c.clip();
    if (mapImg) c.drawImage(mapImg, (cx - VR + MAP_M / 2) * ps, (cz - VR + MAP_M / 2) * ps, 2 * VR * ps, 2 * VR * ps, R - 122, R - 122, 244, 244);
    const P = (x, z) => [R + (x - cx) * s, R + (z - cz) * s];
    c.strokeStyle = '#ff4a1c'; c.lineWidth = 2; c.setLineDash([6, 6]); c.beginPath(); const fc = P(0, 0); c.arc(fc[0], fc[1], Tr.FENCE_R * s, 0, 6.283); c.stroke(); c.setLineDash([]);
    for (let i = 0; i < W.signals.length; i++) { const q = W.signals[i]; if (q.got) continue; const p = P(q.x, q.z); c.fillStyle = '#ff4a1c'; c.beginPath(); c.arc(p[0], p[1], 2.6, 0, 6.283); c.fill(); }
    const gt = W.gates[race.next], gp2 = P(gt.x, gt.z); c.strokeStyle = '#15140f'; c.lineWidth = 3; c.beginPath(); c.arc(gp2[0], gp2[1], 7, 0, 6.283); c.stroke(); c.strokeStyle = '#ff4a1c'; c.lineWidth = 1.5; c.stroke();
    const pl = W.payload;
    if (pl.state === 'carry') { const t = P(pl.target.x, pl.target.z); c.strokeStyle = '#ff4a1c'; c.lineWidth = 3; c.beginPath(); c.arc(t[0], t[1], 9, 0, 6.283); c.stroke(); c.beginPath(); c.arc(t[0], t[1], 3, 0, 6.283); c.stroke(); }
    c.restore();
    c.font = '600 15px ui-monospace,Consolas,monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < PADS.length; i++) {                // pads: on the map, or pinned to the rim pointing at them
      const p = PADS[i]; let q = P(p.x, p.z); const dx = q[0] - R, dy = q[1] - R, dl = Math.hypot(dx, dy), out = dl > 110;
      if (out) q = [R + dx / dl * 110, R + dy / dl * 110];
      c.fillStyle = visited[p.id] ? '#15140f' : '#ff4a1c'; c.strokeStyle = '#efe7d6'; c.lineWidth = 2;
      c.fillRect(q[0] - 11, q[1] - 9, 22, 18); c.strokeRect(q[0] - 11, q[1] - 9, 22, 18);
      c.fillStyle = '#efe7d6'; c.fillText(p.num, q[0], q[1] + 1);
      if (p === autopilot) { c.strokeStyle = '#15140f'; c.lineWidth = 2; c.strokeRect(q[0] - 15, q[1] - 13, 30, 26); }
    }
    c.save(); c.translate(R, R); c.rotate(-d.heading); c.fillStyle = '#15140f'; c.strokeStyle = '#efe7d6'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, -13); c.lineTo(9, 10); c.lineTo(0, 5); c.lineTo(-9, 10); c.closePath(); c.fill(); c.stroke(); c.restore();
    c.strokeStyle = '#15140f'; c.lineWidth = 3; c.beginPath(); c.arc(R, R, 123, 0, 6.283); c.stroke();
    c.fillStyle = '#15140f'; c.fillRect(R - 12, 2, 24, 22); c.fillStyle = '#efe7d6'; c.font = '700 15px ui-monospace,Consolas,monospace'; c.fillText('N', R, 14);
  }

  // ---------- loop ----------
  function frame(now) {
    if (!running) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    if (!view.w) resize();
    frameN++;
    if (!paused) update(dt);
    last = now;
    if (view.w) { draw(); updateHud(dt); }
    // dynamic resolution: if frames run long, render fewer pixels; give them back when there is headroom
    if (!paused && mode !== 'menu') {
      perf.t += dt; perf.n++;
      if (perf.t > 1.5) {
        const ms = perf.t / perf.n * 1000; perf.t = 0; perf.n = 0;
        if (ms > 24 && perf.scale > 0.6) { perf.scale = Math.max(0.6, perf.scale - 0.1); resize(); }
        else if (ms < 14 && perf.scale < 1) { perf.scale = Math.min(1, perf.scale + 0.05); resize(); }
        if (ms > 30 && perf.scale <= 0.6 && !qualityChosen && quality !== 'low' && ++perf.slow > 1) { perf.slow = 0; setQuality(QORDER[QORDER.indexOf(quality) + 1], true); toast('Graphics lowered to keep it smooth. Change it in the menu.'); }
      }
    }
    raf = requestAnimationFrame(frame);
  }
  function start() { if (ready && !running) { running = true; last = 0; resize(); A.resume(); raf = requestAnimationFrame(frame); } }
  function stop() { running = false; cancelAnimationFrame(raf); for (const k in keys) delete keys[k]; endJoy(); A.suspend(); }
  Site.onMode((m) => { if (m === 'game') start(); else stop(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) A.suspend(); else if (running) A.resume(); });

  // ---------- boot ----------
  const bootLine = $('#bootWorld');
  function stage(label) { bootLine.firstElementChild.textContent = label; return new Promise((r) => setTimeout(r, 0)); }
  async function init() {
    renderer = FL.renderer = new T.WebGPURenderer({ canvas: canvas, antialias: true, forceWebGL: /[?&]webgl\b/.test(location.search) });
    await renderer.init();
    backendName = renderer.backend && renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2';
    renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true;
    scene = new T.Scene(); scene.fog = new T.Fog(0xeedcc4, 220, 1100);
    camera = new T.PerspectiveCamera(58, 1, 0.5, 5000);
    look = new T.Vector3(HOME.x, HOME.h + 8, HOME.z); up = new T.Vector3(0, 1, 0); tmp = new T.Vector3(); v3 = new T.Vector3();
    FL.kit.init(); Ph.init(FL.RAPIER); Tr.buildGrid();
    await stage('Building the drone');
    D = FL.droneModel = FL.buildDrone(); scene.add(D.g);
    W = await FL.buildWorld(scene, stage);
    buildMapImage();
    F.create(D.g, HOME.x, HOME.h + 1.65, HOME.z, 0); safe.y = HOME.h + 9;
    D.g.traverse((o) => { if (o.isMesh && !o.material.transparent && !o.material.isMeshBasicMaterial) o.castShadow = true; });
    const gl = document.createElement('div'); gl.className = 'wp gate off'; gl.innerHTML = '<i>GR</i><span></span><em></em>'; $('#labels').appendChild(gl); race.label = gl;
    addPoi('MZ', 'Maze Run', () => [W.maze.cx, W.maze.top + 7, W.maze.cz], () => true);
    addPoi('PD', 'Payload', () => { const c = W.payload.crate.position; return [c.x, c.y + 5, c.z]; }, () => W.payload.state === 'idle');
    addPoi('TG', 'Drop zone', () => { const t = W.payload.target; return [t.x, t.y + 8, t.z]; }, () => W.payload.state === 'carry', true);
    addPoi('DS', 'Drone Soccer', () => [Tr.FIELD.x, Tr.FIELD.h + 9, Tr.FIELD.z], () => true);
    resetBot(); raceUi(); setFlightMode('loiter', true); setupPost();
    let stored = null; try { stored = localStorage.getItem('flightlog-gfx-webgpu'); } catch (e) { /* storage blocked */ }
    if (QUALITY[stored]) { qualityChosen = true; setQuality(stored, true); }
    else setQuality(/Mobi|Android|iPhone|iPad|iPod/.test(navigator.userAgent) || window.innerWidth < 700 ? 'medium' : 'high', true);
    $$('#snd button').forEach((b) => b.classList.toggle('on', (b.getAttribute('data-s') === 'on') === A.isEnabled()));
    $$('#voc button').forEach((b) => b.classList.toggle('on', (b.getAttribute('data-s') === 'on') === A.isVoice()));
    updateStats(); resize();
    ready = true;
    $$('#rnd button').forEach((b) => b.classList.toggle('on', (b.getAttribute('data-r') === 'webgpu') === (backendName === 'WebGPU')));
    if (!navigator.gpu) { const wb = document.querySelector('#rnd [data-r=webgpu]'); wb.disabled = true; wb.style.opacity = '.4'; document.getElementById('rndNote').textContent = 'This browser has no WebGPU, so the game runs on WebGL.'; }
    bootLine.firstElementChild.textContent = 'World loaded · ' + backendName + ' · physics on'; bootLine.lastElementChild.textContent = 'OK';
    $('#startBtn').disabled = false;
    if (Site.mode() === 'game') start();
  }
  function webglOk() { try { const c = document.createElement('canvas'); return !!(window.WebGL2RenderingContext && c.getContext('webgl2')); } catch (e) { return false; } }
  if (!webglOk()) { Site.noGame('WebGL 2 is not available'); return; }
  const AD = 'three/addons/';
  Promise.all([import('three/webgpu'), import('three/tsl'), import('rapier'), import(AD + 'tsl/display/BloomNode.js'), import(AD + 'tsl/display/hashBlur.js'), import(AD + 'tsl/display/SSAONode.js'),
               import(AD + 'geometries/RoundedBoxGeometry.js'), import(AD + 'utils/BufferGeometryUtils.js')]).then(async (m) => {
    T = FL.T = m[0]; TSL = FL.TSL = m[1]; FL.RAPIER = m[2].default || m[2];
    FX = FL.FX = { bloom: m[3].bloom, hashBlur: m[4].hashBlur, ssao: m[5].ssao, RoundedBox: m[6].RoundedBoxGeometry, merge: m[7].mergeGeometries, mergeVertices: m[7].mergeVertices };
    await FL.RAPIER.init();
    if (document.fonts && document.fonts.load) { try { await Promise.all([document.fonts.load('900 150px Archivo'), document.fonts.load('600 38px "IBM Plex Mono"')]); } catch (e) { /* fall back to system fonts */ } }
    await init();
  }).catch((err) => { console.warn('Flight Log: the 3D game could not start', err); Site.noGame('the 3D game could not start'); });

  // small hook for testing from the console
  window.__flightLog = {
    pads: PADS, flight: F, flyTo: flyTo, world: () => W, eggs: eggs, race: race,
    step: (dt) => update(dt), render: () => { resize(); draw(); updateHud(0.2); }, setQuality: (q) => setQuality(q, true), setMode: (m) => setFlightMode(m, true),
    state: () => ({ mode: mode, flight: flightMode, ready: ready, backend: backendName, quality: quality, armed: F.d.armed, visited: visitedCount, signals: signalCount, near: nearPad && nearPad.id, target: autopilot && autopilot.id, crashes: crashes, hfErr: W && W.hfErr })
  };
})();
