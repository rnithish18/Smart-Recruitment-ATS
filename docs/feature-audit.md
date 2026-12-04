# Feature Audit (Pre-Level 1 Inspection)

Inspected directly against `database/schema.prisma`, `shared/src/`, `backend/src/`, `backend/tests/`, `frontend/src/`, `database/delete-candidate.ts`, and `tests/e2e/` on branch `main` at commit `a1533e9`.

## Summary Counts (Pre-Implementation Baseline -> Level 1 Completed)

| Level | Done | Partly | Missing | Total |
|---|---|---|---|---|
| Level 1 (Easy — baseline -> after Level 1) | 0 -> 7 | 3 -> 0 | 4 -> 0 | 7 |
| Level 2 (Medium — baseline -> after Level 2) | 0 -> 10 | 6 -> 0 | 4 -> 0 | 10 |
| Level 3 (Harder) | 0 | 1 | 6 | 7 |
| **Total (Current: Level 1 & 2 Complete)** | **17** | **1** | **6** | **24** |

---

## Level 1 — Easy (Completed)

| # | Feature | Baseline -> Current | Code & Test Evidence |
|---|---|---|---|
| 1 | Application withdrawal by candidate with confirmation naming the job | Partly -> **Done** | `.strict()` `withdrawApplicationSchema` in `shared/src/schemas/applications.ts`, `UUID_REGEX` check in `pipelineService.ts`, dialog in `CandidateApplicationDetailPage.tsx`, verified in `backend/tests/level1.test.ts` & `tests/e2e/level1.spec.ts`. |
| 2 | Job application deadline (`closingAt`, `"Closes in N days"`, `"closing soon"` notification) | Partly -> **Done** | `formatClosingCountdown` in `shared/src/schemas/jobs.ts`, closing date input on `HrJobEditorPage.tsx`, expired apply guard in `candidateService.ts`, `"Closes in N days"` labels across job lists/detail/saved/dashboard, `"Closing soon"` bell items in `dashboardService.ts`, tested in `jobs.test.ts`, `level1.test.ts`, and `level1.spec.ts`. |
| 3 | Interview calendar download (`.ics`) for upcoming interviews | Missing -> **Done** | `backend/src/utils/ics.ts`, scoped `GET /api/me/interviews/:id/ics` & `GET /api/interviews/:id/ics` in `interviewRoutes.ts`, buttons on `CandidateInterviewsPage.tsx` & `HrInterviewsPage.tsx`, verified (`401`/`403`/`404`/`409`/`200`) in `level1.test.ts` & `level1.spec.ts`. |
| 4 | Keyboard shortcuts help dialog opened with `?` | Missing -> **Done** | `KeyboardShortcutsDialog.tsx` mounted in `App.tsx`, header button in `AppShell.tsx`, skips inputs cleanly, verified with `axe-core` in `tests/e2e/level1.spec.ts`. |
| 5 | CSV export of applications and candidates for HR (company-scoped) | Missing -> **Done** | `backend/src/utils/csv.ts` (formula-injection escaping), shared query helpers + scoped `GET /api/applications/export.csv` & `GET /api/candidates/export.csv` (no match scores), buttons in `HrPipelinePage.tsx` & `HrCandidatesPage.tsx`, verified in `level1.test.ts` & `level1.spec.ts`. |
| 6 | Duplicate resume warning using file hash (warn only, never block) | Partly -> **Done** | Active SHA-256 check in `candidateService.ts` returning non-blocking `duplicateWarning` & `isDuplicateContent`, inline amber warning & badge on `CandidateProfilePage.tsx`, verified in `level1.test.ts` & `level1.spec.ts`. |
| 7 | Copy-link button on job pages | Missing -> **Done** | `frontend/src/lib/clipboard.ts`, Copy link buttons on `PublicJobsPage.tsx` & `PublicJobDetailPage.tsx` with feedback toast, verified in `tests/e2e/level1.spec.ts`. |

---

## Level 2 — Medium (Completed)

| # | Feature | Baseline -> Current | Code & Test Evidence |
|---|---|---|---|
| 8 | Per-user notification preferences respected by outbox | Missing -> **Done** | `user_notification_preferences` table, `userAccountService.ts`, outbox suppression (`suppressed-by-user-pref`) in `notificationWorker.ts`, UI toggles on `/notifications` (`NotificationsPage.tsx`), tested in `level2.test.ts` & `level2.spec.ts`. |
| 9 | In-app notification centre page (unread count, mark read, mark all read) | Partly -> **Done** | `in_app_notifications` table, `GET /api/notifications`, `PATCH /api/notifications/:id/read` (`404` cross-user), `POST /api/notifications/read-all`, `/notifications` UI & bell link in `AppShell.tsx`, verified in `level2.test.ts` & `level2.spec.ts`. |
| 10 | Candidate self-service account deletion & JSON data export | Partly -> **Done** | `GET /api/me/data-export`, `POST /api/me/delete-account` (`password` + `DELETE MY ACCOUNT` confirmation anonymizing historical application/audit links while erasing PII/resumes/photo/alerts), Data & privacy section in `CandidateProfilePage.tsx`, tested in `level2.test.ts` & `level2.spec.ts`. |
| 11 | Multiple resume versions with label and default used by one-click apply | Partly -> **Done** | `resumes.label` & `resumes.isDefault`, `PATCH /api/me/resumes/:id`, label upload/rename/set-default controls in `CandidateProfilePage.tsx`, default preference in `PublicJobDetailPage.tsx` & `CandidateApplyPage.tsx`, tested in `level2.test.ts` & `level2.spec.ts`. |
| 12 | Forgot password & email verification using simulated email (`"Simulated, not sent"`) | Partly -> **Done** | `auth_tokens` table (SHA-256 hashed single-use short-lived tokens), rate-limited endpoints (`/api/auth/forgot-password`, `reset-password`, `verify-email/request`, `verify-email`), `/forgot-password`, `/reset-password`, `/verify-email` pages with explicit `"Simulated, not sent"` notices, tested in `level2.test.ts` & `level2.spec.ts`. |
| 13 | Light & dark theme toggle remembered per user | Missing -> **Done** | `users.themePreference`, `PATCH /api/me/theme`, CSS variable `[data-theme='dark']` + `--tile-*` tokens, `ThemeContext.tsx`, header toggles (`AppShell.tsx`, `PublicHeader.tsx`) leaving `#ats-preloader` strictly dark, 43 WCAG AA contrast checks (`contrast.test.ts`), verified in `level2.test.ts` & `level2.spec.ts`. |
| 14 | Job alerts (saved search -> in-app notifications when matching job published) | Missing -> **Done** | `job_alerts` table, `GET/POST/DELETE /api/me/job-alerts`, matching publish hook in `jobService.ts`, Job Alerts UI card in `CandidateSavedJobsPage.tsx`, tested in `level2.test.ts` & `level2.spec.ts`. |
| 15 | Candidate comparison for HR (2–3 applicants side-by-side facts, no scores/ranking) | Missing -> **Done** | Scoped `GET /api/applications/compare?ids=...` returning factual profiles & interview feedback in caller selection order (`404` cross-company, `400` `<2` or `>3`, zero scores), multi-select comparison modal in `HrPipelinePage.tsx`, verified in `level2.test.ts` & `level2.spec.ts`. |
| 16 | Rejection reason tracking for HR with fixed list; candidate sees neutral message only | Partly -> **Done** | `RejectionReasonCodeSchema` & `REJECTION_REASON_LABELS` in `shared/src/enums.ts`, internal tracking on `Application` & `ApplicationStatusHistory`, `rejectionBreakdown` in `analyticsService.ts` & `HrAnalyticsPage.tsx`, fixed select modals in `HrPipelinePage.tsx` & `HrApplicationDetailPage.tsx`, neutral candidate message asserted in `level2.test.ts`. |
| 17 | Admin audit log viewer with filters by user, action, and date | Partly -> **Done** | Server filters (`actorId`, `action`, `entityType`, `dateFrom`, `dateTo`) + distinct `filters` metadata in `adminService.ts`, filter toolbar on `AdminActivityPage.tsx`, verified in `level2.test.ts` & `level2.spec.ts`. |

---

## Level 3 — Harder

| # | Feature | Status | Code & Test Evidence | Remaining Work |
|---|---|---|---|---|
| 18 | Cover letter builder (profile + job template, editable, saved as text) | **Partly** | Plain `applications.coverNote` in [schema.prisma](file:///c:/Users/rdars/Downloads/AI/Qveto%20technology_internship/ATS/database/schema.prisma#L277). | Add saved `cover_letters` table, template generator from profile/job (no AI), CRUD API, and UI builder integrated with apply flow. |
| 19 | Career DNA (radar chart of candidate skill groups vs best-fit roles, candidate-only) | **Missing** | Checked `shared/src/` and `frontend/src/pages/`. | Add static skill-to-group map in `shared/`, candidate-only API & Recharts RadarChart page showing skill group balance and fitting roles. |
| 20 | Smart career path (static role ladders, next step & missing skills from own data) | **Missing** | Checked `shared/src/` and `frontend/src/pages/`. | Add static role ladders in `shared/`, candidate-only endpoint & interactive ladder view comparing candidate skills against next role step. |
| 21 | Resume builder (two plain templates, profile prefill, embedded-font PDF download) | **Missing** | [pdfService.ts](file:///c:/Users/rdars/Downloads/AI/Qveto%20technology_internship/ATS/backend/src/services/pdfService.ts) builds Offer Letter PDFs only. | Add two plain PDFKit templates reusing IBM Plex Sans embedded fonts, candidate endpoint `POST /api/me/resume-builder/pdf`, and UI editor. |
| 22 | Reports (PDF & Excel export of Analytics with date range shown) | **Missing** | Checked [analyticsRoutes.ts](file:///c:/Users/rdars/Downloads/AI/Qveto%20technology_internship/ATS/backend/src/routes/analyticsRoutes.ts) and [HrAnalyticsPage.tsx](file:///c:/Users/rdars/Downloads/AI/Qveto%20technology_internship/ATS/frontend/src/pages/HrAnalyticsPage.tsx). | Add scoped PDFKit analytics report + OOXML/Excel (`.xlsx` or validated SpreadsheetML/XLSX builder) endpoints showing active date range and UI export actions. |
| 23 | Admin job approval & company verification workflow (status, reason, audit) | **Missing** | Checked [schema.prisma](file:///c:/Users/rdars/Downloads/AI/Qveto%20technology_internship/ATS/database/schema.prisma), [jobRoutes.ts](file:///c:/Users/rdars/Downloads/AI/Qveto%20technology_internship/ATS/backend/src/routes/jobRoutes.ts), and [adminRoutes.ts](file:///c:/Users/rdars/Downloads/AI/Qveto%20technology_internship/ATS/backend/src/routes/adminRoutes.ts). | Add approval/verification status + reason fields, publish guard or review queue endpoints for Admin, audit log entries, and Admin/HR UI. |
| 24 | Recruiter & candidate messaging per application (text-only, rate/length limited, report button, scoped, polling) | **Missing** | Checked [schema.prisma](file:///c:/Users/rdars/Downloads/AI/Qveto%20technology_internship/ATS/database/schema.prisma), [pipelineRoutes.ts](file:///c:/Users/rdars/Downloads/AI/Qveto%20technology_internship/ATS/backend/src/routes/pipelineRoutes.ts), and application detail pages. | Add `application_messages` & reports schema, rate-limited text-only endpoints with strict `401`/`403`/`404` checks, polling UI on candidate/HR application pages, and report action. |
