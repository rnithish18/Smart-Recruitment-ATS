# Test Report

Date: 2026-12-03
Environment: Windows 11, Node.js `v22+` / npm, PostgreSQL 17 (`ats_dev` and `ats_test`), `MAIL_MODE=simulated`.

## Summary

| Suite | Command | Result | Details |
|---|---|---|---|
| ESLint | `npm run lint` | Passed | 0 errors (5 React fast-refresh warnings) |
| TypeScript | `npm run typecheck` | Passed | `shared`, `backend`, `frontend` strict mode |
| Production build | `npm run build` | Passed | `shared`, `backend`, `frontend` built cleanly |
| Shared unit tests | `npm run test --workspace=shared` | Passed | 7 files, 26 tests (`transitions`, `matching`, `resumeCheck`, `candidateStrength` 8-item formula & Next Best Step priority, `auth`/`week3`/`links` URL validation) |
| Backend unit & API integration tests | `npm run test --workspace=backend` | Passed | 10 files, 31 tests (`profilePhotoAndLinks` size/signature/EXIF stripping/privacy/saved jobs, `fileCheck` 256px WebP EXIF stripping, `part4`, `resumeParser`, `analytics`, 7-actor `permissions`, `auth`, `week2`, `week3`, `pdf` `₹` glyph) |
| Frontend unit & contrast tests | `npm run test --workspace=frontend` | Passed | 2 files, 29 tests (`contrast.test.ts` 28 WCAG AA colour/placeholder/tile checks + `Badge`) |
| Playwright E2E + axe-core (`ats_test`) | `npm run test:e2e` | Passed | 5 specs (`full-lifecycle`, `part4`, `week1`, `week2`, `week3`) at 1440px and 390px against isolated `ats_test`, 0 console errors, 0 critical/serious axe violations |
| Data integrity (`ats_dev`) | `npm run check:integrity` | Passed | 0 issues found across clean seeded data (10 jobs, 30 candidates, 61 applications) |

## Access-Control Matrix & Candidate Isolation (`permissions.test.ts`, `part4.test.ts` & `profilePhotoAndLinks.test.ts`)
- Tested 7 actors (`visitor`, `cand1`, `cand2`, `hrA`, `adminA`, `hrB`, `adminB`) across 13 endpoint categories returning strict `401`, `403`, and `404` isolation.
- Verified candidate-only Part 4 endpoints (`GET /api/me/recommended-jobs`, `GET /api/me/jobs/:jobId/match`, `POST /api/me/resumes/:id/analysis`) and Saved Jobs (`GET/POST/DELETE /api/me/saved-jobs*`) return `401` to visitors, `403` to HR and Admin, and `404` for cross-candidate or non-published job IDs.
- Verified profile photo security (`POST/GET/DELETE /me/photo`, `PATCH /me/photo-visibility`, `GET /candidates/:id/photo`): renamed `.exe` rejected (`415`), >2 MB rejected (`413`), EXIF stripped on 256x256 WebP output, `Cache-Control: private, no-store` + `X-Content-Type-Options: nosniff` headers sent, own-company HR sees `404` until `showPhotoToRecruiters` is turned on, and other-company HR always receives `404`.
- Confirmed Smart Match scores never appear on HR/Admin `/api/applications` or `/api/applications/:id` payloads.
