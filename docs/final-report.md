# Final Technical Report: Smart Recruitment and ATS

## Overview
This project delivers an end-to-end multi-company recruitment and applicant tracking system across four vertical-slice iterations:
1. **Week 1:** PostgreSQL schema and migrations, seed data, authentication (`argon2id`, PostgreSQL session store, CSRF synchronizer tokens), design tokens, reusable UI library (`/styleguide`), and role-specific dashboards.
2. **Week 2:** Job lifecycle management, public job search, candidate profiles, signature-verified resume uploads, application submission, candidate search, and Kanban/table pipeline with optimistic locking.
3. **Week 3:** Conflict-checked interview scheduling (`date-fns` week/month/list views), participant feedback, transactional email outbox worker (`FOR UPDATE SKIP LOCKED`, 1m/5m/15m backoff), offer templates with strict placeholder allowlist, embedded IBM Plex Sans PDF generation (`₹` verified), onboarding checklists, and Admin governance.
4. **Week 4:** Time-zone-aware hiring analytics with explicit numerators/denominators and impossible-date exclusion, table-driven permission matrix tests across 7 actors, accessibility checks (`axe-core`), and documentation.
5. **Redesign & Part 4 Candidate Assistance:** Unified 248px dark navy sidebar + top bar across Admin, HR, and Candidate, WCAG AA contrast verification suite (`contrast.test.ts`), Stage Donut / Top Skills / Line Chart analytics, and purely rule-based candidate features (Smart match 80/20 formula, Skill gap suggestions, in-memory PDF/DOCX Resume check, Interview practice bank, and One-click apply) running locally without external services.
6. **Profile Privacy, Visual Polish & Extended Candidate Tools:** Fixed viewport sidebar, optional EXIF-stripped `256px` WebP profile photos (`showPhotoToRecruiters` default `false` to prevent screening bias, `"Preview as recruiter"` dialog), strictly validated HTTPS profile links (never server-fetched), 8-item profile strength ring with clickable tips (keeping photo & links optional for job applications), saved jobs (`/candidate/saved-jobs`), deterministic `"Next best step"` card, `"Prepare"` interview prep links, original inline SVG illustrations, reduced-motion-safe entrances/count-ups, and keyboard `Ctrl+K` quick search. All extra candidate features are rule-based and not AI, and candidate photos and links remain optional and private by default.

## Key Design Decisions
- **Purely rule-based candidate assistance (not AI):** Smart match scores (`80%` skills + `20%` experience), skill gap tips, Resume check, Next best step, and Quick search run deterministically inside our own server and database without external AI models, external API calls, or storing/logging extracted resume text. Match scores are never exposed to HR or Admin, and candidates without listed skills see `"Add your skills to see matches"` instead of a zero percentage.
- **Optional and private-by-default photos & links:** Candidate profile photos and links are optional (never blocking job applications). Uploaded photos are signature-checked, re-encoded to square `256px` WebP via `sharp` (stripping EXIF and GPS metadata), stored outside the web root, served through authorized private endpoints with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`, and hidden from recruiters by default (`showPhotoToRecruiters = false`) until explicitly enabled. Profile links require `https://`, reject embedded credentials and mismatched domains, and are never fetched or scraped by the server.
- **E2E isolation (`ats_test`):** Playwright runs against dedicated servers (`NODE_ENV=test` on port `3002`, Vite on `5174`) backed by `ats_test`, leaving `ats_dev` cleanly seeded for demos.
- **Server-side authorization and 404 scoping:** Every service query scopes by `companyId` or `candidateId` and returns `404` on cross-tenant or cross-candidate IDs so record existence is never leaked.
- **Single transition service with optimistic locking:** All stage changes flow through `transitionApplicationStatus`, enforcing the state machine, history append, interview/draft-offer cleanup, and version-conflict detection (`409`).
- **Transactional outbox pattern:** Notifications are queued in the same database transaction as business mutations, preventing lost emails when SMTP is slow or unavailable, and supporting `simulated` mode locally.
- **Embedded IBM Plex Sans `.woff` fonts for PDFs:** Ensures `₹` renders reliably in offer letter PDFs without relying on PDFKit's built-in Latin-only fonts.

## Security Controls
- `argon2id` password hashing (min 10 chars), generic sign-in errors, rate limiting on login/registration/uploads.
- PostgreSQL `connect-pg-simple` sessions with 8h idle / 24h absolute limits, rotated on sign-in, and revoked on user deactivation or role change.
- `csrf-sync` synchronizer tokens on all mutating `/api` requests and `helmet` CSP headers.
- Private file storage outside web root (`UPLOAD_DIR`) with extension, MIME, size, and magic-byte/DOCX structure checks, served only with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.

## Known Gaps & Limitations
- No virus/malware scanning on uploaded resumes (mitigated by size limits, magic-byte/DOCX verification, and attachment-only download headers).
- No multi-factor authentication or email-based password reset (staff password resets are managed via Admin user creation + forced password change).
- Issued offer letters do not expire automatically and cannot be withdrawn once issued.
- Local development uses PostgreSQL 17 with `MAIL_MODE=simulated` rather than Docker Mailpit; switching to SMTP requires environment variable configuration only.

## Future Improvements
- Integrate ClamAV or cloud object storage scanning on uploaded resumes.
- Add S3/R2 storage adapter behind the existing file storage abstraction for multi-instance horizontal scaling.
- Add full-text indexing (PostgreSQL `tsvector` or external parser) for searching inside PDF/DOCX resume text.
- Add automated offer expiry dates and email-based self-service password reset tokens.
