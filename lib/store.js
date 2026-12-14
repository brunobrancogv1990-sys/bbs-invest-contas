'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');

// Armazenamento dos usuários.
// Produção (Vercel): KV REST gratuito (Upstash / Vercel KV) via variáveis
//   KV_REST_API_URL + KV_REST_API_TOKEN
//   (ou UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN)
// Sem essas variáveis: arquivo local JSON — SOMENTE para teste no computador.
// Na Vercel o disco é temporário, então arquivo local NÃO serve para produção.
const KEY = 'bbs-invest:users:v1';

function kvConfig(env = process.env) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
}

class KvStore {
  constructor({ url, token }) { this.url = url; this.token = token; this.kind = 'kv-rest'; }
  async _cmd(parts, body) {
    const res = await fetch(`${this.url}/${parts.map(encodeURIComponent).join('/')}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: `Bearer ${this.token}` },
      body,
    });
    if (!res.ok) throw new Error(`KV REST respondeu ${res.status}`);
    return res.json();
  }
  async load() {
    const { result } = await this._cmd(['get', KEY]);
    return result ? JSON.parse(result) : [];
  }
  async save(users) {
    await this._cmd(['set', KEY], JSON.stringify(users));
  }
}

class FileStore {
  constructor(file) { this.file = file; this.kind = 'arquivo-local-teste'; }
  async load() {
    try { return JSON.parse(await fs.readFile(this.file, 'utf8')); }
    catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  }
  async save(users) {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(users, null, 2));
    await fs.rename(tmp, this.file);
  }
}

function createStore(env = process.env) {
  const kv = kvConfig(env);
  if (kv) return new KvStore(kv);
  return new FileStore(env.DATA_FILE || path.join(__dirname, '..', 'data', 'users.json'));
}

module.exports = { createStore, kvConfig, FileStore, KvStore };
