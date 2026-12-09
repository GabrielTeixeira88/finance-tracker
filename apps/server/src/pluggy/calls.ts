import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { AppError } from '../errors.ts';
import { type PluggyClient, PluggyError, type PluggyErrorCode } from './client.ts';

/** The client, or a 503 when the server has no Pluggy credentials. */
export function requirePluggy(pluggy: PluggyClient | null): PluggyClient {
  if (!pluggy) {
    throw new AppError(503, 'pluggy_not_configured', 'Pluggy sync is off: no credentials are set');
  }
  return pluggy;
}

// How Pluggy's failures reach the client. None of them is the client's fault, so none is a
// 4xx; only something the person named and Pluggy doesn't have is, through `notFound`.
const FAILURES: Record<
  Exclude<PluggyErrorCode, 'pluggy_not_found'>,
  [ContentfulStatusCode, string]
> = {
  pluggy_unauthorized: [502, "Pluggy refused the server's credentials"],
  pluggy_rate_limited: [503, 'Pluggy asked to wait a minute'],
  pluggy_unavailable: [503, 'Pluggy could not be reached'],
  pluggy_unexpected_response: [502, 'Pluggy answered something unexpected'],
};

/**
 * Runs calls to Pluggy, turning its failures into API errors. `notFound` says what is missing
 * when Pluggy finds nothing. Call it before a database transaction, never inside one.
 */
export async function callPluggy<T>(call: () => Promise<T>, notFound: () => AppError): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (!(error instanceof PluggyError)) throw error;
    if (error.code === 'pluggy_not_found') throw notFound();
    const [status, message] = FAILURES[error.code];
    throw new AppError(status, error.code, message);
  }
}
