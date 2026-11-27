(function (root) {
  'use strict';
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const treble = (a) => { let s = 0; for (let i = 36; i < 58; i++) s += a.bands[i]; return s / 22; };
  const bandF = (a, p) => { const x = clamp01(p) * (a.bands.length - 1), i = Math.floor(x), f = x - i; return a.bands[i] * (1 - f) + a.bands[Math.min(a.bands.length - 1, i + 1)] * f; };
  // Light is white-hot at its core: every colour is pushed toward white, so the palette reads as a tint, not a wash.
  const ink = (pal, p, al, white) => { const c = pal.rgb(p), w = white == null ? 0.35 : white; return `rgba(${Math.round(c[0] + (255 - c[0]) * w)},${Math.round(c[1] + (255 - c[1]) * w)},${Math.round(c[2] + (255 - c[2]) * w)},${al})`; };
  const edgeFade = (pos, len) => clamp01(Math.min(pos, len - pos) / 160);          // shortens things near the corners so nothing piles up there
  const frame = (ctx, W, H, inset, r) => { ctx.beginPath(); if (r) { ctx.moveTo(inset + r, inset); ctx.arcTo(W - inset, inset, W - inset, H - inset, r); ctx.arcTo(W - inset, H - inset, inset, H - inset, r); ctx.arcTo(inset, H - inset, inset, inset, r); ctx.arcTo(inset, inset, W - inset, inset, r); ctx.closePath(); } else ctx.rect(inset, inset, W - 2 * inset, H - 2 * inset); };
  const conic = (ctx, W, H, pal, rot, white) => {
    if (!ctx.createConicGradient) return ink(pal, 0.5, 1, white);
    const g = ctx.createConicGradient(rot, W / 2, H / 2);
    [0, 0.5, 1, 0.5, 0].forEach((p, i) => g.addColorStop(i / 4, ink(pal, p, 1, white)));
    return g;
  };
  // a point on the screen's outline: s in [0,1)
  function onEdge(W, H, inset, s) {
    const w = W - 2 * inset, h = H - 2 * inset, P = 2 * (w + h); let d = (((s % 1) + 1) % 1) * P;
    if (d < w) return { x: inset + d, y: inset }; d -= w;
    if (d < h) return { x: inset + w, y: inset + d }; d -= h;
    if (d < w) return { x: inset + w - d, y: inset + h }; d -= w;
    return { x: inset, y: inset + h - d };
  }

  // Every style: (ctx, W, H, audio, seconds, palette, brightness, state). Hairlines, flat tips, restraint.
  const STYLES = {
    // a precise frame of light around the screen
    steady(ctx, W, H, a, t, pal, k) {
      const al = clamp01((0.5 + a.level * 0.5) * k);
      ctx.strokeStyle = conic(ctx, W, H, pal, 0);
      ctx.globalAlpha = al * 0.1; ctx.lineWidth = 14; ctx.strokeRect(0, 0, W, H);
      ctx.globalAlpha = al * 0.22; ctx.lineWidth = 5; ctx.strokeRect(0, 0, W, H);
      ctx.globalAlpha = al; ctx.lineWidth = 2; ctx.strokeRect(1, 1, W - 2, H - 2); ctx.globalAlpha = 1;
    },
    // the frame flares on every beat, with a second line chasing it inward
    pulse(ctx, W, H, a, t, pal, k, S) {
      S.p = Math.max((S.p || 0) * Math.exp(-(S.dt || 0.033) * 5.5), a.beat);
      ctx.strokeStyle = conic(ctx, W, H, pal, t * 0.2);
      ctx.globalAlpha = clamp01((0.5 + S.p * 0.5) * k); ctx.lineWidth = 1.5 + S.p * 4; ctx.strokeRect(1, 1, W - 2, H - 2);
      ctx.globalAlpha = clamp01(S.p * 0.5 * k); ctx.lineWidth = 1; frame(ctx, W, H, 6 + (1 - S.p) * 18, 0); ctx.stroke(); ctx.globalAlpha = 1;
    },
    // a precision meter along the bottom edge: needle-thin bars, white peaks
    spectrum(ctx, W, H, a, t, pal, k, S) {
      const step = 6, n = Math.floor(W / step), mx = 120 * k;
      S.peak = S.peak && S.peak.length === n ? S.peak : new Float32Array(n);
      const g = ctx.createLinearGradient(0, H, 0, H - mx); g.addColorStop(0, ink(pal, 0.45, 0.95)); g.addColorStop(1, ink(pal, 0.9, 0.25));
      ctx.beginPath(); const caps = [];
      for (let i = 0; i < n; i++) {
        const x = i * step + 2, len = 2 + bandF(a, Math.pow(i / n, 1.15) * 0.95) * mx * edgeFade(x, W);
        S.peak[i] = Math.max(len, S.peak[i] - (S.dt || 0.033) * 90); ctx.rect(x, H - len, 2, len); caps.push(x, S.peak[i]);
      }
      ctx.fillStyle = g; ctx.fill();
      ctx.beginPath(); for (let i = 0; i < caps.length; i += 2) ctx.rect(caps[i], H - caps[i + 1] - 3, 2, 1.5);
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fill();
      ctx.fillStyle = ink(pal, 0.5, 0.5); ctx.fillRect(0, H - 1, W, 1);
    },
    // a comet circling the screen on its edge
    chase(ctx, W, H, a, t, pal, k, S) {
      const dt = S.dt || 0.033; S.pos = ((S.pos || 0) + dt * (0.05 + a.level * 0.14 + a.beat * 0.16)) % 1;
      ctx.strokeStyle = ink(pal, 0.5, 0.14 * k); ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, W - 1, H - 1);       // the track
      const N = 56, tail = 0.16 + a.level * 0.08, inset = 1.5;
      ctx.lineCap = 'butt';
      for (let i = N - 1; i >= 0; i--) {
        const f = i / N, p0 = onEdge(W, H, inset, S.pos - f * tail), p1 = onEdge(W, H, inset, S.pos - (f + 1 / N) * tail);
        if (Math.abs(p0.x - p1.x) > 2 && Math.abs(p0.y - p1.y) > 2) continue;                                      // do not cut across a corner
        ctx.strokeStyle = ink(pal, 0.2 + (1 - f) * 0.7, clamp01(Math.pow(1 - f, 1.6) * 0.95 * k), 0.3 + (1 - f) * 0.5);
        ctx.lineWidth = 0.8 + (1 - f) * 2.4; ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      }
      const h = onEdge(W, H, inset, S.pos), g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, 16);
      g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(h.x - 16, h.y - 16, 32, 32);
    },
    // viewfinder brackets that open up with the music
    corners(ctx, W, H, a, t, pal, k) {
      const tr = treble(a), inset = 24, arms = [44 + a.bass * 170 * k, 44 + tr * 170 * k, 44 + a.bass * 170 * k, 44 + tr * 170 * k];
      const draw = (x, y, sx, sy, len, lw, al, c) => { ctx.strokeStyle = ink(pal, c, al); ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x + sx * len, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * len); ctx.stroke(); };
      [[inset, inset, 1, 1, 0.15], [W - inset, inset, -1, 1, 0.5], [W - inset, H - inset, -1, -1, 0.85], [inset, H - inset, 1, -1, 0.5]].forEach(([x, y, sx, sy, c], i) => {
        draw(x, y, sx, sy, arms[i], 2, clamp01(0.95 * Math.min(1.1, k)), c); draw(x + sx * 9, y + sy * 9, sx, sy, arms[i] * 0.55, 1, 0.35 * k, c);
      });
    },
    // a thin light leak along the bottom edge
    bloom(ctx, W, H, a, t, pal, k) {
      const h = 50 + a.bass * 190 * k + a.beat * 40, g = ctx.createLinearGradient(0, H, 0, H - h);
      g.addColorStop(0, ink(pal, 0.4, clamp01(0.3 * k))); g.addColorStop(0.5, ink(pal, 0.6, clamp01(0.08 * k))); g.addColorStop(1, ink(pal, 0.8, 0));
      ctx.fillStyle = g; ctx.fillRect(0, H - h, W, h);
      const lg = ctx.createLinearGradient(0, 0, W, 0); [0, 0.5, 1].forEach((p) => lg.addColorStop(p, ink(pal, p === 0.5 ? 0.9 : 0.4, 1)));
      ctx.fillStyle = lg; ctx.globalAlpha = clamp01((0.55 + a.level * 0.45) * k); ctx.fillRect(0, H - 2, W, 2);
      ctx.globalAlpha = 0.25 * k; ctx.fillRect(0, H - 9, W, 1); ctx.globalAlpha = 1;
    },
    // an oscilloscope trace on the bottom edge, with two fading echoes
    wave(ctx, W, H, a, t, pal, k, S) {
      const n = a.wave.length, y0 = H - 42, amp = (24 + a.level * 62) * Math.min(1.4, k);
      S.hist = S.hist || []; S.acc = (S.acc || 0) + (S.dt || 0.033);
      if (S.acc > 0.09) { S.acc = 0; S.hist.unshift(Float32Array.from(a.wave)); if (S.hist.length > 3) S.hist.pop(); }
      const path = (w, dy) => { ctx.beginPath(); for (let x = 0; x <= W; x += 4) { const p = x / W, y = y0 + dy - w[Math.min(n - 1, Math.floor(p * n))] * amp * Math.pow(Math.sin(p * Math.PI), 0.5); if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y); } };
      const g = ctx.createLinearGradient(0, 0, W, 0); [0, 0.5, 1].forEach((p) => g.addColorStop(p, ink(pal, p, 1)));
      ctx.lineJoin = 'round'; ctx.strokeStyle = g;
      [[1, 0.28], [2, 0.14]].forEach(([i, al]) => { if (S.hist[i]) { path(S.hist[i], i * 7); ctx.globalAlpha = al * k; ctx.lineWidth = 1; ctx.stroke(); } });
      path(a.wave, 0); ctx.globalAlpha = clamp01(0.95 * Math.min(1.1, k)); ctx.lineWidth = 1.8; ctx.stroke();
      ctx.globalAlpha = 0.2 * k; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(W, y0); ctx.stroke(); ctx.globalAlpha = 1;
    },
    // outlines that leave the screen edge on each beat and fade as they close in
    ripple(ctx, W, H, a, t, pal, k, S) {
      const dt = S.dt || 0.033;
      S.rings = S.rings || []; S.cool = (S.cool || 0) - dt; S.auto = (S.auto || 0) + dt;
      if ((a.beat > 0.9 && S.cool <= 0) || (S.auto > 1.2 && a.level > 0.1)) { S.rings.push({ p: 0, c: Math.random() }); S.cool = 0.2; S.auto = 0; }
      ctx.strokeStyle = ink(pal, 0.5, 0.22 * k); ctx.lineWidth = 1; frame(ctx, W, H, 1, 0); ctx.stroke();
      for (let i = S.rings.length - 1; i >= 0; i--) {
        const r = S.rings[i]; r.p += dt * 0.55;
        if (r.p >= 1) { S.rings.splice(i, 1); continue; }
        ctx.globalAlpha = clamp01(Math.pow(1 - r.p, 1.5) * 0.95 * k); ctx.strokeStyle = ink(pal, 0.3 + r.c * 0.6, 1); ctx.lineWidth = 1.2;
        frame(ctx, W, H, 2 + r.p * Math.min(W, H) * 0.3, 14 + r.p * 60); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    // a ruler along both side edges; the marks stretch with the music
    sides(ctx, W, H, a, t, pal, k) {
      const step = 8, n = Math.floor(H / step);
      ctx.lineWidth = 1; ctx.lineCap = 'butt';
      for (let b = 0; b < 4; b++) {
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const y = H - i * step - 4, pos = i / n;
          if (Math.min(3, Math.floor(pos * 4)) !== b) continue;
          const len = (i % 5 === 0 ? 13 : 6) + bandF(a, pos * 0.9) * 78 * k * edgeFade(y, H);
          ctx.moveTo(0, y + 0.5); ctx.lineTo(len, y + 0.5); ctx.moveTo(W, y + 0.5); ctx.lineTo(W - len, y + 0.5);
        }
        ctx.strokeStyle = ink(pal, 0.25 + b * 0.22, clamp01(0.9 * Math.min(1.1, k))); ctx.stroke();
      }
      ctx.fillStyle = ink(pal, 0.6, 0.3 * k); ctx.fillRect(0, 0, 1, H); ctx.fillRect(W - 1, 0, 1, H);
    },
    // fine strands of light hanging from the top edge
    aurora(ctx, W, H, a, t, pal, k) {
      const step = 11, n = Math.floor(W / step), B = 6, grads = [];
      for (let b = 0; b < B; b++) { const g = ctx.createLinearGradient(0, 0, 0, 1); g.addColorStop(0, ink(pal, b / (B - 1), clamp01(1 * k))); g.addColorStop(0.55, ink(pal, b / (B - 1), clamp01(0.34 * k))); g.addColorStop(1, ink(pal, b / (B - 1), 0)); grads.push(g); }
      for (let i = 0; i < n; i++) {
        const p = i / (n - 1), len = 20 + bandF(a, p * 0.8) * 200 * Math.min(1.3, k) * edgeFade(i * step, W) + 14 * Math.sin(p * 17 + t * 1.3) + 10 * Math.sin(p * 41 - t);
        ctx.save(); ctx.translate(i * step + 4, 0); ctx.scale(1, Math.max(6, len)); ctx.fillStyle = grads[Math.min(B - 1, Math.floor(p * B))]; ctx.fillRect(0, 0, 1.3, 1); ctx.restore();
      }
      ctx.fillStyle = ink(pal, 0.6, 0.4 * k); ctx.fillRect(0, 0, W, 1);
    },

    // every edge flares inward on each beat, like a camera flash that takes on the song's colour
    flare(ctx, W, H, a, t, pal, k, S) {
      S.f = Math.max((S.f || 0) * Math.exp(-(S.dt || 0.033) * 7), a.beat);
      const d = Math.min(W, H) * (0.07 + 0.2 * S.f), al = clamp01((0.16 + 0.75 * S.f) * k);
      const edge = (x0, y0, x1, y1, rx, ry, rw, rh, p) => {
        const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, ink(pal, p, al, 0.5)); g.addColorStop(0.3, ink(pal, p, al * 0.32)); g.addColorStop(1, ink(pal, p, 0));
        ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh);
      };
      edge(0, 0, 0, d, 0, 0, W, d, 0.3); edge(0, H, 0, H - d, 0, H - d, W, d, 0.8); edge(0, 0, d, 0, 0, 0, d, H, 0.55); edge(W, 0, W - d, 0, W - d, 0, d, H, 0.55);
      ctx.strokeStyle = ink(pal, 0.6, clamp01((0.55 + S.f * 0.45) * k), 0.6); ctx.lineWidth = 2; ctx.strokeRect(1, 1, W - 2, H - 2);
    },
    // the screen's corners breathe with the bass: a slow vignette of colour
    breathe(ctx, W, H, a, t, pal, k, S) {
      S.b = (S.b || 0) + ((a.bass || 0) - (S.b || 0)) * Math.min(1, (S.dt || 0.033) * 5);
      const R = Math.hypot(W, H) / 2, inner = R * (0.78 - 0.22 * S.b - 0.04 * Math.sin(t * 0.8));
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.max(0, inner), W / 2, H / 2, R);
      const c = (t * 0.04) % 1;
      g.addColorStop(0, ink(pal, c, 0)); g.addColorStop(0.6, ink(pal, (c + 0.3) % 1, clamp01((0.16 + 0.4 * S.b) * k))); g.addColorStop(1, ink(pal, (c + 0.6) % 1, clamp01((0.5 + 0.5 * S.b) * k), 0.45));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    },
    // two scanning beams race round the screen in opposite directions, leaving a fading trail
    laser(ctx, W, H, a, t, pal, k, S) {
      const dt = S.dt || 0.033; S.pos = ((S.pos || 0) + dt * (0.07 + a.level * 0.22 + a.beat * 0.2)) % 1;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      [1, -1].forEach((dir, n) => {
        const head = S.pos * dir + n * 0.5, N = 46, len = 0.22 + a.level * 0.2;
        for (let i = 0; i < N; i++) {
          const q0 = onEdge(W, H, 1, head - dir * (i / N) * len), q1 = onEdge(W, H, 1, head - dir * ((i + 1) / N) * len), f = 1 - i / N;
          ctx.strokeStyle = ink(pal, 0.3 + n * 0.5, clamp01(f * f * 0.95 * k), 0.4 + f * 0.5); ctx.lineWidth = 1 + f * 4;
          ctx.beginPath(); ctx.moveTo(q0.x, q0.y); ctx.lineTo(q1.x, q1.y); ctx.stroke();
        }
        const h = onEdge(W, H, 1, head), g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, 46);
        g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.18, ink(pal, 0.8, 0.6 * k)); g.addColorStop(1, ink(pal, 0.8, 0));
        ctx.fillStyle = g; ctx.fillRect(h.x - 46, h.y - 46, 92, 92);
      });
      ctx.strokeStyle = ink(pal, 0.5, 0.1 * k); ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
    },
    // spectrum bars stand on all four edges and point inward
    bars(ctx, W, H, a, t, pal, k, S) {
      const step = 6, mx = 70 * Math.min(1.4, k);
      const run = (len, vertical, flip, from, to) => {
        const n = Math.floor(len / step); ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const pos = i / n, m = Math.abs(pos - 0.5) * 2, l = 2 + bandF(a, from + (to - from) * m) * mx * edgeFade(i * step, len);
          const x = i * step + 2;
          if (vertical) ctx.rect(flip ? W - l : 0, x, l, 2); else ctx.rect(x, flip ? H - l : 0, 2, l);
        }
        ctx.fill();
      };
      ctx.fillStyle = ink(pal, 0.4, 0.9); run(W, false, true, 0.02, 0.5);
      ctx.fillStyle = ink(pal, 0.9, 0.8); run(W, false, false, 0.3, 0.9);
      ctx.fillStyle = ink(pal, 0.65, 0.85); run(H, true, false, 0.1, 0.7); run(H, true, true, 0.1, 0.7);
    },
    // the frame splits into three colour fringes that pull apart on the beat
    prism(ctx, W, H, a, t, pal, k, S) {
      S.p = Math.max((S.p || 0) * Math.exp(-(S.dt || 0.033) * 6), a.beat);
      const d = 1 + S.p * 9 + a.level * 3, al = clamp01((0.55 + S.p * 0.4) * k);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = 2;
      [['rgba(255,40,90,', -d], ['rgba(60,255,160,', 0], ['rgba(70,120,255,', d]].forEach(([c, o]) => { ctx.strokeStyle = c + al + ')'; ctx.strokeRect(2 + o, 2 + o * 0.6, W - 4 - o * 2, H - 4 - o * 1.2); });
      ctx.restore();
    },
    // sparks lift off the bottom edge and drift upward
    // Rim: a soft, thick band of light hugging every edge. Two colours flow around the screen; the band swells on the
    // bass and flashes on the beat. Its thickness follows the Thickness slider (S.thick).
    rim(ctx, W, H, a, t, pal, k, S) {
      const dt = S.dt || 0.033, th = S.thick || 1;
      S.b = Math.max((S.b || 0) * Math.exp(-dt * 4.5), a.beat || 0);
      S.ph = ((S.ph || 0) + dt * (0.03 + a.level * 0.12)) % 1;
      const depth = (38 + a.bass * 34 + S.b * 30) * th, al = clamp01((0.42 + a.level * 0.35 + S.b * 0.3) * k);
      const P = 2 * (W + H), seg = Math.max(64, Math.round(P / 16));
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let n = 0; n < seg; n++) {
        const u0 = n / seg, u1 = (n + 1) / seg, um = (u0 + u1) / 2;
        const p = 0.35 + 0.35 * Math.sin((um * 2 - S.ph) * Math.PI * 2), c = pal.rgb(p);
        const col = (alpha) => `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
        // walk the outline: top, right, bottom, left
        let d0 = u0 * P, d1 = u1 * P;
        const sides = [[0, W, 'top'], [W, W + H, 'right'], [W + H, 2 * W + H, 'bottom'], [2 * W + H, P, 'left']];
        for (const [s0, s1, side] of sides) {
          const a0 = Math.max(d0, s0), a1 = Math.min(d1, s1); if (a1 <= a0) continue;
          let g, x, y, w, h;
          // whole-pixel edges so neighbouring pieces meet exactly (an overlap would show as a bright seam)
          const r0 = Math.round(a0 - s0), r1 = Math.round(a1 - s0), len = r1 - r0; if (len <= 0) continue;
          if (side === 'top') { x = r0; w = len; y = 0; h = depth; g = ctx.createLinearGradient(0, 0, 0, depth); }
          else if (side === 'bottom') { x = W - r1; w = len; y = H - depth; h = depth; g = ctx.createLinearGradient(0, H, 0, H - depth); }
          else if (side === 'right') { y = r0; h = len; x = W - depth; w = depth; g = ctx.createLinearGradient(W, 0, W - depth, 0); }
          else { y = H - r1; h = len; x = 0; w = depth; g = ctx.createLinearGradient(0, 0, depth, 0); }
          g.addColorStop(0, col(al * 0.95)); g.addColorStop(0.18, col(al * 0.55)); g.addColorStop(0.55, col(al * 0.14)); g.addColorStop(1, col(0));
          ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
        }
      }
      // a crisp white-hot line right at the edge
      ctx.globalAlpha = clamp01((0.35 + S.b * 0.5) * k); ctx.strokeStyle = conic(ctx, W, H, pal, t * 0.15, 0.55); ctx.lineWidth = 1.5; ctx.strokeRect(0.75, 0.75, W - 1.5, H - 1.5);
      ctx.restore();
    },
    embers(ctx, W, H, a, t, pal, k, S) {
      const dt = S.dt || 0.033; S.ps = S.ps || []; S.carry = (S.carry || 0) + (14 + a.level * 130 + (a.beat > 0.9 ? 90 : 0)) * dt;
      let n = Math.floor(S.carry); S.carry -= n;
      for (; n > 0 && S.ps.length < 520; n--) S.ps.push({ x: Math.random() * W, y: H + 2, vy: -(40 + Math.random() * 120) * (0.6 + a.level), ph: Math.random() * 6.28, sz: 1 + Math.random() * 2.2, life: 1, c: Math.random() });
      for (let i = S.ps.length - 1; i >= 0; i--) {
        const p = S.ps[i]; p.y += p.vy * dt; p.x += Math.sin(t * 1.6 + p.ph) * 14 * dt; p.life -= dt * 0.34;
        if (p.life <= 0 || p.y < -10) { S.ps.splice(i, 1); continue; }
        const fade = clamp01(p.life) * clamp01(Math.min(1, (H - p.y) / 40 + 0.3));
        ctx.fillStyle = ink(pal, 0.3 + p.c * 0.6, clamp01(fade * k), 0.5); ctx.fillRect(p.x, p.y, p.sz, p.sz * 2.2);
        ctx.fillStyle = ink(pal, 0.6, clamp01(fade * 0.18 * k)); ctx.fillRect(p.x - 3, p.y - 3, p.sz + 6, p.sz * 2.2 + 6);
      }
      const g = ctx.createLinearGradient(0, H, 0, H - 90); g.addColorStop(0, ink(pal, 0.5, clamp01((0.18 + a.level * 0.4) * k))); g.addColorStop(1, ink(pal, 0.5, 0));
      ctx.fillStyle = g; ctx.fillRect(0, H - 90, W, 90);
    },
  };

  // Needle-thin bars rising from the taskbar edge. tb = { side, size } in CSS pixels.
  function taskbar(ctx, W, H, a, pal, tb) {
    if (!tb || !tb.side) return;
    const horizontal = tb.side === 'bottom' || tb.side === 'top', n = Math.floor((horizontal ? W : H) / 5);
    ctx.fillStyle = ink(pal, 0.55, 0.85); ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const v = a.bands[Math.min(a.bands.length - 1, Math.floor(Math.pow(i / n, 1.1) * 56))], len = 1.5 + v * tb.size * 0.9;
      if (tb.side === 'bottom') ctx.rect(i * 5, H - len, 2, len); else if (tb.side === 'top') ctx.rect(i * 5, 0, 2, len);
      else if (tb.side === 'left') ctx.rect(0, i * 5, len, 2); else ctx.rect(W - len, i * 5, len, 2);
    }
    ctx.fill();
  }

  const api = { STYLES, taskbar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SonaraGlow = api;
})(this);
