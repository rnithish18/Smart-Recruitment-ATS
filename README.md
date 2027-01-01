<h1><img src="./frontend/public/brand/logo-v2.png" alt="" width="64" align="absmiddle" />&nbsp;&nbsp;Smart Recruitment and Applicant Tracking System (ATS)</h1>

A multi-company recruitment and applicant tracking system with separate experiences for **Admin**, **HR**, and **Candidate** roles, server-side authorization, traceable pipeline transitions, interview scheduling, offer letter PDFs, onboarding checklists, and hiring analytics.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, React Router, TanStack Query, TanStack Table, React Hook Form, Zod, Tailwind CSS v4, Radix UI, dnd-kit, date-fns, Recharts, Lucide icons, self-hosted IBM Plex Sans & Mono.
- **Backend:** Node.js, Express, TypeScript, Prisma, PostgreSQL 17, Zod, `express-session` (`connect-pg-simple`), `argon2` (argon2id), `helmet`, `express-rate-limit`, `csrf-sync`, `multer`, `sharp`, `unpdf`, `adm-zip`, Nodemailer, PDFKit, Pino.
- **Testing:** Vitest, Supertest, Testing Library, Playwright, ESLint, Prettier.

## Prerequisites

- Node.js (current LTS / v22+) and npm
- PostgreSQL 17 (either local PostgreSQL 17 or Docker Desktop via `docker-compose.yml`)

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` at the repository root and set `DATABASE_URL`, `TEST_DATABASE_URL`, `SESSION_SECRET` (at least 32 characters), and `SEED_PASSWORD` (at least 10 characters).

- **Local PostgreSQL 17 + Simulated Email (default on Windows without Docker):**
  Ensure PostgreSQL 17 is running on port `5432` with a project user (for example `ats_app`) owning `ats_dev` and `ats_test`, and set `MAIL_MODE="simulated"`.
- **Docker Compose (PostgreSQL + Mailpit):**
  ```bash
  docker compose up -d
  ```
  Set `MAIL_MODE="smtp"`, `SMTP_HOST="localhost"`, and `SMTP_PORT=1025` to inspect emails in Mailpit at `http://localhost:8025`.

### 3. Generate Prisma client, migrate, and seed

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
npm run check:integrity
```

To apply migrations to the test database (`ats_test`):
```bash
# PowerShell
$env:DATABASE_URL="postgresql://ats_app:<password>@localhost:5432/ats_test?schema=public"
npx prisma migrate deploy --schema=database/schema.prisma
```

### 4. Start development servers

```bash
npm run dev
```

- Frontend: `http://localhost:5173` (development styleguide at `http://localhost:5173/styleguide`)
- Backend API: `http://localhost:3001` (proxied at `/api` by Vite)

## Demo Accounts (Synthetic Seed Data — Emails Only)

Seeded demo accounts use the password configured via `SEED_PASSWORD` (locally) or `DEMO_PASSWORD` (set by hand in Render; never stored in this repository).

| Role | Company | Email |
|---|---|---|
| Admin | Tidewell Labs | `admin@tidewell.example.com` |
| HR | Tidewell Labs | `hr1@tidewell.example.com`, `hr2@tidewell.example.com` |
| Admin | Marigold Freight | `admin@marigold.example.com` |
| HR | Marigold Freight | `hr1@marigold.example.com`, `hr2@marigold.example.com` |
| Candidate | — | `candidate1@example.com` ... `candidate30@example.com` |

## Useful Commands

- `npm run lint` — run ESLint across all workspaces
- `npm run typecheck` — run TypeScript type checking across `shared`, `backend`, and `frontend`
- `npm run build` — build `shared`, `backend` (including Prisma generate), and `frontend`
- `npm test` — run unit and API integration tests (uses `TEST_DATABASE_URL` / `ats_test`)
- `npm run test:e2e` — run Playwright end-to-end tests on isolated servers (ports `3002`/`5174`, `ats_test`)
- `npm run check:integrity` — verify database invariants
- `npm run db:seed:prod` — seed synthetic demo data using `DEMO_PASSWORD` (required in production)
- `npm run smoke -- <base-url>` — run end-to-end deployment smoke checks against a Vercel/proxy URL

## Live Deployment & Architecture

- **Frontend (Vercel):** https://smart-recruitment-ats-backend-five.vercel.app
- **Backend API (Render, free plan):** https://smart-recruitment-ats-api.onrender.com
- **Database:** Neon PostgreSQL (`prisma migrate deploy` runs automatically on Render start)

```mermaid
flowchart LR
  Browser["Browser (Candidate / HR / Admin)"] -->|"HTTPS (First-party cookies, CSP, /api/* rewrites)"| Vercel["Vercel Frontend (React + Vite)"]
  Vercel -->|"/api/*, /healthz, /sitemap.xml, /robots.txt"| Render["Render API (Node + Express + Prisma)"]
  Browser -.->|"Direct WSS with short-lived HMAC token (Socket.IO)"| Render
  Render -->|"SQL + StoredFile blobs"| Neon["Neon PostgreSQL"]
```

See [docs/deployment.md](docs/deployment.md) for the complete click-by-click setup guide:
- **Frontend (`vercel.json`):** Static Vite bundle on Vercel with strict Content-Security-Policy, cache headers, SPA fallback, and rewrites for `/api/*`, `/sitemap.xml`, `/robots.txt`, and `/healthz` to the Render backend.
- **Backend (`render.yaml`):** Native Node.js service on Render running migrations on start, `TRUST_PROXY=2`, `ALLOWED_ORIGINS=PUBLIC_URL` CSRF origin verification, `UPLOAD_DRIVER=database` (PostgreSQL `stored_files` table), `MAX_UPLOAD_MB=4`, `/healthz` + `/readyz` checks, and `DEMO_MODE=true` synthetic-data protection.

## Candidate Features (Rule-Based)

All candidate assistance tools, career guidance, and the Career assistant run deterministically with rule-based logic and local PostgreSQL data — no AI model is connected yet, and no external paid APIs are called:
- **Candidate Career Cockpit (`/candidate`):** Hero welcome panel with geometric scene, four real-data stat tiles (hiding sparklines on zero/single-blip series and gating week-over-week change deltas on `>= 5` prior data points), horizontal **Application journey** timeline (`Submitted` -> `Under review` -> `Interview` -> `Selected` -> `Offered` -> `Hired` / `Rejected` / `Withdrawn` with real history dates and no internal reasons), **Recommended jobs for you** with matched/missing skill chips and one-click Apply confirmation, 5-group **Profile completion** checklist ring, prioritized **Today's focus**, **Your week** activity counts, and quick actions in `Ctrl+K` (`QuickSearchDialog`).
- **Smart match & skill gap:** Compares candidate profile skills (`80%`) and years of experience (`20%`) against published job requirements (`GET /api/me/recommended-jobs`, `GET /api/me/jobs/:jobId/match`). Candidates without saved skills see `"Add your skills to see matches"`. Visible only to candidates.
- **Resume check:** Extracts text purely in memory from PDF (`unpdf`) or DOCX (`adm-zip`) and returns an `"Automated checklist, not a hiring decision"` (`POST /api/me/resumes/:id/analysis`), alongside non-blocking SHA-256 duplicate file warnings.
- **Career tools (`/candidate/career`, rule-based & private):** Includes interactive **Skill constellation** + **Career DNA** skill-group balance radar (with keyboard node controls and table toggle), **Career roadmap** ordering missing target-role skills by open published job demand (`"Search: ..."` study phrases, zero external links), **Achievements** (`10` event-based badges, simple badge-count level, no streaks/peer rankings), **Smart Career Path** ladders, editable **Cover Letter Builder** (`cover_letters`), and a two-template **Resume Builder** (`classic` / `compact`) outputting embedded IBM Plex Sans PDFs.
- **Persisted Career assistant (floating widget & `Ctrl+K` action):** Offline deterministic `assistantBrain` (`backend/src/assistant/`) backed by per-user `assistant_messages` (`GET/POST/DELETE`, rate-limited, strict candidate route whitelist, read-only with zero mutating tools). Uses no external AI model yet.
- **Interview practice (`/candidate/practice`), slot booking & calendar export:** Built-in behavioural, role-based, and skill-based questions with STAR tips, local **Interview performance view** (`"Practice checklist, not an assessment"`), privacy-safe session counter (`POST /api/me/practice-sessions`, no answers sent to server), **Interview slot booking** (HR proposes 2–5 expiring slots in an IANA time zone with transactional double-booking prevention; candidates confirm a slot or request alternate times with in-app notifications), plus RFC 5545 `.ics` and Google Calendar interview links.
- **Candidate profile, structured sections, links, photo & strength:** Education, Work experience, Projects, and Certifications CRUD sections, optional photo uploads (`<= 2 MB`, JPG/PNG/WebP -> `256px` square WebP with EXIF stripped via `sharp`, hidden from recruiters by default until consented), validated HTTPS links (never server-fetched), multiple labeled resumes with single default priority, inline PDF preview (DOCX stays download-only), `"Preview as recruiter"`, 8-item profile strength ring, and transparent `50% / 30% / 20%` **Career readiness score**.
- **Applications, interviews, onboarding & career hub:** Stage insights (`"Not enough data"` when `< 5`), downloadable Application details PDF, Interview Month Calendar & prep checklists with opt-in HR shared summaries (`24h`/`1h` reminders), 5-step Onboarding verification (`ID_PROOF` / `EDUCATION_CERTIFICATE` <= 5 MB, Employee info form without bank details, Completion Certificate PDF), Career Hub with live **Job market insights** & `"Search: ..."` skill gaps, Practice timer/STAR checklist (`localStorage`), collapsible sidebar persisted per user (`PATCH /api/me/sidebar`), and public SEO metadata (`JobPosting` JSON-LD, `/sitemap.xml`, `/robots.txt`).
- **Saved jobs, Job alerts & Command palette:** Bookmarked roles (`/candidate/saved-jobs` with Closed/Expired status & 2–3 job comparison), saveable job-board search alerts (`job_alerts`, pause/resume, cap 10, in-app delivery while `MAIL_MODE=simulated`), persistent notification inbox with per-category in-app preferences (`/notifications`, locking mandatory `SECURITY_ACCOUNT` notices), per-user accessibility settings (`/accessibility` for text size, reduced motion, and light/dark high contrast), `Ctrl+K` / `Cmd+K` ARIA 1.2 combobox command palette (`QuickSearchDialog`), light/dark theme toggle, self-service JSON data export & confirmation-gated account deletion, application withdrawal confirmation, and real-time **Socket.IO** per-application chat (with automatic `10s` polling fallback and `"Report"` audit logging).
- **Internationalisation, Referrals, Assessments & Speech Practice:** English and Hindi (`EN` / `हिन्दी`) interface with saved preference, consent-gated candidate referrals (`/candidate/referrals` showing source only without scores), fixed-key MCQ assessments (`/candidate/assessments`), typed offer **e-signature** with timestamp, audit trail, and non-legal-validity notice, and browser-only Web Speech API (`SpeechRecognition`) interview practice with zero audio uploaded or stored.

## Staff & Governance Features

- **Safe bulk pipeline actions, CSV exports & Applicant comparison:** Kanban & table pipeline with safe bulk stage advancement (`SCREENING`/`INTERVIEW`/`SELECTED`, max 25 items, never bulk `REJECTED`) and internal tagging (`POST /api/applications/bulk` with per-item outcome reporting and explicit candidate-list confirmation), company-scoped CSV downloads with formula-injection neutralization, and side-by-side factual comparison of 2–3 applicants (`GET /api/applications/compare`, ordered by selection with zero scores/rankings).
- **Job rubrics & Interview scorecards:** HR defines up to 6 rubric criteria (`GET/PUT /api/jobs/:id/rubric`) per job on `/hr/jobs/:id`; after completed interviews, assigned interviewers submit and edit their own 1–5 per-criterion ratings and notes (`PUT /api/interviews/:id/scorecard`, `PUT /api/scorecards/:feedbackId`) using accessible radio groups, reviewed side-by-side on `/hr/applications/:id` with CSV export (`GET /api/applications/:id/scorecards/export.csv`), locked read-only once the application leaves `INTERVIEW` stage, hidden from candidates, and never aggregated into totals, averages, ranks, or recommendations (with notes redacted from logs and cleared by retention cleanup and candidate deletion).
- **HR message templates (`/hr/message-templates`):** Company-scoped library (`GET/POST/PATCH/DELETE /api/message-templates`, max 25 per company) with idempotent starter templates, strict length caps, escaped placeholders (`{candidate_name}`, `{job_title}`, `{company_name}`, `{department}`, `{interview_time}`), live preview with warnings for unknown or missing placeholders (`POST /api/applications/:id/message-templates/preview`, never raw braces and never auto-sent), and keyboard-accessible draft insertion into application chat (`ApplicationMessagesCard`) and stage-change notes (`HrApplicationDetailPage`, `HrPipelinePage`) without affecting previously sent messages on delete.
- **Talent pool, Hiring forecast, Analytics print view, Assessments & Reference requests:** Opt-in **Company talent pool** (`/hr/candidates?tab=talent-pool`) with zero rankings/scores, deterministic **Hiring forecast** on `/hr/analytics` (showing `"Not enough data"` below minimum history thresholds), `@media print` & `"Print or save as PDF"` on `/hr/analytics` with zero candidate PII, HR-authored fixed-key **MCQ assessments** (`/hr/assessments`), and expiring single-use **Reference request** links (`/reference/:token`) requiring explicit referee consent.
- **Public feeds, Read-only API keys & CSV job import:** Scoped SHA-256 hashed read-only API keys (`/api/v1/*`), `/api/public/feed.json` + `/api/public/feed.xml`, and validated two-step HR CSV draft import.
- **Rejection tracking & Analytics exports:** Fixed internal rejection reason categories (`rejectionReasonCode`, hidden from candidates who receive neutral updates only) surfaced in HR analytics, plus **PDF** (`/api/analytics/export.pdf`) and **Excel** (`/api/analytics/export.xlsx`) reports showing exact company-timezone reporting windows.
- **Admin governance & Simulated auth:** Filterable, paginated audit log and formula-safe filtered CSV export (`/admin/activity`, `GET /api/admin/activity/export.csv` scrubbing sensitive fields), Admin **Company Verification** and **Job Approval Workflow** gating publication (`409` when unverified/pending/changes requested), retention policy management, audited PKCE/JWKS Google OpenID Connect sign-in (`docs/google-signin-setup.md`, hidden while unconfigured and defending against unverified local pre-hijacking), and hashed single-use password reset & email verification tokens (`"Simulated, not sent"` under `MAIL_MODE=simulated`).

## Known Limitations & Free-Tier Limits

- **Free-tier sleep & cold starts:** Render's free web service spins down after inactivity; first requests after idle time can take 30–60 seconds (the UI shows a calm `"Waking up the server"` banner after 3s).
- **Simulated email (`MAIL_MODE=simulated`):** Verification, password reset, reference invites, and ATS notifications are stored in the `notifications` table as `SIMULATED` and are not delivered to an external inbox until `MAIL_MODE="smtp"` and SMTP credentials are configured.
- **No AI model connected on `main`:** Live production runs strictly in offline, deterministic rule-based mode (`AI_PROVIDER=none`). An optional, consent-gated AI adapter is staged on branch `feat/part4-level4-stage3` pending mentor review.
- **Upload & storage limits:** Proxied uploads through Vercel are capped at `4 MB` (`MAX_UPLOAD_MB=4`) and persisted in PostgreSQL (`UPLOAD_DRIVER=database`) because Render's free tier has no persistent disk.
- **Other limits:** No malware scanning on uploaded resume files (extension, MIME, size, magic bytes/DOCX check, and EXIF stripping on WebP photos are validated), no MFA/TOTP, issued offers do not auto-expire, and typed offer e-signatures record workflow acceptance without claiming statutory legal validity.
