# Autonomous Build Progress

Last updated: 2026-12-02 09:06 IST

## Current Status
- **Week 1:** Completed and verified. Merging `week-1` to `main`, starting Week 2 next.

## Completed (Week 1)
- Planned Week 1 in `docs/plans/week-1.md`.
- Provisioned PostgreSQL 17 role `ats_app` and databases `ats_dev` and `ats_test` (using local PostgreSQL 17 and `MAIL_MODE=simulated`; `docker-compose.yml` also included for Docker users).
- Wrote Week 1 architecture docs: `docs/requirements.md`, `docs/user-journeys.md`, `docs/wireframes/README.md`, `docs/route-map.md`, `docs/api.md`, `docs/er-diagram.md`, `docs/permission-matrix.md`.
- Scaffolded npm workspaces (`shared`, `backend`, `frontend`), ESLint, Prettier, TypeScript strict configs, Vitest, Playwright, `.env.example`, `README.md`, and GitHub Actions CI.
- Built full Prisma schema (`database/schema.prisma`), initial migration (`20261202030709_init`) with SQL check constraints and case-insensitive unique email index, idempotent seed script (`database/seed/seed.ts`), and `database/check-integrity.ts`.
- Implemented auth API (`csrf`, `me`, `register`, `login`, `logout`, `change-password`), session store (`connect-pg-simple` with 8h idle / 24h absolute timeout and sign-in rotation), argon2id hashing, `csrf-sync`, `helmet`, rate limiting, and role/company guards.
- Built design tokens (`frontend/src/styles/tokens.css`), self-hosted IBM Plex Sans & Mono, all 17 UI components in `frontend/src/components/ui/`, `/styleguide`, auth pages, error pages, app shells, and real-data dashboards for Candidate, HR, and Admin.
- Verified in Chromium at 1440px and 390px with screenshots saved in `docs/screenshots/`.

## Commands Run & Results (Week 1)
- `npm run db:migrate` -> Applied `20261202030709_init` to `ats_dev` and `ats_test` (exit 0).
- `npm run db:seed` -> Seeded 2 companies, 6 staff, 30 candidates, 10 jobs, 61 applications (exit 0).
- `npm run check:integrity` -> `Data integrity check passed: 0 issues found.` (exit 0).
- `npm run lint` -> 0 errors (2 fast-refresh warnings).
- `npm run typecheck` -> Passed across `shared`, `backend`, `frontend` (exit 0).
- `npm run build` -> Built `shared`, `backend`, `frontend` (exit 0).
- `npm test` -> `shared` (3/3), `backend` (6/6), `frontend` (1/1) passed (exit 0).
- `npx playwright test tests/e2e/week1.spec.ts` -> 1 passed (7.2s), 0 console errors, 0 horizontal overflow at 390px.

## Next
- **Week 2:** Plan in `docs/plans/week-2.md` and build jobs (CRUD, publish/close/archive, public job board), candidate profile + resume upload (PDF/DOCX signature validation), application submission, candidate search & filters with pagination, pipeline board & table with optimistic-locking transitions, and `docs/status-transitions.md`.
