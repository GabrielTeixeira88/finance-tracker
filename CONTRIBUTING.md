# Contributing

## Workflow

1. Create a branch from `main` named after the type of change, such as `feat/accounts`,
   `fix/transfer-balance` or `docs/readme`.
2. Commit in small steps (see below).
3. Open a pull request. CI must pass before merging.
4. Merge with a merge commit, so each small commit stays in the history. The branch is
   deleted after merging.

`main` is protected: changes reach it only through pull requests.

## Commits

Each commit is **one logical change** that could be reviewed or reverted on its own. For
example, adding a dependency, adding a function with its tests, and wiring it into the UI are
three commits, not one. Every commit should pass the checks.

Messages follow [Conventional Commits](https://www.conventionalcommits.org):

```text
<type>(<optional scope>): <what changed, in the imperative>

<optional body: why the change was made>
```

| Type       | Use for                                     |
| ---------- | ------------------------------------------- |
| `feat`     | A new feature for the user                  |
| `fix`      | A bug fix                                   |
| `refactor` | A code change that does not change behavior |
| `test`     | Adding or fixing tests                      |
| `docs`     | Documentation only                          |
| `ci`       | GitHub Actions workflows                    |
| `chore`    | Tooling, dependencies and configuration     |

Scopes name the part of the project: `server`, `web` or `core`.

## Pull requests

- Keep each pull request to **one topic**. Aim for less than about 400 changed lines, not
  counting `pnpm-lock.yaml`. If a feature is larger, split it into a series of pull requests.
- Fill in the template: what changed, why, and how to test it.

## Checks

```sh
pnpm check       # lint and formatting
pnpm typecheck   # types
pnpm test        # tests
```

## Privacy

Never commit real financial data, bank exports, databases or secrets. Tests use invented
data only, placed under a `fixtures/synthetic/` folder.
