(function (root) {
  'use strict';
  // Each style: factory(doc, host) -> { line(lines, i, pos), frame?(lines, i, pos) }.
  // line() runs when the current line changes; frame() runs every tick (only Karaoke needs it).
  const el = (doc, cls, text) => { const e = doc.createElement('div'); e.className = cls; if (text != null) e.textContent = text; return e; };
  const words = (s) => s.split(/\s+/).filter(Boolean);
  const sizeClass = (s) => (s.length > 46 ? 'xl-long' : s.length > 30 ? 'long' : '');
  const txt = (L, k) => (L[k] ? L[k].text : '');
  const shown = (L, k) => txt(L, k) || (L[k] ? '\u266A' : '');       // gaps show a note
  // the timing core and the word icons, in the browser or under Node
  const Core = () => root.SonaraLyricCore || (typeof require === 'function' ? require('./lyricscore') : null);
  const Icons = () => root.SonaraWordIcons || (typeof require === 'function' ? require('./wordicons') : null);
  const wordsOf = (L, i) => { const c = Core(); return c ? c.wordTimes(L, i) : words(txt(L, i)).map((w) => ({ w, t0: L[i].t, t1: L[i].t })); };
  const wordIdx = (wt, pos) => { const c = Core(); return c ? c.wordAt(wt, pos) : wt.length - 1; };
  const icon = (doc, w, cls) => { const I = Icons(); return I ? I.svgFor(doc, w, cls) : null; };
  // shrinks a block until it fits its host (the widget can be any size, the dashboard tiles are tiny)
  const fit = (host, box) => {
    box.style.transform = '';
    const bw = box.scrollWidth, bh = box.scrollHeight, hw = host.clientWidth - 8, hh = host.clientHeight - 6;
    const k = Math.min(1, hw > 0 && bw > 0 ? hw / bw : 1, hh > 0 && bh > 0 ? hh / bh : 1);
    if (k < 1) box.style.transform = `scale(${k.toFixed(3)})`;
  };
  const hash = (str) => { let x = 2166136261; for (let k = 0; k < str.length; k++) { x ^= str.charCodeAt(k); x = Math.imul(x, 16777619); } return x >>> 0; };
  const lineDur = (L, i) => { const n = L[i + 1]; return Math.max(1, Math.min(8, (n ? n.t : L[i].t + 4) - L[i].t)); };

  const STYLES = {
    // ---- the styles ----
    focus(doc, host) {
      return { line(L, i) {
        host.textContent = '';
        [[i - 1, 'dim'], [i, 'cur'], [i + 1, 'dim']].forEach(([k, c]) => {
          const t = c === 'cur' ? shown(L, k) : txt(L, k);
          if (t) host.appendChild(el(doc, `line ${c} ${c === 'cur' ? sizeClass(t) + ' enter' : ''}`, t));
        });
      } };
    },
    fade(doc, host) {
      let cur = null;
      return { line(L, i) {
        const old = cur; cur = null;
        if (old) { old.classList.add('out'); setTimeout(() => old.remove(), 500); }
        const t = shown(L, i);
        if (t) { cur = el(doc, `line cur fadein ${sizeClass(t)}`, t); host.appendChild(cur); }
      } };
    },
    // (which styles are free and which are Pro is decided in lib/catalog.js, not here)
    stack(doc, host) {
      return { line(L, i) {
        host.textContent = '';
        for (let k = Math.max(0, i - 3); k <= i; k++) {
          const t = shown(L, k), d = i - k;
          if (t) host.appendChild(el(doc, `line ${d === 0 ? 'cur enter ' + sizeClass(t) : 'o' + d}`, t));
        }
      } };
    },
    rise(doc, host) {
      let cur = null;
      return { line(L, i) {
        const old = cur; cur = null;
        if (old) { old.classList.add('rise-out'); setTimeout(() => old.remove(), 600); }
        const t = shown(L, i);
        if (t) { cur = el(doc, `line cur rise-in ${sizeClass(t)}`, t); host.appendChild(cur); }
      } };
    },
    pop(doc, host) {
      return { line(L, i) {
        host.textContent = '';
        const t = shown(L, i); if (!t) return;
        const row = el(doc, `line cur ${sizeClass(t)}`);
        const ws = words(t), step = Math.min(0.14, (lineDur(L, i) * 0.55) / Math.max(1, ws.length));
        ws.forEach((w, n) => { const s = el(doc, 'w', w); s.style.animationDelay = (n * step).toFixed(2) + 's'; row.appendChild(s); });
        host.appendChild(row);
        if (txt(L, i + 1)) host.appendChild(el(doc, 'line dim', txt(L, i + 1)));
      } };
    },
    karaoke(doc, host) {
      // Each word gets time in proportion to its length; the fill moves through a word, then on to the next,
      // with a soft edge instead of a hard cut.
      let fill = null, k = null, start = 0, dur = 1, plan = null;
      const measure = (text) => {
        const ws = text.split(/(\s+)/), win = doc.defaultView;
        let ctx = null;
        try { ctx = win && win.CanvasRenderingContext2D ? doc.createElement('canvas').getContext('2d') : null; if (ctx && win && win.getComputedStyle) ctx.font = win.getComputedStyle(k).font; } catch (e) { ctx = null; }
        const width = (str) => (ctx && ctx.measureText ? ctx.measureText(str).width : str.length);
        const total = Math.max(1, width(text)); let acc = '', weightSum = 0; const out = [];
        for (const w of ws) { const x0 = width(acc) / total; acc += w; if (!w.trim()) continue; const wt = w.length + 2; out.push({ x0, x1: width(acc) / total, wt }); weightSum += wt; }
        let tt = 0; for (const o of out) { o.t0 = tt / weightSum; tt += o.wt; o.t1 = tt / weightSum; }
        return out;
      };
      return {
        line(L, i) {
          host.textContent = ''; fill = null; plan = null;
          const t = shown(L, i); if (!t) return;
          k = el(doc, `k ${t.length > 40 ? 'k-s' : t.length > 28 ? 'k-m' : ''} enter`);
          k.appendChild(el(doc, 'base', t)); fill = el(doc, 'fill', t); k.appendChild(fill);
          host.appendChild(k);
          if (txt(L, i + 1)) host.appendChild(el(doc, 'line dim', txt(L, i + 1)));
          start = L[i].t; dur = lineDur(L, i);
        },
        frame(L, i, pos) {
          if (!fill) return;
          if (!plan) {
            plan = measure(fill.textContent);
            const wt = wordsOf(L, i);                       // real or syllable-based word times when they line up with the words
            plan.forEach((w, n) => { if (wt.length === plan.length) { w.a = wt[n].t0; w.b = wt[n].t1; } else { w.a = start + w.t0 * dur * 0.9; w.b = start + w.t1 * dur * 0.9; } });
          }
          if (!plan.length) return;
          let x = 0;
          for (const w of plan) { if (pos >= w.b) x = w.x1; else if (pos > w.a) { const q = (pos - w.a) / Math.max(0.05, w.b - w.a); x = w.x0 + (w.x1 - w.x0) * (1 - Math.pow(1 - q, 2)); break; } else break; }
          if (pos >= plan[plan.length - 1].b) x = 1.05;
          const pc = (x * 100).toFixed(2);
          const m = `linear-gradient(90deg, #000 calc(${pc}% - 6px), transparent calc(${pc}% + 6px))`;
          fill.style.webkitMaskImage = m; fill.style.maskImage = m;
        },
      };
    },
    scatter(doc, host) {
      return { line(L, i) {
        host.textContent = '';
        const t = shown(L, i); if (!t) return;
        const row = el(doc, `line cur ${sizeClass(t)}`);
        words(t).forEach((w, n) => {
          const s = el(doc, 'sw', w);
          s.style.setProperty('--dx', (Math.random() * 160 - 80).toFixed(0) + 'px');
          s.style.setProperty('--dy', (Math.random() * 90 - 45).toFixed(0) + 'px');
          s.style.setProperty('--r', (Math.random() * 50 - 25).toFixed(0) + 'deg');
          s.style.animationDelay = (n * 0.05).toFixed(2) + 's';
          row.appendChild(s);
        });
        host.appendChild(row);
      } };
    },
    // ---- extras ----
    typewriter(doc, host) {
      let on = null, off = null, full = '', start = 0, dur = 1;
      return {
        line(L, i) {
          host.textContent = ''; on = off = null;
          const t = shown(L, i); if (!t) return;
          full = t; start = L[i].t; dur = lineDur(L, i);
          const row = el(doc, `line cur ${sizeClass(t)}`);
          on = doc.createElement('span'); on.className = 'tw-on'; off = doc.createElement('span'); off.className = 'tw-off'; off.textContent = t;
          row.appendChild(on); row.appendChild(off); host.appendChild(row);
        },
        frame(L, i, pos) {
          if (!on) return;
          const n = Math.max(0, Math.min(full.length, Math.ceil(((pos - start) / (dur * 0.55)) * full.length)));
          on.textContent = full.slice(0, n); off.textContent = full.slice(n);
        },
      };
    },
    wave(doc, host) {
      return { line(L, i) {
        host.textContent = '';
        const t = shown(L, i); if (!t) return;
        const row = el(doc, `line cur ${sizeClass(t)}`); let n = 0;
        words(t).forEach((w) => {
          const wd = doc.createElement('span'); wd.className = 'wd';
          [...w].forEach((ch) => { const c = doc.createElement('span'); c.className = 'ch'; c.textContent = ch; c.style.animationDelay = (n++ * 0.05).toFixed(2) + 's'; wd.appendChild(c); });
          row.appendChild(wd); row.appendChild(doc.createTextNode(' '));
        });
        host.appendChild(row);
      } };
    },
    glitch(doc, host) {
      return { line(L, i) {
        host.textContent = '';
        const t = shown(L, i); if (!t) return;
        const row = el(doc, `line cur glitch ${sizeClass(t)}`, t); row.setAttribute('data-text', t); host.appendChild(row);
      } };
    },
    neon(doc, host) {
      return { line(L, i) {
        host.textContent = '';
        const t = shown(L, i); if (t) host.appendChild(el(doc, `line cur neon ${sizeClass(t)}`, t));
      } };
    },
    slide(doc, host) {
      return { line(L, i) {
        host.textContent = '';
        const t = shown(L, i); if (!t) return;
        const row = el(doc, `line cur ${sizeClass(t)}`);
        words(t).forEach((w, n) => {
          const s = el(doc, 'sl', w); s.style.setProperty('--dx', (n % 2 ? 70 : -70) + 'px'); s.style.animationDelay = (n * 0.07).toFixed(2) + 's'; row.appendChild(s);
        });
        host.appendChild(row);
      } };
    },
    // Apple-Music-style: the whole song in a column that glides up; the current line is bright, the rest recede.
    scroll(doc, host) {
      let col = null, lines = null, els = [];
      const build = (L) => {
        host.textContent = ''; lines = L; els = [];
        col = el(doc, 'scol'); host.appendChild(col);
        L.forEach((ln) => { const e = el(doc, 'sline', ln.text || '\u266A'); col.appendChild(e); els.push(e); });
      };
      return { line(L, i) {
        if (L !== lines) build(L);
        els.forEach((e, k) => { const d = Math.abs(k - i); e.className = 'sline' + (k === i ? ' now' : d === 1 ? ' d1' : d === 2 ? ' d2' : ' d3'); });
        const cur = els[Math.max(0, i)];
        const y = cur ? cur.offsetTop + cur.offsetHeight / 2 : 0;
        col.style.transform = `translateY(${(host.clientHeight / 2 - y).toFixed(1)}px)`;
      } };
    },
    // a lens finding focus: each line arrives blurred and wide-spaced, the old one dissolves
    lens(doc, host) {
      let cur = null;
      return { line(L, i) {
        const old = cur; cur = null;
        if (old) { old.classList.add('lens-out'); setTimeout(() => old.remove(), 600); }
        const t = shown(L, i);
        if (t) { cur = el(doc, `line cur lens-in ${sizeClass(t)}`, t); host.appendChild(cur); }
      } };
    },
    // letters drop into place one after another
    cascade(doc, host) {
      return { line(L, i) {
        host.textContent = '';
        const t = shown(L, i); if (!t) return;
        const row = el(doc, `line cur ${sizeClass(t)}`), step = Math.min(0.028, 0.7 / Math.max(1, t.length)); let n = 0;
        words(t).forEach((w) => {
          const wd = doc.createElement('span'); wd.className = 'wd';
          [...w].forEach((ch) => { const c = doc.createElement('span'); c.className = 'cc'; c.textContent = ch; c.style.animationDelay = (n++ * step).toFixed(3) + 's'; wd.appendChild(c); });
          row.appendChild(wd); row.appendChild(doc.createTextNode(' ')); n++;
        });
        host.appendChild(row);
      } };
    },

    // ---- word by word ----
    // Big words stacked across a few tilted rows. A block of colour slides under the word being sung; words that
    // have an icon get it beside them.
    kinetic(doc, host, opts) {
      let box = null, els = [], wt = [], cur = -2, blk = null;
      return {
        line(L, i) {
          host.textContent = ''; els = []; cur = -2; blk = null; box = null;
          const t = txt(L, i);
          if (!t) { if (L[i]) host.appendChild(el(doc, 'kin-gap', '\u266A')); return; }
          wt = wordsOf(L, i);
          const chars = t.length, rows = Math.max(1, Math.min(3, Math.ceil(chars / 12))), budget = Math.ceil(chars / rows);
          box = el(doc, 'kin enter'); host.appendChild(box);
          let row = null, used = 0, r = 0;
          wt.forEach((x, n) => {
            if (!row || (used > 0 && used + x.w.length > budget && r < rows)) { row = el(doc, 'krow'); row.style.setProperty('--rot', ([-2.5, 1.8, -1.2][r % 3]) + 'deg'); box.appendChild(row); used = 0; r++; }
            const wEl = el(doc, 'kw'); wEl.appendChild(el(doc, 'kt', x.w));
            const ic = opts && opts.icons !== false ? icon(doc, x.w, 'kic') : null; if (ic) wEl.appendChild(ic);
            wEl.style.animationDelay = (n * 0.035).toFixed(3) + 's';
            row.appendChild(wEl); els.push(wEl); used += x.w.length + 1;
          });
          // each row is sized to its length, so short rows read big
          [...box.children].forEach((rw) => { const len = rw.textContent.length; rw.style.setProperty('--fs', Math.max(26, Math.min(74, 440 / Math.max(4, len))).toFixed(1)); });
          blk = el(doc, 'kblk');
          fit(host, box);
        },
        frame(L, i, pos) {
          if (!box) return;
          const k = wordIdx(wt, pos);
          if (k === cur) return;
          cur = k;
          els.forEach((e, n) => { e.classList.toggle('sung', n < k); e.classList.toggle('now', n === k); });
          const w = els[k];
          if (!w) { if (blk.parentNode) blk.remove(); return; }
          const moved = blk.parentNode !== w.parentNode;
          if (moved) { w.parentNode.insertBefore(blk, w.parentNode.firstChild); blk.style.transition = 'none'; }
          blk.style.left = (w.offsetLeft - 6) + 'px'; blk.style.width = (w.offsetWidth + 12) + 'px';
          blk.style.top = (w.offsetTop + 2) + 'px'; blk.style.height = (w.offsetHeight - 4) + 'px';
          if (moved) { void blk.offsetWidth; blk.style.transition = ''; }
        },
      };
    },
    // Each line arrives as a message bubble; the words light up as they are sung. Backing vocals in brackets
    // come from the other side, and an instrumental gap shows someone typing.
    thread(doc, host, opts) {
      let col = null, last = -9, now = null, nowWt = [], nowEls = [], cur = -2;
      const bubble = (L, k, enter) => {
        const t = txt(L, k), side = /^[(\[]/.test(t) ? 'them' : 'me';
        const b = el(doc, `bub ${side}${enter ? ' bub-in' : ''}`);
        if (!t) { b.className = 'bub them typing' + (enter ? ' bub-in' : ''); b.append(el(doc, 'dot'), el(doc, 'dot'), el(doc, 'dot')); return { b, els: [] }; }
        const wt = wordsOf(L, k), els = wt.map((x) => { const s = el(doc, 'bw'); s.appendChild(doc.createTextNode(x.w)); const ic = opts && opts.icons !== false ? icon(doc, x.w, 'bic') : null; if (ic) s.appendChild(ic); b.appendChild(s); b.appendChild(doc.createTextNode(' ')); return s; });
        return { b, els, wt };
      };
      const build = (L, i) => {
        host.textContent = ''; col = el(doc, 'thr'); host.appendChild(col);
        for (let k = Math.max(0, i - 3); k < i; k++) { const x = bubble(L, k, false); x.els.forEach((e) => e.classList.add('lit')); col.appendChild(x.b); }
      };
      return {
        line(L, i) {
          if (i < 0) { host.textContent = ''; col = null; last = -9; return; }
          if (!col || i !== last + 1) build(L, i);
          last = i;
          if (now) now.els.forEach((e) => e.classList.add('lit'));
          now = bubble(L, i, true); nowWt = now.wt || []; nowEls = now.els; cur = -2;
          col.appendChild(now.b);
          while (col.children.length > 4) col.firstChild.remove();
        },
        frame(L, i, pos) {
          if (!nowEls.length) return;
          const k = wordIdx(nowWt, pos); if (k === cur) return; cur = k;
          nowEls.forEach((e, n) => e.classList.toggle('lit', n <= k));
        },
      };
    },
    // The song typed out as code under a blinking cursor, a word at a time.
    code(doc, host) {
      let pane = null, cur = null, wt = [], full = '', bounds = [], last = -9;
      const esc = (x) => x;
      const row = (k, text, done) => {
        const r = el(doc, 'cl' + (done ? ' done' : ''));
        r.appendChild(el(doc, 'cn', String(k + 1).padStart(2, '0')));
        const body = el(doc, 'cb');
        if (!text) { body.appendChild(el(doc, 'ccm', '// \u266A')); r.appendChild(body); return { r, body }; }
        body.append(el(doc, 'ck', 'sing'), el(doc, 'cp', '("'));
        const str = el(doc, 'cs', done ? esc(text) : ''); body.appendChild(str);
        const tail = el(doc, 'cp', done ? '");' : ''); body.appendChild(tail);
        r.appendChild(body); return { r, body, str, tail };
      };
      return {
        line(L, i) {
          if (!pane || i !== last + 1) { host.textContent = ''; pane = el(doc, 'code-pane'); host.appendChild(pane); for (let k = Math.max(0, i - 3); k < i; k++) pane.appendChild(row(k, txt(L, k), true).r); }
          last = i;
          if (cur && cur.str) { cur.str.textContent = full; cur.tail.textContent = '");'; cur.r.classList.add('done'); }
          if (cur) { const c = cur.r.querySelector('.caret'); if (c) c.remove(); }
          if (i < 0) { cur = null; return; }
          full = txt(L, i); wt = full ? wordsOf(L, i) : [];
          bounds = []; let at = 0; for (const x of wt) { const s = full.indexOf(x.w, at); bounds.push([s < 0 ? at : s, (s < 0 ? at : s) + x.w.length]); at = (s < 0 ? at : s) + x.w.length; }
          cur = row(i, full, false); cur.body.appendChild(el(doc, 'caret')); pane.appendChild(cur.r);
          while (pane.children.length > 5) pane.firstChild.remove();
        },
        frame(L, i, pos) {
          if (!cur || !cur.str || !wt.length) return;
          let n = 0;
          for (let k = 0; k < wt.length; k++) {
            if (pos >= wt[k].t1) n = bounds[k][1];
            else if (pos > wt[k].t0) { const q = (pos - wt[k].t0) / Math.max(0.05, wt[k].t1 - wt[k].t0); n = bounds[k][0] + Math.ceil(q * (bounds[k][1] - bounds[k][0])); break; }
            else break;
          }
          if (pos >= wt[wt.length - 1].t1) n = full.length;
          const shownText = full.slice(0, n);
          if (cur.str.textContent !== shownText) cur.str.textContent = shownText;
          const done = n >= full.length; if (done && !cur.tail.textContent) cur.tail.textContent = '");';
        },
      };
    },
    // Each line becomes a constellation: a star for every word, joined up as the words are sung.
    starmap(doc, host) {
      const NS = 'http://www.w3.org/2000/svg';
      let svg = null, stars = [], links = [], labels = [], wt = [], cur = -2, old = null;
      return {
        line(L, i) {
          if (old) { const o = old; setTimeout(() => o.remove(), 650); }
          if (svg) { svg.parentNode.classList.add('sm-out'); old = svg.parentNode; }
          svg = null; stars = []; links = []; labels = []; cur = -2;
          const t = txt(L, i); if (!t) return;
          wt = wordsOf(L, i);
          const W = Math.max(200, host.clientWidth || 520), H = Math.max(80, host.clientHeight || 170), seed = hash(t);
          const wrap = el(doc, 'sm'); host.appendChild(wrap);
          svg = doc.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'smsvg'); wrap.appendChild(svg);
          const n = wt.length, pts = wt.map((x, k) => {
            const r = ((seed >>> ((k * 5) % 27)) & 255) / 255;
            return [W * (0.1 + 0.8 * (n === 1 ? 0.5 : k / (n - 1))), H * (0.28 + 0.44 * r)];
          });
          pts.forEach((p, k) => {
            if (k) { const ln = doc.createElementNS(NS, 'line'); const [a, b] = [pts[k - 1], p]; ln.setAttribute('x1', a[0]); ln.setAttribute('y1', a[1]); ln.setAttribute('x2', b[0]); ln.setAttribute('y2', b[1]);
              const len = Math.hypot(b[0] - a[0], b[1] - a[1]); ln.style.strokeDasharray = len; ln.style.strokeDashoffset = len; ln.setAttribute('class', 'sml'); svg.appendChild(ln); links.push(ln); }
          });
          pts.forEach((p) => { const c = doc.createElementNS(NS, 'circle'); c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]); c.setAttribute('r', 2.2); c.setAttribute('class', 'sms'); svg.appendChild(c); stars.push(c); });
          wt.forEach((x, k) => { const lb = el(doc, 'smw', x.w); lb.style.left = (pts[k][0] / W * 100).toFixed(2) + '%'; lb.style.top = (pts[k][1] / H * 100).toFixed(2) + '%'; lb.classList.add(pts[k][1] > H * 0.5 ? 'below' : 'above'); wrap.appendChild(lb); labels.push(lb); });
        },
        frame(L, i, pos) {
          if (!svg) return;
          const k = wordIdx(wt, pos); if (k === cur) return; cur = k;
          stars.forEach((c, n) => { c.classList.toggle('lit', n <= k); c.classList.toggle('now', n === k); c.setAttribute('r', n === k ? 4.2 : n < k ? 3 : 2.2); });
          labels.forEach((lb, n) => { lb.classList.toggle('lit', n <= k); lb.classList.toggle('now', n === k); });
          links.forEach((ln, n) => { if (n < k) ln.style.strokeDashoffset = 0; });
        },
      };
    },
    // ---- added in 0.9 ----
    // Vine: a stem grows across the widget; every word hangs from its own node and lights as the stem reaches it.
    vine(doc, host) {
      const NS = 'http://www.w3.org/2000/svg';
      let wrap = null, stem = null, len = 0, nodes = [], labels = [], wt = [], at = [], cur = -2;
      return {
        line(L, i) {
          if (wrap) { const o = wrap; o.classList.add('vn-out'); setTimeout(() => o.remove(), 600); }
          wrap = null; nodes = []; labels = []; cur = -2;
          const t = txt(L, i); if (!t) return;
          wt = wordsOf(L, i);
          const W = Math.max(200, host.clientWidth || 520), H = Math.max(80, host.clientHeight || 170), n = wt.length, seed = hash(t);
          const amp = H * 0.1, mid = H * 0.5, ph = (seed % 628) / 100, y = (x) => mid + amp * Math.sin(x / W * Math.PI * 2.2 + ph);
          wrap = el(doc, 'vn'); host.appendChild(wrap);
          const svg = doc.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'vnsvg'); wrap.appendChild(svg);
          let d = '', x0 = W * 0.05, x1 = W * 0.95;
          for (let k = 0; k <= 48; k++) { const x = x0 + (x1 - x0) * k / 48; d += (k ? 'L' : 'M') + x.toFixed(1) + ' ' + y(x).toFixed(1); }
          stem = doc.createElementNS(NS, 'path'); stem.setAttribute('d', d); stem.setAttribute('class', 'vns'); svg.appendChild(stem);
          len = stem.getTotalLength ? stem.getTotalLength() : (x1 - x0) * 1.1;
          stem.style.strokeDasharray = len; stem.style.strokeDashoffset = len;
          at = wt.map((_, k) => (n === 1 ? 0.5 : 0.06 + 0.88 * k / (n - 1)));
          wt.forEach((x, k) => {
            const px = x0 + (x1 - x0) * at[k], py = y(px), up = k % 2 === 0, reach = H * (0.17 + 0.06 * ((seed >>> (k % 24)) & 3) / 3);
            const tw = doc.createElementNS(NS, 'line'); tw.setAttribute('x1', px); tw.setAttribute('y1', py); tw.setAttribute('x2', px); tw.setAttribute('y2', py + (up ? -reach : reach));
            tw.setAttribute('class', 'vnt'); tw.style.strokeDasharray = reach; tw.style.strokeDashoffset = reach; svg.appendChild(tw);
            const c = doc.createElementNS(NS, 'circle'); c.setAttribute('cx', px); c.setAttribute('cy', py); c.setAttribute('r', 2.4); c.setAttribute('class', 'vnn'); svg.appendChild(c);
            nodes.push({ c, tw });
            const lb = el(doc, 'vnw ' + (up ? 'up' : 'down'), x.w); lb.style.left = (px / W * 100).toFixed(2) + '%'; lb.style.top = ((py + (up ? -reach : reach)) / H * 100).toFixed(2) + '%';
            wrap.appendChild(lb); labels.push(lb);
          });
        },
        frame(L, i, pos) {
          if (!wrap) return;
          const k = wordIdx(wt, pos); if (k === cur) return; cur = k;
          const upto = k < 0 ? 0 : (at[k] - 0.02 + 0.06) / 1.0;
          stem.style.strokeDashoffset = (len * (1 - Math.min(1, Math.max(0, upto)))).toFixed(1);
          nodes.forEach((x, n) => { x.c.classList.toggle('lit', n <= k); x.c.setAttribute('r', n === k ? 4.4 : n < k ? 3.2 : 2.4); if (n <= k) x.tw.style.strokeDashoffset = 0; });
          labels.forEach((lb, n) => { lb.classList.toggle('lit', n <= k); lb.classList.toggle('now', n === k); });
        },
      };
    },
    // Web: every line is spun as a web. Each word runs out on its own strand from the middle, and the rings join them.
    web(doc, host) {
      const NS = 'http://www.w3.org/2000/svg';
      let wrap = null, strands = [], rings = [], labels = [], wt = [], cur = -2;
      return {
        line(L, i) {
          if (wrap) { const o = wrap; o.classList.add('wb-out'); setTimeout(() => o.remove(), 600); }
          wrap = null; strands = []; rings = []; labels = []; cur = -2;
          const t = txt(L, i); if (!t) return;
          wt = wordsOf(L, i);
          const W = Math.max(200, host.clientWidth || 520), H = Math.max(80, host.clientHeight || 170), n = Math.max(1, wt.length), seed = hash(t);
          const cx = W / 2, cy = H / 2, rx = W * 0.36, ry = H * 0.34, turn = ((seed % 360) / 360) * Math.PI * 2;
          const pt = (k, f) => { const a = turn + (k / n) * Math.PI * 2; return [cx + Math.cos(a) * rx * f, cy + Math.sin(a) * ry * f]; };
          wrap = el(doc, 'wb'); host.appendChild(wrap);
          const svg = doc.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'wbsvg'); wrap.appendChild(svg);
          wt.forEach((x, k) => {
            const [ex, ey] = pt(k, 1), ln = doc.createElementNS(NS, 'line'), l = Math.hypot(ex - cx, ey - cy);
            ln.setAttribute('x1', cx); ln.setAttribute('y1', cy); ln.setAttribute('x2', ex); ln.setAttribute('y2', ey); ln.setAttribute('class', 'wbs');
            ln.style.strokeDasharray = l; ln.style.strokeDashoffset = l; svg.appendChild(ln); strands.push(ln);
            const lb = el(doc, 'wbw', x.w); lb.style.left = (ex / W * 100).toFixed(2) + '%'; lb.style.top = (ey / H * 100).toFixed(2) + '%';
            if (ex < cx - 4) lb.classList.add('l'); else if (ex > cx + 4) lb.classList.add('r');
            wrap.appendChild(lb); labels.push(lb);
          });
          // the rings: between this strand and the last, at three depths
          for (let k = 1; k < wt.length; k++) {
            const seg = [];
            for (const f of [0.34, 0.6, 0.84]) {
              const [ax, ay] = pt(k - 1, f), [bx, by] = pt(k, f), r = doc.createElementNS(NS, 'path');
              const mx = (ax + bx) / 2 + (cx - (ax + bx) / 2) * 0.12, my = (ay + by) / 2 + (cy - (ay + by) / 2) * 0.12;
              r.setAttribute('d', `M${ax.toFixed(1)} ${ay.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`); r.setAttribute('class', 'wbr');
              const l = Math.hypot(bx - ax, by - ay) * 1.05; r.style.strokeDasharray = l; r.style.strokeDashoffset = l; svg.appendChild(r); seg.push(r);
            }
            rings.push(seg);
          }
        },
        frame(L, i, pos) {
          if (!wrap) return;
          const k = wordIdx(wt, pos); if (k === cur) return; cur = k;
          strands.forEach((ln, n) => { if (n <= k) ln.style.strokeDashoffset = 0; ln.classList.toggle('now', n === k); });
          rings.forEach((seg, n) => { if (n + 1 <= k) seg.forEach((r) => { r.style.strokeDashoffset = 0; }); });
          labels.forEach((lb, n) => { lb.classList.toggle('lit', n <= k); lb.classList.toggle('now', n === k); });
        },
      };
    },
    // Wall: words land one at a time on a wall that slowly turns in 3D; each new line flies the old wall away.
    wall(doc, host) {
      let stage = null, ws = [], wt = [], cur = -2;
      return {
        line(L, i) {
          if (stage) { const o = stage; o.classList.add('wl-out'); setTimeout(() => o.remove(), 650); }
          stage = null; ws = []; cur = -2;
          const t = txt(L, i); if (!t) return;
          wt = wordsOf(L, i);
          stage = el(doc, 'wl'); const wall = el(doc, 'wlwall ' + sizeClass(t)); stage.appendChild(wall);
          wall.style.animationDelay = '-' + ((hash(t) % 900) / 100).toFixed(2) + 's';     // every line starts the drift somewhere else
          wt.forEach((x) => { const w = el(doc, 'wlw', x.w); wall.appendChild(w); ws.push(w); });
          host.appendChild(stage); fit(host, wall);
        },
        frame(L, i, pos) {
          if (!stage) return;
          const k = wordIdx(wt, pos); if (k === cur) return; cur = k;
          ws.forEach((w, n) => { w.classList.toggle('in', n <= k); w.classList.toggle('now', n === k); });
        },
      };
    },
  };

  const createRenderer = (doc, host, style, opts) => (STYLES[style] || STYLES.focus)(doc, host, opts || {});
  // Typefaces for the lyrics. All ship with Windows 10 and 11, so nothing is downloaded.
  const FONTS = {
    segoe: "'Segoe UI Variable Display','Segoe UI',system-ui,sans-serif", bahnschrift: "Bahnschrift,'Segoe UI',sans-serif",
    georgia: "Georgia,'Times New Roman',serif", palatino: "'Palatino Linotype','Book Antiqua',Georgia,serif",
    trebuchet: "'Trebuchet MS','Segoe UI',sans-serif", impact: "Impact,'Arial Black',sans-serif",
    consolas: "'Cascadia Code',Consolas,monospace", ink: "'Ink Free','Segoe Print','Segoe UI',cursive",
  };
  // Applies the lyric look settings (font, text and highlight colours) to a lyrics host element.
  // The highlight replaces the album/theme accent only when colours are set to your own.
  function applyLook(host, s) {
    host.style.setProperty('--lfont', FONTS[s.lyricsFont] || FONTS.segoe);
    const own = s.lyricsColorMode === 'custom';
    host.style.setProperty('--ltext', own && s.lyricsText ? s.lyricsText : '#fff');
    return own && s.lyricsHighlight ? s.lyricsHighlight : null;
  }
  const api = { STYLES, createRenderer, FONTS, applyLook };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SonaraLyricStyles = api;
})(this);
