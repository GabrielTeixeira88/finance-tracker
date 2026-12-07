-- Bank accounts, credit cards and wallets. Balances are not stored here: they will be
-- calculated from transactions, so they can never drift from the history.
CREATE TABLE account (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100 AND name = trim(name)),
  -- Valid types are checked by the API, so adding one later needs no table rebuild.
  type TEXT NOT NULL CHECK (type <> ''),
  currency TEXT NOT NULL CHECK (length(currency) = 3 AND currency = upper(currency)),
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

-- "Nubank" and "nubank" count as the same name (case is ignored for A-Z).
CREATE UNIQUE INDEX account_name_unique ON account (name COLLATE NOCASE);
