-- What people invest in, such as a share, a fund or a CDB.
CREATE TABLE asset (
  id TEXT PRIMARY KEY,
  -- A ticker such as 'XSAN3', or a short name for what has none.
  code TEXT NOT NULL CHECK (length(code) BETWEEN 1 AND 20 AND code = trim(code)),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100 AND name = trim(name)),
  -- Such as 'stock'. The API checks the classes, so adding one needs no table rebuild.
  class TEXT NOT NULL CHECK (class <> ''),
  currency TEXT NOT NULL CHECK (length(currency) = 3 AND currency = upper(currency)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE UNIQUE INDEX asset_code_unique ON asset (code COLLATE NOCASE);
CREATE UNIQUE INDEX asset_id_currency ON asset (id, currency);

-- What happened in an investment account: purchases, sales, income and fees. Positions are worked
-- out from these rows and never stored.
CREATE TABLE investment_activity (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  currency TEXT NOT NULL,
  -- NULL only for a fee about no asset.
  asset_id TEXT,
  -- The API checks the types, so adding one needs no table rebuild.
  type TEXT NOT NULL CHECK (type <> ''),
  date TEXT NOT NULL CHECK (date IS strftime('%Y-%m-%d', date)),
  -- Hundred-millionths of one: 1 share is 100,000,000. NULL for what has no quantity.
  quantity_units INTEGER CHECK (quantity_units > 0),
  -- What it was worth before fees, without a sign.
  amount_micros INTEGER NOT NULL CHECK (amount_micros >= 0),
  fees_micros INTEGER NOT NULL DEFAULT 0 CHECK (fees_micros >= 0),
  -- What it does to the account's cash. An opening position was paid for before the history.
  cash_micros INTEGER NOT NULL GENERATED ALWAYS AS (
    CASE type
      WHEN 'opening' THEN 0
      WHEN 'buy' THEN -(amount_micros + fees_micros)
      WHEN 'sell' THEN amount_micros - fees_micros
      WHEN 'fee' THEN -amount_micros
      ELSE amount_micros
    END
  ) STORED,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (asset_id IS NOT NULL OR type = 'fee'),
  CHECK ((quantity_units IS NOT NULL) = (type IN ('opening', 'buy', 'sell'))),
  CHECK (fees_micros = 0 OR type IN ('buy', 'sell')),
  FOREIGN KEY (account_id, currency) REFERENCES account (id, currency),
  FOREIGN KEY (asset_id, currency) REFERENCES asset (id, currency)
) STRICT;

CREATE INDEX investment_activity_account_date ON investment_activity (account_id, date, id);
CREATE INDEX investment_activity_asset_date ON investment_activity (asset_id, date, id);

-- What one of an asset was worth on a day, typed by hand.
CREATE TABLE asset_price (
  asset_id TEXT NOT NULL,
  currency TEXT NOT NULL,
  date TEXT NOT NULL CHECK (date IS strftime('%Y-%m-%d', date)),
  price_micros INTEGER NOT NULL CHECK (price_micros >= 0),
  PRIMARY KEY (asset_id, date),
  FOREIGN KEY (asset_id, currency) REFERENCES asset (id, currency)
) STRICT;
