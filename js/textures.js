/* Flight Log · procedural textures. Every surface detail in the game is drawn here on a canvas at start-up:
   weave, concrete, wood grain, normal maps, pad markings, signs. No image files. */
(function () {
  'use strict';
  const FL = window.FL = window.FL || {};
  const cache = {};
  let seed = 404;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
  function once(key, fn) { return cache[key] || (cache[key] = fn()); }

  function mk(c, o) {                                     // canvas -> texture
    const T = FL.T, t = new T.CanvasTexture(c);
    o = o || {};
    if (o.srgb) t.colorSpace = T.SRGBColorSpace;
    if (o.repeat !== false) t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  }

  // ---------- noise ----------
  function vnoise(size, cells) {                          // tileable value noise, 0..1
    const lat = new Float32Array(cells * cells);
    for (let i = 0; i < lat.length; i++) lat[i] = rnd();
    const out = new Float32Array(size * size), sm = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < size; y++) {
      const fy = y / size * cells, y0 = fy | 0, ty = sm(fy - y0), y1 = (y0 + 1) % cells;
      for (let x = 0; x < size; x++) {
        const fx = x / size * cells, x0 = fx | 0, tx = sm(fx - x0), x1 = (x0 + 1) % cells;
        const a = lat[y0 * cells + x0], b = lat[y0 * cells + x1], c = lat[y1 * cells + x0], d = lat[y1 * cells + x1];
        out[y * size + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
      }
    }
    return out;
  }
  function fbm(size, cells, oct) {
    const out = new Float32Array(size * size); let amp = 0.5, tot = 0;
    for (let o = 0; o < oct; o++) { const n = vnoise(size, cells << o); for (let i = 0; i < out.length; i++) out[i] += n[i] * amp; tot += amp; amp *= 0.5; }
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
  }
  function normalFrom(h, size, k) {                       // height field -> tangent-space normal map
    const c = cv(size), x = c.getContext('2d'), img = x.createImageData(size, size), d = img.data;
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const l = h[j * size + (i + size - 1) % size], r = h[j * size + (i + 1) % size];
      const u = h[((j + size - 1) % size) * size + i], dn = h[((j + 1) % size) * size + i];
      let nx = (l - r) * k, ny = (dn - u) * k; const m = Math.hypot(nx, ny, 1);
      const o = (j * size + i) * 4;
      d[o] = (nx / m * 0.5 + 0.5) * 255; d[o + 1] = (ny / m * 0.5 + 0.5) * 255; d[o + 2] = (1 / m * 0.5 + 0.5) * 255; d[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return c;
  }
  function paint(size, fn) {                              // fn(i, j) -> [r, g, b]
    const c = cv(size), x = c.getContext('2d'), img = x.createImageData(size, size), d = img.data;
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const p = fn(i, j), o = (j * size + i) * 4; d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = p.length > 3 ? p[3] : 255; }
    x.putImageData(img, 0, 0);
    return c;
  }

  // ---------- surfaces ----------
  const tex = {
    plaster: () => once('plaster', () => mk(normalFrom(fbm(256, 24, 3), 256, 2.4))),
    ground: () => once('ground', () => mk(normalFrom(fbm(512, 10, 5), 512, 3.2))),
    concrete: () => once('concrete', () => {
      const h = fbm(256, 6, 4), g = fbm(256, 48, 2);
      return { map: mk(paint(256, (i, j) => { const v = 0.84 + 0.3 * h[j * 256 + i] - 0.1 * g[j * 256 + i], s = rnd() < 0.012 ? 0.8 : 1; return [176 * v * s, 170 * v * s, 158 * v * s]; }), { srgb: true }),
               normalMap: mk(normalFrom(g, 256, 1.6)) };
    }),
    carbon: () => once('carbon', () => {                  // 2x2 twill weave
      const S = 64, h = new Float32Array(S * S);
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
        const ci = i >> 3, cj = j >> 3, u = (i & 7) / 8, v = (j & 7) / 8, horiz = ((ci + cj) & 3) < 2;
        h[j * S + i] = 0.3 + 0.7 * Math.sin(Math.PI * (horiz ? v : u));
      }
      return { map: mk(paint(S, (i, j) => { const v = 20 + 44 * h[j * S + i]; return [v, v, v * 1.04]; }), { srgb: true }), normalMap: mk(normalFrom(h, S, 1.3)) };
    }),
    corrugated: () => once('corr', () => { const S = 64, h = new Float32Array(S * S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) h[j * S + i] = 0.5 + 0.5 * Math.sin(i / S * Math.PI * 4); return mk(normalFrom(h, S, 5)); }),
    corrugatedV: () => once('corrV', () => {              // ribs across the sheet, for the hangar's curved skin
      const S = 64, h = new Float32Array(S * S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) h[j * S + i] = 0.5 + 0.5 * Math.sin(j / S * Math.PI * 4);
      const t = mk(normalFrom(h, S, 5)); t.repeat.set(1, 14); return t;
    }),
    wood: () => once('wood', () => {
      const S = 256, n = fbm(S, 4, 4), tone = [0, 0, 0, 0].map(() => 0.82 + rnd() * 0.3), h = new Float32Array(S * S);
      const map = paint(S, (i, j) => {
        const p = i >> 6, edge = (i & 63) < 2 ? 0.55 : 1, gr = 0.5 + 0.5 * Math.sin((j * 0.09 + n[j * S + i] * 9 + p * 2.1) * 2.2), v = tone[p] * (0.84 + 0.16 * gr) * edge;
        h[j * S + i] = gr * 0.35 + (edge < 1 ? 0 : 0.6);
        return [176 * v, 138 * v, 92 * v];
      });
      return { map: mk(map, { srgb: true }), normalMap: mk(normalFrom(h, S, 1.8)) };
    }),
    brushed: () => once('brushed', () => { const S = 256, row = new Float32Array(S).map(() => rnd()); return mk(paint(S, (i, j) => { const v = 120 + 90 * (row[j] * 0.7 + rnd() * 0.3); return [v, v, v]; })); }),
    stone: () => once('stone', () => {
      const S = 256, n = fbm(S, 4, 5);
      return mk(paint(S, (i, j) => { const q = n[j * S + i], vein = Math.pow(Math.abs(Math.sin(i * 0.035 + j * 0.02 + q * 9)), 14), v = 0.9 + 0.14 * q - 0.22 * vein; return [232 * v, 226 * v, 214 * v]; }), { srgb: true });
    }),
    solar: () => once('solar', () => {
      const c = cv(128), x = c.getContext('2d');
      x.fillStyle = '#c9cdd2'; x.fillRect(0, 0, 128, 128);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const g = x.createLinearGradient(i * 32, j * 32, i * 32 + 32, j * 32 + 32); g.addColorStop(0, '#16335f'); g.addColorStop(1, '#0d2244'); x.fillStyle = g; x.fillRect(i * 32 + 1.5, j * 32 + 1.5, 29, 29); }
      return mk(c, { srgb: true });
    }),
    checker: () => once('checker', () => { const t = mk(paint(64, (i, j) => (((i >> 3) + (j >> 3)) & 1) ? [255, 0, 220] : [12, 12, 12]), { srgb: true }); t.magFilter = FL.T.NearestFilter; return t; }),
    hazard: () => once('hazard', () => mk(paint(64, (i, j) => (((i + j) >> 4) & 1) ? [255, 74, 28] : [30, 28, 24]), { srgb: true })),
    propBlur: () => once('prop', () => {                  // the smear a spinning propeller leaves
      const S = 256;
      return mk(paint(S, (i, j) => {
        const dx = (i - S / 2) / (S / 2), dy = (j - S / 2) / (S / 2), r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        if (r > 0.99 || r < 0.1) return [255, 255, 255, 0];
        const al = (0.16 + 0.1 * Math.pow(Math.max(0, Math.sin(a * 3)), 6)) * Math.min(1, (0.99 - r) * 12) * (0.6 + 0.4 * r);
        return [235, 235, 235, al * 255];
      }), { srgb: true, repeat: false });
    }),

    // ---------- drawn artwork ----------
    padTop(num, name) {                                   // landing pad surface, 1024 px
      const S = 1024, c = cv(S), x = c.getContext('2d'), R = S / 2;
      x.fillStyle = '#242320'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 9000; i++) { const g = rnd(); x.fillStyle = g < 0.5 ? 'rgba(255,255,255,' + (0.02 + rnd() * 0.05) + ')' : 'rgba(0,0,0,' + (0.05 + rnd() * 0.12) + ')'; x.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2.5, 1 + rnd() * 2.5); }
      x.translate(R, R);
      x.strokeStyle = '#ff4a1c'; x.lineWidth = 44; x.beginPath(); x.arc(0, 0, R * 0.84, 0, 6.2832); x.stroke();
      x.strokeStyle = '#efe7d6'; x.lineWidth = 7; x.beginPath(); x.arc(0, 0, R * 0.7, 0, 6.2832); x.stroke();
      x.lineWidth = 9;
      for (let k = 0; k < 36; k++) { const a = k / 36 * 6.2832, r0 = R * (k % 3 === 0 ? 0.6 : 0.65); x.beginPath(); x.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); x.lineTo(Math.cos(a) * R * 0.69, Math.sin(a) * R * 0.69); x.stroke(); }
      x.fillStyle = '#efe7d6'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '900 ' + (num.length > 2 ? 230 : 330) + 'px Archivo, Arial, sans-serif'; x.fillText(num, 0, 12);
      x.font = '600 38px "IBM Plex Mono", monospace'; x.fillText('WAYPOINT', 0, -205); x.fillText(name.toUpperCase(), 0, 215);
      x.fillStyle = '#ff4a1c'; x.beginPath(); x.moveTo(0, -R * 0.57); x.lineTo(-26, -R * 0.5); x.lineTo(26, -R * 0.5); x.fill();
      x.globalAlpha = 0.25; x.strokeStyle = '#000'; x.lineWidth = 22;                  // skid marks
      for (let k = 0; k < 5; k++) { x.beginPath(); x.arc((rnd() - 0.5) * 300, (rnd() - 0.5) * 300, 120 + rnd() * 160, rnd() * 6, rnd() * 6 + 0.7); x.stroke(); }
      return mk(c, { srgb: true, repeat: false });
    },
    bullseye: () => once('bull', () => {
      const S = 512, c = cv(S), x = c.getContext('2d');
      ['#efe7d6', '#ff4a1c', '#efe7d6', '#ff4a1c', '#25231e'].forEach((col, i) => { x.fillStyle = col; x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 4 - i * 50, 0, 6.2832); x.fill(); });
      x.strokeStyle = '#25231e'; x.lineWidth = 6; x.beginPath(); x.moveTo(S / 2, 20); x.lineTo(S / 2, S - 20); x.moveTo(20, S / 2); x.lineTo(S - 20, S / 2); x.stroke();
      return mk(c, { srgb: true, repeat: false });
    }),
    pitch: () => once('pitch', () => {                    // drone soccer field lines on a transparent canvas
      const c = cv(1024, 640), x = c.getContext('2d');
      x.strokeStyle = 'rgba(239,231,214,0.92)'; x.lineWidth = 10; x.strokeRect(20, 20, 984, 600);
      x.beginPath(); x.moveTo(512, 20); x.lineTo(512, 620); x.stroke(); x.beginPath(); x.arc(512, 320, 90, 0, 6.2832); x.stroke();
      x.strokeRect(20, 200, 130, 240); x.strokeRect(874, 200, 130, 240);
      return mk(c, { srgb: true, repeat: false });
    }),
    sign(text, o) {                                       // lettering on a plate; o: {w, h, bg, fg, font, mono, border}
      o = o || {};
      const key = 'sign:' + text + JSON.stringify(o);
      return once(key, () => {
        const w = o.w || 512, h = o.h || 128, c = cv(w, h), x = c.getContext('2d');
        x.fillStyle = o.bg || '#25231e'; x.fillRect(0, 0, w, h);
        if (o.border) { x.strokeStyle = o.fg || '#efe7d6'; x.lineWidth = o.border; x.strokeRect(o.border * 1.5, o.border * 1.5, w - o.border * 3, h - o.border * 3); }
        x.fillStyle = o.fg || '#efe7d6'; x.textAlign = 'center'; x.textBaseline = 'middle';
        const lines = String(text).split('\n'), fam = o.mono ? '"IBM Plex Mono", monospace' : 'Archivo, Arial, sans-serif';
        let size = Math.min(h / lines.length * 0.72, o.font || 999);
        x.font = (o.mono ? '600 ' : '900 ') + size + 'px ' + fam;
        const widest = Math.max.apply(null, lines.map((l) => x.measureText(l).width));
        if (widest > w * 0.9) { size *= w * 0.9 / widest; x.font = (o.mono ? '600 ' : '900 ') + size + 'px ' + fam; }
        lines.forEach((l, i) => x.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.12 + size * 0.04));
        return mk(c, { srgb: true, repeat: false });
      });
    },
    screen(kind) {                                        // small displays: an SSTV frame, a robot's face
      return once('screen:' + kind, () => {
        const c = cv(256, 192), x = c.getContext('2d');
        if (kind === 'sstv') {
          ['#f2f2f2', '#f2e530', '#35d6d6', '#38c94a', '#d63fd0', '#e0372f', '#2f4fe0', '#151515'].forEach((col, i) => { x.fillStyle = col; x.fillRect(i * 32, 0, 32, 132); });
          x.fillStyle = '#111'; x.fillRect(0, 132, 256, 60);
          x.fillStyle = '#f2f2f2'; x.font = '700 30px "IBM Plex Mono", monospace'; x.textAlign = 'center'; x.fillText('VU37DP  SSTV', 128, 172);
          for (let j = 0; j < 192; j += 3) { x.fillStyle = 'rgba(0,0,0,' + (0.05 + rnd() * 0.1) + ')'; x.fillRect(0, j, 256, 1); }
        } else {
          x.fillStyle = '#15140f'; x.fillRect(0, 0, 256, 192);
          x.fillStyle = '#ff4a1c'; x.beginPath(); x.arc(84, 80, 22, 0, 6.2832); x.arc(172, 80, 22, 0, 6.2832); x.fill();
          x.strokeStyle = '#ff4a1c'; x.lineWidth = 9; x.lineCap = 'round'; x.beginPath(); x.arc(128, 104, 46, 0.35, Math.PI - 0.35); x.stroke();
        }
        return mk(c, { srgb: true, repeat: false });
      });
    },
    token(kind) {                                         // GitHub mark, LinkedIn, envelope: the faces of the link tokens
      return once('token:' + kind, () => {
        const c = cv(256), x = c.getContext('2d'); x.fillStyle = x.strokeStyle = '#efe7d6'; x.lineJoin = x.lineCap = 'round';
        if (kind === 'GitHub') {
          x.beginPath(); x.ellipse(128, 132, 78, 68, 0, 0, 6.2832); x.fill();
          x.beginPath(); x.moveTo(62, 100); x.lineTo(58, 40); x.lineTo(112, 72); x.fill();
          x.beginPath(); x.moveTo(194, 100); x.lineTo(198, 40); x.lineTo(144, 72); x.fill();
          x.fillRect(100, 186, 56, 44);
          x.lineWidth = 12; x.beginPath(); x.moveTo(100, 214); x.quadraticCurveTo(70, 214, 62, 190); x.stroke();
        } else if (kind === 'LinkedIn') {
          x.font = '900 190px Archivo, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('in', 128, 136);
        } else {
          x.lineWidth = 16; x.strokeRect(36, 64, 184, 128);
          x.beginPath(); x.moveTo(36, 64); x.lineTo(128, 140); x.lineTo(220, 64); x.stroke();
        }
        return mk(c, { srgb: true, repeat: false });
      });
    },
    make: mk, canvas: cv, fbm: fbm, normalFrom: normalFrom, paint: paint
  };
  FL.tex = tex;
})();
