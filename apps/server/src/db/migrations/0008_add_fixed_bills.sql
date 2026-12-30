-- Expenses expected every month or every year, such as rent and subscriptions. They are
-- forecasts: whether one was paid is always looked up in the transactions, never stored.
CREATE TABLE fixed_bill (
  id TEXT PRIMARY KEY,
  -- Text the payment's description has, whatever its case and accents.
  description TEXT NOT NULL
    CHECK (length(description) BETWEEN 1 AND 200 AND description = trim(description)),
  account_id TEXT NOT NULL,
  currency TEXT NOT NULL,
  -- What is expected to be paid, as a positive amount.
  amount_micros INTEGER NOT NULL CHECK (amount_micros > 0),
  -- In a month without this day, it is due on the last one.
  day INTEGER NOT NULL CHECK (day BETWEEN 1 AND 31),
  -- The month of a yearly bill, from 1 to 12. NULL for a monthly one.
  yearly_month INTEGER CHECK (yearly_month BETWEEN 1 AND 12),
  category_id TEXT,
  -- Always 'expense', so the foreign key refuses income categories.
  kind TEXT NOT NULL DEFAULT 'expense' CHECK (kind = 'expense'),
  -- Such as 'boleto'. The API checks the methods, so adding one needs no table rebuild.
  payment_method TEXT NOT NULL CHECK (payment_method <> ''),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (account_id, currency) REFERENCES account (id, currency),
  FOREIGN KEY (category_id, kind) REFERENCES category (id, kind)
) STRICT;
