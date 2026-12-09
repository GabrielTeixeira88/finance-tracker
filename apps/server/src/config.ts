import path from 'node:path';
import { allowedHostNames } from './other-sites.ts';
import type { PluggyCredentials } from './pluggy/client.ts';

export interface ServerConfig {
  host: string;
  port: number;
  /** The host names requests may use: the loopback names on loopback, otherwise any (null). */
  hostNames: readonly string[] | null;
  /** Folder that holds the database. Never inside the repository unless set explicitly. */
  dataDir: string;
  /** Pluggy's client id and secret, when both are set. Sync is off without them. */
  pluggy: PluggyCredentials | null;
  /** Whether to serve the built web app too. Off in development, where Vite serves it. */
  serveWebApp: boolean;
}

type Env = Record<string, string | undefined>;

/** Facts about the machine, passed in so tests never touch the real data folder. */
export interface System {
  platform: NodeJS.Platform;
  homedir: string;
  cwd: string;
}

const APP_FOLDER = 'finance-tracker';

/** Reads server settings from the environment. Binds to loopback unless HOST says otherwise. */
export function loadConfig(env: Env, system: System): ServerConfig {
  const port = Number(env.PORT ?? 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`PORT must be a whole number between 1 and 65535, got "${env.PORT}"`);
  }
  const host = env.HOST ?? '127.0.0.1';
  return {
    host,
    port,
    hostNames: allowedHostNames(host),
    dataDir: resolveDataDir(env, system),
    pluggy: pluggyCredentials(env),
    serveWebApp: yesOrNo(env, 'SERVE_WEB_APP', true),
  };
}

/** A setting that is `true` or `false`, or `fallback` when unset. */
function yesOrNo(env: Env, name: string, fallback: boolean): boolean {
  const value = env[name]?.trim();
  if (!value) return fallback;
  if (value === 'true' || value === 'false') return value === 'true';
  throw new Error(`${name} must be true or false, got "${value}"`);
}

/** PLUGGY_CLIENT_ID and PLUGGY_CLIENT_SECRET, which go together. An empty value is unset. */
function pluggyCredentials(env: Env): PluggyCredentials | null {
  const clientId = env.PLUGGY_CLIENT_ID?.trim();
  const clientSecret = env.PLUGGY_CLIENT_SECRET?.trim();
  if (!clientId && !clientSecret) return null;
  if (!clientId || !clientSecret) {
    // Says which one is missing, never the value of the other.
    const missing = clientId ? 'PLUGGY_CLIENT_SECRET' : 'PLUGGY_CLIENT_ID';
    throw new Error(`${missing} must be set too, to sync with Pluggy`);
  }
  return { clientId, clientSecret };
}

/**
 * FINANCE_TRACKER_DATA_DIR wins when set. Otherwise the database goes in the usual per-user
 * app data folder of the operating system.
 */
export function resolveDataDir(env: Env, { platform, homedir, cwd }: System): string {
  const paths = platform === 'win32' ? path.win32 : path.posix;

  if (env.FINANCE_TRACKER_DATA_DIR) {
    return paths.resolve(cwd, env.FINANCE_TRACKER_DATA_DIR);
  }
  if (platform === 'win32') {
    return paths.join(env.APPDATA || paths.join(homedir, 'AppData', 'Roaming'), APP_FOLDER);
  }
  if (platform === 'darwin') {
    return paths.join(homedir, 'Library', 'Application Support', APP_FOLDER);
  }
  return paths.join(env.XDG_DATA_HOME || paths.join(homedir, '.local', 'share'), APP_FOLDER);
}
