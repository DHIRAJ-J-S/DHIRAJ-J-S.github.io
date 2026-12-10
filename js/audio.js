/* Flight Log · sound. Everything is synthesised with the Web Audio API, so there are no audio files to load.
   Continuous voices: four motors (each follows its own motor's speed, so manoeuvres make them beat against
   each other like a real quad), prop wash, wind, sea, and the maze robot. One-shots: ESC tones, chimes, impacts. */
(function () {
  'use strict';
  const FL = window.FL = window.FL || {};

  let ctx = null, master = null, noiseBuf = null;
  let enabled = true, voice = false;
  try { enabled = localStorage.getItem('flightlog-sound') !== 'off'; voice = localStorage.getItem('flightlog-voice') === 'on'; } catch (e) { /* storage blocked */ }
  const DETUNE = [1, 1.013, 0.991, 1.021];
  const mot = { o1: [], o2: [], bus: null, lp: null, wash: null, washBp: null };
  const bed = { wind: null, windBp: null, sea: null, bot: null, botOsc: null };
  const lastAt = {};

  function noiseSource() { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s; }

  function unlock() {                                     // must be called from a user gesture (click or key)
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch (e) { ctx = null; return; }
    master = ctx.createGain(); master.gain.value = enabled ? 0.7 : 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = 0.005; comp.release.value = 0.2;
    master.connect(comp); comp.connect(ctx.destination);

    const n = ctx.sampleRate * 2; noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;

    // motors: saw + an octave of square per motor, through one low-pass that opens with throttle
    mot.bus = ctx.createGain(); mot.bus.gain.value = 0;
    mot.lp = ctx.createBiquadFilter(); mot.lp.type = 'lowpass'; mot.lp.frequency.value = 700; mot.lp.Q.value = 0.6;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 80;
    for (let i = 0; i < 4; i++) {
      const o1 = ctx.createOscillator(), g1 = ctx.createGain(), o2 = ctx.createOscillator(), g2 = ctx.createGain();
      o1.type = 'sawtooth'; o2.type = 'square'; o1.frequency.value = 60; o2.frequency.value = 120;
      g1.gain.value = 0.22; g2.gain.value = 0.05;
      o1.connect(g1); g1.connect(mot.lp); o2.connect(g2); g2.connect(mot.lp);
      o1.start(); o2.start(); mot.o1.push(o1); mot.o2.push(o2);
    }
    mot.lp.connect(hp); hp.connect(mot.bus); mot.bus.connect(master);
    const ws = noiseSource(); mot.washBp = ctx.createBiquadFilter(); mot.washBp.type = 'bandpass'; mot.washBp.frequency.value = 420; mot.washBp.Q.value = 0.7;
    mot.wash = ctx.createGain(); mot.wash.gain.value = 0;
    ws.connect(mot.washBp); mot.washBp.connect(mot.wash); mot.wash.connect(master); ws.start();

    // beds: wind in the airframe, sea, maze robot
    const wn = noiseSource(); bed.windBp = ctx.createBiquadFilter(); bed.windBp.type = 'bandpass'; bed.windBp.frequency.value = 500; bed.windBp.Q.value = 0.5;
    bed.wind = ctx.createGain(); bed.wind.gain.value = 0; wn.connect(bed.windBp); bed.windBp.connect(bed.wind); bed.wind.connect(master); wn.start();
    const sn = noiseSource(), slp = ctx.createBiquadFilter(); slp.type = 'lowpass'; slp.frequency.value = 420;
    bed.sea = ctx.createGain(); bed.sea.gain.value = 0;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.13; lg.gain.value = 180;   // slow swell on the filter
    lfo.connect(lg); lg.connect(slp.frequency); lfo.start();
    sn.connect(slp); slp.connect(bed.sea); bed.sea.connect(master); sn.start();
    bed.botOsc = ctx.createOscillator(); bed.botOsc.type = 'square'; bed.botOsc.frequency.value = 90;
    const blp = ctx.createBiquadFilter(); blp.type = 'lowpass'; blp.frequency.value = 900;
    bed.bot = ctx.createGain(); bed.bot.gain.value = 0; bed.botOsc.connect(blp); blp.connect(bed.bot); bed.bot.connect(master); bed.botOsc.start();
  }

  // ---------- continuous voices, called once per frame ----------
  function motors(m, armed) {                             // m: four motor outputs, 0..1
    if (!ctx) return;
    const t = ctx.currentTime; let avg = 0;
    for (let i = 0; i < 4; i++) {
      const v = Math.max(0, Math.min(1.2, m[i])), f = (52 + 215 * v) * DETUNE[i];
      mot.o1[i].frequency.setTargetAtTime(f, t, 0.045); mot.o2[i].frequency.setTargetAtTime(f * 2, t, 0.045);
      avg += v;
    }
    avg /= 4;
    mot.bus.gain.setTargetAtTime(armed ? 0.045 + 0.15 * avg : 0, t, 0.09);
    mot.lp.frequency.setTargetAtTime(450 + 2300 * avg, t, 0.09);
    mot.wash.gain.setTargetAtTime(armed ? 0.015 + 0.11 * avg * avg : 0, t, 0.12);
    mot.washBp.frequency.setTargetAtTime(280 + 800 * avg, t, 0.12);
  }
  function ambient(airspeed, sea) {                       // airspeed in units/s, sea 0..1 (how close the water is)
    if (!ctx) return;
    const t = ctx.currentTime, s = Math.min(1, airspeed / 50);
    bed.wind.gain.setTargetAtTime(0.02 + 0.2 * s * s, t, 0.2);
    bed.windBp.frequency.setTargetAtTime(350 + 900 * s, t, 0.2);
    bed.sea.gain.setTargetAtTime(0.03 + 0.14 * sea, t, 0.6);
  }
  function robot(speed) {                                 // maze robot drive whirr, 0 = silent
    if (!ctx) return;
    const t = ctx.currentTime, s = Math.min(1, Math.abs(speed) / 9);
    bed.bot.gain.setTargetAtTime(s > 0.02 ? 0.02 + 0.05 * s : 0, t, 0.06);
    bed.botOsc.frequency.setTargetAtTime(70 + 190 * s, t, 0.06);
  }

  // ---------- one-shots ----------
  function out(node, pan) {
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); node.connect(p); p.connect(master); }
    else node.connect(master);
  }
  function envelope(g, t0, a, d, peak) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }
  function tone(o) {                                      // {f, f2, type, a, d, g, delay, pan}
    const a = o.a || 0.004, t0 = ctx.currentTime + (o.delay || 0), osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t0 + a + o.d);
    envelope(g, t0, a, o.d, o.g || 0.15);
    osc.connect(g); out(g, o.pan);
    osc.start(t0); osc.stop(t0 + a + o.d + 0.05);
  }
  function burst(o) {                                     // filtered noise: {type, f, f2, q, a, d, g, delay, pan}
    const a = o.a || 0.003, t0 = ctx.currentTime + (o.delay || 0), src = noiseSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    fl.type = o.type || 'lowpass'; fl.Q.value = o.q || 0.8;
    fl.frequency.setValueAtTime(o.f, t0);
    if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t0 + a + o.d);
    envelope(g, t0, a, o.d, o.g || 0.2);
    src.connect(fl); fl.connect(g); out(g, o.pan);
    src.start(t0, Math.random() * 1.5); src.stop(t0 + a + o.d + 0.05);
  }
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
  const SFX = {
    arm() {                                               // the three rising beeps an ESC plays on power-up, then low-high
      [1175, 1319, 1568].forEach((f, i) => tone({ f: f, type: 'square', d: 0.085, g: 0.05, delay: i * 0.1 }));
      tone({ f: 784, type: 'square', d: 0.15, g: 0.05, delay: 0.4 }); tone({ f: 1568, type: 'square', d: 0.2, g: 0.05, delay: 0.58 });
    },
    disarm() { tone({ f: 1568, type: 'square', d: 0.09, g: 0.045 }); tone({ f: 1047, type: 'square', d: 0.18, g: 0.045, delay: 0.11 }); },
    signal(o) {                                           // climbs a pentatonic scale as you collect more
      const n = o.n || 0, f = PENTA[n % 8] * (n >= 8 && n < 16 ? 1.5 : n >= 16 ? 2 : 1);
      tone({ f: f, d: 0.4, g: 0.13 }); tone({ f: f * 2, d: 0.26, g: 0.045 }); tone({ f: f * 1.5, d: 0.3, g: 0.04, delay: 0.07 });
    },
    gate(o) { const f = 587 * Math.pow(1.0595, (o.n || 0) * 2); tone({ f: f, type: 'triangle', d: 0.16, g: 0.14 }); tone({ f: f * 1.5, type: 'triangle', d: 0.3, g: 0.1, delay: 0.07 }); },
    start() { [523, 659, 784].forEach((f, i) => tone({ f: f, type: 'triangle', d: 0.14, g: 0.13, delay: i * 0.09 })); },
    finish() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ f: f, type: 'triangle', d: 0.32, g: 0.13, delay: i * 0.1 })); },
    achieve() { [784, 988, 1175, 1568].forEach((f, i) => { tone({ f: f, d: 0.5, g: 0.11, delay: i * 0.08 }); tone({ f: f * 2, d: 0.3, g: 0.035, delay: i * 0.08 }); }); },
    thud(o) { const v = Math.min(1, o.v || 0.5); burst({ type: 'lowpass', f: 300, d: 0.16, g: 0.4 * v, pan: o.pan }); tone({ f: 95, f2: 42, d: 0.2, g: 0.45 * v, pan: o.pan }); },
    crash() {
      burst({ type: 'bandpass', f: 1900, f2: 700, q: 0.7, d: 0.5, g: 0.5 }); burst({ type: 'lowpass', f: 320, d: 0.35, g: 0.6 });
      [311, 523, 878, 1410].forEach((f, i) => tone({ f: f, type: 'square', d: 0.22 + i * 0.05, g: 0.04 }));
    },
    splash() { burst({ type: 'bandpass', f: 2600, f2: 450, q: 0.8, d: 0.9, g: 0.5 }); burst({ type: 'lowpass', f: 500, d: 0.5, g: 0.4, delay: 0.05 }); },
    click() { tone({ f: 1900, type: 'square', d: 0.025, g: 0.03 }); },
    open() { burst({ type: 'bandpass', f: 450, f2: 2600, q: 1.2, d: 0.35, g: 0.16 }); },
    close() { burst({ type: 'bandpass', f: 2400, f2: 450, q: 1.2, d: 0.25, g: 0.13 }); },
    warn() { tone({ f: 880, type: 'square', d: 0.11, g: 0.06 }); tone({ f: 880, type: 'square', d: 0.11, g: 0.06, delay: 0.19 }); },
    mode(o) { const n = o.n || 0; tone({ f: [660, 880, 1100][n], type: 'triangle', d: 0.11, g: 0.1 }); tone({ f: [880, 1100, 1480][n], type: 'triangle', d: 0.16, g: 0.1, delay: 0.1 }); },
    pick() { tone({ f: 300, f2: 620, type: 'sawtooth', d: 0.17, g: 0.05 }); burst({ type: 'highpass', f: 3000, d: 0.04, g: 0.18, delay: 0.17 }); },
    drop() { burst({ type: 'highpass', f: 2500, d: 0.05, g: 0.22 }); tone({ f: 620, f2: 240, type: 'sawtooth', d: 0.2, g: 0.05 }); },
    pop() { burst({ type: 'highpass', f: 1100, d: 0.09, g: 0.55 }); tone({ f: 420, f2: 120, d: 0.08, g: 0.2 }); },
    goal() {
      tone({ f: 2350, d: 0.5, g: 0.09, type: 'triangle' }); tone({ f: 2380, d: 0.5, g: 0.07, type: 'triangle' });   // referee's whistle
      burst({ type: 'bandpass', f: 900, f2: 1500, q: 0.4, a: 0.25, d: 1.3, g: 0.22, delay: 0.25 });               // the crowd
      [523, 659, 784, 1047].forEach((f, i) => tone({ f: f, type: 'triangle', d: 0.3, g: 0.1, delay: 0.5 + i * 0.1 }));
    },
    knock(o) { const v = Math.min(1, o.v || 0.5); tone({ f: 150 + Math.random() * 70, f2: 85, d: 0.08, g: 0.3 * v, pan: o.pan }); burst({ type: 'bandpass', f: 900, q: 2, d: 0.05, g: 0.2 * v, pan: o.pan }); },
    tick() { tone({ f: 1250, type: 'square', d: 0.018, g: 0.035 }); },
    chirp(o) {                                            // a bird or two
      const v = Math.min(1, o.v || 0.5), f = 2100 + Math.random() * 900;
      tone({ f: f, f2: f * 1.35, d: 0.07, g: 0.05 * v, pan: o.pan }); tone({ f: f * 1.2, f2: f * 0.9, d: 0.09, g: 0.045 * v, delay: 0.11, pan: o.pan });
      if (Math.random() < 0.5) tone({ f: f * 1.1, f2: f * 1.5, d: 0.06, g: 0.04 * v, delay: 0.26, pan: o.pan });
    },
    turn() { tone({ f: 500, f2: 760, type: 'triangle', d: 0.06, g: 0.05 }); },
    solve() { [659, 784, 988].forEach((f, i) => tone({ f: f, type: 'square', d: 0.07, g: 0.04, delay: i * 0.07 })); },
    land() { burst({ type: 'lowpass', f: 220, d: 0.22, g: 0.3 }); tone({ f: 70, f2: 40, d: 0.25, g: 0.3 }); },
    whoosh() { burst({ type: 'bandpass', f: 500, f2: 1800, q: 0.9, a: 0.12, d: 0.4, g: 0.16 }); }
  };
  const MINGAP = { knock: 0.06, thud: 0.09, tick: 0.05, click: 0.03 };
  function play(name, o) {
    if (!ctx || !enabled || ctx.state !== 'running' || !SFX[name]) return;
    const t = ctx.currentTime;
    if (MINGAP[name] && lastAt[name] !== undefined && t - lastAt[name] < MINGAP[name]) return;
    lastAt[name] = t;
    try { SFX[name](o || {}); } catch (e) { /* never let a sound break the game */ }
  }

  // ---------- ground-station voice, off by default (Mission Planner style call-outs) ----------
  function say(text) {
    if (!voice || !enabled || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text); u.rate = 1.05; u.volume = 0.55; u.lang = 'en-GB';
      window.speechSynthesis.speak(u);
    } catch (e) { /* speech not available */ }
  }

  function setEnabled(on) {
    enabled = !!on;
    try { localStorage.setItem('flightlog-sound', enabled ? 'on' : 'off'); } catch (e) { /* storage blocked */ }
    if (enabled) unlock();
    if (ctx) master.gain.setTargetAtTime(enabled ? 0.7 : 0, ctx.currentTime, 0.05);
    if (!enabled && window.speechSynthesis) window.speechSynthesis.cancel();
  }
  function setVoice(on) {
    voice = !!on;
    try { localStorage.setItem('flightlog-voice', voice ? 'on' : 'off'); } catch (e) { /* storage blocked */ }
    if (voice) say('Voice on');
  }

  FL.audio = {
    unlock: unlock, play: play, motors: motors, ambient: ambient, robot: robot, say: say,
    setEnabled: setEnabled, setVoice: setVoice,
    isEnabled: () => enabled, isVoice: () => voice, state: () => (ctx ? ctx.state : 'none'),
    suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); },
    resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); }
  };
})();
