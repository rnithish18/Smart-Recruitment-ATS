import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function loadEnvFile(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) return vars;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

function readRenderCommands() {
  const renderYaml = fs.readFileSync(path.join(repoRoot, 'render.yaml'), 'utf8');
  const buildMatch = renderYaml.match(/^\s*buildCommand:\s*(.+)$/m);
  const startMatch = renderYaml.match(/^\s*startCommand:\s*(.+)$/m);
  if (!buildMatch || !startMatch) {
    throw new Error('Could not find buildCommand and startCommand in render.yaml');
  }
  return {
    buildCommand: buildMatch[1].trim(),
    startCommand: startMatch[1].trim(),
  };
}

function reservePort() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close(() => reject(new Error('Failed to reserve ephemeral port')));
        return;
      }
      const port = addr.port;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

function runShellSync(command, cwd, env) {
  const res = spawnSync(command, {
    cwd,
    env,
    shell: true,
    stdio: 'inherit',
  });
  if (res.status !== 0) {
    throw new Error(`Command failed (${res.status}): ${command}`);
  }
}

function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32' && child.pid) {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
}

async function waitForHealthz(port, childProc) {
  const deadline = Date.now() + 45_000;
  let exited = false;
  childProc.once('exit', (code) => {
    exited = true;
    console.error(`Render start process exited with code ${code}`);
  });
  while (Date.now() < deadline && !exited) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/healthz`);
      if (res.ok) {
        const body = await res.json();
        if (body?.status === 'ok' && body?.database === 'connected') {
          return body;
        }
      }
    } catch {
      // Server still booting or running migrations
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error('Render startCommand did not pass /healthz within 45s');
}

async function main() {
  const dotEnv = loadEnvFile(path.join(repoRoot, '.env'));
  const dbUrl = process.env.TEST_DATABASE_URL || dotEnv.TEST_DATABASE_URL;
  if (!dbUrl) {
    throw new Error('TEST_DATABASE_URL must be set in .env or environment to verify Render build & start');
  }

  const { buildCommand, startCommand } = readRenderCommands();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ats-render-verify-'));
  let serverProc = null;

  try {
    console.log(`Cloning HEAD into ${tmpDir}...`);
    runShellSync(`git clone --depth 1 . "${tmpDir}"`, repoRoot, process.env);

    const buildEnv = { ...process.env, NODE_ENV: 'production' };
    console.log(`Running Render buildCommand with NODE_ENV=production:\n  ${buildCommand}`);
    runShellSync(buildCommand, tmpDir, buildEnv);

    const port = await reservePort();
    const startEnv = {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      DATABASE_URL: dbUrl,
      SESSION_SECRET: crypto.randomBytes(48).toString('base64url'),
      PUBLIC_URL: `http://127.0.0.1:${port}`,
      ALLOWED_ORIGINS: `http://127.0.0.1:${port}`,
      TRUST_PROXY: '2',
      UPLOAD_DRIVER: 'database',
      MAX_UPLOAD_MB: '4',
      MAIL_MODE: 'simulated',
      DEMO_MODE: 'true',
      AI_PROVIDER: 'none',
    };

    console.log(`Running Render startCommand with NODE_ENV=production on port ${port}:\n  ${startCommand}`);
    serverProc = spawn(startCommand, {
      cwd: tmpDir,
      env: startEnv,
      shell: true,
      stdio: 'inherit',
    });

    const health = await waitForHealthz(port, serverProc);
    console.log('PASS /healthz:', JSON.stringify(health));
  } finally {
    killTree(serverProc);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
