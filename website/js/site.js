(() => {
  'use strict';
  // ---------- your links: change these before you launch ----------
  const SITE = {
    download: 'https://apps.microsoft.com/detail/9N4PTW0XSB7C',
    installer: 'https://github.com/Shoot2Kill-MF/Wavelit-releases/releases/latest/download/Wavelit-Setup.exe',
    buy: 'https://checkout.dodopayments.com/buy/pdt_0NtUd3gyX94XWKlOYhU35?quantity=1',
    restore: 'restore.html',
    support: 'mailto:wavelit.app@gmail.com',
    price: 'US$7.99',
  };
  document.querySelectorAll('[data-link]').forEach((a) => { a.href = SITE[a.dataset.link] || '#'; });
  // No checkout yet: say so on the button rather than linking back to this page
  if (SITE.buy.startsWith('/#')) document.querySelectorAll('[data-link=buy]').forEach((a) => { a.removeAttribute('href'); a.setAttribute('aria-disabled', 'true'); a.classList.add('soon'); a.textContent = 'Checkout opens soon'; });

  // After a download starts, say what Windows will show, since the installer is new to SmartScreen
  const dl = document.createElement('div'); dl.className = 'dlnote'; dl.setAttribute('role', 'status'); dl.hidden = true;
  dl.innerHTML = '<p><b>Your download has started.</b> Open Wavelit-Setup.exe when it finishes. If Windows says it protected your PC, choose <b>More info</b>, then <b>Run anyway</b>. That message appears for new apps until enough people have installed them.</p><button type="button" class="btn small">Got it</button>';
  dl.querySelector('button').onclick = () => { dl.hidden = true; };
  document.body.append(dl);
  document.querySelectorAll('[data-link=download], [data-link=installer]').forEach((a) => { if (/\.exe$/i.test(a.href)) a.addEventListener('click', () => { dl.hidden = false; }); });
  document.querySelectorAll('[data-price], [data-price-short]').forEach((e) => { e.textContent = SITE.price; });
  // The same price in the visitor's currency, worked out by our own server from the country of the connection
  fetch('/api/price').then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (!j || !j.ok || !j.local || typeof j.label !== 'string') return;
    document.querySelectorAll('[data-price], [data-price-short]').forEach((e) => { e.textContent = j.label; if (!j.exact) e.title = `${j.base}, converted at today's rate`; });
    const free = document.querySelector('.plan:not(.pro) .amount');
    if (free && j.currency) try { free.textContent = new Intl.NumberFormat('en', { style: 'currency', currency: j.currency, maximumFractionDigits: 0 }).format(0); } catch (e) { /* keep US$0 */ }
    const fx = document.getElementById('fx'); if (fx && j.note) { fx.textContent = j.note; fx.hidden = false; }
  }).catch(() => {});

  // ?shot&manual: time only moves when a recorder calls sonaraStep(ms), so every frame of a promo clip is exact
  const MANUAL = /[?&]manual\b/.test(location.search) && /[?&]shot\b/.test(location.search);
  let vnow = performance.now();
  if (MANUAL) performance.now = () => vnow;

  const V = window.SonaraViz, LY = window.SonaraLayouts, G = window.SonaraGlow, LS = window.SonaraLyricStyles, LC = window.SonaraLyricCore, M = window.SonaraMotion;
  const { Analyzer } = window.SonaraAnalysis;
  const $ = (s) => document.querySelector(s);
  const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const demo = window.SonaraDemo.create();
  const an = new Analyzer({ bands: 64, sampleRate: 44100, fftSize: 2048 });
  { const fmax = Math.min(16000, 44100 / 2 - 1), binHz = 44100 / 2048; for (let i = 0; i <= an.n; i++) an.edges[i] = (40 * Math.pow(fmax / 40, i / an.n)) / binHz; }

  // ---------- state ----------
  // ?shot&viz=orb&lyr=karaoke&glow=corners shows only the desktop, full screen, for screenshots and promo clips
  const QS = new URLSearchParams(location.search), SHOT = QS.has('shot');
  if (SHOT) document.documentElement.classList.add('shot');
  const S = { fsv: 'halo', fsc: 'album', visualizer: QS.get('viz') || 'halo', lyricsStyle: QS.get('lyr') || 'kinetic', glow: QS.get('glow') || 'chase' };
  if (!window.SonaraViz.VIZ[S.visualizer]) S.visualizer = 'halo';
  if (!window.SonaraGlow.STYLES[S.glow] && S.glow !== 'off') S.glow = 'chase';
  const pal = V.makePalette(['#ff4a6b', '#ff8fc8', '#fff0f6']);                  // taken from the demo cover
  const mixer = M.paletteMixer(V.makePalette);

  // ---------- stage: a 1280x720 desktop scaled to fit ----------
  const stage = $('#stage'), desk = $('#desk'), vizC = $('#viz'), glowC = $('#glow');
  const vctx = vizC.getContext('2d'), gctx = glowC.getContext('2d');
  let scale = 1, dpr = 1;
  function fit() {
    scale = stage.clientWidth / 1280; desk.style.transform = `scale(${scale})`;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const k = Math.max(1, scale * dpr);
    vizC.width = Math.round(520 * k); vizC.height = Math.round(300 * k); vizC.dataset.k = k;
    glowC.width = Math.round(stage.clientWidth * dpr); glowC.height = Math.round(stage.clientHeight * dpr);
  }
  new ResizeObserver(fit).observe(stage); fit();

  // ---------- lyrics ----------
  const LINES = LC.parseLRC(['[00:00.50] Neon lights are calling out my name', '[00:03.10] I can feel the rhythm in my veins', '[00:05.70] Driving through the night with you',
    '[00:08.30] Wait another minute', '[00:10.40] Your love is like a fire', '[00:12.60] Hold on to the light', '[00:14.80] Until the morning comes'].join('\n'));
  // text on the accent colour: dark on a light accent, white on a deep one
  const inkFor = (hex) => { const n = parseInt(hex.slice(1), 16), l = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; return l > 0.6 ? '#140d06' : '#ffffff'; };
  const lyHost = $('#ly');
  let lyR = null, lyIdx = -2;
  const setLyricStyle = (id) => { S.lyricsStyle = id; lyHost.className = 'lyhost s-' + id; lyHost.textContent = ''; lyHost.style.setProperty('--accent', pal.hex[1]); lyHost.style.setProperty('--ink', inkFor(pal.hex[1])); lyR = LS.createRenderer(document, lyHost, id, { icons: true }); lyIdx = -2; };
  setLyricStyle(S.lyricsStyle);

  // ---------- clock ----------
  const clock = $('#clock');
  const paintClock = () => { const d = new Date(); clock.innerHTML = ''; clock.append(d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '')); const s = document.createElement('small'); s.textContent = d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }); clock.append(s); };
  paintClock(); setInterval(paintClock, 15000);

  // ---------- glow on the stage edge, with the same ignition as the app ----------
  const glowState = {};
  let introT0 = performance.now() + 300;
  let igniteT0 = introT0, prevGlow = null, swapT0 = -1e9;
  const edgePoint = (ang, W, H) => { const c = Math.cos(ang), s = Math.sin(ang), t = Math.min(Math.abs(c) < 1e-6 ? Infinity : (W / 2) / Math.abs(c), Math.abs(s) < 1e-6 ? Infinity : (H / 2) / Math.abs(s)); return { x: W / 2 + c * t, y: H / 2 + s * t }; };
  function drawGlow(now, p) {
    const W = 1280, H = 720, k = glowC.width / W;
    gctx.setTransform(1, 0, 0, 1, 0, 0); gctx.clearRect(0, 0, glowC.width, glowC.height); gctx.setTransform(k, 0, 0, k, 0, 0);
    if (S.glow === 'off') return;
    glowState.dt = 1 / 60;
    gctx.save(); gctx.globalAlpha = 1; G.STYLES[S.glow](gctx, W, H, an, now / 1000, p, 1.15, glowState); gctx.restore(); gctx.globalAlpha = 1;
    const q = reduce ? 1 : M.EASE.inOut(Math.max(0, Math.min(1, (now - igniteT0) / 1300)));
    if (q < 1) {                                                                // light runs both ways around from the bottom centre
      if (q < 0.97 && gctx.createConicGradient) {
        const a = q / 2, f = 0.02, g = gctx.createConicGradient(Math.PI / 2, W / 2, H / 2);
        g.addColorStop(0, '#000'); g.addColorStop(a, '#000'); g.addColorStop(Math.min(0.5, a + f), 'rgba(0,0,0,0)'); g.addColorStop(Math.max(0.5, 1 - a - f), 'rgba(0,0,0,0)'); g.addColorStop(1 - a, '#000'); g.addColorStop(1, '#000');
        gctx.save(); gctx.globalCompositeOperation = 'destination-in'; gctx.fillStyle = g; gctx.fillRect(0, 0, W, H); gctx.restore();
      }
      gctx.save(); gctx.globalCompositeOperation = 'lighter';
      const fade = Math.pow(1 - q, 0.6);
      gctx.save(); gctx.beginPath(); gctx.moveTo(W / 2, H / 2);
      for (let a = -q; a <= q + 1e-9; a += Math.max(0.01, q / 40)) { const e = edgePoint(Math.PI / 2 + a * Math.PI, W, H); gctx.lineTo(W / 2 + (e.x - W / 2) * 1.05, H / 2 + (e.y - H / 2) * 1.05); }
      gctx.closePath(); gctx.clip(); gctx.strokeStyle = `rgba(255,255,255,${0.85 * fade})`; gctx.lineWidth = 3; gctx.strokeRect(1.5, 1.5, W - 3, H - 3); gctx.restore();
      for (const dir of [1, -1]) {
        const e = edgePoint(Math.PI / 2 + dir * q * Math.PI, W, H), r = 70, g = gctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, r);
        g.addColorStop(0, `rgba(255,255,255,${fade})`); g.addColorStop(0.3, `rgba(255,143,200,${0.45 * fade})`); g.addColorStop(1, 'rgba(0,0,0,0)');
        gctx.fillStyle = g; gctx.fillRect(e.x - r, e.y - r, r * 2, r * 2);
      }
      gctx.restore();
    }
  }

  // ---------- visualizer with the app's intro and dissolve ----------
  const L = LY.make('centred', 1);
  let prevViz = null, vizSwapT0 = 0;
  const layer = document.createElement('canvas'), lctx = layer.getContext('2d');
  function drawViz(now, p) {
    const k = Number(vizC.dataset.k) || 1, t = now / 1000;
    if (layer.width !== vizC.width) { layer.width = vizC.width; layer.height = vizC.height; }
    vctx.setTransform(k, 0, 0, k, 0, 0); vctx.clearRect(0, 0, 520, 300);
    const sp = prevViz ? M.EASE.inOut(Math.min(1, (now - vizSwapT0) / 520)) : 1;
    if (sp >= 1) prevViz = null;
    const one = (id, alpha, zoom) => {
      if (alpha >= 0.999 && zoom === 1) { V.VIZ[id](vctx, L, an, t, p); return; }
      lctx.setTransform(k, 0, 0, k, 0, 0); lctx.clearRect(0, 0, 520, 300); V.VIZ[id](lctx, L, an, t, p);
      vctx.save(); vctx.globalAlpha = alpha; vctx.setTransform(k * zoom, 0, 0, k * zoom, k * L.cx * (1 - zoom), k * L.cy * (1 - zoom)); vctx.drawImage(layer, 0, 0, 520, 300); vctx.restore();
    };
    if (prevViz) { one(prevViz, 1 - sp, 1 + 0.06 * sp); one(S.visualizer, sp, 0.94 + 0.06 * sp); } else one(S.visualizer, 1, 1);
    const q = reduce ? 1 : M.EASE.inOut(Math.max(0, Math.min(1, (now - introT0 - 200) / 1300)));
    if (q < 1) {                                                                // the iris opens
      vctx.save(); vctx.setTransform(k, 0, 0, k, 0, 0); vctx.globalCompositeOperation = 'destination-in';
      const R = 24 + q * 280, g = vctx.createRadialGradient(L.cx, L.cy, 0, L.cx, L.cy, R); g.addColorStop(0, '#000'); g.addColorStop(Math.max(0, 1 - 48 / R), '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
      vctx.fillStyle = g; vctx.fillRect(0, 0, 520, 300); vctx.restore();
    }
  }

  // ---------- one loop ----------
  let last = performance.now(), visible = true, galleryVisible = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);
  function frame(now) {
    if (!MANUAL) requestAnimationFrame(frame);
    if ((!visible && !galleryVisible && !heroVisible && !glowVisible && !fsVisible) || document.hidden) { last = now; return; }   // nothing on screen to draw
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    const fr = demo.frame(); an.update(fr.f, fr.t, dt);
    if (visible) {
      const p = mixer.get(pal);
      drawViz(now, p); drawGlow(now, p);
      const pos = demo.position() % 17.5, i = LC.findLine(LINES, pos);
      if (i !== lyIdx) { lyIdx = i; lyR.line(LINES, i, pos); }
      if (lyR.frame) lyR.frame(LINES, i, pos);
    }
    paintGallery(now, dt);
  }
  if (reduce) { const fr = demo.frame(); for (let i = 0; i < 40; i++) an.update(fr.f, fr.t, 1 / 30); setTimeout(() => { const n = performance.now(); drawViz(n, pal); drawGlow(n, pal); lyR.line(LINES, 1, 3.5); paintGallery(n, 0.016, true); }, 50); }
  else if (!MANUAL) requestAnimationFrame(frame);
  if (MANUAL) {
    const born = new WeakMap();
    const sync = () => { for (const a of document.getAnimations()) { if (!born.has(a)) { born.set(a, vnow); a.pause(); } a.currentTime = Math.max(0, vnow - born.get(a)); } };
    window.sonaraStep = (ms) => { vnow += ms; frame(vnow); sync(); };
    window.sonaraIntro = () => { introT0 = vnow + 100; igniteT0 = introT0; };
  }

  // ---------- controls under the stage ----------
  function chips(el, items, key, onPick) {
    for (const [id, label] of items) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.id = id; b.textContent = label; b.setAttribute('aria-pressed', String(S[key] === id));
      b.onclick = () => { onPick(id); el.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c === b))); };
      el.append(b);
    }
  }
  chips($('#vizChips'), [['halo', 'Ring'], ['bars', 'Bars'], ['orb', 'Orb'], ['aurora', 'Aurora'], ['vinyl', 'Vinyl'], ['scope', 'Scope']], 'visualizer', (id) => { if (id !== S.visualizer) { prevViz = S.visualizer; vizSwapT0 = performance.now(); S.visualizer = id; } });
  chips($('#lyrChips'), [['kinetic', 'Kinetic'], ['thread', 'Thread'], ['karaoke', 'Karaoke'], ['scroll', 'Scroll'], ['code', 'Code'], ['starmap', 'Star map'], ['web', 'Web'], ['wall', 'Wall']], 'lyricsStyle', setLyricStyle);
  chips($('#glowChips'), [['chase', 'Comet'], ['rim', 'Rim'], ['corners', 'Brackets'], ['spectrum', 'Spectrum'], ['steady', 'Edge'], ['off', 'Off']], 'glow', (id) => { if (S.glow === 'off' && id !== 'off') igniteT0 = performance.now(); S.glow = id; });

  if (SHOT) window.sonaraShot = (kind, id) => { const el = document.querySelector({ viz: '#vizChips', lyr: '#lyrChips', glow: '#glowChips' }[kind]); const b = [...el.querySelectorAll('.chip')].find((c) => c.dataset.id === id); if (b) b.click(); else if (kind === 'viz') { prevViz = S.visualizer; vizSwapT0 = performance.now(); S.visualizer = id; } };

  // ---------- sound ----------
  const btn = $('#sound');
  btn.onclick = async () => {
    const on = btn.getAttribute('aria-pressed') !== 'true';
    try { await demo.sound(on); btn.setAttribute('aria-pressed', String(on)); btn.textContent = on ? 'Stop the sound' : 'Play the demo with sound'; } catch (e) { btn.textContent = 'Sound is not available here'; }
  };

  // ---------- gallery: every visualizer; the one you point at plays ----------
  const VIZ = [['halo', 'Ring'], ['bars', 'Bars'], ['mirror', 'Mirror'], ['blocks', 'Blocks'], ['wave', 'Waveform'], ['aurora', 'Aurora'], ['orb', 'Orb'], ['vinyl', 'Vinyl'], ['waterfall', 'Waterfall'],
    ['scope', 'Scope'], ['particles', 'Particles'], ['terrain', 'Terrain'], ['meters', 'Meters'], ['ribbon', 'Ribbon'], ['sunburst', 'Sunburst'], ['helix', 'Helix'], ['warp', 'Warp'], ['ripples', 'Ripples'],
    ['constellation', 'Constellations'], ['hexpulse', 'Hex pulse'], ['glitch', 'Glitch'], ['loom', 'Loom'], ['dots', 'Dot matrix'], ['tunnel', 'Tunnel'], ['fluid', 'Fluid']];
  const FREE = new Set(['halo', 'bars', 'mirror', 'blocks', 'wave', 'aurora']);
  const tiles = VIZ.map(([id, label]) => {
    const d = document.createElement('div'); d.className = 'tile' + (FREE.has(id) ? '' : ' pro');
    const c = document.createElement('canvas'); c.width = 320; c.height = 200; const s = document.createElement('span'); s.textContent = label;
    d.append(c, s); $('#gallery').append(d);
    const t = { id, c, el: d, drawn: 0, hover: false };
    d.addEventListener('pointerenter', () => { t.hover = true; d.classList.add('live'); }); d.addEventListener('pointerleave', () => { t.hover = false; d.classList.remove('live'); });
    return t;
  });
  new IntersectionObserver(([e]) => { galleryVisible = e.isIntersecting; }).observe($('#gallery'));
  const L2 = LY.make('text', 1);
  const ZOOM = { constellation: 0.9, hexpulse: 0.85, glitch: 0.72, loom: 0.6, dots: 0.8, tunnel: 0.66, fluid: 0.7, halo: 0.6, sunburst: 0.46, orb: 0.66, vinyl: 0.62, scope: 0.58, ripples: 0.58, particles: 0.62, meters: 0.66, warp: 0.72 };   // round styles need more room
  let galleryAt = 0;
  function paintGallery(now, dt, force) {
    if (!galleryVisible && !force) return;
    if (!force && now - galleryAt < 32) return;                                  // about 30 frames a second is plenty for small tiles
    galleryAt = now;
    for (const t of tiles) {
      const ctx = t.c.getContext('2d'), k = ZOOM[t.id] || 0.77;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, t.c.width, t.c.height);
      ctx.setTransform(k, 0, 0, k, t.c.width / 2 - 260 * k, t.c.height / 2 - 150 * k);
      V.VIZ[t.id](ctx, L2, an, now / 1000, pal);
    }
  }
  if (reduce) { const n = performance.now(); for (let i = 0; i < 90; i++) paintGallery(n - (90 - i) * 33, 0.033, true); }   // let trails and particles build up once
  // ---------- hero ring: a big live visualizer beside the headline ----------
  const hc = $('#heroviz'), hx = hc.getContext('2d'), HERO = ['halo', 'sunburst', 'ripples', 'orb'];
  let heroI = 0, heroPrev = -1, heroT0 = -1e9, heroVisible = true;
  new IntersectionObserver(([e]) => { heroVisible = e.isIntersecting; }).observe(hc);
  setInterval(() => { heroPrev = heroI; heroI = (heroI + 1) % HERO.length; heroT0 = performance.now(); }, 7000);
  const LH = LY.make('centred', 1);
  function paintHero(now) {
    if (!heroVisible) return;
    const d = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(hc.clientWidth * d);
    if (!w) return; if (hc.width !== w) { hc.width = w; hc.height = w; }
    const k = (w / 2) / 190, t = now / 1000, sp = heroPrev >= 0 ? M.EASE.inOut(Math.min(1, (now - heroT0) / 700)) : 1; if (sp >= 1) heroPrev = -1;
    hx.setTransform(1, 0, 0, 1, 0, 0); hx.clearRect(0, 0, w, w);
    const one = (id, al) => { hx.save(); hx.globalAlpha = al; hx.setTransform(k, 0, 0, k, w / 2 - 260 * k, w / 2 - LH.cy * k); V.VIZ[id](hx, LH, an, t, pal); hx.restore(); };
    if (heroPrev >= 0) { one(HERO[heroPrev], 1 - sp); one(HERO[heroI], sp); } else one(HERO[heroI], 1);
  }

  // ---------- lyrics gallery: six word-by-word styles on the demo song ----------
  const LYG = [['kinetic', 'Kinetic'], ['thread', 'Thread'], ['code', 'Code'], ['starmap', 'Star map'], ['vine', 'Vine'], ['web', 'Web']];
  const lyTiles = LYG.map(([id, label]) => {
    const d = document.createElement('div'); d.className = 'lytile';
    const frame = document.createElement('div'); frame.className = 'lyframe';
    const host = document.createElement('div'); host.className = 'lyhost s-' + id; host.style.setProperty('--accent', pal.hex[1]); host.style.setProperty('--ink', inkFor(pal.hex[1]));
    const sp = document.createElement('span'); sp.textContent = label + ' · Pro';
    frame.appendChild(host); d.append(frame, sp); $('#lyGallery').append(d);
    return { r: LS.createRenderer(document, host, id, { icons: true }), idx: -2, frame };
  });
  const sizeLyTiles = () => lyTiles.forEach((x) => { const k = x.frame.clientWidth / 600; x.frame.style.setProperty('--k', k.toFixed(4)); });
  new ResizeObserver(sizeLyTiles).observe($('#lyGallery')); sizeLyTiles();
  let lyVisible = false; new IntersectionObserver(([e]) => { lyVisible = e.isIntersecting; }).observe($('#lyGallery'));
  function paintLyrics() {
    if (!lyVisible) return;
    const pos = demo.position() % 17.5, i = LC.findLine(LINES, pos);
    for (const x of lyTiles) { if (x.idx !== i) { x.idx = i; x.r.line(LINES, i, pos); } if (x.r.frame) x.r.frame(LINES, i, pos); }
  }

  // ---------- glow gallery: all sixteen screen glow styles ----------
  const GLOWS = [['steady', 'Edge'], ['pulse', 'Pulse'], ['spectrum', 'Spectrum'], ['chase', 'Comet'], ['corners', 'Brackets'], ['bloom', 'Horizon'], ['wave', 'Trace'], ['ripple', 'Echo'],
    ['sides', 'Ticks'], ['aurora', 'Strands'], ['flare', 'Flash'], ['breathe', 'Breathe'], ['laser', 'Laser'], ['bars', 'Frame bars'], ['prism', 'Prism'], ['embers', 'Embers']];
  GLOWS.unshift(['rim', 'Rim']);                                   // the newest one leads, as a large tile
  const off = document.createElement('canvas'); off.width = 640; off.height = 360; const ox = off.getContext('2d');
  const gtiles = GLOWS.map(([id, label]) => {
    const d = document.createElement('div'); d.className = 'tile pro live' + (id === 'rim' ? ' big' : ''); const c = document.createElement('canvas'); c.width = 640; c.height = 360;
    const sp = document.createElement('span'); sp.textContent = label; d.append(c, sp); $('#glowGallery').append(d); return { id, c, st: {} };
  });
  let glowVisible = false;
  new IntersectionObserver(([e]) => { glowVisible = e.isIntersecting; }).observe($('#glowGallery'));
  let gAt = 0;
  function paintGlowGallery(now) {
    if (!glowVisible || now - gAt < 33) return;
    const dt = Math.min((now - gAt) / 1000, 0.1); gAt = now;
    for (const g of gtiles) {
      g.st.dt = dt;
      ox.setTransform(0.5, 0, 0, 0.5, 0, 0); ox.clearRect(0, 0, 1280, 720);
      G.STYLES[g.id](ox, 1280, 720, an, now / 1000, pal, 1.25, g.st);
      const x = g.c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 640, 360);
      x.globalCompositeOperation = 'source-over'; x.drawImage(off, 0, 0);
      x.globalCompositeOperation = 'lighter'; x.filter = 'blur(10px)'; x.globalAlpha = 0.9; x.drawImage(off, 0, 0); x.filter = 'none'; x.globalAlpha = 1;
    }
  }

  // ---------- full screen demo ----------
  const fsC = $('#fsviz'), fsx = fsC.getContext('2d'), fsBg = $('#fsbg'), fsCover = $('#fscover');
  const FSV = [['halo', 'Ring'], ['sunburst', 'Sunburst'], ['ripples', 'Ripples'], ['orb', 'Orb'], ['particles', 'Particles'], ['warp', 'Warp']];
  const FSC = [['album', 'Album colours'], ['ember', 'Ember'], ['aurora', 'Aurora'], ['orchid', 'Orchid'], ['lime', 'Lime']];
  const fs = { viz: 'halo', col: 'album', look: 'player', rip: [], cool: 0, kick: 0, rimSt: {} };
  const FSL = [['player', 'Player'], ['art', 'Motion artwork']], fsRim = $('#fsrim'), fsrx = fsRim.getContext('2d');
  const setLook = (id) => { fs.look = id; $('#fsdemo').classList.toggle('art', id === 'art'); };
  const fsPal = () => (fs.col === 'album' ? pal : V.PALETTES[fs.col]);
  const paintBg = () => { const p = fsPal(); fsBg.style.background = `radial-gradient(55% 65% at 28% 38%, ${p.hex[0]}, transparent 70%), radial-gradient(55% 65% at 76% 62%, ${p.hex[1]}, transparent 70%), #07060b`; };
  S.fsl = 'player'; chips($('#fsLook'), FSL, 'fsl', setLook);
  chips($('#fsViz'), FSV, 'fsv', (id) => { fs.viz = id; }); chips($('#fsCol'), FSC, 'fsc', (id) => { fs.col = id; paintBg(); });
  paintBg();
  let fsVisible = false; new IntersectionObserver(([e]) => { fsVisible = e.isIntersecting; }).observe($('#fsdemo'));
  const LF = LY.make('centred', 1);
  function paintFs(now, dt) {
    if (!fsVisible) return;
    const d = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(fsC.clientWidth * d), h = Math.round(fsC.clientHeight * d);
    if (!w) return; if (fsC.width !== w) { fsC.width = w; fsC.height = h; }
    const p = fsPal(), t = now / 1000, k = (h / 2) / 170;
    fsx.setTransform(1, 0, 0, 1, 0, 0); fsx.clearRect(0, 0, w, h);
    fsx.setTransform(k, 0, 0, k, w / 2 - 260 * k, h / 2 - LF.cy * k); V.VIZ[fs.viz](fsx, LF, an, t, p);
    fs.kick += (Math.max(0, an.bass - 0.35) * 0.06 + an.beat * 0.03 - fs.kick) * Math.min(1, dt * 14); fsCover.style.setProperty('--kick', (1 + fs.kick).toFixed(4));
    $('#fsdemo').style.setProperty('--kick', (1 + fs.kick * 0.6).toFixed(4));
    if (fsRim.width !== w) { fsRim.width = w; fsRim.height = h; }
    fsrx.setTransform(1, 0, 0, 1, 0, 0); fsrx.clearRect(0, 0, w, h);
    if (fs.look === 'art') { fs.rimSt.dt = dt; fs.rimSt.thick = 1.5 * d; G.STYLES.rim(fsrx, w, h, an, t, p, 1.1, fs.rimSt); }
    fs.cool -= dt; if (an.beat > 0.9 && fs.cool <= 0) { fs.rip.push({ r: 0, a: 1, c: Math.random() }); fs.cool = 0.22; }
    fsx.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = fs.rip.length - 1; i >= 0; i--) {
      const g = fs.rip[i]; g.r += dt * (240 + an.level * 240) * d; g.a -= dt * 0.55;
      if (g.a <= 0 || g.r > w * 0.7) { fs.rip.splice(i, 1); continue; }
      fsx.globalAlpha = g.a * 0.55; fsx.strokeStyle = p.at(0.5 + g.c * 0.5); fsx.lineWidth = (1 + g.a * 3) * d; fsx.beginPath(); fsx.arc(w / 2, h / 2, h * 0.11 + g.r, 0, Math.PI * 2); fsx.stroke();
    }
    fsx.globalAlpha = 1;
  }
  document.addEventListener('keydown', (e) => {
    if (!fsVisible || e.target.closest && e.target.closest('input, textarea')) return;
    const cycle = (list, key, set) => { const i = list.findIndex(([id]) => id === fs[key]); set(list[(i + 1) % list.length][0]); };
    if (e.key === 'v' || e.key === 'V') { cycle(FSV, 'viz', (id) => { fs.viz = id; }); syncChips('#fsViz', fs.viz, FSV); }
    if (e.key === 'c' || e.key === 'C') { cycle(FSC, 'col', (id) => { fs.col = id; paintBg(); }); syncChips('#fsCol', fs.col, FSC); }
    if (e.key === 'a' || e.key === 'A') { cycle(FSL, 'look', setLook); syncChips('#fsLook', fs.look, FSL); }
  });
  function syncChips(sel, id, list) { const i = list.findIndex(([x]) => x === id); document.querySelectorAll(sel + ' .chip').forEach((c, n) => c.setAttribute('aria-pressed', String(n === i))); }

  let extraLast = performance.now();
  (function extraLoop(now) {
    if (!MANUAL) requestAnimationFrame(extraLoop);
    const dt = Math.min((now - extraLast) / 1000, 0.1); extraLast = now;
    if (document.hidden) return;
    paintHero(now); paintGlowGallery(now); paintFs(now, dt); paintLyrics();
  })(performance.now());

})();
