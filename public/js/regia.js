(function () {
  const id = T.gameId();
  const key = T.getKey(id);
  const $ = (s) => document.querySelector(s);
  if (!key) { location.href = `/g/${id}`; return; }
  let state = null;
  let adm = null;
  let lastVerified = null;
  const api = (method, path, body) => T.api(method, `/api/games/${id}${path}`, body, key);
  const act = (method, path, body) => api(method, path, body).catch((e) => { T.toast(e.message); throw e; });
  const quiet = (p) => p.catch(() => {});

  $('#code').textContent = id;
  $('#devlink').textContent = `${location.host}/g/${id}`;
  $('#devlink').href = `/g/${id}`;
  $('#btn-here').href = `/tombolone/${id}`;
  $('#btn-print').href = `/stampa/${id}`;
  $('#btn-print2').href = `/stampa/${id}`;

  // ---------------------------------------------------------------- schede
  function showTab(name) {
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.id === 'view-' + name));
    history.replaceState(null, '', '#' + name);
  }
  document.querySelectorAll('#tabs button').forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));
  if (['giocatori', 'impostazioni'].includes(location.hash.slice(1))) showTab(location.hash.slice(1));
  // le schede restano attaccate sotto la barra superiore
  new ResizeObserver(() => document.documentElement.style.setProperty('--topbar-h', $('#topbar').offsetHeight + 'px')).observe($('#topbar'));

  // ---------------------------------------------------------------- proiettore
  // Apre il tombolone in una nuova finestra; se il browser lo permette la mette sul secondo schermo.
  async function project() {
    let features = 'popup,width=1280,height=720';
    if ('getScreenDetails' in window) {
      try {
        const sd = await window.getScreenDetails();
        const ext = sd.screens.find((s) => s !== sd.currentScreen) || null;
        if (ext) features = `popup,left=${ext.availLeft},top=${ext.availTop},width=${ext.availWidth},height=${ext.availHeight}`;
      } catch (e) { /* permesso negato: finestra normale */ }
    }
    const w = window.open(`/tombolone/${id}?proietta=1`, `tombolone-${id}`, features);
    if (!w) return T.toast('Il browser ha bloccato la finestra: consenti i popup per questo sito');
    T.toast('Sposta la finestra sul proiettore (se serve) e clicca “Avvia proiezione”', 6000);
  }
  $('#btn-proj').onclick = project;
  $('#btn-proj2').onclick = project;
  $('#btn-qr').onclick = () => quiet(act('POST', '/display', { type: 'qr' }));
  // ---------------------------------------------------------------- messaggio sul proiettore
  // Finestra dentro la pagina: confirm/prompt del browser farebbero uscire il tombolone dallo schermo intero.
  const PRESETS = ['Pausa! Si riprende tra 5 minuti', 'Si comincia tra poco: prendete la cartella!', 'Ultimo giro!', 'Silenzio, si estrae…', 'Grazie a tutti e buon Natale!'];
  function setMessage(text) {
    return act('POST', '/display', { type: 'message', value: text || '' }).then(() => {
      if (state) state.message = text || null;
      renderMessage();
      T.toast(text ? 'Messaggio sul proiettore' : 'Messaggio tolto');
    }).catch(() => {});
  }
  function openMessage() {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    const current = (state && state.message) || '';
    bg.innerHTML = `<div class="modal msg-modal" role="dialog" aria-modal="true">
      <h2>💬 Messaggio sul proiettore</h2>
      <label for="msg-in">Testo (massimo 200 caratteri)</label>
      <textarea id="msg-in" maxlength="200" placeholder="Scrivi qui il messaggio…">${T.esc(current)}</textarea>
      <div class="msg-presets">${PRESETS.map((p) => `<button type="button" class="btn-sm" data-p="${T.esc(p)}">${T.esc(p)}</button>`).join('')}</div>
      <div class="msg-preview" id="msg-prev"></div>
      <div class="dialog-actions">
        ${current ? '<button type="button" class="btn-danger" data-a="off">✕ Togli messaggio</button><span style="flex:1"></span>' : ''}
        <button type="button" class="btn-secondary" data-a="cancel">Annulla</button>
        <button type="button" data-a="show">Mostra sul proiettore</button>
      </div></div>`;
    document.body.appendChild(bg);
    const ta = bg.querySelector('#msg-in');
    const prev = () => (bg.querySelector('#msg-prev').textContent = ta.value.trim());
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey, true); };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key === 'Enter' && !e.shiftKey && e.target === ta) { e.preventDefault(); show(); }
    };
    const show = () => { const t = ta.value.trim(); if (!t) { ta.focus(); return T.toast('Scrivi un messaggio'); } close(); setMessage(t); };
    ta.oninput = prev; prev();
    bg.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { ta.value = b.dataset.p; prev(); ta.focus(); }));
    bg.querySelector('[data-a="show"]').onclick = show;
    bg.querySelector('[data-a="cancel"]').onclick = close;
    const off = bg.querySelector('[data-a="off"]');
    if (off) off.onclick = () => { close(); setMessage(''); };
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
    document.addEventListener('keydown', onKey, true);
    ta.focus(); ta.select();
  }
  function renderMessage() {
    const m = state && state.message;
    $('#msg-live').classList.toggle('hidden', !m);
    $('#msg-live-text').textContent = m || '';
    $('#btn-msg').classList.toggle('on', !!m);
  }
  $('#btn-msg').onclick = openMessage;
  $('#btn-msg-edit').onclick = openMessage;
  $('#btn-msg-off').onclick = () => setMessage('');
  $('#btn-reload').onclick = () => quiet(act('POST', '/display', { type: 'reload' }).then(() => T.toast('Proiettori ricaricati')));
  $('#btn-custom').onclick = () => T.openCustomize(id, key, state, (s) => { state = s; render(); });

  // ---------------------------------------------------------------- estrazione
  const mini = $('#mini');
  for (let n = 1; n <= 90; n++) {
    const d = document.createElement('div');
    d.textContent = n;
    d.dataset.n = n;
    d.onclick = () => {
      if (state.drawn.includes(n)) {
        T.confirm({ title: `Annullare il ${n}?`, text: `Il ${n} verrà tolto dal tombolone e dai numeri estratti.`, ok: `Annulla il ${n}`, cancel: 'Lascia', danger: true })
          .then((ok) => ok && quiet(act('POST', '/undraw', { number: n })));
      }
      else quiet(act('POST', '/draw', { number: n }));
    };
    mini.appendChild(d);
  }
  document.querySelectorAll('#mode button').forEach((b) => (b.onclick = () => quiet(act('POST', '/settings', { mode: b.dataset.mode }))));
  $('#btn-draw').onclick = () => quiet(act('POST', '/draw', {}));
  $('#btn-auto').onclick = () => quiet(act('POST', '/auto', { on: !state.auto }));
  $('#interval').onchange = (e) => quiet(act('POST', '/settings', { autoInterval: Number(e.target.value) }));
  const markNum = () => {
    const n = parseInt($('#num-in').value, 10);
    if (!n) return;
    act('POST', '/draw', { number: n }).then(() => { $('#num-in').value = ''; $('#num-in').focus(); }).catch(() => $('#num-in').select());
  };
  $('#btn-num').onclick = markNum;
  $('#num-in').onkeydown = (e) => { if (e.key === 'Enter') markNum(); };
  const undo = () => {
    const last = state.drawn[state.drawn.length - 1];
    if (last) T.confirm({ title: `Annullare l'ultimo numero (${last})?`, text: `Il ${last} verrà tolto dal tombolone.`, ok: `Annulla il ${last}`, cancel: 'Lascia', danger: true })
      .then((ok) => ok && quiet(act('POST', '/undraw', {})));
  };
  $('#btn-undo').onclick = undo;
  $('#btn-undo2').onclick = undo;

  // ---------------------------------------------------------------- verifica
  const EMPTY = '<div class="empty-state"><div class="big">🎟️</div>Quando un ragazzo si avvicina, scrivi il <b>numero della sua cartella</b><br>(oppure il suo nome) e premi Invio.</div>';
  $('#v-out').innerHTML = EMPTY;

  // si può scrivere il numero della cartella oppure il nome del ragazzo
  function verifyInput() {
    const v = $('#v-card').value.trim();
    if (!v) return;
    if (/^\d+$/.test(v)) return verify(v);
    const q = v.toLowerCase();
    const found = [];
    (adm ? adm.players : []).forEach((p) => { if ((p.name || '').toLowerCase().includes(q)) p.cards.forEach((n) => found.push({ n, name: p.name, type: '📱' })); });
    (adm ? adm.paperLots : []).forEach((l) => { if ((l.label || '').toLowerCase().includes(q)) l.cards.forEach((n) => found.push({ n, name: l.label, type: '🧾' })); });
    lastVerified = null;
    if (found.length === 1) return verify(found[0].n);
    $('#v-out').innerHTML = found.length
      ? `<p class="muted" style="margin:.9rem 0 0">Trovati ${found.length} giocatori: scegli quello giusto.</p><div class="matches">${found.slice(0, 12).map((f) =>
        `<button class="btn-secondary" data-v="${f.n}"><span>${f.type} ${T.esc(f.name)}</span><span>cartella <b>${f.n}</b></span></button>`).join('')}</div>`
      : `<div class="verdict no"><span class="ico">🔎</span><div>Nessun giocatore con il nome “${T.esc(v)}”</div></div>`;
    $('#v-out').querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => verify(b.dataset.v)));
  }

  async function verify(n) {
    n = parseInt(n, 10);
    if (!n) return;
    showTab('gioco');
    $('#v-card').value = n;
    lastVerified = n;
    try {
      showVerify(await api('GET', `/verify/${n}`));
    } catch (e) {
      lastVerified = null;
      $('#v-out').innerHTML = `<div class="verdict no"><span class="ico">⛔</span><div>${T.esc(e.message)}</div></div>`;
    }
  }
  $('#btn-verify').onclick = verifyInput;
  $('#v-card').onkeydown = (e) => { if (e.key === 'Enter') verifyInput(); };

  const verdictBox = (cls, ico, title, sub) => `<div class="verdict ${cls}"><span class="ico">${ico}</span><div>${title}${sub ? `<small>${sub}</small>` : ''}</div></div>`;

  function showVerify(r) {
    const out = $('#v-out');
    const np = r.nextPrize;
    const lastIdx = r.drawnCount - 1;
    const isRow = (p) => !!RULES.ROW_PRIZES[p];
    const P = (p) => T.PRIZE_LABEL[p].toUpperCase();
    const fa = (at) => (at < lastIdx ? `fatto ${lastIdx - at} estrazioni fa, col ${state.drawn[at]}` : `col ${state.drawn[at]}, l'ultimo numero uscito`);

    // esito sul premio in palio, in evidenza
    let verdict;
    if (!np) verdict = verdictBox('warn', 'ℹ️', 'Tutti i premi sono già stati assegnati');
    else if (isRow(np)) {
      const ok = r.options[np].filter((o) => o.ok).sort((a, b) => a.at - b.at);
      const blocked = r.options[np].filter((o) => !o.ok && o.count >= RULES.ROW_PRIZES[np]);
      if (ok.length) {
        const a = ok[0];
        verdict = a.at < lastIdx
          ? verdictBox('warn', '⚠️', `${P(np)} valido sulla riga ${a.row + 1}, ma non è dell'ultimo numero`, fa(a.at))
          : verdictBox('yes', '✅', `${P(np)} VALIDO · riga ${a.row + 1}`, fa(a.at));
      } else if (blocked.length) {
        verdict = verdictBox('no', '❌', `Niente ${T.PRIZE_LABEL[np].toLowerCase()}`, blocked.map((o) => `Riga ${o.row + 1}: ${T.esc(o.reason)}`).join(' · '));
      } else verdict = verdictBox('no', '❌', `Niente ${T.PRIZE_LABEL[np].toLowerCase()} su questa cartella`);
    } else if (r.achievements[np]) {
      const a = r.achievements[np];
      verdict = a.at < lastIdx
        ? verdictBox('warn', '⚠️', `${P(np)} valida, ma non è dell'ultimo numero`, fa(a.at))
        : verdictBox('yes', '✅', `${P(np)} VALIDA!`, fa(a.at));
    } else verdict = verdictBox('no', '❌', `Niente ${T.PRIZE_LABEL[np].toLowerCase()} su questa cartella`);

    // dettaglio di tutte le combinazioni, con i pulsanti per assegnare
    const wonCount = {};
    state.prizes.forEach((p) => { wonCount[p.type] = (wonCount[p.type] || 0) + 1; });
    const when = (at) => (at === undefined ? '' : `col ${state.drawn[at]} (${at + 1}° estratto)${at < lastIdx ? ` · ${lastIdx - at} estrazioni fa` : ' · ultimo numero'}`);
    const btn = (p, row) => {
      const full = (wonCount[p] || 0) >= (state.prizeCount[p] || 1);
      return `<button class="btn-sm ${p === np ? '' : 'btn-secondary'}" data-prize="${p}" ${row !== undefined ? `data-row="${row}"` : ''}>${full ? 'Assegna ex aequo' : `Assegna ${T.PRIZE_LABEL[p].toLowerCase()}`}</button>`;
    };
    const items = state.enabledPrizes.map((p) => {
      if (isRow(p)) {
        const opts = (r.options[p] || []).filter((o) => o.count >= RULES.ROW_PRIZES[p]);
        if (!opts.length) return '';
        return `<div class="it ${opts.some((o) => o.ok) ? 'ok' : 'blocked'}"><b>${T.PRIZE_LABEL[p]}</b><div class="opts">${opts.map((o) => `
          <div class="opt"><span class="r">Riga ${o.row + 1}</span><span>${o.ok ? when(o.at) : '🚫 ' + T.esc(o.reason)}</span>${o.ok ? btn(p, o.row) : ''}</div>`).join('')}</div></div>`;
      }
      const a = r.achievements[p];
      if (!a || (p === 'tombolino' && !r.achievements.tombola)) return '';
      const has = r.alreadyWon.includes(p);
      return `<div class="it ${a.at < lastIdx ? 'late' : 'ok'}"><div class="single"><b>${T.PRIZE_LABEL[p]}</b><span>${when(a.at)}</span>${has ? '<span class="tag">🏆 già assegnata</span>' : btn(p)}</div></div>`;
    }).join('');

    out.innerHTML = verdict
      + (r.rowRule ? '<p class="muted" style="margin:.4rem 0 0;font-size:.8rem">Regola delle righe attiva</p>' : '')
      + '<div class="verify-card"></div>'
      + `<div class="ach">${items || '<p class="muted" style="margin:0">Nessuna combinazione vincente al momento.</p>'}</div>`;
    const el = T.renderCard({ n: r.n, rows: r.rows }, { drawn: new Set(state.drawn), statusFrom: 'drawn', rowsWon: r.rowsWon, rowRule: r.rowRule, label: `${r.type === 'carta' ? '🧾 carta' : '📱 telefono'}${r.name ? ' · ' + r.name : ''}` });
    out.querySelector('.verify-card').appendChild(el);
    out.querySelectorAll('[data-prize]').forEach((b) => (b.onclick = async () => {
      const body = { type: b.dataset.prize, card: r.n };
      if (b.dataset.row !== undefined) body.row = Number(b.dataset.row);
      try {
        await act('POST', '/prize', body);
        T.toast(`🏆 ${T.PRIZE_LABEL[body.type]} assegnato alla cartella ${r.n}${body.row !== undefined ? ' (riga ' + (body.row + 1) + ')' : ''}`);
        verify(r.n);
      } catch (e) { /* già segnalato */ }
    }));
  }

  // ---------------------------------------------------------------- mani e partite
  $('#btn-round').onclick = async () => {
    if (!(await T.confirm({ title: 'Nuova mano', items: ['Tombolone e premi vengono azzerati', 'I ragazzi TENGONO la stessa cartella (vengono tolti solo i segnalini)'], ok: 'Inizia la nuova mano' }))) return;
    await quiet(act('POST', '/new-round'));
    lastVerified = null;
    $('#v-out').innerHTML = EMPTY;
    loadAdmin();
  };
  $('#btn-game').onclick = async () => {
    if (!(await T.confirm({ title: 'Nuova partita', danger: true, ok: 'Inizia la nuova partita', items: [
      'Tombolone e premi azzerati',
      'Tutti i telefoni escono e i ragazzi devono rientrare scrivendo di nuovo il nome',
      'Le cartelle vengono rigenerate e la numerazione riparte da 1',
      'Le cartelle di carta vecchie non valgono più: vanno stampate di nuovo'] }))) return;
    try {
      const r = await act('POST', '/new-game', {});
      lastVerified = null;
      $('#v-out').innerHTML = EMPTY;
      T.toast(`Partita ${r.partita} pronta! Mostra il QR per far rientrare i ragazzi`, 6000);
      await loadAdmin();
    } catch (e) { /* già segnalato */ }
  };

  // ---------------------------------------------------------------- impostazioni
  const setting = (elId, field, onMsg, offMsg) => {
    $(elId).onchange = (e) => {
      const on = e.target.checked;
      act('POST', '/settings', { [field]: on })
        .then(() => T.toast(on ? onMsg : offMsg))
        .catch(() => { e.target.checked = !on; });
    };
  };
  setting('#rowrule', 'rowRule', 'Regola delle righe attiva', 'Regola delle righe disattivata');
  setting('#tombolino', 'tombolino', 'Tombolino attivo', 'Tombolino disattivato');
  setting('#joinopen', 'joinOpen', 'Iscrizioni aperte', 'Iscrizioni chiuse');

  // ---------------------------------------------------------------- rendering
  function render() {
    if (!state) return;
    T.applyConfig(id, state.config);
    renderMessage();
    const drawn = new Set(state.drawn);
    const last = state.drawn[state.drawn.length - 1];
    mini.querySelectorAll('div').forEach((d) => {
      const n = Number(d.dataset.n);
      d.classList.toggle('on', drawn.has(n));
      d.classList.toggle('last', n === last);
    });
    // barra superiore
    $('#cnt').textContent = state.drawn.length;
    $('#partita').textContent = state.partita;
    const np = state.nextPrize;
    const tot = np ? state.prizeCount[np] || 1 : 1;
    const assigned = np ? state.prizes.filter((p) => p.type === np).length : 0;
    $('#np').textContent = np ? `${T.PRIZE_LABEL[np]}${tot > 1 ? ` (${assigned + 1}° di ${tot})` : ''}` : 'partita finita';
    // estrazione
    $('#last').textContent = last || '–';
    $('#last').classList.toggle('empty', !last);
    $('#last-sm').textContent = last ? (state.config.smorfia ? SMORFIA[last] : '') : 'Nessun numero ancora estratto';
    $('#recent').innerHTML = state.drawn.slice(-9, -1).reverse().map((n) => `<span>${n}</span>`).join('');
    $('#cnt2').textContent = state.drawn.length;
    document.querySelectorAll('#mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === state.mode));
    const digital = state.mode === 'digitale';
    $('#ctl-manual').classList.toggle('hidden', digital);
    $('#ctl-digital').classList.toggle('hidden', !digital);
    $('#btn-auto').classList.toggle('on', state.auto);
    $('#btn-auto').textContent = state.auto ? '⏸ Pausa' : '▶ Automatico';
    $('#interval').value = String(state.autoInterval);
    $('#btn-draw').disabled = state.drawn.length >= 90;
    // impostazioni
    $('#rowrule').checked = !!state.rowRule;
    $('#tombolino').checked = state.enabledPrizes.includes('tombolino');
    $('#joinopen').checked = !!state.joinOpen;
    $('#rule-hint').textContent = state.rowRule ? 'Regola delle righe attiva' : '';
    const pc = $('#pcount');
    if (!pc.contains(document.activeElement)) {
      pc.innerHTML = state.enabledPrizes.map((p) => `<label>${T.PRIZE_LABEL[p]} <input type="number" min="1" max="20" data-pc="${p}" value="${state.prizeCount[p] || 1}"></label>`).join('');
      pc.querySelectorAll('[data-pc]').forEach((i) => (i.onchange = () => quiet(act('POST', '/settings', { prizeCount: { [i.dataset.pc]: Number(i.value) } }))));
    }
    // premi
    const pz = $('#prizes');
    pz.innerHTML = state.enabledPrizes.map((p) => {
      const winners = state.prizes.map((x, i) => ({ ...x, i })).filter((x) => x.type === p);
      const total = state.prizeCount[p] || 1;
      const done = winners.length >= total;
      return `<div class="prize ${np === p ? 'next' : ''} ${done ? 'done' : ''}">
        <div class="name">${T.PRIZE_LABEL[p]}<small>${winners.length}/${total} assegnat${total > 1 ? 'i' : 'o'}</small></div>
        <div class="winners">${winners.map((w) => `<span class="winner">n° <b>${w.card}</b>${w.row !== undefined && w.row !== null ? ` · riga ${w.row + 1}` : ''}${w.name ? ' · ' + T.esc(w.name) : ''}
          <button data-del="${w.i}" title="Annulla questo premio">✕</button></span>`).join('')}
          ${np === p ? '<span class="pill-next">⏳ in palio ora</span>' : ''}</div></div>`;
    }).join('');
    pz.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => {
      T.confirm({ title: 'Annullare questo premio?', text: 'Il premio tornerà in palio.', ok: 'Annulla il premio', cancel: 'Lascia', danger: true })
        .then((ok) => ok && quiet(act('DELETE', `/prize/${b.dataset.del}`)));
    }));
    // giocatori
    $('#tab-count').textContent = state.stats.players;
    $('#stats').innerHTML = [
      [state.stats.players, 'ragazzi col telefono'],
      [state.stats.paperCards, 'cartelle di carta'],
      [state.stats.appCards + state.stats.paperCards, 'cartelle in gioco'],
      [state.joinOpen ? 'Aperte' : 'Chiuse', 'iscrizioni'],
    ].map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('');
    // la verifica aperta si aggiorna a ogni estrazione
    if (lastVerified) quiet(api('GET', `/verify/${lastVerified}`).then((r) => { if (lastVerified === r.n) showVerify(r); }));
  }

  function renderAdmin() {
    if (!adm) return;
    $('#pin').textContent = adm.regiaPin;
    const q = ($('#p-search').value || '').trim().toLowerCase();
    const match = (name, cards) => !q || (name || '').toLowerCase().includes(q) || cards.some((n) => String(n) === q);
    const rows = adm.players.slice().sort((a, b) => (a.name || '').localeCompare(b.name || '', 'it'))
      .filter((p) => match(p.name, p.cards))
      .map((p) => `<tr><td><b>${T.esc(p.name || 'Senza nome')}</b></td>
        <td><a href="#" data-v="${p.cards[0]}">n° ${p.cards.join(', ')}</a></td>
        <td><span class="pin">${T.esc(p.pin)}</span></td>
        <td><span class="tag">📱 telefono</span></td>
        <td style="text-align:right"><button class="btn-sm btn-secondary" data-v="${p.cards[0]}">Verifica</button></td></tr>`);
    adm.paperLots.filter((l) => l.cards.length && match(l.label, l.cards)).forEach((l) => rows.push(`<tr><td><b>${T.esc(l.label || 'Cartelle di carta')}</b></td>
        <td>n° ${compress(l.cards)}</td><td class="muted">—</td><td><span class="tag">🧾 carta</span></td>
        <td style="text-align:right"><a class="btn btn-sm btn-secondary" target="_blank" href="/api/games/${id}/pdf?lot=${l.id}&perPage=3&key=${encodeURIComponent(key)}">PDF</a></td></tr>`));
    $('#players').innerHTML = rows.join('') || `<tr><td colspan="5" class="muted" style="text-align:center;padding:1.5rem">${q ? 'Nessun risultato' : 'Ancora nessun giocatore. Mostra il QR sul proiettore!'}</td></tr>`;
    $('#players').querySelectorAll('[data-v]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); verify(a.dataset.v); }));
  }

  function compress(nums) {
    const out = [];
    nums.slice().sort((a, b) => a - b).forEach((n) => {
      const last = out[out.length - 1];
      if (last && n === last[1] + 1) last[1] = n; else out.push([n, n]);
    });
    return out.map(([a, b]) => (a === b ? a : `${a}-${b}`)).join(', ');
  }

  $('#p-search').oninput = () => renderAdmin();

  async function loadAdmin() {
    try { adm = await api('GET', '/admin'); renderAdmin(); }
    catch (e) { if (/regia/.test(e.message)) { localStorage.removeItem('tombola:key:' + id); location.href = `/g/${id}`; } }
  }

  // ---------------------------------------------------------------- realtime
  const setConn = (on) => { $('#conn').classList.toggle('off', !on); $('#conn-txt').textContent = on ? 'In linea' : 'Riconnessione…'; };
  T.connect(id, key, {
    onWatch(r) { setConn(true); if (!r.admin) location.href = `/g/${id}`; },
    onDisconnect() { setConn(false); },
    onState(s) { state = s; render(); },
    'players-changed'() { loadAdmin(); },
    'new-round'() { loadAdmin(); },
    'new-game'() { loadAdmin(); },
  });
  loadAdmin();
  setInterval(loadAdmin, 30000);
})();
