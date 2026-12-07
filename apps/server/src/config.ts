export interface ServerConfig {
  host: string;
  port: number;
}

type Env = Record<string, string | undefined>;

/** Reads server settings from the environment. Binds to loopback unless HOST says otherwise. */
export function loadConfig(env: Env): ServerConfig {
  const port = Number(env.PORT ?? 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`PORT must be a whole number between 1 and 65535, got "${env.PORT}"`);
  }
  return { host: env.HOST ?? '127.0.0.1', port };
}
