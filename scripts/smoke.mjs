import assert from 'node:assert/strict';

const rawBaseUrl = process.argv[2] || process.env.SMOKE_BASE_URL;
if (!rawBaseUrl) {
  console.error('Usage: npm run smoke -- <base-url>');
  process.exit(1);
}

let baseUrl;
try {
  baseUrl = new URL(rawBaseUrl).origin;
} catch {
  console.error(`Invalid base URL: ${rawBaseUrl}`);
  process.exit(1);
}

const demoPassword = process.env.DEMO_PASSWORD || process.env.SEED_PASSWORD;
if (!demoPassword) {
  console.error('DEMO_PASSWORD must be set in the environment to run smoke tests.');
  process.exit(1);
}

class CookieJar {
  constructor() {
    this.cookies = new Map();
    this.lastSetCookies = [];
  }

  capture(res) {
    const setCookies =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : res.headers.get('set-cookie')
          ? [res.headers.get('set-cookie')]
          : [];
    this.lastSetCookies = setCookies;
    for (const raw of setCookies) {
      const firstPart = raw.split(';')[0];
      const eqIdx = firstPart.indexOf('=');
      if (eqIdx > 0) {
        const name = firstPart.slice(0, eqIdx).trim();
        const value = firstPart.slice(eqIdx + 1).trim();
        this.cookies.set(name, value);
      }
    }
  }

  header() {
    if (this.cookies.size === 0) return '';
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }
}

async function fetchWithJar(jar, urlPath, init = {}) {
  const headers = new Headers(init.headers);
  const cookieHeader = jar?.header();
  if (cookieHeader) {
    headers.set('cookie', cookieHeader);
  }
  const method = (init.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD' && !headers.has('origin')) {
    headers.set('origin', baseUrl);
  }
  const res = await fetch(`${baseUrl}${urlPath}`, { ...init, headers });
  if (jar) {
    jar.capture(res);
  }
  return res;
}

function buildSyntheticPdfBuffer(targetBytes) {
  const header = Buffer.from(
    '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n% ',
    'utf8',
  );
  const footer = Buffer.from('\n%%EOF', 'utf8');
  const padLength = Math.max(0, targetBytes - header.length - footer.length);
  const padding = Buffer.alloc(padLength, 0x41);
  return Buffer.concat([header, padding, footer]);
}

async function loginCandidate(email, password) {
  const jar = new CookieJar();
  const csrfRes = await fetchWithJar(jar, '/api/auth/csrf');
  assert.equal(csrfRes.status, 200, `CSRF fetch failed with ${csrfRes.status}`);
  const csrfBody = await csrfRes.json();
  assert.ok(csrfBody.csrfToken, 'Missing csrfToken in /api/auth/csrf');

  const loginRes = await fetchWithJar(jar, '/api/auth/login', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-csrf-token': csrfBody.csrfToken,
    },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(loginRes.status, 200, `Login failed for ${email} with status ${loginRes.status}`);
  const loginBody = await loginRes.json();
  assert.ok(loginBody.csrfToken, 'Missing rotated csrfToken after login');

  const sidCookie = jar.lastSetCookies.find((c) => c.startsWith('ats.sid='));
  assert.ok(sidCookie, 'Session cookie ats.sid was not set on login');
  const lower = sidCookie.toLowerCase();
  assert.ok(lower.includes('httponly'), 'Session cookie must include HttpOnly');
  assert.ok(lower.includes('samesite=lax'), 'Session cookie must include SameSite=Lax');
  assert.ok(lower.includes('secure'), 'Session cookie must include Secure');

  return { jar, csrfToken: loginBody.csrfToken };
}

async function run() {
  console.log(`Running ATS deployment smoke test against ${baseUrl}`);

  // 1. Health check through proxy
  const healthRes = await fetch(`${baseUrl}/healthz`);
  assert.equal(healthRes.status, 200, `/healthz returned ${healthRes.status}`);
  const healthText = await healthRes.text();
  const healthJson = JSON.parse(healthText);
  assert.equal(healthJson.status, 'ok');
  assert.equal(healthJson.database, 'connected');
  assert.ok(!/SESSION_SECRET|DATABASE_URL|password/i.test(healthText), 'Health response leaked secret field');
  console.log('PASS /healthz');

  // 2. Home page & security headers
  const homeRes = await fetch(`${baseUrl}/`);
  assert.equal(homeRes.status, 200, `/ returned ${homeRes.status}`);
  const homeHtml = await homeRes.text();
  assert.ok(homeHtml.includes('id="root"'), 'Home page HTML missing #root');
  const csp = homeRes.headers.get('content-security-policy') || '';
  assert.ok(csp.includes("connect-src 'self'"), `CSP missing connect-src 'self': ${csp}`);
  assert.equal(homeRes.headers.get('x-content-type-options'), 'nosniff');
  const xfo = (homeRes.headers.get('x-frame-options') || '').toUpperCase();
  assert.ok(xfo === 'SAMEORIGIN' || xfo === 'DENY', `Unexpected X-Frame-Options: ${xfo}`);
  assert.equal(homeRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  if (baseUrl.startsWith('https://')) {
    assert.ok(homeRes.headers.get('strict-transport-security'), 'Missing HSTS header on HTTPS response');
  }
  console.log('PASS / and security headers');

  // 3. /jobs SPA route and API jobs list
  const jobsPageRes = await fetch(`${baseUrl}/jobs`);
  assert.equal(jobsPageRes.status, 200, `/jobs returned ${jobsPageRes.status}`);
  const jobsApiRes = await fetch(`${baseUrl}/api/public/jobs`);
  assert.equal(jobsApiRes.status, 200, `/api/public/jobs returned ${jobsApiRes.status}`);
  const jobsApiJson = await jobsApiRes.json();
  assert.ok(Array.isArray(jobsApiJson.data), '/api/public/jobs missing data array');
  console.log('PASS /jobs and /api/public/jobs');

  // 4. /sitemap.xml and /robots.txt from backend
  const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
  assert.equal(sitemapRes.status, 200, `/sitemap.xml returned ${sitemapRes.status}`);
  const sitemapXml = await sitemapRes.text();
  assert.ok(sitemapXml.includes('<urlset'), 'sitemap.xml missing <urlset');
  assert.ok(sitemapXml.includes(baseUrl), `sitemap.xml missing baseUrl ${baseUrl}`);

  const robotsRes = await fetch(`${baseUrl}/robots.txt`);
  assert.equal(robotsRes.status, 200, `/robots.txt returned ${robotsRes.status}`);
  const robotsTxt = await robotsRes.text();
  assert.ok(robotsTxt.includes(`Sitemap: ${baseUrl}/sitemap.xml`), 'robots.txt missing Sitemap URL');
  console.log('PASS /sitemap.xml and /robots.txt');

  // 5. Login & cookie attributes
  const cand1 = await loginCandidate('candidate1@example.com', demoPassword);
  console.log('PASS login & Secure/HttpOnly/SameSite=Lax session cookie');

  // 6. 4 MB resume upload
  const fourMbBytes = 4 * 1024 * 1024;
  const pdfBuffer = buildSyntheticPdfBuffer(fourMbBytes);
  const formData = new FormData();
  formData.append('file', new Blob([pdfBuffer], { type: 'application/pdf' }), 'smoke-test-4mb.pdf');
  formData.append('label', 'Smoke test 4MB');

  const uploadRes = await fetchWithJar(cand1.jar, '/api/me/resumes', {
    method: 'POST',
    headers: { 'x-csrf-token': cand1.csrfToken },
    body: formData,
  });
  assert.equal(uploadRes.status, 201, `4 MB upload failed with ${uploadRes.status}`);
  const uploadJson = await uploadRes.json();
  const resumeId = uploadJson.resume?.id;
  assert.ok(resumeId, 'Upload response missing resume.id');
  console.log('PASS 4 MB resume upload');

  try {
    // 7. Authorized download -> 200
    const authDownloadRes = await fetchWithJar(cand1.jar, `/api/me/resumes/${resumeId}/file`);
    assert.equal(authDownloadRes.status, 200, `Authorized download returned ${authDownloadRes.status}`);
    const downloadedBuf = Buffer.from(await authDownloadRes.arrayBuffer());
    assert.equal(downloadedBuf.length, fourMbBytes, 'Downloaded resume length mismatch');
    assert.equal(authDownloadRes.headers.get('x-content-type-options'), 'nosniff');
    console.log('PASS authorized resume download (200)');

    // 8. Unauthorized downloads -> 401 (logged out) and 404 (other candidate)
    const anonRes = await fetch(`${baseUrl}/api/me/resumes/${resumeId}/file`);
    assert.equal(anonRes.status, 401, `Unauthenticated download returned ${anonRes.status}`);

    const cand2 = await loginCandidate('candidate2@example.com', demoPassword);
    const otherRes = await fetchWithJar(cand2.jar, `/api/me/resumes/${resumeId}/file`);
    assert.equal(otherRes.status, 404, `Cross-candidate download returned ${otherRes.status}`);
    console.log('PASS unauthorized download checks (401 & 404)');
  } finally {
    // 9. Clean up temporary resume
    const delRes = await fetchWithJar(cand1.jar, `/api/me/resumes/${resumeId}`, {
      method: 'DELETE',
      headers: { 'x-csrf-token': cand1.csrfToken },
    });
    assert.equal(delRes.status, 204, `Resume cleanup failed with ${delRes.status}`);
  }

  console.log('All deployment smoke checks passed.');
}

run().catch((err) => {
  console.error('Smoke test failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
