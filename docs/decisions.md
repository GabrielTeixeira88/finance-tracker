# Decisions

Short records of the choices that shape this project, oldest first. Add an entry when a
choice would be hard to reverse later. Do not rewrite old entries; add a new one that
replaces them.

## 1. Start fresh instead of evolving v0

_2026-12-07_

The first version ([finance-tracker-v0](https://github.com/GabrielTeixeira88/finance-tracker-v0),
archived) grew too large and adapted AGPL-licensed frontend code from another project. This
repository starts clean under the MIT license. Code from AGPL projects is not copied here,
including the parts of v0 that were adapted from them. Screenshots may still be used as
visual references. MIT-licensed code may be reused with attribution.

## 2. TypeScript everywhere

_2026-12-07_

We considered Python with FastAPI (v0's backend) and Java with Spring Boot. We chose
TypeScript for the server, the web app and shared code. One language means one toolchain and
one test runner, and the same types and validation run on both sides of the API. The cost is
that JavaScript has no built-in decimal type; see decision 4.

## 3. Local first, with Docker later

_2026-12-07_

Data will live in one SQLite file in the user's data folder (`%APPDATA%\finance-tracker` on
Windows), never inside the repository. The API listens on `127.0.0.1` by default. Self-hosting
will come later as a single Docker image, with the server also serving the built web app. A
database server, Redis or background workers are not needed for a single user.

## 4. Exact money

_2026-12-07_

Amounts are never JavaScript `number` values. They are stored as integer micro-units
(1 real = 1,000,000 micro-units) and handled as `BigInt`. They travel over the API as decimal
strings such as `"1234.56"`. Division and interest rates use a decimal library with explicit
rounding. Every amount carries its currency code.

## 5. Portuguese first, BRL only

_2026-12-07_

The interface defaults to Brazilian Portuguese, with English as an option, using i18next.
Portuguese texts are the reference and English must define the same keys. Version 1 supports
only Brazilian reais (BRL), but amounts still store their currency so more can be added
later. Code, commits and documentation are written in English.

## 6. Tooling

_2026-12-07_

- **pnpm workspaces**: `apps/server` and `apps/web` for the applications, `packages/*` for shared code.
- **Node.js 26** runs the server's TypeScript directly, so the server has no build step.
- **Biome** handles both linting and formatting. **Vitest** runs the tests.
- **GitHub Actions** runs the checks on Linux and Windows.
- **Package age:** pnpm installs only package versions published at least seven days ago,
  and Dependabot waits the same seven days.

## 7. Version 1 scope

_2026-12-07_

Version 1 covers:

- accounts
- categories
- income and expense transactions
- transfers between accounts (never counted as income or expense)
- a dashboard
- importing Nubank exports

Investments and fixed income (CDB, Tesouro Direto) come in version 2.

## 8. Node's built-in SQLite and plain SQL

_2026-12-07_

The plan was better-sqlite3 with the Drizzle ORM. Drizzle's stable release reads SQLite
integers only as JavaScript numbers, which conflicts with decision 4. Node.js 26 includes
SQLite (`node:sqlite`) and can return every integer as a `bigint`. We use it directly, with
plain SQL and no ORM, which also means no native module to install.

- Tables are `STRICT`, so SQLite itself refuses to store a fractional number in a money column.
- Every connection turns on foreign keys, WAL mode, `synchronous = FULL` and a 5-second wait
  for locks.
- Migrations are numbered `.sql` files that run in order, each in its own transaction. The
  database's `user_version` records the last one applied. An applied migration is never
  edited; changes go in a new file.

## 9. Web interface building blocks

_2026-12-07_

- **Routing:** React Router, with real paths such as `/settings` rather than `#/settings`.
  Paths stay in English and the menu shows translated names. When the server starts serving
  the built app, it must answer unknown paths with `index.html` so the router can handle them.
- **No component library.** Forms, menus and dialogs use native HTML elements (`<select>`,
  `<dialog>`) styled with Tailwind. They are accessible without extra code and keep the app
  small. A headless library can be added later for controls HTML lacks, such as a searchable
  list, as its own decision.
- **Icons:** [Lucide](https://lucide.dev) (ISC license), imported one icon at a time.
- **Look:** one accent color (indigo for now), defined in `apps/web/src/styles.css`, with green
  and red kept for money in and out. Light and dark mode follow the system setting.

## 10. Pluggy sync and a demo join version 1

_2026-12-07_

This extends decision 7. Version 1 also includes:

- **Pluggy sync.** [Pluggy](https://pluggy.ai) connects to Brazilian banks and returns their
  accounts and transactions. It is optional: the app works fully without it, through file
  imports. Bank data passes through Pluggy's servers on its way in, but everything the app
  stores stays on your computer. Synced transactions go through the same preview and duplicate
  checks as file imports, and remember where they came from. Pluggy credentials are never
  committed, logged, sent to the browser or stored as plain text in the database.
- **An online demo with invented data.** A public link opens the app filled with fictional
  accounts and transactions, so anyone can try it without installing anything. It is
  read-only: visitors can look around but not save changes, so they never see each other's
  edits. It never uses real data, and the same data provides the README screenshots. How it is
  hosted will be decided when it is built.

## 11. How the web app talks to the API

_2026-12-07_

- **One small client** in `apps/web/src/api` wraps `fetch` and uses the types from
  `packages/core`, so both sides agree on the shape of the data. Error answers become an
  `ApiError` carrying the stable `code`, which the app translates.
- **The transport can be swapped.** The client takes the function that sends requests as a
  parameter. Web tests pass the real API running on an in-memory database, not hand-written
  fake answers, so a mismatch between the app and the server fails a test. The online demo
  (decision 10) can plug in the same way.
- **Tests and app code are type-checked separately.** Tests run in Node and may import the
  server, so they get Node's types; the app code is checked with browser types only.

## 12. Signed amounts and calculated balances

_2026-12-07_

- **Amounts carry their sign.** Income is positive and an expense is negative, so an account's
  balance is simply the sum of its amounts, and bank exports, which are signed too, map
  directly. The database refuses an income below zero or an expense above it.
- **Balances are never stored.** They are calculated from transactions when asked for, so they
  can never drift from the history. SQLite adds the `INTEGER` micro-units exactly and stops
  with an error rather than round.
- **Opening balances are transactions** of their own kind, one per account at most. They can be
  negative, have no category and never count as income or expense.
- **The database checks what it can.** Foreign keys make each transaction use its account's
  currency and a category of its own kind, even if the API's checks were bypassed.
- **Lists continue from where the last page ended** (keyset pagination) instead of counting
  rows from the start, so changes between pages never repeat or skip a transaction.

## 13. Transfers as two linked transactions

_2026-12-07_

- **A transfer is a pair of transactions** of kind `transfer`, its legs, sharing a
  `transfer_id`: a negative leg leaving one account and a positive leg arriving in another.
  Each account's balance is still the sum of its amounts, so balances need no special case.
- **Transfers are never income or expenses.** Legs have no category, and totals of what came
  in and went out leave them out, like opening balances.
- **A transfer changes only as a whole.** Its own API creates, edits and deletes both legs in
  one SQLite transaction. The transactions API lists legs but won't change or delete one
  alone, so the two sides can't disagree.
- **No separate transfer table.** The pair is the transfer. The database ensures that
  `transfer_id` is set exactly on transfer legs, that no leg is zero, and that a transfer has
  at most one leg each way.
- **Legs keep their own amounts and dates.** For now a transfer has one date and amount, since
  only BRL exists. Storing them per leg leaves room for a transfer that arrives a day later
  or changes currency, without rebuilding the table.

## 14. Dashboard figures from transactions

_2026-12-07_

- **Reports are calculated on each request** from transactions, like balances, so the
  dashboard can never disagree with the transaction list. Nothing is cached or stored.
- **Income and expenses count only those two kinds.** Transfers move money between the
  person's own accounts, and opening balances are what accounts already held, so neither is
  money earned or spent.
- **Months are calendar months of the transaction's day**, with no time zone involved.
- **Amounts stay grouped by currency** and are never converted. Expenses keep their negative
  sign in the API, like the transactions they add up.
- **Charts never turn money into `number`.** Bar lengths are ratios worked out with
  `BigInt` micro-units, and every bar shows its exact amount as text.

## 15. Importing bank files

_2026-12-08_

- **A preview comes first, and saves nothing.** The browser reads the file and sends its text
  with the chosen account. The server reads it and answers what each row would become and
  whether it is already there. Files are limited to 2 MB.
- **Importing sends the file again,** with the rows the person chose. The server reads it
  again, checks for duplicates again and saves everything in one SQLite transaction, or
  nothing. No half-finished import is kept on the server between the two steps.
- **The bank's own id identifies a transaction.** An OFX `FITID`, for example, is stored with
  the transaction it became, unique within its account. A row whose id is already there is a
  duplicate and cannot be imported twice. When the bank now gives it another amount, the preview
  shows both and the person can take the bank's. Nothing else is overwritten, and nothing
  changes by itself, since the amount may have been edited on purpose.
- **Other likely duplicates are the person's call.** A row without a known id that has the same
  account, day and amount as an existing transaction is a possible duplicate: shown, left
  unselected, and imported only if the person chooses it. Its own id doesn't rule that out:
  Pluggy and a bank's files number the same transaction differently. A transaction from another
  source, such as one typed in or the other side of a transfer, also matches up to 3 days apart,
  since each side can date it differently. Each existing transaction matches at most one row.
- **Every import is recorded,** with its account, file format, file name and time, and the
  transactions it created point to it.
- **Rows become income or expenses by their sign.** A row can instead become a transfer with
  another account, such as a credit card bill paid from a checking account, so it is not
  counted as income or spending. Nothing is guessed: categories and transfers are the
  person's choices.
- **A bill payment has to be decided.** A row that looks like a card's bill being paid, by its
  description or because Pluggy says so, has no default: the preview asks for the account on the
  other side before importing it. Income or an expense can still be chosen, such as for a phone
  bill that reads the same.
- **File contents are never logged.** Errors say which row is wrong and why, never what it
  contains.

## 16. Syncing with Pluggy

_2026-12-08_

This shapes the Pluggy sync from decision 10.

- **Personal use through Meu Pluggy.** The app follows Pluggy's free path for reading your own
  accounts: you connect your banks at [Meu Pluggy](https://meu.pluggy.ai), connect Meu Pluggy
  to an application in the Pluggy dashboard, and give the app that application's client id and
  secret and the connection's item id. The app embeds no Pluggy widget and never sees a bank
  password. Pluggy allows this only for personal, non-commercial use, with a few connections,
  and refreshes the data once a day by itself; the app reads it and never asks for refreshes.
- **Credentials stay in the environment.** The server reads `PLUGGY_CLIENT_ID` and
  `PLUGGY_CLIENT_SECRET` from its environment, which may come from a `.env` file that Git
  ignores. They are never stored in the database, sent to the browser or logged; the browser
  only learns whether Pluggy is set up. The API key Pluggy gives in exchange, valid for two
  hours, is kept in memory only.
- **Pluggy stays behind one module.** `apps/server/src/pluggy` is the only code that knows
  Pluggy's addresses and answers. It hands the rest of the app plain accounts and transactions,
  then the same statement rows a bank file gives. Its errors never include what Pluggy sent.
- **A sync is an import.** The preview, duplicate checks, choices, transfers and provenance work
  as for files (decision 15), with Pluggy's transaction id as the bank id. Pluggy's data can
  change between the preview and the import, so rows are chosen by that id rather than by
  position, and the server asks Pluggy again before saving. Calls to Pluggy happen before the
  database transaction, never inside it.
- **Amounts are read from their digits.** Pluggy sends amounts as JSON numbers; the app reads
  the digits from the answer's text and never through a JavaScript number.
- **Purchases abroad come in at their amount in reais.** Pluggy gives their amount in the
  purchase's currency and, apart, in the account's. The app uses the second, rounded to the cent,
  and leaves the purchase out of the preview, saying so, while Pluggy doesn't have it. It never
  converts by itself.
- **Signs and days follow the app.** Pluggy reports credit card charges as positive and
  payments as negative; the app flips them, so money going out is negative everywhere. A
  transaction's day is the calendar day of Pluggy's timestamp when it is midnight UTC, which is
  how Pluggy writes a plain date, and otherwise the day in São Paulo.
- **Pending transactions are the person's call.** Purchases on an open card bill stay pending
  for weeks, so they are shown, marked as pending, and start unchosen: their amount can still
  change. Pluggy keeps a transaction's id when it is posted, so one imported while pending is
  later recognized, and its new amount offered.

## 17. Only the app's own pages use the API

_2026-12-09_

The API listens on loopback, but the person's browser can reach it from any site they visit.
Two rules keep other sites out without logins or tokens:

- **Requests must name this computer.** While the server listens on loopback, it answers only
  to `localhost`, `127.0.0.1` and `[::1]` (and the loopback address it listens on). A site
  could otherwise point its own name at 127.0.0.1 and read the answers as its own, which is
  called DNS rebinding. Listening on another address, chosen with `HOST`, turns this check
  off, since the server cannot know its names there.
- **Changes must come from the app's own origin.** Browsers send some cross-site `POST`
  requests without asking the server first, but always with an `Origin` header. A request
  that changes something and has an `Origin` other than the server's own is refused, so a
  page elsewhere cannot add or change data. Requests without `Origin`, such as from `curl`,
  are allowed.

The development proxy keeps the page's host name, so pages served by Vite count as the app's
own.

## 18. Backups

_2026-12-09_

- **Complete copies, next to the data.** A backup is a whole SQLite database in the `backups`
  folder of the data folder, named by its time in UTC and why it was made, such as
  `finance-tracker-2026-12-09T15-30-05-123Z-daily.db`. Any SQLite tool can open one. Nothing is
  uploaded anywhere; copying the folder to another disk is up to the person.
- **Made safely while the app runs.** SQLite writes the copy with `VACUUM INTO`, from one
  consistent read. The copy gets a temporary name, is flushed to disk, and must pass SQLite's
  `quick_check` and be at the database's schema version before it gets its real name. So a file
  with a backup's name is always complete.
- **When.** Once a day: when the server starts and every hour while it runs, if no backup of any
  kind is a day old. Before migrations change an existing database's schema. And when the person
  asks for one.
- **How many.** The newest 30 daily backups are kept and older daily ones deleted. Backups made
  before an update or on request are kept until the person deletes them. Only files with a
  backup's name are ever deleted, and only daily ones.
- **Restoring is by hand, for now.** The app is stopped and the database file replaced with a
  backup, as `docs/backups.md` explains. Replacing the database of a running app would need
  every request to stop first, which is not worth it for something done rarely.

## 19. The online demo runs in the browser

_2026-12-09_

This settles how decision 10's demo is hosted, and changes what visitors can do in it.

- **A static site on GitHub Pages.** The demo is the web app with the real API (`createApi`)
  running inside the page, on SQLite compiled to WebAssembly
  ([`@sqlite.org/sqlite-wasm`](https://www.npmjs.com/package/@sqlite.org/sqlite-wasm),
  Apache-2.0). There is no demo server to run, pay for or keep safe, and the demo cannot drift
  from the app, since it is the same code. A workflow publishes `apps/demo` to
  <https://gabrielteixeira88.github.io/finance-tracker/> when `main` changes.
- **Visitors can change things, but only for themselves.** Decision 10 made the demo
  read-only so that visitors never see each other's edits. Here every visitor gets their own
  database in memory, so edits are possible and still private: they stay in that browser tab
  and are gone when it is reloaded. Nothing they enter is sent anywhere or kept in the browser;
  only the language choice is remembered, as in the app.
- **Invented data, relative to today.** Each visit fills the database through the API with
  six months of a fictional household's money, ending on the visitor's today, so the demo never
  looks stale. The amounts come from a fixed seed, so every visit shows the same figures for
  the same days.
- **What needs a real server says so.** Backups and Pluggy sync are not available in the demo;
  their pages show the same messages as a server without them.
- **The API code must run in browsers.** The parts the demo loads (`apps/server/src/api.ts`,
  the routes behind it and `db/migrate.ts`) use no Node modules or globals, which a test
  checks. File access, such as reading migrations and making backups, stays outside them.

## 20. A look modeled on Wealthfolio

_2026-12-13_

The app's look follows [Wealthfolio](https://wealthfolio.app), a local-first finance app, as
closely as we can without its code. This replaces the "Look" item of decision 9; the rest of
decision 9 stands.

- **References are pictures, never code.** Wealthfolio's app is AGPL-3.0. Its UI package
  (`@wealthfolio/ui`) declares MIT in `package.json`, but the package published to npm ships the
  AGPL as its `LICENSE` file, so it is treated as AGPL too and is neither installed nor copied
  (decision 1). The look is matched by eye from Wealthfolio's public screenshots; colors were
  measured from them.
- **Paper and olive.** Warm paper neutrals (`paper-*` in `apps/web/src/styles.css`) replace
  Tailwind's grays: a cream page in light mode and warm black in dark mode, cards a shade apart
  from the page. Links, buttons, the selected menu item and progress use an olive accent. Green
  and red stay for amounts going in and out.
- **One monospace font.** All text uses IBM Plex Mono (SIL Open Font License), bundled with the
  app through `@fontsource`, so it works offline and loads nothing from other sites. Digits have
  equal widths, so amounts line up in lists.
- **Still native controls.** The look comes from colors, type and layout, so no component
  library is added. That is reconsidered only if a control HTML lacks is needed.

Wealthfolio is a trademark of its owners. This project is independent and copies none of its
code, names, logos or artwork.

## 21. The interface follows the v5 mockup

_2026-12-29_

Five mockups of the whole app, filled with invented data, were compared before building more
screens. The fifth, v5, is the base for the interface. Small details can still change along the
way.

- **Six areas.** Painel (spending, investments and net worth), Análises (allocation, returns and
  income), Carteira, Movimentações, Metas and Configurações, in a sidebar that folds to icons.
- **Numbers first.** A screen shows the figure and a short label. Longer explanations appear only
  when a setting, off by default, asks for them.
- **A reference, not a source.** The mockup is a static page kept outside this repository. Its
  screens are rebuilt in React, with real data and tests, under the rules above for money,
  privacy and translations.

Decision 20 stands: the same colors and font, and nothing copied from Wealthfolio.

## 22. Three ways to run the app

_2026-12-29_

This extends decision 3. The app is made for its author's own use, and is also a project other
people should be able to run. Each way keeps the data with the person using it:

- **Online demo** (decision 19), to try the app without installing anything.
- **Windows program**, downloaded from GitHub Releases. Node.js can pack the server and the web
  app into one `.exe`, so there is no Node.js or pnpm to install.
- **Docker image**, for macOS, Linux and home servers, opened in a web browser.

There is no hosted version: this project never keeps other people's financial data.

To solve when these are built:

- **Pluggy credentials** come from the environment (decision 16). Someone who downloads the
  program needs a screen to enter them, and a safe place to keep them.
- **The app has no login,** so the Docker instructions must publish its port only on `127.0.0.1`.
- **The `.exe` is not signed,** so Windows warns before opening it the first time.

## 23. The mockup's colors and font

_2026-12-29_

Decision 21 said that the app's colors and font would stay. That was wrong: the v5 mockup has
its own, and the app now uses them. This replaces "Paper and olive" and "One monospace font" in
decision 20.

- **Ink instead of olive.** Buttons, the badge and the selected menu item are near-black on cream
  in light mode and light gray on warm black in dark mode. Olive green and red are for amounts
  that went up or down, and a deeper green is for spending. The base tones come from the
  [Flexoki](https://stephango.com/flexoki) palette (MIT License).
- **JetBrains Mono** (SIL Open Font License 1.1) for all text, bundled through `@fontsource`.
- **One name per color.** `apps/web/src/styles.css` gives each color a name, such as `card` or
  `muted`, and its light and dark values. Components use the names and never choose between the
  two modes themselves.

Nothing is copied from Wealthfolio, as decision 20 says.

## 24. Budgets are monthly targets by category

_2026-12-29_

A budget says how much someone plans to spend in an expense category each month. It does not hand
out the money in the accounts, as envelope budgeting does, and never creates a transaction.

- **Targets keep their history.** A target is stored with the month it starts, and holds until a
  later one. Changing it in December leaves November as it was planned. A target can also be for
  one month alone.
- **Only the plan is stored.** What was spent, what is left and what was carried over are added up
  from the transactions every time, so correcting an old transaction corrects the budget too.
- **Leftovers are optional.** Each category can carry what is left, or what went over, to the next
  month. Turning that off forgets what had been carried, in past months as well.
- **Totals compare like with like.** They count only categories with a target. Other spending is
  shown apart, because adding it would make every plan look exceeded until all categories have a
  target.

## 25. Fixed bills are forecasts, matched by description

_2026-12-29_

Rent, energy or a subscription can be kept as a fixed bill: a description, an amount, a day, an
account and how it is paid, every month or once a year.

- **Nothing is posted.** A bill never creates a transaction, so a forecast is never mistaken for
  money that left the account.
- **Paid means that a transaction says so.** A bill is paid in a month when an expense of that
  month, in its account, has its description. This is looked up every time instead of stored, so
  importing, changing or deleting a transaction is enough to update the bill.
- **The amount does not have to match.** Energy and water change every month. The description and
  the account identify the bill.
- **Calendar months.** A bill due on the 31st and paid on the 2nd counts as the next month's. If
  that proves common, a later decision can allow a few days around the due date.

## 26. Category rules fill in, never replace

_2026-12-29_

A rule gives a category to imported and synced transactions whose description has some text, so
the same store is not categorized by hand every month.

- **A chosen category always stays.** Rules only look at transactions without a category, when
  they arrive or when someone asks to apply a rule to what is already in the app.
- **The most specific rule wins.** Among those that match, that is the one with the longest text.
  There is no order to maintain by hand.
- **Each transaction remembers its rule.** That tells how much a rule is used, and is forgotten
  when someone chooses another category.
- **No learning yet.** The design also shows rules suggested from repeated corrections. Those can
  come later, always as suggestions to approve.

## 27. Card bills are worked out, not stored

_2026-12-29_

A credit card is an account like any other. Given the days it closes and is due, the app works out
each bill from the card's transactions.

- **No bill is saved.** Importing a late purchase or fixing an amount corrects its bill at once.
  The bank's own total is not kept, so a difference has to be found by comparing the two.
- **Purchases count as spending when they are made.** The bill only groups them. Paying it is a
  transfer between accounts, never an expense.
- **Payments cover the oldest bill first.** This handles paying early, late or in parts without
  asking which bill a payment is for. When the history starts in the middle, the first payment is
  not used for later bills, because calling a bill paid by mistake is worse than the opposite.
- **Installments come from descriptions.** Banks charge each part as its own purchase, such as
  "Loja - Parcela 3/10". The parts to come are forecasts, shown apart and never posted. A bare "03/10"
  is not read as an installment, because it may be a date.
- **One set of days.** Changing the closing day also moves the purchases of past bills. If banks
  changing it proves common, the days can be kept with the month they start.

## 28. Positions are worked out from what happened

_2026-12-30_

Investments start with what the app needs to show a portfolio: which assets there are, what was
bought, sold and received, and what each one is worth.

- **One list of activities.** A purchase, a sale, a dividend and a fee are rows of the same list,
  each about an account and usually an asset. Quantities, average prices and results are worked
  out from them and never stored, so correcting an old purchase corrects what came after it.
- **Apart from transactions.** An activity is not income or spending, so it never appears in the
  budget or among expenses. It moves its account's cash once, and money arriving from another
  account is a transfer, as before.
- **Average cost.** Selling part of a position takes its share of the average cost, with fees, as
  Brazilian tax rules do. Selling more than was held that day is refused.
- **An opening position.** People can start with what they already hold and what it cost, without
  typing years of purchases.
- **The last price known, with its date.** A position is worth its quantity at the newest price,
  which is typed by hand or comes from the last purchase or sale. The page shows the day it is
  from. Fetching prices from an outside service is a later decision.
- **Exact quantities.** They have up to 8 decimal places, enough for a bitcoin's smallest part, and
  are integers like money.
