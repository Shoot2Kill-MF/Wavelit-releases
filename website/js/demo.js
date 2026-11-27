// A built-in 16-beat loop for the live demo. It is rendered once, then analysed with the app's own FFT, so the page
// moves exactly like the app does. "Play with sound" sends the same samples to the speakers.
(function (root) {
  'use strict';
  const SR = 44100, BPM = 118, BEAT = 60 / BPM, BEATS = 16, LEN = Math.round(BEATS * BEAT * SR);
  const hash = (n) => { let x = (n * 374761393 + 668265263) | 0; x = (x ^ (x >>> 13)) * 1274126177 | 0; return ((x ^ (x >>> 16)) >>> 0) / 4294967296 * 2 - 1; };
  const LEAD = [440, 523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 392, 440, 523.25, 587.33, 659.25, 587.33, 523.25, 440];
  const CHORDS = [[110, 220, 277.18, 329.63], [98, 196, 246.94, 293.66], [87.31, 174.61, 220, 261.63], [98, 196, 246.94, 329.63]];

  function render() {
    const out = new Float32Array(LEN);
    for (let n = 0; n < LEN; n++) {
      const t = n / SR, bt = t % BEAT, bi = Math.floor(t / BEAT), bar = Math.floor(bi / 4) % 4;
      let s = Math.sin(2 * Math.PI * (48 * bt + 90 * (1 - Math.exp(-bt * 28)) / 28)) * Math.exp(-bt * 9) * 0.75;        // kick
      if (bi % 2 === 1) s += hash(n) * Math.exp(-bt * 16) * 0.26;                                                           // snare
      const ht = t % (BEAT / 2); s += (hash(n * 3) - hash(n * 3 - 1)) * 0.5 * Math.exp(-ht * 55) * 0.11;                   // hats
      for (const f of CHORDS[bar]) s += Math.sin(2 * Math.PI * f * t) * 0.045 * (0.8 + 0.2 * Math.sin(t * 1.3));            // pad
      const step = Math.floor(t / (BEAT / 2)), nt = LEAD[step % LEAD.length];
      s += Math.sin(2 * Math.PI * nt * t) * 0.07 * Math.exp(-(t % (BEAT / 2)) * 5);                                       // lead
      out[n] = s * 0.75;
    }
    for (let i = 0; i < 2000; i++) { const g = i / 2000; out[i] *= g; out[LEN - 1 - i] *= g; }                          // seamless loop
    return out;
  }

  function create() {
    const samples = render(), fft = root.SonaraFFT.create({ size: 2048 }), win = new Float32Array(2048);
    const freq = new Uint8Array(1024), time = new Uint8Array(512);
    let ctx = null, src = null, startedAt = 0, t0 = performance.now();
    const position = () => (ctx && src ? (ctx.currentTime - startedAt) : (performance.now() - t0) / 1000) % (LEN / SR);
    return {
      // spectrum and waveform bytes for the current moment, like the app's audio frames
      frame() {
        const p = Math.floor(position() * SR);
        for (let i = 0; i < 2048; i++) win[i] = samples[(p - 2048 + i + LEN) % LEN];
        fft.spectrum(win, freq);
        for (let i = 0; i < 512; i++) time[i] = 128 + Math.max(-127, Math.min(127, Math.round(win[i * 4] * 127)));
        return { f: freq, t: time };
      },
      position,
      async sound(on) {
        if (!on) { const p = position(); if (src) { try { src.stop(); } catch (e) { /* already stopped */ } src = null; } t0 = performance.now() - p * 1000; return false; }
        ctx = ctx || new (root.AudioContext || root.webkitAudioContext)();
        await ctx.resume();
        const buf = ctx.createBuffer(1, LEN, SR); buf.copyToChannel(samples, 0);
        const p = position();
        src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
        const g = ctx.createGain(); g.gain.value = 0.55; src.connect(g).connect(ctx.destination);
        startedAt = ctx.currentTime - p; src.start(0, p);
        return true;
      },
    };
  }
  root.SonaraDemo = { create, LOOP_SECONDS: LEN / SR };
})(window);
