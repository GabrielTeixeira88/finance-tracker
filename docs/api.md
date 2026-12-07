# API

The server listens on `http://127.0.0.1:8787` by default. Every endpoint is under `/api` and
accepts and returns JSON. Money is sent as a decimal string with its currency, for example
`{ "amount": "1234.56", "currency": "BRL" }`, never as a JSON number.

## Errors

Every error has the same shape. `code` never changes, so clients can translate it; `message`
is for developers.

```json
{
  "error": {
    "code": "invalid_input",
    "message": "The request has invalid fields",
    "issues": [{ "path": "name", "message": "Too small: expected string to have >=1 characters" }]
  }
}
```

| Status | Code                 | Meaning                                         |
| ------ | -------------------- | ----------------------------------------------- |
| 400    | `invalid_json`       | The body is not valid JSON                      |
| 400    | `invalid_input`      | One or more fields are invalid; see `issues`    |
| 404    | `not_found`          | The route or record does not exist              |
| 409    | `account_name_taken` | Another account already has that name           |
| 500    | `internal_error`     | Unexpected failure; details are only in the log |

## Health

`GET /api/health` answers `{ "status": "ok" }` when the server and database are working.

## Accounts

Accounts are bank accounts, credit cards and wallets. They are archived, not deleted.
Balances are not stored; they will be calculated from transactions.

```json
{
  "id": "01a25137-e30b-7379-8ab9-5467910e61d5",
  "name": "Nubank",
  "type": "checking",
  "currency": "BRL",
  "archived": false,
  "createdAt": "2026-12-07T15:55:46.825Z",
  "updatedAt": "2026-12-07T15:55:46.825Z"
}
```

- `type` is one of `checking`, `savings`, `credit_card`, `cash` or `other`.
- `currency` is `BRL` (the only supported currency for now) and cannot change.
- Names are 1 to 100 characters, trimmed, and unique regardless of letter case.

| Method  | Path                                 | Body                              | Answer                      |
| ------- | ------------------------------------ | --------------------------------- | --------------------------- |
| `GET`   | `/api/accounts`                      |                                   | Active accounts, by name    |
| `GET`   | `/api/accounts?includeArchived=true` |                                   | All accounts, archived last |
| `POST`  | `/api/accounts`                      | `{ name, type, currency? }`       | `201` with the new account  |
| `GET`   | `/api/accounts/:id`                  |                                   | The account                 |
| `PATCH` | `/api/accounts/:id`                  | Any of `{ name, type, archived }` | The updated account         |
