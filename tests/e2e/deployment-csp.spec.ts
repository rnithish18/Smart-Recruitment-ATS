import { execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'DemoPass!2026';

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

function startVercelMimicServer(repoRoot: string, apiPort: number): Promise<{ server: http.Server; baseUrl: string }> {
  const vercelConfig = JSON.parse(fs.readFileSync(path.join(repoRoot, 'vercel.json'), 'utf8')) as {
    headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
  };
  const rootHeaders = vercelConfig.headers?.find((h) => h.source === '/(.*)')?.headers ?? [];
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
            res.writeHead(upRes.statusCode ?? 502, upRes.headers);
            upRes.pipe(res);
          },
        );
        upstream.on('error', () => {
          res.writeHead(502);
          res.end('Bad gateway');
        });
        if (body.length > 0) upstream.write(body);
        upstream.end();
      });
      return;
    }

    const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
    let filePath = path.resolve(distDir, rel);
    if (!filePath.startsWith(distDir + path.sep) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, 'index.html');
    }

    const ext = path.extname(filePath).toLowerCase();
    const outHeaders: Record<string, string> = {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    };
    for (const h of rootHeaders) {
      if (h.key.toLowerCase() !== 'strict-transport-security') {
        outHeaders[h.key] = h.value;
      }
    }
    res.writeHead(200, outHeaders);
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind local CSP test server'));
        return;
      }
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test.describe('Deployment CSP, Wake-Up Notice & Demo Protection E2E', () => {
  test('shows waking-up banner after 3s delay, hides on recovery, and shows demo banner + 4 MB limit', async ({
    page,
  }) => {
    let serverAwake = false;
    await page.route('**/healthz', async (route) => {
      if (!serverAwake) {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ status: 'error' }),
        });
        return;
      }
      await route.continue();
    });

    await page.route('**/api/public/config', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ maxUploadMb: 4, demoMode: true, aiProvider: 'none' }),
      });
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const wakingBanner = page.getByRole('status').filter({
      hasText: 'Waking up the server, this can take up to a minute',
    });
    await expect(wakingBanner).toBeVisible({ timeout: 10000 });
    await expect(wakingBanner).toHaveAttribute('aria-live', 'polite');

    // Mark server awake and trigger recovery; waking-up banner hides and demo banner appears
    serverAwake = true;
    await wakingBanner.getByRole('button', { name: 'Retry' }).click();
    await expect(wakingBanner).toBeHidden({ timeout: 10000 });
    await expect(
      page.getByText('Demo environment. Use synthetic data only. Do not upload real documents.'),
    ).toBeVisible();

    // Register page shows synthetic-data note
    await page.goto('/register');
    await expect(
      page.getByText(
        'Demo environment: register using synthetic details only. Do not enter real personal information or upload real documents.',
      ),
    ).toBeVisible();
  });

  test('shows retry state without crashing when API fails during wake-up', async ({ page }) => {
    let failPublicJobs = true;
    await page.route('**/api/public/jobs*', async (route) => {
      if (failPublicJobs) {
        await route.fulfill({ status: 503, body: 'Service Unavailable' });
        return;
      }
      await route.continue();
    });

    await page.goto('/jobs');
    await expect(page.getByRole('alert')).toBeVisible();
    failPublicJobs = false;
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page.getByRole('heading', { name: /open jobs/i })).toBeVisible();
  });

  test('runs built production bundle under strict vercel.json CSP with preloader, fonts, charts, avatar, and PDF preview', async ({
    page,
  }) => {
    const repoRoot = process.cwd();
    const distIndex = path.join(repoRoot, 'frontend', 'dist', 'index.html');
    if (!fs.existsSync(distIndex)) {
      execSync('npm run build --workspace=shared && npm run build --workspace=frontend', {
        cwd: repoRoot,
        stdio: 'inherit',
      });
    }

    const { server, baseUrl } = await startVercelMimicServer(repoRoot, 3002);
    const cspViolations: string[] = [];

    try {
      await page.addInitScript(() => {
        window.addEventListener('securitypolicyviolation', (ev) => {
          (window as unknown as { __atsCspViolations?: string[] }).__atsCspViolations ??= [];
          (window as unknown as { __atsCspViolations: string[] }).__atsCspViolations.push(
            `${ev.violatedDirective}: ${ev.blockedURI}`,
          );
        });
      });

      await page.setViewportSize({ width: 1440, height: 900 });
      // Mock public config with 4 MB & demo mode
      await page.route('**/api/public/config', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ maxUploadMb: 4, demoMode: true, aiProvider: 'none' }),
        });
      });

      await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: /open positions/i })).toBeVisible({
        timeout: 15000,
      });
      await expect(page.locator('#ats-preloader')).toBeHidden({ timeout: 10000 });
      await expect(
        page.getByText('Demo environment. Use synthetic data only. Do not upload real documents.'),
      ).toBeVisible();

      const loadedFonts = await page.evaluate(async () => {
        await document.fonts.ready;
        return document.fonts.size;
      });
      expect(loadedFonts).toBeGreaterThan(0);

      // Sign in as Candidate 1 and test profile 4 MB UI hint, photo avatar, and inline PDF preview
      await page.goto(`${baseUrl}/login`);
      await page.getByLabel('Email address').fill('candidate1@example.com');
      await page.getByLabel('Password').fill(SEED_PASSWORD);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await page.waitForURL('**/candidate');

      await page.goto(`${baseUrl}/candidate/profile`);
      await expect(page.getByText('PDF or DOCX up to 4 MB')).toBeVisible();

      // Upload a valid PNG avatar so <img> renders /api/me/photo under CSP img-src 'self'
      const validPng = await sharp({
        create: {
          width: 16,
          height: 16,
          channels: 3,
          background: { r: 36, g: 87, b: 214 },
        },
      })
        .png()
        .toBuffer();
      const photoInput = page.locator('input[type="file"][accept*="image/png"]');
      await photoInput.setInputFiles({
        name: 'csp-avatar.png',
        mimeType: 'image/png',
        buffer: validPng,
      });
      await expect(page.locator('#profile-photo img[src*="/api/me/photo"]')).toBeVisible({
        timeout: 10000,
      });

      // Open inline PDF preview iframe under CSP frame-src 'self'
      const previewBtn = page.getByRole('button', { name: 'Preview PDF' }).first();
      await previewBtn.click();
      await expect(page.locator('iframe[src*="/file?inline=1"]')).toBeVisible();
      await page.keyboard.press('Escape');

      // Remove uploaded photo to keep state tidy
      await page.getByRole('button', { name: 'Remove photo' }).click();

      // Sign out and check HR Analytics charts under CSP
      await page.locator('button[aria-label="Sign out"]:visible').first().click();
      await page.waitForURL('**/login');
      await page.getByLabel('Email address').fill('hr1@tidewell.example.com');
      await page.getByLabel('Password').fill(SEED_PASSWORD);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await page.waitForURL('**/hr');
      await page.goto(`${baseUrl}/hr/analytics`);
      await expect(page.locator('.recharts-responsive-container').first()).toBeVisible({
        timeout: 10000,
      });

      const recorded = await page.evaluate(
        () => (window as unknown as { __atsCspViolations?: string[] }).__atsCspViolations ?? [],
      );
      cspViolations.push(...recorded);
      expect(cspViolations).toEqual([]);
    } finally {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  test('hides demo banners when DEMO_MODE=false and renders /privacy + consent validation on /register', async ({
    page,
  }) => {
    await page.route('**/api/public/config', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          maxUploadMb: 4,
          demoMode: false,
          aiProvider: 'none',
          mailMode: 'smtp',
          dataRetentionDays: 180,
          privacyContactEmail: 'privacy@example.com',
        }),
      });
    });

    await page.goto('/privacy');
    await expect(page.getByRole('heading', { name: 'Privacy notice and data handling' })).toBeVisible();
    await expect(page.getByText('180 days')).toBeVisible();
    await expect(page.getByText('privacy@example.com', { exact: true })).toBeVisible();
    await expect(
      page.getByText('Demo environment. Use synthetic data only. Do not upload real documents.'),
    ).toBeHidden();

    await page.goto('/register');
    await expect(
      page.getByText(
        'Demo environment: register using synthetic details only. Do not enter real personal information or upload real documents.',
      ),
    ).toBeHidden();

    await page.getByLabel('Full name').fill('Non Demo User');
    await page.getByLabel('Email address').fill('non-demo@example.com');
    await page.getByLabel('Password').fill('ValidPassword123!');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('Accept the privacy notice to create an account')).toBeVisible();
  });
});
