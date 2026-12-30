-- What is planned to be spent in each expense category, month by month. What was spent is never
-- stored: it is always added up from the transactions.
--
-- A target with only_month = 0 holds from its month until a later one replaces it, so changing a
-- target leaves earlier months as they were. One with only_month = 1 is for its month alone and
-- wins over the other. A NULL amount means that there is no target from then on, or that month.
CREATE TABLE budget_target (
  category_id TEXT NOT NULL,
  -- Always 'expense', so the foreign key refuses income categories.
  kind TEXT NOT NULL DEFAULT 'expense' CHECK (kind = 'expense'),
  -- A calendar month such as '2026-12'.
  month TEXT NOT NULL CHECK (month IS strftime('%Y-%m', month || '-01')),
  only_month INTEGER NOT NULL CHECK (only_month IN (0, 1)),
  currency TEXT NOT NULL CHECK (currency <> ''),
  amount_micros INTEGER CHECK (amount_micros >= 0),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (category_id, month, only_month),
  FOREIGN KEY (category_id, kind) REFERENCES category (id, kind)
) STRICT;

-- Categories whose leftover, or excess, goes to the next month, and the month that started.
-- Turning it off deletes the row, so turning it on again starts from zero.
CREATE TABLE budget_rollover (
  category_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'expense' CHECK (kind = 'expense'),
  since_month TEXT NOT NULL CHECK (since_month IS strftime('%Y-%m', since_month || '-01')),
  updated_at TEXT NOT NULL,
  FOREIGN KEY (category_id, kind) REFERENCES category (id, kind)
) STRICT;
