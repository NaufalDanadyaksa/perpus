import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { defineConfig } from 'vitest/config';

const envPath = path.resolve(import.meta.dirname, '.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath, quiet: true });
}

const testDatabaseUrl =
  process.env['DATABASE_URL_TEST'] ??
  'postgresql://perpus:perpus@localhost:5432/perpus_test?schema=public';

export default defineConfig({
  test: {
    environment: 'node',
    pool: 'forks',
    maxWorkers: 1,
    fileParallelism: false,
    setupFiles: ['tests/setup.ts'],
    testTimeout: 20_000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: testDatabaseUrl,
      CRON_ENABLED: 'false',
      BCRYPT_ROUNDS: '10',
    },
  },
});
