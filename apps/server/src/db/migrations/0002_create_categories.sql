-- Categories group transactions, such as "Mercado" for expenses or "Salário" for income.
CREATE TABLE category (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60 AND name = trim(name)),
  kind TEXT NOT NULL CHECK (kind IN ('expense', 'income')),
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

-- A name is unique within its kind, ignoring case for A-Z: "Outros" may exist once as an
-- expense category and once as an income category.
CREATE UNIQUE INDEX category_kind_name_unique ON category (kind, name COLLATE NOCASE);
