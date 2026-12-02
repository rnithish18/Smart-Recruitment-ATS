# Week 1 Plan: Requirements, Architecture, Data Model, Auth, Design System, Dashboards

Reference: `PROJECT_SPEC.md` Section 14 (Week 1) and `AGENTS.md`.

## Goals
1. Complete Week 1 architecture and design documentation (`docs/requirements.md`, `docs/user-journeys.md`, `docs/wireframes/`, `docs/route-map.md`, `docs/api.md`, `docs/er-diagram.md`, `docs/permission-matrix.md`).
2. Initialize Git repository (`main` branch, then `week-1` feature branch), npm workspaces (`shared`, `backend`, `frontend`), `docker-compose.yml` (kept working for Docker users), `.env.example`, ESLint, Prettier, TypeScript strict configs, Vitest, Playwright, and GitHub Actions CI.
3. Implement full PostgreSQL schema in `database/schema.prisma`, initial migrations in `database/migrations/` (including raw SQL check constraints, case-insensitive email index, and `sessions` table), and idempotent seed script `database/seed/` covering two companies, staff, 30 candidates with sample PDF resumes, 10 jobs, ~60 applications, interviews, offers, onboarding tasks, and notifications.
4. Implement authentication and authorization vertical slice:
   - `GET /api/health`
   - `GET /api/auth/csrf`, `GET /api/auth/me`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/change-password`
   - `GET /api/dashboard/hr`, `GET /api/admin/overview`, `GET /api/me/overview` (candidate dashboard summary)
   - Argon2id password hashing, PostgreSQL sessions (`connect-pg-simple`), 8h idle / 24h absolute timeout, session rotation on sign-in, rate limiting, `csrf-sync`, `helmet`, company/role middleware, forced password change guard.
   - Integration tests (Supertest + Vitest against `ats_test`) proving auth, CSRF, rate limits, role isolation, and cross-company isolation.
5. Implement design tokens (exact CSS variables from `AGENTS.md`), self-hosted IBM Plex Sans & IBM Plex Mono via `@fontsource`, all base UI components in `frontend/src/components/ui/`, and `/styleguide` (dev-only route). Verify `/styleguide` in browser at 1440px and 390px before building role dashboards.
6. Build app shell (232px sidebar, responsive drawer < 1024px), auth screens (`/login`, `/register`, `/change-password`), error pages (`/403`, `/404`), and first real-data version of Candidate (`/candidate`), HR (`/hr`), and Admin (`/admin`) dashboards.

## Verification ("Done when" proof)
- Fresh clone / setup runs by following `README.md`.
- Each role (`CANDIDATE`, `HR`, `ADMIN`) reaches its own area and is refused elsewhere (403/redirect), verified by API tests and Playwright browser checks at 1440px and 390px.
- `npm run db:seed` runs idempotently and populates valid data.
- `npm run lint`, `npm run typecheck`, and `npm test` pass with zero errors.
- `/styleguide` and all Week 1 screens checked in browser with screenshots saved in `docs/screenshots/`.
