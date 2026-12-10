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

  $('#code').textContent = id;
  $('#devlink').textContent = `${location.host}/g/${id}`;
  $('#devlink').href = `/g/${id}`;
  $('#btn-here').href = `/tombolone/${id}`;
  $('#btn-print').href = `/stampa/${id}`;
  $('#btn-play').href = `/p/${id}`;
  $('#btn-choose').href = `/g/${id}`;

  // ---------------------------------------------------------------- proiezione
  // Apre il tombolone in una nuova finestra; se il browser lo permette la mette sul secondo schermo
  // (proiettore). Nella finestra basta un clic su "Avvia proiezione" per lo schermo intero.
  $('#btn-proj').onclick = async () => {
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
    T.toast('Trascina la finestra sul proiettore (se serve) e clicca “Avvia proiezione”', 6000);
  };
  $('#btn-qr').onclick = () => act('POST', '/display', { type: 'qr' });
  $('#btn-msg').onclick = () => {
    const m = prompt('Messaggio da mostrare sul proiettore (vuoto per toglierlo):', 'Pausa! Si riprende tra 5 minuti');
    if (m !== null) act('POST', '/display', { type: 'message', value: m });
  };
  $('#btn-custom').onclick = () => T.openCustomize(id, key, state, (s) => { state = s; render(); });

  // ---------------------------------------------------------------- estrazione
  const mini = $('#mini');
  for (let n = 1; n <= 90; n++) {
    const d = document.createElement('div');
    d.textContent = n;
    d.dataset.n = n;
    d.onclick = () => {
      if (state.drawn.includes(n)) { if (confirm(`Annullare l'estrazione del ${n}?`)) act('POST', '/undraw', { number: n }); }
      else act('POST', '/draw', { number: n });
    };
    mini.appendChild(d);
  }
  document.querySelectorAll('#mode button').forEach((b) => (b.onclick = () => act('POST', '/settings', { mode: b.dataset.mode })));
  $('#btn-draw').onclick = () => act('POST', '/draw', {});
  $('#btn-auto').onclick = () => act('POST', '/auto', { on: !state.auto });
  $('#interval').onchange = (e) => act('POST', '/settings', { autoInterval: Number(e.target.value) });
  const markNum = () => {
    const n = parseInt($('#num-in').value, 10);
    if (!n) return;
    act('POST', '/draw', { number: n }).then(() => { $('#num-in').value = ''; }).catch(() => {});
  };
  $('#btn-num').onclick = markNum;
  $('#num-in').onkeydown = (e) => e.key === 'Enter' && markNum();
  $('#btn-undo').onclick = () => {
    const last = state.drawn[state.drawn.length - 1];
    if (last && confirm(`Annullare l'ultimo numero (${last})?`)) act('POST', '/undraw', {});
  };

  // ---------------------------------------------------------------- verifica
  async function verify(n) {
    n = parseInt(n, 10);
    if (!n) return;
    $('#v-card').value = n;
    lastVerified = n;
    try {
      const r = await api('GET', `/verify/${n}`);
      showVerify(r);
    } catch (e) {
      $('#v-out').innerHTML = `<div class="verdict no">${T.esc(e.message)}</div>`;
    }
    $('#verify-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('#btn-verify').onclick = () => verify($('#v-card').value);
  $('#v-card').onkeydown = (e) => e.key === 'Enter' && verify($('#v-card').value);

  function showVerify(r) {
    const out = $('#v-out');
    out.innerHTML = '';
    const drawn = new Set(state.drawn);
    const el = T.renderCard({ n: r.n, rows: r.rows }, { drawn, statusFrom: 'drawn', label: `${r.type === 'carta' ? '🧾 carta' : '📱 app'}${r.name ? ' · ' + r.name : ''}` });
    el.style.marginTop = '.8rem';
    out.appendChild(el);

    const np = r.nextPrize;
    const lastIdx = r.drawnCount - 1;
    const wonTypes = new Set(state.prizes.map((p) => p.type));
    const lvlOrder = state.enabledPrizes;
    const items = lvlOrder.filter((p) => r.achievements[p] && !(p === 'tombolino' && !r.achievements.tombola));
    // verdetto sul premio in palio
    let verdict;
    if (!np) verdict = '<div class="verdict warn">Tutti i premi sono già stati assegnati</div>';
    else if (r.achievements[np]) {
      const a = r.achievements[np];
      const late = a.at < lastIdx;
      verdict = late
        ? `<div class="verdict warn">⚠️ ${T.PRIZE_LABEL[np].toUpperCase()} valido, ma fatto ${lastIdx - a.at} estrazioni fa (col ${state.drawn[a.at]})</div>`
        : `<div class="verdict yes">✅ ${T.PRIZE_LABEL[np].toUpperCase()} VALIDO! (col ${state.drawn[a.at]}, ultimo uscito)</div>`;
    } else verdict = `<div class="verdict no">❌ Niente ${T.PRIZE_LABEL[np]} su questa cartella</div>`;
    const box = document.createElement('div');
    box.innerHTML = verdict + `<div class="ach">${items.map((p) => {
      const a = r.achievements[p];
      const late = a.at < lastIdx;
      const has = r.alreadyWon.includes(p);
      const label = wonTypes.has(p) && !has ? 'Assegna ex aequo' : `Assegna ${T.PRIZE_LABEL[p]}`;
      return `<div class="it ${late ? 'late' : 'ok'}">
        <b>${T.PRIZE_LABEL[p]}</b>
        <small>${a.row !== undefined ? `riga ${a.row + 1} · ` : ''}completato col ${state.drawn[a.at]} (${a.at + 1}° estratto)${late ? ` · ${lastIdx - a.at} estrazioni fa` : ' · ultimo numero'}</small>
        ${has ? '<span>🏆 già assegnato</span>' : `<button class="small ${p === np ? '' : 'ghost'}" data-prize="${p}">${label}</button>`}
      </div>`;
    }).join('') || '<p class="muted">Nessuna combinazione vincente al momento.</p>'}</div>`;
    out.appendChild(box);
    box.querySelectorAll('[data-prize]').forEach((b) => (b.onclick = async () => {
      await act('POST', '/prize', { type: b.dataset.prize, card: r.n });
      T.toast(`${T.PRIZE_LABEL[b.dataset.prize]} assegnato alla cartella ${r.n}`);
      verify(r.n);
    }));
  }

  // ---------------------------------------------------------------- premi e partite
  $('#btn-round').onclick = async () => {
    if (!confirm('Nuova mano: tombolone e premi azzerati, i giocatori TENGONO le stesse cartelle. Continuare?')) return;
    await act('POST', '/new-round');
    $('#v-out').innerHTML = '';
    loadAdmin();
  };
  $('#btn-game').onclick = async () => {
    const paper = (adm && adm.paperLots || []).reduce((a, l) => a + l.cards.length, 0);
    const msg = 'NUOVA PARTITA\n\n• Tombolone e premi azzerati\n• TUTTE le cartelle vengono rigenerate e ridistribuite a caso\n• I giocatori col telefono ricevono subito le nuove cartelle (stesso numero di prima)'
      + (paper ? `\n• Le ${paper} cartelle di carta vanno RISTAMPATE (le vecchie non valgono più)` : '') + '\n\nContinuare?';
    if (!confirm(msg)) return;
    const r = await act('POST', '/new-game', { keepPaper: true });
    $('#v-out').innerHTML = '';
    T.toast(`Partita ${r.partita} pronta!`);
    await loadAdmin();
    if (r.paperLots.some((l) => l.cards.length) && confirm('Vuoi scaricare subito il PDF con le nuove cartelle di carta da ristampare?')) {
      window.open(`/api/games/${id}/pdf?allPaper=1&perPage=3&key=${encodeURIComponent(key)}`, '_blank');
    }
  };

  // ---------------------------------------------------------------- rendering
  function render() {
    if (!state) return;
    T.applyConfig(id, state.config);
    const drawn = new Set(state.drawn);
    const last = state.drawn[state.drawn.length - 1];
    mini.querySelectorAll('div').forEach((d) => {
      const n = Number(d.dataset.n);
      d.classList.toggle('on', drawn.has(n));
      d.classList.toggle('last', n === last);
    });
    $('#cnt').textContent = state.drawn.length;
    $('#lastnums').textContent = state.drawn.slice(-8).reverse().join(' · ') || '–';
    document.querySelectorAll('#mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === state.mode));
    const digital = state.mode === 'digitale';
    ['#btn-draw', '#btn-auto', '#interval'].forEach((s) => $(s).classList.toggle('hidden', !digital));
    $('#btn-auto').classList.toggle('on', state.auto);
    $('#btn-auto').textContent = state.auto ? '⏸ Pausa' : '▶ Automatico';
    $('#interval').value = String(state.autoInterval);
    $('#partita').textContent = state.partita;
    // premi
    const pz = $('#prizes');
    pz.innerHTML = state.enabledPrizes.map((p) => {
      const winners = state.prizes.map((x, i) => ({ ...x, i })).filter((x) => x.type === p);
      return `<div class="it"><b style="min-width:6em">${T.PRIZE_LABEL[p]}</b><span class="grow">${winners.length
        ? winners.map((w) => `cartella <b>${w.card}</b>${w.name ? ' (' + T.esc(w.name) + ')' : ''} al ${w.at}° numero <button class="ghost small" data-del="${w.i}" title="Annulla premio">✕</button>`).join('<br>')
        : state.nextPrize === p ? '<small>⏳ in palio ora</small>' : '<small>—</small>'}</span></div>`;
    }).join('');
    pz.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => {
      if (confirm('Annullare questo premio?')) act('DELETE', `/prize/${b.dataset.del}`);
    }));
    $('#stats').innerHTML = `<div><b>${state.stats.players}</b>giocatori app</div><div><b>${state.stats.appCards}</b>cartelle app</div><div><b>${state.stats.paperCards}</b>cartelle carta</div>
      <div><b>${state.joinOpen ? 'aperte' : 'chiuse'}</b>iscrizioni</div>`;
    if (lastVerified && $('#v-out').innerHTML) { /* aggiorna la verifica a ogni estrazione */ api('GET', `/verify/${lastVerified}`).then(showVerify).catch(() => {}); }
  }

  function renderAdmin() {
    if (!adm) return;
    $('#pin').textContent = adm.regiaPin;
    const pl = $('#players');
    const players = adm.players.slice().sort((a, b) => b.joinedAt - a.joinedAt);
    const lots = adm.paperLots.filter((l) => l.cards.length);
    pl.innerHTML = players.map((p) => `<div class="it"><span>📱</span><span class="grow"><b>${T.esc(p.name || 'Senza nome')}</b><br>
        <small>cartelle ${p.cards.map((n) => `<a href="#" data-v="${n}">${n}</a>`).join(', ')}</small></span></div>`).join('')
      + lots.map((l) => `<div class="it"><span>🧾</span><span class="grow"><b>${T.esc(l.label || 'Cartelle di carta')}</b><br>
        <small>cartelle ${compress(l.cards)}</small></span>
        <a class="btn small ghost" target="_blank" href="/api/games/${id}/pdf?lot=${l.id}&perPage=3&key=${encodeURIComponent(key)}">PDF</a></div>`).join('')
      || '<p class="muted">Ancora nessuno. Mostra il QR sul proiettore!</p>';
    pl.querySelectorAll('[data-v]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); verify(a.dataset.v); }));
    renderClaims(adm.claims);
    $('#history').innerHTML = adm.history.length ? 'Mani precedenti: ' + adm.history.slice(-6).map((h) => `partita ${h.partita || 1}: ${h.prizes.map((p) => `${T.PRIZE_LABEL[p.type]} n°${p.card}`).join(', ') || 'nessun premio'}`).join(' · ') : '';
  }

  function compress(nums) {
    const out = [];
    nums.slice().sort((a, b) => a - b).forEach((n) => {
      const last = out[out.length - 1];
      if (last && n === last[1] + 1) last[1] = n; else out.push([n, n]);
    });
    return out.map(([a, b]) => (a === b ? a : `${a}-${b}`)).join(', ');
  }

  function renderClaims(claims, fresh) {
    const box = $('#claims');
    if (!claims.length) { box.innerHTML = '<p class="muted">Nessuna chiamata.</p>'; return; }
    box.innerHTML = claims.slice().reverse().map((c, i) => `<div class="it ${fresh && i === 0 ? 'claim-new' : ''}">
      <span class="grow"><b>${T.esc(c.name || 'Giocatore')}</b> chiama <b>${T.PRIZE_LABEL[c.prize] || c.prize}</b><br>
      <small>${new Date(c.ts).toLocaleTimeString('it-IT')} · cartelle ${c.cards.join(', ')}</small></span>
      ${c.cards.map((n) => `<button class="small" data-v="${n}">Verifica ${n}</button>`).join('')}</div>`).join('');
    box.querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => verify(b.dataset.v)));
  }

  async function loadAdmin() {
    try { adm = await api('GET', '/admin'); renderAdmin(); }
    catch (e) { if (/regia/.test(e.message)) { localStorage.removeItem('tombola:key:' + id); location.href = `/g/${id}`; } }
  }

  // ---------------------------------------------------------------- realtime
  T.connect(id, key, {
    onWatch(r) { $('#conn').classList.remove('off'); if (!r.admin) location.href = `/g/${id}`; },
    onDisconnect() { $('#conn').classList.add('off'); },
    onState(s) { state = s; render(); },
    claim(c) {
      if (!adm) return;
      adm.claims.push(c);
      renderClaims(adm.claims, true);
      T.toast(`📣 ${c.name || 'Un giocatore'} chiama ${T.PRIZE_LABEL[c.prize] || 'vincita'} (cartelle ${c.cards.join(', ')})`, 6000);
      if (navigator.vibrate) navigator.vibrate(200);
    },
    'players-changed'() { loadAdmin(); },
    'new-round'() { loadAdmin(); },
    'new-game'() { loadAdmin(); },
  });
  loadAdmin();
  setInterval(loadAdmin, 30000);
})();
