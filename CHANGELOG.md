# Changelog

Notable changes to Finance Tracker, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/). Before 1.0.0, new features raise the minor version
and fixes raise the patch version.

## [0.1.0] - 2026-12-09

The first usable version. The app runs on your computer, and your data stays in one SQLite
file there.

### Added

- **Accounts**: checking, savings, credit card, cash and other, each with an optional opening
  balance. Accounts can be renamed and archived.
- **Categories** for income and expenses, which can be renamed and archived.
- **Transactions**: income and expenses with exact amounts, typed in Brazilian or English
  style. You can edit them, delete them after confirming, and filter them by account, type,
  category and period.
- **Transfers** between accounts, stored as two linked transactions and never counted as
  income or expenses. Either side can be edited or deleted.
- **Overview**: the total and each account's balance, a month's income, expenses and result,
  the last six months side by side, and spending by category.
- **Bank file import** from OFX statements, such as Nubank's. A preview shows what would be
  added and which rows are already there; you pick the rows, and imported rows can become
  transfers. Each transaction remembers the file it came from.
- **Pluggy sync** (optional): connect banks through [Pluggy](https://pluggy.ai), link their
  accounts, and import transactions through the same preview. It is off until the server
  has Pluggy credentials, and it has not yet been tried with a real Pluggy account.
- **Backups**: a full copy of the database every day and before updates. The newest 30 daily
  copies are kept, and Settings lists them and makes one when asked.
- **One command** to run the app: `pnpm start` builds it and serves it at
  <http://127.0.0.1:8787>.
- **Portuguese (Brazil)** interface, with **English** as an option.
- **An [online demo](https://gabrielteixeira88.github.io/finance-tracker/)** with invented
  data, running entirely in the browser.

### Security

- The server listens only on `127.0.0.1` by default. It answers only to this computer's own
  names, and refuses changes sent from other sites.

[0.1.0]: https://github.com/GabrielTeixeira88/finance-tracker/releases/tag/v0.1.0
