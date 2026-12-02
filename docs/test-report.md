# Test Report

Date: 2026-12-02
Environment: Windows 11, Node.js `v26.14.0`, PostgreSQL 17 (`ats_dev` and `ats_test`), `MAIL_MODE=simulated`.

## Summary

| Suite | Command | Result | Details |
|---|---|---|---|
| ESLint | `npm run lint` | Passed | 0 errors (3 React fast-refresh warnings) |
| TypeScript | `npm run typecheck` | Passed | `shared`, `backend`, `frontend` strict mode |
| Production build | `npm run build` | Passed | `shared`, `backend`, `frontend` built cleanly |
| Shared unit tests | `npm run test --workspace=shared` | Passed | 3 files, 10 tests (`transitions`, `auth` schemas, `week3` template placeholders) |
| Backend unit & API integration tests | `npm run test --workspace=backend` | Passed | 7 files, 19 tests (auth, CSRF, role guards, jobs, resume signatures, optimistic locking, PDF `₹` glyph, interviews, outbox retries, offers, onboarding, analytics, 7-actor permission matrix) |
| Frontend component tests | `npm run test --workspace=frontend` | Passed | 1 file, 1 test (`StageBadge`) |
| Playwright E2E + axe-core | `npm run test:e2e` | Passed | 4 specs (`week1`, `week2`, `week3`, `full-lifecycle`) at 1440px and 390px with 0 console errors and 0 critical/serious axe violations |
| Data integrity | `npm run check:integrity` | Passed | 0 issues found across `ats_dev` |

## Access-Control Matrix Coverage (`backend/tests/permissions.test.ts`)
Tested 7 actors (`visitor`, `cand1`, `cand2`, `hrA`, `adminA`, `hrB`, `adminB`) across 10 protected endpoint categories (70 assertions):
- Cross-company reads return `404` (`GET /api/jobs/:id`, `GET /api/applications/:id`, `GET /api/applications/:id/resume`, `POST /api/offer-templates/:id/approve`).
- Cross-candidate reads return `404` (`GET /api/me/resumes/:id/file`, `GET /api/me/applications/:id`).
- Role-restricted endpoints return `403` for unauthorized roles (`ADMIN` routes refused to `HR`/`CANDIDATE`; template approval refused to `HR`; staff routes refused to `CANDIDATE`) and `401` (or `403` for CSRF-protected writes) for unauthenticated visitors.
