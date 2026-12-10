'use strict';
/**
 * Persistenza delle partite. Se è impostata MONGODB_URI usa MongoDB (consigliato su Render,
 * dove il disco è effimero e l'istanza gratuita va in sospensione), altrimenti tiene tutto in memoria.
 */
const { MongoClient } = require('mongodb');

class MemoryStore {
  constructor() { this.games = new Map(); this.kind = 'memoria'; }
  async init() {}
  async get(id) { return this.games.get(id) || null; }
  async save(game) { this.games.set(game._id, game); }
  async list() { return [...this.games.values()]; }
}

class MongoStore {
  constructor(uri) { this.uri = uri; this.kind = 'mongodb'; }
  async init() {
    this.client = new MongoClient(this.uri);
    await this.client.connect();
    const db = this.client.db(process.env.MONGODB_DB || 'tombola');
    this.col = db.collection('games');
    await this.col.createIndex({ updatedAt: 1 });
  }
  async get(id) { return this.col.findOne({ _id: id }); }
  async save(game) { await this.col.replaceOne({ _id: game._id }, game, { upsert: true }); }
}

/** Cache in memoria + scrittura su Mongo raggruppata (debounce) per non rallentare le estrazioni. */
class CachedStore {
  constructor(backend) { this.backend = backend; this.cache = new Map(); this.timers = new Map(); }
  get kind() { return this.backend.kind; }
  async init() { await this.backend.init(); }
  async get(id) {
    if (this.cache.has(id)) return this.cache.get(id);
    const g = await this.backend.get(id);
    if (g) this.cache.set(id, g);
    return g;
  }
  save(game, immediate = false) {
    game.updatedAt = new Date();
    this.cache.set(game._id, game);
    clearTimeout(this.timers.get(game._id));
    const write = () => {
      this.timers.delete(game._id);
      return this.backend.save(game).catch((e) => console.error('Errore salvataggio', e.message));
    };
    if (immediate) return write();
    this.timers.set(game._id, setTimeout(write, 400));
    return Promise.resolve();
  }
}

function createStore() {
  const uri = process.env.MONGODB_URI;
  return new CachedStore(uri ? new MongoStore(uri) : new MemoryStore());
}

module.exports = { createStore };
