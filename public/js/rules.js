/*
 * Regole dei premi di riga, condivise da server (require) e browser (window.RULES).
 *
 * Regola normale: una riga può vincere premi successivi (ambo, poi terno, ...), ma mai lo stesso due volte.
 *
 * "Regola delle righe" (attivabile dalla regia): una riga che ha appena vinto un premio NON può vincere
 * il premio immediatamente successivo, ma quello dopo sì:
 *   riga con ambo  -> niente terno, può fare quaterna;
 *   riga con terno -> niente quaterna, può fare cinquina; e così via.
 * Le altre righe della stessa cartella restano libere: possono fare di nuovo ambo (se ce n'è ancora uno
 * in palio) oppure il giocatore può non ritirare l'ambo per tenersi la riga buona per il terno.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RULES = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const ROW_PRIZES = { ambo: 2, terno: 3, quaterna: 4, cinquina: 5 };
  const NAME = { 2: 'ambo', 3: 'terno', 4: 'quaterna', 5: 'cinquina' };
  const ART = { 2: "l'ambo", 3: 'il terno', 4: 'la quaterna', 5: 'la cinquina' };

  /** Livello più alto già vinto da ogni riga della cartella (0 = nessuno). */
  function rowLevels(cardNo, prizes) {
    const lv = [0, 0, 0];
    (prizes || []).forEach((p) => {
      if (p.card === cardNo && ROW_PRIZES[p.type] && p.row !== undefined && p.row !== null) {
        lv[p.row] = Math.max(lv[p.row], ROW_PRIZES[p.type]);
      }
    });
    return lv;
  }

  /**
   * Può la riga (con `count` numeri usciti e livello già vinto `won`) prendere il premio `type`?
   * Restituisce { ok, reason }.
   */
  function rowCan(type, count, won, rowRule) {
    const L = ROW_PRIZES[type];
    if (!L) return { ok: false, reason: '' };
    if (count < L) return { ok: false, reason: `ha solo ${count} numeri` };
    if (won >= L) return { ok: false, reason: `ha già vinto ${ART[won]}` };
    if (rowRule && won === L - 1) {
      const next = NAME[L + 1];
      return { ok: false, reason: `ha vinto ${ART[won]}: niente ${type}${next ? `, può fare ${ART[L + 1]}` : ''}` };
    }
    return { ok: true, reason: '' };
  }

  /**
   * Opzioni di vincita per ogni premio di riga.
   * counts: numeri usciti per riga; reachedAt[r][k]: indice di estrazione in cui la riga r ha raggiunto k numeri (facoltativo).
   */
  function rowOptions(cardNo, counts, prizes, rowRule, reachedAt) {
    const won = rowLevels(cardNo, prizes);
    const out = {};
    Object.keys(ROW_PRIZES).forEach((type) => {
      out[type] = counts.map((count, row) => {
        const can = rowCan(type, count, won[row], rowRule);
        const at = reachedAt && reachedAt[row] ? reachedAt[row][ROW_PRIZES[type]] : undefined;
        return { row, count, won: won[row], ok: can.ok, reason: can.reason, at };
      }).filter((o) => o.count >= ROW_PRIZES[type] || o.won);
    });
    return out;
  }

  return { ROW_PRIZES, NAME, ART, rowLevels, rowCan, rowOptions };
});
