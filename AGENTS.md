# Agent guidelines

Read `README.md` and `docs/decisions.md` before making changes.

## Privacy

- Financial data stays on the user's machine. No cloud databases, telemetry or analytics.
- Never commit real financial data, bank exports, databases, backups, secrets or tokens.
  Only invented sample files under a `fixtures/synthetic/` folder may be committed.
- Never log financial data or credentials.
- Servers bind to `127.0.0.1` by default.

## Licensing

- Do not copy code from AGPL projects such as Wealthfolio, Ghostfolio, Firefly III, Sure
  or Securo. This includes the parts of finance-tracker-v0 that were adapted from them.
- Screenshots may be used as visual references. MIT code may be reused, with attribution.

## Money

- Never use JavaScript `number` for money. Use `Money` from `@finance-tracker/core`
  (integer micro-units as `BigInt`). Send amounts over the API as `toJSON()` produces
  them, and display them with `formatMoney`.
- Every amount keeps its currency code. Only BRL is supported for now.
- Transfers between accounts are never income or expense.

## Database

- Use `node:sqlite` with plain SQL. Tables are `STRICT`, and money columns are `INTEGER`
  micro-units.
- Schema changes are new files in `apps/server/src/db/migrations/`. Never edit a merged
  migration.
- Wrap writes that touch more than one row or table in `transaction()`.
- Tests use `openTestDatabase()` or `makeTempDir()`, never the real data folder.

## Language

- All user-facing text goes through i18n. `pt-BR` is the default and the reference, and
  `en` must have the same keys.
- Code, comments, commits and documentation are in English.

## Workflow

- Work on a branch and open a pull request. Never push to `main`.
- Make small commits, one logical change each, using
  [Conventional Commits](https://www.conventionalcommits.org) messages. Every commit
  should pass the checks.
- Add tests for business logic.
- Before finishing, run `pnpm check`, `pnpm typecheck` and `pnpm test`, and report any
  check that could not run.
- Commit `pnpm-lock.yaml` with dependency changes.
- Record hard-to-reverse choices in `docs/decisions.md`.
- Commit, push or open pull requests only when the user asks.
