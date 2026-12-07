# API Contract

Base path: `/api`, JSON (`multipart/form-data` for resume upload; binary/PDF for file downloads).
Auth: Cookie session (`httpOnly`, `SameSite=Lax`).
CSRF: Fetch token via `GET /api/auth/csrf`, send in `x-csrf-token` header on all state-changing requests.

## Standard Envelopes
- **Error:** `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "fields": {} } }`
- **Paginated List:** `{ "data": [], "page": 1, "pageSize": 20, "total": 0 }`

## Endpoints

### Health & Auth
- `GET /api/health` -> `200` `{ "status": "ok", "database": "connected" }`
- `GET /api/auth/csrf` -> `200` `{ "csrfToken": "..." }`
- `GET /api/auth/me` -> `200` `{ "user": AuthUser }` | `401`
- `POST /api/auth/register` -> `{ "email", "password", "fullName" }` -> `201` `{ "user": AuthUser }`
- `POST /api/auth/login` -> `{ "email", "password" }` -> `200` `{ "user": AuthUser }`
- `POST /api/auth/logout` -> `204`
- `POST /api/auth/change-password` -> `{ "currentPassword", "newPassword" }` -> `200` `{ "user": AuthUser }`
- `POST /api/auth/forgot-password` -> `{ "email" }` -> `200` `{ "message", "simulated": boolean, "statusLabel": "Simulated, not sent" | "Sent" }` (rate-limited; hashed single-use token, zero account enumeration)
- `POST /api/auth/reset-password` -> `{ "token", "newPassword" }` -> `200` `{ "reset": true }`
- `POST /api/auth/verify-email/request` -> Authenticated -> `200` `{ "alreadyVerified", "simulated", "statusLabel", "message" }`
- `POST /api/auth/verify-email` -> `{ "token" }` -> `200` `{ "user": AuthUser }`

### Authenticated Account, Theme & Notification Centre
- `GET, PUT /api/me/notification-preferences` -> Per-user opt-in/out preferences per event type (respected by outbox worker)
- `PATCH /api/me/theme` -> `{ "themePreference": "light" | "dark" }` -> `200` `{ "themePreference" }`
- `PATCH /api/me/sidebar` -> `{ "collapsed": boolean }` -> `200` `{ "sidebarCollapsed": boolean }` (`.strict()` Zod checked)
- `GET /api/notifications?page=&pageSize=` -> `{ "data", "unreadCount", "page", "pageSize", "total" }`
- `POST /api/notifications/read-all` -> `200` `{ "markedCount" }`
- `PATCH /api/notifications/:id/read` -> `200` `{ "notification" }` | `404` for other users

### Public Jobs & SEO
- `GET /robots.txt` -> `200 text/plain` crawler rules (`Allow: /`, `/jobs`, `/jobs/`; `Disallow: /admin`, `/hr`, `/candidate`, `/api`) + `Sitemap` link
- `GET /sitemap.xml` -> `200 application/xml` public root, `/jobs`, and open `PUBLISHED` job slugs (`updatedAt`) only (zero drafts/closed/private routes or PII)
- `GET /api/public/jobs?q=&department=&location=&workMode=&employmentType=&salaryMin=&salaryMax=&expLevel=&sort=&page=&pageSize=` -> Paginated published jobs (`sort`: `newest` | `closingSoon` | `bestMatch` for candidates; includes `skills`, `minExperienceYears`, `closingAt`, and `departments`)
- `GET /api/public/jobs/:slug` -> `{ "job": PublicJobDetail }` (includes optional `closingAt` and `similarJobs` matched by department or `>= 40%` skill overlap)

### Candidate (`/api/me/*`)
- `GET /api/me/overview` -> Dashboard summary (includes 8-item `profileStrength`, 5-group `profileChecklistGroups`, `profileSummary` + `defaultResume`, `nextBestStep`, prioritized top-3 `todaysFocus`, real 7-day `yourWeek`, `heroContextLine`, `savedJobsCount`, 7-day `sparklines` with `delta`/`percent` gated on `>= 5` prior data points, `latestApplicationProgress` with real-history `journeySteps`, `careerInsights`, `recentActivity`, recommended top 12, onboarding preview, notification bell items with `"Closing soon"`, 14-day stale application, and `24h`/`1h` interview reminders)
- `GET, PUT /api/me/profile` -> Candidate profile, validated HTTPS profile links (`linkedinUrl`, `githubUrl`, `leetcodeUrl`, `hackerrankUrl`, `kaggleUrl`, `portfolioUrl`, `otherLinkLabel`, `otherLinkUrl`), structured `educations`, `experiences`, `projects`, `certifications`, `profileStrength`, and `careerReadiness` (`50%` profile + `30%` best skill coverage + `20%` resume check)
- `POST/PATCH/DELETE /api/me/educations*`, `/api/me/experiences*`, `/api/me/projects*`, `/api/me/certifications*` -> Candidate-owned CRUD (`404` cross-candidate)
- `GET, POST, DELETE /api/me/photo` -> Private candidate photo upload (`<= 2 MB` JPG/PNG/WebP normalized to `256x256` WebP with EXIF stripped, served with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`)
- `PATCH /api/me/photo-visibility` -> `{ "showPhotoToRecruiters": boolean }` (defaults `false`)
- `GET /api/me/saved-jobs`, `POST /api/me/saved-jobs/:jobId`, `DELETE /api/me/saved-jobs/:jobId` -> Candidate bookmark list for published & closed/expired jobs (`isClosed`/`isExpired` flags for saved-list filtering & factual 2–3 job comparison)
- `GET, POST /api/me/job-alerts`, `DELETE /api/me/job-alerts/:id` -> Saved job search filters generating in-app notifications on matching job publish (`404` cross-user)
- `GET, POST /api/me/resumes`, `PATCH /api/me/resumes/:id` (`{ "label"?, "isDefault"? }`), `GET /api/me/resumes/:id/file?inline=1`, `DELETE /api/me/resumes/:id` (PDF `?inline=1` serves `Content-Disposition: inline` with `Content-Security-Policy: default-src 'none'; frame-ancestors 'self'`; DOCX always enforces `attachment`; `POST` checks file signatures and emits non-blocking duplicate SHA-256 warnings)
- `GET /api/me/data-export` -> Candidate-only downloadable JSON export of own profile, structured sections, resumes metadata, applications, saved jobs, alerts, and notification preferences
- `POST /api/me/delete-account` -> `{ "password", "confirmation": "DELETE MY ACCOUNT" }` -> Permanently erases candidate PII, resumes, photo, links, and alerts while anonymizing historical application/audit links
- `POST /api/me/resumes/:id/analysis` -> Rate-limited, rule-based in-memory PDF/DOCX checklist (`{ "jobId"?: uuid }` -> `"Automated checklist, not a hiring decision"`; extracted text never stored or logged)
- `GET /api/me/recommended-jobs` -> Candidate-only rule-based smart match list (returns `candidateHasSkills` and `saved` flag alongside 80% skill match + 20% experience fit)
- `GET /api/me/jobs/:jobId/match` -> Candidate-only smart match score & rule-based skill gap suggestions (`candidateHasSkills` included)
- `POST /api/me/jobs/:jobId/application-start`, `POST /api/me/jobs/:jobId/applications` (blocks if `closingAt` deadline has passed with `409`)
- `GET /api/me/applications` (includes factual `insights` gated to `"Not enough data"` when `< 5` applications and `latestApplicationJourney` steps), `GET /api/me/applications/:id`, `GET /api/me/applications/:id/pdf` (IBM Plex Sans summary excluding internal reasons/panelist feedback; `404` cross-candidate), `POST /api/me/applications/:id/withdraw` (`{ "version", "reason"? }`, `.strict()` Zod checked)
- `GET, POST /api/me/applications/:id/messages`, `POST /api/me/applications/:id/messages/:messageId/report` (candidate-owned text-only `1..2000` char messaging, `15/min` rate limit, report audit logging; `404` other candidate)
- `GET /api/me/career-dna` -> Candidate-only static skill-group radar & interactive Skill constellation data (`403` staff)
- `GET /api/me/career-path` -> Candidate-only static career ladders highlighting current stage, next step, and missing skills (`403` staff)
- `GET /api/me/career-roadmap?roleKey=` -> Target-role skill roadmap ordered by live open published job demand (`"Search: ..."` phrases only, no external links; `403` staff)
- `GET /api/me/achievements` -> Candidate-only 10 event-based milestone badges + badge-count level (`403` staff)
- `POST /api/me/practice-sessions` -> Rate-limited privacy-safe integer increment (`practiceSessionsCount`, stores no answers/notes; `403` staff)
- `GET, POST, DELETE /api/me/assistant/messages` -> Candidate-only persisted Career assistant thread (`POST` rate-limited `20/min`, `.strict()` Zod validated, deterministic offline `assistantBrain`, strict whitelisted internal route links, `404` on foreign referenced `applicationId`/`draft jobId`, `403` staff)
- `GET /api/me/market-insights` -> Real published open-job counts, work-mode split, department openings, and top requested skills (`403` staff)
- `GET /api/me/skill-gaps` -> Missing skills across open published jobs paired with plain `"Search: ..."` study phrases (`403` staff)
- `GET /api/me/practice-context` -> Candidate skills and resume-check gaps for rule-based Interview Practice (`403` staff)
- `GET /api/me/cover-letters/template?jobId=`, `GET, POST /api/me/cover-letters`, `PATCH, DELETE /api/me/cover-letters/:id` -> Template draft & CRUD (`404` other candidate)
- `POST /api/me/resume-builder/pdf` -> Candidate-only plain structured PDF generator (`classic` / `compact`, embedded IBM Plex Sans)
- `GET /api/me/interviews` (includes `jobId`, interviewer names/roles, `checklist`, and `sharedSummary` only when HR toggled `shareWithCandidate`; never includes ratings or internal panelist notes), `PUT /api/me/interviews/:id/checklist`, `GET /api/me/interviews/:id/ics` (`text/calendar` `.ics` download; `404` other candidate / `409` cancelled)
- `GET /api/me/offers`, `GET /api/me/offers/:id`, `GET /api/me/offers/:id/pdf`, `POST /api/me/offers/:id/accept`, `POST /api/me/offers/:id/decline`
- `GET /api/me/onboarding`, `POST /api/me/onboarding/:taskId/complete`, `POST /api/me/onboarding/:applicationId/documents/:docType` (private `<= 5 MB` PDF/JPG/PNG signature-checked ID proof & education cert; zero bank details), `GET /api/me/onboarding/documents/:id/file`, `PUT /api/me/onboarding/:applicationId/form`, `GET /api/me/onboarding/:applicationId/certificate.pdf` (`409` until docs verified, form approved, and tasks finished)

### Staff: Jobs, Pipeline, Interviews, Offers, Onboarding, Analytics (`HR`, `ADMIN`)
- `GET, POST /api/jobs`, `GET, PATCH /api/jobs/:id` (accepts optional `closingAt` date/datetime), `POST /api/jobs/:id/submit-approval` (marks `PENDING_REVIEW`), `POST /api/jobs/:id/publish|close|archive` (`publish` enforces `VERIFIED` company & `APPROVED` job -> `409` otherwise)
- `GET /api/applications`, `GET /api/applications/export.csv` (company-scoped CSV download respecting filters with formula escaping, no scores), `GET /api/applications/compare?ids=a,b[,c]` (2–3 company-scoped applications side by side without scores/ranking), `GET /api/applications/:id`, `GET /api/applications/:id/history`, `GET /api/applications/:id/resume`, `POST /api/applications/:id/transitions` (supports internal `rejectionReasonCode` + optional note when rejecting; never returned to candidate), `GET, POST /api/applications/:id/messages`, `POST /api/applications/:id/messages/:messageId/report` (staff text-only `1..2000` char messaging & reporting)
- `GET /api/candidates?q=&page=&pageSize=`, `GET /api/candidates/export.csv?q=` -> Scoped to company applicants (includes validated links; `photoUrl` only when `showPhotoToRecruiters` is true)
- `GET /api/candidates/:id/photo` -> Authorized applicant WebP photo (`Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`); returns `404` for other companies, non-applicants, or when consent is off
- `GET /api/staff`
- `GET, POST /api/interviews`, `GET /api/interviews/:id`, `GET /api/interviews/:id/ics` (`text/calendar` `.ics` download scoped to company), `PATCH /api/interviews/:id`, `POST /api/interviews/:id/cancel|complete|feedback`, `PATCH /api/interviews/:id/shared-summary` (`{ "shareWithCandidate", "summary"? }` opt-in candidate-safe summary)
- `GET, POST /api/offer-templates`, `PATCH /api/offer-templates/:id`, `POST /api/offer-templates/:id/approve` (`ADMIN` only)
- `GET /api/offers`, `POST /api/applications/:id/offers`, `GET, PATCH /api/offers/:id`, `POST /api/offers/:id/issue`, `GET /api/offers/:id/pdf`
- `GET /api/onboarding`, `GET, POST /api/applications/:id/onboarding-tasks`, `PATCH /api/onboarding-tasks/:id`, `GET /api/onboarding/documents/:id/file`, `POST /api/onboarding/documents/:id/review` (`VERIFY` / `REQUEST_REUPLOAD`), `POST /api/onboarding/forms/:applicationId/review` (`APPROVE` / `REQUEST_CHANGES`)
- `GET /api/dashboard/hr`
- `GET /api/analytics/summary|volume|funnel|time-to-hire|offers`, `GET /api/analytics/export.pdf`, `GET /api/analytics/export.xlsx` -> Supports `?period=this_month|last_30_days|last_90_days`, explicit `dateFrom`/`dateTo`, `jobId`, `status`; returns `stageBreakdown`, `rejectionBreakdown` (internal category counts), `topSkills`, `interviewRatings`, and downloadable PDF/Excel reports showing active date range

### Admin (`ADMIN`)
- `GET /api/admin/overview`
- `GET, POST /api/admin/users`, `PATCH /api/admin/users/:id`
- `GET, PATCH /api/admin/company`, `PATCH /api/admin/company/verification` (`{ "status", "note" }`), `GET /api/admin/jobs`, `POST /api/admin/jobs/:id/approval` (`{ "status": "APPROVED" | "CHANGES_REQUESTED", "note" }`)
- `GET /api/admin/activity?actorId=&action=&entityType=&dateFrom=&dateTo=&page=&pageSize=` -> Returns filtered activity entries + `filters` options (`actors`, `actions`, `entityTypes`)
- `GET /api/admin/notifications`, `POST /api/admin/notifications/:id/retry`
