# Test Report

Date: 2026-12-04
Environment: Windows 11, Node.js `v22+` / npm, PostgreSQL 17 (`ats_dev` and `ats_test`), `MAIL_MODE=simulated`.

## Summary (Post Level 3 Verification Run)

| Suite | Command | Result | Details |
|---|---|---|---|
| ESLint | `npm run lint` | Passed | 0 errors (7 React fast-refresh warnings) |
| TypeScript | `npm run typecheck` | Passed | `shared`, `backend`, `frontend` strict mode |
| Production build | `npm run build` | Passed | `shared`, `backend`, `frontend` built cleanly |
| Shared unit tests | `npm run test --workspace=shared` | Passed | 10 files, 34 tests (`transitions`, `matching`, `resumeCheck`, `candidateStrength`, `auth`, `week3`, `links`, `jobs`, `level2`, `level3`: Cover Letter draft, Career DNA, Career Path, strict Level 3 schemas) |
| Backend unit & API integration tests | `npm run test --workspace=backend` | Passed | 13 files, 51 tests (`auth`, `week2`, `week3`, `permissions` 7-actor matrix, `part4`, `profilePhotoAndLinks`, `level1` 5 tests, `level2` 9 tests, `level3` 6 tests, `analytics`, `pdf`, `resumeParser`, `fileCheck`) |
| Frontend unit & contrast tests | `npm run test --workspace=frontend` | Passed | 2 files, 48 tests (`contrast.test.ts` 47 WCAG AA light & dark colour/tile/placeholder/focus checks + `Badge.test.tsx`) |
| Playwright E2E + axe-core (`ats_test`) | `npm run test:e2e` | Passed | 9 specs (`full-lifecycle`, `level1`, `level2`, `level3`, `loader`, `part4`, `week1`, `week2`, `week3`) at 1440px and 390px against isolated `ats_test`, 0 console errors, 0 critical/serious axe violations |
| Data integrity (`ats_dev`) | `npm run check:integrity` | Passed | 0 issues found across clean seeded data (2 companies, 6 staff, 30 candidates, 10 jobs, 61 applications) |

## Verification Coverage Highlights

### Access Control & Privacy (`permissions.test.ts`, `profilePhotoAndLinks.test.ts`, `level1/2/3.test.ts`)
- **7-actor tenant isolation:** Visitor (`401`), cross-candidate (`404`), and cross-company (`404`) checks enforced across jobs, applications, resumes, profile photos, notifications, job alerts, cover letters, applicant comparison, job approvals, and per-application messages.
- **Role boundaries:** Staff receive `403` on candidate-only endpoints (`/api/me/*`, `career-dna`, `career-path`, `cover-letters`, `resume-builder/pdf`, `data-export`, `delete-account`); HR receives `403` on Admin governance (`/api/admin/company/verification`, `/api/admin/jobs/:id/approval`, `/api/admin/activity`); Candidates receive `403` on analytics exports and applicant comparisons.
- **Zero score leaks & internal rejection privacy:** `/api/applications`, `/api/applications/compare`, `/api/applications/export.csv`, and `/api/candidates/export.csv` never expose candidate match scores or rankings; `rejectionReasonCode` and internal rejection notes remain hidden on candidate payloads (`/api/me/applications/:id`).

### Security, Validation & Lifecycle Guarantees
- **Auth tokens (`level2.test.ts`):** Password reset and email verification tokens are SHA-256 hashed in `auth_tokens`, expire automatically, fail on reuse (`400`), invalidate active sessions on password reset (`401` checked against old session), and clearly label simulated emails `"Simulated, not sent"`.
- **Self-deletion & JSON export (`level2.test.ts`):** Candidate export omits `passwordHash`; account deletion requires current password and `"DELETE MY ACCOUNT"`, removes PII/resumes/photo/alerts/cover letters, destroys sessions (`401`), and preserves de-identified application audit records.
- **Exports & Timezones (`level1/3.test.ts`):** CSV exports neutralize spreadsheet formulas; `.ics` endpoints serve valid RFC 5545 calendars and return `409` on cancelled interviews; `.pdf` resume/analytics and `.xlsx` OpenXML exports embed IBM Plex Sans (`₹` tested) and format reporting ranges accurately in company timezone (`Asia/Kolkata`).
- **Approvals & Rate-limited Messaging (`level3.test.ts`):** Pending/unverified/changes-requested jobs return `409` on publish until Verified/Approved by Admin; text-only application messages enforce `2000`-char Zod limits (`400`), `15/min` rate limits (`429`), and audit-logged report flags.

### Accessibility & Responsive UI (`level1/2/3.spec.ts`, `loader.spec.ts`, `contrast.test.ts`)
- Startup `#ats-preloader` hides after React hydration, passes `axe-core`, respects `prefers-reduced-motion`, never blocks keyboard `Tab`, and remains dark across both light and dark UI themes.
- Light and dark theme CSS tokens verified across 47 automated contrast assertions (`>= 4.5:1` text, `>= 3.0:1` UI borders/focus rings) and in live Playwright `axe-core` WCAG 2.2 AA scans at `1440px` and `390px` with zero horizontal overflow.
