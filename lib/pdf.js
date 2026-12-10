'use strict';
/**
 * PDF delle cartelle di carta, con gli stessi colori del tema delle cartelle digitali.
 * Formati: 3 cartelle grandi per foglio A4 (consigliato per giocare con i fagioli)
 * oppure 10 compatte (2 colonne x 5).
 */
const PDFDocument = require('pdfkit');
const decor = require('./decor');

const THEME_COLORS = {
  parrocchia: { bg: '#fffdf8', line: '#2f5d8a', text: '#2b2620', accent: '#2f5d8a' },
  classico: { bg: '#fffaf0', line: '#8a2a22', text: '#3a1410', accent: '#8a2a22' },
  natale: { bg: '#fffefa', line: '#2f6b45', text: '#1e2e23', accent: '#a8322d' },
  renne: { bg: '#fffcf5', line: '#8a5a36', text: '#2e1c10', accent: '#a8322d' },
  palline: { bg: '#fffcf3', line: '#1f5a3c', text: '#15281d', accent: '#b3282d' },
  babbo: { bg: '#fffcf7', line: '#b02a26', text: '#3a1210', accent: '#b02a26' },
  neve: { bg: '#ffffff', line: '#2b5c8f', text: '#142a42', accent: '#2b5c8f' },
  avvento: { bg: '#fffdfe', line: '#6b4a85', text: '#2e2238', accent: '#6b4a85' },
  mare: { bg: '#ffffff', line: '#2a7a9b', text: '#163039', accent: '#2a7a9b' },
  primavera: { bg: '#fffffb', line: '#5f7f3e', text: '#27321f', accent: '#5f7f3e' },
  elegante: { bg: '#fbf8f1', line: '#7d6a3c', text: '#1d1a12', accent: '#7d6a3c' },
};

const MM = 72 / 25.4;

function logoBuffer(dataUrl) {
  const m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(dataUrl || '');
  return m ? Buffer.from(m[2], 'base64') : null;
}

function mix(hex, amount) {
  // schiarisce un colore verso il bianco
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(c + (255 - c) * amount));
  return '#' + ch.map((c) => c.toString(16).padStart(2, '0')).join('');
}

/**
 * @param {object} opt { title, subtitle, theme, logo, gameId, partita, perPage: 3|10, cards: [{n, rows, name}] }
 * @returns {PDFDocument} stream da inviare in risposta
 */
function cardsPdf(opt) {
  const c = THEME_COLORS[opt.theme] || THEME_COLORS.parrocchia;
  const deco = decor.THEME_DECOR[opt.theme];
  const bold = 'Times-Bold';
  const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: `${opt.title} - cartelle`, Author: 'Tombola ibrida' } });
  const logo = logoBuffer(opt.logo);
  const pageW = 210 * MM;
  const pageH = 297 * MM;
  const margin = 10 * MM;
  const compact = opt.perPage === 10;
  const cols = compact ? 2 : 1;
  const rowsPerPage = compact ? 5 : 3;
  const gapX = 6 * MM;
  const gapY = compact ? 5 * MM : 8 * MM;
  const slotW = (pageW - 2 * margin - (cols - 1) * gapX) / cols;
  const slotH = (pageH - 2 * margin - (rowsPerPage - 1) * gapY) / rowsPerPage;

  const pad = compact ? 2.5 * MM : 4 * MM;
  const headH = compact ? 8 * MM : 13 * MM;
  const footH = compact ? 4 * MM : 6 * MM;
  const gridW = slotW - 2 * pad;
  const cell = Math.min(gridW / 9, (slotH - headH - footH - 2 * pad) / 3);
  const cardW = cell * 9 + 2 * pad;
  const cardH = cell * 3 + headH + footH + 2 * pad;

  opt.cards.forEach((card, i) => {
    const onPage = i % (cols * rowsPerPage);
    if (i > 0 && onPage === 0) doc.addPage();
    const col = onPage % cols;
    const row = Math.floor(onPage / cols);
    const x = margin + col * (slotW + gapX) + (slotW - cardW) / 2;
    const y = margin + row * (slotH + gapY) + (slotH - cardH) / 2;

    // fondo e bordo della cartella
    doc.save();
    doc.roundedRect(x, y, cardW, cardH, 3 * MM).fillAndStroke(c.bg, c.line);
    doc.lineWidth(compact ? 1.5 : 2.5).roundedRect(x, y, cardW, cardH, 3 * MM).stroke(c.line);
    doc.restore();

    // intestazione: logo, titolo, numero cartella
    let hx = x + pad;
    const hy = y + pad;
    if (logo) {
      try {
        doc.image(logo, hx, hy, { fit: [headH * 2.2, headH - 1.5 * MM], valign: 'center' });
        hx += headH * 2.2 + 2 * MM;
      } catch (e) { /* logo non supportato */ }
    }
    const numText = `N° ${card.n}`;
    const numSize = compact ? 12 : 20;
    doc.font(bold).fontSize(numSize);
    let numW = doc.widthOfString(numText);
    if (deco) {
      // illustrazione del tema accanto al numero della cartella
      const s = headH - (compact ? 1 * MM : 2 * MM);
      decor.drawPdf(doc, opt.theme, deco.icons[0], x + cardW - pad - numW - s - 1.5 * MM, hy - (compact ? 0.5 * MM : 0.8 * MM), s);
      numW += s + 2 * MM;
      doc.font(bold).fontSize(numSize);
    }
    doc.fillColor(c.accent).text(numText, x + cardW - pad - doc.widthOfString(numText), hy + (headH - 1.5 * MM - numSize) / 2 + 1, { lineBreak: false });
    const titleW = x + cardW - pad - numW - 3 * MM - hx;
    doc.fillColor(c.text).font(bold).fontSize(compact ? 9 : 15)
      .text(opt.title, hx, hy + (compact ? 0 : 1 * MM), { width: titleW, height: compact ? 11 : 18, ellipsis: true, lineBreak: false });
    const sub = [card.name, opt.subtitle].filter(Boolean).join(' · ');
    if (sub) {
      doc.font('Helvetica').fontSize(compact ? 6.5 : 9).fillColor(c.text)
        .text(sub, hx, hy + (compact ? 3.6 * MM : 6.5 * MM), { width: titleW, lineBreak: false, ellipsis: true });
    }

    // griglia 3x9
    const gx = x + pad;
    const gy = y + pad + headH;
    const empty = mix(c.line, 0.85);
    card.rows.forEach((r, ri) => {
      r.forEach((n, ci) => {
        const cx = gx + ci * cell;
        const cy = gy + ri * cell;
        if (!n) {
          doc.rect(cx, cy, cell, cell).fill(deco ? mix(c.line, 0.94) : empty);
          if (deco) {
            // nelle caselle vuote le illustrazioni del tema, a rotazione
            const k = ri * 9 + ci;
            const icon = deco.icons[k % 3 === 0 ? 1 : k % 4 === 1 ? 2 : 0];
            decor.drawPdf(doc, opt.theme, icon, cx + cell * 0.18, cy + cell * 0.18, cell * 0.64, 0.4);
          }
        }
        else {
          doc.fillColor(c.text).font(bold).fontSize(cell * 0.55);
          const s = String(n);
          const w = doc.widthOfString(s);
          doc.text(s, cx + (cell - w) / 2, cy + cell * 0.24, { lineBreak: false });
        }
      });
    });
    doc.lineWidth(0.8).strokeColor(c.line);
    for (let k = 0; k <= 9; k++) doc.moveTo(gx + k * cell, gy).lineTo(gx + k * cell, gy + 3 * cell);
    for (let k = 0; k <= 3; k++) doc.moveTo(gx, gy + k * cell).lineTo(gx + 9 * cell, gy + k * cell);
    doc.stroke();
    doc.lineWidth(compact ? 1.4 : 2).rect(gx, gy, 9 * cell, 3 * cell).stroke(c.line);

    // piè di pagina
    doc.font('Helvetica').fontSize(compact ? 5.5 : 7.5).fillColor(c.line)
      .text(`Partita ${opt.partita} · codice ${opt.gameId} · cartella valida solo per questa partita`, gx, gy + 3 * cell + (compact ? 1 * MM : 1.6 * MM), { width: 9 * cell, align: 'center', lineBreak: false });
  });

  if (!opt.cards.length) doc.font('Helvetica').fontSize(14).text('Nessuna cartella', 50, 50);
  doc.end();
  return doc;
}

module.exports = { cardsPdf, THEME_COLORS };
