'use strict';
const crypto = require('node:crypto');
const { hashPassword, verifyPassword, signToken, verifyToken } = require('./auth');
const { createStore } = require('./store');

const DAY = 24 * 3600 * 1000;
const ACTIVE_WINDOW_MS = 15 * 60 * 1000; // "ativo agora" = visto nos últimos 15 min

function json(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body; // Vercel já parseia
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return null; }
}

const normEmail = (e) => String(e || '').trim().toLowerCase();
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

function publicUser(u) {
  const now = Date.now();
  return {
    id: u.id, email: u.email, nome: u.nome || '',
    criadoEm: u.createdAt, ultimoLogin: u.lastLoginAt || null,
    vistoPorUltimo: u.lastSeenAt || null,
    ativoAgora: !!(u.lastSeenAt && now - Date.parse(u.lastSeenAt) < ACTIVE_WINDOW_MS),
    pagoAte: u.paidUntil || null,
    acessoAtivo: !u.blocked && !!(u.paidUntil && Date.parse(u.paidUntil) > now),
    bloqueado: !!u.blocked,
  };
}

function createHandler(options = {}) {
  const env = options.env || process.env;
  const store = options.store || createStore(env);
  const secret = env.SESSION_SECRET;
  const adminEmail = normEmail(env.ADMIN_EMAIL);
  const adminHash = env.ADMIN_PASSWORD_HASH || '';

  async function auth(req) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const payload = secret && verifyToken(token, secret);
    if (!payload) return null;
    if (payload.role === 'admin') return { role: 'admin', email: payload.sub };
    const users = await store.load();
    const user = users.find((u) => u.id === payload.sub);
    if (!user || user.blocked || user.tokenVersion !== payload.tv) return null; // bloqueado = sessão revogada
    return { role: 'user', user, users };
  }

  return async function handler(req, res) {
    try {
      const url = new URL(req.url, 'http://localhost');
      const route = url.pathname.replace(/\/$/, '') || '/';
      const method = req.method;

      if (!secret) return json(res, 500, { erro: 'Servidor sem SESSION_SECRET configurado.' });

      if (route === '/api/health' && method === 'GET') {
        return json(res, 200, { ok: true, armazenamento: store.kind });
      }

      if (route === '/api/register' && method === 'POST') {
        const body = await readBody(req);
        if (!body) return json(res, 400, { erro: 'Dados inválidos.' });
        const email = normEmail(body.email);
        const senha = String(body.senha || '');
        if (!validEmail(email)) return json(res, 400, { erro: 'E-mail inválido.' });
        if (senha.length < 8) return json(res, 400, { erro: 'A senha precisa ter pelo menos 8 caracteres.' });
        if (email === adminEmail) return json(res, 400, { erro: 'Este e-mail não pode ser cadastrado.' });
        const users = await store.load();
        if (users.some((u) => u.email === email)) return json(res, 409, { erro: 'Este e-mail já tem conta. Faça login.' });
        const user = {
          id: crypto.randomUUID(), email, nome: String(body.nome || '').slice(0, 80),
          passwordHash: await hashPassword(senha),
          createdAt: new Date().toISOString(), lastLoginAt: null, lastSeenAt: null,
          paidUntil: null, blocked: false, tokenVersion: 1,
        };
        users.push(user);
        await store.save(users);
        return json(res, 201, { ok: true, mensagem: 'Conta criada. Agora faça login. O acesso libera depois do pagamento confirmado.' });
      }

      if (route === '/api/login' && method === 'POST') {
        const body = await readBody(req);
        if (!body) return json(res, 400, { erro: 'Dados inválidos.' });
        const email = normEmail(body.email);
        const senha = String(body.senha || '');

        if (adminEmail && email === adminEmail) {
          if (!adminHash || !(await verifyPassword(senha, adminHash))) {
            return json(res, 401, { erro: 'E-mail ou senha incorretos.' });
          }
          return json(res, 200, {
            token: signToken({ sub: email, role: 'admin' }, secret),
            usuario: { email, admin: true, acessoAtivo: true },
          });
        }

        const users = await store.load();
        const user = users.find((u) => u.email === email);
        if (!user || !(await verifyPassword(senha, user.passwordHash))) {
          return json(res, 401, { erro: 'E-mail ou senha incorretos.' });
        }
        if (user.blocked) return json(res, 403, { erro: 'Seu acesso está bloqueado. Fale com o suporte.' });
        user.lastLoginAt = new Date().toISOString();
        user.lastSeenAt = user.lastLoginAt;
        await store.save(users);
        return json(res, 200, {
          token: signToken({ sub: user.id, role: 'user', tv: user.tokenVersion }, secret),
          usuario: { ...publicUser(user), admin: false },
        });
      }

      if (route === '/api/me' && method === 'GET') {
        const session = await auth(req);
        if (!session) return json(res, 401, { erro: 'Sessão inválida ou expirada. Faça login de novo.' });
        if (session.role === 'admin') return json(res, 200, { usuario: { email: session.email, admin: true, acessoAtivo: true } });
        session.user.lastSeenAt = new Date().toISOString();
        await store.save(session.users);
        return json(res, 200, { usuario: { ...publicUser(session.user), admin: false } });
      }

      // ---- Painel admin ----
      if (route.startsWith('/api/admin/')) {
        const session = await auth(req);
        if (!session || session.role !== 'admin') return json(res, 403, { erro: 'Só o administrador pode fazer isso.' });

        if (route === '/api/admin/users' && method === 'GET') {
          const users = await store.load();
          return json(res, 200, { usuarios: users.map(publicUser) });
        }

        const m = route.match(/^\/api\/admin\/users\/([^/]+)\/(block|unblock|grant-30d)$/);
        if (m && method === 'POST') {
          const [, id, action] = m;
          const users = await store.load();
          const user = users.find((u) => u.id === id);
          if (!user) return json(res, 404, { erro: 'Usuário não encontrado.' });
          if (action === 'block') { user.blocked = true; user.tokenVersion += 1; } // revoga sessões na hora
          if (action === 'unblock') { user.blocked = false; }
          if (action === 'grant-30d') {
            const base = Math.max(Date.now(), user.paidUntil ? Date.parse(user.paidUntil) : 0);
            user.paidUntil = new Date(base + 30 * DAY).toISOString();
            user.blocked = false;
          }
          await store.save(users);
          return json(res, 200, { ok: true, usuario: publicUser(user) });
        }
      }

      return json(res, 404, { erro: 'Rota não encontrada.' });
    } catch (err) {
      console.error(err);
      return json(res, 500, { erro: 'Erro interno do servidor.' });
    }
  };
}

module.exports = { createHandler, publicUser };
