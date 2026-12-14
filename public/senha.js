'use strict';
// Botão olho: mostrar/ocultar senha em todos os campos de senha da página.
document.querySelectorAll('input[type="password"]').forEach((input) => {
  const wrap = document.createElement('span');
  wrap.className = 'senha-wrap';
  input.parentNode.insertBefore(wrap, input);
  wrap.appendChild(input);

  const olho = document.createElement('button');
  olho.type = 'button';
  olho.className = 'olho';
  olho.textContent = '👁';
  olho.setAttribute('aria-label', 'Mostrar senha');
  olho.setAttribute('aria-pressed', 'false');
  olho.title = 'Mostrar senha';
  olho.addEventListener('click', () => {
    const mostrar = input.type === 'password';
    input.type = mostrar ? 'text' : 'password';
    olho.textContent = mostrar ? '🙈' : '👁';
    olho.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
    olho.setAttribute('aria-pressed', String(mostrar));
    olho.title = mostrar ? 'Ocultar senha' : 'Mostrar senha';
    input.focus();
  });
  wrap.appendChild(olho);
});
