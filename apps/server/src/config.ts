import path from 'node:path';

export interface ServerConfig {
  host: string;
  port: number;
  /** Folder that holds the database. Never inside the repository unless set explicitly. */
  dataDir: string;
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
  return { host: env.HOST ?? '127.0.0.1', port, dataDir: resolveDataDir(env, system) };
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
