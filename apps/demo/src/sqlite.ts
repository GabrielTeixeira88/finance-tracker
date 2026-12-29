import init, {
  type Database,
  type PreparedStatement,
  type Sqlite3Static,
  type SqlValue,
} from '@sqlite.org/sqlite-wasm';

/** A row as node:sqlite gives it with `readBigInts`: column names to values. */
export type Row = Record<string, SqlValue>;

/** What node:sqlite's statements answer to `run`. */
export interface RunResult {
  changes: number;
  lastInsertRowid: bigint;
}

type Parameter = SqlValue | Record<string, SqlValue>;

/** An error like node:sqlite's, whose `errcode` is SQLite's extended result code. */
export class WasmSqliteError extends Error {
  readonly errcode: number;

  constructor(message: string, errcode: number, cause: unknown) {
    super(message, { cause });
    this.name = 'WasmSqliteError';
    this.errcode = errcode;
  }
}

const PREFIXES = [':', '$', '@'];

function isNamed(value: unknown): value is Record<string, SqlValue> {
  return typeof value === 'object' && value !== null && !ArrayBuffer.isView(value);
}

/**
 * The parts of node:sqlite's `DatabaseSync` that the API uses, over SQLite compiled to
 * WebAssembly, so the server's own code runs in the browser for the online demo.
 *
 * As with the server's `readBigInts`, integers come back as bigint, so money read from the
 * database is never a float. Named parameters are passed without their prefix, as node:sqlite
 * allows. Each call prepares its statement afresh and finalizes it, so nothing leaks.
 */
export class WasmDatabase {
  readonly #sqlite3: Sqlite3Static;
  readonly #db: Database;

  constructor(sqlite3: Sqlite3Static, db: Database) {
    this.#sqlite3 = sqlite3;
    this.#db = db;
  }

  get isOpen(): boolean {
    return this.#db.isOpen();
  }

  /** Whether a transaction is open, which SQLite tells by autocommit being off. */
  get isTransaction(): boolean {
    return this.isOpen && this.#sqlite3.capi.sqlite3_get_autocommit(this.#pointer()) === 0;
  }

  exec(sql: string): void {
    this.#translate(() => this.#db.exec(sql));
  }

  prepare(sql: string) {
    return {
      get: (...params: Parameter[]): Row | undefined =>
        this.#withStatement(sql, params, (statement) =>
          statement.step() ? this.#readRow(statement) : undefined,
        ),
      all: (...params: Parameter[]): Row[] =>
        this.#withStatement(sql, params, (statement) => {
          const rows: Row[] = [];
          while (statement.step()) rows.push(this.#readRow(statement));
          return rows;
        }),
      run: (...params: Parameter[]): RunResult =>
        this.#withStatement(sql, params, (statement) => {
          while (statement.step()) {
            // Runs to the end; a statement that returns rows has them dropped, as in node:sqlite.
          }
          return {
            changes: this.#db.changes(),
            lastInsertRowid: this.#sqlite3.capi.sqlite3_last_insert_rowid(this.#pointer()),
          };
        }),
    };
  }

  /** Adds a function that queries can call, as node:sqlite's `function` does. */
  function(
    name: string,
    { deterministic = false }: { deterministic?: boolean },
    work: (...values: SqlValue[]) => SqlValue,
  ): void {
    // As in node:sqlite, the function takes as many values as it names.
    const options = { deterministic, arity: work.length };
    this.#translate(() =>
      this.#db.createFunction(name, (_context, ...values) => work(...values), options),
    );
  }

  close(): void {
    this.#db.close();
  }

  #pointer() {
    const pointer = this.#db.pointer;
    if (pointer === undefined) throw new Error('database is not open');
    return pointer;
  }

  #withStatement<T>(sql: string, params: Parameter[], work: (statement: PreparedStatement) => T) {
    return this.#translate(() => {
      const statement = this.#db.prepare(sql);
      try {
        this.#bind(statement, params);
        return work(statement);
      } finally {
        statement.finalize();
      }
    });
  }

  #bind(statement: PreparedStatement, params: Parameter[]) {
    const [first] = params;
    if (params.length === 1 && isNamed(first)) {
      for (const [name, value] of Object.entries(first)) {
        statement.bind(this.#parameterIndex(statement, name), value);
      }
    } else if (params.length > 0) {
      statement.bind(params as SqlValue[]);
    }
  }

  #parameterIndex(statement: PreparedStatement, name: string): number {
    const pointer = statement.pointer;
    if (pointer !== undefined) {
      for (const prefix of PREFIXES) {
        const index = this.#sqlite3.capi.sqlite3_bind_parameter_index(pointer, prefix + name);
        if (index > 0) return index;
      }
    }
    throw new Error(`Unknown named parameter '${name}'`);
  }

  #readRow(statement: PreparedStatement): Row {
    const { capi } = this.#sqlite3;
    const pointer = statement.pointer;
    if (pointer === undefined) throw new Error('statement is finalized');
    const row: Row = {};
    for (let column = 0; column < statement.columnCount; column++) {
      row[statement.getColumnName(column)] =
        capi.sqlite3_column_type(pointer, column) === capi.SQLITE_INTEGER
          ? capi.sqlite3_column_int64(pointer, column)
          : statement.get(column);
    }
    return row;
  }

  /** Runs `work`, turning SQLite's errors into ones with an `errcode`, as node:sqlite's have. */
  #translate<T>(work: () => T): T {
    try {
      return work();
    } catch (error) {
      if (error instanceof this.#sqlite3.SQLite3Error) {
        throw new WasmSqliteError(error.message, error.resultCode, error);
      }
      throw error;
    }
  }
}

/** Opens an empty database in memory, with foreign keys enforced as on the server. */
export async function openWasmDatabase(): Promise<WasmDatabase> {
  const sqlite3 = await init();
  const db = new sqlite3.oo1.DB(':memory:', 'c');
  db.exec('PRAGMA foreign_keys = ON;');
  return new WasmDatabase(sqlite3, db);
}
