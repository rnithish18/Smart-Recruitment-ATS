import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

export function sanitizeRemoteDatabaseUrl(rawInput) {
  let trimmed = String(rawInput ?? '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  if (!trimmed) {
    throw new Error('Database URL is required.');
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Database URL must be a valid PostgreSQL connection string.');
  }

  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    throw new Error('Database URL must use the postgresql:// or postgres:// scheme.');
  }

  if (parsed.searchParams.get('sslmode') !== 'require') {
    throw new Error('Database URL must include sslmode=require.');
  }

  if (parsed.searchParams.get('channel_binding') === 'require') {
    parsed.searchParams.delete('channel_binding');
  }

  return parsed.toString();
}

export function validateDemoPassword(rawPassword) {
  const pwd = String(rawPassword ?? '');
  if (pwd.length < 10) {
    throw new Error('DEMO_PASSWORD must be at least 10 characters.');
  }
  const lower = pwd.toLowerCase();
  if (lower.includes('replace-with') || lower.includes('change_me')) {
    throw new Error('DEMO_PASSWORD must not be a placeholder value.');
  }
  return pwd;
}

export function buildRemoteSeedEnv(baseEnv, sanitizedDbUrl, demoPassword) {
  return {
    ...baseEnv,
    NODE_ENV: 'production',
    UPLOAD_DRIVER: 'database',
    DATABASE_URL: sanitizedDbUrl,
    DEMO_PASSWORD: demoPassword,
  };
}

function readHiddenLine(promptLabel) {
  return new Promise((resolve, reject) => {
    process.stdout.write(promptLabel);

    if (!process.stdin.isTTY) {
      let buf = '';
      process.stdin.setEncoding('utf8');
      const onData = (chunk) => {
        buf += chunk;
        const nlIdx = buf.search(/\r?\n/);
        if (nlIdx >= 0) {
          cleanup();
          resolve(buf.slice(0, nlIdx));
        }
      };
      const onEnd = () => {
        cleanup();
        resolve(buf);
      };
      const onErr = (err) => {
        cleanup();
        reject(err);
      };
      const cleanup = () => {
        process.stdin.off('data', onData);
        process.stdin.off('end', onEnd);
        process.stdin.off('error', onErr);
      };
      process.stdin.on('data', onData);
      process.stdin.on('end', onEnd);
      process.stdin.on('error', onErr);
      process.stdin.resume();
      return;
    }

    const wasRaw = Boolean(process.stdin.isRaw);
    process.stdin.setRawMode(true);
    process.stdin.resume();

    let value = '';
    const onData = (buf) => {
      const str = buf.toString('utf8');
      for (const ch of str) {
        if (ch === '\r' || ch === '\n') {
          cleanup();
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          cleanup();
          process.stdout.write('\n');
          reject(new Error('Aborted by user.'));
          return;
        }
        if (ch === '\u007f' || ch === '\b') {
          if (value.length > 0) {
            value = value.slice(0, -1);
          }
          continue;
        }
        value += ch;
      }
    };
    const cleanup = () => {
      process.stdin.off('data', onData);
      process.stdin.setRawMode(wasRaw);
      process.stdin.pause();
    };
    process.stdin.on('data', onData);
  });
}

async function run() {
  const rawDbUrl = await readHiddenLine('Remote DATABASE_URL (hidden, requires sslmode=require): ');
  const sanitizedDbUrl = sanitizeRemoteDatabaseUrl(rawDbUrl);

  const rawDemoPassword = await readHiddenLine('DEMO_PASSWORD (hidden, min 10 chars): ');
  const demoPassword = validateDemoPassword(rawDemoPassword);

  const childEnv = buildRemoteSeedEnv(process.env, sanitizedDbUrl, demoPassword);
  const tsxCli = path.join(repoRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const seedScript = path.join(repoRoot, 'database', 'seed', 'seed.ts');

  const res = spawnSync(process.execPath, [tsxCli, seedScript, '--prod'], {
    cwd: repoRoot,
    env: childEnv,
    stdio: 'inherit',
  });

  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  run().catch((err) => {
    console.error(err instanceof Error ? err.message : 'Remote seed failed.');
    process.exit(1);
  });
}
