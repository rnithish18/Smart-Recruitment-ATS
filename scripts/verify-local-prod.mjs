import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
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

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

function listenServer(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind server port'));
        return;
      }
      resolve(addr.port);
    });
  });
}

function getVercelSecurityHeaders(vercelConfig) {
  const allHeaders = new Map();
  const rootRule = (vercelConfig.headers || []).find((h) => h.source === '/(.*)');
  for (const h of rootRule?.headers || []) {
    allHeaders.set(h.key, h.value);
  }
  return allHeaders;
}

function proxyRequest(req, res, targetPort, extraForwardHeader, extraResponseHeaders) {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks);
    const headers = { ...req.headers };
    const existingXff = typeof headers['x-forwarded-for'] === 'string' ? headers['x-forwarded-for'] : '';
    const clientAddr = req.socket.remoteAddress?.replace(/^::ffff:/, '') || '127.0.0.1';
    headers['x-forwarded-for'] = existingXff ? `${existingXff}, ${clientAddr}` : clientAddr;
    headers['x-forwarded-proto'] = 'https';
    if (extraForwardHeader) {
      headers['x-forwarded-host'] = extraForwardHeader;
    }

    const upstream = http.request(
      {
        hostname: '127.0.0.1',
        port: targetPort,
        path: req.url,
        method: req.method,
        headers,
      },
      (upRes) => {
        const outHeaders = { ...upRes.headers };
        if (extraResponseHeaders) {
          for (const [k, v] of extraResponseHeaders.entries()) {
            if (!outHeaders[k.toLowerCase()]) {
              outHeaders[k.toLowerCase()] = v;
            }
          }
        }
        res.writeHead(upRes.statusCode || 502, outHeaders);
        upRes.pipe(res);
      },
    );
    upstream.on('error', (err) => {
      res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { code: 'BAD_GATEWAY', message: err.message } }));
    });
    if (body.length > 0) upstream.write(body);
    upstream.end();
  });
}

function runNodeScript(args, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: repoRoot,
      env: { ...process.env, ...extraEnv },
      stdio: 'inherit',
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`node ${args.join(' ')} exited with code ${code}`));
    });
  });
}

let shuttingDown = false;

async function waitForHealth(port, backendProc) {
  const deadline = Date.now() + 45_000;
  let exited = false;
  backendProc.once('exit', (code) => {
    exited = true;
    if (!shuttingDown) {
      console.error(`Backend process exited unexpectedly with code ${code}`);
    }
  });
  while (Date.now() < deadline && !exited) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/healthz`);
      if (res.ok) return;
    } catch {
      // keep polling
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Backend failed to pass /healthz within 45s');
}

async function main() {
  const dotEnv = loadEnvFile(path.join(repoRoot, '.env'));
  const dbUrl = process.env.TEST_DATABASE_URL || dotEnv.TEST_DATABASE_URL;
  if (!dbUrl) {
    throw new Error('TEST_DATABASE_URL must be set in .env or environment for local production proxy check');
  }

  const demoPassword = process.env.DEMO_PASSWORD || dotEnv.SEED_PASSWORD || 'DemoPass!2026';
  const sessionSecret = crypto.randomBytes(48).toString('base64url');
  const vercelConfig = JSON.parse(fs.readFileSync(path.join(repoRoot, 'vercel.json'), 'utf8'));
  const securityHeaders = getVercelSecurityHeaders(vercelConfig);
  const distDir = path.join(repoRoot, 'frontend', 'dist');

  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error('frontend/dist/index.html missing. Run npm run build first.');
  }
  if (!fs.existsSync(path.join(repoRoot, 'backend', 'dist', 'server.js'))) {
    throw new Error('backend/dist/server.js missing. Run npm run build first.');
  }

  // Reserve API port and start Hop 2 (Render proxy) + Hop 1 (Vercel proxy)
  const apiPortProbe = http.createServer();
  const apiPort = await listenServer(apiPortProbe);
  await new Promise((r) => apiPortProbe.close(r));

  const renderProxy = http.createServer((req, res) => {
    proxyRequest(req, res, apiPort);
  });
  const renderProxyPort = await listenServer(renderProxy);

  const vercelProxy = http.createServer((req, res) => {
    const reqPath = (req.url || '/').split('?')[0];
    if (
      reqPath.startsWith('/api/') ||
      reqPath === '/api' ||
      reqPath === '/sitemap.xml' ||
      reqPath === '/robots.txt' ||
      reqPath === '/healthz'
    ) {
      proxyRequest(req, res, renderProxyPort, vercelProxyPort.toString(), securityHeaders);
      return;
    }

    const candidateRel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
    let filePath = path.resolve(distDir, candidateRel);
    if (!filePath.startsWith(distDir + path.sep) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, 'index.html');
    }

    const ext = path.extname(filePath).toLowerCase();
    const outHeaders = {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    };
    for (const [k, v] of securityHeaders.entries()) {
      outHeaders[k] = v;
    }
    if (reqPath.startsWith('/assets/')) {
      outHeaders['Cache-Control'] = 'public, max-age=31536000, immutable';
    } else if (filePath.endsWith('index.html')) {
      outHeaders['Cache-Control'] = 'no-cache, no-store, must-revalidate';
    }
    res.writeHead(200, outHeaders);
    fs.createReadStream(filePath).pipe(res);
  });
  const vercelProxyPort = await listenServer(vercelProxy);
  const publicUrl = `http://127.0.0.1:${vercelProxyPort}`;

  // Migrate and production-seed the isolated test database with UPLOAD_DRIVER=database
  const prismaCli = path.join(repoRoot, 'node_modules', 'prisma', 'build', 'index.js');
  const tsxCli = path.join(repoRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  await runNodeScript([prismaCli, 'migrate', 'deploy', '--schema=database/schema.prisma'], {
    DATABASE_URL: dbUrl,
  });
  await runNodeScript([tsxCli, 'database/seed/seed.ts', '--prod'], {
    NODE_ENV: 'production',
    DATABASE_URL: dbUrl,
    DEMO_PASSWORD: demoPassword,
    UPLOAD_DRIVER: 'database',
  });

  const backendProc = spawn(process.execPath, ['backend/dist/server.js'], {
    cwd: repoRoot,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(apiPort),
      DATABASE_URL: dbUrl,
      SESSION_SECRET: sessionSecret,
      PUBLIC_URL: publicUrl,
      ALLOWED_ORIGINS: publicUrl,
      TRUST_PROXY: '2',
      UPLOAD_DRIVER: 'database',
      MAX_UPLOAD_MB: '4',
      MAIL_MODE: 'simulated',
      DEMO_MODE: 'true',
      AI_PROVIDER: 'none',
    },
    stdio: 'inherit',
  });

  try {
    await waitForHealth(apiPort, backendProc);
    await runNodeScript(['scripts/smoke.mjs', publicUrl], {
      DEMO_PASSWORD: demoPassword,
    });
    console.log(`Local two-hop production proxy verification succeeded at ${publicUrl}`);
  } finally {
    shuttingDown = true;
    backendProc.kill('SIGTERM');
    vercelProxy.closeAllConnections?.();
    renderProxy.closeAllConnections?.();
    await new Promise((r) => vercelProxy.close(r));
    await new Promise((r) => renderProxy.close(r));
  }
}

main().catch((err) => {
  console.error('Local production proxy verification failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
