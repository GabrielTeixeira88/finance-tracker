import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.ts';

describe('loadConfig', () => {
  it('listens only on this machine by default', () => {
    expect(loadConfig({})).toEqual({ host: '127.0.0.1', port: 8787 });
  });

  it('reads host and port from the environment', () => {
    expect(loadConfig({ HOST: '0.0.0.0', PORT: '3000' })).toEqual({ host: '0.0.0.0', port: 3000 });
  });

  it.each(['abc', '0', '70000', '80.5'])('rejects PORT=%s', (port) => {
    expect(() => loadConfig({ PORT: port })).toThrow('PORT must be a whole number');
  });
});
