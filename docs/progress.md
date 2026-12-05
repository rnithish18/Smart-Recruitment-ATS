# Autonomous Build Progress

Last updated: 2026-12-04 10:02 IST

## Current Status
- **Roadmap Complete (Parts 0–10):** Completed all remaining non-AI roadmap items (`feat/roadmap-complete` -> merged to `main`): database migration `20261204151228_add_roadmap_complete_tables_and_indexes` across 32 PostgreSQL tables with `EXPLAIN`-verified composite indexes, collapsible sidebar & route code-splitting (`1,371.75 kB` -> `364.98 kB` main JS chunk), Candidate Dashboard progress/timeline/insights, salary/experience job filters & saved-job comparison, application PDF summary & 14-day reminders, Interview Calendar + prep checklists + HR opt-in candidate summaries + `24h`/`1h` reminders, Onboarding verification docs + forms + completion certificate PDF (no bank details), structured Profile sections + Career Readiness + inline PDF preview, Career Hub + Market Insights + Skill Gaps + Practice timer/history, and SEO metadata + `sitemap.xml` + `robots.txt`.

## Completed (Roadmap Complete: Parts 0–10)
- **Part 0 & DB (`f9aa5cd`, `259ad32`):** Audited baseline gaps (`docs/feature-audit.md`), recorded Decisions #21–#23 (`docs/decisions.md`), applied Prisma migration `20261204151228_add_roadmap_complete_tables_and_indexes` to `ats_dev` & `ats_test`, and verified composite indexes via `EXPLAIN`.
- **Part 1 — Shell (`95271d2`):** Upgraded sidebar header to `56px` logo + `"Hire Smarter. Grow Faster."` tagline, per-user collapsible rail (`PATCH /api/me/sidebar`), bottom user menu, 7-day real sparklines gated on `>= 5` prior data points, 150ms route transitions, and lazy code-splitting (`364.98 kB` main chunk).
- **Part 2 — Dashboard (`e5721ab`):** Added `<DashboardWelcomeIllustration />` (skyline, laptop, rocket SVG), latest application progress ring/stages, `"View details"` interview cards, real event timeline, and `"Career insights"`.
- **Part 3 — Jobs & Saved Jobs (`5fcad6c`, `135b3e7`):** Added salary min/max, experience level filters, sort (`newest`, `closingSoon`, candidate `bestMatch`), expandable descriptions, similar roles (`same department` / `>= 40%` skill overlap), Saved Jobs filters, `"Closed"`/`"Expired"` badges, and 2–3 saved job side-by-side comparison.
- **Part 4 — Applications (`816b461`):** Added mapped stage tabs, salary chips, visual stage stepper, `"Application insights"` (`"Not enough data"` when `< 5`), `"Download details"` PDF (`/api/me/applications/:id/pdf`), and 14-day stale reminders.
- **Part 5 — Interviews (`e473c7a`):** Added Summary tiles, keyboard-accessible Month Calendar + List view, countdowns, join buttons, interviewer roles, prep checklists (`PUT /api/me/interviews/:id/checklist`), `24h`/`1h` reminders, and HR opt-in `"View feedback"` (`PATCH /api/interviews/:id/shared-summary`).
- **Part 6 — Onboarding (`e951880`):** Added 5-step stepper, signature-checked 5 MB ID & Education document uploads, HR `Verify`/`Request re-upload`, Employee info form & approval, completion reminders, and Completion Certificate PDF (`/api/me/onboarding/:applicationId/certificate.pdf`).
- **Part 7 — Profile (`572c5b5`):** Added Education, Work experience, Projects, and Certifications CRUD (`404` cross-candidate isolation), `?inline=1` PDF preview (`Content-Security-Policy: frame-ancestors 'self'`), and `50% / 30% / 20%` Career Readiness Score.
- **Part 8 — Career Hub & Practice (`9a1078b`):** Added Career Tools quick-launch hub, `Skill gap` (`"Search: ..."` phrases only), real open-job `Job market insights`, and upgraded Interview Practice with modes (`General`, `Technical`, `Behavioural`, `Resume`), difficulty, company context, `MM:SS` timer, STAR checklist, and `localStorage` session history.
- **Part 9 & Part 10 — SEO, Perf, Accessibility & Tests (`498dc30`+):** Added `frontend/src/lib/seo.ts` (`document.title`, canonical, Open Graph, `JobPosting` JSON-LD), backend `GET /sitemap.xml` & `GET /robots.txt`, list pagination across remaining pages, `Checkbox` `aria-label` forwarding, transform-only `.saas-card` entrance contrast fix, `lg:` scoped sidebar transitions, `backend/tests/roadmapComplete.test.ts` (7 integration tests), and `tests/e2e/roadmap-complete.spec.ts` (full light+dark `1440px` & `390px` WCAG 2.2 AA verification).

## Completed (Part 1, Part 2, Level 1, Level 2 & Level 3)
- **Level 3 Harder (#18–#24):**
  - Added Prisma migration `20261204135957_level3_harder_features` (`CoverLetter`, `ApplicationMessage`, `CompanyVerificationStatus`, `JobApprovalStatus`).
  - Built deterministic Career DNA radar (`shared/src/careerDna.ts`), Smart Career Path ladders (`shared/src/careerPath.ts`), Cover Letter templates & CRUD (`shared/src/coverLetter.ts`), and 2 plain embedded-font Resume Builder PDF templates (`pdfService.ts`), unified on `/candidate/career` with apply-flow cover-letter selection.
  - Added HR Analytics PDF (`pdfService.ts`) and pure OOXML `.xlsx` (`backend/src/utils/xlsx.ts`) exports displaying exact reporting date ranges.
  - Added Admin Company Verification (`PATCH /api/admin/company/verification`) and Job Approval workflow (`POST /api/jobs/:id/submit-approval`, `GET /api/admin/jobs`, `POST /api/admin/jobs/:id/approval`) with `409` publish enforcement and `ActivityLog` trail.
  - Added scoped text-only Per-Application Messaging (`15/min` rate limit, `2000`-char cap, `10s` polling `<ApplicationMessagesCard />`, report dialog logging `APPLICATION_MESSAGE_REPORTED`).
- **Level 2 Medium (#8–#17):**
  - Added Prisma migration `20261204035613_level2_medium_features` (`ThemePreference`, `AuthTokenType`, `InAppNotificationKind`, `RejectionReasonCode`, `UserNotificationPreference`, `InAppNotification`, `AuthToken`, `JobAlert`, `Resume.label`/`isDefault`, `Application.rejectionReasonCode`).
  - Added per-user notification preferences & outbox worker suppression (`notificationWorker.ts`), in-app Notification Centre (`/notifications`) + header bell links, self-service JSON data export & confirmation-gated account deletion, multiple labeled resumes with single default priority, hashed short-lived simulated password reset & email verification tokens (`/forgot-password`, `/reset-password`, `/verify-email`), light/dark theme toggle with WCAG AA contrast checks while keeping `#ats-preloader` dark, job alerts notifying on publish, score-free 2–3 applicant comparison, fixed rejection reason categories hidden from candidates + HR rejection breakdown analytics, and Admin audit log filters (`actorId`, `action`, `entityType`, `dateFrom`, `dateTo`).
- **Part 1 (Logo v2 Swap & Favicons):** Copied `docs/brand/logo-v2.png` unmodified to `frontend/public/brand/logo-v2.png`, built `BrandLogo` (`40px` `#0B1442`–`#1B2A63` tile via CSS positioning/fit beside real `Smart Recruitment ATS` text across sidebar, public header, intro bands, `README.md`, Slide 1 of `docs/presentation.md`), cropped/scaled favicons (`32px`, `180px`, `192px`, `512px`, `favicon.ico`) honestly noting `32px` interior silhouette blur, updated `AGENTS.md` & Decision `#12`.
- **Part 2 (Startup Energy Portal Preloader):** Embedded `#ats-preloader` outside `#root` in `frontend/index.html` referencing `/brand/logo-v2.png` cleanly, wired `window.atsHidePreloader()` in `main.tsx` + `vite-env.d.ts`, amended `AGENTS.md` (glow/neon restricted to `#ats-preloader` & logo) + Decision `#13`, verified via `tests/e2e/loader.spec.ts`.
- **Part 3 & Level 1 Easy (#1–#7):**
  - Inspected full codebase and authored `docs/feature-audit.md`.
  - Tightened application withdrawal (`withdrawApplicationSchema`, UUID check, job-named dialog) + `401/403/404` & interview-cancellation tests.
  - Added `Application deadline (optional)` (`closingAt`) editor input, expired-deadline server guard, shared `formatClosingCountdown` (`"Closes in N days"`), and candidate bell `"Closing soon"` notifications.
  - Added RFC 5545 interview `.ics` downloads (`/api/me/interviews/:id/ics`, `/api/interviews/:id/ics`) and UI actions on Candidate/HR interviews views.
  - Added `?` `KeyboardShortcutsDialog` (skipping form fields cleanly) + top-bar shortcut button.
  - Added company-scoped CSV exports (`/api/applications/export.csv`, `/api/candidates/export.csv`) with formula-injection neutralization and no scores.
  - Added non-blocking SHA-256 duplicate resume warnings and `"Copy link"` job buttons.

## Completed (`refresh-candidate-v2`)
- **Part 0 & Part 1 (Sync, Rules & Spec):** Synced `main` cleanly with `origin/main` (`1a6c967`), branched `refresh-candidate-v2`, updated `AGENTS.md` (allowing candidate-uploaded photos while keeping `< 24 KB`), added `PROJECT_SPEC.md` Section 20 & permission matrix rows, recorded Decisions #9–#11 in `docs/decisions.md`, verified `docs/brand/logo-v2.*` is absent (keeping existing `logo-mark.png`), and installed `sharp`.
- **Part 2 & Part 3 (Photo Privacy, Validated Links & 8-Item Strength):**
  - Added Prisma migration `20261203114952_add_profile_photo_links_saved_jobs` (`photo_key`, `show_photo_to_recruiters`, 7 link fields + `other_link_label`, `saved_jobs` table, `jobs.closing_at`).
  - Added `validateAndNormalizePhotoBuffer` (`<= 2 MB` JPG/PNG/WebP, magic-byte check, `sharp` square `256x256` WebP normalization stripping EXIF/GPS), private endpoints (`POST/GET/DELETE /me/photo`, `PATCH /me/photo-visibility`, scoped `GET /candidates/:id/photo` with `Cache-Control: private, no-store` & `nosniff`), and `"Preview as recruiter"` dialog.
  - Added strict HTTPS Zod URL validation in `shared/` (`<= 200` chars, no credentials, platform hostname allowlist, reject unknown fields), `<ProfileLinksBar />` (`rel="noopener noreferrer nofollow"`), and 8-item `computeProfileStrength` ring with clickable tips while keeping photo & links optional for applying.
- **Part 4 & Part 5 (Visual Refresh & Candidate Productivity):**
  - Fixed viewport desktop sidebar with pinned user card, card lift/entrance animations without opacity fade (`opacity: 1` preserving WCAG contrast), one-shot progress bar/ring & number count-ups respecting `prefers-reduced-motion`.
  - Refreshed `CandidateDashboardPage` (greeting SVG, 4 arrowed stat tiles, Next best step card, Open jobs card with search/chips/bookmark, Onboarding, My interviews with `"Prepare"` links, My applications, Profile overview ring), `PublicHomePage` (`<LaptopChecklistIllustration />`), `CandidateSavedJobsPage` (`/candidate/saved-jobs`), `QuickSearchDialog` (`Ctrl+K`), `"Add your skills to see matches"` no-skills state, and `"e.g."` placeholders across all screens (`#54607F` opacity `1`, 28 contrast tests passing).
- **Part 6 (Tests & Docs):** Added shared unit tests (`links.test.ts`, `candidateStrength.test.ts`), backend photo/EXIF/links/saved-jobs integration tests (`profilePhotoAndLinks.test.ts`, `fileCheck.test.ts`, `permissions.test.ts`), updated all 5 E2E specs + screenshots, and updated `README.md`, `docs/api.md`, `docs/test-report.md`, `docs/final-report.md`, and `docs/presentation.md`.

## Completed (Brand Mark & Favicons)
- Kept `docs/brand/logo-banner.png` unmodified in `docs/brand/` with zero references in app code, `README.md`, or `docs/presentation.md` (banner contains prohibited `"AI-Powered Hiring"` / `"Seamless Onboarding"` text).
- Extracted the `"R"` + swirl emblem into `frontend/public/brand/logo-mark.png` (`512x512`) and generated `favicon-32x32.png` (`32x32`), `favicon.ico` (`32x32`), `apple-touch-icon.png` (`180x180`), `icon-192.png` (`192x192`), `icon-512.png` (`512x512`), and `frontend/public/manifest.webmanifest`, linked in `frontend/index.html`. Note: small interior bracket/collar details soften slightly at `32px` downscale (`favicon-32x32.png`).
- Integrated the `logo-mark.png` into `AppShell.tsx` (`32px`, `alt=""` beside `Smart Recruitment ATS`), `PublicHeader.tsx` (`32px`, `alt=""`, refined mobile header wrapping & 44px touch targets), `PublicHomePage.tsx` & `LoginPage.tsx` (`36px`, `alt="Smart Recruitment ATS"` beside `"Hire smarter. Grow faster."`), `README.md` (`36px`), and `docs/presentation.md` Slide 1 (`48px`), keeping candidate emails and offer PDFs purely hiring-company branded.
- Added `## Brand` guidelines to `AGENTS.md`, added Decision `#8` in `docs/decisions.md`, updated `tests/e2e/part4.spec.ts` assertions, and refreshed desktop (`1440px`) and mobile (`390px`) screenshots in `docs/screenshots/`.

## Completed (Redesign & Part 4)
- **Part 0 (E2E Isolation & Dev DB Cleanup):** Reset and re-seeded `ats_dev` cleanly (`2 companies, 6 staff, 30 candidates, 10 jobs, 61 applications`). Isolated Playwright E2E to `ats_test` on ports `3002` / `5174` via `tests/e2e/global-setup.ts`, `playwright.config.ts`, and `frontend/vite.config.ts`.
- **Part 1 (Rules & Spec):** Updated `AGENTS.md`, `PROJECT_SPEC.md` (Section 4 permission matrix + Section 19), and `docs/decisions.md` (Decisions #5–#7).
- **Part 2 (Design Tokens & UI Primitives):** Updated CSS tokens (`#F4F6FB` canvas, `#2457D6` primary blue, `#5B3FD0` violet gradient, `#0F1B3D`–`#1B2A63` sidebar), added `StatTile`, `Avatar` (`PersonAvatar` / `CompanyTile`), `ProgressBar`, inline SVG `EmptyState` illustrations, updated `/styleguide`, and added automated WCAG AA contrast tests (`frontend/src/styles/contrast.test.ts`).
- **Part 3 (Unified Sidebar Shell & Redesigned Screens):** Replaced Candidate top navigation with the shared 248px dark navy gradient sidebar + top bar (role-scoped search box, live-count notification bell, user menu). Redesigned Public Home & Login/Register gradient intro band (`"Hire smarter. Grow faster."`), HR/Admin dashboards, HR Analytics (Stage donut, Top skills bars, LineChart, Interview rating average, Table toggles), Candidate Dashboard, Job Discovery chips, Onboarding, Interviews, Applications, Profile, Jobs, Pipeline, and Admin screens.
- **Part 4 (Rule-Based Candidate Assistance):**
  - Added `jobs.skills` and `jobs.min_experience_years` migration (`20261202175245_add_job_skills_and_experience`), job editor controls, and seed skills/experience.
  - Added deterministic `computeSmartMatch` (`80%` skills + `20%` experience), static `SKILL_SUGGESTIONS`, `buildPracticeQuestions` bank, and `analyzeResumeText` checklist in `shared/`.
  - Added candidate-only endpoints `GET /api/me/recommended-jobs`, `GET /api/me/jobs/:jobId/match`, and rate-limited in-memory `POST /api/me/resumes/:id/analysis` (`unpdf` + `adm-zip`) without storing or logging text or leaking scores to staff.
  - Added `/candidate/practice`, Resume Check modal (`"Automated checklist, not a hiring decision"`), Skill gap guidance, and One-click apply confirmation dialog.
- **Reliability & A11y Fixes Found During Verification:** Synchronized `req.session.save()` on CSRF token generation (`authController.ts`), throttled `lastActivityAt` writes (`auth.ts`), and disabled Recharts `<PieChart accessibilityLayer={false}>` + `<Pie rootTabIndex={-1}>` so `axe-core` passes cleanly with zero violations.

## Commands Run & Results
- `npm run lint` -> Passed (`0 errors`, 5 React fast-refresh warnings).
- `npm run typecheck` -> Passed (`shared`, `backend`, `frontend`).
- `npm run build` -> Passed (`shared`, `backend`, `frontend`).
- `npm test` -> Passed (`shared` 7 files / 26 tests; `backend` 10 files / 31 tests; `frontend` 2 files / 29 tests; 86 tests total).
- `npm run test:e2e` -> Passed (`5 passed` across `full-lifecycle`, `part4`, `week1`, `week2`, `week3` on isolated `ats_test`, 0 console errors, 0 critical/serious axe violations).
- `npm run check:integrity` -> Passed (`Data integrity check passed: 0 issues found.` on `ats_dev`).

## Notes for Manual Setup / Review
- `refresh-candidate-v2` merged cleanly to `main` and pushed to `origin` without `--force`; `.env`, `uploads/`, and `node_modules/` remain git-ignored.
