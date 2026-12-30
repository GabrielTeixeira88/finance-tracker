# API

The server listens on `http://127.0.0.1:8787` by default. Every endpoint is under `/api` and
accepts and returns JSON. Money is sent as a decimal string with its currency, for example
`{ "amount": "1234.56", "currency": "BRL" }`, never as a JSON number.

Only the app's own pages may use the API from a browser (decision 17). While the server listens
on loopback, requests must use `localhost`, `127.0.0.1` or `[::1]`, and a request that changes
something with an `Origin` header must come from the server's own origin.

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

| Status | Code                         | Meaning                                                    |
| ------ | ---------------------------- | ---------------------------------------------------------- |
| 400    | `invalid_json`               | The body is not valid JSON                                 |
| 400    | `invalid_input`              | One or more fields are invalid; see `issues`               |
| 403    | `unknown_host`               | The request names a host the server does not answer to     |
| 403    | `other_site`                 | A change was sent from another site's page                 |
| 404    | `not_found`                  | The route or record does not exist                         |
| 409    | `account_name_taken`         | Another account already has that name                      |
| 409    | `category_name_taken`        | Another category of the same kind has that name            |
| 409    | `asset_code_taken`           | Another asset already has that code                        |
| 409    | `asset_in_use`               | The asset has activities, so it is not deleted             |
| 409    | `opening_balance_exists`     | The account already has an opening balance                 |
| 409    | `part_of_transfer`           | A transfer leg changes only with its transfer              |
| 409    | `already_imported`           | A row of an imported file is already in the account        |
| 409    | `connection_exists`          | That Pluggy connection was already added                   |
| 409    | `account_already_linked`     | The account already syncs from another Pluggy account      |
| 409    | `row_gone`                   | Pluggy no longer lists a chosen row on those days          |
| 409    | `link_changed`               | The account was linked to another Pluggy account meanwhile |
| 422    | `unknown_account`            | The account does not exist                                 |
| 422    | `unknown_category`           | The category does not exist                                |
| 422    | `account_archived`           | New transactions cannot go into an archived account        |
| 422    | `category_archived`          | New transactions cannot use an archived category           |
| 422    | `currency_mismatch`          | The amount is not in the account's currency                |
| 422    | `category_kind_mismatch`     | An expense needs an expense category, income an income one |
| 422    | `not_a_credit_card`          | Only a credit card has closing and due days                |
| 422    | `card_paid_by_card`          | A card's bill is not paid by a credit card                 |
| 422    | `unknown_asset`              | The asset does not exist                                   |
| 422    | `not_an_investment_account`  | Only an investment account has activities                  |
| 422    | `account_has_activities`     | An account with activities stays an investment account     |
| 422    | `oversold`                   | The change would sell more than was held on some day       |
| 422    | `value_too_large`            | The position would be worth more than can be added up      |
| 413    | `file_too_large`             | An imported file is larger than 2 MB                       |
| 422    | `unknown_format`             | An imported file is not in a format the import reads       |
| 422    | `no_statement`               | An imported file has no bank or credit card statement      |
| 422    | `several_statements`         | An imported file has statements for several accounts       |
| 422    | `unsupported_currency`       | An imported file is not in a supported currency            |
| 422    | `invalid_row`                | A row of an imported file cannot be read; see `issues`     |
| 422    | `unknown_pluggy_item`        | Pluggy has no connection with that item id                 |
| 422    | `unknown_pluggy_account`     | Pluggy no longer has the linked account                    |
| 422    | `account_not_linked`         | The account is not linked to a Pluggy account              |
| 500    | `internal_error`             | Unexpected failure; details are only in the log            |
| 500    | `backup_failed`              | A backup could not be made; details are only in the log    |
| 502    | `pluggy_unauthorized`        | Pluggy refused the server's credentials                    |
| 502    | `pluggy_unexpected_response` | Pluggy answered something the server cannot read           |
| 503    | `pluggy_not_configured`      | The server has no Pluggy credentials                       |
| 503    | `pluggy_unavailable`         | Pluggy could not be reached                                |
| 503    | `pluggy_rate_limited`        | Pluggy asked to wait; try again in a minute                |
| 503    | `backups_unavailable`        | The server keeps no backups                                |

## Health

`GET /api/health` answers `{ "status": "ok" }` when the server and database are working.

## Accounts

Accounts are bank accounts, credit cards and wallets. They are archived, not deleted.
Balances are not stored; they are calculated from transactions (see [Balances](#balances)).

```json
{
  "id": "01a25137-e30b-7379-8ab9-5467910e61d5",
  "name": "Nubank",
  "type": "checking",
  "currency": "BRL",
  "archived": false,
  "card": null,
  "createdAt": "2026-12-07T15:55:46.825Z",
  "updatedAt": "2026-12-07T15:55:46.825Z"
}
```

- `type` is one of `checking`, `savings`, `credit_card`, `cash`, `investment` or `other`. Only an
  `investment` account has [investments](#investments), and it stays one while it has any.
- `currency` is `BRL` (the only supported currency for now) and cannot change.
- Names are 1 to 100 characters, trimmed, and unique regardless of letter case.
- `card` is for credit cards; see [Cards](#cards).

| Method  | Path                                 | Body                                                | Answer                      |
| ------- | ------------------------------------ | --------------------------------------------------- | --------------------------- |
| `GET`   | `/api/accounts`                      |                                                     | Active accounts, by name    |
| `GET`   | `/api/accounts?includeArchived=true` |                                                     | All accounts, archived last |
| `POST`  | `/api/accounts`                      | `{ name, type, currency?, openingBalance?, card? }` | `201` with the new account  |
| `GET`   | `/api/accounts/:id`                  |                                                     | The account                 |
| `PATCH` | `/api/accounts/:id`                  | Any of `{ name, type, archived, card }`             | The updated account         |

### Opening balance

An account can be created with what it held before its first recorded transaction:

```json
{
  "name": "Cartão Nubank",
  "type": "credit_card",
  "openingBalance": {
    "date": "2026-12-01",
    "amount": { "amount": "-1338.67", "currency": "BRL" }
  }
}
```

It is saved as the account's `opening_balance` transaction (see [Transactions](#transactions)),
under the same rules: any sign, the account's currency. The account and its opening balance
are saved together, or not at all. To change it later, edit that transaction.

## Cards

A credit card's account can have the days it closes and is due, which its bills are worked out
with. They are the account's `card`:

```json
{
  "closingDay": 3,
  "dueDay": 12,
  "limit": { "amount": "15000.00", "currency": "BRL" },
  "payFromAccountId": "01a25137-e30b-7379-8ab9-5467910e61d5"
}
```

- The days are from 1 to 31. In a shorter month, the last day counts.
- `limit` and `payFromAccountId`, the account that usually pays the bill, are optional.
- Sending `card` replaces all of it, and `null` takes it away. So does changing the account to
  another type.
- Other types of account answer `422 not_a_credit_card`. A bill paid by another credit card
  answers `422 card_paid_by_card`.

`GET /api/cards?date=2026-12-21` answers the bills of each active card that has these days, as they
stand on that day:

```json
[
  {
    "accountId": "01a25139-0c7e-7f42-a1b8-1f5d3c2e9a60",
    "openMonth": "2027-01",
    "available": { "amount": "9412.50", "currency": "BRL" },
    "bills": [
      {
        "month": "2027-01",
        "from": "2026-12-03",
        "to": "2027-01-02",
        "closingDate": "2027-01-03",
        "dueDate": "2027-01-12",
        "status": "open",
        "total": { "amount": "4762.50", "currency": "BRL" },
        "expected": { "amount": "0.00", "currency": "BRL" },
        "unpaid": { "amount": "4762.50", "currency": "BRL" },
        "paidOn": null
      }
    ],
    "installments": [
      {
        "name": "Loja Fictícia",
        "categoryId": null,
        "count": 4,
        "number": 2,
        "amount": { "amount": "412.50", "currency": "BRL" },
        "remaining": [
          {
            "number": 3,
            "date": "2027-01-04",
            "month": "2027-02",
            "amount": { "amount": "412.50", "currency": "BRL" },
            "posted": false
          }
        ]
      }
    ]
  }
]
```

- A bill is named after the month it is due in. Purchases on the closing day are in the next one.
- `status` is `future`, `open`, `closed` (can be paid, not due yet), `overdue` or `paid`.
- `total` is the bill's purchases less its refunds. `expected` is what its installments add once
  they arrive, and is not in `total`.
- Transfers into the card pay the oldest bill first. `unpaid` is what is left of `total`.
- Without an opening balance, a payment that also covers purchases from before the app's first one
  counts only for what is known of that first bill.
- `installments` are read from descriptions such as "Loja - Parcela 3/10". `remaining` are the parts
  still to come; those `posted` are already transactions of a later day.
- `available` is the limit less what is owed and the installments to come, or `null` without a
  limit.

## Categories

Categories group transactions. Each one is either an `expense` or an `income` category, and
the kind cannot change. They are archived, not deleted.

```json
{
  "id": "01a25140-2b6e-7d1c-9f3a-0c5e8b7d4a21",
  "name": "Mercado",
  "kind": "expense",
  "archived": false,
  "createdAt": "2026-12-07T16:10:02.114Z",
  "updatedAt": "2026-12-07T16:10:02.114Z"
}
```

- Names are 1 to 60 characters, trimmed, and unique within their kind regardless of letter
  case. "Outros" can exist once as an expense and once as income.

| Method  | Path                                   | Body                        | Answer                                |
| ------- | -------------------------------------- | --------------------------- | ------------------------------------- |
| `GET`   | `/api/categories`                      |                             | Active categories, expenses first     |
| `GET`   | `/api/categories?kind=income`          |                             | Only one kind (`expense` or `income`) |
| `GET`   | `/api/categories?includeArchived=true` |                             | Also archived categories, listed last |
| `POST`  | `/api/categories`                      | `{ name, kind }`            | `201` with the new category           |
| `GET`   | `/api/categories/:id`                  |                             | The category                          |
| `PATCH` | `/api/categories/:id`                  | Any of `{ name, archived }` | The updated category                  |

## Category rules

Rules give a category to transactions that arrive without one, by their description. They never
replace a category.

`GET /api/category-rules` lists them, by text:

```json
[
  {
    "id": "01a25140-2b6e-7d1c-9f3a-0c5e8b7d4a21",
    "match": "contains",
    "text": "Uber",
    "accountId": null,
    "minAmount": null,
    "maxAmount": "80.00",
    "categoryId": "01a25140-1c3d-7a90-8b2f-5d6e7f8a9b0c",
    "active": true,
    "appliedCount": 22,
    "createdAt": "2026-12-07T12:00:00.000Z",
    "updatedAt": "2026-12-07T12:00:00.000Z"
  }
]
```

- `match` is `contains` or `starts_with`, comparing the description with `text` whatever the
  case, accents and spacing.
- `accountId`, `minAmount` and `maxAmount` narrow it down, or are `null`. Amounts are sizes,
  without a sign, and both are included.
- A rule applies to expenses or income, whichever its category is for.
- `appliedCount` is how many transactions have the category because of the rule. One leaves the
  count when someone gives it another category.
- When several rules match, the one with the longest text wins, then one for a single account,
  then the oldest. Rules that are not `active`, or whose category is archived, are skipped.

`POST /api/category-rules` creates a rule from `match`, `text`, `categoryId` and, optionally,
`accountId`, `minAmount`, `maxAmount` and `active`. `PATCH /api/category-rules/:id` changes any of
them. In both, `"applyToExisting": true` also categorizes the transactions already in the app that
have no category and match the rule. Changing a rule never changes what it already categorized.

`DELETE /api/category-rules/:id` answers 204. The transactions it categorized keep the category.

`GET /api/category-rules/matches?match=contains&text=uber&kind=expense` says what a rule would
categorize among the transactions without a category, before it is saved:

```json
{ "count": 5, "examples": ["UBER VIAGEM", "Uber Eats"] }
```

It takes the same conditions, and in `kind`, the kind of the category the rule would give.

## Transactions

A transaction is money coming into or going out of one account.

```json
{
  "id": "01a25152-8c41-7e0f-b3d2-6a9e1f0c7b55",
  "accountId": "01a25137-e30b-7379-8ab9-5467910e61d5",
  "kind": "expense",
  "date": "2026-12-07",
  "amount": { "amount": "-42.50", "currency": "BRL" },
  "categoryId": "01a25140-2b6e-7d1c-9f3a-0c5e8b7d4a21",
  "description": "Padaria",
  "transferId": null,
  "otherAccountId": null,
  "importedFrom": null,
  "createdAt": "2026-12-07T16:20:11.402Z",
  "updatedAt": "2026-12-07T16:20:11.402Z"
}
```

- `kind` is `income`, `expense`, `opening_balance` or `transfer`.
- Amounts are signed: income is positive and an expense is negative, so a balance is the sum
  of the amounts. They are in the account's currency, with at most its decimal places (2 for
  BRL).
- An `opening_balance` is what the account held before its first recorded transaction. It
  can be negative, has no category, is never counted as income or expense, and each account
  has at most one. It cannot change kind; income and expense can swap.
- A `transfer` is one leg of a transfer between two accounts: negative leaving one, positive
  arriving in the other. Both legs share a `transferId`, which is `null` on every other kind.
  A leg has no category and is never counted as income or expense. Legs are created, changed
  and deleted only with their transfer (see [Transfers](#transfers)); changing or deleting
  one here answers `409 part_of_transfer`.
- `date` is a calendar day, `YYYY-MM-DD`, between 1900 and 2999.
- `categoryId` is optional; when set, the category must have the transaction's kind.
- `description` is up to 200 characters, trimmed, and may be empty.
- `otherAccountId`, on a transfer's leg, is the account on the other side; it is `null` on every
  other kind.
- `importedFrom` says which import brought the transaction in, `{ "format": "ofx", "fileName":
  "extrato.ofx" }`, or is `null` when it was typed by hand.
- New transactions cannot use an archived account or category. Existing ones keep theirs, so
  old history stays editable.
- After a change, the whole transaction is checked again. Turning an expense into income
  means sending the new `kind`, a positive `amount` and a matching `categoryId` (or `null`).

| Method   | Path                             | Body                                                           | Answer                                           |
| -------- | -------------------------------- | -------------------------------------------------------------- | ------------------------------------------------ |
| `GET`    | `/api/transactions`              |                                                                | A page of transactions, newest first; see below  |
| `GET`    | `/api/transactions/summary`      |                                                                | What a list adds up to; see below                |
| `POST`   | `/api/transactions`              | `{ accountId, kind, date, amount, categoryId?, description? }` | `201` with the new transaction; not a `transfer` |
| `GET`    | `/api/transactions/:id`          |                                                                | The transaction                                  |
| `PATCH`  | `/api/transactions/:id`          | Any of the fields above; `kind` only as `income` or `expense`  | The updated transaction                          |
| `DELETE` | `/api/transactions/:id`          |                                                                | `204`, no body                                   |
| `POST`   | `/api/transactions/installments` | `{ accountId, date, amount, categoryId?, description, count }` | `201` with its transactions; see below           |
| `POST`   | `/api/transactions/categorize`   | `{ ids, categoryId }`                                          | How many changed; see below                      |
| `POST`   | `/api/transactions/delete`       | `{ ids }`                                                      | How many were deleted; see below                 |

### Installments

`POST /api/transactions/installments` saves a purchase paid in parts, as one expense for each,
and answers them in order. Either all of them are saved or none.

- `amount` is what the whole purchase cost, negative. It is split evenly, and the first part
  also takes the centavos left over: `-100.00` in 3 is `-33.34`, `-33.33` and `-33.33`.
- `count` is 2 to 48.
- `date` is the first part's day. The others are on the same day of the following months, or on
  the last day of a shorter one. On a card whose closing day is known, a part moves by a few days
  when it would otherwise miss its bill.
- `description` is needed, with up to 180 characters. The transactions are called "Loja -
  Parcela 1/3" and so on, which is how [bills](#cards) recognize them.

Afterwards each one is a transaction like any other, changed and deleted on its own.

### Listing

`GET /api/transactions` answers one page at a time:

```jsonc
{
  "items": [
    /* up to `limit` transactions, as above */
  ],
  "nextCursor": "MjAyNi0xMi0wN18wMWEyNTE1Mi04YzQx…"
}
```

Transactions come newest first; those on the same day stay in the order they were created.
To get the next page, send `nextCursor` back as `cursor` with the same filters. It is `null`
on the last page. Each page starts after the previous page's last transaction, so adding or
deleting transactions between requests never repeats one, or skips one that is still there.

| Parameter                | Meaning                                                                      |
| ------------------------ | ---------------------------------------------------------------------------- |
| `search`                 | Only descriptions with this text, ignoring case and accents                  |
| `accountId`              | Only this account                                                            |
| `categoryId`             | Only this category                                                           |
| `uncategorized=true`     | Only income and expenses without a category                                  |
| `kind`                   | Only `income`, `expense`, `opening_balance` or `transfer`                    |
| `from`, `to`             | Only these days, `YYYY-MM-DD`, both included                                 |
| `minAmount`, `maxAmount` | Only amounts of this size, such as `42.50`, both included; signs don't count |
| `transfers=once`         | Each transfer once: `accountId`'s own leg, or else the one leaving           |
| `limit`                  | Page size, 1 to 200; 50 when left out                                        |
| `cursor`                 | The previous page's `nextCursor`                                             |

### Summary

`GET /api/transactions/summary` takes the list's filters, without `limit` and `cursor`, and
answers what every match adds up to:

```json
{
  "count": 66,
  "totals": [
    {
      "currency": "BRL",
      "income": { "amount": "6862.73", "currency": "BRL" },
      "expenses": { "amount": "-4971.65", "currency": "BRL" },
      "transfers": { "amount": "2300.00", "currency": "BRL" }
    }
  ],
  "overall": { "firstDay": "2026-07-01", "lastDay": "2026-12-29", "uncategorizedExpenses": 3 }
}
```

- `count` includes opening balances, which none of the totals do.
- `transfers` adds up the size of the legs listed. Send `transfers=once`, or both legs of a
  transfer count.
- `overall` is about every transaction, whatever the filters. Its days are `null` without any.

### Several at once

Both requests take up to 1,000 different transaction `ids` and answer `{ "count": 3 }`.

- `POST /api/transactions/categorize` gives them all the same category, or none with `null`.
  When one of them cannot have it, such as income with an expense category or a transfer,
  nothing changes and the answer is that one's error.
- `POST /api/transactions/delete` deletes them together. A transfer's leg deletes the whole
  transfer. Ids that no longer exist are only left out of `count`.

## Transfers

A transfer moves money between two of the person's accounts, such as cash taken out of the
bank or a credit card bill paid from a checking account.

```json
{
  "id": "01a25160-4d2f-7a8b-8e1c-3f6b2d9a0e47",
  "fromAccountId": "01a25137-e30b-7379-8ab9-5467910e61d5",
  "toAccountId": "01a25138-0c7e-7d42-9b5f-1e2a3c4d5e6f",
  "date": "2026-12-07",
  "amount": { "amount": "200.00", "currency": "BRL" },
  "description": "Saque",
  "createdAt": "2026-12-07T16:25:40.118Z",
  "updatedAt": "2026-12-07T16:25:40.118Z"
}
```

- It is saved as two transactions of kind `transfer`, its legs, whose `transferId` is the
  transfer's `id`: the amount leaves the source account (negative) and arrives in the
  destination (positive). Both legs show in the transaction list and count in balances, but
  never as income or expense.
- `amount` is positive, with at most the currency's decimal places.
- The two accounts must differ, exist, be active and use the amount's currency.
- Both legs are created, changed and deleted together, or not at all.
- After a change, the whole transfer is checked again. A transfer keeps an account that was
  archived since, but cannot move to one.

| Method   | Path                 | Body                                                         | Answer                                |
| -------- | -------------------- | ------------------------------------------------------------ | ------------------------------------- |
| `POST`   | `/api/transfers`     | `{ fromAccountId, toAccountId, date, amount, description? }` | `201` with the new transfer           |
| `GET`    | `/api/transfers/:id` |                                                              | The transfer                          |
| `PATCH`  | `/api/transfers/:id` | Any of the fields above                                      | The updated transfer                  |
| `DELETE` | `/api/transfers/:id` |                                                              | `204`, no body; both legs are deleted |

## Balances

`GET /api/balances` answers every account's balance, archived accounts included:

```json
[
  {
    "accountId": "01a25137-e30b-7379-8ab9-5467910e61d5",
    "balance": { "amount": "1457.50", "currency": "BRL" }
  }
]
```

A balance is the sum of the account's transactions, opening balance included. Add
`?date=YYYY-MM-DD` for the balance at the end of that day; without it, every transaction
counts, including any dated in the future. An account with no transactions shows zero.

An investment account's balance is its cash, which its [activities](#activities) also move. What
its assets are worth is in the [portfolio](#portfolio).

## Investments

An investment account holds assets and the cash waiting to be invested. What was bought, sold and
received is a list of activities, and positions are worked out from them (see
[decision 28](decisions.md)). Money arriving from another account is a [transfer](#transfers).

### Assets

```json
{
  "id": "01a27a11-5c1e-7b52-9a3d-6f0e2d9c4b18",
  "code": "XSAN3",
  "name": "Saneamento Serra S.A.",
  "class": "stock",
  "currency": "BRL",
  "createdAt": "2026-12-30T12:00:00.000Z",
  "updatedAt": "2026-12-30T12:00:00.000Z"
}
```

- `code` is a ticker, or a short name for what has none, with up to 20 characters. It is kept in
  capitals and is unique.
- `class` is `fixed_income`, `stock`, `real_estate_fund`, `etf`, `pension` or `crypto`.

| Method   | Path                           | Body                           | Answer                                           |
| -------- | ------------------------------ | ------------------------------ | ------------------------------------------------ |
| `GET`    | `/api/assets`                  |                                | Every asset, by code                             |
| `POST`   | `/api/assets`                  | `{ code, name, class }`        | `201` with the new asset                         |
| `GET`    | `/api/assets/:id`              |                                | The asset                                        |
| `PATCH`  | `/api/assets/:id`              | Any of `{ code, name, class }` | The updated asset                                |
| `DELETE` | `/api/assets/:id`              |                                | `204`; only for an asset without activities      |
| `PUT`    | `/api/assets/:id/prices/:date` | `{ price }`                    | What one was worth that day, in place of another |
| `DELETE` | `/api/assets/:id/prices/:date` |                                | `204`, no body                                   |

### Activities

```json
{
  "id": "01a27a12-09d4-7c6e-8f21-1b7a5e3c9d60",
  "accountId": "01a27a10-e30b-7379-8ab9-5467910e61d5",
  "assetId": "01a27a11-5c1e-7b52-9a3d-6f0e2d9c4b18",
  "type": "buy",
  "date": "2026-12-01",
  "quantity": "100",
  "amount": { "amount": "6344.00", "currency": "BRL" },
  "fees": { "amount": "4.90", "currency": "BRL" },
  "createdAt": "2026-12-30T12:00:00.000Z",
  "updatedAt": "2026-12-30T12:00:00.000Z"
}
```

| `type`     | Meaning                                              | Quantity | The account's cash |
| ---------- | ---------------------------------------------------- | -------- | ------------------ |
| `opening`  | Held before the first recorded purchase, at its cost | yes      | stays as it is     |
| `buy`      | A purchase, or money applied to a CDB                | yes      | `-(amount + fees)` |
| `sell`     | A sale, or money redeemed                            | yes      | `amount - fees`    |
| `dividend` | Dividends                                            | no       | `amount`           |
| `jcp`      | Juros sobre capital próprio, after the tax withheld  | no       | `amount`           |
| `income`   | Other income, such as a real estate fund's           | no       | `amount`           |
| `fee`      | A cost charged on its own; `assetId` may be `null`   | no       | `-amount`          |

- `quantity` is a decimal string above zero with up to 8 decimal places, or `null`.
- `amount` has no sign. It is the whole operation's, before fees. Only an `opening` can be zero.
- `fees` may be left out, and only `buy` and `sell` have them.
- No change may leave more sold than was held on any day.

| Method   | Path                  | Body                                                            | Answer                       |
| -------- | --------------------- | --------------------------------------------------------------- | ---------------------------- |
| `GET`    | `/api/activities`     |                                                                 | Every activity, newest first |
| `POST`   | `/api/activities`     | `{ accountId, assetId?, type, date, quantity?, amount, fees? }` | `201` with the new activity  |
| `GET`    | `/api/activities/:id` |                                                                 | The activity                 |
| `PATCH`  | `/api/activities/:id` | Any of the fields above                                         | The updated activity         |
| `DELETE` | `/api/activities/:id` |                                                                 | `204`, no body               |

### Portfolio

`GET /api/portfolio?date=2026-12-30` answers the investments at the end of that day:

```jsonc
{
  "positions": [
    {
      "accountId": "01a27a10-e30b-7379-8ab9-5467910e61d5",
      "assetId": "01a27a11-5c1e-7b52-9a3d-6f0e2d9c4b18",
      "openedOn": "2026-12-01",
      "quantity": "100",
      "cost": { "amount": "6348.90", "currency": "BRL" },
      "averagePrice": { "amount": "63.489", "currency": "BRL" },
      "price": { "amount": "65.00", "currency": "BRL" },
      "priceDate": "2026-12-29",
      "value": { "amount": "6500.00", "currency": "BRL" },
      "income": { "amount": "0.00", "currency": "BRL" },
      "realized": { "amount": "0.00", "currency": "BRL" },
      "totalReturn": { "amount": "151.10", "currency": "BRL" }
    }
  ],
  "closed": [
    /* { accountId, assetId, openedOn, closedOn, quantity, cost, proceeds, income, result } */
  ],
  "cash": [
    /* { accountId, balance } for each investment account */
  ],
  "totals": [
    /* { currency, value, cost, income, totalReturn } for each currency */
  ]
}
```

- Positions are listed from the largest to the smallest, one for each asset in each account.
- `cost` is the average cost of what is held, with its share of the fees.
- `price` is the newest one known on that day, typed by hand or from the last purchase or sale,
  and `priceDate` is the day it is from.
- `totalReturn` is `value - cost`, plus `income` and `realized`, which is what was gained by selling
  part of the position.
- A position that was sold completely is in `closed`. Buying the asset again starts another one.
- `totals.value` has the positions and the cash. The other totals are about open positions.

## Reports

Reports are calculated from transactions on each request, like balances. Income and
expenses leave out transfers, which only move money between accounts, and opening balances,
which are what accounts already held. Amounts are grouped by currency and never converted.

### Cash flow

`GET /api/reports/cash-flow?from=2026-07&to=2026-12` answers each month's income and
expenses, oldest first. Every month from `from` to `to` (both included, at most 120) is
listed, even one without transactions:

```json
[
  { "month": "2026-11", "totals": [] },
  {
    "month": "2026-12",
    "totals": [
      {
        "currency": "BRL",
        "income": { "amount": "6500.00", "currency": "BRL" },
        "expenses": { "amount": "-1457.32", "currency": "BRL" }
      }
    ]
  }
]
```

`totals` has one entry per currency with income or expenses that month. `income` is
positive or zero; `expenses` keeps the sign of the expenses, negative or zero.

### Daily cash flow

`GET /api/reports/daily-cash-flow?from=2026-12-01&to=2026-12-31` answers each day's income and
expenses, oldest first. Both days are included, at most 3660 of them. Days without income or
expenses are left out:

```json
{
  "firstDay": "2026-07-01",
  "days": [
    {
      "date": "2026-12-05",
      "totals": [
        {
          "currency": "BRL",
          "income": { "amount": "6500.00", "currency": "BRL" },
          "expenses": { "amount": "-42.50", "currency": "BRL" }
        }
      ]
    }
  ]
}
```

`firstDay` is the day of the first transaction of any kind, whatever the period asked for, or
`null` without transactions. A period from before it has nothing to be compared with.

### Spending by category

`GET /api/reports/spending?from=2026-12-01&to=2026-12-31` answers what was spent in each
category, most spent first. Both days are included; leave either out for no limit on that
side.

```json
[
  {
    "categoryId": "01a25140-2b6e-7d1c-9f3a-0c5e8b7d4a21",
    "amount": { "amount": "-342.50", "currency": "BRL" }
  },
  { "categoryId": null, "amount": { "amount": "-60.00", "currency": "BRL" } }
]
```

- Expenses without a category are grouped together, with a `null` `categoryId`.
- Archived categories still count, since their expenses happened.
- Each currency has its own entries, so a category can appear once per currency.
- Amounts keep the sign of the expenses, negative.

## Budgets

What someone plans to spend in each expense category, month by month, in reais. What was spent
is always added up from the transactions, so transfers and income never count.

`GET /api/budgets/2026-12` answers the month's plan next to what happened:

```json
{
  "month": "2026-12",
  "categories": [
    {
      "categoryId": "01a25140-2b6e-7d1c-9f3a-0c5e8b7d4a21",
      "target": { "amount": "1000.00", "currency": "BRL" },
      "onlyThisMonth": false,
      "rolloverSince": "2026-10",
      "carried": { "amount": "30.00", "currency": "BRL" },
      "spent": { "amount": "-350.00", "currency": "BRL" },
      "left": { "amount": "680.00", "currency": "BRL" }
    }
  ],
  "uncategorized": { "amount": "-20.00", "currency": "BRL" },
  "totals": {
    "target": { "amount": "1000.00", "currency": "BRL" },
    "spent": { "amount": "-350.00", "currency": "BRL" },
    "left": { "amount": "650.00", "currency": "BRL" },
    "carried": { "amount": "30.00", "currency": "BRL" },
    "spentOutside": { "amount": "-20.00", "currency": "BRL" }
  },
  "days": [{ "date": "2026-12-05", "spent": { "amount": "-350.00", "currency": "BRL" } }]
}
```

- Every active expense category is listed, by name. One without a target has a `null` `target`
  and `left`. An archived category appears only in months when something was spent in it.
- `carried` is what earlier months left over since `rolloverSince`, or negative when they went
  over. Months without a target leave nothing. Without a rollover, both are `null`.
- `left` is the target plus what was carried, less what was spent.
- `totals` counts only categories with a target, and its `left` leaves out what was `carried`.
  Everything else spent that month, with or without a category, is in `spentOutside`.
- `days` splits `totals.spent` by day, leaving out days without spending.

`PATCH /api/budgets/2026-12` changes the plan and answers the month again:

```json
{
  "scope": "onward",
  "categories": [
    {
      "categoryId": "01a25140-2b6e-7d1c-9f3a-0c5e8b7d4a21",
      "target": { "amount": "1000.00", "currency": "BRL" },
      "rollover": true
    }
  ]
}
```

- `scope` says which months the targets are for: `onward`, from this month until one with a newer
  target, or `only`, this month alone. Earlier months never change.
- A `target` is zero or more, or `null` for none. Categories left out stay as they are, and so
  does a `target` or `rollover` left out.
- `rollover` starts carrying what is left over from this month on, whatever the `scope`. Turning
  it off forgets what had been carried.
- Either every change is saved or none is.

## Fixed bills

Expenses expected every month or every year, such as rent and subscriptions. They are forecasts:
none of them creates a transaction.

`GET /api/fixed-bills?month=2026-12` lists every bill as it stands in that month, by day, with
yearly bills of other months last:

```json
[
  {
    "id": "01a25140-2b6e-7d1c-9f3a-0c5e8b7d4a21",
    "description": "Aluguel",
    "amount": { "amount": "1950.00", "currency": "BRL" },
    "day": 8,
    "yearlyMonth": null,
    "accountId": "01a25140-1c3d-7a90-8b2f-5d6e7f8a9b0c",
    "categoryId": null,
    "paymentMethod": "boleto",
    "createdAt": "2026-12-07T12:00:00.000Z",
    "updatedAt": "2026-12-07T12:00:00.000Z",
    "dueDate": "2026-12-08",
    "payment": {
      "transactionId": "01a25140-9e8d-7c6b-a5f4-3e2d1c0b9a87",
      "date": "2026-12-08",
      "amount": { "amount": "-1950.00", "currency": "BRL" }
    }
  }
]
```

- `dueDate` is the bill's `day`, or the last day of a shorter month. It is `null` for a yearly
  bill of another month.
- `payment` is the first expense of the month, in the bill's account, whose description has the
  bill's `description`, whatever the case and accents. Its amount may differ from what was
  expected. An expense pays one bill at most, the one with the longest description it has.

`POST /api/fixed-bills` creates a bill and answers it with status 201:

```json
{
  "description": "Aluguel",
  "amount": { "amount": "1950.00", "currency": "BRL" },
  "day": 8,
  "yearlyMonth": null,
  "accountId": "01a25140-1c3d-7a90-8b2f-5d6e7f8a9b0c",
  "categoryId": null,
  "paymentMethod": "boleto"
}
```

- `amount` is what is expected, always positive.
- `yearlyMonth`, from 1 to 12, makes it a yearly bill. `null` or left out, it is monthly.
- `categoryId` is an expense category, or `null`.
- `paymentMethod` is `boleto`, `direct_debit`, `pix` or `card`.

`GET /api/fixed-bills/:id` answers one bill, without `dueDate` and `payment`.
`PATCH /api/fixed-bills/:id` changes any of the same fields. `DELETE /api/fixed-bills/:id`
answers 204 and stops expecting the bill; the payments already made stay.

## Imports

Bank files are imported in two steps: a preview that saves nothing, then the import itself.
The browser reads the file and sends its text. Files are limited to 2 MB, and the format is
recognised from the contents: for now OFX, version 1 (SGML) or 2 (XML), with one statement.

### Preview

`POST /api/imports/preview` answers what importing a file into an account would do, row by row.

```json
{
  "accountId": "01a2523c-bc78-79d7-b5ab-bc87adc62f86",
  "fileName": "extrato.ofx",
  "content": "OFXHEADER:100\nDATA:OFXSGML\n..."
}
```

```json
{
  "format": "ofx",
  "rows": [
    {
      "index": 0,
      "date": "2026-11-03",
      "amount": { "amount": "-45.90", "currency": "BRL" },
      "description": "Compra no débito - Padaria",
      "externalId": "6a1f0c2e-0001",
      "pending": false,
      "billPayment": false,
      "status": "new",
      "match": null
    }
  ],
  "skipped": 0,
  "unconverted": 0
}
```

- `index` is the row's position among the rows read, from 0. The import refers to rows by it.
- `externalId` is the bank's own id for the row, such as an OFX `FITID`, or `null`.
- `pending` says the bank hasn't settled the row yet, so its amount may change. Rows from a file
  are never pending; rows from Pluggy can be.
- `billPayment` says the row looks like a credit card's bill being paid: money coming into a card
  as a payment, or leaving another account for a card's bill when the app has a card. The person
  is asked for the account on the other side, to import it as a transfer.
- `status` says what importing the row would do:
  - `new`: the account doesn't have it yet.
  - `duplicate`: a transaction of the account already has its bank id. It cannot be imported
    again.
  - `changed`: a transaction of the account already has its bank id, but another amount, such as a
    purchase imported while it was pending. Importing the row gives that transaction, and the
    other side of it if it is a transfer, the row's amount.
  - `possible_duplicate`: a transaction of the account has the same amount on the same day, or at
    most 3 days apart when it didn't come from the same source. The person decides.
- `match` is that transaction's `id`, `date` and `amount`, or `null` for a new row.
- Each existing transaction matches at most one row. Opening balances never match.
- `skipped` counts rows left out because their amount is zero, and `unconverted` those in another
  currency with no amount in the account's. A file never has the second kind.
- The account must exist, be active and have the file's currency. A file that can't be read is
  refused with one of the import error codes above. For `invalid_row`, the issue's path is
  `content.<row>`, counting the file's transactions from 1; messages never include the file's
  contents.

### Import

`POST /api/imports` imports the rows the person chose from the preview. It takes the same file
again, with the chosen rows:

```json
{
  "accountId": "01a2523c-bc78-79d7-b5ab-bc87adc62f86",
  "fileName": "extrato.ofx",
  "content": "OFXHEADER:100\nDATA:OFXSGML\n...",
  "rows": [
    { "index": 0 },
    { "index": 2, "transferAccountId": "01a2523d-1f0e-7c55-a3b1-6d2e8f4c9a10" }
  ]
}
```

It answers `201` with the import:

```json
{
  "id": "01a25241-7c3e-7f10-9d2a-5b8e4f6a1c23",
  "accountId": "01a2523c-bc78-79d7-b5ab-bc87adc62f86",
  "format": "ofx",
  "fileName": "extrato.ofx",
  "createdAt": "2026-12-08T14:02:11.540Z",
  "rowCount": 2,
  "updatedCount": 0,
  "categorizedCount": 1,
  "uncategorizedCount": 1
}
```

- The server reads and matches the file again; nothing from the preview is trusted.
- A row becomes income if its amount is positive and an expense if negative, with the
  category of the [rule](#category-rules) it matches, if any.
- With `transferAccountId`, the row becomes a transfer with that other account instead: money
  leaving the file's account goes to it, money arriving comes from it. This is how a credit
  card bill paid from a checking account is imported without counting it twice.
- Each transaction made remembers the import, and the file's account keeps the row's bank id, so
  a later preview shows the row as a `duplicate`.
- `rowCount` counts the rows imported, and `updatedCount` the transactions given a new amount.
  Of the income and expenses imported, `categorizedCount` got a category from a rule and
  `uncategorizedCount` are still without one.
- `rows` names each row at most once. An index the file doesn't have, or a transfer with the
  file's own account, is `invalid_input`. A `duplicate` row is refused with `already_imported`,
  as is a `changed` one chosen as a transfer; a `possible_duplicate` is imported when chosen.
- The whole import is saved or nothing is: if any row is refused, no row is saved.

## Pluggy

Syncing with [Pluggy](https://pluggy.ai) is optional (decision 16). The server has it on when
`PLUGGY_CLIENT_ID` and `PLUGGY_CLIENT_SECRET` are set in its environment.

### Status

`GET /api/pluggy/status` answers whether the server has Pluggy credentials. The credentials
themselves never leave the server.

```json
{ "configured": true }
```

Routes that need Pluggy answer `503` with `pluggy_not_configured` when the server has no
credentials, and pass on Pluggy's failures as `502` or `503`. The server asks Pluggy before
writing anything, so a failure changes nothing.

### Connections

A connection is one item in Pluggy, such as your Meu Pluggy connection. The app keeps its item
id, the institution's name, and which of its Pluggy accounts syncs into which account.

```json
{
  "id": "0193b6c2-7d1e-7c4a-9f00-3c5e8a1b2d40",
  "itemId": "the item id from Pluggy's dashboard",
  "name": "MeuPluggy",
  "createdAt": "2026-12-08T12:00:00.000Z",
  "links": [{ "pluggyAccountId": "the Pluggy account's id", "accountId": "an account's id" }]
}
```

| Method   | Path                                                    | Body                              | Answer                                      |
| -------- | ------------------------------------------------------- | --------------------------------- | ------------------------------------------- |
| `GET`    | `/api/pluggy/connections`                               |                                   | Every connection, oldest first              |
| `POST`   | `/api/pluggy/connections`                               | `{ itemId }`                      | `201` with the new connection               |
| `GET`    | `/api/pluggy/connections/:id`                           |                                   | The connection as Pluggy sees it; see below |
| `PUT`    | `/api/pluggy/connections/:id/accounts/:pluggyAccountId` | `{ accountId }`, `null` to unlink | The updated connection                      |
| `DELETE` | `/api/pluggy/connections/:id`                           |                                   | `204`, no body                              |

- **Adding** asks Pluggy for the item first and names the connection after its institution. An
  id Pluggy doesn't have is `unknown_pluggy_item`; one already added is `connection_exists`.
- **Reading one** adds what Pluggy says now: `status` (such as `UPDATED` or `LOGIN_ERROR`),
  `errorCode` (such as `USER_AUTHORIZATION_EXPIRED`), `lastUpdatedAt`, `consentExpiresAt`, and
  `accounts`. Each account has `pluggyAccountId`, `name`, `number`, `kind` (`bank` or
  `credit_card`), `currency`, and the `accountId` it is linked to, or `null`. If Pluggy no
  longer has the item, the answer is `unknown_pluggy_item`.
- **Linking** checks with Pluggy that the connection has that Pluggy account, or answers `404`.
  The account must exist, be active and use the same currency. Each account syncs from one
  Pluggy account at most (`account_already_linked`); linking a Pluggy account again moves its
  link.
- **Listing, unlinking and deleting** never call Pluggy, so they work without credentials.
  Deleting a connection forgets it and its links; the transactions it brought in stay.

### Sync

Syncing works like importing a file (see [Imports](#imports)), with Pluggy in place of the file:
a preview that saves nothing, then the import of the chosen rows. The account must be linked to
a Pluggy account.

`POST /api/pluggy/sync/preview` takes the account and the days to sync, both included, at most
366:

```json
{ "accountId": "01a2523c-bc78-79d7-b5ab-bc87adc62f86", "from": "2026-11-01", "to": "2026-11-30" }
```

It answers like a file's preview, with `"format": "pluggy"`. `externalId` is Pluggy's id for
the transaction, which it keeps when a pending transaction is settled.

- A transaction's day is its day in São Paulo, unless Pluggy wrote it as a plain date. The
  server asks Pluggy for a day more on each side and leaves out what falls outside the days
  asked.
- Card charges, which Pluggy sends as positive, come out negative like any money going out, and
  card payments come out positive.
- A purchase in another currency comes in at its amount in the account's currency, rounded to the
  cent. While Pluggy doesn't have that amount, the purchase is left out and counted in
  `unconverted`.
- An account in a currency the app doesn't support is refused with `unsupported_currency`, and
  a transaction the server can't read with `invalid_row`. Neither has issues, since no field of
  the request is to blame.

`POST /api/pluggy/sync` takes the same days again, with the chosen rows by Pluggy's id, each
maybe as a transfer as for a file:

```json
{
  "accountId": "01a2523c-bc78-79d7-b5ab-bc87adc62f86",
  "from": "2026-11-01",
  "to": "2026-11-30",
  "rows": [
    { "externalId": "pluggy-transaction-1" },
    {
      "externalId": "pluggy-transaction-2",
      "transferAccountId": "0193b6c2-7d1e-7c4a-9f00-3c5e8a1b2d40"
    }
  ]
}
```

It answers `201` with the import, which has `"format": "pluggy"` and the Pluggy account's name
as its `fileName`.

- The server asks Pluggy again before saving, since what it lists may have changed. A chosen row
  it no longer lists on those days is refused with `row_gone`, and one already in the account
  with `already_imported`; the issue's path is `rows.<n>.externalId`.
- As for a file, the whole import is saved or nothing is.

## Backups

Backups are complete copies of the database in the `backups` folder of the data folder
(decision 18).

| Method | Path           | Body | Answer                                           |
| ------ | -------------- | ---- | ------------------------------------------------ |
| `GET`  | `/api/backups` |      | The backups folder and its backups, newest first |
| `POST` | `/api/backups` |      | `201` with the new backup                        |

```json
{
  "folder": "/home/ana/.local/share/finance-tracker/backups",
  "backups": [
    {
      "fileName": "finance-tracker-2026-12-09T15-30-05-123Z-manual.db",
      "kind": "manual",
      "createdAt": "2026-12-09T15:30:05.123Z",
      "size": 90112
    }
  ]
}
```

- `kind` is `daily`, `update` (made before migrations changed the database) or `manual` (made
  through this endpoint). `size` is in bytes.
- A backup that cannot be made, for example because the disk is full, answers `backup_failed`;
  the server log has the details. A server without a data folder answers `backups_unavailable`.
