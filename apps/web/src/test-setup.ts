import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { changeLanguage, DEFAULT_LANGUAGE, initI18n } from './i18n/index.ts';

await initI18n(DEFAULT_LANGUAGE);

afterEach(async () => {
  cleanup();
  await changeLanguage(DEFAULT_LANGUAGE);
  localStorage.clear();
});
