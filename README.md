<h1><img src="./frontend/public/brand/logo-mark.png" alt="" width="36" height="36" align="absmiddle" />&nbsp;&nbsp;Smart Recruitment and Applicant Tracking System (ATS)</h1>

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
- `npm run build` — build `shared`, `backend`, and `frontend`
- `npm test` — run unit and API integration tests (uses `TEST_DATABASE_URL` / `ats_test`)
- `npm run test:e2e` — run Playwright end-to-end tests on isolated servers (ports `3002`/`5174`, `ats_test`)
- `npm run check:integrity` — verify database invariants

## Candidate Features (Rule-Based)

All candidate assistance tools run deterministically on our server without external services or stored text:
- **Smart match & skill gap:** Compares candidate profile skills (`80%`) and years of experience (`20%`) against published job requirements (`GET /api/me/recommended-jobs`, `GET /api/me/jobs/:jobId/match`). Candidates without saved skills see `"Add your skills to see matches"`. Visible only to candidates.
- **Resume check:** Extracts text purely in memory from PDF (`unpdf`) or DOCX (`adm-zip`) and returns an `"Automated checklist, not a hiring decision"` (`POST /api/me/resumes/:id/analysis`).
- **Interview practice (`/candidate/practice`):** Built-in behavioural, role-based, and skill-based questions with STAR tips (also linked from `"Prepare"` on upcoming interviews); practice notes stay in browser state only.
- **Profile photo, links & 8-item strength:** Optional photo uploads (`<= 2 MB`, JPG/PNG/WebP -> `256px` square WebP with EXIF stripped via `sharp`, hidden from recruiters by default until consented), validated HTTPS links (never server-fetched), `"Preview as recruiter"`, and an 8-item profile strength ring (`photo` and `links` remain optional for applying).
- **Saved jobs, Next best step & Quick search (`Ctrl+K`):** Candidate bookmark list (`/candidate/saved-jobs`), rule-based priority action card, and keyboard command palette.
- **One-click apply:** Confirmation dialog using saved profile details and latest uploaded resume.

## Known Limitations

- No malware scanning on uploaded resume files (file extension, MIME type, size, and magic-byte/DOCX structure are validated).
- No multi-factor authentication or email-based password reset.
- Issued offer letters cannot be withdrawn and do not expire automatically.
- In `MAIL_MODE=simulated`, emails are logged in the `notifications` table as `SIMULATED` and are not delivered to an external inbox.
