(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  // ---------- colour helpers ----------
  function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360;
    const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
    return '#' + [f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (d === 0) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(((h * 60) + 360) % 360) / 360, s, l];
  }
  function makePalette(hexes) {
    const rgb = hexes.map(hexToRgb);
    const mix = (p) => {
      const s = clamp01(p) * (rgb.length - 1), i = Math.min(rgb.length - 2, Math.floor(s)), f = s - i, a = rgb[i], b = rgb[i + 1];
      return [(a[0] + (b[0] - a[0]) * f) | 0, (a[1] + (b[1] - a[1]) * f) | 0, (a[2] + (b[2] - a[2]) * f) | 0];
    };
    return {
      hex: hexes,
      rgb: mix,
      at(p) { const c = mix(p); return `rgb(${c[0]},${c[1]},${c[2]})`; },
      rgba(p, al) { const c = mix(p); return `rgba(${c[0]},${c[1]},${c[2]},${al})`; },
      stops(g) { hexes.forEach((c, i) => g.addColorStop(i / (hexes.length - 1), c)); return g; },
    };
  }
  // Two colours you pick: first, second, and a light tint of the second for the brightest parts.
  function paletteFromPair(a, b) {
    const [r, g, bl] = hexToRgb(b), lift = (v) => Math.round(v + (255 - v) * 0.55);
    return makePalette([a, b, '#' + [lift(r), lift(g), lift(bl)].map((x) => x.toString(16).padStart(2, '0')).join('')]);
  }
  // The palette for a set of settings: the cover's, one of the named themes, your colour or your two colours.
  function resolvePalette(s, coverPal) {
    const t = s && s.theme;
    if (t === 'custom') return paletteFromAccent(s.accent || '#ff5a3c');
    if (t === 'duo') return paletteFromPair(s.accent || '#ff3fd0', s.accent2 || '#4d8dff');
    if (t && t !== 'cover' && PALETTES[t]) return PALETTES[t];
    return coverPal || PALETTES.ember;
  }
  // Mood sync: turns a palette's hue and lightness a little with the song. Results are cached per step so nothing is rebuilt each frame.
  function shiftPalette(pal, deg, lift) {
    const kd = Math.round(deg / 2), kl = Math.round(lift * 50);
    if (!pal || (!kd && !kl)) return pal;
    const cache = pal._shift || (pal._shift = {}), key = kd + ',' + kl;
    return cache[key] || (cache[key] = makePalette(pal.hex.map((h) => {
      const [r, g, b] = hexToRgb(h), [hh, s, l] = rgbToHsl(r, g, b);
      return hslToHex(hh * 360 + kd * 2, s, Math.max(0.04, Math.min(0.96, l + kl / 50)));
    })));
  }
  // deg/lift for the current mood: bright, busy music leans warmer and lighter; dark, soft music cooler and deeper
  function moodShift(an, amount) {
    if (!amount || !an || an.tone == null) return [0, 0];
    return [Math.max(-36, Math.min(36, (an.tone - 0.3) * 150 * amount)), Math.max(-0.08, Math.min(0.08, (an.drive - 0.3) * 0.22 * amount))];
  }
  // One chosen colour becomes a designed gradient: the hue is swept both ways around the swatch.
  function paletteFromAccent(hex) {
    const [r, g, b] = hexToRgb(hex), [h, sat, l] = rgbToHsl(r, g, b), H = h * 360;
    const S2 = Math.max(0.55, Math.min(0.95, sat)), L2 = Math.min(0.66, Math.max(0.5, l));
    return makePalette([hslToHex(H - 16, S2, L2 - 0.04), hslToHex(H, S2, L2), hslToHex(H + 10, S2 * 0.45, 0.93)]);   // colour, brighter colour, white-hot
  }
  const paletteFromHue = (h) => makePalette([hslToHex(h - 16, 0.82, 0.56), hslToHex(h, 0.88, 0.64), hslToHex(h + 10, 0.4, 0.93)]);
  const PALETTES = {
    ember: makePalette(['#ff4a2b', '#ff9a57', '#fff0e2']),
    aurora: makePalette(['#2fe0c0', '#4d8dff', '#eaf3ff']),
    orchid: makePalette(['#ff3fd0', '#9b6bff', '#f4ecff']),
    lime: makePalette(['#b4ff3a', '#35ffa0', '#eafff3']),
    mono: makePalette(['#ffffff', '#d4d7de', '#8e939d']),
  };
  // Dominant hue of an RGBA pixel array, weighted towards saturated, mid-light pixels.
  function hueFromRGBA(data) {
    let x = 0, y = 0, tot = 0;
    const px = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      const w = s * s * Math.max(0, 1 - Math.abs(l - 0.5) * 1.6);
      if (w > 0) { x += Math.cos(h * TAU) * w; y += Math.sin(h * TAU) * w; tot += w; }
    }
    return { hue: (((Math.atan2(y, x) / TAU) + 1) % 1) * 360, strength: tot / px };
  }
  function paletteFromImage(img) {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 24;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, 24, 24);
      const r = hueFromRGBA(g.getImageData(0, 0, 24, 24).data);
      return r.strength < 0.03 ? PALETTES.mono : paletteFromHue(r.hue);   // grey covers get pale whites
    } catch (e) { return null; }
  }

  // ---------- drawing helpers ----------
  function rpath(ctx, x, y, w, h, r) {                       // a rounded rectangle added to the current path
    if (!(w > 0) || !(h > 0)) return;                         // ignore degenerate shapes instead of throwing mid-frame
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function rrect(ctx, x, y, w, h, r) {
    if (!(w > 0) || !(h > 0)) { ctx.beginPath(); return; }
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  const S = {};                                              // per-visualizer state (particles, history, angles...)
  const st = (k, init) => S[k] || (S[k] = init());
  function dtOf(k, t) { const s = st('dt:' + k, () => ({ t })); const d = Math.min(0.1, Math.max(0, t - s.t)); s.t = t; return d; }
  const dn = (L, base, min) => Math.max(min || 8, Math.round(base * (L.density || 1)));        // density setting
  const taper = (p) => 0.4 + 0.6 * Math.pow(Math.sin(Math.max(0, Math.min(1, p)) * Math.PI), 0.6);   // ends melt away
  const mIdx = (i, N, nb) => Math.floor((i < N / 2 ? i : N - 1 - i) / (N / 2) * nb);   // mirrored band index
  const band = (a, p) => a.bands[Math.min(a.bands.length - 1, Math.max(0, Math.floor(p * a.bands.length)))];
  const bandF = (a, p) => { const x = Math.max(0, Math.min(1, p)) * (a.bands.length - 1), i = Math.floor(x), f = x - i; return a.bands[i] * (1 - f) + a.bands[Math.min(a.bands.length - 1, i + 1)] * f; };
  const treble = (a) => { let s = 0; for (let i = 36; i < 58; i++) s += a.bands[i]; return s / 22; };

  // ---------- visualizers: draw(ctx, layout, audio, seconds, palette) ----------
  const VIZ = {
    // ===== included =====
    halo(ctx, L, a, t, pal) {
      const N = dn(L, 140, 32), r0 = L.r * (1 + a.beat * 0.02), rot = Math.sin(t * 0.15) * 0.1, nb = a.bands.length * 0.9, B = 10;
      ctx.lineCap = 'butt'; ctx.lineWidth = Math.min(3, 1.5 * Math.max(1, 140 / N));
      for (let b = 0; b < B; b++) {
        ctx.beginPath();
        for (let i = 0; i < N; i++) {
          const m = i < N / 2 ? i : N - 1 - i;
          if (Math.min(B - 1, Math.floor((m / (N / 2)) * B)) !== b) continue;
          const ang = (i / N) * TAU + rot + Math.PI / 2, ca = Math.cos(ang), sa = Math.sin(ang), len = 2 + a.bands[mIdx(i, N, nb)] * L.ringMax * 1.1;
          ctx.moveTo(L.cx + ca * r0, L.cy + sa * r0); ctx.lineTo(L.cx + ca * (r0 + len), L.cy + sa * (r0 + len));
        }
        ctx.strokeStyle = pal.at((b + 0.5) / B); ctx.stroke();
      }
      ctx.globalAlpha = 0.5; ctx.lineWidth = 1; ctx.strokeStyle = pal.at(0.7);
      ctx.beginPath(); ctx.arc(L.cx, L.cy, r0 - 6, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    },
    bars(ctx, L, a, t, pal) {
      const n = dn(L, 48, 12), slot = (L.w - 2 * L.pad) / n, bw = Math.max(1.5, slot * 0.42), base = L.barBase, mx = L.barMax;
      const s = st('bars', () => ({ peak: new Float32Array(256) })), dt = dtOf('bars', t), hs = [];
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const h = 2 + band(a, Math.pow(i / n, 1.1) * 0.92) * (mx - 2) * taper(i / (n - 1)), x = L.pad + i * slot + (slot - bw) / 2;
        hs.push(h); s.peak[i] = Math.max(h, s.peak[i] - dt * 70); ctx.rect(x, base - h, bw, h);
      }
      ctx.globalAlpha = 0.92; ctx.fillStyle = pal.stops(ctx.createLinearGradient(0, base, 0, base - mx)); ctx.fill();
      ctx.beginPath(); for (let i = 0; i < n; i++) ctx.rect(L.pad + i * slot + (slot - bw) / 2, base - s.peak[i] - 3, bw, 1.5);
      ctx.globalAlpha = 0.95; ctx.fillStyle = pal.at(1); ctx.fill();
      ctx.globalAlpha = 0.4; ctx.fillStyle = '#fff'; ctx.fillRect(L.pad - 6, base, L.w - 2 * L.pad + 12, 1);
      const rh = mx * 0.4, rg = ctx.createLinearGradient(0, base + 3, 0, base + 3 + rh);
      rg.addColorStop(0, pal.rgba(0.5, 0.2)); rg.addColorStop(1, pal.rgba(0.5, 0));
      ctx.beginPath(); for (let i = 0; i < n; i++) ctx.rect(L.pad + i * slot + (slot - bw) / 2, base + 3, bw, Math.min(hs[i] * 0.5, rh));
      ctx.globalAlpha = 1; ctx.fillStyle = rg; ctx.fill();
    },
    mirror(ctx, L, a, t, pal) {
      const n = dn(L, 64, 14), slot = (L.w - 2 * L.pad) / n, bw = Math.max(1.5, slot * 0.4), cy = L.waveY + 6, maxH = 62;
      for (let i = 0; i < n; i++) {
        const m = Math.abs(i - (n - 1) / 2) / ((n - 1) / 2), h = 1.5 + band(a, m * 0.88) * maxH * taper(i / (n - 1));
        ctx.fillStyle = pal.at(0.2 + m * 0.8); ctx.fillRect(L.pad + i * slot + (slot - bw) / 2, cy - h, bw, h * 2);
      }
      ctx.globalAlpha = 0.3; ctx.fillStyle = '#fff'; ctx.fillRect(L.pad, cy, L.w - 2 * L.pad, 1); ctx.globalAlpha = 1;
    },
    blocks(ctx, L, a, t, pal) {
      const n = dn(L, 28, 8), rows = 22, slot = (L.w - 2 * L.pad) / n, bw = Math.max(2, slot * 0.5), sh = 3.2, gap = 2;
      const s = st('blocks', () => ({ peak: new Float32Array(160) })), dt = dtOf('blocks', t);
      for (let i = 0; i < n; i++) {
        const env = taper(i / (n - 1)), lit = Math.round(band(a, Math.pow(i / n, 1.15) * 0.92) * rows * env), x = L.pad + i * slot + (slot - bw) / 2;
        s.peak[i] = Math.max(lit, s.peak[i] - dt * 9);
        ctx.globalAlpha = 0.6 + 0.4 * env;
        for (let r = 0; r < lit; r++) { ctx.fillStyle = pal.at(r / rows); ctx.fillRect(x, L.barBase - (r + 1) * (sh + gap), bw, sh); }
        if (s.peak[i] > 0.5) { ctx.fillStyle = '#fff'; ctx.fillRect(x, L.barBase - (Math.round(s.peak[i]) + 1) * (sh + gap), bw, 1.6); }
      }
      ctx.globalAlpha = 1;
    },
    wave(ctx, L, a, t, pal) {
      const pts = a.wave.length, x0 = L.pad, x1 = L.w - L.pad, amp = 36 + a.level * 70, cy = L.waveY;
      const path = (sign) => {
        ctx.beginPath();
        for (let i = 0; i < pts; i++) {
          const p = i / (pts - 1), y = cy - sign * a.wave[i] * amp * Math.pow(Math.sin(p * Math.PI), 0.7);
          if (i) ctx.lineTo(x0 + p * (x1 - x0), y); else ctx.moveTo(x0, y);
        }
      };
      const grad = pal.stops(ctx.createLinearGradient(x0, 0, x1, 0));
      path(-1); ctx.strokeStyle = grad; ctx.globalAlpha = 0.22; ctx.lineWidth = 1; ctx.lineJoin = 'round'; ctx.stroke();
      path(1); ctx.globalAlpha = 1; ctx.strokeStyle = grad; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.globalAlpha = 0.25; ctx.fillStyle = '#fff'; ctx.fillRect(x0, cy, x1 - x0, 1); ctx.globalAlpha = 1;
    },
    aurora(ctx, L, a, t, pal) {
      const cols = Math.max(40, Math.round(110 * (L.density || 1))), cw = L.w / cols, base = L.h * 0.68, B = 8;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let layer = 0; layer < 2; layer++) {
        const grads = [];
        for (let b = 0; b < B; b++) {
          const g = ctx.createLinearGradient(0, 0, 0, -1), c = (b + 0.5) / B * 0.9;
          g.addColorStop(0, pal.rgba(c, 0.55)); g.addColorStop(0.4, pal.rgba(c, 0.26)); g.addColorStop(1, pal.rgba(c, 0));
          grads.push(g);
        }
        for (let i = 0; i < cols; i++) {
          const p = i / (cols - 1), env = Math.pow(Math.sin(p * Math.PI), 0.8);
          const hgt = env * (50 + a.level * 40 + bandF(a, p * 0.75) * 110 + 34 * Math.sin(p * 6 + t * (0.5 + layer * 0.17) + layer * 2) + 16 * Math.sin(p * 13 - t * 0.9 + layer));
          if (hgt < 2) continue;
          ctx.save(); ctx.translate(i * cw, base); ctx.scale(1, hgt);
          ctx.fillStyle = grads[Math.min(B - 1, Math.floor(p * B))]; ctx.fillRect(0, -1, Math.max(0.8, cw * (layer ? 0.3 : 0.5)), 1); ctx.restore();
        }
      }
      ctx.restore();
      ctx.globalAlpha = 0.35; ctx.fillStyle = '#fff'; ctx.fillRect(L.pad, base, L.w - 2 * L.pad, 1); ctx.globalAlpha = 1;
    },
    // ===== pro =====
    orb(ctx, L, a, t, pal) {
      const S = L.s || 1, r = (62 + a.bass * 18 + a.beat * 10) * S, N = 120;
      const g = ctx.createRadialGradient(L.cx, L.cy, r * 0.05, L.cx, L.cy, r * 1.5);
      g.addColorStop(0, pal.rgba(0.9, 0.5)); g.addColorStop(0.55, pal.rgba(0.35, 0.28)); g.addColorStop(0.8, pal.rgba(0.1, 0.1)); g.addColorStop(1, pal.rgba(0, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(L.cx, L.cy, r * 1.5, 0, TAU); ctx.fill();
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        for (let i = 0; i <= N; i++) {
          const ang = (i / N) * TAU + t * (0.18 + k * 0.08), rr = r * (1 + k * 0.07) + a.bands[mIdx(i % N, N, 50)] * (24 - k * 6) * S + Math.sin(ang * 3 + t * 2 + k) * 1.5;
          const x = L.cx + Math.cos(ang) * rr, y = L.cy + Math.sin(ang) * rr;
          if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.closePath(); ctx.strokeStyle = pal.at(1 - k * 0.4); ctx.globalAlpha = k === 0 ? 1 : 0.5 - k * 0.15; ctx.lineWidth = k === 0 ? 1.8 : 1; ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    vinyl(ctx, L, a, t, pal) {
      const S = L.s || 1, s = st('vinyl', () => ({ ang: 0 })), dt = dtOf('vinyl', t);
      s.ang += dt * (a.level > 0.03 ? 2.2 : 0.3) * (1 + a.bass);
      const R = 104 * S * (1 + a.beat * 0.02);
      ctx.fillStyle = 'rgba(10,10,14,.93)'; ctx.beginPath(); ctx.arc(L.cx, L.cy, R, 0, TAU); ctx.fill();
      ctx.lineWidth = 1;
      for (let k = 0; k < 11; k++) { ctx.strokeStyle = `rgba(255,255,255,${0.04 + a.bands[k * 4] * 0.12})`; ctx.beginPath(); ctx.arc(L.cx, L.cy, (50 + k * 4.8) * S, 0, TAU); ctx.stroke(); }
      if (ctx.createConicGradient) {
        const g = ctx.createConicGradient(s.ang, L.cx, L.cy);
        [[0, 0], [0.08, 0.2], [0.16, 0], [0.5, 0], [0.58, 0.2], [0.66, 0], [1, 0]].forEach(([p, al]) => g.addColorStop(p, `rgba(255,255,255,${al})`));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(L.cx, L.cy, R, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = pal.rgba(0.3, 0.9); ctx.beginPath(); ctx.arc(L.cx, L.cy, 46 * S, 0, TAU); ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = pal.at(0.8); ctx.beginPath(); ctx.arc(L.cx, L.cy, R, 0, TAU); ctx.stroke();
    },
    waterfall(ctx, L, a, t, pal) {
      const s = st('wf', () => ({ rows: [], acc: 0 })), dt = dtOf('wf', t), ROWS = 28;
      s.acc += dt;
      if (s.acc > 0.05) { s.acc = 0; s.rows.unshift(Float32Array.from(a.bands)); if (s.rows.length > ROWS) s.rows.pop(); }
      const x0 = L.pad + 10, w = L.w - 2 * L.pad - 20, n = 56, baseY = L.barBase + 24;
      ctx.lineJoin = 'round';
      for (let r = s.rows.length - 1; r >= 0; r--) {          // oldest first, so newer rows draw over them
        const age = r / ROWS, y0 = baseY - r * 5.2, amp = 64 * (1 - age * 0.55);
        const ys = [];
        for (let i = 0; i < n; i++) { const p = i / (n - 1); ys.push(y0 - s.rows[r][Math.floor(p * 56)] * amp * Math.pow(Math.sin(p * Math.PI), 0.8)); }
        ctx.beginPath(); ctx.moveTo(x0, y0 + 6);
        for (let i = 0; i < n; i++) ctx.lineTo(x0 + (i / (n - 1)) * w, ys[i]);
        ctx.lineTo(x0 + w, y0 + 6); ctx.closePath();
        ctx.fillStyle = `rgba(10,6,24,${0.42 * (1 - age * 0.6)})`; ctx.fill();   // darkens what is behind, so the rows read as layers
        ctx.beginPath();
        for (let i = 0; i < n; i++) { const x = x0 + (i / (n - 1)) * w; if (i) ctx.lineTo(x, ys[i]); else ctx.moveTo(x, ys[i]); }
        ctx.strokeStyle = pal.at(0.15 + age * 0.75); ctx.globalAlpha = 1 - age * 0.7; ctx.lineWidth = 1.5 - age * 0.5; ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    scope(ctx, L, a, t, pal) {
      const n = a.wave.length, R = (112 + a.level * 40), q = n >> 2, S = L.s || 1;
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.16)';
      ctx.beginPath(); ctx.arc(L.cx, L.cy, 96 * S, 0, TAU); ctx.arc(L.cx, L.cy, 52 * S, 0, TAU);
      ctx.moveTo(L.cx - 112 * S, L.cy); ctx.lineTo(L.cx + 112 * S, L.cy); ctx.moveTo(L.cx, L.cy - 112 * S); ctx.lineTo(L.cx, L.cy + 112 * S); ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const x = L.cx + a.wave[i] * R * 1.3 * S, y = L.cy + a.wave[(i + q) % n] * R * 1.3 * S;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.lineJoin = 'round'; ctx.strokeStyle = pal.at(0.6); ctx.globalAlpha = 0.22; ctx.lineWidth = 5; ctx.stroke();
      ctx.globalAlpha = 1; ctx.strokeStyle = pal.at(0.9); ctx.lineWidth = 1.5; ctx.stroke();
    },
    particles(ctx, L, a, t, pal) {
      const S = L.s || 1, s = st('pt', () => ({ ps: [], carry: 0 })), dt = dtOf('pt', t);
      s.carry += (a.level * 70 + (a.beat > 0.9 ? 90 : 0) + 6) * dt * (L.density || 1) * 6;          // a steady stream plus a burst on every beat
      let spawn = Math.floor(s.carry); s.carry -= spawn;
      for (; spawn > 0 && s.ps.length < 420; spawn--) {
        const ang = Math.random() * TAU, sp = (50 + Math.random() * 120 * (0.4 + a.level)) * S;
        s.ps.push({ x: L.cx + Math.cos(ang) * 46 * S, y: L.cy + Math.sin(ang) * 46 * S, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 1, sz: 0.8 + Math.random() * 1.8, c: Math.random() });
      }
      ctx.lineCap = 'round';
      for (let i = s.ps.length - 1; i >= 0; i--) {
        const p = s.ps[i];
        p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.985; p.vy *= 0.985; p.life -= dt * 0.6;
        if (p.life <= 0) { s.ps.splice(i, 1); continue; }
        const col = pal.at(p.c);
        ctx.strokeStyle = col; ctx.globalAlpha = p.life * 0.45; ctx.lineWidth = p.sz;                 // short streak
        ctx.beginPath(); ctx.moveTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05); ctx.lineTo(p.x, p.y); ctx.stroke();
        ctx.globalAlpha = p.life; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p.x, p.y, p.sz, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
    terrain(ctx, L, a, t, pal) {
      const hz = L.cy + 14, W = L.w;
      ctx.beginPath(); ctx.moveTo(0, hz);
      for (let x = 0; x <= W; x += 8) {
        const p = x / W, m = Math.abs(p - 0.5) * 2;
        ctx.lineTo(x, hz - (band(a, m * 0.85) * 62 + 6 + Math.sin(p * 9 + 1) * 6 + Math.sin(p * 21) * 3) * Math.pow(Math.sin(p * Math.PI), 0.5));
      }
      ctx.lineTo(W, hz); ctx.closePath();
      const g = ctx.createLinearGradient(0, hz - 70, 0, hz); g.addColorStop(0, pal.rgba(0.2, 0.5)); g.addColorStop(1, pal.rgba(0.2, 0));
      ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = pal.at(0.8); ctx.lineWidth = 1.6; ctx.stroke();
      // the grid fades out toward the sides so it never ends against the edge of the widget
      const fade = ctx.createLinearGradient(0, 0, W, 0);
      fade.addColorStop(0, pal.rgba(0.5, 0)); fade.addColorStop(0.2, pal.rgba(0.5, 1)); fade.addColorStop(0.8, pal.rgba(0.5, 1)); fade.addColorStop(1, pal.rgba(0.5, 0));
      ctx.lineWidth = 1; ctx.strokeStyle = fade; const off = (t * 0.5) % 1;
      for (let k = 0; k < 8; k++) { const z = (k + off) / 8, y = hz + z * z * (L.h - hz); ctx.globalAlpha = Math.min(1, z * 0.95); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.globalAlpha = 0.4; ctx.beginPath();
      for (let i = -7; i <= 7; i++) { ctx.moveTo(L.cx + i * 16, hz); ctx.lineTo(L.cx + i * 130, L.h); }
      ctx.strokeStyle = pal.at(0.5); ctx.stroke(); ctx.globalAlpha = 1;
    },
    meters(ctx, L, a, t, pal) {
      const s = st('vu', () => ({ l: 0, r: 0 })), dt = dtOf('vu', t);
      let lo = 0, hi = 0; for (let i = 0; i < 12; i++) lo += a.bands[i]; for (let i = 20; i < 50; i++) hi += a.bands[i];
      const k = 1 - Math.exp(-dt * 14);
      s.l += (clamp01(lo / 12 * 1.2) - s.l) * k; s.r += (clamp01(hi / 30 * 1.5) - s.r) * k;
      [[L.cx - 112, s.l], [L.cx + 112, s.r]].forEach(([x, v], d) => {
        const y = L.cy + 34, R = 82;
        ctx.fillStyle = 'rgba(8,8,12,.22)'; ctx.beginPath(); ctx.arc(x, y, R + 10, -Math.PI * 0.9, -Math.PI * 0.1); ctx.lineTo(x, y); ctx.closePath(); ctx.fill();   // dial plate
        ctx.lineWidth = 5; ctx.lineCap = 'butt'; ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.arc(x, y, R, -Math.PI * 0.84, -Math.PI * 0.16); ctx.stroke();
        ctx.strokeStyle = pal.at(1); ctx.beginPath(); ctx.arc(x, y, R, -Math.PI * 0.3, -Math.PI * 0.16); ctx.stroke();
        ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.55)';
        for (let i = 0; i <= 10; i++) { const an = -Math.PI * 0.84 + (i / 10) * Math.PI * 0.68; ctx.beginPath(); ctx.moveTo(x + Math.cos(an) * (R - 11), y + Math.sin(an) * (R - 11)); ctx.lineTo(x + Math.cos(an) * (R - 3), y + Math.sin(an) * (R - 3)); ctx.stroke(); }
        const na = -Math.PI * 0.84 + v * Math.PI * 0.68;
        ctx.strokeStyle = pal.at(d ? 0.95 : 0.55); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(na) * (R - 8), y + Math.sin(na) * (R - 8)); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fill();
      });
    },
    // ===== extras =====
    ribbon(ctx, L, a, t, pal) {
      const pts = a.wave.length, x0 = L.pad, x1 = L.w - L.pad, amp = 18 + a.level * 84 + a.beat * 14;
      ctx.lineJoin = 'round'; ctx.strokeStyle = pal.stops(ctx.createLinearGradient(x0, 0, x1, 0));
      [1, 0.4, 0.2].forEach((alpha, layer) => {
        ctx.globalAlpha = alpha; ctx.lineWidth = layer === 0 ? 1.8 : 1; ctx.beginPath();
        for (let i = 0; i < pts; i++) {
          const p = i / (pts - 1), env = Math.pow(Math.sin(p * Math.PI), 0.8);
          const y = L.waveY - a.wave[(i + layer * 6) % pts] * amp * env * (1 + layer * 0.4) + Math.sin(t * 1.4 + p * 7 + layer) * 3 * env;
          if (i) ctx.lineTo(x0 + p * (x1 - x0), y); else ctx.moveTo(x0, y);
        }
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    },
    sunburst(ctx, L, a, t, pal) {
      const S = L.s || 1, N = dn(L, 120, 32), rot = t * 0.1, r0 = 48 * S;
      ctx.lineWidth = 1.4; ctx.lineCap = 'butt';
      for (let b = 0; b < 8; b++) {
        ctx.beginPath();
        for (let i = 0; i < N; i++) {
          const m = i < N / 2 ? i : N - 1 - i;
          if (Math.min(7, Math.floor(m / (N / 2) * 8)) !== b) continue;
          const ang = (i / N) * TAU + rot, r1 = r0 + (8 + a.bands[mIdx(i, N, 52)] * 120) * S;
          ctx.moveTo(L.cx + Math.cos(ang) * r0, L.cy + Math.sin(ang) * r0); ctx.lineTo(L.cx + Math.cos(ang) * r1, L.cy + Math.sin(ang) * r1);
        }
        ctx.strokeStyle = pal.at((b + 0.5) / 8); ctx.stroke();
      }
      ctx.globalAlpha = 0.55; ctx.lineWidth = 1; ctx.strokeStyle = pal.at(0.8); ctx.beginPath(); ctx.arc(L.cx, L.cy, r0 - 5, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    },
    helix(ctx, L, a, t, pal) {
      const n = 100, x0 = L.pad, w = L.w - 2 * L.pad, amp = 32 + a.level * 44, ph = t * 2, cy = L.waveY + 4;
      const y1 = (p) => cy + Math.sin(p * TAU * 2 + ph) * amp * Math.sin(p * Math.PI);
      const y2 = (p) => cy - Math.sin(p * TAU * 2 + ph) * amp * Math.sin(p * Math.PI);
      ctx.lineWidth = 1;
      for (let i = 0; i < n; i += 3) { const p = i / (n - 1), x = x0 + p * w; ctx.strokeStyle = pal.rgba(0.6, 0.2 + band(a, p) * 0.6); ctx.beginPath(); ctx.moveTo(x, y1(p)); ctx.lineTo(x, y2(p)); ctx.stroke(); }
      [[y1, 0.2], [y2, 0.95]].forEach(([fn, c]) => {
        ctx.beginPath();
        for (let i = 0; i < n; i++) { const p = i / (n - 1); if (i) ctx.lineTo(x0 + p * w, fn(p)); else ctx.moveTo(x0, fn(p)); }
        ctx.strokeStyle = pal.at(c); ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
      });
    },
    warp(ctx, L, a, t, pal) {
      const s = st('warp', () => ({ stars: Array.from({ length: 150 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: 0.1 + Math.random() * 0.9, c: Math.random() })) }));
      const dt = dtOf('warp', t), v = dt * (0.25 + a.level * 1.4 + a.beat * 0.6);
      ctx.lineCap = 'round';
      for (const p of s.stars) {
        const pz = p.z + v; p.z -= v;
        if (p.z <= 0.03) { p.x = Math.random() * 2 - 1; p.y = Math.random() * 2 - 1; p.z = 1; p.c = Math.random(); continue; }
        const sx = L.cx + (p.x / p.z) * 70, sy = L.cy + (p.y / p.z) * 50, d = Math.hypot(sx - L.cx, sy - L.cy);
        const fade = clamp01((250 - d) / 110) * (1 - p.z);
        if (fade <= 0.01) continue;
        ctx.globalAlpha = fade; ctx.strokeStyle = pal.at(p.c); ctx.lineWidth = (1 - p.z) * 2.2 + 0.4;
        ctx.beginPath(); ctx.moveTo(L.cx + (p.x / pz) * 70, L.cy + (p.y / pz) * 50); ctx.lineTo(sx, sy); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    ripples(ctx, L, a, t, pal) {
      const S = L.s || 1, s = st('rip', () => ({ rings: [], cool: 0, auto: 0 })), dt = dtOf('rip', t);
      s.cool -= dt; s.auto += dt;
      if ((a.beat > 0.9 && s.cool <= 0) || (s.auto > 1.1 && a.level > 0.1)) { s.rings.push({ r: 54 * S, a: 1, c: Math.random() }); s.cool = 0.15; s.auto = 0; }
      for (let i = s.rings.length - 1; i >= 0; i--) {
        const g = s.rings[i]; g.r += dt * (120 + a.level * 90) * S; g.a -= dt * 0.65;
        if (g.a <= 0 || g.r > 200 * S) { s.rings.splice(i, 1); continue; }
        ctx.globalAlpha = g.a * 0.9; ctx.strokeStyle = pal.at(0.4 + g.c * 0.6); ctx.lineWidth = 1 + g.a * 1.2; ctx.beginPath(); ctx.arc(L.cx, L.cy, g.r, 0, TAU); ctx.stroke();
      }
      [[54, a.bass, 0.3], [72, treble(a) * 1.4, 0.7], [90, a.level, 1]].forEach(([r, v, c], k) => {
        ctx.globalAlpha = 0.85 - k * 0.22; ctx.strokeStyle = pal.at(c); ctx.lineWidth = 1 + clamp01(v) * 2.5;
        ctx.beginPath(); ctx.arc(L.cx, L.cy, (r + clamp01(v) * 10 + a.beat * 5) * S, 0, TAU); ctx.stroke();
      });
      ctx.globalAlpha = 1;
    },

    // ===== newest =====
    constellation(ctx, L, a, t, pal) {
      const S = L.s || 1, s = st('cons', () => ({ n: Array.from({ length: 46 }, (_, i) => ({ x: Math.random() * L.w, y: Math.random() * L.h, vx: (Math.random() - 0.5) * 18, vy: (Math.random() - 0.5) * 18, c: Math.random(), i })) })), dt = dtOf('cons', t);
      const pull = 14 + a.level * 70 + a.beat * 90, link = 62 + a.bass * 46;
      for (const p of s.n) {
        p.x += (p.vx + (p.x - L.cx) * 0.02 * a.beat * 4) * dt * (1 + a.level * 2); p.y += (p.vy + (p.y - L.cy) * 0.02 * a.beat * 4) * dt * (1 + a.level * 2);
        if (p.x < 6 || p.x > L.w - 6) p.vx *= -1; if (p.y < 6 || p.y > L.h - 6) p.vy *= -1;
        p.x = Math.max(2, Math.min(L.w - 2, p.x)); p.y = Math.max(2, Math.min(L.h - 2, p.y));
      }
      ctx.lineWidth = 1;
      for (let i = 0; i < s.n.length; i++) for (let j = i + 1; j < s.n.length; j++) {
        const A = s.n[i], B = s.n[j], d = Math.hypot(A.x - B.x, A.y - B.y);
        if (d < link) { ctx.globalAlpha = (1 - d / link) * (0.35 + bandF(a, (i % 48) / 48) * 0.65); ctx.strokeStyle = pal.at((A.c + B.c) / 2); ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke(); }
      }
      for (const p of s.n) { const v = bandF(a, (p.i % 48) / 48); ctx.globalAlpha = 0.5 + v * 0.5; ctx.fillStyle = pal.at(p.c); ctx.beginPath(); ctx.arc(p.x, p.y, (1.2 + v * 3.2) * S, 0, TAU); ctx.fill(); }
      ctx.globalAlpha = 1; void pull;
    },
    hexpulse(ctx, L, a, t, pal) {
      const S = L.s || 1, R = 15 * S, w = Math.sqrt(3) * R, h = 1.5 * R, s = st('hex', () => ({ wave: [] })), dt = dtOf('hex', t);
      if (a.beat > 0.9 && (!s.last || t - s.last > 0.25)) { s.wave.push(0); s.last = t; }
      for (let i = s.wave.length - 1; i >= 0; i--) { s.wave[i] += dt * 210; if (s.wave[i] > 360) s.wave.splice(i, 1); }
      const cols = Math.ceil(L.w / w) + 1, rows = Math.ceil(L.h / h) + 1;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x = c * w + (r % 2 ? w / 2 : 0), y = r * h, d = Math.hypot(x - L.cx, y - L.cy), env = clamp01(1 - d / 200);
        let lit = bandF(a, clamp01(d / 220)) * env * 1.3; for (const rw of s.wave) lit += Math.max(0, 1 - Math.abs(d - rw) / 26) * 0.9;
        lit = clamp01(lit); if (lit < 0.03) { ctx.globalAlpha = 0.07; } else ctx.globalAlpha = 0.12 + lit * 0.88;
        ctx.strokeStyle = pal.at(clamp01(d / 240)); ctx.lineWidth = 1; ctx.beginPath();
        const rr = R * (0.55 + lit * 0.4);
        for (let k = 0; k < 6; k++) { const an = Math.PI / 6 + (k * Math.PI) / 3, px = x + Math.cos(an) * rr, py = y + Math.sin(an) * rr; if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
        ctx.closePath(); if (lit > 0.4) { ctx.fillStyle = pal.at(clamp01(d / 240)); ctx.globalAlpha = lit * 0.5; ctx.fill(); ctx.globalAlpha = 0.12 + lit * 0.88; } ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    glitch(ctx, L, a, t, pal) {
      const s = st('gl', () => ({ g: 0, sl: [] })), dt = dtOf('gl', t);
      s.g = Math.max(s.g - dt * 3, a.beat > 0.9 ? 1 : 0); if (a.beat > 0.9) s.sl = Array.from({ length: 5 }, () => ({ y: Math.random() * L.h, h: 4 + Math.random() * 22, dx: (Math.random() - 0.5) * 60 }));
      const n = dn(L, 40, 12), slot = (L.w - 2 * L.pad) / n, bw = Math.max(2, slot * 0.6), base = L.cy + 40;
      const draw = (ox, col, al) => { ctx.fillStyle = col; ctx.globalAlpha = al; for (let i = 0; i < n; i++) { const h = 3 + band(a, Math.pow(i / n, 1.1) * 0.9) * 120 * taper(i / (n - 1)); ctx.fillRect(L.pad + i * slot + ox, base - h, bw, h * 1.35); } };
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const off = 1 + s.g * 7; draw(-off, 'rgb(255,40,90)', 0.85); draw(0, 'rgb(60,255,170)', 0.7); draw(off, 'rgb(70,120,255)', 0.85); ctx.restore();
      ctx.globalAlpha = 1;
      if (s.g > 0.05) for (const q of s.sl) { ctx.fillStyle = pal.rgba(0.6, 0.35 * s.g); ctx.fillRect(L.pad + q.dx * s.g, q.y, L.w - 2 * L.pad, q.h * 0.2); }
    },
    loom(ctx, L, a, t, pal) {
      const S = L.s || 1, R = (92 + a.level * 28) * S, A = 3 + Math.round(a.bass * 2), B = 2 + Math.round(treble(a) * 3 + 1), N = 260;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        for (let i = 0; i <= N; i++) {
          const u = (i / N) * TAU, ph = t * (0.35 + k * 0.12);
          const x = L.cx + Math.sin(A * u + ph + k) * R * (1 - k * 0.14) * (1 + a.bands[(i * 3) % 48] * 0.12), y = L.cy + Math.sin(B * u + ph * 1.3) * R * 0.8 * (1 - k * 0.14);
          if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.globalAlpha = 1 - k * 0.3; ctx.strokeStyle = pal.at(0.2 + k * 0.35); ctx.lineWidth = k === 0 ? 1.8 : 1; ctx.lineJoin = 'round'; ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    dots(ctx, L, a, t, pal) {
      const cols = dn(L, 36, 12), rows = 11, cw = (L.w - 2 * L.pad) / cols, ch = 13, base = L.cy + rows * ch * 0.5;
      for (let c = 0; c < cols; c++) {
        const v = band(a, Math.pow(c / cols, 1.1) * 0.92) * taper(c / (cols - 1)), lit = Math.round(v * rows);
        for (let r = 0; r < rows; r++) {
          const on = r < lit, x = L.pad + c * cw + cw / 2, y = base - r * ch;
          ctx.globalAlpha = on ? 0.55 + 0.45 * (r / rows) : 0.12; ctx.fillStyle = on ? pal.at(r / rows) : '#fff';
          ctx.beginPath(); ctx.arc(x, y, on ? 2.6 + (r === lit - 1 ? 1 : 0) : 1.4, 0, TAU); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    },
    tunnel(ctx, L, a, t, pal) {
      const s = st('tun', () => ({ z: 0 })), dt = dtOf('tun', t); s.z = (s.z + dt * (0.25 + a.level * 1.2 + a.beat * 0.5)) % 1;
      const N = 9, S = L.s || 1;
      for (let i = N - 1; i >= 0; i--) {
        const z = ((i + s.z) / N), size = (14 + z * z * 210) * S * (1 + a.bass * 0.12), al = clamp01(Math.sin(z * Math.PI)) * 0.95;
        ctx.globalAlpha = al; ctx.strokeStyle = pal.at(z); ctx.lineWidth = 0.8 + z * 2.4;
        rrect(ctx, L.cx - size * 1.3, L.cy - size * 0.78, size * 2.6, size * 1.56, size * 0.22 * (1 - z * 0.5)); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    // Fluid: soft blobs of light that orbit, swell on their own band of the spectrum and merge where they overlap.
    fluid(ctx, L, a, t, pal) {
      const S = L.s || 1, N = 9, s = st('fluid', () => ({ ph: 0 })), dt = dtOf('fluid', t);
      s.ph += dt * (0.25 + a.level * 0.9);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < N; i++) {
        const f = i / N, band = a.bands[mIdx(i, N, 40)] || 0, ang = s.ph * (0.6 + f * 0.5) * (i % 2 ? 1 : -1) + f * TAU;
        const orbit = (34 + f * 52 + a.bass * 22) * S, x = L.cx + Math.cos(ang) * orbit * (1 + 0.25 * Math.sin(t * 0.7 + i)), y = L.cy + Math.sin(ang * 1.13) * orbit * 0.82;
        const r = (24 + band * 70 + a.beat * 16) * S;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, pal.rgba(0.25 + f * 0.7, 0.55)); g.addColorStop(0.5, pal.rgba(0.25 + f * 0.7, 0.18)); g.addColorStop(1, pal.rgba(0.25 + f * 0.7, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      }
      const c = ctx.createRadialGradient(L.cx, L.cy, 0, L.cx, L.cy, (46 + a.bass * 30) * S);
      c.addColorStop(0, pal.rgba(1, 0.5)); c.addColorStop(1, pal.rgba(1, 0));
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(L.cx, L.cy, (46 + a.bass * 30) * S, 0, TAU); ctx.fill();
      ctx.restore();
    },
  };

  // Light running around the edge of the widget. mode: off | steady | reactive | chase
  function edge(ctx, L, a, t, pal, mode) {
    if (!mode || mode === 'off') return;
    const inset = 9, strength = mode === 'steady' ? 0.75 : clamp01(0.28 + a.level * 0.9 + a.beat * 0.5);
    let stroke = pal.at(0.5);
    if (ctx.createConicGradient) {
      const g = ctx.createConicGradient(mode === 'chase' ? t * 0.6 : 0, L.w / 2, L.h / 2), h = pal.hex;
      [h[0], h[1], h[2], h[1], h[0]].forEach((c, i) => g.addColorStop(i / 4, c));
      stroke = g;
    }
    ctx.save(); ctx.strokeStyle = stroke; ctx.lineJoin = 'round';
    rrect(ctx, inset, inset, L.w - inset * 2, L.h - inset * 2, 30);
    ctx.globalAlpha = strength * 0.18; ctx.lineWidth = 6; ctx.stroke();
    ctx.globalAlpha = strength; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
  }

  const api = { edge, VIZ, PALETTES, makePalette, paletteFromPair, resolvePalette, shiftPalette, moodShift, paletteFromHue, paletteFromAccent, paletteFromImage, hueFromRGBA, hslToHex, helpers: { band, treble, mIdx, clamp01, rrect } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SonaraViz = api;
})(this);
