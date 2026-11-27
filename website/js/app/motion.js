(function (root) {
  'use strict';
  // One motion system for every window, so everything moves with the same feel.
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const EASE = {
    linear: (t) => t,
    out: (t) => 1 - Math.pow(1 - t, 3),                                   // cubic out: the default
    inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    expo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),                 // fast start, long settle: text and covers
    back: (t) => { const c = 1.4; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  };
  // Durations (ms) and CSS curves, shared with the stylesheets through custom properties.
  const DUR = { fast: 160, base: 280, slow: 520, track: 650, palette: 650, swap: 520, intro: 1300, ignite: 1150, fade: 450 };
  const CURVE = { out: 'cubic-bezier(.22,1,.36,1)', inOut: 'cubic-bezier(.65,0,.35,1)', spring: 'cubic-bezier(.34,1.56,.64,1)' };

  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduced = () => !!(mq && mq.matches);

  // A critically-damped spring: smooth, never overshoots unless you ask it to (zeta < 1).
  function spring(state, target, dt, freq = 9, zeta = 0.8) {
    if (reduced()) { state.x = target; state.v = 0; return state.x; }
    const w = 2 * Math.PI * freq, steps = Math.max(1, Math.ceil(dt / 0.008)), h = dt / steps;
    for (let i = 0; i < steps; i++) { const a = -w * w * (state.x - target) - 2 * zeta * w * state.v; state.v += a * h; state.x += state.v * h; }
    return state.x;
  }

  // progress(t0, dur) -> 0..1 with easing; instant when motion is reduced.
  const progress = (t0, dur, ease = EASE.out, now = performance.now()) => (reduced() ? 1 : ease(clamp01((now - t0) / dur)));

  // ---------- colour ----------
  const hexToRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgbToHex = (c) => '#' + c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
  const mixHex = (a, b, t) => { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(A.map((v, i) => v + (B[i] - v) * t)); };

  // Glides from one palette to the next instead of snapping when the cover or theme changes.
  // make: the makePalette function from viz.js.
  function paletteMixer(make, dur = DUR.palette) {
    let from = null, to = null, t0 = 0, cache = null, cacheKey = '';
    return {
      get(target, now = performance.now()) {
        if (!target) return target;
        if (!to) { to = target; return target; }
        // compare by colours, not identity: some palettes are rebuilt on every call
        if (target !== to && target.hex.join() !== to.hex.join()) { from = this.current(now) || to; to = target; t0 = now; cacheKey = ''; }
        else if (target !== to) to = target;
        const p = from ? progress(t0, dur, EASE.inOut, now) : 1;
        if (p >= 1) { from = null; return to; }
        const key = Math.round(p * 40);                          // 40 steps is smooth to the eye and cheap
        if (key !== cacheKey || !cache) { cacheKey = key; const q = key / 40; cache = make(to.hex.map((h, i) => mixHex(from.hex[Math.min(i, from.hex.length - 1)], h, q))); }
        return cache;
      },
      current() { return cache && from ? cache : to; },
    };
  }

  // Swaps the text of an element with a short slide-and-fade; returns immediately.
  function swapText(el, text, delay = 0) {
    if (!el || el.textContent === text) return;
    if (reduced() || !el.animate || !el.isConnected || !el.textContent) { el.textContent = text; return; }
    const out = el.animate([{ opacity: 1, transform: 'none', filter: 'none' }, { opacity: 0, transform: 'translateY(-6px)', filter: 'blur(3px)' }],
      { duration: 180, easing: CURVE.inOut, delay, fill: 'forwards' });
    out.onfinish = () => {
      el.textContent = text;
      el.animate([{ opacity: 0, transform: 'translateY(9px)', filter: 'blur(4px)' }, { opacity: 1, transform: 'none', filter: 'none' }],
        { duration: 460, easing: CURVE.out, fill: 'forwards' });
      out.cancel();
    };
  }

  const api = { EASE, DUR, CURVE, reduced, spring, progress, paletteMixer, mixHex, swapText, clamp01 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SonaraMotion = api;
})(this);
