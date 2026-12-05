# Final Technical Report: Smart Recruitment and ATS

## Overview
This project delivers an end-to-end multi-company recruitment and applicant tracking system built iteratively from Week 1 through Week 4, UI redesign & Part 4 candidate assistance, Logo v2 & Startup Energy Portal Preloader integration, **Levels 1–3**, and the full **Roadmap Complete** expansion (Parts 0–10).

## Completed Deliverables (Done)

### Core Platform (Weeks 1–4, Redesign, Logo v2 & Preloader)
- **Authentication, Security & Schema:** 32 PostgreSQL tables with 6 Prisma migrations, `argon2id` passwords, `connect-pg-simple` sessions (8h idle / 24h absolute, sign-in rotation), `csrf-sync` synchronizer tokens, `helmet` security headers, private `UPLOAD_DIR` resume/photo/onboarding storage (`<= 5 MB` PDF/DOCX & ID/Education doc signature checks; `<= 2 MB` `256px` EXIF-stripped WebP photos), and `npm run check:integrity` verifier.
- **Recruitment Lifecycle:** Company-scoped jobs, public job board, Kanban (`dnd-kit`) and table pipeline with optimistic locking (`409` conflict handling), overlap-checked interview scheduling, participant feedback, Admin-approved offer templates (`7`-placeholder allowlist), IBM Plex Sans offer PDFs (`₹` supported), transactional notification outbox (`FOR UPDATE SKIP LOCKED` with `1m/5m/15m` backoff), onboarding tasks, and timezone-aware hiring analytics.
- **Brand & Portal Preloader:** Unmodified supplied `logo-v2.png` inside a `40px` dark tile beside real IBM Plex Sans `"Smart Recruitment ATS"` text (`BrandLogo`), cropped/scaled browser/manifest icons, and external `#ats-preloader` energy portal in `frontend/index.html` (`0.25s` delayed fade-in, `prefers-reduced-motion`, `8s` safety timeout, keyboard-safe).

### Feature Expansion — Levels 1, 2 & 3 (24 / 24 Done)
- **Level 1 (Easy #1–#7):** Confirmed application withdrawal (`withdrawApplicationSchema` + job-named confirmation), optional `closingAt` job deadlines (`"Closes in N days"`, expired `409` guard, `"Closing soon"` bell items), `.ics` interview calendar downloads, `?` Keyboard Shortcuts modal, company-scoped CSV exports (formula-escaped, zero scores), non-blocking SHA-256 duplicate resume warnings, and Copy-link buttons.
- **Level 2 (Medium #8–#17):** Per-user email notification preferences respected by outbox (`suppressed-by-user-pref`), persistent in-app Notification Centre (`/notifications`) with unread badges & mark-read actions, self-service JSON data export & confirmation-gated account deletion, labeled multi-version resumes with single default priority used by One-click apply, SHA-256 hashed single-use simulated forgot/reset password & email verification flows (`"Simulated, not sent"`), per-user persisted light/dark theme toggle (passing 47 WCAG AA contrast pairs while keeping `#ats-preloader` dark), Job Alerts triggering notifications on matching publish, score-free factual 2–3 applicant comparison, fixed internal rejection reason categories (`rejectionBreakdown` on HR analytics, neutral outcome shown to candidates), and filtered Admin audit logs (`actorId`, `action`, `entityType`, `dateFrom`, `dateTo`).
- **Level 3 (Harder #18–#24):** Candidate Cover Letter Builder with deterministic templates integrated into apply flow, Candidate-only Career DNA skill radar & benchmark roles (`shared/src/careerDna.ts`), Candidate-only Smart Career Path progression ladders (`shared/src/careerPath.ts`), two plain embedded-font Resume Builder PDF templates (`Classic` & `Compact`), HR Analytics PDF and OpenXML `.xlsx` exports showing exact company-timezone reporting windows, Admin Company Verification & Job Approval workflows with `409` publish enforcement and audit entries, and `10s`-polling text-only per-application messaging (`<= 2000` chars, `15/min` rate limit, report dialog logging audit entries).
- **Roadmap Complete (Parts 1–9):**
  - **Shell & Performance:** `56px` sidebar brand block with `"Hire Smarter. Grow Faster."` tagline, per-user collapsible rail (`PATCH /api/me/sidebar`), bottom user card menu, lazy route code splitting (`1,371.75 kB` -> `364.98 kB` / `114.93 kB` gzip main JS bundle) with shared formatter extraction (`lib/jobs.ts`) and idle chunk preloading, and real 7-day sparklines (`changePercent` gated on `>= 5` prior data points).
  - **Dashboard, Jobs & Applications:** Original skyline/laptop/rocket welcome SVG, latest-application progress ring, interview details links, real activity timeline, candidate-only `"Career insights"`, salary/experience job filters & `newest`/`closingSoon`/`bestMatch` sorting, similar roles (`department` or `>= 40%` skill overlap), Saved Jobs department/location filters & 2–3 role comparison, mapped application stage tabs, `"Application insights"` (`"Not enough data"` when `< 5`), downloadable Application details PDF (`/api/me/applications/:id/pdf`), and 14-day stale reminders.
  - **Interviews & Onboarding:** Summary tiles, keyboard-accessible Month Calendar + List view, countdowns, join buttons, interviewer roles, prep checklists (`PUT /api/me/interviews/:id/checklist`), `24h`/`1h` reminders, HR opt-in `"View feedback"` (`PATCH /api/interviews/:id/shared-summary`, never leaking internal ratings/notes), 5-step onboarding stepper, signature-checked private `<= 5 MB` ID & Education uploads (zero bank details), HR document/form verification, and completion certificate PDF (`/api/me/onboarding/:applicationId/certificate.pdf`).
  - **Profile, Career Hub & SEO:** Structured Education, Work experience, Projects, and Certifications CRUD (`404` cross-candidate isolation), `?inline=1` PDF resume preview (`frame-ancestors 'self'`; DOCX stays `attachment`), `50% / 30% / 20%` Career Readiness Score, Career Hub tiles with `"Search: ..."` skill gaps and real open-job **Job market insights**, Practice timer/checklist/`localStorage` history, public `<title>` / canonical / Open Graph / `JobPosting` JSON-LD, `GET /robots.txt` + `GET /sitemap.xml`, and `EXPLAIN`-verified composite indexes.

## Rule-Based Architecture & Safety Guarantees
- **Purely rule-based candidate assistance (no AI):** Smart Match (`80%` skills + `20%` experience), Skill Gap tips, in-memory Resume Check (`"Automated checklist, not a hiring decision"`), Interview Practice prompts, Career DNA grouping, Career Path ladders, and Cover Letter templates use deterministic local rules in `shared/` and `backend/`. The word `"AI"` never appears in product copy, and hiring teams never see candidate match scores or rankings.
- **Optional, private-by-default photos & un-fetched links:** Profile photos default to `showPhotoToRecruiters = false` and are never attached to applications unless a candidate explicitly consents; HTTPS links are validated without server fetching or scraping.
- **Honest simulated email mode:** Under `MAIL_MODE=simulated`, reset password, email verification, and outbox notifications record entries in PostgreSQL with `"Simulated, not sent"` notices rather than sending external emails.

## Skipped Items (Levels 1–3)
- None — all 24 features across Levels 1, 2, and 3 were implemented, unit/integration tested, E2E browser verified, and merged to `main`.

## Level 4 Excluded Items (Do Not Build — Scope & Constraints)
1. **Google / OAuth social sign-in:** Excluded because external OAuth client secrets, domains, and redirect apps sit outside local single-host setup.
2. **Real-time WebSocket chat:** Excluded so application messages stay auditable, `httpOnly` cookie session-scoped, and reliable via `10s` polling without socket state infrastructure.
3. **External AI / LLM text generation APIs:** Excluded by project rules (`never write "AI"` or call external paid AI services) and to preserve deterministic privacy.
4. **Vector embeddings / semantic job search:** Excluded because structured PostgreSQL queries and deterministic keyword matching serve company hiring volumes without external vector stores.
5. **Built-in WebRTC video / voice interview rooms:** Excluded because media relay servers (TURN/SFU) exceed local ATS scope; interviews record scheduled external links cleanly.
6. **Automated browser/server coding assessment sandboxes:** Excluded because untrusted user code execution requires isolated container runners outside the ATS application boundary.
7. **Legally binding third-party digital signatures:** Excluded because PKI/e-signature providers require paid SaaS contracts; offers track authenticated accept/decline transitions with snapshot PDFs.
8. **External job board syndication integrations:** Excluded because external board APIs require paid partner credentials and webhook endpoints.
9. **Multi-language UI translation (i18n):** Excluded because consistent single-locale English (`IBM Plex Sans` + company `timeZone` formatting) meets project requirements.
10. **Cloud/SaaS production deployment:** Excluded by strict project rules against cloud deployment or paid third-party hosting.

## Blocked Items
- None during implementation, verification, or GitHub pushes to `origin`.

## User Checklist
- [ ] **Local run check:** Pull `main`, copy `.env.example` to `.env` if needed, run `npm run db:migrate && npm run db:seed && npm run dev`, and browse `http://localhost:5173` (test `Career tools`, light/dark theme toggle, `/notifications`, `/admin/company` approvals).
- [ ] **Optional real email (Mailpit / SMTP):** Set `MAIL_MODE="smtp"` (with Docker Mailpit or SMTP credentials) in `.env` if you want real inbox delivery instead of `MAIL_MODE=simulated`.
- [ ] **Favicon small-size note:** Verify `favicon-32x32.png` / `favicon.ico` looks acceptable in browser tabs — fine interior `"A"` tie/person detail softens at `32x32` due to strict crop-and-scale fidelity to `docs/brand/logo-v2.png`.
- [ ] **Security before any future deployment:** Generate a fresh strong `SESSION_SECRET`, set secure production cookies behind HTTPS, and keep `backend/.env`, `uploads/`, and PostgreSQL credentials out of version control.
