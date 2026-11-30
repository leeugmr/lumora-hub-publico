# Lumora HUB

A operação da Lumora em um só lugar: próximos passos de cada sócio, pipeline de leads, clientes e projetos, calendário editorial e decisões.

Feito com Next.js 15, Tailwind 4, shadcn (Base UI) e Supabase.

## Rodar no computador

```bash
npm install
npm run dev
```

Abra http://localhost:3000. Sem Supabase configurado, o HUB roda em **modo local**: os dados ficam só no navegador, começando com dados de exemplo fictícios.

## Ligar o banco (Supabase), uma vez só

1. Crie uma conta em https://supabase.com e um projeto novo (região São Paulo, plano gratuito).
2. No projeto, abra **SQL Editor** e rode, nesta ordem:
   - o conteúdo de `supabase/schema.sql` (cria as tabelas, a segurança e o tempo real);
   - o conteúdo de `supabase/seed.sql` (dados de exemplo fictícios: leads, um cliente, posts, tarefas e decisões).
3. Rode `supabase/team.sql` e preencha a tabela `team_members` com o e-mail de cada sócio (leo, fab, bea, fran). Só esses e-mails conseguem criar conta, e o e-mail define quem a pessoa é no HUB.
4. Em **Authentication > Sign In / Providers**, deixe o cadastro ligado e **Confirm email** ligado. Em **URL Configuration**, use a URL do HUB como Site URL. Cada sócio cria a própria conta em "Criar minha conta".
5. Em **Project Settings > API**, copie a *Project URL* e a chave *anon public*. Copie `.env.example` para `.env.local` e cole os dois valores.
6. Rode `npm run dev` de novo. O HUB passa a pedir login e todos veem os mesmos dados, em tempo real.

## Sobre esta cópia

Esta é a versão pública do código do Lumora HUB, com dados de exemplo fictícios. A versão em uso pela equipe fica em um repositório privado, e os dados reais ficam só no banco, protegidos por login.

## Publicar

1. Suba esta pasta para um repositório no GitHub.
2. Em https://vercel.com, importe o repositório e configure as duas variáveis do `.env.local` em *Environment Variables*.
3. Em *Domains*, adicione o seu domínio e crie o registro CNAME que a Vercel indicar no painel de DNS.
4. Em `supabase/dinheiro-avisos-agenda.sql`, troque `SEU-PROJETO` pelo ID do seu projeto Supabase.

## Claude operando o HUB

Para o Claude ler e escrever no banco (por exemplo, "anota: a Padaria Exemplo quer proposta até sexta"), conecte o **MCP oficial do Supabase** no Claude Code:

```bash
claude mcp add --transport http supabase https://mcp.supabase.com/mcp
```

Na primeira vez ele abre o login do Supabase no navegador. Depois disso, o Claude consulta e atualiza as tabelas `tasks`, `leads`, `clients`, `projects`, `posts`, `decisions` e `notes`.

## Onde fica cada coisa

| Pasta | O quê |
|---|---|
| `src/app` | Telas: Hoje (`/`), Pipeline, Clientes, Conteúdo, Decisões |
| `src/components` | Navegação, tarefas, fichas, anotações |
| `src/lib/store.tsx` | Dados: modo local ou Supabase, com tempo real |
| `src/lib/seed.ts` | Dados de exemplo (fictícios) para o modo local |
| `supabase/` | Esquema e dados iniciais em SQL (`npm run db:seed-sql` regera o seed) |

## Identidade

Azul profundo `#142B45`, verde lima `#B0F500`, branco suave `#F7F9FC` e grafite `#26323E`. Títulos em Unbounded e textos em Onest, até a fonte oficial Lumora Forma ser adicionada em `public/fonts`.
