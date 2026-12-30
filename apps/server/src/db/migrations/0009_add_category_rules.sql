-- Rules that give a category to transactions that arrive without one, by their description.
CREATE TABLE category_rule (
  id TEXT PRIMARY KEY,
  -- 'contains' or 'starts_with'. The API checks it, so adding one needs no table rebuild.
  match TEXT NOT NULL CHECK (match <> ''),
  text TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 200 AND text = trim(text)),
  -- Only transactions of this account, or of any when NULL.
  account_id TEXT REFERENCES account (id),
  -- Only amounts of this size, whatever their sign.
  min_micros INTEGER CHECK (min_micros >= 0),
  max_micros INTEGER CHECK (max_micros >= 0),
  category_id TEXT NOT NULL REFERENCES category (id),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (min_micros IS NULL OR max_micros IS NULL OR min_micros <= max_micros)
) STRICT;

-- The rule that gave a transaction its category, until someone chooses another one. Deleting the
-- rule keeps the category.
ALTER TABLE "transaction" ADD COLUMN category_rule_id TEXT
  REFERENCES category_rule (id) ON DELETE SET NULL
  CHECK (category_rule_id IS NULL OR category_id IS NOT NULL);

-- How many transactions each rule categorized.
CREATE INDEX transaction_category_rule ON "transaction" (category_rule_id)
  WHERE category_rule_id IS NOT NULL;
