# Feature Audit (Pre-Level 1 Inspection)

Inspected directly against `database/schema.prisma`, `shared/src/`, `backend/src/`, `backend/tests/`, `frontend/src/`, `database/delete-candidate.ts`, and `tests/e2e/` on branch `main` at commit `a1533e9`.

## Summary Counts (Pre-Implementation Baseline -> Level 1 Completed)

| Level | Done | Partly | Missing | Total |
|---|---|---|---|---|
| Level 1 (Easy — baseline -> after Level 1) | 0 -> 7 | 3 -> 0 | 4 -> 0 | 7 |
| Level 2 (Medium — baseline -> after Level 2) | 0 -> 10 | 6 -> 0 | 4 -> 0 | 10 |
| Level 3 (Harder — baseline -> after Level 3) | 0 -> 7 | 1 -> 0 | 6 -> 0 | 7 |
| **Total (Current: Level 1, 2 & 3 Complete)** | **24** | **0** | **0** | **24** |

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

## Level 3 — Harder (Completed)

| # | Feature | Baseline -> Current | Code & Test Evidence |
|---|---|---|---|
| 18 | Cover letter builder (profile + job template, editable, saved as text) | Partly -> **Done** | `cover_letters` table, deterministic `buildCoverLetterDraft` (`shared/src/coverLetter.ts`), candidate-only API (`/api/me/cover-letters*`), editor UI on `/candidate/career` & cover-letter loader inside `CandidateApplyPage.tsx`, tested in `level3.test.ts` & `level3.spec.ts`. |
| 19 | Career DNA (radar chart of candidate skill groups vs best-fit roles, candidate-only) | Missing -> **Done** | Static 6-group classifier `buildCareerDnaAnalysis` (`shared/src/careerDna.ts`), candidate-only `GET /api/me/career-dna` (`403` staff), Recharts `RadarChart` + accessible table toggle on `/candidate/career` (`CandidateCareerPage.tsx`), tested in `level3.test.ts` & `level3.spec.ts`. |
| 20 | Smart career path (static role ladders, next step & missing skills from own data) | Missing -> **Done** | Static `CAREER_LADDERS` & `buildCareerPathRecommendation` (`shared/src/careerPath.ts`), candidate-only `GET /api/me/career-path`, ladder comparison showing current/next steps & missing skills on `/candidate/career`, tested in `level3.test.ts` & `level3.spec.ts`. |
| 21 | Resume builder (two plain templates, profile prefill, embedded-font PDF download) | Missing -> **Done** | Two plain layouts (`classic`, `compact`) using embedded IBM Plex Sans fonts in `pdfService.ts` (`generateResumeBuilderPdfBuffer`), `POST /api/me/resume-builder/pdf`, profile-prefilled editor UI on `/candidate/career`, verified in `level3.test.ts` & `level3.spec.ts`. |
| 22 | Reports (PDF & Excel export of Analytics with date range shown) | Missing -> **Done** | Pure OOXML `.xlsx` generator (`backend/src/utils/xlsx.ts`), PDF report builder (`pdfService.ts`), `GET /api/analytics/export.pdf` & `GET /api/analytics/export.xlsx` including active `dateRange`, export buttons & date-window indicator in `HrAnalyticsPage.tsx`, verified in `level3.test.ts` & `level3.spec.ts`. |
| 23 | Admin job approval & company verification workflow (status, reason, audit) | Missing -> **Done** | `CompanyVerificationStatus` & `JobApprovalStatus` enums, Admin-only `PATCH /api/admin/company/verification`, `GET /api/admin/jobs`, `POST /api/admin/jobs/:id/approval`, HR `POST /api/jobs/:id/submit-approval`, `409` publish guards in `jobService.ts`, full `ActivityLog` trail, UI in `AdminCompanyPage.tsx`, `HrJobsPage.tsx`, & `HrJobEditorPage.tsx`, tested in `level3.test.ts` & `level3.spec.ts`. |
| 24 | Recruiter & candidate messaging per application (text-only, rate/length limited, report button, scoped, polling) | Missing -> **Done** | `application_messages` table, `messageService.ts`, `messageRateLimiter` (`15/min`), `2000`-char Zod limit, scoped candidate & staff endpoints (`401/403/404`), report dialog logging `APPLICATION_MESSAGE_REPORTED` in `ActivityLog`, 10s polling `<ApplicationMessagesCard />` on `CandidateApplicationDetailPage.tsx` & `HrApplicationDetailPage.tsx`, tested in `level3.test.ts` & `level3.spec.ts`. |

---

## Roadmap Audit — Parts 1 to 9 (Pre-Implementation Baseline)

Items from prior Levels 1–3 that are already complete are marked **Done** with file/test proof and are preserved as-is; **Partly** and **Missing** items drive the implementation commits below.

| Part | Requirement | Status | Proof / Observed Baseline |
|---|---|---|---|
| **Part 1 — Shell** | Sidebar top (`56px` logo, `"Smart Recruitment ATS"`, `"Hire Smarter. Grow Faster."` tagline) | **Partly** | `BrandLogo.tsx` is `40px` (`h-10 w-10`) and `AppShell.tsx:272` renders role/company subtitle rather than the `"Hire Smarter. Grow Faster."` tagline. |
| Part 1 | Collapsible icon-only sidebar remembered per user, tooltips, keyboard accessible | **Missing** | `AppShell.tsx:331` locks desktop sidebar to `248px` (`lg:w-[248px]`) with no collapse state or user persistence. |
| Part 1 | User card at bottom with menu and sign out | **Partly** | `AppShell.tsx:304-324` shows user summary + standalone Sign out button rather than a menu trigger in the bottom card (top bar already has user menu). |
| Part 1 | Top bar (`Ctrl+K` search pill, bell with unread count, theme toggle, primary action button) | **Done** | `AppShell.tsx:365-426`, `QuickSearchDialog.tsx`, `/api/notifications`, `ThemeContext.tsx`. |
| Part 1 | Soft page transitions (`150ms`), card hover lift, animated progress rings, reduced-motion support | **Partly** | `index.css` & `CompletionRing.tsx` implement card lift, ring animation, and `prefers-reduced-motion`; shell main content wrapper lacks explicit 150ms route transition. |
| Part 1 | Route code-splitting with lazy loading (`< 500 kB` main JS chunk) & lazy images | **Missing** | `App.tsx` eagerly imports all routes; baseline Vite build produces `dist/assets/index-JHh0cmip.js` at `1,371.75 kB` (`gzip: 383.55 kB`). |
| Part 1 | Stat tile 7-day real-data sparklines & period delta only when `>= 5` previous data points | **Missing** | `StatTile.tsx` renders value, sublabel, and icon chip only. |
| **Part 2 — Candidate Dashboard** | Welcome banner with original SVG (skyline, laptop, rocket) & `"Explore jobs"` CTA | **Partly** | `CandidateDashboardPage.tsx:212-225` uses compact `GreetingIllustration` without skyline/rocket SVG or in-banner `"Explore jobs"` button. |
| Part 2 | Candidate stat tiles & `"Complete your profile"` ring + missing items | **Done** | `CandidateDashboardPage.tsx:249-290` and `dashboardService.ts` (`computeProfileStrength`). |
| Part 2 | Latest application progress ring + stage list | **Missing** | Shows applications table only; no visual latest-application ring + stage breakdown. |
| Part 2 | Upcoming interview card with `"View details"` | **Partly** | `CandidateDashboardPage.tsx` lists upcoming interviews without per-card `"View details"` link. |
| Part 2 | Recent activity timeline from real events | **Missing** | No real event timeline fetched or displayed on `CandidateDashboardPage.tsx`. |
| Part 2 | `"Career insights"` card (`>= 60%` matching open jobs count, common missing skill, no cross-candidate comparison) | **Missing** | Neither `dashboardService.ts` nor `CandidateDashboardPage.tsx` computes open-job insights yet. |
| **Part 3 — Browse & Saved Jobs** | Filters (keyword, location, department, salary range, experience, work mode, employment type) & sort (`newest`, `closingSoon`, `bestMatch`) | **Partly** | `jobService.ts` & `PublicJobsPage.tsx` filter keyword, department, location, work mode, and employment type; missing salary range, experience filter, and sort selector. |
| Part 3 | Job cards with salary, closing countdown & match badge | **Done** | `PublicJobsPage.tsx` renders salary, `formatClosingCountdown`, and `SmartMatch` badges. |
| Part 3 | Job Detail expandable description, similar jobs (`department` or `>= 40%` skill overlap), skill comparison | **Partly** | `PublicJobDetailPage.tsx` renders required-skill comparison; missing collapsible description toggle and similar jobs list. |
| Part 3 | Saved Jobs filters (location, department), `"Closed"`/`"Expired"` badge, factual 2–3 job comparison | **Partly** | `/api/me/saved-jobs` filters out closed jobs; missing location/department filters, expired/closed badges, and 2–3 saved jobs comparison table. |
| **Part 4 — My Applications** | Banner & status tabs (`Applied`, `Under review`, `Shortlisted`, `Interview`, `Offered`, `Rejected`, `Withdrawn`) | **Partly** | `CandidateApplicationsPage.tsx` lacks banner and uses `Screening` / `Selected` / grouped `Closed` tabs instead of explicit mapped tabs. |
| Part 4 | Salary chips on rows & visual stage stepper on detail | **Partly** | No salary chips in `CandidateApplicationsPage.tsx` rows and no visual stage stepper in `CandidateApplicationDetailPage.tsx`. |
| Part 4 | `"Application insights"` panel (`"Not enough data"` when `< 5`) | **Missing** | No application insights summary in `/api/me/applications` or UI. |
| Part 4 | `"Download details"` PDF for candidate application (no internal reasons) | **Missing** | `pdfService.ts` does not yet generate application detail PDFs. |
| Part 4 | Closing deadline & `"no update in 14 days"` notification reminders | **Partly** | `dashboardService.ts:199` syncs closing-soon saved job reminders; 14-day stale-application reminders are missing. |
| **Part 5 — My Interviews** | Banner & counts (`Upcoming`, `Completed`, `Rescheduled`) | **Missing** | `CandidateInterviewsPage.tsx` has no banner or counters. |
| Part 5 | Keyboard-accessible month calendar with day dots + list view | **Partly** | `HrInterviewsPage.tsx` has month/week/list views; `CandidateInterviewsPage.tsx` is list-only. |
| Part 5 | Countdown (`"in X days Y hours"`), Join button, interviewer name & role | **Partly** | `CandidateInterviewsPage.tsx` shows link text + ICS download; omits countdown string, dedicated Join CTA, and interviewer names/roles. |
| Part 5 | Per-interview preparation checklist & past interviews list | **Missing** | No `interview_preparation_checklists` model or grouped past interviews section. |
| Part 5 | Candidate `"View feedback"` gated by HR `"Share a short summary with the candidate"` toggle | **Missing** | `InterviewFeedback` stores private HR `rating`/`recommendation`/`notes` only; no candidate-safe shared summary flag or field. |
| Part 5 | `24h` & `1h` before interview reminders in Notification Centre | **Missing** | Bell only shows upcoming list; no persisted `24h` / `1h` reminder entries. |
| **Part 6 — Onboarding** | Task-driven stepper (`Offer accepted`, `Documents`, `Verification`, `Forms`, `Welcome`) | **Missing** | `CandidateOnboardingPage.tsx` renders task checkboxes only. |
| Part 6 | Private document upload (ID proof, education cert, signature check, 5 MB, authorized download) & synthetic note | **Missing** | No `onboarding_documents` table, routes, or upload/download UI. |
| Part 6 | HR verification (`Verify` / `Request re-upload` with reason) & Employee info form + approval | **Missing** | `HrOnboardingPage.tsx` lacks document verification and employee info review panels. |
| Part 6 | Completion %, pending reminders, welcome message, completion certificate PDF, bank-detail exclusion decision | **Partly** | Task % bar exists in `CandidateOnboardingPage.tsx`; welcome state, reminders, certificate PDF, and `decisions.md` bank-exclusion entry are missing. |
| **Part 7 — Profile** | Structured CRUD sections (Education, Work experience, Projects, Certifications) | **Missing** | `candidate_profiles` stores headline, city, phone, skills, and links only. |
| Part 7 | Authorized inline PDF resume preview (`Content-Disposition: inline`; DOCX stays download-only) | **Missing** | Resume download endpoint always serves attachment download. |
| Part 7 | `"Career readiness score"` with visible `50% / 30% / 20%` formula | **Missing** | Only 8-item Profile Strength is implemented. |
| **Part 8 — Career Tools** | Career Hub tiles incl. **Job Market Insights** (real published open jobs) & `"Search: ..."` phrases | **Partly** | Career DNA, Path, Cover Letters, and Resume Builder exist on `CandidateCareerPage.tsx`; Hub tiles, real-data Job Market Insights, and explicit `"Search: ..."` skill suggestions are missing. |
| Part 8 | Interview Practice modes (`General`, `Technical`, `Behavioural`, `Resume`), difficulty, company context, STAR tips, timer, checklist, browser history | **Partly** | `CandidatePracticePage.tsx` supports job selector + STAR notes in component state; lacks mode selector, Resume mode, difficulty, timer, self-checklist, and `localStorage` session history. |
| **Part 9 — SEO & Perf** | Public `<title>`, `<meta description>`, canonical URL, Open Graph, JSON-LD `JobPosting` (open published only) | **Missing** | Static `<title>` in `index.html`; no dynamic meta/JSON-LD injection on public job pages. |
| Part 9 | Backend `GET /sitemap.xml` & `GET /robots.txt` with zero private data | **Missing** | Neither endpoint exists in `backend/src/app.ts`. |
| Part 9 | `EXPLAIN` query index audit + Prisma migration, universal pagination, `1440px`/`390px` light+dark axe scans | **Partly** | Core lists paginate and core tables have single-column indexes; `EXPLAIN` audit + composite indexes + full light/dark axe scans for all new screens remain. |
