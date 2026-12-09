import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Migration, parseMigrations } from './migrate.ts';

/** Reads 0001_name.sql, 0002_name.sql, … from a folder and checks the numbering has no gaps. */
export function loadMigrations(dir: string): Migration[] {
  const fileNames = readdirSync(dir).filter((fileName) => fileName.endsWith('.sql'));
  return parseMigrations(
    fileNames.map((fileName) => ({ fileName, sql: readFileSync(join(dir, fileName), 'utf8') })),
  );
}
