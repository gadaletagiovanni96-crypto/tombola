'use strict';
/**
 * Generazione delle cartelle della tombola in "serie" da 6, come le cartelle vere:
 *  - ogni cartella ha 3 righe x 9 colonne, 5 numeri per riga (15 numeri);
 *  - la colonna 1 contiene 1-9, la 2 10-19, ..., la 9 80-90;
 *  - ogni colonna di una cartella ha da 1 a 3 numeri, ordinati dall'alto verso il basso;
 *  - le 6 cartelle di una serie contengono TUTTI i 90 numeri, ciascuno una sola volta.
 * Così due cartelle della stessa serie non hanno mai numeri in comune e non vincono insieme.
 */
const crypto = require('crypto');

const PRIZES = ['ambo', 'terno', 'quaterna', 'cinquina', 'tombola', 'tombolino'];
const PRIZE_LEVEL = { ambo: 2, terno: 3, quaterna: 4, cinquina: 5, tombola: 15, tombolino: 15 };

function rnd(n) {
  return crypto.randomInt(n);
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function columnNumbers(c) {
  const from = c === 0 ? 1 : c * 10;
  const to = c === 8 ? 90 : c * 10 + 9;
  const out = [];
  for (let n = from; n <= to; n++) out.push(n);
  return out;
}

/** Matrice 6x9: quanti numeri ha ogni cartella in ogni colonna (1..3, 15 per cartella). */
function columnCounts() {
  for (let attempt = 0; attempt < 1000; attempt++) {
    const counts = Array.from({ length: 6 }, () => Array(9).fill(1));
    const ticketLeft = Array(6).fill(6); // 15 - 9
    let ok = true;
    // colonne con più numeri prima (la 9 ne ha 11)
    const order = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]).sort((a, b) => columnNumbers(b).length - columnNumbers(a).length);
    for (const c of order) {
      let extras = columnNumbers(c).length - 6;
      while (extras > 0) {
        const candidates = [];
        for (let t = 0; t < 6; t++) {
          if (ticketLeft[t] > 0 && counts[t][c] < 3) {
            // pesa di più le cartelle che hanno più posti liberi
            for (let w = 0; w < ticketLeft[t]; w++) candidates.push(t);
          }
        }
        if (!candidates.length) { ok = false; break; }
        const t = candidates[rnd(candidates.length)];
        counts[t][c]++;
        ticketLeft[t]--;
        extras--;
      }
      if (!ok) break;
    }
    if (ok && ticketLeft.every((x) => x === 0)) return counts;
  }
  throw new Error('Impossibile generare la serie');
}

/** Dispone i numeri di una cartella su 3 righe da 5 dato il numero per colonna. */
function layoutRows(colCounts) {
  for (let attempt = 0; attempt < 1000; attempt++) {
    const grid = [Array(9).fill(false), Array(9).fill(false), Array(9).fill(false)];
    const rowLeft = [5, 5, 5];
    const cols = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]).sort((a, b) => colCounts[b] - colCounts[a]);
    let ok = true;
    for (const c of cols) {
      const k = colCounts[c];
      const rows = shuffle([0, 1, 2]).sort((a, b) => rowLeft[b] - rowLeft[a]).slice(0, k);
      if (rows.some((r) => rowLeft[r] <= 0)) { ok = false; break; }
      for (const r of rows) { grid[r][c] = true; rowLeft[r]--; }
    }
    if (ok && rowLeft.every((x) => x === 0)) return grid;
  }
  throw new Error('Impossibile disporre la cartella');
}

/** Genera una serie: array di 6 cartelle, ognuna è una matrice 3x9 (0 = casella vuota). */
function generateSeries() {
  const counts = columnCounts();
  // colsByTicket[t][c] = numeri (ordinati) della colonna c nella cartella t
  const colsByTicket = Array.from({ length: 6 }, () => []);
  for (let c = 0; c < 9; c++) {
    const nums = shuffle(columnNumbers(c));
    let p = 0;
    for (let t = 0; t < 6; t++) {
      colsByTicket[t][c] = nums.slice(p, p + counts[t][c]).sort((a, b) => a - b);
      p += counts[t][c];
    }
  }
  return colsByTicket.map((cols, t) => {
    const grid = layoutRows(counts[t]);
    const rows = [Array(9).fill(0), Array(9).fill(0), Array(9).fill(0)];
    for (let c = 0; c < 9; c++) {
      const nums = cols[c].slice();
      for (let r = 0; r < 3; r++) if (grid[r][c]) rows[r][c] = nums.shift();
    }
    return rows;
  });
}

function cardNumbers(rows) {
  return rows.flat().filter(Boolean);
}

/**
 * Verifica una cartella rispetto ai numeri estratti (in ordine di estrazione).
 * Restituisce, per ogni riga, quanti numeri sono usciti e quando (indice di estrazione)
 * è stato raggiunto ogni livello, così la regia può capire se la vincita è "vecchia".
 */
function checkCard(rows, drawn) {
  const pos = new Map(drawn.map((n, i) => [n, i]));
  const rowInfo = rows.map((row) => {
    const nums = row.filter(Boolean);
    const hitIdx = nums.filter((n) => pos.has(n)).map((n) => pos.get(n)).sort((a, b) => a - b);
    return {
      numbers: nums,
      hits: nums.filter((n) => pos.has(n)),
      count: hitIdx.length,
      // reachedAt[k] = indice di estrazione in cui la riga ha raggiunto k numeri
      reachedAt: hitIdx.reduce((acc, idx, i) => { acc[i + 1] = idx; return acc; }, {}),
    };
  });
  const allIdx = rows.flat().filter(Boolean).map((n) => (pos.has(n) ? pos.get(n) : null));
  const total = allIdx.filter((x) => x !== null).length;
  const bestRow = Math.max(...rowInfo.map((r) => r.count));
  const achievements = {};
  for (const p of PRIZES) {
    const lvl = PRIZE_LEVEL[p];
    if (lvl === 15) {
      if (total === 15) achievements[p] = { at: Math.max(...allIdx) };
    } else {
      const reached = rowInfo.filter((r) => r.count >= lvl).map((r) => ({ row: rowInfo.indexOf(r), at: r.reachedAt[lvl] }));
      if (reached.length) {
        reached.sort((a, b) => a.at - b.at);
        achievements[p] = { at: reached[0].at, row: reached[0].row };
      }
    }
  }
  return { rows: rowInfo, total, bestRow, achievements };
}

module.exports = { generateSeries, checkCard, cardNumbers, PRIZES, PRIZE_LEVEL, shuffle, rnd };
