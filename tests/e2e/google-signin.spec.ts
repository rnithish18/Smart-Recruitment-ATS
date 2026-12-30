import { execSync, spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { PrismaClient } from '@prisma/client';
import { expect, test, type Page } from '@playwright/test';
import dotenv from 'dotenv';

const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath) && !process.env.TEST_DATABASE_URL) {
  dotenv.config({ path: envPath });
}

const MIME_TYPES: Record<string, string> = {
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

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address() as net.AddressInfo;
      srv.close((err) => (err ? reject(err) : resolve(addr.port)));
    });
  });
}

function signRs256Jwt(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  privateKey: crypto.KeyObject,
): string {
  const headerB64 = Buffer.from(JSON.stringify(header), 'utf8').toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const input = `${headerB64}.${payloadB64}`;
  const sig = crypto.sign('RSA-SHA256', Buffer.from(input, 'ascii'), privateKey);
  return `${input}.${sig.toString('base64url')}`;
}

function startVercelProxyServer(
  repoRoot: string,
  apiPort: number,
  listenPort: number,
): Promise<{ server: http.Server; baseUrl: string }> {
  const distDir = path.join(repoRoot, 'frontend', 'dist');
  const server = http.createServer((req, res) => {
    const reqPath = (req.url || '/').split('?')[0] ?? '/';
    if (
      reqPath.startsWith('/api/') ||
      reqPath === '/api' ||
      reqPath === '/sitemap.xml' ||
      reqPath === '/robots.txt' ||
      reqPath === '/healthz'
    ) {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        const body = Buffer.concat(chunks);
        const headers: Record<string, string | string[] | undefined> = {
          ...req.headers,
          'x-forwarded-for': '127.0.0.1',
          'x-forwarded-proto': 'http',
        };
        const upstream = http.request(
          { hostname: '127.0.0.1', port: apiPort, path: req.url, method: req.method, headers },
          (upRes) => {
            if (res.destroyed || res.writableEnded) {
              upRes.resume();
              return;
            }
            if (!res.headersSent) {
              res.writeHead(upRes.statusCode ?? 502, upRes.headers);
            }
            upRes.pipe(res);
          },
        );
        res.on('close', () => {
          if (!upstream.destroyed) upstream.destroy();
        });
        upstream.on('error', () => {
          if (!res.headersSent && !res.writableEnded) {
            res.writeHead(502);
            res.end('Bad gateway');
          } else if (!res.destroyed) {
            res.destroy();
          }
        });
        if (body.length > 0) upstream.write(body);
        upstream.end();
      });
      return;
    }

    const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
    let filePath = path.resolve(distDir, rel);
    if (
      !filePath.startsWith(distDir + path.sep) ||
      !fs.existsSync(filePath) ||
      fs.statSync(filePath).isDirectory()
    ) {
      filePath = path.join(distDir, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(listenPort, '127.0.0.1', () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${listenPort}` });
    });
  });
}

async function checkA11yAndOverflow(page: Page, label: string) {
  await page.waitForTimeout(100);
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(
    severe,
    `${label} serious/critical axe issues: ${JSON.stringify(severe.map((v) => v.id))}`,
  ).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow, `${label} horizontal overflow`).toBe(false);
}

test.describe('Google Sign-In OIDC Audit E2E (Mock IdP & Hidden State)', () => {
  test('hides Google button when env vars are missing', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('heading', { name: 'Sign in' }).waitFor({ state: 'visible' });
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Continue with Google' })).toHaveCount(0);

    await page.goto('/register');
    await page.getByRole('heading', { name: 'Create candidate account' }).waitFor({ state: 'visible' });
    await expect(page.getByRole('heading', { name: 'Create candidate account' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Continue with Google' })).toHaveCount(0);

    const apiRes = await page.request.get('/api/auth/google');
    expect(apiRes.status()).toBe(404);
  });

  test('completes full PKCE + nonce + RS256 JWKS sign-in through Vercel rewrite and shows EN/HI errors at 390px/1440px', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const repoRoot = process.cwd();
    const distIndex = path.join(repoRoot, 'frontend', 'dist', 'index.html');
    const backendEntry = path.join(repoRoot, 'backend', 'dist', 'server.js');
    if (!fs.existsSync(distIndex) || !fs.existsSync(backendEntry)) {
      execSync('npm run build --workspace=shared && npm run build --workspace=backend && npm run build --workspace=frontend', {
        cwd: repoRoot,
        stdio: 'inherit',
      });
    }

    const suffix = `ge2e-${Date.now()}`;
    const candidateEmail = `google-e2e-${suffix}@example.com`;
    const candidateSub = `mock-sub-${suffix}`;
    const clientId = 'mock-e2e-google-client-id.apps.googleusercontent.com';
    const clientSecret = 'mock-e2e-google-secret';

    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const pubJwk = publicKey.export({ format: 'jwk' }) as crypto.JsonWebKey;
    const keyId = 'mock-e2e-kid-1';

    let nextScenario: 'valid' | 'unverified' | 'wrong_aud' = 'valid';
    const issued = new Map<
      string,
      { challenge: string; nonce: string; redirectUri: string; scenario: 'valid' | 'unverified' | 'wrong_aud'; used: boolean }
    >();

    const idpServer = http.createServer((req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      if (req.method === 'GET' && url.pathname === '/certs') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ keys: [{ ...pubJwk, kid: keyId, use: 'sig', alg: 'RS256' }] }));
        return;
      }
      if (req.method === 'GET' && url.pathname === '/o/oauth2/v2/auth') {
        const state = url.searchParams.get('state') ?? '';
        const nonce = url.searchParams.get('nonce') ?? '';
        const challenge = url.searchParams.get('code_challenge') ?? '';
        const redirectUri = url.searchParams.get('redirect_uri') ?? '';
        const code = `mock-code-${crypto.randomBytes(8).toString('base64url')}`;
        issued.set(code, {
          challenge,
          nonce,
          redirectUri,
          scenario: nextScenario,
          used: false,
        });
        const approveHref = `${redirectUri}?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`;
        const denyHref = `${redirectUri}?error=access_denied&state=${encodeURIComponent(state)}`;
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html>
<html lang="en"><body>
  <h1>Mock Google Sign-In</h1>
  <a href="${approveHref}">Approve Google sign-in</a>
  <a href="${denyHref}">Deny consent</a>
</body></html>`);
        return;
      }
      if (req.method === 'POST' && url.pathname === '/token') {
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          const form = new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
          const code = form.get('code') ?? '';
          const verifier = form.get('code_verifier') ?? '';
          const entry = issued.get(code);
          if (!entry || entry.used) {
            res.writeHead(400, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ error: 'invalid_grant' }));
            return;
          }
          const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
          if (challenge !== entry.challenge) {
            res.writeHead(400, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ error: 'invalid_grant' }));
            return;
          }
          entry.used = true;
          const nowSec = Math.floor(Date.now() / 1000);
          const idToken = signRs256Jwt(
            { alg: 'RS256', typ: 'JWT', kid: keyId },
            {
              iss: 'https://accounts.google.com',
              aud: entry.scenario === 'wrong_aud' ? 'wrong-aud' : clientId,
              iat: nowSec - 10,
              exp: nowSec + 3600,
              nonce: entry.nonce,
              sub: candidateSub,
              email: candidateEmail,
              email_verified: entry.scenario !== 'unverified',
              name: 'Google E2E Candidate',
            },
            privateKey,
          );
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ access_token: 'mock-at', token_type: 'Bearer', id_token: idToken }));
        });
        return;
      }
      res.writeHead(404);
      res.end();
    });

    const prisma = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL } } });
    let proxyServer: http.Server | null = null;
    let apiChild: ChildProcess | null = null;

    try {
      await new Promise<void>((resolve) => idpServer.listen(0, '127.0.0.1', () => resolve()));
      const idpPort = (idpServer.address() as net.AddressInfo).port;
      const apiPort = await getFreePort();
      const proxyPort = await getFreePort();

      const startedProxy = await startVercelProxyServer(repoRoot, apiPort, proxyPort);
      proxyServer = startedProxy.server;
      const baseUrl = startedProxy.baseUrl;

      let childStderr = '';
      apiChild = spawn(process.execPath, [backendEntry], {
        cwd: repoRoot,
        env: {
          ...process.env,
          NODE_ENV: 'test',
          PORT: String(apiPort),
          PUBLIC_URL: baseUrl,
          APP_URL: baseUrl,
          ALLOWED_ORIGINS: baseUrl,
          GOOGLE_CLIENT_ID: clientId,
          GOOGLE_CLIENT_SECRET: clientSecret,
          GOOGLE_CALLBACK_URL: `${baseUrl}/api/auth/google/callback`,
          GOOGLE_TEST_OIDC_BASE_URL: `http://127.0.0.1:${idpPort}`,
        },
        stdio: ['ignore', 'ignore', 'pipe'],
      });
      apiChild.stderr?.on('data', (chunk: Buffer) => {
        if (childStderr.length < 2000) {
          childStderr += chunk.toString('utf8');
        }
      });

      let apiReady = false;
      for (let i = 0; i < 180; i += 1) {
        if (apiChild.exitCode !== null) {
          throw new Error(
            `Isolated Google OAuth backend exited early (${apiChild.exitCode}): ${childStderr}`,
          );
        }
        try {
          const [hz, cfg] = await Promise.all([
            fetch(`${baseUrl}/healthz`),
            fetch(`${baseUrl}/api/public/config`),
          ]);
          if (hz.ok && cfg.ok) {
            const cfgBody = (await cfg.json()) as { googleAuthEnabled?: boolean };
            if (cfgBody.googleAuthEnabled) {
              apiReady = true;
              break;
            }
          }
        } catch {
          // retry until apiChild listens
        }
        await new Promise((r) => setTimeout(r, 250));
      }
      if (!apiReady) {
        throw new Error(
          `Isolated Google OAuth backend failed to become ready within 45s. stderr: ${childStderr}`,
        );
      }

      // 1. Denied consent shows friendly error in EN & HI and passes axe at 390px/1440px
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`${baseUrl}/login`);
      await expect(page.getByRole('link', { name: 'Continue with Google' })).toBeVisible();
      await page.getByRole('link', { name: 'Continue with Google' }).click();
      await page.getByRole('link', { name: 'Deny consent' }).click();
      await expect(page).toHaveURL(/\/login\?oauth_error=google_access_denied/);
      await expect(page.getByText(/Google sign-in was cancelled/i)).toBeVisible();
      await checkA11yAndOverflow(page, 'Google OAuth Denied 1440 Light');

      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole('button', { name: 'Switch to dark theme' }).click();
      await page.getByRole('button', { name: 'हिन्दी', exact: true }).click();
      await expect(page.getByText(/Google साइन इन रद्द कर दिया गया/)).toBeVisible();
      await checkA11yAndOverflow(page, 'Google OAuth Denied 390 Dark HI');

      await page.getByRole('button', { name: 'EN', exact: true }).click();
      await page.getByRole('button', { name: 'Switch to light theme' }).click();
      await page.setViewportSize({ width: 1440, height: 900 });

      // 2. Unverified email & wrong audience show distinct friendly messages
      nextScenario = 'unverified';
      await page.goto(`${baseUrl}/login`);
      await page.getByRole('link', { name: 'Continue with Google' }).click();
      await page.getByRole('link', { name: 'Approve Google sign-in' }).click();
      await expect(page).toHaveURL(/\/login\?oauth_error=google_email_unverified/);
      await expect(page.getByText(/Google account email is not verified/i)).toBeVisible();

      nextScenario = 'wrong_aud';
      await page.getByRole('link', { name: 'Continue with Google' }).click();
      await page.getByRole('link', { name: 'Approve Google sign-in' }).click();
      await expect(page).toHaveURL(/\/login\?oauth_error=google_provider_error/);
      await expect(page.getByText(/checking your identity token/i)).toBeVisible();

      // 3. Valid Google sign-in creates candidate, sets first-party HttpOnly cookie, and lands on /candidate
      nextScenario = 'valid';
      await page.getByRole('link', { name: 'Continue with Google' }).click();
      await page.getByRole('link', { name: 'Approve Google sign-in' }).click();
      await expect(page).toHaveURL(/\/candidate$/);
      await expect(page.getByText(/Welcome back, Google/)).toBeVisible();

      const cookies = await page.context().cookies(baseUrl);
      const sidCookie = cookies.find((c) => c.name === 'ats.sid');
      expect(sidCookie).toBeTruthy();
      expect(sidCookie?.httpOnly).toBe(true);
    } finally {
      if (apiChild && apiChild.exitCode === null && !apiChild.killed) {
        await new Promise<void>((resolve) => {
          const forceTimer = setTimeout(() => {
            try {
              apiChild?.kill('SIGKILL');
            } catch {
              // ignore already exited child
            }
            resolve();
          }, 3_000);
          apiChild!.once('exit', () => {
            clearTimeout(forceTimer);
            resolve();
          });
          apiChild!.kill('SIGTERM');
        });
      }
      if (proxyServer) {
        proxyServer.closeAllConnections?.();
        await new Promise<void>((resolve) => proxyServer!.close(() => resolve()));
      }
      idpServer.closeAllConnections?.();
      await new Promise<void>((resolve) => idpServer.close(() => resolve()));

      await prisma.candidateProfile.deleteMany({
        where: { user: { email: candidateEmail } },
      }).catch(() => {});
      await prisma.user.deleteMany({ where: { email: candidateEmail } }).catch(() => {});
      await prisma.$disconnect();
    }
  });
});
