import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    env: { NODE_ENV: 'test', JWT_ACCESS_SECRET: 'test-only-access-secret' },
    // One in-memory replica set for the whole run (real transactions, no mocks)
    globalSetup: ['./tests/helpers/globalSetup.js'],
    // Per test file: connect mongoose, wipe data after each test
    setupFiles: ['./tests/helpers/setupDb.js'],
    // Test files share one database, so run them one after another
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 120000,
  },
});
