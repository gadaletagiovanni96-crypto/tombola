(function () {
  const id = T.gameId();
  const params = new URLSearchParams(location.search);
  const viewOnly = params.has('vista');
  const key = viewOnly ? '' : T.getKey(id);
  const $ = (s) => document.querySelector(s);
  let state = null;
  let isAdmin = false;
  const cells = {};
  const pending = new Set(); // numeri estratti ma ancora in animazione
  const queue = [];
  let animating = false;

  $('#code').textContent = id;
  $('#btn-regia').href = `/regia/${id}`;

  // ---------------------------------------------------------------- tombolone: 6 blocchi da 15
  const board = $('#board');
  for (let br = 0; br < 3; br++) {
    for (let bc = 0; bc < 2; bc++) {
      const block = document.createElement('div');
      block.className = 'block';
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 5; c++) {
          const n = (br * 3 + r) * 10 + bc * 5 + c + 1;
          const cell = document.createElement('div');
          cell.className = 'cell';
          cell.textContent = n;
          cell.addEventListener('click', () => onCellClick(n));
          cells[n] = cell;
          block.appendChild(cell);
        }
      }
      board.appendChild(block);
    }
  }

  // ---------------------------------------------------------------- QR
  const qrSrc = `/api/games/${id}/qr.svg`;
  $('#qr-small').src = qrSrc;
  $('#qr-big').src = qrSrc;
  T.api('GET', `/api/games/${id}/join-url`).then((r) => {
    $('#join-url').textContent = r.url.replace(/^https?:\/\//, '');
    $('#join-url2').textContent = r.url;
  });

  // ---------------------------------------------------------------- rendering stato
  function render() {
    if (!state) return;
    T.applyConfig(id, state.config);
    const drawnSet = new Set(state.drawn);
    for (let n = 1; n <= 90; n++) {
      const on = drawnSet.has(n) && !pending.has(n);
      cells[n].classList.toggle('drawn', on);
      if (!on) cells[n].classList.remove('just');
    }
    const visible = state.drawn.filter((n) => !pending.has(n));
    $('#count').textContent = visible.length;
    const last = visible[visible.length - 1];
    $('#last').textContent = last || '–';
    $('#last-smorfia').textContent = last && state.config.smorfia ? SMORFIA[last] : '';
    const hist = visible.slice(-12).reverse();
    const ol = $('#history');
    const sig = hist.join(',') + state.config.smorfia;
    if (ol.dataset.sig !== sig) {
      ol.dataset.sig = sig;
      ol.innerHTML = hist.map((n) => `<li><b>${n}</b>${state.config.smorfia ? `<span>${T.esc(SMORFIA[n])}</span>` : ''}</li>`).join('');
    }
    // premi
    const won = {};
    state.prizes.forEach((p) => { (won[p.type] = won[p.type] || []).push(p.card); });
    $('#prizes').innerHTML = state.enabledPrizes.map((p) => {
      const tot = (state.prizeCount && state.prizeCount[p]) || 1;
      const n = won[p] ? won[p].length : 0;
      const done = n >= tot;
      return `<span class="pz ${done ? 'won' : ''} ${state.nextPrize === p ? 'next' : ''}">
      ${T.PRIZE_LABEL[p]}${tot > 1 ? ` ${n}/${tot}` : ''}${won[p] ? ' · n° ' + won[p].join(', ') : ''}</span>`;
    }).join('');
    // toolbar
    if (isAdmin) {
      document.querySelectorAll('#mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === state.mode));
      const digital = state.mode === 'digitale';
      $('#btn-draw').classList.toggle('hidden', !digital);
      $('#btn-auto').classList.toggle('hidden', !digital);
      $('#interval').classList.toggle('hidden', !digital);
      $('#btn-auto').classList.toggle('on', state.auto);
      $('#btn-auto').textContent = state.auto ? '⏸ Pausa' : '▶ Automatico';
      $('#interval').value = String(state.autoInterval);
      $('#btn-draw').disabled = state.drawn.length >= 90;
    }
  }

  // ---------------------------------------------------------------- animazione del numero
  function enqueue(n) {
    pending.add(n);
    queue.push(n);
    render();
    if (!animating) next();
  }

  function next() {
    const n = queue.shift();
    if (n === undefined) { animating = false; return; }
    if (!pending.has(n)) return next(); // annullato nel frattempo
    animating = true;
    const ov = $('#ov-number');
    const ball = $('#big-ball');
    ov.classList.remove('hidden', 'fly');
    ball.style.transform = '';
    ball.style.opacity = '';
    ball.textContent = n;
    // rianima la palla
    ball.style.animation = 'none'; void ball.offsetWidth; ball.style.animation = '';
    const sm = $('#big-smorfia');
    sm.textContent = state && state.config.smorfia ? SMORFIA[n] : '';
    sm.style.animation = 'none'; void sm.offsetWidth; sm.style.animation = '';
    if (state && state.config.voice) T.speak(String(n) + (state.config.smorfia ? '. ' + SMORFIA[n] : ''));
    const hold = queue.length > 2 ? 900 : 2600; // se i numeri si accumulano si accelera
    setTimeout(() => {
      // vola verso la casella del tombolone
      const from = ball.getBoundingClientRect();
      const to = cells[n].getBoundingClientRect();
      const dx = to.left + to.width / 2 - (from.left + from.width / 2);
      const dy = to.top + to.height / 2 - (from.top + from.height / 2);
      const s = Math.max(to.width, to.height) / from.width;
      ov.classList.add('fly');
      ball.style.transform = `translate(${dx}px, ${dy}px) scale(${s})`;
      setTimeout(() => {
        pending.delete(n);
        ov.classList.add('hidden');
        Object.values(cells).forEach((c) => c.classList.remove('just'));
        cells[n].classList.add('just');
        render();
        setTimeout(next, 250);
      }, 850);
    }, hold);
  }

  // ---------------------------------------------------------------- premi e coriandoli
  const prizeQueue = [];
  let showingPrize = false;
  function showPrize(p) {
    prizeQueue.push(p);
    if (!showingPrize) nextPrize();
  }
  function nextPrize() {
    const p = prizeQueue.shift();
    if (!p) { showingPrize = false; return; }
    // aspetta che finisca l'animazione del numero
    if (animating) { prizeQueue.unshift(p); setTimeout(nextPrize, 500); return; }
    showingPrize = true;
    $('#pz-type').textContent = T.PRIZE_LABEL[p.type] + '!';
    $('#pz-who').textContent = `Cartella n° ${p.card}${p.row !== undefined && p.row !== null ? ' · riga ' + (p.row + 1) : ''}${p.name ? ' · ' + p.name : ''}`;
    $('#ov-prize').classList.remove('hidden');
    if (state && state.config.voice) T.speak(`${T.PRIZE_LABEL[p.type]}! Cartella numero ${p.card}`);
    if (p.type === 'tombola' || p.type === 'tombolino') confetti(4000);
    setTimeout(() => { $('#ov-prize').classList.add('hidden'); nextPrize(); }, p.type === 'tombola' ? 7000 : 4500);
  }

  function confetti(ms) {
    const cv = $('#confetti');
    const ctx = cv.getContext('2d');
    cv.width = innerWidth; cv.height = innerHeight;
    const cs = getComputedStyle(document.documentElement);
    const colors = ['--accent', '--drawn', '--cover', '--text'].map((v) => cs.getPropertyValue(v).trim() || '#fff');
    const parts = Array.from({ length: 90 }, () => ({
      x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * .5, r: 5 + Math.random() * 7,
      vx: -2 + Math.random() * 4, vy: 2 + Math.random() * 5, a: Math.random() * 6, va: -.2 + Math.random() * .4,
      c: colors[Math.floor(Math.random() * colors.length)],
    }));
    const end = performance.now() + ms;
    (function frame(t) {
      ctx.clearRect(0, 0, cv.width, cv.height);
      parts.forEach((p) => {
        p.x += p.vx; p.y += p.vy; p.a += p.va;
        if (p.y > cv.height && t < end) { p.y = -20; p.x = Math.random() * cv.width; }
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
        ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); ctx.restore();
      });
      if (t < end + 3000) requestAnimationFrame(frame); else ctx.clearRect(0, 0, cv.width, cv.height);
    })(performance.now());
  }

  // ---------------------------------------------------------------- comandi di regia
  const admin = (method, path, body) => T.api(method, `/api/games/${id}${path}`, body, key).catch((e) => T.toast(e.message));

  function onCellClick(n) {
    if (!isAdmin || !state) return;
    if (state.drawn.includes(n)) {
      if (confirm(`Il ${n} è già estratto. Vuoi annullarlo (toglierlo dal tombolone)?`)) admin('POST', '/undraw', { number: n });
    } else {
      admin('POST', '/draw', { number: n });
    }
  }

  document.querySelectorAll('#mode button').forEach((b) => b.addEventListener('click', () => admin('POST', '/settings', { mode: b.dataset.mode })));
  $('#btn-draw').onclick = () => admin('POST', '/draw', {});
  $('#btn-auto').onclick = () => admin('POST', '/auto', { on: !state.auto });
  $('#interval').onchange = (e) => admin('POST', '/settings', { autoInterval: Number(e.target.value) });
  $('#btn-undo').onclick = () => {
    const last = state.drawn[state.drawn.length - 1];
    if (last && confirm(`Annullare l'ultimo numero estratto (${last})?`)) admin('POST', '/undraw', {});
  };
  $('#btn-qr').onclick = () => $('#ov-qr').classList.toggle('hidden');
  $('#btn-custom').onclick = () => T.openCustomize(id, key, state, (s) => { state = s; render(); });
  $('#btn-fs').onclick = toggleFullscreen;
  ['#ov-qr', '#ov-msg', '#ov-prize'].forEach((s) => $(s).addEventListener('click', () => $(s).classList.add('hidden')));

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  }

  document.addEventListener('keydown', (e) => {
    if (!isAdmin || e.target.matches('input, select, textarea')) return;
    if (e.code === 'Space' && state && state.mode === 'digitale') { e.preventDefault(); admin('POST', '/draw', {}); }
    if (e.key === 'f') toggleFullscreen();
    if (e.key === 'q') $('#ov-qr').classList.toggle('hidden');
    if (e.key === 'Escape') ['#ov-qr', '#ov-msg'].forEach((s) => $(s).classList.add('hidden'));
  });

  // la barra comandi si nasconde quando il mouse è fermo
  let idleTimer;
  const wake = () => {
    if (!isAdmin) return;
    $('#toolbar').classList.remove('idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (!$('#toolbar').matches(':hover')) $('#toolbar').classList.add('idle'); }, 3500);
  };
  ['mousemove', 'touchstart', 'keydown'].forEach((ev) => document.addEventListener(ev, wake, { passive: true }));

  // avvio proiezione (aperta dalla regia): serve un clic per lo schermo intero e per la voce
  if (params.has('proietta')) {
    $('#ov-start').classList.remove('hidden');
    $('#btn-start').onclick = () => {
      document.documentElement.requestFullscreen().catch(() => {});
      if ('speechSynthesis' in window) speechSynthesis.getVoices();
      $('#ov-start').classList.add('hidden');
    };
  }

  // ---------------------------------------------------------------- realtime
  T.connect(id, key, {
    onWatch(r) {
      isAdmin = !!r.admin;
      document.body.classList.toggle('admin', isAdmin);
      $('#toolbar').classList.toggle('hidden', !isAdmin);
      if (isAdmin) wake();
      if (!isAdmin && key) T.toast('Chiave di regia non valida: sola visione');
    },
    onState(s) { state = s; render(); },
    onError(msg) { document.body.innerHTML = `<div class="wrap center"><div class="panel" style="margin-top:20vh"><h2>${T.esc(msg)}</h2><a class="btn" href="/">Home</a></div></div>`; },
    drawn(d) { enqueue(d.number); },
    undrawn(d) { pending.delete(d.number); if (state) { state.drawn = state.drawn.filter((x) => x !== d.number); render(); } },
    prize(p) { showPrize(p); },
    'new-round'() { pending.clear(); queue.length = 0; T.toast('Nuova mano! Tombolone azzerato'); },
    display(cmd) {
      if (cmd.type === 'qr') $('#ov-qr').classList.toggle('hidden', cmd.value === 'off' ? true : cmd.value === 'on' ? false : !$('#ov-qr').classList.contains('hidden'));
      if (cmd.type === 'message') {
        if (cmd.value) { $('#msg-text').textContent = cmd.value; $('#ov-msg').classList.remove('hidden'); }
        else $('#ov-msg').classList.add('hidden');
      }
      if (cmd.type === 'hideOverlay') ['#ov-qr', '#ov-msg', '#ov-prize'].forEach((s) => $(s).classList.add('hidden'));
      if (cmd.type === 'toggleSidebarQr') $('#qr-box').classList.toggle('hidden');
      if (cmd.type === 'reload') location.reload();
    },
  });
})();
