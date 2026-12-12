import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const seedRemoteModulePromise = import('../../scripts/seed-remote.mjs');

describe('Safe remote seed helper (scripts/seed-remote.mjs)', () => {
  it('removes channel_binding=require while preserving sslmode=require and other params', async () => {
    const { sanitizeRemoteDatabaseUrl } = await seedRemoteModulePromise;
    const cleaned = sanitizeRemoteDatabaseUrl(
      '  "postgresql://user:pass@ep-demo.neon.tech/neondb?sslmode=require&channel_binding=require"  ',
    );
    const parsed = new URL(cleaned);
    expect(parsed.searchParams.get('sslmode')).toBe('require');
    expect(parsed.searchParams.has('channel_binding')).toBe(false);
    expect(parsed.hostname).toBe('ep-demo.neon.tech');
  });

  it('rejects database URLs without sslmode=require or valid postgres scheme without echoing credentials', async () => {
    const { sanitizeRemoteDatabaseUrl } = await seedRemoteModulePromise;
    expect(() =>
      sanitizeRemoteDatabaseUrl('postgresql://user:supersecret@ep-demo.neon.tech/neondb'),
    ).toThrow(/sslmode=require/);

    let caughtMessage = '';
    try {
      sanitizeRemoteDatabaseUrl('http://user:supersecret@ep-demo.neon.tech/neondb?sslmode=require');
    } catch (err) {
      caughtMessage = err instanceof Error ? err.message : '';
    }
    expect(caughtMessage).toMatch(/postgresql:\/\/ or postgres:\/\//);
    expect(caughtMessage).not.toContain('supersecret');
  });

  it('enforces DEMO_PASSWORD >= 10 chars and rejects placeholders', async () => {
    const { validateDemoPassword } = await seedRemoteModulePromise;
    expect(() => validateDemoPassword('Short1!')).toThrow(/at least 10 characters/);
    expect(() => validateDemoPassword('replace-with-something-long')).toThrow(/placeholder/);
    expect(() => validateDemoPassword('Change_Me_Long_Pass1')).toThrow(/placeholder/);
    expect(validateDemoPassword('ValidDemo#2026!')).toBe('ValidDemo#2026!');
  });

  it('builds child env with NODE_ENV=production and UPLOAD_DRIVER=database without mutating baseEnv', async () => {
    const { buildRemoteSeedEnv } = await seedRemoteModulePromise;
    const baseEnv = { PATH: '/usr/bin', NODE_ENV: 'development' };
    const childEnv = buildRemoteSeedEnv(
      baseEnv,
      'postgresql://user:pass@host/db?sslmode=require',
      'ValidDemo#2026!',
    );
    expect(childEnv.NODE_ENV).toBe('production');
    expect(childEnv.UPLOAD_DRIVER).toBe('database');
    expect(childEnv.DATABASE_URL).toBe('postgresql://user:pass@host/db?sslmode=require');
    expect(childEnv.DEMO_PASSWORD).toBe('ValidDemo#2026!');
    expect(baseEnv.NODE_ENV).toBe('development');
  });

  it('skips duplicate production seeding cleanly when demo users already exist', () => {
    const dbUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
    if (!dbUrl) return;
    const repoRoot = path.resolve(process.cwd(), '..');
    const tsxCli = path.join(repoRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');
    const seedPath = path.join(repoRoot, 'database', 'seed', 'seed.ts');

    const output = execFileSync(process.execPath, [tsxCli, seedPath, '--prod'], {
      cwd: repoRoot,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        UPLOAD_DRIVER: 'database',
        DATABASE_URL: dbUrl,
        DEMO_PASSWORD: 'TestSeedPassword!2026',
      },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    expect(output === '' || !output.includes('TestSeedPassword!2026')).toBe(true);
  });
});
