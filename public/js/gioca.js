(function () {
  const id = T.gameId();
  const $ = (s) => document.querySelector(s);
  const LS = 'tombola:player:' + id;
  const OPTS = 'tombola:opts';
  let state = null;
  let me = null; // { token, name, pin, cards, covered: {n:[...]}, coveredTs }
  let opts = Object.assign({ hints: true, auto: false, vibrate: true }, JSON.parse(localStorage.getItem(OPTS) || '{}'));
  const cardEls = {};
  let lastDrawnSeen = null;

  // ---------------------------------------------------------------- memoria locale
  // Le cartelle e i numeri coperti sono salvati sia sul telefono sia sul server:
  // se il giocatore chiude la pagina, perde la connessione o cambia telefono, ritrova tutto com'era.
  function saveLocal() {
    localStorage.setItem(LS, JSON.stringify({ token: me.token, covered: me.covered, coveredTs: me.coveredTs, round: state && state.round }));
    document.cookie = `tp_${id}=${me.token}; max-age=${60 * 60 * 24 * 60}; path=/; SameSite=Lax`;
  }
  function loadLocal() {
    try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return null; }
  }
  function cookieToken() {
    const m = document.cookie.match(new RegExp(`(?:^|; )tp_${id}=([a-f0-9]+)`));
    return m && m[1];
  }
  let syncTimer;
  function syncServer() {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      T.api('PUT', `/api/games/${id}/player/${me.token}/covered`, { covered: me.covered, ts: me.coveredTs }).catch(() => {
        syncTimer = setTimeout(syncServer, 4000); // riprova quando torna la rete
      });
    }, 500);
  }

  // ---------------------------------------------------------------- avvio
  async function start() {
    try {
      state = await T.api('GET', `/api/games/${id}`);
      T.applyConfig(id, state.config);
    } catch (e) {
      document.body.innerHTML = `<div class="wrap center"><div class="panel" style="margin-top:20vh"><h2>${T.esc(e.message)}</h2><a class="btn" href="/">Home</a></div></div>`;
      return;
    }
    const local = loadLocal();
    const tok = (local && local.token) || cookieToken() || new URLSearchParams(location.hash.slice(1)).get('t');
    if (tok) {
      try {
        const srv = await T.api('GET', `/api/games/${id}/player/${tok}`);
        // tiene la versione più recente tra telefono e server
        if (local && local.token === tok && (local.coveredTs || 0) > (srv.coveredTs || 0) && local.round === state.round) {
          srv.covered = local.covered;
          srv.coveredTs = local.coveredTs;
        }
        return enterGame(srv);
      } catch (e) { /* giocatore non trovato: nuova iscrizione */ }
    }
    showJoin();
  }

  function showJoin() {
    $('#join').classList.remove('hidden');
    $('#game').classList.add('hidden');
    $('#join-closed').classList.toggle('hidden', state.joinOpen);
    $('#btn-join').disabled = !state.joinOpen;
    $('#name').value = localStorage.getItem('tombola:name') || '';
    $('#btn-join').onclick = async () => {
      $('#btn-join').disabled = true;
      try {
        localStorage.setItem('tombola:name', $('#name').value);
        const r = await T.api('POST', `/api/games/${id}/join`, { name: $('#name').value, count: 1 });
        enterGame(r);
      } catch (e) { T.toast(e.message); $('#btn-join').disabled = false; }
    };
    $('#btn-recover').onclick = async () => {
      try {
        const r = await T.api('POST', `/api/games/${id}/recover`, { card: $('#rc-card').value, pin: $('#rc-pin').value });
        enterGame(r);
        T.toast('Bentornato! Cartella ripristinata');
      } catch (e) { T.toast(e.message); }
    };
  }

  function enterGame(player) {
    me = player;
    me.covered = me.covered || {};
    saveLocal();
    T.addRecent({ id, title: state.config.title, admin: false });
    $('#join').classList.add('hidden');
    $('#game').classList.remove('hidden');
    $('#me-name').textContent = me.name || 'giocatore';
    $('#me-card').textContent = me.cards[0].n;
    $('#me-pin').textContent = me.pin;
    $('#btn-print').href = `/api/games/${id}/player/${me.token}/pdf`;
    buildCards();
    render();
    connect();
    keepAwake();
  }

  function coveredSet(n) { return new Set(me.covered[n] || []); }

  function buildCards() {
    const box = $('#cards');
    box.innerHTML = '';
    const logo = T.logoUrl(id, state.config);
    me.cards.forEach((card) => {
      const el = T.renderCard(card, {
        logo,
        label: me.name,
        onToggle: (n) => toggle(card.n, n),
      });
      cardEls[card.n] = el;
      box.appendChild(el);
    });
  }

  function toggle(cardNo, n) {
    const set = coveredSet(cardNo);
    if (set.has(n)) set.delete(n); else set.add(n);
    me.covered[cardNo] = [...set];
    me.coveredTs = Date.now();
    if (navigator.vibrate && opts.vibrate) navigator.vibrate(15);
    saveLocal();
    syncServer();
    render();
  }

  // ---------------------------------------------------------------- rendering
  function render() {
    if (!state || !me) return;
    T.applyConfig(id, state.config);
    const drawn = new Set(state.drawn);
    if (opts.auto) {
      // copertura automatica dei numeri usciti
      let changed = false;
      me.cards.forEach((c) => {
        const set = coveredSet(c.n);
        c.rows.flat().forEach((n) => { if (n && drawn.has(n) && !set.has(n)) { set.add(n); changed = true; } });
        me.covered[c.n] = [...set];
      });
      if (changed) { me.coveredTs = Date.now(); saveLocal(); syncServer(); }
    }
    let best = null;
    let bestCard = null;
    const order = ['ambo', 'terno', 'quaterna', 'cinquina', 'tombola'];
    me.cards.forEach((c) => {
      const r = cardEls[c.n].update({ covered: coveredSet(c.n), drawn, showHints: opts.hints });
      const b = T.bestResult(r.counts);
      if (b && (!best || order.indexOf(b) > order.indexOf(best))) { best = b; bestCard = c.n; }
    });
    // barra in alto
    const last = state.drawn[state.drawn.length - 1];
    const ball = $('#ball');
    if (last !== lastDrawnSeen) {
      ball.textContent = last || '–';
      if (last) { ball.classList.remove('pop'); void ball.offsetWidth; ball.classList.add('pop'); }
      if (last && lastDrawnSeen !== null && opts.vibrate && navigator.vibrate && me.cards.some((c) => c.rows.flat().includes(last))) navigator.vibrate([80, 60, 80]);
      lastDrawnSeen = last;
    }
    $('#smorfia').textContent = last ? (state.config.smorfia ? `${last} · ${SMORFIA[last]}` : `Uscito il ${last}`) : 'In attesa della prima estrazione…';
    $('#prev').innerHTML = state.drawn.slice(-8, -1).reverse().map((n) => `<b>${n}</b>`).join('');
    $('#cnt').textContent = state.drawn.length;
    const won = {};
    state.prizes.forEach((p) => { (won[p.type] = won[p.type] || []).push(p.card); });
    $('#prizes').innerHTML = state.enabledPrizes.map((p) => `<span class="${won[p] ? 'won' : ''} ${state.nextPrize === p ? 'next' : ''}">${T.PRIZE_LABEL[p]}${won[p] ? ' ✓' : ''}</span>`).join('');
    // avviso: hai raggiunto il premio in palio?
    const myWins = state.prizes.filter((p) => me.cards.some((c) => c.n === p.card));
    let html = '';
    if (myWins.length) html += `<div class="alert win">🏆 Hai vinto: ${myWins.map((p) => `${T.PRIZE_LABEL[p.type]} (cartella ${p.card})`).join(', ')}!</div>`;
    const np = state.nextPrize;
    const lvl = { ambo: 2, terno: 3, quaterna: 4, cinquina: 5, tombola: 15, tombolino: 15 };
    const bestLvl = best ? lvl[best] : 0;
    if (np && bestLvl >= lvl[np]) {
      html += `<div class="alert win">🎉 Hai fatto ${T.PRIZE_LABEL[best].toUpperCase()}! Corri dalla regia con la cartella n° ${bestCard}</div>`;
    }
    $('#alert').innerHTML = html;
    $('#btn-claim').disabled = !np;
    $('#btn-claim').textContent = np ? `📣 Chiama ${T.PRIZE_LABEL[np]}` : '📣 Partita conclusa';
  }

  // ---------------------------------------------------------------- azioni
  $('#btn-claim').onclick = async () => {
    const np = state.nextPrize;
    if (!np || !confirm(`Avvisare la regia che hai fatto ${T.PRIZE_LABEL[np]}?\nPorta il numero della tua cartella al tombolone.`)) return;
    try {
      await T.api('POST', `/api/games/${id}/claim`, { token: me.token, prize: np });
      T.toast('La regia è stata avvisata! Vai al tombolone');
    } catch (e) { T.toast(e.message); }
  };

  $('#btn-opts').onclick = () => {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal"><h2>⚙️ Opzioni</h2>
      <label class="switch"><input type="checkbox" id="o-hints" ${opts.hints ? 'checked' : ''}> Evidenzia i numeri usciti che non ho ancora coperto</label>
      <label class="switch"><input type="checkbox" id="o-auto" ${opts.auto ? 'checked' : ''}> Copri automaticamente i numeri usciti</label>
      <label class="switch"><input type="checkbox" id="o-vib" ${opts.vibrate ? 'checked' : ''}> Vibra quando esce un mio numero</label>
      <div class="row" style="margin-top:1rem">
        <button class="ghost small" id="o-clear">Togli tutti i segnalini</button>
      </div>
      <div class="row" style="justify-content:flex-end;margin-top:1rem"><button id="o-ok">Fatto</button></div></div>`;
    document.body.appendChild(bg);
    bg.querySelector('#o-ok').onclick = () => {
      opts = { hints: bg.querySelector('#o-hints').checked, auto: bg.querySelector('#o-auto').checked, vibrate: bg.querySelector('#o-vib').checked };
      localStorage.setItem(OPTS, JSON.stringify(opts));
      bg.remove();
      render();
    };
    bg.querySelector('#o-clear').onclick = () => {
      if (!confirm('Togliere tutti i segnalini dalla tua cartella?')) return;
      me.covered = {}; me.coveredTs = Date.now(); saveLocal(); syncServer(); render(); bg.remove();
    };
  };

  // ---------------------------------------------------------------- realtime
  function connect() {
    T.connect(id, '', {
      onState(s) {
        const newRound = state && s.round !== state.round;
        const newGame = state && s.partita !== state.partita;
        state = s;
        if (newRound) { me.covered = {}; me.coveredTs = Date.now(); saveLocal(); }
        if (newGame) return reloadCards();
        render();
      },
      onWatch() {
        $('#offline').classList.add('hidden');
        // al rientro riallinea i segnalini con il server
        syncServer();
      },
      onDisconnect() { $('#offline').classList.remove('hidden'); },
      prize(p) {
        if (me.cards.some((c) => c.n === p.card)) { T.toast(`🏆 ${T.PRIZE_LABEL[p.type]} assegnato alla tua cartella n° ${p.card}!`, 6000); if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 400]); }
        else T.toast(`${T.PRIZE_LABEL[p.type]} alla cartella n° ${p.card}${p.name ? ' (' + p.name + ')' : ''}`, 4000);
      },
      'new-round'() { T.toast('Nuova mano! Stessa cartella, segnalini azzerati', 5000); },
      'new-game'() { T.toast('🆕 Nuova partita! Hai ricevuto una cartella nuova', 6000); },
    });
  }

  // nuova partita: le cartelle sono state ridistribuite, si scaricano quelle nuove
  async function reloadCards() {
    try {
      const srv = await T.api('GET', `/api/games/${id}/player/${me.token}`);
      me = srv;
      me.covered = {};
      me.coveredTs = Date.now();
      saveLocal();
      $('#me-card').textContent = me.cards[0] ? me.cards[0].n : '–';
      buildCards();
      render();
    } catch (e) { T.toast(e.message); }
  }

  // tiene lo schermo acceso durante la partita
  let wakeLock = null;
  async function keepAwake() {
    try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* non supportato */ }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && me) {
      keepAwake();
      // tornando sulla pagina ricarica lo stato aggiornato
      T.api('GET', `/api/games/${id}`).then((s) => {
        const newGame = state && s.partita !== state.partita;
        state = s;
        if (newGame) reloadCards(); else render();
      }).catch(() => {});
    }
  });

  start();
})();
