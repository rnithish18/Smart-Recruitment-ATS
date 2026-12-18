# Deployment Guide (Vercel Frontend + Render Backend)

This guide walks through deploying **Smart Recruitment ATS** using **Vercel** for the static React frontend (`frontend/dist`) and **Render** for the Node.js + Express API (`backend/dist`), connected to a managed **PostgreSQL 17** database.

All browser traffic goes to the **Vercel** origin (`PUBLIC_URL`). Vercel serves the built frontend and proxies `/api/*`, `/sitemap.xml`, `/robots.txt`, and `/healthz` to the **Render** backend via `vercel.json` rewrites. This keeps session cookies first-party (`httpOnly`, `Secure`, `SameSite=Lax`), avoids CORS, and preserves `csrf-sync` + `Origin` protection unchanged.

---

## Step-by-Step Deployment

### 1. Create a Free PostgreSQL Database
1. Sign up at **Neon** (`neon.tech`) and create a new PostgreSQL 17 project (choose a region close to your Render service, e.g., Singapore or Oregon).
2. Copy the **pooled or direct connection string** (ensure `?sslmode=require` is included) and store it safely for Step 3 (`DATABASE_URL`).
3. **Alternative — Render PostgreSQL:** You may instead create a free PostgreSQL instance directly inside Render (`Dashboard -> New -> PostgreSQL`). Before choosing Render's free Postgres, **check Render's current free database expiry terms** (Render free PostgreSQL databases historically expire and are deleted after a fixed trial period, e.g., 30 days).

### 2. Create the Render Web Service from GitHub (`render.yaml`)
1. Push your repository to GitHub (ensure `render.yaml` is on the branch you are deploying).
2. In the Render dashboard, click **New -> Blueprint** (or **Web Service**), connect your GitHub repository, and confirm it reads `render.yaml`:
   - **Runtime:** `Node`
   - **Plan:** `Free`
   - **Build Command:** `npm ci --include=dev && npm run build --workspace=shared && npm run build --workspace=backend` (runs `prisma generate` and compiles TypeScript)
   - **Start Command:** `npm run db:migrate && node backend/dist/server.js` (runs `prisma migrate deploy` idempotently before listening)
   - **Health Check Path:** `/healthz`

### 3. Configure Environment Variables on Render
In Render -> your Web Service -> **Environment**, add these variables by hand (`render.yaml` intentionally stores variable names only with zero values):

| Variable | Value / Format | Purpose |
|---|---|---|
| `NODE_ENV` | `production` | Enables `Secure` session cookies, HSTS, strict `SESSION_SECRET` checks, production rate limits, and hides error details |
| `DATABASE_URL` | `postgresql://...?sslmode=require` | **Set by hand.** Managed PostgreSQL connection string from Step 1 |
| `SESSION_SECRET` | Random `>= 32` char secret (see below) | **Set by hand.** Signs `express-session` cookies; server refuses to start if missing, short, or a dev placeholder |
| `DEMO_PASSWORD` | Strong password (`>= 10` chars) | **Set by hand.** Used only when running `npm run db:seed:prod` for the synthetic demo accounts |
| `PUBLIC_URL` | `https://your-app.vercel.app` (temporary placeholder until Step 6, e.g. `https://example.invalid`) | Vercel origin used in `sitemap.xml`, `robots.txt`, and verification/reset links |
| `ALLOWED_ORIGINS` | Same as `PUBLIC_URL` | Comma-separated allowed browser `Origin` headers for CSRF origin enforcement |
| `TRUST_PROXY` | `2` | Express trusts 2 reverse-proxy hops (Vercel rewrite + Render proxy) so `req.ip` and rate limits see the real client IP |
| `UPLOAD_DRIVER` | `database` | Stores private resume/photo/onboarding/offer files in PostgreSQL `stored_files` instead of Render's ephemeral disk |
| `MAX_UPLOAD_MB` | `4` | Caps resume/document uploads at 4 MB to stay inside Vercel's proxied request body limit |
| `MAIL_MODE` | `simulated` | Keeps `simulated` as the default (stored in DB without sending email). Switch to `smtp` only after configuring real SMTP credentials |
| `SMTP_HOST` | Empty / provider host (e.g. `smtp.example.com`) | Optional until `MAIL_MODE=smtp`; hostname for real email delivery |
| `SMTP_PORT` | `587` or `465` | Optional SMTP port when `MAIL_MODE=smtp` (`1025` for local Mailpit) |
| `SMTP_SECURE` | `false` (or `true` for port `465`) | Optional TLS toggle for SMTP connections when `MAIL_MODE=smtp` |
| `SMTP_USER` | Provider username | **Set by hand if `MAIL_MODE=smtp`.** SMTP login username |
| `SMTP_PASS` | Provider password / token | **Set by hand if `MAIL_MODE=smtp`.** SMTP login password or API secret |
| `MAIL_FROM` | `no-reply@tidewell-ats.local` | Verified sender address on outbound emails |
| `DATA_RETENTION_DAYS` | `365` | Default candidate/application retention window in days (`30`–`3650`; overridable per company by Admin) |
| `PRIVACY_CONTACT_EMAIL` | `privacy@tidewell-ats.local` | Contact email displayed on the public `/privacy` notice page |
| `DEMO_MODE` | `true` | Keeps demo warning banners active by default on the public demo; set to `false` only after completing [docs/going-live-checklist.md](going-live-checklist.md) |
| `AI_PROVIDER` | `none` | Must remain `none`; all candidate assistance runs locally via deterministic rules |
| `GOOGLE_CLIENT_ID` | Optional (empty by default) | **Optional, set by hand on Render if enabling Google sign-in.** Google OAuth 2.0 Web Client ID; keep unset to hide Google sign-in |
| `GOOGLE_CLIENT_SECRET` | Optional (empty by default) | **Optional, set by hand on Render if enabling Google sign-in.** Google OAuth 2.0 Client Secret; keep unset to hide Google sign-in |
| `GOOGLE_CALLBACK_URL` | Optional (`<PUBLIC_URL>/api/auth/google/callback`) | Optional override for Google OAuth callback URL (defaults to `PUBLIC_URL` + `/api/auth/google/callback` on Vercel so first-party session cookies apply) |
| `SOCKET_PUBLIC_URL` | Optional (defaults to `RENDER_EXTERNAL_URL` on Render) | Optional public origin of the Render backend (`https://<your-render-service>.onrender.com`) for direct Socket.IO connections (Vercel rewrites do not proxy WebSockets; CORS stays locked to `ALLOWED_ORIGINS`) |

Platform-injected and local-only variables (do **not** set manually on Render):
- `PORT` and `RENDER_EXTERNAL_URL`: injected automatically by Render (`PORT` defaults to `3001` locally).
- `APP_URL`: legacy local alias used only when `PUBLIC_URL` is omitted (`.env` / Vite dev).
- `UPLOAD_DIR`: disk directory used only when `UPLOAD_DRIVER=local` (production uses `UPLOAD_DRIVER=database`).
- `TEST_DATABASE_URL` and `SEED_PASSWORD`: used strictly for local automated tests and local `npm run db:seed`.

Generate a cryptographically random `SESSION_SECRET` locally:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```
Choose a strong `DEMO_PASSWORD` (at least 10 characters, mixed case, digits, and symbol) that you only enter into Render's Environment tab and your local terminal when running the smoke test—never commit it.

### 4. Run the First Production Seed and Check `/healthz`
1. Wait for the initial Render deploy to finish (migrations run automatically in the Start Command).
2. Seed synthetic demo data **once** using the safe interactive helper (prompts for your remote database string and `DEMO_PASSWORD` with hidden input, strips `channel_binding=require` if present, requires `sslmode=require`, sets `NODE_ENV=production` and `UPLOAD_DRIVER=database` for the child process only, and never writes either value to disk or logs):
   ```bash
   npm run seed:remote
   ```
   You can also run the underlying production seed directly from a Render Shell (`NODE_ENV=production UPLOAD_DRIVER=database DEMO_PASSWORD="<your-demo-password>" npm run db:seed:prod`). The seed script refuses to run unless `DEMO_PASSWORD` is set in the environment (`>= 10` characters), never prints the password, skips duplicate runs if demo users already exist, creates only fictional companies (`Tidewell Labs`, `Marigold Freight`) and synthetic candidates, and stores sample resume PDFs inside `stored_files`.
3. Open `https://<your-render-service>.onrender.com/healthz` and verify it returns:
   ```json
   {"status":"ok","database":"connected"}
   ```
   Copy your exact Render service URL (`https://<your-render-service>.onrender.com`).

### 5. Update `vercel.json` with Your Render URL and Commit
1. Edit `vercel.json` at the repository root and replace every occurrence of `https://REPLACE-ME.onrender.com` with your Render service URL from Step 4 (no trailing slash).
2. Verify locally:
   ```bash
   node scripts/check-vercel-config.mjs
   ```
3. Commit and push `vercel.json` to GitHub. (Vercel's build command runs `node scripts/check-vercel-config.mjs` and aborts if the placeholder is still present.)

### 6. Create the Vercel Project
1. In Vercel, click **Add New -> Project** and import the same GitHub repository.
2. Keep **Root Directory** as `.` (repository root).
3. Confirm Vercel reads `vercel.json`:
   - **Install Command:** `npm ci`
   - **Build Command:** `node scripts/check-vercel-config.mjs && npm run build --workspace=shared && npm run build --workspace=frontend`
   - **Output Directory:** `frontend/dist`
4. Click **Deploy** and copy your assigned Vercel URL (`https://<your-app>.vercel.app`).

### 7. Point Render's `PUBLIC_URL` and `ALLOWED_ORIGINS` to Vercel and Redeploy
1. Return to Render -> your Web Service -> **Environment**.
2. Set both `PUBLIC_URL` and `ALLOWED_ORIGINS` to `https://<your-app>.vercel.app` (no trailing slash).
3. Save changes and trigger a **Manual Deploy** (or automatic restart) so the backend picks up the exact Vercel origin for `sitemap.xml`, `robots.txt`, and CSRF origin checks.

### 8. Run the End-to-End Smoke Test Against Vercel
From your local terminal (without committing `DEMO_PASSWORD`):
```bash
# PowerShell
$env:DEMO_PASSWORD="<your-demo-password>"
npm run smoke -- https://<your-app>.vercel.app
```
Verify every check reports `PASS`: `/healthz` through proxy, `/` security headers + CSP, `/jobs` SPA route + `/api/public/jobs`, `/sitemap.xml` + `/robots.txt`, candidate login with `Secure; HttpOnly; SameSite=Lax` cookie, 4 MB PDF resume upload, authorized `200` download, unauthorized `401`/`404` download denials, and temporary resume cleanup.

### 9. How to Roll Back
- **Frontend (Vercel):** Open **Deployments** in Vercel, pick the previous known-good deployment, and click **Instant Rollback** (or **Promote to Production**).
- **Backend (Render):** Open **Events / Deploys** in Render and click **Rollback to this deploy** on the previous working commit, or `git revert <commit>` and push.
- **Database:** Prisma migrations are forward-only (`prisma migrate deploy`). Never edit committed migrations; if a release fails after a schema change, roll back the code only when compatible with the schema, or apply a new forward corrective migration.

---

## Free-Tier Limits to Check When Signing Up

Check each provider's current pricing and free-tier docs when creating your accounts:
- **Render Free Web Service:** Spins down automatically after **15 minutes of inactivity**; the next request triggers a cold start of roughly **30–60 seconds** (handled in the UI by the calm `"Waking up the server, this can take up to a minute"` banner after 3 seconds). Free web services also have **no persistent local disk** (solved by `UPLOAD_DRIVER=database`) and monthly free instance hour caps.
- **Free PostgreSQL (Neon / Render):** Check storage size limit (e.g., Neon free tier storage cap, plus database size with `stored_files` holding uploaded PDFs) and **Render free Postgres expiry rules** if you choose Render Postgres instead of Neon.
- **Vercel Hobby / Free Plan:** Proxied serverless/rewrite request body limits (roughly **4.5 MB** payload limit, which is why `MAX_UPLOAD_MB` defaults to `4` in production) and edge function execution timeouts during Render cold starts.

---

## Before Your Presentation

1. **Wake the server 5–10 minutes early:** Open `https://<your-app>.vercel.app/healthz` (and sign in once as `candidate1@example.com` and `hr1@tidewell.example.com`) so Render and PostgreSQL are warm before you present.
2. **Keep a local backup running:** Start PostgreSQL locally and run `npm run dev` on your laptop so you can fall back to `http://localhost:5173` if conference/campus Wi-Fi drops.
3. **Never share credentials on screen:** Use a dedicated `DEMO_PASSWORD` and keep `.env`, Render dashboard secrets, and Neon connection strings off screen shares.

---

## Security Checklist for a Public Demo

- [ ] `NODE_ENV=production`, `TRUST_PROXY=2`, `DEMO_MODE=true`, `AI_PROVIDER=none`, `MAIL_MODE=simulated`
- [ ] `SESSION_SECRET` generated randomly (`>= 32` chars) and never committed to Git
- [ ] `DEMO_PASSWORD` strong (`>= 10` chars), set by hand on Render only, never committed or printed
- [ ] `PUBLIC_URL` and `ALLOWED_ORIGINS` match the exact `https://` Vercel URL (no wildcard `*`)
- [ ] `SameSite=Lax`, `HttpOnly`, and `Secure` verified on `ats.sid` session cookie via `npm run smoke`
- [ ] `UPLOAD_DRIVER=database` and `MAX_UPLOAD_MB=4` active so files survive restarts and fit Vercel limits
- [ ] Only synthetic company and candidate data seeded; no real resumes, IDs, or personal details uploaded
- [ ] Before admitting real applicants, complete [docs/going-live-checklist.md](going-live-checklist.md) and review `DEMO_MODE=false` / `MAIL_MODE=smtp` readiness
- [ ] Rate limits active on login, registration, uploads, password reset/verification tokens, and messaging
- [ ] GitHub Actions CI (`lint`, `typecheck`, `build`, `test`, `check:integrity`, `prod-build`) passing on every push

---

## Troubleshooting & Observability (Render Logs)

When an API request fails, every JSON error response includes `error.requestId` and an `X-Request-Id` response header. In the Render **Logs** tab:
- **Trace a failed request:** Filter Render logs by the `requestId` returned in the browser network tab or `X-Request-Id` header. Pino redacts passwords, tokens, cookies, emails, and document contents automatically (`[REDACTED]`).
- **Database connectivity errors (`503 DATABASE_UNAVAILABLE`):** Look for `Database connectivity error` (`P1001` / `P1002` / `ECONNREFUSED`). This usually indicates Neon compute is waking up or `DATABASE_URL` needs `sslmode=require`.
- **Rate limiting (`429 RATE_LIMITED`):** Confirm `TRUST_PROXY=2` is set on Render so rate limits key on the real client IP rather than Vercel's proxy IP.
- **Render build fails with `Cannot find module 'vitest'` or `Cannot find name 'URL'`:** Render sets `NODE_ENV=production` during the build phase, causing `npm ci` to skip `devDependencies`. Production builds in `shared/` and `backend/` now use `tsconfig.build.json` (excluding test files and test directories), `shared` includes the built-in `"DOM"` lib for `URL`, `prisma`, `typescript`, and backend runtime `@types/*` packages live in `dependencies` so `prisma migrate deploy` and `tsc` work without `devDependencies`, and `render.yaml` also passes `npm ci --include=dev` as a safety net. You can reproduce the Render build and `/healthz` startup locally with `npm run verify:render-build`.
- **Real-time chat falls back to 10s polling:** Vercel rewrites do not proxy persistent WebSocket connections. Set `SOCKET_PUBLIC_URL` (or rely on Render's built-in `RENDER_EXTERNAL_URL`) and ensure `ALLOWED_ORIGINS` matches your Vercel address and `vercel.json` CSP `connect-src` allows your Render origin. If corporate networks block WebSockets, application messaging automatically falls back to HTTP `POST` and `10s` polling without interrupting delivery.

---

## Optional Keep-Awake Monitor (Free Tier)

Render's free web service spins down after 15 minutes of inactivity. If you want to keep the demo warm during presentation days without upgrading plans, you can point an external uptime monitor at `GET https://<your-vercel-domain>/healthz` (or the Render `/healthz` URL) every **10 minutes**.

**Tradeoffs to weigh first:**
- **Free instance hours:** Keeping a service awake 24/7 uses ~720–744 instance hours/month, which can exhaust Render's monthly free instance-hour allowance if left enabled all month. Turn the monitor off after your presentation window.
- **Neon compute wake-ups:** `/healthz` runs `SELECT 1` against PostgreSQL, so pinging every 10 minutes also keeps Neon compute active and consumes Neon compute-hour quota.
- **Production recommendation:** For real candidates, upgrade to an always-on Render plan rather than relying on keep-awake pings.
