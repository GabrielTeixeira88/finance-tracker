# Migrations

Each file changes the database schema by one step. Files are named `NNNN_what_it_does.sql`
and run in number order when the server starts. Each one runs inside its own transaction, so
don't write `BEGIN` or `COMMIT`.

- **Never edit or delete a migration after it is merged.** Databases have already run it. Fix
  mistakes with a new migration.
- Use `STRICT` tables.
- Store money as `INTEGER` micro-units (1 real = 1,000,000), never `REAL`.
- Add a test for any migration that moves or transforms existing data.
