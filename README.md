# Rumo

Plataforma pessoal de produtividade: tarefas, projetos, calendário, Kanban e estatísticas, com persistência real em Postgres.

## Stack

| Camada | Tecnologia |
| --- | --- |
| App (UI + API) | Next.js 16 (App Router, Cache Components), React 19, TypeScript |
| Estilo | Tailwind CSS v4, tokens de tema em `src/app/globals.css` (escuro padrão + claro) |
| Banco | Lakebase Postgres (Neon) via Drizzle ORM (`@neondatabase/serverless`) |
| Autenticação | Neon Auth (Better Auth gerenciado) via `@neon/auth` |
| Validação | Zod: os mesmos schemas no front e no back (`src/lib/validation.ts`) |
| Estado no cliente | TanStack Query (cache, atualizações otimistas, revalidação) |
| Kanban | dnd-kit (mouse, toque e teclado) |

## Arquitetura

```
src/
  app/
    (app)/…            páginas autenticadas (renderizadas no cliente: dependem do fuso/hora do usuário)
    auth/sign-in|up    telas públicas de login/cadastro
    api/…              REST: tasks, subtasks, projects, categories, tags, stats, activity, notifications, settings, export
  proxy.ts             protege todas as páginas (redireciona para /auth/sign-in)
  db/schema.ts         entidades e relacionamentos (Drizzle)
  server/
    http.ts            wrapper de rota: sessão obrigatória, validação, mapeamento de erros → JSON
    services/*.ts      regras de negócio (escopo por usuário em toda query)
  lib/
    domain/*.ts        regras puras compartilhadas: datas, recorrência, filtros/ordenação, parser de criação rápida
    validation.ts      schemas Zod
    api.ts             cliente HTTP
  hooks/queries.ts     queries e mutations (otimistas) do TanStack Query
  components/
    ui/                primitivos (Button, Input, Dialog/Sheet, Menu, Confirm, Progress…)
    app/               shell (sidebar, nav mobile, FAB), busca global, notificações, atalhos, tema
    tasks/             linha de tarefa, editor (autosave), criação rápida, filtros
    views/             telas (dashboard, listas, kanban, calendário, projetos, estatísticas, configurações)
drizzle/               migrations SQL versionadas
```

### Entidades

- **user_settings**: nome de exibição, tema, fuso horário, início da semana, lembretes (1:1 com `neon_auth.user`)
- **categories** e **tags**: nome único por usuário (sem diferenciar maiúsculas), cor
- **projects**: nome, descrição, cor, início, prazo, status (ativo/pausado/concluído/arquivado)
- **tasks**: título, descrição, observações, vencimento + horário opcional, prioridade, status, categoria, projeto, foco do dia, posição (Kanban), regra de recorrência, `series_id`, `completed_at`
- **subtasks** (checklist) e **task_tags** (N:N)
- **activity_log**: histórico imutável (sobrevive à exclusão da tarefa)
- **notification_reads**: estado de leitura das notificações (as notificações são derivadas das tarefas)

Todas as tabelas têm `user_id` com FK para `neon_auth.user` e `ON DELETE CASCADE`. Ao excluir uma categoria ou um projeto, a tarefa é mantida (`SET NULL`).

### Regras de negócio relevantes

- **Recorrência**: diária, semanal (com dias da semana), mensal (com ajuste para o fim do mês) e personalizada (a cada N dias/semanas/meses, com data final opcional). Ao concluir uma ocorrência, a próxima é criada na mesma transação. A operação é idempotente: reabrir e concluir de novo não duplica.
- **Estatísticas**: calculadas em SQL sobre as tarefas reais, no fuso do usuário.
- **Notificações**: atraso, vencimento hoje e lembrete N minutos antes de tarefas com horário. Aparecem como aviso na plataforma e, opcionalmente, no navegador.
- **Segurança**: toda rota exige sessão, e toda consulta filtra por `user_id`. Referências a categoria, projeto e tag de outro usuário são rejeitadas. O CSV é protegido contra injeção de fórmulas.

## Desenvolvimento

```bash
npm install
neon checkout dev            # branch de desenvolvimento do Neon (já criada); grava .env.local
npm run db:migrate           # aplica migrations na branch atual
npm run dev                  # http://localhost:3000
```

Variáveis: veja `.env.example`. `NEON_AUTH_COOKIE_SECRET` é da aplicação (gere com `openssl rand -base64 32`). As demais vêm de `neon env pull`.

Scripts: `npm run build`, `npm run lint`, `npm run typecheck`, `npm run db:generate` (após alterar `src/db/schema.ts`).

## Atalhos de teclado

`N` criação rápida · `Shift+N` formulário completo · `Ctrl/⌘+K` ou `/` busca · `G` + letra para navegar (`H` início, `T` tarefas, `D` hoje, `K` kanban, `L` calendário…) · `[` recolhe o menu · `?` lista todos.

Na criação rápida: `hoje`, `amanhã`, `sexta`, `25/12`, `14h`, `!urgente` `!alta` `!baixa`, `#tag`, `@categoria`.

## Produção

1. Fazer deploy na Vercel com as variáveis da branch `production` e um `NEON_AUTH_COOKIE_SECRET` próprio.
2. As migrations rodam sozinhas no build de produção da Vercel (`scripts/migrate.mjs`, só quando `VERCEL_ENV=production`). Para aplicar manualmente: carregue as variáveis da branch `production` no shell e rode `npm run db:migrate`.
3. Adicionar o domínio como trusted domain: `neon neon-auth domain add https://seu-dominio`.
4. Para e-mails de autenticação em produção, configurar SMTP próprio (checklist do Neon Auth).
