(function (root) {
  'use strict';

  // "[01:23.45] text" (also several stamps per line) -> [{t, text}] sorted by time.
  // Enhanced LRC word tags ("[00:12.00] <00:12.00> I <00:12.40> got <00:12.90> my") become words: [{w, t}].
  const TAG = /<(\d+):(\d+(?:\.\d+)?)>/g;
  function parseWords(body) {
    if (!/<\d+:\d+(?:\.\d+)?>/.test(body)) return null;
    const out = []; let m, at = null, last = 0;
    const take = (chunk) => { for (const w of chunk.split(/\s+/).filter(Boolean)) { out.push({ w, t: at }); at = null; } };
    TAG.lastIndex = 0;
    while ((m = TAG.exec(body))) { take(body.slice(last, m.index)); at = Number(m[1]) * 60 + Number(m[2]); last = TAG.lastIndex; }
    take(body.slice(last));
    // a word without its own stamp shares the one before it
    for (let i = 0; i < out.length; i++) if (out[i].t == null) out[i].t = i ? out[i - 1].t : null;
    return out.length && out.some((x) => x.t != null) ? out.map((x, i) => ({ w: x.w, t: x.t == null ? out.find((y) => y.t != null).t : x.t })) : null;
  }
  function parseLRC(text) {
    const out = [];
    for (const raw of String(text || '').split(/\r?\n/)) {
      const re = /\[(\d+):(\d+(?:\.\d+)?)\]/g;
      const stamps = [];
      let m, end = 0;
      while ((m = re.exec(raw))) { stamps.push(Number(m[1]) * 60 + Number(m[2])); end = re.lastIndex; }
      if (!stamps.length) continue;
      const body = raw.slice(end), words = parseWords(body);
      const line = body.replace(/<\d+:\d+(?:\.\d+)?>/g, ' ').replace(/\s+/g, ' ').trim();
      for (const t of stamps) out.push(words && stamps.length === 1 ? { t, text: line, words } : { t, text: line });
    }
    return out.sort((a, b) => a.t - b.t);
  }

  // Rough syllable count: vowel groups, minus a silent final "e". Good enough to share out singing time.
  function syllables(w) {
    const s = String(w).toLowerCase().replace(/[^a-z\u00c0-\u024f]/g, '');
    if (!s) return 1;
    if (s.length <= 3) return 1;
    const groups = (s.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy\u00e0-\u00ff]{1,2}/g) || []).length;
    return Math.max(1, Math.min(6, groups));
  }
  // When each word of line i starts and ends, in seconds: [{w, t0, t1, real}].
  // Real per-word stamps win. Otherwise time is shared by syllables, and a line that is followed by a long gap
  // (an instrumental break) is not stretched to fill it: about 0.42 s a syllable at most.
  function wordTimes(lines, i) {
    const ln = lines && lines[i];
    if (!ln) return [];
    if (ln._wt) return ln._wt;
    const next = lines[i + 1], gap = Math.max(0.6, Math.min(12, (next ? next.t : ln.t + 4) - ln.t));
    let out;
    if (ln.words && ln.words.length) {
      // words that share a stamp split the time up to the next stamp by syllables
      const W = ln.words, n = W.length; out = [];
      for (let a = 0; a < n;) {
        let b = a; while (b + 1 < n && W[b + 1].t === W[a].t) b++;
        const end = b + 1 < n ? W[b + 1].t : Math.min(ln.t + gap, W[a].t + W.slice(a, b + 1).reduce((s2, x) => s2 + syllables(x.w), 0) * 0.42 + 0.2);
        const wts = W.slice(a, b + 1).map((x) => syllables(x.w)), tot = wts.reduce((x, y) => x + y, 0), len = Math.max(0.08 * (b - a + 1), end - W[a].t);
        let acc = 0;
        for (let k = a; k <= b; k++) { const t0 = W[a].t + (acc / tot) * len; acc += wts[k - a]; out.push({ w: W[k].w, t0, t1: W[a].t + (acc / tot) * len, real: true }); }
        a = b + 1;
      }
    } else {
      const ws = String(ln.text || '').split(/\s+/).filter(Boolean);
      const wt = ws.map((w) => syllables(w) + (/[,.;:!?]$/.test(w) ? 0.6 : 0.25));
      const total = wt.reduce((a, b) => a + b, 0) || 1;
      const span = Math.min(gap * 0.92, total * 0.42 + 0.3);
      let acc = 0;
      out = ws.map((w, k) => { const t0 = ln.t + (acc / total) * span; acc += wt[k]; return { w, t0, t1: ln.t + (acc / total) * span, real: false }; });
    }
    Object.defineProperty(ln, '_wt', { value: out, enumerable: false });
    return out;
  }
  // Index of the word being sung at pos (-1 before the first word; the last word once the line is done).
  function wordAt(wt, pos) {
    let k = -1;
    for (let j = 0; j < wt.length; j++) if (pos >= wt[j].t0) k = j;
    return k;
  }
  // How the line is timed: 'word' when it carries real per-word stamps, otherwise 'line'.
  const timing = (lines) => (lines && lines.some((l) => l.words && l.words.length) ? 'word' : 'line');

  // Index of the last line whose time is <= pos, or -1 before the first line.
  function findLine(lines, pos) {
    let lo = 0, hi = lines.length - 1, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lines[mid].t <= pos) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  }

  // Strips "(feat. X)", "- 2011 Remaster" and similar so lookups match more often.
  function cleanTitle(t) {
    return String(t || '')
      .replace(/\s*[(\[][^)\]]*\b(feat|ft|with|remaster(?:ed)?|version|live|mono|stereo|deluxe|edit|radio|bonus|explicit)\b[^)\]]*[)\]]/ig, '')
      .replace(/\s+-\s+.*\b(remaster(?:ed)?|version|live|mono|stereo|edit|radio|single)\b.*$/i, '')
      .replace(/\s{2,}/g, ' ').trim();
  }
  const primaryArtist = (a) => String(a || '').split(/\s*(?:,|&|;|\bfeat\.?|\bft\.?|\bx\b|\bwith\b)\s*/i)[0].trim();

  // 83.456 -> "01:23.46" (rounds in whole centiseconds so it never prints 60.00)
  function formatTime(sec) {
    const cs = Math.max(0, Math.round(sec * 100)), m = Math.floor(cs / 6000), s = (cs % 6000) / 100;
    return String(m).padStart(2, '0') + ':' + s.toFixed(2).padStart(5, '0');
  }
  const formatLRC = (lines) => lines.map((l) => `[${formatTime(l.t)}] ${l.text}`).join('\n');
  const shiftLRC = (text, delta) => String(text).replace(/\[(\d+):(\d+(?:\.\d+)?)\]/g, (m, mm, ss) => `[${formatTime(Number(mm) * 60 + Number(ss) + delta)}]`);
  // Puts timestamp t on the line containing the caret and moves the caret to the next line (tap-to-sync).
  function stampLine(text, caret, t) {
    const ls = caret > 0 ? text.lastIndexOf('\n', caret - 1) + 1 : 0;
    let le = text.indexOf('\n', caret); if (le < 0) le = text.length;
    const body = text.slice(ls, le).replace(/^(?:\s*\[\d+:\d+(?:\.\d+)?\])+\s*/, '');
    const line = `[${formatTime(t)}] ${body}`, out = text.slice(0, ls) + line + text.slice(le);
    return le >= text.length ? { text: out + '\n', caret: out.length + 1 } : { text: out, caret: ls + line.length + 1 };
  }

  const api = { syllables, wordTimes, wordAt, timing, formatTime, formatLRC, shiftLRC, stampLine, parseLRC, findLine, cleanTitle, primaryArtist };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SonaraLyricCore = api;
})(this);
