'use strict';
/**
 * Illustrazioni natalizie vettoriali (renne, cappelli di Babbo Natale, palline, agrifoglio,
 * fiocchi di neve, stelle, alberelli). Sono disegnate in un riquadro 100x100 e usate
 * sia come SVG (tombolone e cellulari) sia direttamente nel PDF delle cartelle di carta,
 * così carta e schermo hanno lo stesso aspetto.
 */

// Colori delle illustrazioni per ciascun tema decorato
const PALETTES = {
  renne: { red: '#c0392b', gold: '#d9a93f', white: '#ffffff', brown: '#8a5a36', dark: '#3f2717', tan: '#e8c99c', green: '#2f6b45', flake: '#9db7cc', leaf: '#2f6b45' },
  palline: { red: '#b3282d', gold: '#d8b45a', white: '#ffffff', brown: '#7a4a2b', dark: '#2a1a10', tan: '#e8c99c', green: '#1f6b43', flake: '#f4ecd8', leaf: '#2e7d4f' },
  babbo: { red: '#c62828', gold: '#e0b44c', white: '#ffffff', brown: '#7a4a2b', dark: '#2a1a10', tan: '#e8c99c', green: '#2f6b45', flake: '#ffffff', leaf: '#2f6b45' },
  neve: { red: '#c0392b', gold: '#d9a93f', white: '#ffffff', brown: '#7a5236', dark: '#1e3550', tan: '#e8c99c', green: '#2e6b5a', flake: '#6f9cc7', leaf: '#2e6b5a' },
};

// Quali illustrazioni usa ogni tema: [cella vuota 1, 2, 3], "topper" sopra la pallina dell'ultimo numero
const THEME_DECOR = {
  renne: { icons: ['renna', 'fiocco', 'agrifoglio', 'stella'], topper: 'corna' },
  palline: { icons: ['pallina', 'pallina2', 'agrifoglio', 'stella'], topper: 'gancio' },
  babbo: { icons: ['cappello', 'fiocco', 'agrifoglio', 'pallina'], topper: 'cappello' },
  neve: { icons: ['fiocco', 'albero', 'stella', 'fiocco2'], topper: 'fiocco' },
};

const circle = (cx, cy, r) => `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`;

function starPath(cx, cy, R, r, points = 5) {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const rad = i % 2 ? r : R;
    d += `${i ? 'L' : 'M'}${(cx + rad * Math.cos(a)).toFixed(1)} ${(cy + rad * Math.sin(a)).toFixed(1)} `;
  }
  return d + 'Z';
}

function flakePath(R = 40) {
  let d = '';
  const p = (a, r) => [(50 + r * Math.cos(a)).toFixed(1), (50 + r * Math.sin(a)).toFixed(1)];
  for (let k = 0; k < 6; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 3;
    d += `M50 50 L${p(a, R).join(' ')} `;
    for (const [at, len] of [[R * 0.45, R * 0.28], [R * 0.72, R * 0.2]]) {
      const [bx, by] = p(a, at);
      for (const s of [-1, 1]) {
        const b = a + s * (Math.PI / 4);
        d += `M${bx} ${by} L${(+bx + len * Math.cos(b)).toFixed(1)} ${(+by + len * Math.sin(b)).toFixed(1)} `;
      }
    }
  }
  return d.trim();
}

/** Ogni forma: { d, fill } oppure { d, stroke, w }; o = opacità */
function shapes(name, c) {
  switch (name) {
    case 'pallina':
    case 'pallina2': {
      const main = name === 'pallina' ? c.red : c.gold;
      const band = name === 'pallina' ? c.gold : c.red;
      return [
        { d: circle(50, 8, 4.5), stroke: c.gold, w: 2.5 },
        { d: 'M41 12 H59 V22 H41 Z', fill: c.gold },
        { d: 'M44 12 V22 M50 12 V22 M56 12 V22', stroke: c.dark, w: 0.8, o: 0.35 },
        { d: circle(50, 59, 37), fill: main },
        { d: 'M15 52 Q50 64 85 52 L86 63 Q50 75 14 63 Z', fill: band },
        { d: circle(32, 62.5, 2.6) + circle(50, 66, 2.6) + circle(68, 62.5, 2.6), fill: main },
        { d: circle(35, 42, 7), fill: c.white, o: 0.5 },
        { d: circle(29, 52, 2.5), fill: c.white, o: 0.45 },
      ];
    }
    case 'gancio':
      return [
        { d: 'M50 4 C60 4 62 18 50 18', stroke: c.gold, w: 4 },
        { d: 'M32 22 H68 V44 H32 Z', fill: c.gold },
        { d: 'M38 22 V44 M44 22 V44 M50 22 V44 M56 22 V44 M62 22 V44', stroke: c.dark, w: 1.2, o: 0.3 },
      ];
    case 'cappello':
      return [
        { d: 'M18 78 C22 50 34 22 58 14 C72 10 84 20 88 38 L80 42 C76 32 70 28 66 30 C64 46 68 64 74 78 Z', fill: c.red },
        { d: 'M58 14 C72 10 84 20 88 38 L82 41 C78 28 70 22 60 22 Z', fill: c.dark, o: 0.15 },
        { d: 'M12 70 H78 A9 9 0 0 1 78 88 H12 A9 9 0 0 1 12 70 Z', fill: c.white },
        { d: 'M16 76 H74', stroke: c.flake === '#ffffff' ? '#dddddd' : c.flake, w: 1.2, o: 0.6 },
        { d: circle(86, 44, 9.5), fill: c.white },
      ];
    case 'renna':
      return [
        { d: 'M40 36 C32 28 28 18 30 6 M31 20 C25 18 20 14 18 8 M33 28 C27 28 22 26 17 22', stroke: c.dark, w: 4.2 },
        { d: 'M60 36 C68 28 72 18 70 6 M69 20 C75 18 80 14 82 8 M67 28 C73 28 78 26 83 22', stroke: c.dark, w: 4.2 },
        { d: 'M37 43 C25 42 16 36 13 31 C22 28 32 32 39 38 Z', fill: c.brown },
        { d: 'M63 43 C75 42 84 36 87 31 C78 28 68 32 61 38 Z', fill: c.brown },
        { d: 'M50 30 C64 30 70 42 68 56 C66 72 60 88 50 90 C40 88 34 72 32 56 C30 42 36 30 50 30 Z', fill: c.brown },
        { d: 'M50 64 C60 64 64 72 62 80 C60 88 54 93 50 93 C46 93 40 88 38 80 C36 72 40 64 50 64 Z', fill: c.tan },
        { d: circle(42, 52, 3.6) + circle(58, 52, 3.6), fill: c.dark },
        { d: circle(43, 51, 1.1) + circle(59, 51, 1.1), fill: c.white },
        { d: circle(50, 74, 7.5), fill: c.red },
        { d: circle(47.5, 71.5, 2.2), fill: c.white, o: 0.7 },
        { d: 'M44 85 Q50 89 56 85', stroke: c.dark, w: 1.8 },
      ];
    case 'corna':
      return [
        { d: 'M38 46 C28 36 24 22 27 6 M28 24 C21 21 15 16 13 8 M31 35 C23 35 16 31 10 26', stroke: c.brown, w: 5.5 },
        { d: 'M62 46 C72 36 76 22 73 6 M72 24 C79 21 85 16 87 8 M69 35 C77 35 84 31 90 26', stroke: c.brown, w: 5.5 },
      ];
    case 'agrifoglio':
      return [
        { d: 'M50 56 C42 44 30 36 10 34 C15 40 11 44 15 48 C20 50 17 56 23 58 C29 58 29 64 35 65 C41 63 44 61 50 56 Z', fill: c.leaf },
        { d: 'M50 56 C58 44 70 36 90 34 C85 40 89 44 85 48 C80 50 83 56 77 58 C71 58 71 64 65 65 C59 63 56 61 50 56 Z', fill: c.leaf },
        { d: 'M50 56 C40 48 28 42 16 38 M50 56 C60 48 72 42 84 38', stroke: c.dark, w: 1, o: 0.3 },
        { d: circle(43, 60, 7.5) + circle(57, 60, 7.5) + circle(50, 69, 7.5), fill: c.red },
        { d: circle(41, 58, 2) + circle(55, 58, 2) + circle(48, 67, 2), fill: c.white, o: 0.6 },
      ];
    case 'stella':
      return [
        { d: starPath(50, 52, 42, 18), fill: c.gold },
        { d: starPath(50, 52, 22, 9.5), fill: c.white, o: 0.3 },
      ];
    case 'fiocco':
      return [{ d: flakePath(42), stroke: c.flake, w: 4.5 }];
    case 'fiocco2':
      return [{ d: flakePath(30), stroke: c.flake, w: 4 }, { d: circle(50, 50, 6), fill: c.flake }];
    case 'albero':
      return [
        { d: 'M50 6 L72 38 H60 L80 64 H64 L86 88 H14 L36 64 H20 L40 38 H28 Z', fill: c.green },
        { d: 'M44 88 H56 V97 H44 Z', fill: c.brown },
        { d: circle(44, 30, 3) + circle(58, 50, 3.4) + circle(38, 56, 3.4) + circle(62, 76, 3.6) + circle(32, 80, 3.6) + circle(50, 70, 3), fill: c.red },
        { d: starPath(50, 8, 8, 3.5), fill: c.gold },
      ];
    default:
      return [];
  }
}

const ICONS = ['pallina', 'pallina2', 'gancio', 'cappello', 'renna', 'corna', 'agrifoglio', 'stella', 'fiocco', 'fiocco2', 'albero'];

function shapesSvg(list) {
  return list.map((s) => s.fill
    ? `<path d="${s.d}" fill="${s.fill}"${s.o != null ? ` fill-opacity="${s.o}"` : ''}/>`
    : `<path d="${s.d}" fill="none" stroke="${s.stroke}" stroke-width="${s.w}" stroke-linecap="round" stroke-linejoin="round"${s.o != null ? ` stroke-opacity="${s.o}"` : ''}/>`).join('');
}

/** SVG di una singola illustrazione */
function iconSvg(theme, name, opacity = 1) {
  const c = PALETTES[theme] || PALETTES.renne;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g opacity="${opacity}">${shapesSvg(shapes(name, c))}</g></svg>`;
}

/** Motivo di sfondo ripetibile con le illustrazioni del tema sparse e ruotate */
function patternSvg(theme) {
  const c = PALETTES[theme] || PALETTES.renne;
  const icons = (THEME_DECOR[theme] || THEME_DECOR.renne).icons;
  const spots = [[20, 18, 54, -12], [168, 30, 40, 18], [96, 112, 62, 8], [10, 196, 42, 22], [196, 176, 56, -16], [262, 92, 38, -6], [250, 252, 46, 14], [120, 250, 34, -20]];
  const g = spots.map(([x, y, s, r], i) => `<g transform="translate(${x} ${y}) rotate(${r} ${s / 2} ${s / 2}) scale(${s / 100})">${shapesSvg(shapes(icons[i % icons.length], c))}</g>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">${g}</svg>`;
}

/** Disegna un'illustrazione in un PDF (pdfkit) */
function drawPdf(doc, theme, name, x, y, size, opacity = 1) {
  const c = PALETTES[theme] || PALETTES.renne;
  doc.save();
  doc.translate(x, y).scale(size / 100);
  for (const s of shapes(name, c)) {
    const o = (s.o != null ? s.o : 1) * opacity;
    if (s.fill) doc.path(s.d).fillOpacity(o).fill(s.fill);
    else doc.path(s.d).lineWidth(s.w).lineCap('round').lineJoin('round').strokeOpacity(o).stroke(s.stroke);
  }
  doc.restore();
}

module.exports = { PALETTES, THEME_DECOR, ICONS, iconSvg, patternSvg, drawPdf };
