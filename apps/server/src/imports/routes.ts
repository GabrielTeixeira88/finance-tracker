import type { DatabaseSync } from 'node:sqlite';
import { importFileInput, MAX_IMPORT_FILE_BYTES } from '@finance-tracker/core';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { AppError, parseBody } from '../errors.ts';
import { previewImport } from './repository.ts';

// A file's text grows when sent as JSON: an accented letter takes two bytes. The schema then
// checks the text itself against the 2 MB limit.
const fileBodyLimit = bodyLimit({
  maxSize: 4 * MAX_IMPORT_FILE_BYTES,
  onError: () => {
    throw new AppError(413, 'file_too_large', 'The file is larger than 2 MB');
  },
});

export function importRoutes(db: DatabaseSync) {
  return new Hono().post('/preview', fileBodyLimit, async (c) => {
    const input = await parseBody(c, importFileInput);
    return c.json(previewImport(db, input));
  });
}
