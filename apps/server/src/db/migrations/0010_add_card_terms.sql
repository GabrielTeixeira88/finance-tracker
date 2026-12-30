-- The days a credit card closes and is due, and its limit. Its bills are worked out from these
-- and the card's transactions, and never stored.
CREATE TABLE card_terms (
  account_id TEXT PRIMARY KEY,
  currency TEXT NOT NULL,
  -- In a month without these days, the last one.
  closing_day INTEGER NOT NULL CHECK (closing_day BETWEEN 1 AND 31),
  due_day INTEGER NOT NULL CHECK (due_day BETWEEN 1 AND 31),
  limit_micros INTEGER CHECK (limit_micros > 0),
  -- The account that usually pays the bill.
  pay_from_account_id TEXT CHECK (pay_from_account_id <> account_id),
  FOREIGN KEY (account_id, currency) REFERENCES account (id, currency),
  FOREIGN KEY (pay_from_account_id, currency) REFERENCES account (id, currency)
) STRICT;
