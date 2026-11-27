(function (root) {
  'use strict';
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

  // Turns raw FFT bytes into log-spaced, auto-gained, smoothed bands plus level, bass and beat pulses.
  class Analyzer {
    constructor(o = {}) {
      this.n = o.bands || 64;
      this.sr = o.sampleRate || 48000;
      this.fft = o.fftSize || 2048;
      this.bands = new Float32Array(this.n);
      this.raw = new Float32Array(this.n);
      this.wave = new Float32Array(128);
      this.sens = 1; this.smooth = 0.5;                 // user settings: how strongly, and how smoothly, bands move
      this.level = 0; this.bass = 0; this.beat = 0;
      this.peak = 0.4; this.bassAvg = 0; this.cool = 0; this.silentFor = 0;
      const fmin = 40, fmax = Math.min(16000, this.sr / 2 - 1), binHz = this.sr / this.fft;
      this.edges = [];
      for (let i = 0; i <= this.n; i++) this.edges.push((fmin * Math.pow(fmax / fmin, i / this.n)) / binHz);
    }

    update(freq, time, dt) {
      dt = clamp(dt, 0.001, 0.1);
      const nb = freq.length;
      let frameMax = 0, sum = 0;
      for (let i = 0; i < this.n; i++) {
        const lo = this.edges[i], hi = this.edges[i + 1];
        let a = Math.floor(lo), b = Math.max(a, Math.ceil(hi) - 1);
        if (b >= nb) b = nb - 1;
        if (a > b) a = b;
        let m = 0;
        for (let k = a; k <= b; k++) if (freq[k] > m) m = freq[k];
        if (b - a < 1 && a + 1 < nb) { const fr = lo - a; m = freq[a] * (1 - fr) + freq[a + 1] * fr; }
        const v = m / 255;
        this.raw[i] = v; sum += v;
        if (v > frameMax) frameMax = v;
      }
      this.silentFor = frameMax < 0.02 ? this.silentFor + dt : 0;
      this.peak = Math.max(0.3, frameMax, this.peak * Math.exp(-dt * 0.35));
      const gain = this.sens / this.peak, up = 1 - Math.exp(-dt * (45 - 26 * this.smooth)), down = 1 - Math.exp(-dt * (12 - 10 * this.smooth));
      for (let i = 0; i < this.n; i++) {
        let t = Math.pow(clamp(this.raw[i] * gain), 1.6) * (0.85 + 0.35 * (i / this.n));
        t = clamp(t);
        this.bands[i] += (t - this.bands[i]) * (t > this.bands[i] ? up : down);
      }
      this.level += (clamp((sum / this.n) * gain * 1.4) - this.level) * (1 - Math.exp(-dt * 12));

      let bass = 0;
      for (let i = 0; i < 6; i++) bass += this.bands[i];
      // slow "mood": how bright the sound is (centre of the spectrum) and how hard it is driving. Drifts over seconds, not beats.
      let wsum = 0, bsum = 0;
      for (let i = 0; i < this.n; i++) { wsum += i * this.bands[i]; bsum += this.bands[i]; }
      const cent = bsum > 0.02 ? wsum / bsum / this.n : (this.tone == null ? 0.3 : this.tone);
      const k = 1 - Math.exp(-dt * 0.35);
      this.tone = (this.tone == null ? cent : this.tone + (cent - this.tone) * k);
      this.drive = (this.drive == null ? this.level : this.drive + (this.level - this.drive) * k);
      this.bass = bass / 6;
      this.bassAvg += (this.bass - this.bassAvg) * (1 - Math.exp(-dt * 1.5));
      this.cool -= dt;
      if (this.bass > this.bassAvg * 1.22 + 0.06 && this.cool <= 0 && this.silentFor < 0.5) { this.beat = 1; this.cool = 0.2; }
      this.beat *= Math.exp(-dt * 5.5);

      if (time) {
        const n = this.wave.length, step = time.length / n, raw = this._wraw || (this._wraw = new Float32Array(n));
        let mx = 0;
        for (let i = 0; i < n; i++) { raw[i] = (time[Math.floor(i * step)] - 128) / 128; const m = Math.abs(raw[i]); if (m > mx) mx = m; }
        // auto-gain so quiet and loud songs both fill the waveform shapes
        this.wavePeak = Math.max(mx, (this.wavePeak || 0) * Math.exp(-dt * 3.2));
        const g = this.silentFor > 0.3 ? 1 : 0.95 / Math.max(0.1, this.wavePeak);
        for (let i = 0; i < n; i++) this.wave[i] += (clamp(raw[i] * g, -1, 1) - this.wave[i]) * 0.6;
      }
      return this;
    }

    // Gentle breathing motion for when no audio is available.
    idle(t, dt) {
      for (let i = 0; i < this.n; i++) {
        const target = 0.05 + 0.035 * Math.sin(t * 1.4 + i * 0.35);
        this.bands[i] += (target - this.bands[i]) * (1 - Math.exp(-dt * 4));
      }
      this.level = 0.05; this.beat *= Math.exp(-dt * 5.5);
      for (let i = 0; i < this.wave.length; i++) this.wave[i] = Math.sin(t * 1.2 + i * 0.22) * 0.06;
      return this;
    }
  }

  const api = { Analyzer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SonaraAnalysis = api;
})(this);
