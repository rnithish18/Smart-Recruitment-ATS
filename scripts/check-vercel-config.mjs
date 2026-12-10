import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PLACEHOLDER_HOST = 'REPLACE-ME.onrender.com';

export function validateVercelConfig(repoRoot) {
  const vercelPath = path.join(repoRoot, 'vercel.json');
  if (!fs.existsSync(vercelPath)) {
    return { ok: false, reason: 'Missing vercel.json at repository root.' };
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(vercelPath, 'utf8'));
  } catch (err) {
    return {
      ok: false,
      reason: `vercel.json is not valid JSON: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const rewrites = Array.isArray(parsed.rewrites) ? parsed.rewrites : [];
  const rawText = JSON.stringify(rewrites);
  if (rawText.includes(PLACEHOLDER_HOST)) {
    return {
      ok: false,
      reason:
        `vercel.json still contains the placeholder "${PLACEHOLDER_HOST}". ` +
        'Deploy the Render backend first, then replace all occurrences of ' +
        `https://${PLACEHOLDER_HOST} in vercel.json with your real Render service URL before building on Vercel.`,
    };
  }

  const requiredSources = ['/api/:path*', '/sitemap.xml', '/robots.txt', '/healthz'];
  for (const src of requiredSources) {
    const entry = rewrites.find((r) => r && r.source === src);
    if (!entry || typeof entry.destination !== 'string' || !entry.destination.startsWith('https://')) {
      return {
        ok: false,
        reason: `vercel.json rewrite for "${src}" must point to an https:// Render backend destination.`,
      };
    }
  }

  const indexHtmlPath = path.join(repoRoot, 'frontend', 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    const html = fs.readFileSync(indexHtmlPath, 'utf8');
    const inlineScriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    if (inlineScriptMatch) {
      const expectedHash = `'sha256-${crypto.createHash('sha256').update(inlineScriptMatch[1], 'utf8').digest('base64')}'`;
      const headersText = JSON.stringify(parsed.headers ?? []);
      if (!headersText.includes(expectedHash)) {
        return {
          ok: false,
          reason: `vercel.json Content-Security-Policy script-src is missing the inline preloader hash ${expectedHash}.`,
        };
      }
    }
  }

  return { ok: true };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const result = validateVercelConfig(repoRoot);
  if (!result.ok) {
    console.error(`Vercel build aborted: ${result.reason}`);
    process.exit(1);
  }
  console.log('vercel.json backend rewrite destinations and CSP script hash verified.');
}
