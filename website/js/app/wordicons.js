(function (root) {
  'use strict';
  // Small line icons that some lyric styles place beside a word ("time" gets a clock, "fire" a flame).
  // All drawn for Wavelit on a 24×24 grid, as single stroked paths.
  const P = {
    heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
    flame: 'M12 21c-3.9 0-6-2.6-6-5.6 0-3.4 3-5.2 3.6-8.4 1.8 1.4 2.9 3 3 4.6 1-.7 1.7-2 1.8-3.6 2.2 1.7 3.6 4.6 3.6 7.4 0 3-2.1 5.6-6 5.6z',
    moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
    star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 7v5l3 2',
    hourglass: 'M7 3h10M7 21h10M8 3c0 4 4 5 4 9s-4 5-4 9M16 3c0 4-4 5-4 9s4 5 4 9',
    coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM14.5 9.2c-.5-.9-1.5-1.4-2.6-1.4-1.5 0-2.6.8-2.6 2s1.1 1.7 2.6 2 2.8.9 2.8 2.1-1.2 2.1-2.8 2.1c-1.2 0-2.3-.6-2.8-1.6M12 6.5v1.3M12 16.2v1.3',
    car: 'M3 13l2.2-5.2A2 2 0 0 1 7 6.6h10a2 2 0 0 1 1.8 1.2L21 13v4H3zM3 13h18M6.5 17v2M17.5 17v2',
    phone: 'M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5zM11 18h2',
    eye: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z',
    home: 'M3 11l9-7 9 7M5 9.5V20h5v-5h4v5h5V9.5',
    rain: 'M7 15a4 4 0 0 1-.6-8A5.5 5.5 0 0 1 17 6.3 3.9 3.9 0 0 1 17.5 15H7zM8 18l-1 2.5M12.5 18l-1 2.5M17 18l-1 2.5',
    cloud: 'M7 18a4.5 4.5 0 0 1-.7-8.9A6 6 0 0 1 17.6 8 4.5 4.5 0 0 1 17.5 18z',
    drop: 'M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z',
    wave: 'M2 9c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2',
    note: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 1 1 6 0z',
    crown: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5zM5 19h14',
    key: 'M8 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM12 12h9M18 12v3M21 12v2',
    lock: 'M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
    snow: 'M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5',
    plane: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
    globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z',
    bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
    sparkle: 'M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6zM19 3v4M17 5h4M5 17v4M3 19h4',
    window: 'M4 4h16v16H4zM12 4v16M4 12h16',
    mail: 'M3 6h18v12H3zM3 6l9 7 9-7',
  };
  const WORDS = {
    heart: 'love loved loves loving lovin lover lovers heart hearts kiss kisses kissed',
    flame: 'fire fires burn burns burning burnin burned flame flames hot heat',
    moon: 'night nights moon midnight tonight dream dreams dreaming dreamin sleep sleeping',
    sun: 'sun sunshine summer sunrise sunset morning',
    star: 'star stars starlight',
    clock: 'time times clock hour hours minute minutes seconds late',
    hourglass: 'wait waiting waitin waited',
    coin: 'money cash rich gold dollar dollars paid pay',
    car: 'car cars drive driving drivin ride riding ridin road',
    phone: 'phone call calling callin called text',
    eye: 'eye eyes look looking lookin stare staring watch watching',
    home: 'home house',
    rain: 'rain raining rainy storm stormy',
    cloud: 'cloud clouds sky skies',
    drop: 'tear tears cry crying cryin cried',
    wave: 'ocean sea waves wave water river swim swimming blue',
    note: 'music song songs sing singing singin sang radio melody',
    crown: 'king queen crown throne',
    key: 'key keys',
    lock: 'lock locked',
    snow: 'cold ice snow winter freeze frozen',
    plane: 'fly flying flyin flight plane',
    globe: 'world earth planet',
    bolt: 'thunder lightning electric',
    sparkle: 'light lights shine shining bright glow glowing dance dancing dancin party magic heaven angel',
    window: 'window windows',
    mail: 'letter letters mail',
  };
  const MAP = {};
  for (const [icon, list] of Object.entries(WORDS)) for (const w of list.split(' ')) MAP[w] = icon;

  const norm = (w) => String(w || '').toLowerCase().replace(/['’]s$/, '').replace(/[^a-z]/g, '');
  const iconFor = (w) => { const k = MAP[norm(w)]; return k ? P[k] : null; };
  const nameFor = (w) => MAP[norm(w)] || null;
  // An <svg> element for a word, or null when the word has no icon.
  function svgFor(doc, w, cls) {
    const d = iconFor(w); if (!d) return null;
    const NS = 'http://www.w3.org/2000/svg', s = doc.createElementNS(NS, 'svg'), p = doc.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls);
    p.setAttribute('d', d); s.appendChild(p); return s;
  }

  const api = { PATHS: P, iconFor, nameFor, svgFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SonaraWordIcons = api;
})(this);
