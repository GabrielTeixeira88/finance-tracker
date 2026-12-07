// Extended result codes from https://sqlite.org/rescode.html
const SQLITE_CONSTRAINT_UNIQUE = 2067;

/** True when SQLite refused a write because it would duplicate a unique value. */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Error && 'errcode' in error && error.errcode === SQLITE_CONSTRAINT_UNIQUE;
}
