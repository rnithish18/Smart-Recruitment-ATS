import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sanitizeRemoteDatabaseUrl } from './seed-remote.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function readHiddenLine(promptLabel) {
  return new Promise((resolve, reject) => {
    process.stdout.write(promptLabel);

    if (!process.stdin.isTTY) {
      let buf = '';
      process.stdin.setEncoding('utf8');
      process.stdin.on('data', (chunk) => {
        buf += chunk;
      });
      process.stdin.on('end', () => {
        process.stdout.write('\n');
        const firstLine = buf.split(/\r?\n/)[0] ?? '';
        resolve(firstLine);
      });
      process.stdin.on('error', reject);
      return;
    }

    const stdin = process.stdin;
    const wasRaw = Boolean(stdin.isRaw);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    let value = '';
    const onData = (char) => {
      for (const ch of char) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(wasRaw);
          stdin.pause();
          stdin.removeListener('data', onData);
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          stdin.setRawMode(wasRaw);
          stdin.pause();
          stdin.removeListener('data', onData);
          process.stdout.write('\n');
          reject(new Error('Aborted by user.'));
          return;
        }
        if (ch === '\u007f' || ch === '\b') {
          value = value.slice(0, -1);
        } else {
          value += ch;
        }
      }
    };

    stdin.on('data', onData);
  });
}

function buildTimestampLabel(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}-${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

async function main() {
  const rawDbUrl = await readHiddenLine('PostgreSQL connection string (sslmode=require, hidden): ');
  const sanitizedDbUrl = sanitizeRemoteDatabaseUrl(rawDbUrl);

  const backupsDir = path.join(repoRoot, 'backups');
  fs.mkdirSync(backupsDir, { recursive: true });

  const outFile = path.join(backupsDir, `ats-backup-${buildTimestampLabel()}.sql`);
  console.log(`Running pg_dump to ${path.relative(repoRoot, outFile)} ...`);

  const result = spawnSync(
    'pg_dump',
    ['--no-owner', '--no-acl', '--clean', '--if-exists', `--file=${outFile}`, sanitizedDbUrl],
    {
      cwd: repoRoot,
      stdio: ['ignore', 'inherit', 'inherit'],
    },
  );

  if (result.error) {
    throw new Error(
      `Failed to run pg_dump (${result.error.message}). Install PostgreSQL client tools and ensure pg_dump is in PATH.`,
    );
  }
  if ((result.status ?? 1) !== 0) {
    if (fs.existsSync(outFile)) fs.unlinkSync(outFile);
    process.exit(result.status ?? 1);
  }

  const sizeKb = (fs.statSync(outFile).size / 1024).toFixed(1);
  console.log(`Backup written: ${path.relative(repoRoot, outFile)} (${sizeKb} KB).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
