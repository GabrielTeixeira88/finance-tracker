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

  it.each(['abc', '0', '70000', '80.5'])('rejects PORT=%s', (port) => {
    expect(() => loadConfig({ PORT: port }, linux)).toThrow('PORT must be a whole number');
  });

  it('includes the data folder', () => {
    expect(loadConfig({}, linux).dataDir).toBe('/home/ana/.local/share/finance-tracker');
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
