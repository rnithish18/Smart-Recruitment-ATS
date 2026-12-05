# Test Report

Date: 2026-12-05
Environment: Windows 11, Node.js `v22+` / npm, PostgreSQL 17 (`ats_dev` and `ats_test`), `MAIL_MODE=simulated`.

## Summary (Post Roadmap Complete Verification Run)

| Suite | Command | Result | Details |
|---|---|---|---|
| ESLint | `npm run lint` | Passed | 0 errors (6 React fast-refresh warnings) |
| TypeScript | `npm run typecheck` | Passed | `shared`, `backend`, `frontend` strict mode |
| Production build | `npm run build` | Passed | `shared`, `backend`, `frontend` built cleanly (`index` entry JS reduced from `1,371.75 kB` to `364.98 kB` / `114.93 kB` gzip) |
| Shared unit tests | `npm run test --workspace=shared` | Passed | 10 files, 34 tests (`transitions`, `matching`, `resumeCheck`, `candidateStrength`, `auth`, `week3`, `links`, `jobs`, `level2`, `level3`) |
| Backend unit & API integration tests | `npm run test --workspace=backend` | Passed | 14 files, 58 tests (`auth`, `week2`, `week3`, `permissions` 7-actor matrix, `part4`, `profilePhotoAndLinks`, `level1` 5 tests, `level2` 9 tests, `level3` 6 tests, `roadmapComplete` 7 tests, `analytics`, `pdf`, `resumeParser`, `fileCheck`) |
| Frontend unit & contrast tests | `npm run test --workspace=frontend` | Passed | 2 files, 48 tests (`contrast.test.ts` 47 WCAG AA light & dark colour/tile/placeholder/focus checks + `Badge.test.tsx`) |
| Playwright E2E + axe-core (`ats_test`) | `npm run test:e2e` | Passed | 10 specs (`full-lifecycle`, `level1`, `level2`, `level3`, `loader`, `part4`, `roadmap-complete`, `week1`, `week2`, `week3`) at 1440px and 390px across light & dark themes against isolated `ats_test`, 0 console errors, 0 critical/serious axe violations |
| Data integrity (`ats_dev`) | `npm run check:integrity` | Passed | 0 issues found across clean seeded data (2 companies, 6 staff, 30 candidates, 10 jobs, 61 applications) |

## Verification Coverage Highlights

### Access Control & Privacy (`permissions.test.ts`, `profilePhotoAndLinks.test.ts`, `level1/2/3.test.ts`, `roadmapComplete.test.ts`)
- **7-actor tenant isolation & ownership:** Visitor (`401`/`403` CSRF), cross-candidate (`404`), and cross-company (`404`) checks enforced across jobs, applications, resumes, inline PDF preview, profile Education/Experience/Projects/Certifications sections, onboarding documents/forms, interview prep checklists, HR shared interview summaries, job alerts, cover letters, applicant comparison, and messages.
- **Role boundaries:** Staff receive `403` on candidate-only endpoints (`/api/me/*`, `career-dna`, `career-path`, `market-insights`, `skill-gaps`, `practice-context`, `cover-letters`, `resume-builder/pdf`, `data-export`, `delete-account`); Candidates receive `403` on onboarding review, shared interview summary toggle, analytics exports, and applicant comparisons; HR receives `403` on Admin governance.
- **Zero internal leaks & bank-detail exclusion:** Application PDFs (`GET /api/me/applications/:id/pdf`) omit internal rejection reasons and panel feedback; candidate `GET /api/me/interviews` returns `sharedSummary` only when HR enables `shareWithCandidate` and never exposes ratings, recommendations, or internal notes; strict onboarding forms reject unknown/bank fields with `400`.

### Security, Validation & Lifecycle Guarantees
- **File uploads & preview headers (`roadmapComplete.test.ts`):** Onboarding ID/education uploads enforce `<= 5 MB` PDF/JPG/PNG magic-byte checks (`415` on forged payloads), authorized download (`404` across companies/candidates), and `409` gate on `/certificate.pdf` until verified and approved. Resume `/file?inline=1` sets `inline` + `frame-ancestors 'self'` for PDF only while keeping DOCX strictly `attachment`.
- **SEO & PostgreSQL performance:** `GET /robots.txt` and `GET /sitemap.xml` expose only open published jobs (zero drafts, private routes, or emails); JSON-LD `JobPosting` renders on open job details; PostgreSQL `EXPLAIN` verified index scans across new and composite indexes.

### Accessibility & Responsive UI (`roadmap-complete.spec.ts`, `loader.spec.ts`, `contrast.test.ts`)
- `Checkbox.tsx` forwards `aria-label` cleanly on label-less task checkboxes (`button-name` 0 violations), transform-only `.saas-card` entrance preserves full contrast during async hydration, desktop-only `lg:` sidebar width/padding transitions eliminate transient `390px` horizontal overflow, and `axe-core` WCAG 2.2 AA scans pass across light & dark themes at `1440px` and `390px`.
