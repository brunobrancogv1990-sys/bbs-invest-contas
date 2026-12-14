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
const ADMIN_KEY = 'bbs-invest:admin:v1';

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
  async loadAdmin() {
    const { result } = await this._cmd(['get', ADMIN_KEY]);
    return result ? JSON.parse(result) : null;
  }
  // SET NX: só grava se a chave ainda não existir (setup de uso único,
  // mesmo se duas requisições chegarem ao mesmo tempo).
  async saveAdminIfAbsent(admin) {
    const res = await fetch(this.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['SET', ADMIN_KEY, JSON.stringify(admin), 'NX']),
    });
    if (!res.ok) throw new Error(`KV REST respondeu ${res.status}`);
    const { result } = await res.json();
    return result === 'OK';
  }
}

class FileStore {
  constructor(file) { this.file = file; this.adminFile = `${file}.admin.json`; this.kind = 'arquivo-local-teste'; }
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
  async loadAdmin() {
    try { return JSON.parse(await fs.readFile(this.adminFile, 'utf8')); }
    catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  }
  async saveAdminIfAbsent(admin) {
    await fs.mkdir(path.dirname(this.adminFile), { recursive: true });
    try {
      await fs.writeFile(this.adminFile, JSON.stringify(admin, null, 2), { flag: 'wx' });
      return true;
    } catch (e) {
      if (e.code === 'EEXIST') return false;
      throw e;
    }
  }
}

function createStore(env = process.env) {
  const kv = kvConfig(env);
  if (kv) return new KvStore(kv);
  return new FileStore(env.DATA_FILE || path.join(__dirname, '..', 'data', 'users.json'));
}

module.exports = { createStore, kvConfig, FileStore, KvStore };
