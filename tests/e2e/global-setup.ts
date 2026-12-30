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

  // Flush any pre-reset Prisma/pg connection and warm up Vite once before tests start
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const hz = await fetch('http://localhost:3002/healthz');
      if (hz.ok) break;
    } catch {
      // ignore transient reconnect during reset
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  await Promise.all([
    fetch('http://localhost:5174/').catch(() => undefined),
    fetch('http://localhost:5174/src/main.tsx').catch(() => undefined),
    fetch('http://localhost:5174/src/App.tsx').catch(() => undefined),
    fetch('http://localhost:5174/src/pages/LoginPage.tsx').catch(() => undefined),
    fetch('http://localhost:5174/src/pages/CandidateCareerPage.tsx').catch(() => undefined),
    fetch('http://localhost:5174/src/pages/AdminCompanyPage.tsx').catch(() => undefined),
    fetch('http://localhost:5174/api/public/jobs?pageSize=2').catch(() => undefined),
  ]);
}
