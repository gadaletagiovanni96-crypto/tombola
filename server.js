'use strict';
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const { generateSeries, checkCard, PRIZES, rnd } = require('./lib/cards');
const { createStore } = require('./lib/store');
const { cardsPdf } = require('./lib/pdf');
const RULES = require('./public/js/rules');

const PORT = process.env.PORT || 3000;
const MAX_CARDS = 1200; // 200 serie
const MAX_CARDS_PER_PLAYER = 1; // una sola cartella a testa
const THEMES = ['parrocchia', 'classico', 'natale', 'renne', 'palline', 'babbo', 'neve', 'avvento', 'mare', 'primavera', 'elegante'];
const decor = require('./lib/decor');

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '2mb' }));
const server = http.createServer(app);
const io = new Server(server);
const store = createStore();

// ---------------------------------------------------------------- utilità
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function shortId(len = 6) {
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHABET[rnd(ALPHABET.length)];
  return s;
}
const token = () => crypto.randomBytes(16).toString('hex');
const pin = () => String(rnd(10000)).padStart(4, '0');
const now = () => Date.now();

function baseUrl(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  return `${req.protocol}://${req.get('host')}`;
}

function enabledPrizes(game) {
  return PRIZES.filter((p) => p !== 'tombolino' || game.settings.tombolino);
}

function prizeCount(game, type) {
  const c = game.settings.prizeCount || {};
  return Math.max(1, parseInt(c[type], 10) || 1);
}

// premio in palio: il primo tipo che non ha ancora tutti i suoi vincitori
function nextPrize(game) {
  const won = {};
  game.prizes.forEach((p) => { won[p.type] = (won[p.type] || 0) + 1; });
  return enabledPrizes(game).find((p) => (won[p] || 0) < prizeCount(game, p)) || null;
}

/** Stato pubblico (senza dati riservati) inviato a tombolone e giocatori. */
function publicState(game) {
  const s = game.settings;
  return {
    id: game._id,
    round: game.round,
    partita: game.partita,
    message: game.message || null,
    drawn: game.drawn,
    mode: s.mode,
    auto: !!game.auto,
    autoInterval: s.autoInterval,
    prizes: game.prizes.map(({ type, card, row, name, at, ts }) => ({ type, card, row, name, at, ts })),
    rowRule: !!s.rowRule,
    prizeCount: Object.fromEntries(enabledPrizes(game).map((p) => [p, prizeCount(game, p)])),
    nextPrize: nextPrize(game),
    enabledPrizes: enabledPrizes(game),
    joinOpen: s.joinOpen,
    config: {
      title: s.title,
      subtitle: s.subtitle,
      theme: s.theme,
      logoVersion: s.logo ? s.logoVersion : 0,
      smorfia: s.smorfia,
      voice: s.voice,
    },
    stats: {
      players: Object.keys(game.players).length,
      appCards: game.cards.filter((c) => c.owner).length,
      paperCards: game.cards.filter((c) => c.paper).length,
    },
  };
}

function broadcast(game) {
  io.to(game._id).emit('state', publicState(game));
}

function ensureCards(game, total) {
  while (game.cards.length < total) {
    const series = generateSeries();
    const seriesNo = game.cards.length / 6 + 1;
    series.forEach((rows) => game.cards.push({ n: game.cards.length + 1, series: seriesNo, rows, owner: null, paper: false }));
  }
}

function takeCards(game, count) {
  // prima le cartelle libere già generate (nell'ordine: così le cartelle della stessa serie
  // vanno a persone diverse e non vincono mai insieme), poi se ne generano di nuove
  const free = game.cards.filter((c) => !c.owner && !c.paper).slice(0, count);
  if (free.length < count) {
    const needed = count - free.length;
    if (game.cards.length + needed > MAX_CARDS) return null;
    const start = game.cards.length;
    ensureCards(game, start + needed);
    free.push(...game.cards.slice(start, start + needed));
  }
  return free;
}

function newGame(title) {
  const g = {
    _id: shortId(),
    adminKey: token(),
    regiaPin: String(rnd(1000000)).padStart(6, '0'),
    createdAt: new Date(),
    round: 1,
    partita: 1,
    paperLots: [],
    drawn: [],
    drawnAt: [],
    prizes: [],
    claims: [],
    cards: [],
    players: {},
    history: [],
    auto: false,
    settings: {
      title: (title || 'Tombolata').slice(0, 80),
      subtitle: '',
      theme: 'parrocchia',
      logo: null,
      logoVersion: 0,
      mode: 'manuale', // manuale = sacchetto fisico, digitale = estrazione casuale
      autoInterval: 8,
      joinOpen: true,
      smorfia: false,
      voice: false,
      tombolino: false,
      rowRule: false, // regola delle righe: dopo l'ambo la stessa riga non fa terno ma quaterna, ecc.
      prizeCount: { ambo: 1, terno: 1, quaterna: 1, cinquina: 1, tombola: 1, tombolino: 1 },
    },
  };
  ensureCards(g, 6);
  return g;
}

// ---------------------------------------------------------------- estrazione
const autoTimers = new Map();

function draw(game, number) {
  if (game.drawn.length >= 90) return { error: 'Tutti i numeri sono già stati estratti' };
  if (number === undefined || number === null) {
    const left = [];
    for (let n = 1; n <= 90; n++) if (!game.drawn.includes(n)) left.push(n);
    number = left[rnd(left.length)];
  }
  number = Number(number);
  if (!Number.isInteger(number) || number < 1 || number > 90) return { error: 'Numero non valido' };
  if (game.drawn.includes(number)) return { error: `Il ${number} è già uscito` };
  game.drawn.push(number);
  game.drawnAt.push(now());
  store.save(game);
  io.to(game._id).emit('drawn', { number, index: game.drawn.length - 1 });
  broadcast(game);
  if (game.drawn.length >= 90) stopAuto(game);
  return { number };
}

function undraw(game, number) {
  const idx = number === undefined ? game.drawn.length - 1 : game.drawn.indexOf(Number(number));
  if (idx < 0) return { error: 'Numero non estratto' };
  const [n] = game.drawn.splice(idx, 1);
  game.drawnAt.splice(idx, 1);
  store.save(game);
  io.to(game._id).emit('undrawn', { number: n });
  broadcast(game);
  return { number: n };
}

function startAuto(game) {
  stopAuto(game, false);
  game.auto = true;
  const tick = () => {
    if (!game.auto) return;
    const r = draw(game);
    if (r.error) return stopAuto(game);
    autoTimers.set(game._id, setTimeout(tick, Math.max(4, game.settings.autoInterval) * 1000));
  };
  autoTimers.set(game._id, setTimeout(tick, 1200));
  broadcast(game);
}

function stopAuto(game, notify = true) {
  clearTimeout(autoTimers.get(game._id));
  autoTimers.delete(game._id);
  game.auto = false;
  if (notify) broadcast(game);
}

// ---------------------------------------------------------------- middleware
async function loadGame(req, res, next) {
  const id = String(req.params.id || '').toUpperCase();
  const game = await store.get(id).catch(() => null);
  if (!game) return res.status(404).json({ error: 'Partita non trovata' });
  req.game = game;
  next();
}

function admin(req, res, next) {
  const key = req.get('x-admin-key') || req.query.key;
  if (!key || key !== req.game.adminKey) return res.status(403).json({ error: 'Chiave di regia non valida' });
  next();
}

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ---------------------------------------------------------------- API pubbliche
app.post('/api/games', wrap(async (req, res) => {
  let game = newGame(req.body && req.body.title);
  while (await store.get(game._id)) game._id = shortId();
  await store.save(game, true);
  res.json({ id: game._id, adminKey: game.adminKey, regiaPin: game.regiaPin });
}));

// sblocco della regia da un altro dispositivo con il PIN a 6 cifre (con limite ai tentativi)
const unlockAttempts = new Map();
app.post('/api/games/:id/unlock', loadGame, (req, res) => {
  const k = `${req.ip}|${req.game._id}`;
  const a = unlockAttempts.get(k) || { n: 0, t: now() };
  if (now() - a.t > 10 * 60 * 1000) { a.n = 0; a.t = now(); }
  if (a.n >= 10) return res.status(429).json({ error: 'Troppi tentativi, riprova tra qualche minuto' });
  if (String(req.body.pin || '').trim() !== req.game.regiaPin) {
    a.n++;
    unlockAttempts.set(k, a);
    return res.status(403).json({ error: 'PIN di regia errato' });
  }
  unlockAttempts.delete(k);
  res.json({ adminKey: req.game.adminKey });
});

app.get('/api/games/:id', loadGame, (req, res) => res.json(publicState(req.game)));

app.get('/api/games/:id/logo', loadGame, (req, res) => {
  const logo = req.game.settings.logo;
  if (!logo) return res.status(404).end();
  const m = /^data:(image\/[a-z+.-]+);base64,(.+)$/.exec(logo);
  if (!m) return res.status(404).end();
  res.set('Content-Type', m[1]);
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(Buffer.from(m[2], 'base64'));
});

app.get('/api/games/:id/qr.svg', loadGame, wrap(async (req, res) => {
  const url = `${baseUrl(req)}/p/${req.game._id}`;
  const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  res.set('Content-Type', 'image/svg+xml');
  res.send(svg);
}));

app.get('/api/games/:id/join-url', loadGame, (req, res) => res.json({ url: `${baseUrl(req)}/p/${req.game._id}` }));

function playerView(game, tok) {
  const p = game.players[tok];
  return {
    token: tok,
    name: p.name,
    pin: p.pin,
    covered: p.covered || {},
    coveredTs: p.coveredTs || 0,
    cards: p.cards.map((n) => ({ n, rows: game.cards[n - 1].rows })),
  };
}

app.post('/api/games/:id/join', loadGame, wrap(async (req, res) => {
  const game = req.game;
  if (!game.settings.joinOpen) return res.status(403).json({ error: 'Le iscrizioni sono chiuse: chiedi alla regia.' });
  const count = Math.min(MAX_CARDS_PER_PLAYER, Math.max(1, parseInt(req.body.count, 10) || 1));
  const name = String(req.body.name || '').trim().slice(0, 40);
  if (!name) return res.status(400).json({ error: 'Scrivi il tuo nome per prendere la cartella' });
  const cards = takeCards(game, count);
  if (!cards) return res.status(409).json({ error: 'Cartelle esaurite' });
  const tok = token();
  cards.forEach((c) => { c.owner = tok; });
  game.players[tok] = { name, pin: pin(), cards: cards.map((c) => c.n), covered: {}, coveredTs: 0, joinedAt: now(), lastSeen: now() };
  await store.save(game, true);
  broadcast(game);
  io.to(`admin:${game._id}`).emit('players-changed');
  res.json(playerView(game, tok));
}));

app.get('/api/games/:id/player/:token', loadGame, (req, res) => {
  const p = req.game.players[req.params.token];
  if (!p) return res.status(404).json({ error: 'Giocatore non trovato' });
  p.lastSeen = now();
  res.json(playerView(req.game, req.params.token));
});

app.put('/api/games/:id/player/:token/covered', loadGame, (req, res) => {
  const p = req.game.players[req.params.token];
  if (!p) return res.status(404).json({ error: 'Giocatore non trovato' });
  const covered = {};
  for (const n of p.cards) {
    const allowed = new Set(req.game.cards[n - 1].rows.flat().filter(Boolean));
    const list = (req.body.covered && req.body.covered[n]) || [];
    covered[n] = [...new Set(list.map(Number).filter((x) => allowed.has(x)))];
  }
  p.covered = covered;
  p.coveredTs = Number(req.body.ts) || now();
  p.lastSeen = now();
  store.save(req.game);
  res.json({ ok: true });
});

// rientro da un altro dispositivo: numero cartella + PIN
app.post('/api/games/:id/recover', loadGame, (req, res) => {
  const game = req.game;
  const card = game.cards[(parseInt(req.body.card, 10) || 0) - 1];
  const p = card && card.owner && game.players[card.owner];
  if (!p || p.pin !== String(req.body.pin || '').trim()) return res.status(403).json({ error: 'Numero cartella o PIN errati' });
  res.json(playerView(game, card.owner));
});

// ---------------------------------------------------------------- API di regia
app.get('/api/games/:id/admin', loadGame, admin, (req, res) => {
  const g = req.game;
  res.json({
    state: publicState(g),
    settings: { ...g.settings, logo: undefined, hasLogo: !!g.settings.logo },
    players: Object.values(g.players).map((p) => ({ name: p.name, cards: p.cards, pin: p.pin, joinedAt: p.joinedAt, lastSeen: p.lastSeen })),
    paper: g.cards.filter((c) => c.paper).map((c) => ({ n: c.n, label: c.label || '' })),
    paperLots: g.paperLots,
    partita: g.partita,
    drawnAt: g.drawnAt,
    regiaPin: g.regiaPin,
    history: g.history.map((h) => ({ round: h.round, partita: h.partita, prizes: h.prizes, count: h.drawn.length })),
    totalCards: g.cards.length,
  });
});

app.post('/api/games/:id/draw', loadGame, admin, (req, res) => {
  const r = draw(req.game, req.body.number);
  res.status(r.error ? 400 : 200).json(r);
});

app.post('/api/games/:id/undraw', loadGame, admin, (req, res) => {
  const r = undraw(req.game, req.body.number);
  res.status(r.error ? 400 : 200).json(r);
});

app.post('/api/games/:id/auto', loadGame, admin, (req, res) => {
  if (req.body.on) startAuto(req.game);
  else stopAuto(req.game);
  res.json({ auto: req.game.auto });
});

app.post('/api/games/:id/settings', loadGame, admin, wrap(async (req, res) => {
  const s = req.game.settings;
  const b = req.body || {};
  if (typeof b.title === 'string') s.title = b.title.trim().slice(0, 80) || 'Tombolata';
  if (typeof b.subtitle === 'string') s.subtitle = b.subtitle.trim().slice(0, 120);
  if (THEMES.includes(b.theme)) s.theme = b.theme;
  if (['manuale', 'digitale'].includes(b.mode)) {
    s.mode = b.mode;
    if (s.mode === 'manuale') stopAuto(req.game, false);
  }
  if (b.autoInterval !== undefined) s.autoInterval = Math.min(60, Math.max(4, parseInt(b.autoInterval, 10) || 8));
  for (const k of ['joinOpen', 'smorfia', 'voice', 'tombolino', 'rowRule']) if (typeof b[k] === 'boolean') s[k] = b[k];
  if (b.prizeCount && typeof b.prizeCount === 'object') {
    s.prizeCount = s.prizeCount || {};
    for (const p of PRIZES) if (b.prizeCount[p] !== undefined) s.prizeCount[p] = Math.min(20, Math.max(1, parseInt(b.prizeCount[p], 10) || 1));
  }
  if (b.logo === null) { s.logo = null; s.logoVersion = now(); }
  if (typeof b.logo === 'string') {
    if (!/^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,/.test(b.logo) || b.logo.length > 1500000) {
      return res.status(400).json({ error: 'Logo non valido o troppo grande' });
    }
    s.logo = b.logo;
    s.logoVersion = now();
  }
  await store.save(req.game, true);
  broadcast(req.game);
  res.json({ ok: true, state: publicState(req.game) });
}));

app.get('/api/games/:id/verify/:card', loadGame, admin, (req, res) => {
  const g = req.game;
  const n = parseInt(req.params.card, 10);
  const card = g.cards[n - 1];
  if (!card || (!card.owner && !card.paper)) return res.status(404).json({ error: `La cartella n° ${req.params.card} non è in gioco` });
  const owner = card.owner ? g.players[card.owner] : null;
  const { rows: rowInfo, ...result } = checkCard(card.rows, g.drawn);
  const options = RULES.rowOptions(n, rowInfo.map((r) => r.count), g.prizes, !!g.settings.rowRule, rowInfo.map((r) => r.reachedAt));
  res.json({
    rowRule: !!g.settings.rowRule,
    options,
    rowsWon: RULES.rowLevels(n, g.prizes),
    n,
    rows: card.rows,
    rowInfo,
    type: card.paper ? 'carta' : 'app',
    name: owner ? owner.name : card.label || '',
    drawnCount: g.drawn.length,
    nextPrize: nextPrize(g),
    alreadyWon: g.prizes.filter((p) => p.card === n).map((p) => p.type),
    ...result,
  });
});

app.post('/api/games/:id/prize', loadGame, admin, (req, res) => {
  const g = req.game;
  const type = req.body.type;
  const n = parseInt(req.body.card, 10);
  if (!PRIZES.includes(type)) return res.status(400).json({ error: 'Premio non valido' });
  const card = g.cards[n - 1];
  if (!card) return res.status(404).json({ error: 'Cartella inesistente' });
  const owner = card.owner ? g.players[card.owner] : null;
  const prize = { type, card: n, name: owner ? owner.name : card.label || '', at: g.drawn.length, ts: now() };
  if (RULES.ROW_PRIZES[type]) {
    // premio di riga: si registra la riga, controllando la regola delle righe se attiva
    const { rows: info } = checkCard(card.rows, g.drawn);
    const opts = RULES.rowOptions(n, info.map((r) => r.count), g.prizes, !!g.settings.rowRule, info.map((r) => r.reachedAt))[type];
    let row = req.body.row === undefined || req.body.row === null ? null : parseInt(req.body.row, 10);
    if (row === null) {
      const ok = opts.filter((o) => o.ok).sort((a, b) => a.at - b.at);
      if (!ok.length) return res.status(400).json({ error: `Nessuna riga valida per ${type}${opts[0] ? ': ' + opts[0].reason : ''}` });
      row = ok[0].row;
    }
    const opt = opts.find((o) => o.row === row);
    if (!opt || !opt.ok) return res.status(400).json({ error: `Riga ${row + 1}: ${opt ? opt.reason : 'non ha abbastanza numeri'}` });
    prize.row = row;
  }
  g.prizes.push(prize);
  // con la tombola si ferma l'estrazione automatica (a meno che non si giochi il tombolino)
  if ((type === 'tombola' && !g.settings.tombolino) || type === 'tombolino') stopAuto(g, false);
  store.save(g);
  io.to(g._id).emit('prize', prize);
  io.to(`admin:${g._id}`).emit('players-changed');
  broadcast(g);
  res.json({ ok: true });
});

app.delete('/api/games/:id/prize/:index', loadGame, admin, (req, res) => {
  const g = req.game;
  g.prizes.splice(parseInt(req.params.index, 10), 1);
  store.save(g);
  broadcast(g);
  res.json({ ok: true });
});

// comandi della regia verso i proiettori (QR grande, messaggi, ricarica...)
app.post('/api/games/:id/display', loadGame, admin, (req, res) => {
  const cmd = req.body || {};
  const allowed = ['qr', 'message', 'reload', 'hideOverlay', 'toggleSidebarQr'];
  if (!allowed.includes(cmd.type)) return res.status(400).json({ error: 'Comando non valido' });
  const value = cmd.value === undefined || cmd.value === null ? null : String(cmd.value).trim().slice(0, 200);
  // il messaggio resta memorizzato: un proiettore che si ricarica lo mostra di nuovo, la regia sa se è visibile
  if (cmd.type === 'message' || cmd.type === 'hideOverlay') {
    req.game.message = cmd.type === 'message' && value ? value : null;
    store.save(req.game);
  }
  io.to(req.game._id).emit('display', { type: cmd.type, value });
  if (cmd.type === 'message' || cmd.type === 'hideOverlay') broadcast(req.game);
  res.json({ ok: true, message: req.game.message || null });
});

// nuova mano: stesse cartelle, numeri e premi azzerati
app.post('/api/games/:id/new-round', loadGame, admin, (req, res) => {
  const g = req.game;
  stopAuto(g, false);
  g.history.push({ round: g.round, partita: g.partita, drawn: g.drawn, prizes: g.prizes, endedAt: now() });
  g.round += 1;
  g.drawn = [];
  g.drawnAt = [];
  g.prizes = [];
  for (const p of Object.values(g.players)) { p.covered = {}; p.coveredTs = now(); }
  store.save(g, true);
  io.to(g._id).emit('new-round', { round: g.round });
  broadcast(g);
  res.json({ ok: true });
});

// nuova partita: tutte le cartelle vengono rigenerate e ridistribuite a caso,
// sia ai giocatori col telefono (stesso numero di cartelle di prima) sia ai lotti di carta (da ristampare)
app.post('/api/games/:id/new-game', loadGame, admin, wrap(async (req, res) => {
  const g = req.game;
  stopAuto(g, false);
  g.history.push({ round: g.round, partita: g.partita, drawn: g.drawn, prizes: g.prizes, endedAt: now() });
  g.history = g.history.slice(-30);
  g.partita += 1;
  g.round += 1;
  g.drawn = [];
  g.drawnAt = [];
  g.prizes = [];
  g.claims = [];
  // azzeramento completo: tutti i telefoni escono e devono rientrare col nome,
  // le cartelle vengono rigenerate e la numerazione riparte da 1 (anche quelle di carta)
  g.players = {};
  g.paperLots = [];
  g.cards = [];
  ensureCards(g, 6);
  await store.save(g, true);
  io.to(g._id).emit('new-game', { partita: g.partita });
  broadcast(g);
  res.json({ ok: true, partita: g.partita });
}));

function parseCardList(g, str) {
  return String(str || '')
    .split(',')
    .flatMap((part) => {
      const [a, b] = part.split('-').map((x) => parseInt(x, 10));
      if (!a) return [];
      const out = [];
      for (let n = a; n <= (b || a) && out.length < 600; n++) out.push(n);
      return out;
    })
    .filter((n) => g.cards[n - 1]);
}

function sendPdf(res, g, cards, perPage, filename) {
  const s = g.settings;
  res.set('Content-Type', 'application/pdf');
  res.set('Content-Disposition', `inline; filename="${filename}.pdf"`);
  cardsPdf({
    title: s.title, subtitle: s.subtitle, theme: s.theme, logo: s.logo, gameId: g._id, partita: g.partita,
    perPage: Number(perPage) === 10 ? 10 : 3,
    cards,
  }).pipe(res);
}

app.get('/api/games/:id/pdf', loadGame, admin, (req, res) => {
  const g = req.game;
  let list = parseCardList(g, req.query.cards);
  if (req.query.lot) {
    const lot = g.paperLots.find((l) => l.id === req.query.lot);
    list = lot ? lot.cards : [];
  }
  if (req.query.allPaper) list = g.cards.filter((c) => c.paper).map((c) => c.n);
  const cards = list.map((n) => ({ n, rows: g.cards[n - 1].rows, name: g.cards[n - 1].label || '' }));
  sendPdf(res, g, cards, req.query.perPage, `cartelle-${g._id}-partita${g.partita}`);
});

// cartelle di carta: si riservano le prossime N cartelle libere e si stampano
app.post('/api/games/:id/paper', loadGame, admin, wrap(async (req, res) => {
  const g = req.game;
  const count = Math.min(300, Math.max(1, parseInt(req.body.count, 10) || 6));
  const label = String(req.body.label || '').trim().slice(0, 40);
  const cards = takeCards(g, count);
  if (!cards) return res.status(409).json({ error: 'Cartelle esaurite' });
  const lot = { id: shortId(6), label, cards: cards.map((c) => c.n), createdAt: now() };
  cards.forEach((c) => { c.paper = true; c.label = label; c.lot = lot.id; });
  g.paperLots.push(lot);
  await store.save(g, true);
  broadcast(g);
  io.to(`admin:${g._id}`).emit('players-changed');
  res.json({ cards: lot.cards, lot: lot.id });
}));

app.get('/api/games/:id/print', loadGame, admin, (req, res) => {
  const g = req.game;
  const list = parseCardList(g, req.query.cards);
  res.json({ state: publicState(g), cards: list.map((n) => ({ n, rows: g.cards[n - 1].rows, name: g.cards[n - 1].label || '' })) });
});

// ---------------------------------------------------------------- pagine
const pub = path.join(__dirname, 'public');
app.use(express.static(pub, { extensions: ['html'] }));
const page = (file) => (req, res) => res.sendFile(path.join(pub, file));
app.get('/g/:id', page('scegli.html'));
app.get('/tombolone/:id', page('tombolone.html'));
app.get('/regia/:id', page('regia.html'));
app.get('/p/:id', page('gioca.html'));
app.get('/stampa/:id', page('stampa.html'));
// illustrazioni natalizie (SVG) per i temi decorati
app.get('/decor/:theme/:name.svg', (req, res) => {
  const { theme, name } = req.params;
  if (!decor.PALETTES[theme] || (name !== 'motivo' && !decor.ICONS.includes(name))) return res.status(404).end();
  const o = Math.min(1, Math.max(0.05, parseFloat(req.query.o) || 1));
  res.set('Content-Type', 'image/svg+xml').set('Cache-Control', 'public, max-age=86400');
  res.send(name === 'motivo' ? decor.patternSvg(theme) : decor.iconSvg(theme, name, o));
});

app.get('/health', (req, res) => res.json({ ok: true, store: store.kind }));

app.use((err, req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Errore del server' });
});

// ---------------------------------------------------------------- socket
io.on('connection', (socket) => {
  socket.on('watch', async ({ id, key } = {}, ack) => {
    const game = await store.get(String(id || '').toUpperCase()).catch(() => null);
    if (!game) return ack && ack({ error: 'Partita non trovata' });
    socket.join(game._id);
    if (key && key === game.adminKey) socket.join(`admin:${game._id}`);
    if (ack) ack({ state: publicState(game), admin: key === game.adminKey });
  });
});

store.init().then(() => {
  server.listen(PORT, () => console.log(`Tombola pronta su http://localhost:${PORT} (archivio: ${store.kind})`));
}).catch((e) => {
  console.error('Impossibile collegarsi al database:', e.message);
  process.exit(1);
});
