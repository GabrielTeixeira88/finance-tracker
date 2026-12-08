-- A transfer moves money between two of the user's accounts. It is stored as two transactions
-- of kind 'transfer', its legs, that share a transfer_id: a negative one leaving the source
-- account and a positive one arriving in the destination. Each account's balance stays the sum
-- of its amounts, and a transfer is never income or an expense. The existing check already
-- keeps categories off transfer legs.
--
-- ALTER TABLE can only add column constraints, but SQLite lets a column's CHECK read the other
-- columns, and tests it against the rows already there.
ALTER TABLE "transaction" ADD COLUMN transfer_id TEXT
  -- Every transfer leg belongs to a transfer, and only transfer legs do.
  CHECK ((transfer_id IS NOT NULL) = (kind = 'transfer'))
  -- A leg of zero would have no direction.
  CHECK (transfer_id IS NULL OR amount_micros <> 0);

-- A transfer has at most one leg leaving and one arriving. This also finds a transfer's legs.
CREATE UNIQUE INDEX transaction_transfer_leg ON "transaction" (transfer_id, amount_micros > 0)
  WHERE transfer_id IS NOT NULL;
