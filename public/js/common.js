/* Funzioni condivise da tutte le pagine */
(function () {
  const T = (window.T = {});

  T.THEMES = {
    parrocchia: { label: 'Parrocchia', colors: ['#fbf6ea', '#2f5d8a', '#b5523b'] },
    classico: { label: 'Tradizionale', colors: ['#8a2a22', '#e9d3a6', '#fbf3e4'] },
    natale: { label: 'Natale', colors: ['#f7f3ea', '#2f6b45', '#a8322d'] },
    renne: { label: 'Renne', colors: ['#fbf4e6', '#8a5a36', '#b8352e'], deco: 'renna' },
    palline: { label: 'Palline', colors: ['#1d3d2c', '#d8b45a', '#b3282d'], deco: 'pallina' },
    babbo: { label: 'Babbo Natale', colors: ['#b02a26', '#fffaf3', '#2f6b45'], deco: 'cappello' },
    neve: { label: 'Neve', colors: ['#f1f6fb', '#2b5c8f', '#c0392b'], deco: 'fiocco' },
    avvento: { label: 'Avvento', colors: ['#f4f0f6', '#6b4a85', '#b08d3c'] },
    mare: { label: 'Estate', colors: ['#f1f7f9', '#2a7a9b', '#d9774f'] },
    primavera: { label: 'Primavera', colors: ['#f5f7ef', '#5f7f3e', '#c46a6a'] },
    elegante: { label: 'Sera', colors: ['#2b2a28', '#c9ad6a', '#f2ede2'] },
  };
  T.PRIZE_LABEL = { ambo: 'Ambo', terno: 'Terno', quaterna: 'Quaterna', cinquina: 'Cinquina', tombola: 'Tombola', tombolino: 'Tombolino' };
  T.ROW_LABEL = { 2: 'Ambo', 3: 'Terno', 4: 'Quaterna', 5: 'Cinquina' };

  T.gameId = function () {
    const m = location.pathname.match(/\/(?:g|tombolone|regia|p|stampa)\/([A-Za-z0-9]+)/);
    return (m ? m[1] : new URLSearchParams(location.search).get('g') || '').toUpperCase();
  };

  // ---- chiave di regia salvata sul dispositivo
  T.getKey = (id) => localStorage.getItem('tombola:key:' + id) || '';
  T.setKey = (id, key) => localStorage.setItem('tombola:key:' + id, key);
  T.recentGames = () => JSON.parse(localStorage.getItem('tombola:recent') || '[]');
  T.addRecent = (g) => {
    const list = T.recentGames().filter((x) => x.id !== g.id);
    list.unshift({ ...g, ts: Date.now() });
    localStorage.setItem('tombola:recent', JSON.stringify(list.slice(0, 8)));
  };

  T.api = async function (method, url, body, key) {
    const headers = { 'Content-Type': 'application/json' };
    if (key) headers['x-admin-key'] = key;
    const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
    let data = {};
    try { data = await res.json(); } catch (e) { /* vuoto */ }
    if (!res.ok) throw new Error(data.error || 'Errore ' + res.status);
    return data;
  };

  T.toast = function (msg, ms = 2800) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), ms);
  };

  /**
   * Finestra di conferma dentro la pagina (al posto di confirm/prompt del browser,
   * che fanno uscire dallo schermo intero il tombolone aperto dalla stessa finestra).
   * opt: { title, text, items: [testi a elenco], ok, cancel, danger }  →  Promise<boolean>
   */
  T.confirm = function (opt) {
    if (typeof opt === 'string') opt = { text: opt };
    return new Promise((resolve) => {
      const bg = document.createElement('div');
      bg.className = 'modal-bg';
      bg.innerHTML = `<div class="modal dialog" role="dialog" aria-modal="true">
        ${opt.title ? `<h2>${T.esc(opt.title)}</h2>` : ''}
        ${opt.text ? `<p>${T.esc(opt.text)}</p>` : ''}
        ${opt.items ? `<ul>${opt.items.map((i) => `<li>${T.esc(i)}</li>`).join('')}</ul>` : ''}
        <div class="dialog-actions">
          <button type="button" class="ghost" data-r="0">${T.esc(opt.cancel || 'Annulla')}</button>
          <button type="button" class="${opt.danger ? 'danger' : ''}" data-r="1">${T.esc(opt.ok || 'Conferma')}</button>
        </div></div>`;
      const close = (r) => { bg.remove(); document.removeEventListener('keydown', onKey, true); resolve(r); };
      const onKey = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); close(false); }
        if (e.key === 'Enter') { e.preventDefault(); close(true); }
      };
      bg.addEventListener('click', (e) => { if (e.target === bg) close(false); });
      bg.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => close(b.dataset.r === '1')));
      document.addEventListener('keydown', onKey, true);
      document.body.appendChild(bg);
      bg.querySelector('[data-r="1"]').focus();
    });
  };

  T.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  T.logoUrl = (id, cfg) => (cfg && cfg.logoVersion ? `/api/games/${id}/logo?v=${cfg.logoVersion}` : '');

  /** Applica tema, titolo e logo a tutti gli elementi [data-bind] della pagina. */
  T.applyConfig = function (id, cfg) {
    document.documentElement.dataset.theme = cfg.theme || 'parrocchia';
    document.querySelectorAll('[data-bind=title]').forEach((el) => (el.textContent = cfg.title || 'Tombolata'));
    document.querySelectorAll('[data-bind=subtitle]').forEach((el) => {
      el.textContent = cfg.subtitle || '';
      el.classList.toggle('hidden', !cfg.subtitle);
    });
    const url = T.logoUrl(id, cfg);
    document.querySelectorAll('img[data-bind=logo]').forEach((img) => {
      if (url) { if (img.getAttribute('src') !== url) img.src = url; img.classList.remove('hidden'); }
      else img.classList.add('hidden');
    });
    document.title = (cfg.title || 'Tombolata') + (document.body.dataset.page ? ' · ' + document.body.dataset.page : '');
  };

  /** Stato di ogni riga: quanti numeri coperti (o estratti) e premio raggiunto. */
  T.rowStatus = function (rows, isMarked) {
    return rows.map((row) => row.filter((n) => n && isMarked(n)).length);
  };

  /**
   * Disegna una cartella.
   * opts: { covered:Set, drawn:Set, onToggle(n), logo, label, statusFrom:'covered'|'drawn', showHints }
   */
  T.renderCard = function (card, opts = {}) {
    const el = document.createElement('div');
    el.className = 'cartella';
    el.dataset.n = card.n;
    el.innerHTML = `<div class="cartella-head">
        <span class="num">Cartella n° ${card.n}</span>
        ${opts.logo ? `<img src="${opts.logo}" alt="">` : ''}
        <span class="tag">${T.esc(opts.label || '')}</span>
      </div><div class="cartella-grid"></div>`;
    const grid = el.querySelector('.cartella-grid');
    card.rows.forEach((row, r) => {
      row.forEach((n) => {
        const c = document.createElement('div');
        c.className = 'c ' + (n ? 'n' : 'empty') + (r === 2 ? ' last-row' : '');
        c.dataset.row = r;
        if (n) {
          c.dataset.num = n;
          c.innerHTML = `<span>${n}</span>`;
          if (opts.onToggle) c.addEventListener('click', () => opts.onToggle(n, c));
        }
        grid.appendChild(c);
      });
      const rs = document.createElement('div');
      rs.className = 'rs' + (r === 2 ? ' last-row' : '');
      rs.dataset.row = r;
      grid.appendChild(rs);
    });
    el.update = (o) => T.updateCard(el, card, Object.assign(opts, o || {}));
    el.update();
    return el;
  };

  T.updateCard = function (el, card, opts) {
    const covered = opts.covered || new Set();
    const drawn = opts.drawn || new Set();
    // lo stato delle righe conta i numeri coperti che sono anche usciti (o solo gli usciti in regia)
    const marked = opts.statusFrom === 'drawn' ? (n) => drawn.has(n) : (n) => covered.has(n) && drawn.has(n);
    const counts = T.rowStatus(card.rows, marked);
    el.querySelectorAll('.c.n').forEach((c) => {
      const n = Number(c.dataset.num);
      c.classList.toggle('covered', opts.statusFrom === 'drawn' ? drawn.has(n) : covered.has(n));
      c.classList.toggle('hint', !!opts.showHints && drawn.has(n) && !covered.has(n));
      c.classList.toggle('rowwin', counts[c.dataset.row] >= 2);
    });
    el.querySelectorAll('.rs').forEach((rs) => {
      const k = counts[rs.dataset.row];
      const won = opts.rowsWon ? opts.rowsWon[rs.dataset.row] : 0; // premio già vinto dalla riga
      // con la regola delle righe, la riga che ha vinto non può fare il premio subito successivo
      const blocked = opts.rowRule && won && k === won + 1;
      rs.classList.toggle('win', k >= 2 && k > won && !blocked);
      rs.classList.toggle('awarded', !!won);
      rs.title = won ? `Questa riga ha già vinto: ${T.ROW_LABEL[won]}` : '';
      let main = k >= 2 ? `${k}<small>${T.ROW_LABEL[k]}</small>` : `${k}<small>/5</small>`;
      if (blocked) main = `${k}<small>no ${T.ROW_LABEL[k].toLowerCase()}</small>`;
      rs.innerHTML = main + (won ? `<small class="trophy">🏆 ${T.ROW_LABEL[won]}</small>` : '');
    });
    const total = counts.reduce((a, b) => a + b, 0);
    el.classList.toggle('tombola', total === 15);
    return { counts, total };
  };

  /** Applica la stessa logica della regia: miglior risultato della cartella. */
  T.bestResult = function (counts) {
    const total = counts.reduce((a, b) => a + b, 0);
    if (total === 15) return 'tombola';
    const best = Math.max(...counts);
    return best >= 2 ? T.ROW_LABEL[best].toLowerCase() : null;
  };

  T.speak = function (text) {
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'it-IT';
    u.rate = 0.95;
    const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.startsWith('it'));
    if (v) u.voice = v;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  };

  /** Connessione realtime: richiama onState a ogni aggiornamento e si riconnette da sola. */
  T.connect = function (id, key, handlers) {
    const socket = io({ transports: ['websocket', 'polling'] });
    const watch = () => socket.emit('watch', { id, key }, (r) => {
      if (r && r.error) return handlers.onError && handlers.onError(r.error);
      handlers.onState && handlers.onState(r.state, true);
      handlers.onWatch && handlers.onWatch(r);
    });
    socket.on('connect', watch);
    socket.on('state', (s) => handlers.onState && handlers.onState(s, false));
    ['drawn', 'undrawn', 'prize', 'new-round', 'new-game', 'claim', 'claim-public', 'display', 'players-changed'].forEach((ev) =>
      socket.on(ev, (d) => handlers[ev] && handlers[ev](d)));
    socket.on('disconnect', () => handlers.onDisconnect && handlers.onDisconnect());
    return socket;
  };

  /** Ridimensiona un'immagine caricata e la restituisce come data URL (per il logo). */
  T.readLogo = function (file, max = 480) {
    return new Promise((resolve, reject) => {
      if (file.type === 'image/svg+xml') {
        const fr = new FileReader();
        fr.onload = () => resolve(fr.result);
        fr.onerror = reject;
        return fr.readAsDataURL(file);
      }
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/png'));
        URL.revokeObjectURL(img.src);
      };
      img.onerror = () => reject(new Error('Immagine non valida'));
      img.src = URL.createObjectURL(file);
    });
  };

  /**
   * Finestra "Personalizza": titolo, sottotitolo, tema, logo e opzioni.
   * Usata sia dal tombolone sia dalla regia.
   */
  T.openCustomize = function (id, key, state, onSaved) {
    const cfg = state.config;
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal">
      <h2>🎨 Personalizza la tombolata</h2>
      <label>Titolo della tombolata</label>
      <input id="cz-title" maxlength="80" value="${T.esc(cfg.title)}">
      <label>Sottotitolo (facoltativo)</label>
      <input id="cz-sub" maxlength="120" placeholder="es. Natale 2026 · Oratorio San Luigi" value="${T.esc(cfg.subtitle || '')}">
      <label>Tema</label>
      <div class="theme-picker">${Object.entries(T.THEMES).map(([k, t]) => `
        <button type="button" data-theme-k="${k}" class="${k === cfg.theme ? 'sel' : ''}" style="background:${t.colors[0]};color:${['#2b2a28', '#8a2a22', '#1d3d2c', '#b02a26'].includes(t.colors[0]) ? '#fff' : '#333'}">
          ${t.deco ? `<img class="deco" src="/decor/${k}/${t.deco}.svg" alt="">` : ''}<span class="sw">${t.colors.map((c) => `<i style="background:${c}"></i>`).join('')}</span>${t.label}
        </button>`).join('')}</div>
      <label>Logo (compare su tombolone, cellulari e cartelle stampate)</label>
      <div class="row">
        <img id="cz-logo-prev" class="logo-preview ${cfg.logoVersion ? '' : 'hidden'}" src="${T.logoUrl(id, cfg)}" alt="">
        <input id="cz-logo" type="file" accept="image/*" style="max-width:260px">
        <button type="button" class="ghost small" id="cz-logo-del">Rimuovi logo</button>
      </div>
      <label>Opzioni</label>
      <label class="switch"><input type="checkbox" id="cz-smorfia" ${cfg.smorfia ? 'checked' : ''}> Mostra la smorfia napoletana</label>
      <label class="switch"><input type="checkbox" id="cz-voice" ${cfg.voice ? 'checked' : ''}> Annuncia i numeri a voce (sul proiettore)</label>
      <label class="switch"><input type="checkbox" id="cz-tombolino" ${state.enabledPrizes.includes('tombolino') ? 'checked' : ''}> Gioca anche il tombolino (seconda tombola)</label>
      <label class="switch"><input type="checkbox" id="cz-join" ${state.joinOpen ? 'checked' : ''}> Iscrizioni aperte (i giocatori possono prendere cartelle col QR)</label>
      <div class="row" style="justify-content:flex-end;margin-top:1rem">
        <button type="button" class="ghost" id="cz-cancel">Annulla</button>
        <button type="button" id="cz-save">Salva</button>
      </div></div>`;
    document.body.appendChild(bg);
    let theme = cfg.theme;
    let logo; // undefined = invariato, null = rimuovi, stringa = nuovo
    const prevTheme = document.documentElement.dataset.theme;
    bg.querySelectorAll('[data-theme-k]').forEach((b) => b.addEventListener('click', () => {
      theme = b.dataset.themeK;
      bg.querySelectorAll('[data-theme-k]').forEach((x) => x.classList.toggle('sel', x === b));
      document.documentElement.dataset.theme = theme; // anteprima dal vivo
    }));
    const prev = bg.querySelector('#cz-logo-prev');
    bg.querySelector('#cz-logo').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try { logo = await T.readLogo(f); prev.src = logo; prev.classList.remove('hidden'); }
      catch (err) { T.toast(err.message); }
    });
    bg.querySelector('#cz-logo-del').addEventListener('click', () => { logo = null; prev.classList.add('hidden'); });
    const close = () => bg.remove();
    bg.querySelector('#cz-cancel').addEventListener('click', () => { document.documentElement.dataset.theme = prevTheme; close(); });
    bg.querySelector('#cz-save').addEventListener('click', async () => {
      const body = {
        title: bg.querySelector('#cz-title').value,
        subtitle: bg.querySelector('#cz-sub').value,
        theme,
        smorfia: bg.querySelector('#cz-smorfia').checked,
        voice: bg.querySelector('#cz-voice').checked,
        tombolino: bg.querySelector('#cz-tombolino').checked,
        joinOpen: bg.querySelector('#cz-join').checked,
      };
      if (logo !== undefined) body.logo = logo;
      try {
        const r = await T.api('POST', `/api/games/${id}/settings`, body, key);
        close();
        T.toast('Personalizzazione salvata');
        onSaved && onSaved(r.state);
      } catch (e) { T.toast(e.message); }
    });
  };
})();
