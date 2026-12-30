# Finance Tracker

[![CI](https://github.com/GabrielTeixeira88/finance-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/GabrielTeixeira88/finance-tracker/actions/workflows/ci.yml)

A personal finance app that runs on your own computer: no cloud database, no sign-up, no
telemetry. Built for how money works in Brazil, in Portuguese with English as an option.

**[Try the app](https://gabrielteixeira88.github.io/finance-tracker/)** ·
**[See the 1.0 design](https://gabrielteixeira88.github.io/finance-tracker/design/)** ·
[Em português](#em-português)

Both links run in your browser on invented data. The first is the real app, with everything you
change kept in that tab. The second is an interactive prototype of where it is going.

![Painel: what was spent this month, where it went, and what the accounts hold](docs/images/painel.jpg)

![Movimentações: the month's transactions, with search, filters and categories](docs/images/movimentacoes.jpg)

## What works today

- **Painel**: spending by day, week or month, compared with the period before, by category.
- **Movimentações**: search, filters, categories changed in the list, several at once.
- **Orçamento**: a monthly target for each category, with leftovers that can carry over, and
  fixed bills that are marked as paid when the payment arrives.
- **Accounts and transfers**, where paying a card bill is never counted as spending.
- **Bank import** from OFX files, with a preview that catches duplicates, and optional
  [sync with banks through Pluggy](docs/pluggy.md).
- **Automatic backups**, light and dark mode, Portuguese and English.

## Worth a look in the code

- **Exact money.** Amounts are integers in millionths, never floating point, from the database
  to the charts: [`money.ts`](packages/core/src/money.ts).
- **One API, two places.** The online demo is the same server code running inside the browser on
  SQLite compiled to WebAssembly: [`apps/demo`](apps/demo/src).
- **Decisions written down**, with what was turned down and why:
  [`docs/decisions.md`](docs/decisions.md).
- **Tested** on Linux and Windows for every change, with the web tests running against the real
  API instead of a fake one.

## On the way to 1.0

Version 1.0 is everything in [the design](https://gabrielteixeira88.github.io/finance-tracker/design/):

- [x] Accounts, categories, transactions and transfers
- [x] OFX import, Pluggy sync and backups
- [x] Painel and Movimentações in the new design
- [x] Importar and Configurações in the new design
- [ ] Nubank's CSV files
- [ ] Release v0.1.0, with a Windows program to download
- [x] Monthly budgets by category and fixed bills
- [x] Category rules
- [x] Card bills and installments
- [x] Investments: portfolio, buys, sales and income
- [ ] Investment analysis: allocation, returns and income over time
- [ ] Net worth and goals

## Tech stack

| Area     | Choice                                                              |
| -------- | ------------------------------------------------------------------- |
| Language | TypeScript (strict) everywhere                                      |
| Server   | Node.js 26 and [Hono](https://hono.dev)                             |
| Web      | React 19, Vite, Tailwind CSS, React Router, TanStack Query, i18next |
| Database | SQLite, built into Node.js (`node:sqlite`)                          |
| Tooling  | pnpm workspaces, Biome, Vitest, GitHub Actions                      |

The reasons behind these choices are in [docs/decisions.md](docs/decisions.md).

## Getting started

You need [Node.js 26](https://nodejs.org) or newer and [pnpm 12](https://pnpm.io).

```sh
pnpm install
pnpm start
```

`pnpm start` builds the app and runs it at <http://127.0.0.1:8787>, with your real data
(see [below](#where-your-data-lives)). Open that address in your browser; stop the app with
<kbd>Ctrl</kbd>+<kbd>C</kbd>.

### Development

```sh
pnpm dev
```

The web app opens at <http://127.0.0.1:5173>, with changes applied as you save, and the API
runs at <http://127.0.0.1:8787>. It uses a separate database in `.data/`.

| Command          | What it does                                    |
| ---------------- | ----------------------------------------------- |
| `pnpm start`     | Builds the app and runs it, with your real data |
| `pnpm dev`       | Starts the API and the web app for development  |
| `pnpm demo`      | Runs the online demo locally                    |
| `pnpm test`      | Runs all tests                                  |
| `pnpm typecheck` | Checks types in every package                   |
| `pnpm check`     | Lints and checks formatting                     |
| `pnpm format`    | Fixes formatting and safe lint issues           |
| `pnpm build`     | Builds the web app and the demo for production  |

## Where your data lives

Everything is stored in one file, `finance-tracker.db`, in your user's app data folder:

| System  | Folder                                                 |
| ------- | ------------------------------------------------------ |
| Windows | `%APPDATA%\finance-tracker`                            |
| macOS   | `~/Library/Application Support/finance-tracker`        |
| Linux   | `$XDG_DATA_HOME/finance-tracker` (or `~/.local/share`) |

Set `FINANCE_TRACKER_DATA_DIR` to use another folder. `pnpm dev` uses `.data/` inside the
repository instead, so development never touches your real data. That folder is ignored by
Git.

## Backups

The app backs up your data by itself, once a day and before updates change the database, into
a `backups` folder next to it. Settings shows them and makes one when you ask.
[docs/backups.md](docs/backups.md) explains where they are, how to keep a copy elsewhere and how
to restore one.

## Syncing with Pluggy

Bank files are not the only way in: the app can also bring in transactions through
[Pluggy](https://pluggy.ai), for personal use through Meu Pluggy. It is off until the server
has Pluggy credentials; [docs/pluggy.md](docs/pluggy.md) shows how to set it up.

## Project structure

```text
apps/
  server/   API (Hono on Node.js)
  web/      User interface (React + Vite)
  demo/     Online demo: the web app and API in the browser, with invented data
packages/
  core/     Shared domain code, such as the exact Money type
docs/       Decision log and API reference
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the branch, commit and pull request conventions.

## Em português

O **Finance Tracker** é um app de finanças pessoais que roda no seu próprio computador. Seus
dados financeiros ficam com você: sem banco de dados na nuvem, sem cadastro e sem telemetria.

- A interface é em português do Brasil, com inglês como opção.
- Os valores são em reais (BRL) e nunca são calculados com números de ponto flutuante.
- Os dados ficam em um único arquivo SQLite na pasta de dados do seu usuário (no Windows,
  `%APPDATA%\finance-tracker`).
- Já funcionam: painel de gastos, movimentações com busca e filtros, orçamento por categoria,
  contas fixas, regras de categorias, faturas do cartão, parcelas, carteira de investimentos,
  contas, transferências, importação de extratos OFX, conexão com bancos pelo Pluggy e cópias
  de segurança.
- Até a versão 1.0: análises dos investimentos, patrimônio e metas.
  O [protótipo do design](https://gabrielteixeira88.github.io/finance-tracker/design/) mostra
  como vai ficar.

Para experimentar sem instalar nada, abra a
[demonstração online](https://gabrielteixeira88.github.io/finance-tracker/), com dados
fictícios. Ela roda toda no seu navegador, e o que você mudar fica só naquela aba.

Para usar, instale o Node.js 26 e o pnpm 12, e depois execute `pnpm install` e `pnpm start`.
O app abre em <http://127.0.0.1:8787>. Para desenvolver, use `pnpm dev`, que abre o app em
<http://127.0.0.1:5173> com um banco de dados separado.

O app faz cópias de segurança sozinho, uma vez por dia e antes de atualizações, na pasta
`backups` ao lado dos dados, e em Configurações você vê as cópias e pode fazer uma na hora. Como restaurar uma cópia está em
[docs/backups.md](docs/backups.md), em inglês.

A sincronização com o Pluggy é opcional e fica desligada até você configurar as credenciais
no servidor. O passo a passo, em inglês, está em [docs/pluggy.md](docs/pluggy.md).

## License

[MIT](LICENSE)
