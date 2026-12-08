import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export interface Issue {
  path: string;
  message: string;
}

/** Every error response has this shape. `code` is stable, so the web app can translate it. */
export interface ErrorBody {
  error: { code: string; message: string; issues?: Issue[] };
}

/** An expected error, reported to the client with its status and code. */
export class AppError extends Error {
  readonly status: ContentfulStatusCode;
  readonly code: string;
  readonly issues: Issue[] | undefined;

  constructor(status: ContentfulStatusCode, code: string, message: string, issues?: Issue[]) {
    super(message);
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

export function notFound(what: string): AppError {
  return new AppError(404, 'not_found', `${what} not found`);
}

type SchemaIssues = readonly { path: readonly PropertyKey[]; message: string }[];

/** A 400 listing what is wrong with the request, field by field. */
export function invalidInput(issues: SchemaIssues): AppError {
  return new AppError(
    400,
    'invalid_input',
    'The request has invalid fields',
    issues.map((issue) => ({ path: issue.path.map(String).join('.'), message: issue.message })),
  );
}

type ParseResult<T> =
  | { success: true; data: T }
  | { success: false; error: { issues: SchemaIssues } };

/** The parts of a Zod schema this module uses, so the server does not depend on Zod itself. */
interface Schema<T> {
  safeParse(data: unknown): ParseResult<T>;
}

function validate<T>(schema: Schema<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) throw invalidInput(result.error.issues);
  return result.data;
}

/** Reads the JSON body and validates it, answering 400 with the problems when it is invalid. */
export async function parseBody<T>(c: Context, schema: Schema<T>): Promise<T> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new AppError(400, 'invalid_json', 'The request body must be valid JSON');
  }
  return validate(schema, body);
}

/** Validates the query string the same way. A repeated parameter counts once. */
export function parseQuery<T>(c: Context, schema: Schema<T>): T {
  return validate(schema, c.req.query());
}

export function handleError(error: Error, c: Context): Response {
  if (error instanceof AppError) {
    const body: ErrorBody = { error: { code: error.code, message: error.message } };
    if (error.issues) body.error.issues = error.issues;
    return c.json(body, error.status);
  }
  if (error instanceof HTTPException) {
    return c.json({ error: { code: 'http_error', message: error.message } }, error.status);
  }
  // Unexpected: log it for the developer, but answer without internal details.
  console.error(error);
  return c.json({ error: { code: 'internal_error', message: 'Something went wrong' } }, 500);
}

export function handleNotFound(c: Context): Response {
  return c.json({ error: { code: 'not_found', message: 'Route not found' } }, 404);
}
