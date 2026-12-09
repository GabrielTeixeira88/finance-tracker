import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** `import … from '…'` and `export … from '…'`, but not `import type`, which leaves no code. */
const RUNTIME_IMPORT = /^(?:import|export)(?!\s+type\b)[^;]*?\bfrom\s+'([^']+)'/gms;

/** Node's own globals, which browsers lack. */
const NODE_GLOBALS = /\b(?:Buffer|process)\.|\b__dirname\b|\brequire\(|import\.meta\.dirname/;

/**
 * The files of this package that `entry` loads when it runs, following relative imports, and
 * the other modules they load.
 */
function loadedBy(entry: string) {
  const files = new Set<string>();
  const modules = new Set<string>();
  const visit = (file: string) => {
    if (files.has(file)) return;
    files.add(file);
    for (const [, specifier = ''] of readFileSync(file, 'utf8').matchAll(RUNTIME_IMPORT)) {
      if (specifier.startsWith('.')) visit(join(dirname(file), specifier));
      else modules.add(specifier);
    }
  };
  visit(join(import.meta.dirname, entry));
  return { files: [...files], modules: [...modules] };
}

describe('what the online demo runs in the browser', () => {
  it.each(['api.ts', 'db/migrate.ts'])('%s loads none of Node’s own modules', (entry) => {
    const { modules } = loadedBy(entry);

    expect(
      modules.filter((name) => name.startsWith('node:') || name.includes('node-server')),
    ).toEqual([]);
  });

  it.each(['api.ts', 'db/migrate.ts'])('%s uses none of Node’s own globals', (entry) => {
    const { files } = loadedBy(entry);

    const nodeOnly = files.filter((file) => NODE_GLOBALS.test(readFileSync(file, 'utf8')));

    expect(nodeOnly).toEqual([]);
  });

  it('follows the API into its routes', () => {
    const { files, modules } = loadedBy('api.ts');

    expect(files.length).toBeGreaterThan(20);
    expect(modules).toContain('hono');
  });
});
