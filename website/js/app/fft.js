(function (module) { 'use strict';
// Radix-2 FFT shaped to behave like Chromium's AnalyserNode (Blackman window, 1/N scaling, dB window,
// time smoothing), so the rest of the app cannot tell the native helper from the browser tap.
function create({ size = 2048, minDb = -85, maxDb = -15, smoothing = 0.4 } = {}) {
  const N = size, bits = Math.log2(N) | 0, half = N >> 1;
  const rev = new Uint16Array(N), cs = new Float32Array(half), sn = new Float32Array(half), win = new Float32Array(N);
  for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
  for (let k = 0; k < half; k++) { cs[k] = Math.cos(-2 * Math.PI * k / N); sn[k] = Math.sin(-2 * Math.PI * k / N); }
  const a = 0.16;
  for (let i = 0; i < N; i++) win[i] = (1 - a) / 2 - 0.5 * Math.cos(2 * Math.PI * i / N) + (a / 2) * Math.cos(4 * Math.PI * i / N);
  const re = new Float32Array(N), im = new Float32Array(N), smooth = new Float32Array(half);

  // samples: Float32Array(N). out: Uint8Array(N/2), 0..255 like getByteFrequencyData.
  function spectrum(samples, out) {
    for (let i = 0; i < N; i++) { re[rev[i]] = samples[i] * win[i]; im[rev[i]] = 0; }
    for (let len = 2; len <= N; len <<= 1) {
      const h = len >> 1, step = N / len;
      for (let i = 0; i < N; i += len) {
        for (let j = 0, k = 0; j < h; j++, k += step) {
          const p = i + j, q = p + h;
          const tr = re[q] * cs[k] - im[q] * sn[k], ti = re[q] * sn[k] + im[q] * cs[k];
          re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
        }
      }
    }
    for (let k = 0; k < half; k++) {
      const mag = Math.hypot(re[k], im[k]) / N;
      smooth[k] = smoothing * smooth[k] + (1 - smoothing) * mag;
      const v = ((20 * Math.log10(smooth[k] + 1e-12)) - minDb) / (maxDb - minDb) * 255;
      out[k] = v <= 0 ? 0 : v >= 255 ? 255 : (v + 0.5) | 0;
    }
    return out;
  }
  const reset = () => smooth.fill(0);
  return { size: N, bins: half, spectrum, reset };
}
module.exports = { create };

})(window.__fftModule = { exports: {} }); window.SonaraFFT = window.__fftModule.exports;
