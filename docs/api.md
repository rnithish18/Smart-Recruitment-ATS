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
- `GET /api/notifications?page=&pageSize=` -> `{ "data", "unreadCount", "page", "pageSize", "total" }`
- `POST /api/notifications/read-all` -> `200` `{ "markedCount" }`
- `PATCH /api/notifications/:id/read` -> `200` `{ "notification" }` | `404` for other users

### Public Jobs
- `GET /api/public/jobs?q=&department=&location=&workMode=&employmentType=&page=&pageSize=` -> Paginated published jobs (`skills`, `minExperienceYears`, `closingAt`, and available `departments`)
- `GET /api/public/jobs/:slug` -> `{ "job": PublicJobDetail }` (includes optional `closingAt`)

### Candidate (`/api/me/*`)
- `GET /api/me/overview` -> Dashboard summary (includes 8-item `profileStrength`, `profileSummary`, `nextBestStep`, `savedJobsCount`, recommended top 12, onboarding preview, notification bell items including saved `"Closing soon: ..."` roles)
- `GET, PUT /api/me/profile` -> Candidate profile, validated HTTPS profile links (`linkedinUrl`, `githubUrl`, `leetcodeUrl`, `hackerrankUrl`, `kaggleUrl`, `portfolioUrl`, `otherLinkLabel`, `otherLinkUrl`), and `profileStrength`
- `GET, POST, DELETE /api/me/photo` -> Private candidate photo upload (`<= 2 MB` JPG/PNG/WebP normalized to `256x256` WebP with EXIF stripped, served with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`)
- `PATCH /api/me/photo-visibility` -> `{ "showPhotoToRecruiters": boolean }` (defaults `false`)
- `GET /api/me/saved-jobs`, `POST /api/me/saved-jobs/:jobId`, `DELETE /api/me/saved-jobs/:jobId` -> Candidate bookmark list for published jobs
- `GET, POST /api/me/job-alerts`, `DELETE /api/me/job-alerts/:id` -> Saved job search filters generating in-app notifications on matching job publish (`404` cross-user)
- `GET, POST /api/me/resumes`, `PATCH /api/me/resumes/:id` (`{ "label"?, "isDefault"? }`), `GET /api/me/resumes/:id/file`, `DELETE /api/me/resumes/:id` (`POST` accepts optional `label` and returns `{ "resume", "duplicateWarning" }` when active `sha256` matches an existing file without blocking upload; list includes `isDuplicateContent`)
- `GET /api/me/data-export` -> Candidate-only downloadable JSON export of own profile, resumes metadata, applications, saved jobs, alerts, and notification preferences
- `POST /api/me/delete-account` -> `{ "password", "confirmation": "DELETE MY ACCOUNT" }` -> Permanently erases candidate PII, resumes, photo, links, and alerts while anonymizing historical application/audit links
- `POST /api/me/resumes/:id/analysis` -> Rate-limited, rule-based in-memory PDF/DOCX checklist (`{ "jobId"?: uuid }` -> `"Automated checklist, not a hiring decision"`; extracted text never stored or logged)
- `GET /api/me/recommended-jobs` -> Candidate-only rule-based smart match list (returns `candidateHasSkills` and `saved` flag alongside 80% skill match + 20% experience fit)
- `GET /api/me/jobs/:jobId/match` -> Candidate-only smart match score & rule-based skill gap suggestions (`candidateHasSkills` included)
- `POST /api/me/jobs/:jobId/application-start`, `POST /api/me/jobs/:jobId/applications` (blocks if `closingAt` deadline has passed with `409`)
- `GET /api/me/applications`, `GET /api/me/applications/:id`, `POST /api/me/applications/:id/withdraw` (`{ "version", "reason"? }`, `.strict()` Zod checked)
- `GET, POST /api/me/applications/:id/messages`, `POST /api/me/applications/:id/messages/:messageId/report` (candidate-owned text-only `1..2000` char messaging, `15/min` rate limit, report audit logging; `404` other candidate)
- `GET /api/me/career-dna` -> Candidate-only static skill-group radar distribution & top 3 benchmark role fits (`403` staff)
- `GET /api/me/career-path` -> Candidate-only static career ladders highlighting current stage, next step, and missing skills (`403` staff)
- `GET /api/me/cover-letters/template?jobId=`, `GET, POST /api/me/cover-letters`, `PATCH, DELETE /api/me/cover-letters/:id` -> Template draft & CRUD (`404` other candidate)
- `POST /api/me/resume-builder/pdf` -> Candidate-only plain structured PDF generator (`classic` / `compact`, embedded IBM Plex Sans)
- `GET /api/me/interviews` (includes `jobId` for interview prep link; never includes feedback), `GET /api/me/interviews/:id/ics` (`text/calendar` `.ics` download; `404` other candidate / `409` cancelled)
- `GET /api/me/offers`, `GET /api/me/offers/:id`, `GET /api/me/offers/:id/pdf`, `POST /api/me/offers/:id/accept`, `POST /api/me/offers/:id/decline`
- `GET /api/me/onboarding`, `POST /api/me/onboarding/:taskId/complete`

### Staff: Jobs, Pipeline, Interviews, Offers, Onboarding, Analytics (`HR`, `ADMIN`)
- `GET, POST /api/jobs`, `GET, PATCH /api/jobs/:id` (accepts optional `closingAt` date/datetime), `POST /api/jobs/:id/submit-approval` (marks `PENDING_REVIEW`), `POST /api/jobs/:id/publish|close|archive` (`publish` enforces `VERIFIED` company & `APPROVED` job -> `409` otherwise)
- `GET /api/applications`, `GET /api/applications/export.csv` (company-scoped CSV download respecting filters with formula escaping, no scores), `GET /api/applications/compare?ids=a,b[,c]` (2–3 company-scoped applications side by side without scores/ranking), `GET /api/applications/:id`, `GET /api/applications/:id/history`, `GET /api/applications/:id/resume`, `POST /api/applications/:id/transitions` (supports internal `rejectionReasonCode` + optional note when rejecting; never returned to candidate), `GET, POST /api/applications/:id/messages`, `POST /api/applications/:id/messages/:messageId/report` (staff text-only `1..2000` char messaging & reporting)
- `GET /api/candidates?q=&page=&pageSize=`, `GET /api/candidates/export.csv?q=` -> Scoped to company applicants (includes validated links; `photoUrl` only when `showPhotoToRecruiters` is true)
- `GET /api/candidates/:id/photo` -> Authorized applicant WebP photo (`Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`); returns `404` for other companies, non-applicants, or when consent is off
- `GET /api/staff`
- `GET, POST /api/interviews`, `GET /api/interviews/:id`, `GET /api/interviews/:id/ics` (`text/calendar` `.ics` download scoped to company), `PATCH /api/interviews/:id`, `POST /api/interviews/:id/cancel|complete|feedback`
- `GET, POST /api/offer-templates`, `PATCH /api/offer-templates/:id`, `POST /api/offer-templates/:id/approve` (`ADMIN` only)
- `GET /api/offers`, `POST /api/applications/:id/offers`, `GET, PATCH /api/offers/:id`, `POST /api/offers/:id/issue`, `GET /api/offers/:id/pdf`
- `GET /api/onboarding`, `GET, POST /api/applications/:id/onboarding-tasks`, `PATCH /api/onboarding-tasks/:id`
- `GET /api/dashboard/hr`
- `GET /api/analytics/summary|volume|funnel|time-to-hire|offers`, `GET /api/analytics/export.pdf`, `GET /api/analytics/export.xlsx` -> Supports `?period=this_month|last_30_days|last_90_days`, explicit `dateFrom`/`dateTo`, `jobId`, `status`; returns `stageBreakdown`, `rejectionBreakdown` (internal category counts), `topSkills`, `interviewRatings`, and downloadable PDF/Excel reports showing active date range

### Admin (`ADMIN`)
- `GET /api/admin/overview`
- `GET, POST /api/admin/users`, `PATCH /api/admin/users/:id`
- `GET, PATCH /api/admin/company`, `PATCH /api/admin/company/verification` (`{ "status", "note" }`), `GET /api/admin/jobs`, `POST /api/admin/jobs/:id/approval` (`{ "status": "APPROVED" | "CHANGES_REQUESTED", "note" }`)
- `GET /api/admin/activity?actorId=&action=&entityType=&dateFrom=&dateTo=&page=&pageSize=` -> Returns filtered activity entries + `filters` options (`actors`, `actions`, `entityTypes`)
- `GET /api/admin/notifications`, `POST /api/admin/notifications/:id/retry`
