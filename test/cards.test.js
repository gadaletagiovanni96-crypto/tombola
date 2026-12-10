'use strict';
const assert = require('assert');
const { generateSeries, checkCard } = require('../lib/cards');

for (let i = 0; i < 2000; i++) {
  const series = generateSeries();
  assert.strictEqual(series.length, 6);
  const all = [];
  for (const rows of series) {
    assert.strictEqual(rows.length, 3);
    for (const row of rows) {
      assert.strictEqual(row.length, 9);
      assert.strictEqual(row.filter(Boolean).length, 5, '5 numeri per riga');
    }
    for (let c = 0; c < 9; c++) {
      const col = rows.map((r) => r[c]).filter(Boolean);
      assert.ok(col.length >= 1 && col.length <= 3, 'da 1 a 3 numeri per colonna');
      const lo = c === 0 ? 1 : c * 10, hi = c === 8 ? 90 : c * 10 + 9;
      col.forEach((n) => assert.ok(n >= lo && n <= hi, 'numero nella decina giusta'));
      for (let k = 1; k < col.length; k++) assert.ok(col[k] > col[k - 1], 'colonna ordinata');
    }
    all.push(...rows.flat().filter(Boolean));
  }
  assert.strictEqual(all.length, 90);
  assert.strictEqual(new Set(all).size, 90, 'la serie copre 1-90 una volta sola');
}

const card = [
  [1, 0, 22, 0, 41, 0, 63, 0, 85],
  [0, 12, 0, 35, 48, 57, 0, 77, 0],
  [5, 0, 28, 39, 0, 0, 69, 0, 90],
];
let r = checkCard(card, [50, 1, 22, 12]);
assert.deepStrictEqual(r.achievements.ambo, { at: 2, row: 0 });
assert.ok(!r.achievements.terno);
r = checkCard(card, [1, 22, 41, 63, 85]);
assert.ok(r.achievements.cinquina);
r = checkCard(card, card.flat().filter(Boolean));
assert.ok(r.achievements.tombola);
console.log('OK: 2000 serie valide, verifica vincite corretta');
