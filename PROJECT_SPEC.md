# Smart Recruitment and Applicant Tracking System (ATS)

Web Development Internship. Industry: HR Tech / SaaS. Duration: four weeks.

## 1. What we are building

A recruitment platform where companies manage job openings, applicants, interviews, offer letters and onboarding, with separate experiences for Admin, HR and Candidate.

**Problem.** Recruitment teams spread job posts, resumes, interview schedules and offer decisions across disconnected tools. This causes duplicate records, missed follow-ups, inconsistent candidate communication and little visibility into hiring performance.

**Solution.** One secure web application covering the hiring lifecycle from job publication to offer and onboarding, with role-based access enforced on the server and a traceable history of every application stage change.

## 2. Objectives

| Area | Target |
|---|---|
| Role-specific access | Separate Admin, HR and Candidate dashboards; permissions enforced on the server |
| Jobs and applications | Staff create, edit, publish, close and archive jobs; candidates apply through validated forms |
| Pipeline visibility | Applied, Screening, Interview, Selected, Offered, with controlled transitions and an audit trail |
| Communication and scheduling | Interview scheduling and email for meaningful events, with delivery status and retry |
| Offers and onboarding | Offer letters from approved templates, offer status, next steps, no exposure of other candidates' data |
| Hiring analytics | Openings, applications, stage conversion, time-to-hire, offer acceptance |
| Security and reliability | Protected resumes and personal data, input validation, tested authentication, authorization and uploads |

## 3. Roles and journeys

- **Visitor:** searches published jobs, registers, signs in.
- **Candidate** (self-registers, belongs to no company): completes profile, uploads resume, applies, tracks status, sees interviews, accepts or declines offers, completes onboarding tasks.
- **HR** (belongs to one company): creates and publishes jobs, reviews applications, moves candidates through the pipeline, schedules interviews, records feedback, issues offers, tracks onboarding, views analytics.
- **Admin** (belongs to one company): everything HR can do, plus company settings, users and roles, offer template approval, the company-wide activity log and the email delivery log.

The system supports several companies. Each company's data is isolated.

## 4. Permission matrix

| Action | Visitor | Candidate | HR | Admin |
|---|---|---|---|---|
| View published jobs | Yes | Yes | Yes | Yes |
| Register as candidate | Yes | No | No | No |
| Manage users and roles | No | No | No | Own company |
| Edit company settings | No | No | No | Own company |
| View company-wide activity log | No | No | No | Own company |
| Manage jobs | No | No | Own company | Own company |
| Submit or withdraw application | No | Own | No | No |
| View applications | No | Own | Own company | Own company |
| View an application's stage history | No | Own, stages and dates only | Own company | Own company |
| Move pipeline stage | No | No | Own company | Own company |
| Download resume | No | Own | Applicants to own company | Applicants to own company |
| Schedule, reschedule, cancel, complete interview | No | No | Own company | Own company |
| View interview | No | Own, without feedback | Own company | Own company |
| Submit interview feedback | No | No | If assigned | If assigned |
| Read interview feedback | No | No | Own company | Own company |
| Draft offer templates | No | No | Own company | Own company |
| Approve offer templates | No | No | No | Own company |
| Create and issue offers | No | No | Own company | Own company |
| Accept or decline offer | No | Own | No | No |
| Onboarding tasks | No | Complete own | Own company | Own company |
| Analytics | No | No | Own company | Own company |
| Email log and retry | No | No | No | Own company |
| Smart match & skill gap | No | Own (recommended jobs & match) | No | No |
| Resume check analysis | No | Own resumes | No | No |
| Interview practice bank | No | Own | No | No |
| One-click apply with saved profile | No | Own | No | No |
| Upload, view, or delete own profile photo | No | Own | No | No |
| View candidate profile photo | No | Own | Applicants to own company (if consented) | Applicants to own company (if consented) |
| Edit own profile links | No | Own | No | No |
| View candidate profile links | No | Own | Applicants to own company | Applicants to own company |
| Save, remove, or view own saved jobs | No | Own | No | No |
| Career roadmap, achievements & practice counter | No | Own | No | No |
| Career assistant chat history (get/post/delete) | No | Own (read-only rule-based assistant) | No | No |

Account rules:
- Only candidates can self-register. A registration request can never choose a role or company.
- There is no public company sign-up. Companies and their first Admin come from the seed script.
- Admin creates staff accounts with a temporary password that is shown once and not emailed. Until the user changes it, they can only change it or sign out.
- Admin cannot deactivate or demote themselves, and a company always keeps one active admin.
- Deactivating a user or changing their role ends their sessions.

## 5. Pages and routes

**Public**
- `/` job board home: short headline, search box, newest openings
- `/jobs` search with location, employment type and work mode filters, paginated
- `/jobs/:slug` job detail and apply button
- `/login`, `/register`

**Candidate**
- `/candidate` current application statuses, upcoming interviews, pending offers, next actions, profile completeness
- `/candidate/profile` profile and resumes
- `/candidate/apply/:jobId` choose resume, cover note, review, submit
- `/candidate/applications` and `/candidate/applications/:id`
- `/candidate/interviews`
- `/candidate/offers/:id` read letter, download PDF, accept or decline
- `/candidate/onboarding`

**HR**
- `/hr` "needs attention" list: new applications, no stage change for 7+ days, today's and upcoming interviews, missing feedback, offers awaiting reply
- `/hr/jobs`, `/hr/jobs/new`, `/hr/jobs/:id`
- `/hr/pipeline` board and table views
- `/hr/applications/:id` candidate detail
- `/hr/candidates` search the company's applicants
- `/hr/interviews` calendar and list
- `/hr/offers`, `/hr/onboarding`, `/hr/analytics`
- `/hr/offer-templates` draft templates; the approve action appears only for Admin

**Admin** (can also open all HR pages)
- `/admin` users by role, open jobs, recent activity, failed emails, templates awaiting approval
- `/admin/users`, `/admin/company`, `/admin/activity`, `/admin/notifications`

**Shared:** 403, 404 and error pages; `/styleguide` (development only) showing all tokens and components.

### 5.1 Key screen layouts

- **Pipeline:** columns Applied, Screening, Interview, Selected, Offered with counts. Final statuses sit behind a "Closed" filter. Each compact card shows name, job, days in stage and next interview. Clicking opens a side panel. Dragging is allowed only to valid columns; a "Move to" menu does the same by keyboard. Rejecting asks for a reason.
- **Candidate detail:** main area with Overview, Interviews, Offer and Activity (stage history and logged actions for this application) tabs; side column with current stage, the next valid action as the primary button, contact details and resume download.
- **Candidate application:** vertical timeline of stages with dates, current stage marked, one sentence about what happens next.
- **Job editor:** single-column form in clear sections, "Save draft" and "Publish job" always reachable, warning before leaving with unsaved changes.
- **Analytics:** filter bar (job, date range, status); one compact strip of headline numbers with their definitions (job openings, applications, completion rate, time-to-hire, offer acceptance, interview scheduling reliability, notification success); funnel as horizontal bars with counts and conversion; applications per week; time-to-hire; offer outcomes. Charts have labelled axes and a table alternative. Notification success also appears at the top of `/admin/notifications`.

## 6. Business rules

### 6.1 Jobs
- Fields: title, department, location, work mode (onsite, hybrid, remote), employment type (full-time, part-time, contract, internship), description, requirements, optional salary range and currency, number of openings.
- Allowed changes: DRAFT to PUBLISHED, PUBLISHED to CLOSED, CLOSED to ARCHIVED, DRAFT to ARCHIVED.
- Draft and published jobs can be edited. Closed and archived jobs are read-only.
- Only published jobs are public and accept applications. Closing keeps existing applications, which can still move through the pipeline.
- A job can be archived only when none of its applications is still active (every one is hired, rejected or withdrawn). Hiring someone does not close a job automatically.
- Archived jobs are hidden by default but stay in analytics.

### 6.2 Profile, resume and application
- Profile: full name, phone (optional), city, headline, years of experience, skills, plus optional profile photo (hidden from recruiters by default) and optional profile links. Do not collect date of birth, gender or government IDs.
- Resume: PDF or DOCX, maximum 5 MB (configurable). Check extension, declared type and file signature; a DOCX must contain `word/document.xml`. The database stores only metadata and a storage key.
- An application needs a complete profile (full name, city, headline, years of experience and at least one skill) and a resume. The cover note is optional (2000 characters).
- One application per candidate per job, including after rejection or withdrawal, enforced by a database constraint. Check inside the transaction that the job is still published.
- A resume used by an application cannot be deleted.
- Record an application start the first time a candidate opens the apply form.

### 6.3 Pipeline and status transitions

| From | To | Who | Condition |
|---|---|---|---|
| APPLIED | SCREENING | HR, Admin | |
| SCREENING | INTERVIEW | HR, Admin | |
| INTERVIEW | SELECTED | HR, Admin | At least one completed interview with feedback, and none still scheduled |
| SELECTED | OFFERED | System | An offer is issued |
| OFFERED | HIRED | System | Candidate accepts |
| OFFERED | WITHDRAWN | System | Candidate declines; reason "offer declined" |
| APPLIED, SCREENING, INTERVIEW, SELECTED | REJECTED | HR, Admin | Reason required |
| APPLIED, SCREENING, INTERVIEW, SELECTED | WITHDRAWN | Candidate | Own application |

- No skipping and no moving backwards. HIRED, REJECTED and WITHDRAWN are final.
- Submitting an application writes the first history row (no previous status to APPLIED) in the same transaction.
- Rejecting or withdrawing cancels future interviews (with the reason filled in automatically) and removes any draft offer.
- Exactly one service function changes application status. In one transaction it checks permission and current status (optimistic locking with a version number), updates the application, appends a history row (from, to, actor, reason, time) and queues emails. A stale request returns 409 and the UI reloads the record.
- Candidates see their status but never internal reasons or notes.

### 6.4 Interviews and feedback
- Only for applications in INTERVIEW.
- Fields: title, type (phone, video, onsite), start, end, time zone, meeting link or location, participants (active staff of the same company).
- Require a future start, end after start, at least one participant, a link for video or a location for onsite, and no overlap for any participant or the candidate.
- Scheduling, rescheduling and cancelling notify the candidate and participants.
- Rescheduling saves the old and new times in the activity log and increases a reschedule count. Cancelling needs a reason.
- Status: SCHEDULED, COMPLETED, CANCELLED. Completion is allowed only after the start time.
- After completion each assigned participant may submit one feedback: rating 1 to 5, recommendation (strong yes, yes, no, strong no) and notes.
- Staff get week, month and list views. Candidates see upcoming and past interviews.
- Build the week and month grids as our own components with date-fns. Ask before adding a calendar library.

### 6.5 Email notifications
- Events: application received, application rejected, interview scheduled, rescheduled or cancelled, offer issued, offer accepted or declined (to the staff member who issued it).
- Outbox pattern: the event writes a notification row in the same transaction. A worker inside the API process claims each pending row in a short transaction before sending it (select with `FOR UPDATE SKIP LOCKED`, then move `next_attempt_at` forward), so another worker skips it. It retries after 1, 5 and 15 minutes. After the third retry fails the row is FAILED. A unique idempotency key prevents duplicate rows.
- Admin sees status, attempts and last error, and can retry failed emails.
- `MAIL_MODE=smtp` (Mailpit locally) or `simulated`. Simulated messages are shown as "Simulated, not sent". With SMTP, SENT means the mail server accepted the message, not that it reached an inbox.
- Emails have HTML and plain text versions and never contain internal notes or other candidates' data.

### 6.6 Offer letters
- Templates use only these placeholders: `{{candidate_name}}`, `{{job_title}}`, `{{company_name}}`, `{{salary}}`, `{{currency}}`, `{{start_date}}`, `{{offer_date}}`. Reject unknown ones. Plain substitution, no code execution.
- HR or Admin drafts a template; Admin approves it. Only approved templates can be used. Editing an approved template returns it to draft.
- One offer per application, created only when it is SELECTED. Status: DRAFT, ISSUED, then ACCEPTED or DECLINED.
- Issuing freezes the letter text, creates a privately stored PDF, moves the application to OFFERED and notifies the candidate. Issued offers cannot be edited.
- The candidate reads, downloads, then accepts or declines after a confirmation. A decline reason is optional.
- The PDF must show ₹ correctly, and PDFKit's built-in fonts leave it blank. Embed IBM Plex Sans: commit the Regular and SemiBold `.woff` files and the licence from the `@ibm/plex-sans` package into `backend/assets/fonts/`. Fetch the package with `--ignore-scripts`, because its install script runs IBM telemetry, and do not keep it as a dependency. Add a test that reads ₹ back from a generated PDF.

### 6.7 Onboarding
- Acceptance creates a default checklist. Candidate tasks: confirm joining date, read the company handbook. HR tasks: prepare accounts and laptop, assign a buddy, schedule orientation.
- HR can add and edit tasks with an owner and due date. Candidates see only the tasks assigned to them on their own application, and can complete only those.

### 6.8 Search, lists and activity history
- Search, filter, sort and paginate on the server (default 20 rows, maximum 100).
- Candidate search by name, email or skill. Application filters: job, stage, applied date range.
- Log who did what, to which record and when, for jobs, applications, interviews, offers, templates, users and company settings.

### 6.9 Dates and time zones
- Store timestamps in UTC as `timestamptz`. Store date-only values (joining date, due date) as dates.
- Show times in the viewer's time zone with a zone label. Analytics date filters use the company time zone.
- Show money in the record's currency using `Intl.NumberFormat`.

## 7. Data model

UUID primary keys (except `roles`), foreign keys everywhere, `created_at` and `updated_at` on changeable records. Where Prisma's schema cannot express a check constraint, add it with SQL in the migration.

| Table | Important fields and constraints |
|---|---|
| roles | code (primary key: ADMIN, HR, CANDIDATE), label |
| companies | name, slug (unique), time_zone, currency |
| users | email (unique, case-insensitive), password_hash, full_name, role_code, company_id (null only for candidates; check constraint), is_active, must_change_password, last_login_at |
| sessions | used by connect-pg-simple (create it in a migration) |
| jobs | company_id, created_by, slug (unique), job fields, status, published_at, closed_at, archived_at |
| candidate_profiles | user_id (unique), phone, city, headline, years_experience, skills |
| resumes | candidate_id, storage_key (unique), original_name, mime_type, size_bytes, sha256, deleted_at |
| application_starts | job_id and candidate_id (unique together), started_at, completed_at |
| applications | job_id and candidate_id (unique together), resume_id, cover_note, status, version, submitted_at, status_changed_at |
| application_status_history | application_id, from_status, to_status, changed_by, reason, created_at (append only) |
| interviews | application_id, title, type, starts_at, ends_at (check end after start), time_zone, location_or_link, status, reschedule_count, cancel_reason |
| interview_participants | interview_id, user_id (composite key) |
| interview_feedback | interview_id and author_id (unique together), rating (1 to 5), recommendation, notes |
| offer_templates | company_id, name, body, status, approved_by, approved_at |
| offers | application_id (unique), template_id, salary, currency, start_date, status, letter_snapshot, pdf_key, issued_by, issued_at, responded_at, decline_reason |
| onboarding_tasks | application_id, title, description, owner_type, due_date, status, completed_at |
| notifications | company_id, recipient_user_id, event_type, to_email, subject, body, status, attempts, last_error, next_attempt_at, sent_at, provider_message_id, idempotency_key (unique) |
| activity_logs | company_id, actor_id, action, entity_type, entity_id, details (JSON), created_at |

Enums:
- job: DRAFT, PUBLISHED, CLOSED, ARCHIVED
- application: APPLIED, SCREENING, INTERVIEW, SELECTED, OFFERED, HIRED, REJECTED, WITHDRAWN
- interview: SCHEDULED, COMPLETED, CANCELLED
- template: DRAFT, APPROVED
- offer: DRAFT, ISSUED, ACCEPTED, DECLINED
- notification: PENDING, SENT, FAILED, SIMULATED
- onboarding task: PENDING, DONE
- onboarding task owner: CANDIDATE, HR

Index company_id, job_id, candidate_id, status, submitted_at and next_attempt_at.

## 8. API contract

Base path `/api`, JSON, cookie session, CSRF token on every write.
Errors: `{ "error": { "code": "", "message": "", "fields": {} } }`.
Lists: `{ "data": [], "page": 1, "pageSize": 20, "total": 0 }`.
Codes: 400 invalid, 401 signed out, 403 role not allowed or bad CSRF token, 404 missing or not yours, 409 conflict, 413 too large, 415 wrong file type, 429 too many requests.

| Area | Endpoints |
|---|---|
| Auth | GET /auth/csrf, GET /auth/me, POST /auth/register, /auth/login, /auth/logout, /auth/change-password |
| Public | GET /public/jobs, /public/jobs/:slug |
| My profile | GET, PUT /me/profile; GET, POST, DELETE /me/photo; GET, POST /me/resumes; GET /me/resumes/:id/file; DELETE /me/resumes/:id |
| My saved jobs & applications | GET /me/saved-jobs; POST, DELETE /me/saved-jobs/:jobId; POST /me/jobs/:jobId/application-start; POST /me/jobs/:jobId/applications; GET /me/applications, /me/applications/:id; POST /me/applications/:id/withdraw |
| My interviews, offers, onboarding | GET /me/interviews, /me/offers, /me/offers/:id, /me/offers/:id/pdf, /me/onboarding; POST /me/offers/:id/accept, /me/offers/:id/decline, /me/onboarding/:taskId/complete |
| Jobs | GET, POST /jobs; GET, PATCH /jobs/:id; POST /jobs/:id/publish, /jobs/:id/close, /jobs/:id/archive |
| Applications | GET /applications, /applications/:id, /applications/:id/history, /applications/:id/resume, /candidates, /candidates/:id/photo; POST /applications/:id/transitions |
| Interviews | GET, POST /interviews; GET, PATCH /interviews/:id; POST /interviews/:id/cancel, /interviews/:id/complete, /interviews/:id/feedback |
| Staff list | GET /staff (ID and name of active staff in your company, for choosing participants) |
| Templates | GET, POST /offer-templates; PATCH /offer-templates/:id; POST /offer-templates/:id/approve |
| Offers | GET /offers; POST /applications/:id/offers; GET, PATCH /offers/:id; POST /offers/:id/issue; GET /offers/:id/pdf |
| Onboarding | GET /onboarding; GET, POST /applications/:id/onboarding-tasks; PATCH /onboarding-tasks/:id |
| Dashboards and analytics | GET /dashboard/hr, /analytics/summary, /analytics/volume, /analytics/funnel, /analytics/time-to-hire, /analytics/offers |
| Admin | GET, POST /admin/users; PATCH /admin/users/:id; GET, PATCH /admin/company; GET /admin/overview, /admin/activity, /admin/notifications; POST /admin/notifications/:id/retry |
| Health | GET /health |

Document request and response examples in docs/api.md or an OpenAPI file.

## 9. Analytics definitions

Filters: job, date range and status. Date range uses the application submitted date unless a row says otherwise. The status filter applies to volume and lists, not to the funnel or rates, and the screen says so. Show numerator and denominator. A zero denominator shows "Not enough data", never 0% or NaN. Exclude records with impossible dates, and show how many were excluded.

| Metric | Definition |
|---|---|
| Job openings | Published jobs now, and their total openings |
| Application volume | Applications submitted in range, by week |
| Application completion rate | Application starts in range that were submitted, divided by all starts in range; also show the completed count |
| Pipeline conversion | Cohort: applications submitted in range, measured as of today. For each step, number that ever reached the next stage divided by number that reached the previous stage (Applied, Screening, Interview, Selected, Offered, Hired), from status history |
| Time-to-hire | Days from application submitted to offer accepted; median, average and sample size; only when both dates exist |
| Offer acceptance rate | Accepted divided by accepted plus declined, for offers issued in range; pending shown separately |
| Interview scheduling reliability | Interviews with a start time in range that have valid times and at least one assigned participant, divided by all interviews with a start time in range; also count cancellations and reschedules |
| Notification success | SENT divided by SENT plus FAILED; pending excluded; simulated reported separately and never counted as delivered |
| Access-control coverage | Allow and deny cases with passing tests, compared with the permission matrix (in the test report) |
| Data integrity | `npm run check:integrity` reports missing references, status that differs from latest history, OFFERED without an issued offer, HIRED without an accepted offer, and timestamps out of order |

## 10. Security and privacy

- Passwords: argon2id, at least 10 characters, generic sign-in errors.
- Sessions: 8 hour idle timeout, 24 hour absolute limit, destroyed at sign-out.
- Rate limits on sign-in (5 failures per 15 minutes per email and IP), registration and uploads.
- CSRF protection, helmet with a content security policy, same-origin in production (Vite proxy in development).
- Every query is scoped by company or candidate. Test for access to other people's records by ID.
- Resume and offer downloads send `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`.
- Never serve the uploads folder as static files.
- Validate environment variables at startup and stop if a required one is missing or invalid.
- No stack traces in production responses. Redact personal data in logs.
- Run `npm audit`; fix high and critical findings or document why not.
- Retention assumption (docs/privacy.md): applications and resumes are kept 12 months after a final status. Candidates can delete unused resumes. A deletion request is handled by a script that removes personal fields and files while keeping anonymous counts.
- Known limits to document: no malware scanning, no multi-factor sign-in, no password reset by email, issued offers cannot be withdrawn and do not expire.

## 11. Testing

- **Unit:** every allowed and refused status transition, analytics calculations with empty and inconsistent data, template placeholders, file checks, retry timing.
- **API integration** (separate test database): sign-in; a table-driven permission test over every protected endpoint using a visitor, two candidates, and HR and Admin from two companies; wrong, renamed and oversized uploads; duplicate and closed-job applications; two simultaneous stage changes; interview validation; offer lifecycle; email retry.
- **End to end** (Playwright):
  1. Candidate registers, completes profile, uploads a resume and applies.
  2. HR publishes a job, screens, schedules an interview, records feedback, selects and issues an offer.
  3. Candidate accepts; onboarding appears; tasks get completed.
  4. Admin creates an HR user and approves a template.
  5. Access across roles and companies is refused.
  6. The candidate journey also passes at mobile width, and main pages pass automated axe accessibility checks.
- Record real results in docs/test-report.md: commands, date, pass and fail counts, coverage.

## 12. Seed data

`npm run db:seed` is safe to run again and creates synthetic data only:
- Two fictional companies (Tidewell Labs, Marigold Freight), time zone Asia/Kolkata, currency INR
- One admin and two HR users per company
- 30 candidates with varied, realistic fictional names, example.com emails, and small generated PDF resumes marked as samples
- 10 jobs in all statuses and about 60 applications in all stages, with matching history over the last 90 days
- Past and future interviews, offers in every state, onboarding tasks, and some failed or simulated emails
- Dates relative to today, plus useful edge cases (stale application, missing feedback)
- Every seeded record obeys the business rules in section 6

The shared demo password comes from `SEED_PASSWORD`. List demo accounts in README.

## 13. Repository and environment

```
frontend/
backend/
shared/
database/migrations/
database/seed/
tests/e2e/
docs/
uploads/            (git-ignored)
docker-compose.yml
.env.example
README.md
```

- npm workspaces. Root scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`, `db:migrate`, `db:seed`, `check:integrity`.
- Configure Prisma so schema and migrations live under database/.
- .env.example (no real values): DATABASE_URL, TEST_DATABASE_URL, SESSION_SECRET, APP_URL, PORT, UPLOAD_DIR, MAX_UPLOAD_MB, MAIL_MODE, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM, SEED_PASSWORD.

## 14. Four-week plan

### Week 1: requirements, architecture, data model
Build:
- Requirements document, user journeys, low-fidelity wireframes, route map, API contract, ER diagram (Mermaid), permission matrix
- Repository, workspaces, Docker Compose, environment validation, lint, format, test setup, CI
- Database schema, first migrations, seed data
- Sign-up, sign-in, sign-out, password change, role and company checks
- App shell, design tokens, base components, `/styleguide`, first version of each role dashboard using real data

Done when: a fresh clone runs by following the README; each role reaches its own area and is refused elsewhere (tested); seed works; lint, type check and tests pass; I have approved the styleguide.

### Week 2: jobs, applications, pipeline
Build: job management and public job pages; candidate profile; resume upload; application submission; candidate search and filters with pagination; pipeline board and table; transitions and history; empty and error states; API tests; docs/status-transitions.md.

Done when: publish, apply and move through the pipeline work end to end; bad uploads, duplicate applications and illegal transitions are rejected and tested.

### Week 3: interviews, notifications, offers
Build: scheduling, rescheduling and cancellation; staff calendar and candidate views; feedback; email outbox and retry; templates and approval; offer lifecycle and PDF; onboarding; activity history; integration and authorization tests.

Done when: interview, selection, offer, acceptance and onboarding work end to end; emails appear in Mailpit or the simulated log; a failed email can be retried.

### Week 4: analytics, security, deployment
Build: analytics with job, date and status filters; handling of empty and inconsistent data; review of authentication, authorization, upload limits, file access, validation, secrets and errors; end-to-end tests; demo deployment; documentation and presentation.

Done when: every item in section 16 is verified.

Deployment: prefer one service serving the API and built frontend, plus managed PostgreSQL. Before choosing a host, check whether uploaded files survive restarts and whether outbound SMTP is allowed. If not, use private object storage and an email API, or simulated mode, and say so. Keep storage and email behind small interfaces. Write docs/deployment.md.

## 15. Documents to produce

- README: overview, architecture, features, roles, stack, setup, environment, commands, demo accounts, limitations
- docs/: requirements, user-journeys, wireframes/, route-map, er-diagram, permission-matrix, api, status-transitions, analytics-definitions, security, privacy, decisions, test-report, deployment, screenshots/
- docs/final-report.md: design decisions, security controls, known gaps, future improvements
- docs/presentation.md: a short technical presentation, 10 to 12 slides in Marp format

## 16. Final submission checklist

- [ ] GitHub repository with source, migrations, seeds, automated tests and setup instructions
- [ ] Separate working Admin, HR and Candidate experiences
- [ ] Job posting and application workflows
- [ ] Traceable pipeline with controlled transitions and status tracking
- [ ] Resume upload and candidate search
- [ ] Interview scheduling and rescheduling
- [ ] Email notifications with status and retry (real or clearly simulated)
- [ ] Offer letter generation, offer status and onboarding checklist
- [ ] Hiring analytics with defined denominators and date rules
- [ ] Permission tests for every role
- [ ] README, API documentation, .env.example
- [ ] Deployed demo or deployment guide, and screenshots
- [ ] Test report from a real run
- [ ] Final report and presentation
- [ ] No secrets, resumes or real personal data in the Git history
- [ ] Main branch runs from a fresh clone

## 17. How it will be evaluated

Role separation and server-side authorization; completeness of the recruitment lifecycle; usability of pipeline, search and scheduling; secure handling of resumes and personal data; data integrity; notification and offer workflows; test coverage; deployment and reproducibility; ability to explain limitations.

## 18. Decisions added beyond the original brief

These fill gaps in the internship brief and can be changed if the mentor prefers:
- Extra statuses HIRED, REJECTED and WITHDRAWN
- Selecting a candidate requires completed interview feedback
- Admin is per company; several companies are isolated from each other
- Time-to-hire runs from application submission to offer acceptance
- A declined offer ends the application
- Resumes are PDF or DOCX up to 5 MB; closed jobs cannot be reopened
- "Resume search" means searching candidates by name, email and skills; text inside resume files is not searched (confirm with the mentor)
- Companies are created by the seed script; there is no company sign-up
- A job with active applications cannot be archived, and selecting a candidate needs every interview completed or cancelled
- Issued offers cannot be withdrawn and do not expire
- Retry timing, session limits, rate limits, data retention period and seed data size
- The technology stack and visual design in AGENTS.md


## 19. Candidate Assistance & Redesign (Part 4)

All candidate-assistance features are rule-based and run inside our own server without external AI services, external API keys, or sending resume data anywhere. Never call these features "AI" in the UI or documentation.

1. **Smart match:** Jobs include `skills` (required skills array) and optional `min_experience_years`. Score = 80% share of required skills found in candidate skills (case-insensitive) + 20% experience fit. Displays percentage, `"Matches N of M skills"`, and matched/missing skills only to the candidate (`GET /me/recommended-jobs`, `GET /me/jobs/:jobId/match`). Never shown to HR or Admin and never used to rank or filter applicants.
2. **Skill gap:** Job detail page for signed-in candidates lists missing skills with plain rule-based study suggestions from a static map in `shared/`.
3. **Resume check:** `POST /me/resumes/:id/analysis` extracts text in memory from the candidate's own PDF or DOCX on the server without storing or logging the text, returning an `"Automated checklist, not a hiring decision"` covering contact details, standard sections (Experience, Education, Skills), length, bullet points, profile skill coverage, and optional job keyword coverage. Rate limited.
4. **Interview practice:** `/candidate/practice` lets candidates choose a job and review built-in behavioural, role-based, and skill-based practice questions with STAR-method tips. Typed practice notes remain in browser state only.
5. **One-click apply:** `"Apply with saved profile"` uses the saved profile and most recent resume behind a confirmation dialog naming the job and resume, then submits via existing application validation and duplicate checks.

## 20. Profile Photos, Links, Visual Refresh & Extended Candidate Features

All features below run locally with deterministic server rules, without external APIs, external image/link fetching, or "AI" wording.

### 20.1 Profile Photo Upload & Privacy
- Candidates may upload an optional profile photo (JPG, PNG, or WebP, max 2 MB) via drag-and-drop or `"Change photo"`, and remove it anytime (`"Remove photo"`).
- Server validates image magic bytes (JPG/PNG/WebP) and re-encodes via `sharp` to a square `256x256` WebP in memory (auto-orienting EXIF before stripping all EXIF/GPS/XMP metadata), then saves to the private upload folder under a random UUID key.
- Authorized endpoints: `POST /me/photo`, `GET /me/photo`, `DELETE /me/photo` (candidate-only own photo) and `GET /candidates/:id/photo` (HR/Admin for applicants of their own company only when `showPhotoToRecruiters` is enabled; returns `404` otherwise, serving `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`).
- `showPhotoToRecruiters` defaults to `false` (off) to mitigate bias during initial screening, accompanied by a one-line privacy note and a `"Preview as recruiter"` view on the candidate profile.

### 20.2 Profile Links (Validated, Never Server-Fetched)
- Optional candidate profile links: `linkedin`, `github`, `leetcode`, `hackerrank`, `kaggle`, `portfolio`, and one custom link (`otherLabel` + `otherUrl`).
- Server-side Zod validation requires `https://` only, rejects embedded credentials (`user:pass@`), enforces max 200 characters, matches exact platform domains (`linkedin.com`, `github.com`, `leetcode.com`, `hackerrank.com`, `kaggle.com` or their subdomains), permits any HTTPS host for `portfolio` and `otherUrl`, and rejects `javascript:`, `data:`, and unknown fields.
- Displayed as icon buttons with labels opening in a new tab (`rel="noopener noreferrer nofollow"`). Staff see candidate links only for applicants of their own company. The server never fetches or scrapes links and never displays solved or follower counts.

### 20.3 Profile Strength (8 Items) vs. Core Apply Requirements
- Profile strength tracks eight items (`name`, `city`, `headline`, `years of experience`, `skills`, `resume`, `photo`, and `at least one link`) via a completion ring and clickable tips on missing items.
- Because photo and links are optional and private by default, applying for a job continues to require the five core fields (`fullName`, `city`, `headline`, `yearsExperience`, `skills`) plus a valid resume.

### 20.4 Visual Polish & Candidate Productivity Features
- Fixed viewport left sidebar with bottom-pinned user card, refined role dashboards, lighter WCAG-AA-compliant placeholder text starting with `"e.g."`, original inline SVG illustrations across greeting, public home laptop checklist, onboarding clipboard, and empty states, plus gentle reduced-motion-safe entrances, count-ups, and one-shot bar/ring animations.
- **Next best step:** Single rule-based card selecting the top priority in strict order: (1) missing profile items, (2) no resume uploaded, (3) an issued offer waiting for a reply, (4) an interview scheduled in the next 7 days (linking to `/candidate/practice?jobId=...`), (5) a saved job closing soon (within 7 days), otherwise (6) `"Browse jobs"`, shown with a one-line reason.
- **Saved jobs:** Candidate-only `saved_jobs` table (`POST/DELETE /me/saved-jobs/:jobId`, `GET /me/saved-jobs`), bookmark button on job cards and details, and a Candidate Saved Jobs view (`/candidate/saved-jobs`).
- **Quick search (`Ctrl+K` / top bar):** Keyboard-accessible command dialog (`Ctrl+K` / `Cmd+K` and top bar trigger) to jump to workspace pages and search open jobs/candidates cleanly with focus management.
- **Interview prep:** `"Prepare"` action on each upcoming interview opening `/candidate/practice?jobId=...` for that role.

## 21. Candidate Career Cockpit, Career Tools & Offline Assistant

All cockpit metrics, career guidance, achievement counters, and Career assistant responses run deterministically on local Postgres data and `shared/` rule tables without external AI models, external URLs, or cross-candidate comparisons.

### 21.1 Honesty & Visual Constraints
- Every stat tile delta badge (`"+N from last week"` or percentage) is rendered only when the prior 7-day period has `>= 5` real records; otherwise it is hidden.
- Stat tile sparklines are hidden completely whenever all 7 series values are zero or absent (no flat placeholder lines).
- Sidebar header accommodates `56px` `BrandLogo` alongside `"Smart Recruitment ATS"` (maximum 2 lines) and `"Hire Smarter. Grow Faster."` (1 line), tightening vertical nav padding so `"My profile"`, the single Candidate `"Grow your career"` shortcut card (`/candidate/career`), and the pinned bottom user card fit without an inner scrollbar at standard laptop viewport heights (`768px`–`900px`).

### 21.2 Dashboard Cockpit Sections
- **Welcome hero:** Deep navy-to-violet gradient banner with `"Welcome back, <first name>"`, inline SVG waving hand, real weekly context (`interviewsThisWeek` / `applicationsThisWeek` / profile completion), `Explore jobs` + `My applications` CTAs, and lazy-loaded original SVG laptop scene showing unmodified `/brand/logo-v2.png` with gently circling glowing orbit ring and 3 drifting feature cards (static under `prefers-reduced-motion`).
- **Four cockpit tiles:** `Open jobs`, `My applications`, `Upcoming interviews`, `Pending offers` (offer-specific caption `"View offers"` / `"Review offer"`, never saved-jobs copy), chevron opening the corresponding view.
- **Recommended jobs for you:** Top 3 published openings scored by Smart match with matched vs missing skill chips, `"Matches N of M skills"`, salary band, work mode, bookmark button, `"Apply now"` confirmation apply, or `"Add your skills to see matches"` link when candidate skills are empty.
- **Profile completion & Today's focus & Your week:** Circular completion ring with 5 clickable checklist groups (`Personal information`, `Skills and experience`, `Resume`, `Portfolio links`, `Photo`), top-3 ordered rule-based `"Today's focus"` actions (`"You are all caught up"` when clear), 7-day `"Your week"` counts (`applicationsSent`, `interviewsAttended`, `profileUpdates`; or `"Not enough data"` when zero), and horizontal `"Application journey"` timeline (`Submitted` -> `Under review` -> `Shortlisted` -> `Interview` -> `Selected` -> `Offered` / `Rejected` / `Withdrawn`, real history dates, zero internal reasons) reused on `/candidate/applications`.

### 21.3 Candidate Career Tools & Practice Report
- **Career roadmap (`GET /api/me/career-roadmap`):** Step-by-step missing skills for a chosen `CAREER_LADDERS` role ordered by current open published job demand (`jobsCount`), paired with plain `"Search: ..."` phrases (no external links) and live profile completion progress bar.
- **Skill constellation:** Interactive SVG constellation on Career DNA grouping owned skills (lit) and target-role missing skills (dim) around `SKILL_DNA_DIMENSIONS`, with keyboard focus/hover inspection and a toggleable accessible table view.
- **Achievements (`GET /api/me/achievements`):** Ten event-based badges (`Profile complete`, `Resume added`, `Photo added`, `Link added`, `5 skills listed`, `First application`, `Interview scheduled`, `Offer accepted`, `Onboarding complete`, `First practice session`), locked progress rings, and simple badge-count level (`practiceSessionsCount` tracked as a single integer via `POST /api/me/practice-sessions`; no streaks or peer rankings).
- **Interview performance view:** Client-side self-check and STAR structure analysis (`structure`, `specifics`, `numbers`, `length`) on `/candidate/practice`, labelled `"Practice checklist, not an assessment"`.

### 21.4 Persisted Rule-Based Career Assistant
- **Backend (`backend/src/assistant/`):** Clean deterministic `assistantBrain` engine implementing status lookup, Smart match recommendations, skill-gap summaries, onboarding next steps, practice prep shortcuts, plain job field summaries, hiring stage explanations, and strictly whitelisted internal routes (`/jobs`, `/candidate/*`). Read-only: zero database mutations except saving chat messages in `assistant_messages`.
- **Endpoints:** `GET /api/me/assistant/messages`, `POST /api/me/assistant/messages` (rate-limited, Zod `.strict()` validated), and `DELETE /api/me/assistant/messages`, strictly candidate-scoped (owned user ID only; staff receive `403`, foreign IDs return `404`).
- **Floating widget:** Accessible bottom-right trigger (`>= 44px`) with animated glowing border and original SVG robot avatar, dismissible once-per-session speech bubble, expandable drawer with persisted history, suggested prompts, typing state, `aria-live` updates, `"Delete all"` button, `Escape` focus return, and `Ctrl+K` quick action integration.
