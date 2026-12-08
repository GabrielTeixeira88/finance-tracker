-- A connection to one institution through Pluggy, which Pluggy calls an item. Only its id and
-- name are kept: the credentials that reach Pluggy live in the server's environment.
CREATE TABLE pluggy_connection (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL UNIQUE CHECK (length(item_id) BETWEEN 1 AND 255),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  created_at TEXT NOT NULL
) STRICT;

-- Which account of the app a Pluggy account syncs into. Each side has at most one link, so a
-- synced transaction always lands in the same place. Removing a connection removes its links;
-- what was synced stays, with its imports.
CREATE TABLE pluggy_account_link (
  pluggy_account_id TEXT PRIMARY KEY CHECK (length(pluggy_account_id) BETWEEN 1 AND 255),
  connection_id TEXT NOT NULL REFERENCES pluggy_connection (id) ON DELETE CASCADE,
  account_id TEXT NOT NULL UNIQUE REFERENCES account (id),
  created_at TEXT NOT NULL
) STRICT;

CREATE INDEX pluggy_account_link_connection ON pluggy_account_link (connection_id);
