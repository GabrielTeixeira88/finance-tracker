-- Let a transaction's foreign keys also check that its currency is its account's, and that its
-- category has the same kind. A foreign key can only point at columns that are unique together.
CREATE UNIQUE INDEX account_id_currency ON account (id, currency);
CREATE UNIQUE INDEX category_id_kind ON category (id, kind);

-- Money coming into or going out of one account. "transaction" is an SQL keyword, so the name
-- is always quoted.
--
-- Amounts are signed micro-units (1 real = 1,000,000): income is positive and an expense is
-- negative, so an account's balance is the sum of its amounts. Summing INTEGER values in SQLite
-- is exact; it raises an error instead of rounding if a total would not fit.
CREATE TABLE "transaction" (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  currency TEXT NOT NULL,
  -- Kinds are checked by the API, so adding one later (transfers) needs no table rebuild.
  kind TEXT NOT NULL CHECK (kind <> ''),
  -- A calendar day such as '2026-12-07'. strftime returns the same text only for real dates.
  date TEXT NOT NULL CHECK (date IS strftime('%Y-%m-%d', date)),
  amount_micros INTEGER NOT NULL,
  category_id TEXT,
  description TEXT NOT NULL DEFAULT ''
    CHECK (length(description) <= 200 AND description = trim(description)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (kind <> 'income' OR amount_micros > 0),
  CHECK (kind <> 'expense' OR amount_micros < 0),
  CHECK (category_id IS NULL OR kind IN ('income', 'expense')),
  FOREIGN KEY (account_id, currency) REFERENCES account (id, currency),
  -- Only checked when there is a category, because SQLite skips keys that contain a NULL.
  FOREIGN KEY (category_id, kind) REFERENCES category (id, kind)
) STRICT;

-- An account has at most one opening balance.
CREATE UNIQUE INDEX transaction_one_opening_balance ON "transaction" (account_id)
  WHERE kind = 'opening_balance';

-- Newest-first lists, for one account or for all, and the balance of each account.
CREATE INDEX transaction_account_date ON "transaction" (account_id, date, id);
CREATE INDEX transaction_date ON "transaction" (date, id);
-- Filtering by category, and the foreign key check when a category changes.
CREATE INDEX transaction_category ON "transaction" (category_id, kind);
