// Extended result codes from https://sqlite.org/rescode.html
const SQLITE_CONSTRAINT_UNIQUE = 2067;

/** True when SQLite refused a write because it would duplicate a unique value. */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Error && 'errcode' in error && error.errcode === SQLITE_CONSTRAINT_UNIQUE;
}

/** Runs a write and replaces a unique-constraint failure with a clearer error. */
export function guardUnique<T>(write: () => T, conflict: () => Error): T {
  try {
    return write();
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict();
    throw error;
  }
}
