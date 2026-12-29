import 'dotenv/config';
import { execFileSync } from 'node:child_process';

const testDatabaseUrl = process.env['DATABASE_URL_TEST'];
if (!testDatabaseUrl) {
  console.error('DATABASE_URL_TEST tidak ditemukan di environment (.env)');
  process.exit(1);
}

execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    DATABASE_URL: testDatabaseUrl,
  },
});
