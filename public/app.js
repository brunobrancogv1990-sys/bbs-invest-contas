'use strict';
const $ = (id) => document.getElementById(id);
const token = () => localStorage.getItem('bbs_token') || '';

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.erro || 'Algo deu errado. Tente de novo.');
  return data;
}

function mostrarLogado(u) {
  $('form').hidden = true;
  $('logado').hidden = false;
  $('linkAdmin').hidden = !u.admin;
  $('status').textContent = u.admin
    ? `Você entrou como administrador (${u.email}).`
    : u.acessoAtivo
      ? `Acesso ativo até ${new Date(u.pagoAte).toLocaleDateString('pt-BR')}. Bom uso!`
      : 'Sua conta existe, mas o acesso ainda não foi liberado. Depois de pagar, o acesso libera por 30 dias.';
}

async function conferirSessao() {
  if (!token()) return;
  try { mostrarLogado((await api('/api/me')).usuario); }
  catch { localStorage.removeItem('bbs_token'); }
}

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('msg').textContent = 'Entrando…';
  try {
    const data = await api('/api/login', { method: 'POST',
      body: JSON.stringify({ email: $('email').value, senha: $('senha').value }) });
    localStorage.setItem('bbs_token', data.token);
    $('msg').textContent = '';
    mostrarLogado(data.usuario);
  } catch (err) { $('msg').textContent = err.message; }
});

$('cadastrar').addEventListener('click', async () => {
  $('msg').textContent = 'Criando conta…';
  try {
    const data = await api('/api/register', { method: 'POST',
      body: JSON.stringify({ nome: $('nome').value, email: $('email').value, senha: $('senha').value }) });
    $('msg').textContent = data.mensagem;
  } catch (err) { $('msg').textContent = err.message; }
});

$('sair').addEventListener('click', () => { localStorage.removeItem('bbs_token'); location.reload(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
conferirSessao();
