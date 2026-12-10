---
marp: true
theme: default
paginate: true
---

<div style="display:inline-flex;align-items:center;gap:12px;">
  <div style="position:relative;width:40px;height:40px;border-radius:10px;overflow:hidden;background:linear-gradient(145deg,#0B1442 0%,#1B2A63 100%);flex-shrink:0;">
    <img src="../frontend/public/brand/logo-v2.png" alt="" style="position:absolute;left:50%;top:50%;width:132%;height:auto;max-width:none;object-fit:contain;transform:translate(-50%,-46.5%);" />
  </div>
  <span style="font-weight:600;font-size:20px;">Smart Recruitment ATS</span>
</div>

# Smart Recruitment and Applicant Tracking System
Multi-Company Hiring Lifecycle Platform

- Roles: **Visitor**, **Candidate**, **HR**, **Admin**
- Stack: React 19, TypeScript, Express, Prisma, PostgreSQL 17

---

# Problem & Solution

- **Problem:** Job posts, resumes, interviews, and offers are scattered across spreadsheets and emails, causing missed follow-ups and weak visibility.
- **Solution:** One unified ATS covering job publication, candidate applications, controlled stage transitions, scheduling, offer PDFs, onboarding, and analytics.

---

# Architecture & Stack

- **Frontend:** React, TypeScript, Vite, TanStack Query, React Hook Form, Zod, Tailwind CSS, Radix UI, dnd-kit, Recharts, IBM Plex Sans.
- **Backend:** Node.js, Express, TypeScript (strict), Prisma ORM, PostgreSQL 17, `argon2`, `connect-pg-simple`, `csrf-sync`, `helmet`, PDFKit, Nodemailer.
- **Shared:** `shared/` workspace holds Zod `.strict()` schemas and canonical status transition rules.

---

# Data Model & Integrity

- 32 PostgreSQL tables with UUID primary keys, foreign keys, composite query indexes (`EXPLAIN`-verified), and SQL check constraints (including `onboarding_documents`, `onboarding_form_submissions`, `interview_preparation_checklists`, `candidate_educations`, `candidate_experiences`, `candidate_projects`, `candidate_certifications`, `job_alerts`, `cover_letters`, and `application_messages`).
- Append-only `application_status_history` synced with `applications.status` and optimistic locking (`version`).
- `npm run check:integrity` verifies status-history sync, offer-status alignment, and timestamp order.

---

# Role-Based Security

- Server-enforced permissions (`requireRole` + service-level `companyId`/`candidateId` checks).
- Cross-company or cross-candidate record access returns `404` to prevent enumeration.
- `argon2id` passwords, 8h idle / 24h absolute session timeouts, session rotation at sign-in, and session revocation on deactivation or role change.

---

# Resume Validation & Private Storage

- Uploaded resumes (`<= 5 MB`) stored outside web root with UUID keys.
- Verified by extension, MIME type, and file content (`%PDF-` for PDF; ZIP `PK` + `word/document.xml` for DOCX).
- Served via authorized endpoints with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.

---

# Recruitment Pipeline & Interviews

- Controlled transitions: `APPLIED -> SCREENING -> INTERVIEW -> SELECTED -> OFFERED -> HIRED`.
- Board (`dnd-kit` + keyboard `Move to...` menu) and sortable table views.
- Interviews enforce future start, `ends_at > starts_at`, participant/candidate overlap detection, and completed feedback before `SELECTED`.

---

# Offers, PDFs & Onboarding

- Templates support a strict 7-placeholder allowlist; Admin approval required.
- Issuing freezes `letter_snapshot`, renders a PDF with embedded **IBM Plex Sans** (verified `₹` glyph), moves application to `OFFERED`, and notifies the candidate.
- Acceptance moves application to `HIRED` and creates candidate & HR onboarding tasks.

---

# Transactional Outbox & Notifications

- Events write rows to `notifications` inside the business transaction.
- Worker claims rows using `FOR UPDATE SKIP LOCKED` and retries at 1, 5, and 15 minutes before marking `FAILED`.
- Supports `smtp` (Mailpit) and clearly labelled `simulated` mode (`"Simulated, not sent"`), with Admin retry.

---

# Hiring Analytics

- Filters: period (`this_month`, `last_30_days`, `last_90_days`), job, date range in `Asia/Kolkata`, and status.
- Explicit numerators/denominators, `"Not enough data"` on zero denominator, and exclusion of inconsistent dates.
- Recharts stage donut, top applicant skills, funnel cohort, internal rejection reason breakdown, and weekly trend line charts with table alternatives plus PDF and `.xlsx` exports showing active date ranges.

---

# Governance, Messaging & Account Security

- **Admin Approval & Company Verification:** Company verification (`Verified` required to publish) and Job Approval review workflows with reason tracking and `ActivityLog` audit trails.
- **Per-Application Messaging:** Text-only (`<= 2000` chars), `15/min` rate-limited candidate/recruiter messaging with `10s` polling and audit-logged report actions.
- **Notifications, Theme & Lifecycle:** Preference-respecting outbox, persisted Notification Centre, light/dark themes (`47` WCAG AA contrast checks), simulated forgot/reset password & email verification (`"Simulated, not sent"`), and self-service JSON export / deletion.

---

# Candidate Assistance & Career Cockpit (Rule-Based)

- **Candidate Cockpit & Cohesive Shell:** Fits `56px` logo + wordmark cleanly at `768px`–`900px` with `"Grow your career"` shortcut, `Ctrl+K` quick actions, lazy SVG laptop hero (`logo-v2.png`), `Today's focus`, `Your week`, horizontal `Application journey` from real history dates, and unified candidate page banners.
- **Smart match (80% skills + 20% experience)**, **Career roadmap** (demand-ordered missing skills, no external links), interactive **Skill constellation**, **10-badge Achievements** + privacy-safe practice counter, **STAR practice checklist** (`"Practice checklist, not an assessment"`), and offline read-only persisted **Career assistant** (`assistant_messages`, strict route whitelist) run purely via deterministic local rules — no AI model is connected yet.
- **Resume check & Privacy:** In-memory PDF (`unpdf`) / DOCX (`adm-zip`) `"Automated checklist, not a hiring decision"` without storing text; profile photos (`sharp` `256px` EXIF-stripped WebP) default private (`showPhotoToRecruiters = false`) and validated HTTPS links are never server-fetched.

---

# Testing & Quality Verification

- **Unit, API Integration & WCAG Contrast:** 26 test files / 140 tests passing across `shared` (`34`), `backend` (`58`, including 7-actor permission matrix, Levels 1–3, & Roadmap Complete suites), and `frontend` (`48`, including 47 light/dark WCAG AA contrast checks).
- **Performance, E2E, Accessibility & Data Integrity:** Route code splitting reduced main Vite entry bundle from `1,371.75 kB` to `364.98 kB` (`114.93 kB` gzip). All 10 Playwright specs pass against isolated `ats_test` across `1440px` and `390px` viewports (light & dark `axe-core` WCAG 2.2 AA scans, `0` console errors, `0` critical/serious violations) plus `0` integrity issues (`npm run check:integrity`).
