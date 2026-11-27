// Prepares this folder for deployment: copies the app's own renderer files (so the live demo is the real thing)
// and the licence server into it. Run after changing either:  node website/build.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(__dirname, 'js', 'app'), api = path.join(__dirname, 'api');
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(path.join(api, '_lib'), { recursive: true });
for (const f of ['analysis.js', 'motion.js', 'viz.js', 'layouts.js', 'glowstyles.js', 'lyricscore.js', 'wordicons.js', 'lyricstyles.js', 'lyricstyles.css', 'clockcore.js']) fs.copyFileSync(path.join(root, 'renderer', f), path.join(out, f));
// the FFT is a CommonJS module in the app; the page needs a global
const fft = fs.readFileSync(path.join(root, 'lib', 'fft.js'), 'utf8').replace("'use strict';", "(function (module) { 'use strict';") + '\n})(window.__fftModule = { exports: {} }); window.SonaraFFT = window.__fftModule.exports;\n';
fs.writeFileSync(path.join(out, 'fft.js'), fft);
fs.copyFileSync(path.join(root, 'server', 'lib', 'core.js'), path.join(api, '_lib', 'core.js'));
fs.copyFileSync(path.join(root, 'server', 'lib', 'price.js'), path.join(api, '_lib', 'price.js'));
for (const a of ['activate', 'refresh', 'deactivate', 'health']) fs.writeFileSync(path.join(api, a + '.js'), `module.exports = require('./_lib/core').vercel('${a}');\n`);
fs.writeFileSync(path.join(api, 'price.js'), "module.exports = require('./_lib/price').vercel();\n");
console.log('website ready:', fs.readdirSync(out).join(', '));
