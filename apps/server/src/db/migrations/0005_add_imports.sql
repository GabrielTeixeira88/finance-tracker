-- A bank file imported into an account. It lets each transaction the file created say where it
-- came from. Only what describes the file is kept, never its contents.
CREATE TABLE import (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES account (id),
  -- Such as 'ofx'. The API checks the formats, so adding one needs no table rebuild.
  format TEXT NOT NULL CHECK (format <> ''),
  file_name TEXT NOT NULL CHECK (length(file_name) BETWEEN 1 AND 255),
  created_at TEXT NOT NULL
) STRICT;

-- The import that created a transaction, if any. Both legs of a transfer made from a file's row
-- point to the import, since it created both.
ALTER TABLE "transaction" ADD COLUMN import_id TEXT REFERENCES import (id);

-- The bank's own id for the transaction, such as an OFX FITID, kept whole as the bank wrote it.
-- Only the transaction that came from the file's account has it.
ALTER TABLE "transaction" ADD COLUMN external_id TEXT
  CHECK (external_id IS NULL OR length(external_id) BETWEEN 1 AND 255);

-- A bank's id names one transaction of one account, so the same row can't be imported twice.
-- Another account may use the same id: ids are only unique within the bank's own account.
CREATE UNIQUE INDEX transaction_external_id ON "transaction" (account_id, external_id)
  WHERE external_id IS NOT NULL;

-- The transactions an import created.
CREATE INDEX transaction_import ON "transaction" (import_id) WHERE import_id IS NOT NULL;
