'use strict';
const $ = (id) => document.getElementById(id);
const token = () => localStorage.getItem('bbs_token') || '';
const fmt = (d) => (d ? new Date(d).toLocaleString('pt-BR') : '—');
const fmtDia = (d) => (d ? new Date(d).toLocaleDateString('pt-BR') : '—');

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.erro || 'Algo deu errado.');
  return data;
}

async function acao(id, nome) {
  try {
    await api(`/api/admin/users/${id}/${nome}`, { method: 'POST', body: '{}' });
    await carregar();
  } catch (err) { $('msg').textContent = err.message; }
}

async function carregar() {
  try {
    const { usuarios } = await api('/api/admin/users');
    const vazio = 'Nenhum cliente ainda. Quando alguém criar conta, ela aparece aqui com os botões Liberar 30 dias, Bloquear e Desbloquear.';
    $('msg').textContent = usuarios.length ? '' : vazio;
    $('linhas').innerHTML = usuarios.map((u) => {
      const situacao = u.bloqueado ? '<span class="tag bad">Bloqueado</span>'
        : u.acessoAtivo ? '<span class="tag ok">Pago / ativo</span>'
        : '<span class="tag wait">Aguardando pagamento</span>';
      return `<tr>
        <td><strong>${u.nome || ''}</strong><br>${u.email}</td>
        <td>${u.ativoAgora ? '🟢 Sim' : '⚪ Não'}</td>
        <td>${fmt(u.ultimoLogin)}</td>
        <td>${fmtDia(u.pagoAte)}</td>
        <td>${situacao}</td>
        <td>
          <button class="b-green" data-id="${u.id}" data-acao="grant-30d">Liberar 30 dias</button>
          ${u.bloqueado
            ? `<button class="b-blue" data-id="${u.id}" data-acao="unblock">Desbloquear</button>`
            : `<button class="b-red" data-id="${u.id}" data-acao="block">Bloquear</button>`}
        </td></tr>`;
    }).join('') || `<tr><td colspan="6">${vazio}</td></tr>`;
    document.querySelectorAll('button[data-acao]').forEach((b) =>
      b.addEventListener('click', () => acao(b.dataset.id, b.dataset.acao)));
  } catch (err) {
    $('msg').textContent = `${err.message} Entre como administrador na página inicial.`;
    $('linhas').innerHTML = '';
  }
}

async function criarSenha(event) {
  event.preventDefault();
  const senha = $('setupSenha').value;
  const confirmarSenha = $('setupConfirmar').value;
  if (senha.length < 8) { $('msg').textContent = 'A senha precisa ter pelo menos 8 caracteres.'; return; }
  if (senha !== confirmarSenha) { $('msg').textContent = 'As senhas não conferem. Digite a mesma senha nos dois campos.'; return; }
  try {
    const data = await api('/api/admin/setup', {
      method: 'POST',
      body: JSON.stringify({ senha, confirmarSenha }),
    });
    localStorage.setItem('bbs_token', data.token);
    $('setup').hidden = true;
    $('painel').hidden = false;
    $('msg').textContent = 'Senha criada. Bem-vindo ao painel!';
    await carregar();
  } catch (err) { $('msg').textContent = err.message; }
}

async function iniciar() {
  try {
    const status = await api('/api/admin/setup');
    if (status.email) $('setupEmail').textContent = status.email;
    if (status.precisaCriarSenha) {
      $('setup').hidden = false;
      $('painel').hidden = true;
      return;
    }
  } catch { /* se a consulta falhar, mostra o painel como antes */ }
  $('setup').hidden = true;
  $('painel').hidden = false;
  await carregar();
}

$('setup').addEventListener('submit', criarSenha);
$('atualizar').addEventListener('click', carregar);
iniciar();
