import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

export default async function globalSetup() {
  const rootDir = process.cwd();
  const envPath = path.resolve(rootDir, '.env');
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }

  const testDbUrl = process.env.TEST_DATABASE_URL;
  if (!testDbUrl) {
    throw new Error('TEST_DATABASE_URL must be set so E2E tests remain isolated from ats_dev');
  }

  const childEnv = {
    ...process.env,
    DATABASE_URL: testDbUrl,
  };

  execSync(
    'node ./node_modules/prisma/build/index.js migrate reset --force --skip-seed --skip-generate --schema=database/schema.prisma',
    {
      cwd: rootDir,
      env: childEnv,
      stdio: 'inherit',
    },
  );

  execSync('node ./node_modules/tsx/dist/cli.mjs database/seed/seed.ts', {
    cwd: rootDir,
    env: childEnv,
    stdio: 'inherit',
  });
}
