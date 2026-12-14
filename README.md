# BBS Invest — base de contas

Backend de contas para vender o acesso ao BBS Invest por **R$ 29,90/mês**:
cada comprador tem conta própria (e-mail + senha), e o Bruno tem um painel
simples em português para ver os clientes, liberar 30 dias depois do Pix
manual e bloquear/desbloquear com um toque.

- **Node puro, zero dependências, zero custo** — pronto para a Vercel (plano gratuito).
- **Roda em qualquer aparelho**: é web/PWA responsivo (Android, iPhone, PC),
  dá para adicionar à tela inicial como aplicativo.
- **Senhas** guardadas só com hash forte (scrypt + sal). Nunca em texto puro.
- **Sessão** com token assinado (HMAC) e expiração de 7 dias.
  Bloquear o usuário revoga as sessões dele na hora.

## Páginas

| Página | Para quem |
|---|---|
| `/` (`public/index.html`) | Cliente: criar conta, entrar, ver se o acesso está ativo e até quando |
| `/admin.html` | Bruno: lista de clientes, ativo agora, último login, pago até, botões Liberar 30 dias / Bloquear / Desbloquear |

## API

| Método e rota | O que faz | Quem pode |
|---|---|---|
| `POST /api/register` `{nome, email, senha}` | Cria conta (acesso começa **inativo**) | qualquer um |
| `POST /api/login` `{email, senha}` | Entra; devolve `{token, usuario}` | qualquer um |
| `GET /api/me` | Dados da sessão atual; marca "visto agora" | logado |
| `GET /api/admin/users` | Lista clientes com último login, atividade e vencimento | admin |
| `POST /api/admin/users/:id/grant-30d` | Libera +30 dias (soma ao vencimento atual) | admin |
| `POST /api/admin/users/:id/block` | Bloqueia e revoga sessões | admin |
| `POST /api/admin/users/:id/unblock` | Desbloqueia | admin |
| `GET /api/health` | Confere se está no ar e qual armazenamento está em uso | qualquer um |

O token vai no cabeçalho: `Authorization: Bearer <token>`.

## Armazenamento

- **Produção**: banco KV gratuito via REST (Upstash / Vercel KV), pelas variáveis
  `KV_REST_API_URL` e `KV_REST_API_TOKEN`
  (ou `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`).
- **Sem essas variáveis**: arquivo local `data/users.json` — **só para teste**
  no computador. Na Vercel o disco é temporário, então isso NÃO serve lá.
- Limite conhecido: os usuários ficam numa lista JSON única no KV. Serve bem
  para começar (dezenas/centenas de clientes); se crescer muito, migrar para
  Postgres (ex.: Neon gratuito) é o próximo passo.

## Variáveis de ambiente (produção)

| Variável | O que é |
|---|---|
| `SESSION_SECRET` | Texto longo e aleatório que assina as sessões. Gerar e guardar em segredo. |
| `ADMIN_EMAIL` | E-mail do Bruno para entrar no painel. |
| `ADMIN_PASSWORD_HASH` | Hash da senha do Bruno: `node scripts/hash-password.js 'senha dele'` |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | Banco gratuito persistente. |

Nenhuma credencial real está neste código. Quem define é o Bruno, nas
configurações da Vercel.

## Rodar e testar localmente

```sh
npm test     # 5 testes: cadastro, login, listagem admin, liberar 30 dias, bloquear/desbloquear
npm start    # http://localhost:3000  (precisa das variáveis acima no ambiente)
```

## O que falta para publicar de graça (passo do Bruno)

1. Autorizar/criar o projeto na **Vercel** (conta gratuita dele) apontando para esta pasta.
2. Criar o banco **KV gratuito** (Upstash ou Vercel KV) e copiar URL + token.
3. Definir as 5 variáveis acima nas configurações do projeto na Vercel
   (a senha do admin ele escolhe; o hash sai do script).
4. Publicar (deploy) e testar o login de admin no endereço gerado.

Depois disso, o próximo passo é ligar a tela do aplicativo BBS Invest neste
login (só mostrar o conteúdo completo para quem estiver com acesso ativo) e,
quando ele quiser, automatizar o Pix para liberar sozinho.
