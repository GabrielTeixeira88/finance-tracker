import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Locally each test takes milliseconds, but on the Windows CI runner, with several files
    // starting at once, the first test of a file has taken up to 8 seconds. The default of 5
    // would fail them for being slow, not wrong.
    testTimeout: 30_000,
  },
});
