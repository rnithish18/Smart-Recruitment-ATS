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

## Demo Accounts

All seeded accounts share the password configured in `SEED_PASSWORD` in `.env` (default in `.env.example`: `DemoPass!2026`).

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

## Deployment (Vercel + Render + PostgreSQL)

See [docs/deployment.md](docs/deployment.md) for the complete click-by-click setup guide:
- **Frontend (`vercel.json`):** Static Vite bundle on Vercel with strict Content-Security-Policy (`connect-src 'self'`), cache headers, SPA fallback, and rewrites for `/api/*`, `/sitemap.xml`, `/robots.txt`, and `/healthz` to the Render backend.
- **Backend (`render.yaml`):** Native Node.js service on Render running migrations on start, `TRUST_PROXY=2`, `ALLOWED_ORIGINS=PUBLIC_URL` CSRF origin verification, `UPLOAD_DRIVER=database` (PostgreSQL `stored_files` table), `MAX_UPLOAD_MB=4`, `/healthz` + `/readyz` checks, and `DEMO_MODE=true` synthetic-data protection.

## Candidate Features (Rule-Based)

All candidate assistance tools, career guidance, and the Career assistant run deterministically with rule-based logic and local PostgreSQL data — no AI model is connected yet, and no external paid APIs are called:
- **Candidate Career Cockpit (`/candidate`):** Hero welcome panel with geometric scene, four real-data stat tiles (hiding sparklines on zero/single-blip series and gating week-over-week change deltas on `>= 5` prior data points), horizontal **Application journey** timeline (`Submitted` -> `Under review` -> `Interview` -> `Selected` -> `Offered` -> `Hired` / `Rejected` / `Withdrawn` with real history dates and no internal reasons), **Recommended jobs for you** with matched/missing skill chips and one-click Apply confirmation, 5-group **Profile completion** checklist ring, prioritized **Today's focus**, **Your week** activity counts, and quick actions in `Ctrl+K` (`QuickSearchDialog`).
- **Smart match & skill gap:** Compares candidate profile skills (`80%`) and years of experience (`20%`) against published job requirements (`GET /api/me/recommended-jobs`, `GET /api/me/jobs/:jobId/match`). Candidates without saved skills see `"Add your skills to see matches"`. Visible only to candidates.
- **Resume check:** Extracts text purely in memory from PDF (`unpdf`) or DOCX (`adm-zip`) and returns an `"Automated checklist, not a hiring decision"` (`POST /api/me/resumes/:id/analysis`), alongside non-blocking SHA-256 duplicate file warnings.
- **Career tools (`/candidate/career`, rule-based & private):** Includes interactive **Skill constellation** + **Career DNA** skill-group balance radar (with keyboard node controls and table toggle), **Career roadmap** ordering missing target-role skills by open published job demand (`"Search: ..."` study phrases, zero external links), **Achievements** (`10` event-based badges, simple badge-count level, no streaks/peer rankings), **Smart Career Path** ladders, editable **Cover Letter Builder** (`cover_letters`), and a two-template **Resume Builder** (`classic` / `compact`) outputting embedded IBM Plex Sans PDFs.
- **Persisted Career assistant (floating widget & `Ctrl+K` action):** Offline deterministic `assistantBrain` (`backend/src/assistant/`) backed by per-user `assistant_messages` (`GET/POST/DELETE`, rate-limited, strict candidate route whitelist, read-only with zero mutating tools). Uses no external AI model yet.
- **Interview practice (`/candidate/practice`) & calendar export:** Built-in behavioural, role-based, and skill-based questions with STAR tips, local **Interview performance view** (`"Practice checklist, not an assessment"`), privacy-safe session counter (`POST /api/me/practice-sessions`, no answers sent to server), plus RFC 5545 `.ics` interview calendar downloads.
- **Candidate profile, structured sections, links, photo & strength:** Education, Work experience, Projects, and Certifications CRUD sections, optional photo uploads (`<= 2 MB`, JPG/PNG/WebP -> `256px` square WebP with EXIF stripped via `sharp`, hidden from recruiters by default until consented), validated HTTPS links (never server-fetched), multiple labeled resumes with single default priority, inline PDF preview (DOCX stays download-only), `"Preview as recruiter"`, 8-item profile strength ring, and transparent `50% / 30% / 20%` **Career readiness score**.
- **Applications, interviews, onboarding & career hub:** Stage insights (`"Not enough data"` when `< 5`), downloadable Application details PDF, Interview Month Calendar & prep checklists with opt-in HR shared summaries (`24h`/`1h` reminders), 5-step Onboarding verification (`ID_PROOF` / `EDUCATION_CERTIFICATE` <= 5 MB, Employee info form without bank details, Completion Certificate PDF), Career Hub with live **Job market insights** & `"Search: ..."` skill gaps, Practice timer/STAR checklist (`localStorage`), collapsible sidebar persisted per user (`PATCH /api/me/sidebar`), and public SEO metadata (`JobPosting` JSON-LD, `/sitemap.xml`, `/robots.txt`).
- **Saved jobs, Job alerts, Notification centre & Messaging:** Bookmarked roles (`/candidate/saved-jobs` with Closed/Expired status & 2–3 job comparison), keyword/filter job alerts (`job_alerts`), persistent unread inbox & per-event email preferences (`/notifications`), light/dark theme toggle, self-service JSON data export & confirmation-gated account deletion, application withdrawal with job-named confirmation, and rate-limited (`15/min`) text-only per-application messaging with a `"Report"` audit button.

## Staff & Governance Features

- **Pipeline, CSV exports & Applicant comparison:** Kanban & table pipeline, company-scoped CSV downloads with formula-injection neutralization, and side-by-side factual comparison of 2–3 applicants (`GET /api/applications/compare`, ordered by selection with zero scores/rankings).
- **Rejection tracking & Analytics exports:** Fixed internal rejection reason categories (`rejectionReasonCode`, hidden from candidates who receive neutral updates only) surfaced in HR analytics, plus **PDF** (`/api/analytics/export.pdf`) and **Excel** (`/api/analytics/export.xlsx`) reports showing exact company-timezone reporting windows.
- **Admin governance & Simulated auth:** Audit log viewer filtered by actor, action, entity type, and dates (`/admin/activity`), Admin **Company Verification** and **Job Approval Workflow** gating publication (`409` when unverified/pending/changes requested), and hashed single-use password reset & email verification tokens (`"Simulated, not sent"` under `MAIL_MODE=simulated`).

## Known Limitations

- No malware scanning on uploaded resume files (file extension, MIME type, size, magic-byte/DOCX structure, and EXIF stripping on WebP photos are validated).
- Multi-factor authentication (TOTP/WebAuthn) is not implemented.
- Issued offer letters cannot be withdrawn and do not expire automatically.
- In `MAIL_MODE=simulated`, verification, password reset, and ATS notifications are stored in the `notifications` table as `SIMULATED` and are not delivered to an external inbox; set `MAIL_MODE="smtp"` to send via SMTP/Mailpit.
