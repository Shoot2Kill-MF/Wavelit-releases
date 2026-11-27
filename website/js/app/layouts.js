(function (root) {
  'use strict';
  // Each card layout reserves a different amount of room; the visualizer is centred on whatever is left.
  const LAYOUTS = {
    centred: { cy: 150, r: 106, ringMax: 40, barBase: 166, waveY: 120, art: { x: 220, y: 78, s: 80, rad: 12 }, card: { top: 172, left: 60, right: 60, align: 'center' } },
    compact: { cy: 112, r: 80, ringMax: 34, barBase: 196, waveY: 104, art: { x: 36, y: 236, s: 48, rad: 9 }, card: { top: 238, left: 96, right: 96, align: 'center' } },
    cover:   { cy: 122, r: 90, ringMax: 30, barBase: 196, waveY: 116, art: { x: 204, y: 66, s: 112, rad: 14 }, card: { top: 252, left: 40, right: 40, align: 'center' } },
    text:    { cy: 138, r: 100, ringMax: 42, barBase: 190, waveY: 120, art: null, card: { top: 112, left: 80, right: 80, align: 'center' } },
  };
  // The object every visualizer draws with.
  function make(layoutId, density) {
    const lay = LAYOUTS[layoutId] || LAYOUTS.centred;
    return { w: 520, h: 300, pad: 30, barMax: 128, cx: 260, cy: lay.cy, r: lay.r, ringMax: lay.ringMax, barBase: lay.barBase, waveY: lay.waveY,
      density: density || 1, s: Math.max(0.7, Math.min(1.2, lay.r / 106)), lay };
  }
  const api = { LAYOUTS, make };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SonaraLayouts = api;
})(this);
