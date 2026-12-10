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

## Roadmap Audit — Parts 1 to 9 (Completed Verification Record)

All baseline gaps from **Parts 1–9** were implemented, unit/integration tested (`backend/tests/roadmapComplete.test.ts`), E2E & WCAG 2.2 AA scanned across light and dark themes at `1440px` & `390px` (`tests/e2e/roadmap-complete.spec.ts`), and query-plan checked (`EXPLAIN`).

| Part | Requirement | Status | Proof / Implemented Coverage |
|---|---|---|---|
| **Part 1 — Shell** | Sidebar top (`56px` logo, `"Smart Recruitment ATS"`, `"Hire Smarter. Grow Faster."` tagline) | **Done** | `BrandLogo.tsx` (`size="lg"` `h-14 w-14`), `AppShell.tsx` sidebar header & tagline. |
| Part 1 | Collapsible icon-only sidebar remembered per user, tooltips, keyboard accessible | **Done** | `users.sidebar_collapsed` + `PATCH /api/me/sidebar`, `AppShell.tsx` collapse button, tooltips & local cache (`roadmapComplete.test.ts`, `roadmap-complete.spec.ts`). |
| Part 1 | User card at bottom with menu and sign out | **Done** | `AppShell.tsx` bottom user card menu & `"Sign out"` button. |
| Part 1 | Top bar (`Ctrl+K` search pill, bell with unread count, theme toggle, primary action button) | **Done** | `AppShell.tsx`, `QuickSearchDialog.tsx`, `/api/notifications`, `ThemeContext.tsx`. |
| Part 1 | Soft page transitions (`150ms`), card hover lift, animated progress rings, reduced-motion support | **Done** | `frontend/src/styles/index.css` (`.ats-page-transition`, transform-only `.saas-card` entry/hover), `CompletionRing.tsx`, `prefers-reduced-motion` guard. |
| Part 1 | Route code-splitting with lazy loading (`< 500 kB` main JS chunk) & lazy images | **Done** | `App.tsx` `React.lazy` routes, `lib/jobs.ts` split, `Avatar.tsx` `loading="lazy"`; main JS entry dropped from `1,371.75 kB` -> `364.98 kB` (`114.93 kB` gzip). |
| Part 1 | Stat tile 7-day real-data sparklines & period delta only when `>= 5` previous data points | **Done** | `dashboardService.ts` (`build7DayTrend`), `StatTile.tsx` SVG sparklines + conditional delta (`roadmapComplete.test.ts`). |
| **Part 2 — Candidate Dashboard** | Welcome banner with original SVG (skyline, laptop, rocket) & `"Explore jobs"` CTA | **Done** | `Illustrations.tsx` (`DashboardWelcomeIllustration`), `CandidateDashboardPage.tsx`. |
| Part 2 | Candidate stat tiles & `"Complete your profile"` ring + missing items | **Done** | `CandidateDashboardPage.tsx`, `dashboardService.ts` (`computeProfileStrength`). |
| Part 2 | Latest application progress ring + stage list | **Done** | `dashboardService.ts` (`buildLatestApplicationProgress`), `CandidateDashboardPage.tsx`. |
| Part 2 | Upcoming interview card with `"View details"` | **Done** | `CandidateDashboardPage.tsx` interview cards with `/candidate/interviews` link. |
| Part 2 | Recent activity timeline from real events | **Done** | `dashboardService.ts` (`recentActivity` from real applications, interviews, offers, tasks), `CandidateDashboardPage.tsx`. |
| Part 2 | `"Career insights"` card (`>= 60%` matching open jobs count, common missing skill, no cross-candidate comparison) | **Done** | `dashboardService.ts` (`careerInsights`), `CandidateDashboardPage.tsx`. |
| **Part 3 — Browse & Saved Jobs** | Filters (keyword, location, department, salary range, experience, work mode, employment type) & sort (`newest`, `closingSoon`, `bestMatch`) | **Done** | `jobService.ts`, `jobController.ts`, `PublicJobsPage.tsx` (`roadmapComplete.test.ts`). |
| Part 3 | Job cards with salary, closing countdown & match badge | **Done** | `PublicJobsPage.tsx` with `formatSalaryRange`, `formatClosingCountdown`, and `SmartMatch`. |
| Part 3 | Job Detail expandable description, similar jobs (`department` or `>= 40%` skill overlap), skill comparison | **Done** | `jobService.ts` (`similarJobs`), `PublicJobDetailPage.tsx` (`roadmapComplete.test.ts`). |
| Part 3 | Saved Jobs filters (location, department), `"Closed"`/`"Expired"` badge, factual 2–3 job comparison | **Done** | `candidateService.ts` (`listSavedJobs`), `CandidateSavedJobsPage.tsx` (`roadmap-complete.spec.ts`). |
| **Part 4 — My Applications** | Banner & status tabs (`Applied`, `Under review`, `Shortlisted`, `Interview`, `Offered`, `Rejected`, `Withdrawn`) | **Done** | `CandidateApplicationsPage.tsx` mapped tabs, pagination, & header banner. |
| Part 4 | Salary chips on rows & visual stage stepper on detail | **Done** | `CandidateApplicationsPage.tsx`, `CandidateApplicationDetailPage.tsx` 6-stage stepper. |
| Part 4 | `"Application insights"` panel (`"Not enough data"` when `< 5`) | **Done** | `candidateService.ts`, `CandidateApplicationsPage.tsx` (`roadmap-complete.spec.ts`). |
| Part 4 | `"Download details"` PDF for candidate application (no internal reasons) | **Done** | `pdfService.ts` (`generateApplicationDetailsPdfBuffer`), `GET /api/me/applications/:id/pdf` (`roadmapComplete.test.ts`). |
| Part 4 | Closing deadline & `"no update in 14 days"` notification reminders | **Done** | `dashboardService.ts` synced `CLOSING_SOON` & 14-day `APPLICATION` in-app reminders. |
| **Part 5 — My Interviews** | Banner & counts (`Upcoming`, `Completed`, `Rescheduled`) | **Done** | `CandidateInterviewsPage.tsx` summary tiles (`roadmap-complete.spec.ts`). |
| Part 5 | Keyboard-accessible month calendar with day dots + list view | **Done** | `CandidateInterviewsPage.tsx` interactive month grid + list toggle. |
| Part 5 | Countdown (`"in X days Y hours"`), Join button, interviewer name & role | **Done** | `interviewService.ts`, `CandidateInterviewsPage.tsx`. |
| Part 5 | Per-interview preparation checklist & past interviews list | **Done** | `InterviewPreparationChecklist` model, `PUT /api/me/interviews/:id/checklist`, `CandidateInterviewsPage.tsx`. |
| Part 5 | Candidate `"View feedback"` gated by HR `"Share a short summary with the candidate"` toggle | **Done** | `PATCH /api/interviews/:id/shared-summary`, `HrInterviewsPage.tsx` modal, candidate projection (`roadmapComplete.test.ts` proves internal ratings/notes never leak). |
| Part 5 | `24h` & `1h` before interview reminders in Notification Centre | **Done** | `dashboardService.ts` synced `INTERVIEW` reminders cleanly. |
| **Part 6 — Onboarding** | Task-driven stepper (`Offer accepted`, `Documents`, `Verification`, `Forms`, `Welcome`) | **Done** | `onboardingService.ts`, `CandidateOnboardingPage.tsx` 5-step stepper (`roadmap-complete.spec.ts`). |
| Part 6 | Private document upload (ID proof, education cert, signature check, 5 MB, authorized download) & synthetic note | **Done** | `OnboardingDocument`, `fileCheck.ts` (`validateOnboardingDocBuffer`), `offerRoutes.ts`, `CandidateOnboardingPage.tsx` (`roadmapComplete.test.ts`). |
| Part 6 | HR verification (`Verify` / `Request re-upload` with reason) & Employee info form + approval | **Done** | `OnboardingFormSubmission`, `HrOnboardingPage.tsx`, `CandidateOnboardingPage.tsx` (`roadmapComplete.test.ts`, `roadmap-complete.spec.ts`). |
| Part 6 | Completion %, pending reminders, welcome message, completion certificate PDF, bank-detail exclusion decision | **Done** | `pdfService.ts` (`generateOnboardingCertificatePdfBuffer`), `/certificate.pdf` (`409` gate before completion), `docs/decisions.md` #21. |
| **Part 7 — Profile** | Structured CRUD sections (Education, Work experience, Projects, Certifications) | **Done** | 4 Prisma tables, `candidateService.ts`/`candidateRoutes.ts`, `CandidateProfileSections.tsx`, `404` ownership checks (`roadmapComplete.test.ts`). |
| Part 7 | Authorized inline PDF resume preview (`Content-Disposition: inline`; DOCX stays download-only) | **Done** | `candidateController.ts` (`?inline=1` sets `inline` + `frame-ancestors 'self'` for PDF only), `CandidateProfilePage.tsx`. |
| Part 7 | `"Career readiness score"` with visible `50% / 30% / 20%` formula | **Done** | `candidateService.ts`, `CandidateProfilePage.tsx` (`roadmapComplete.test.ts`, `roadmap-complete.spec.ts`). |
| **Part 8 — Career Tools** | Career Hub tiles incl. **Job Market Insights** (real published open jobs) & `"Search: ..."` phrases | **Done** | `careerService.ts` (`/me/market-insights`, `/me/skill-gaps`), `CandidateCareerPage.tsx` hub tiles & tabs (`roadmapComplete.test.ts`, `roadmap-complete.spec.ts`). |
| Part 8 | Interview Practice modes (`General`, `Technical`, `Behavioural`, `Resume`), difficulty, company context, STAR tips, timer, checklist, browser history | **Done** | `shared/src/matching.ts`, `GET /api/me/practice-context`, `CandidatePracticePage.tsx` (`roadmap-complete.spec.ts`). |
| **Part 9 — SEO & Perf** | Public `<title>`, `<meta description>`, canonical URL, Open Graph, JSON-LD `JobPosting` (open published only) | **Done** | `frontend/src/lib/seo.ts`, `PublicHomePage.tsx`, `PublicJobsPage.tsx`, `PublicJobDetailPage.tsx`, `LoginPage.tsx` (`roadmap-complete.spec.ts`). |
| Part 9 | Backend `GET /sitemap.xml` & `GET /robots.txt` with zero private data | **Done** | `seoService.ts`, `seoController.ts`, `seoRoutes.ts`, `app.ts`, `vite.config.ts` (`roadmapComplete.test.ts`, `roadmap-complete.spec.ts`). |
| Part 9 | `EXPLAIN` query index audit + Prisma migration, universal pagination, `1440px`/`390px` light+dark axe scans | **Done** | Migration `20261204151228_add_roadmap_complete_tables_and_indexes` (Index Scans verified), `<Pagination>` on list pages, `roadmap-complete.spec.ts` light+dark scans. |

---

## Candidate Career Cockpit & Rule-Based Assistant (Parts 0–6 — Completed)

All candidate cockpit visualizations, rule engines, and assistant responses execute locally with deterministic logic; no external AI model is connected yet.

| Part | Requirement | Status | Proof / Implemented Coverage |
|---|---|---|---|
| **Part 0 — Fixes** | Sidebar `<= 2` line title / `1` line tagline, fits at `900px` & `768px` without inner scroll clipping `My profile`, empty sparklines hidden, `"Pending offers"` copy fixed | **Done** | `AppShell.tsx` (`276px` sidebar + compact rhythm + pinned user card), `StatTile.tsx` (`>= 2` non-zero point sparkline gate + `>= 5` prior delta), `CandidateDashboardPage.tsx`, `cockpit-part0.spec.ts`. |
| **Part 1 — Shell & Hero** | Candidate `"Grow your career"` shortcut card, `Ctrl+K` quick actions, deep gradient hero with lazy geometric laptop SVG scene (`logo-v2.png`) + orbit | **Done** | `AppShell.tsx`, `QuickSearchDialog.tsx`, `CandidateHeroScene.tsx` (`2.91 kB` chunk), `.ats-hero-orbit` reduced-motion guard. |
| **Part 2 — Dashboard** | Recommended jobs (salary, chips, bookmark, one-click Apply dialog, empty-skills CTA), `Today's focus`, `Your week`, 5-group completion ring, horizontal `Application journey` | **Done** | `shared/src/cockpit.ts`, `dashboardService.ts`, `candidateService.ts`, `ApplicationJourney.tsx`, `CandidateDashboardPage.tsx`, `CandidateApplicationsPage.tsx`. |
| **Part 3 — Career Tools** | `Career roadmap` (job-demand ordered, no URLs), interactive SVG `Skill constellation` + table toggle, 10-badge `Achievements` + `practice_sessions_count`, STAR `Interview performance view` | **Done** | `careerRoadmap.ts`, `achievements.ts`, `practiceReport.ts`, `careerService.ts`, `SkillConstellation.tsx`, `CandidateCareerPage.tsx`, `CandidatePracticePage.tsx`, `careerCockpit.test.ts`. |
| **Part 4 — Assistant** | Floating circular robot button + glowing ring + session bubble + lazy persisted chat drawer (`Delete all`, `Escape` focus return, `aria-live`), offline `assistantBrain`, route whitelist, rate limit | **Done** | Migration `20261206014157_add_assistant_and_practice_counter`, `shared/src/assistant.ts`, `backend/src/assistant/`, `assistantRoutes.ts`, `CareerAssistantWidget.tsx`, `CareerAssistantDrawer.tsx`, `careerCockpit.test.ts`, `cockpit-full.spec.ts`. |
| **Part 5 — Cohesive Pages** | Unified `CandidatePageBanner` wash headers & mobile responsiveness (`1440`, `1024`, `768`, `390px`) across Saved Jobs, Onboarding, Career Tools, and Practice | **Done** | `CandidatePageBanner.tsx`, updated candidate workspace pages, `cockpit-full.spec.ts` light+dark `axe-core` & overflow checks. |
