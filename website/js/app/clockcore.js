(function (root) {
  'use strict';
  const HOURS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
  const hw = (h) => HOURS[((h % 12) + 12) % 12];
  // 10:43 -> ['quarter to', 'eleven'];  10:00 -> ['ten', "o'clock"]
  function wordsTime(h, m) {
    if (m < 3) return [hw(h), "o'clock"];
    if (m >= 58) return [hw(h + 1), "o'clock"];
    const steps = [[3, 'five past', 0], [8, 'ten past', 0], [13, 'quarter past', 0], [18, 'twenty past', 0], [23, 'twenty-five past', 0],
      [28, 'half past', 0], [33, 'twenty-five to', 1], [38, 'twenty to', 1], [43, 'quarter to', 1], [48, 'ten to', 1], [53, 'five to', 1]];
    let pick = steps[0];
    for (const s of steps) if (m >= s[0]) pick = s;
    return [pick[1], hw(h + pick[2])];
  }
  function parts(d, h24, seconds) {
    const H = d.getHours(), h = h24 ? H : (H % 12 || 12);
    return { h: h24 ? String(h).padStart(2, '0') : String(h), m: String(d.getMinutes()).padStart(2, '0'),
      s: seconds ? String(d.getSeconds()).padStart(2, '0') : '', ampm: h24 ? '' : (H < 12 ? 'AM' : 'PM') };
  }
  function dateText(d, mode) {
    if (mode === 'off') return '';
    const o = mode === 'long' ? { weekday: 'long', month: 'long', day: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric' };
    return d.toLocaleDateString(undefined, o);
  }
  const FONTS = {
    segoe: "'Segoe UI Variable Display','Segoe UI',system-ui,sans-serif", bahnschrift: "Bahnschrift,'Segoe UI',sans-serif",
    consolas: "Consolas,'Cascadia Mono',monospace", georgia: "Georgia,'Times New Roman',serif", trebuchet: "'Trebuchet MS','Segoe UI',sans-serif",
  };
  const api = { wordsTime, parts, dateText, FONTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SonaraClock = api;
})(this);
