# Test Report

Date: 2026-12-03
Environment: Windows 11, Node.js `v26.14.0`, PostgreSQL 17 (`ats_dev` and `ats_test`), `MAIL_MODE=simulated`.

## Summary

| Suite | Command | Result | Details |
|---|---|---|---|
| ESLint | `npm run lint` | Passed | 0 errors (4 React fast-refresh warnings) |
| TypeScript | `npm run typecheck` | Passed | `shared`, `backend`, `frontend` strict mode |
| Production build | `npm run build` | Passed | `shared`, `backend`, `frontend` built cleanly |
| Shared unit tests | `npm run test --workspace=shared` | Passed | 5 files, 17 tests (`transitions`, `matching`, `resumeCheck`, `auth` schemas, `week3` schemas) |
| Backend unit & API integration tests | `npm run test --workspace=backend` | Passed | 9 files, 27 tests (`part4` match & resume check + role guards, `resumeParser` PDF/DOCX extraction, `analytics`, 7-actor `permissions`, `auth`, `week2`, `week3`, `pdf` `₹` glyph, `fileCheck`) |
| Frontend unit & contrast tests | `npm run test --workspace=frontend` | Passed | 2 files, 22 tests (`contrast.test.ts` 21 WCAG AA colour/ring checks + `Badge`) |
| Playwright E2E + axe-core (`ats_test`) | `npm run test:e2e` | Passed | 5 specs (`full-lifecycle`, `part4`, `week1`, `week2`, `week3`) at 1440px and 390px against isolated `ats_test`, 0 console errors, 0 critical/serious axe violations |
| Data integrity (`ats_dev`) | `npm run check:integrity` | Passed | 0 issues found across clean seeded data (10 jobs, 30 candidates, 61 applications) |

## Access-Control Matrix & Candidate Isolation (`permissions.test.ts` & `part4.test.ts`)
- Tested 7 actors (`visitor`, `cand1`, `cand2`, `hrA`, `adminA`, `hrB`, `adminB`) across 10 core endpoint categories (70 assertions) returning strict `401`, `403`, and `404` isolation.
- Verified candidate-only Part 4 endpoints (`GET /api/me/recommended-jobs`, `GET /api/me/jobs/:jobId/match`, `POST /api/me/resumes/:id/analysis`) return `401` to visitors, `403` to HR and Admin, and `404` when one candidate requests another candidate's resume or a non-published job.
- Confirmed Smart Match scores never appear on HR/Admin `/api/applications` or `/api/applications/:id` payloads.
