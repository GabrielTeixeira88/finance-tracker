import { describe, expect, it } from 'vitest';
import { loadConfig, resolveDataDir, type System } from './config.ts';

const linux: System = { platform: 'linux', homedir: '/home/ana', cwd: '/repo/apps/server' };
const windows: System = { platform: 'win32', homedir: 'C:\\Users\\ana', cwd: 'C:\\repo' };
const mac: System = { platform: 'darwin', homedir: '/Users/ana', cwd: '/repo' };

describe('loadConfig', () => {
  it('listens only on this machine by default', () => {
    expect(loadConfig({}, linux)).toMatchObject({ host: '127.0.0.1', port: 8787 });
  });

  it('reads host and port from the environment', () => {
    expect(loadConfig({ HOST: '0.0.0.0', PORT: '3000' }, linux)).toMatchObject({
      host: '0.0.0.0',
      port: 3000,
    });
  });

  it('answers only to the loopback names while listening on loopback', () => {
    expect(loadConfig({}, linux).hostNames).toEqual(['localhost', '127.0.0.1', '[::1]']);
    expect(loadConfig({ HOST: '0.0.0.0' }, linux).hostNames).toBeNull();
  });

  it.each(['abc', '0', '70000', '80.5'])('rejects PORT=%s', (port) => {
    expect(() => loadConfig({ PORT: port }, linux)).toThrow('PORT must be a whole number');
  });

  it('serves the built web app unless SERVE_WEB_APP is false', () => {
    expect(loadConfig({}, linux).serveWebApp).toBe(true);
    expect(loadConfig({ SERVE_WEB_APP: 'false' }, linux).serveWebApp).toBe(false);
    expect(loadConfig({ SERVE_WEB_APP: 'true' }, linux).serveWebApp).toBe(true);
    expect(() => loadConfig({ SERVE_WEB_APP: 'no' }, linux)).toThrow(
      'SERVE_WEB_APP must be true or false',
    );
  });

  it('includes the data folder', () => {
    expect(loadConfig({}, linux).dataDir).toBe('/home/ana/.local/share/finance-tracker');
  });

  it('leaves Pluggy off unless its credentials are set', () => {
    expect(loadConfig({}, linux).pluggy).toBeNull();
    expect(
      loadConfig({ PLUGGY_CLIENT_ID: '', PLUGGY_CLIENT_SECRET: ' ' }, linux).pluggy,
    ).toBeNull();
  });

  it('reads the Pluggy credentials', () => {
    const env = { PLUGGY_CLIENT_ID: ' fake-id ', PLUGGY_CLIENT_SECRET: 'fake-secret' };

    expect(loadConfig(env, linux).pluggy).toEqual({
      clientId: 'fake-id',
      clientSecret: 'fake-secret',
    });
  });

  it('refuses half of the Pluggy credentials, without repeating the other half', () => {
    const run = () => loadConfig({ PLUGGY_CLIENT_ID: 'fake-id' }, linux);

    expect(run).toThrow('PLUGGY_CLIENT_SECRET must be set too');
    expect(run).not.toThrow('fake-id');
    expect(() => loadConfig({ PLUGGY_CLIENT_SECRET: 'fake-secret' }, linux)).toThrow(
      'PLUGGY_CLIENT_ID must be set too',
    );
  });
});

describe('resolveDataDir', () => {
  it('uses the roaming app data folder on Windows', () => {
    expect(resolveDataDir({ APPDATA: 'D:\\Profiles\\ana\\Roaming' }, windows)).toBe(
      'D:\\Profiles\\ana\\Roaming\\finance-tracker',
    );
    expect(resolveDataDir({}, windows)).toBe('C:\\Users\\ana\\AppData\\Roaming\\finance-tracker');
  });

  it('uses Application Support on macOS', () => {
    expect(resolveDataDir({}, mac)).toBe('/Users/ana/Library/Application Support/finance-tracker');
  });

  it('follows the XDG convention on Linux', () => {
    expect(resolveDataDir({ XDG_DATA_HOME: '/data' }, linux)).toBe('/data/finance-tracker');
    expect(resolveDataDir({}, linux)).toBe('/home/ana/.local/share/finance-tracker');
  });

  it('lets FINANCE_TRACKER_DATA_DIR override the default', () => {
    expect(resolveDataDir({ FINANCE_TRACKER_DATA_DIR: '/srv/finance' }, linux)).toBe(
      '/srv/finance',
    );
    expect(resolveDataDir({ FINANCE_TRACKER_DATA_DIR: 'E:\\finance' }, windows)).toBe(
      'E:\\finance',
    );
  });

  it('resolves a relative override from the working directory', () => {
    expect(resolveDataDir({ FINANCE_TRACKER_DATA_DIR: '../../.data' }, linux)).toBe('/repo/.data');
  });

  it('ignores empty variables', () => {
    expect(resolveDataDir({ FINANCE_TRACKER_DATA_DIR: '', XDG_DATA_HOME: '' }, linux)).toBe(
      '/home/ana/.local/share/finance-tracker',
    );
  });
});
