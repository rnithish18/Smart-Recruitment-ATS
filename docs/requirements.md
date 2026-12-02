# Requirements Summary

Derived from `PROJECT_SPEC.md` and `AGENTS.md`.

## Functional Requirements
1. **Multi-tenant Company Isolation:** Multiple companies exist in one instance (e.g., Tidewell Labs, Marigold Freight). Staff (`ADMIN`, `HR`) belong to exactly one company and can only access their own company's records. Candidates belong to no company and can only access their own profile, resumes, applications, interviews, offers, and candidate-assigned onboarding tasks.
2. **Authentication & Accounts:**
   - Candidate self-registration (`/register`) always assigns `CANDIDATE` role and `company_id = null`.
   - Staff accounts (`ADMIN`, `HR`) are created by a company `ADMIN` with a one-time temporary password (`must_change_password = true`). Until changed, the user can only change their password or sign out.
   - Passwords hashed with `argon2id` (minimum 10 characters).
   - Cookie sessions stored in PostgreSQL (`connect-pg-simple`) with 8-hour idle timeout and 24-hour absolute limit, rotated at sign-in.
   - Deactivating a user or changing their role revokes their active sessions.
3. **Jobs:** Lifecycle `DRAFT -> PUBLISHED -> CLOSED -> ARCHIVED` (and `DRAFT -> ARCHIVED`). Closed and archived jobs are read-only; archiving is blocked while any application is still active.
4. **Candidate Profile, Resumes & Applications:**
   - Complete profile (`full_name`, `city`, `headline`, `years_experience`, at least one skill) and uploaded resume (PDF/DOCX, <= 5 MB, signature-verified) required to apply.
   - One application per candidate per job (DB unique constraint), recorded only while job is `PUBLISHED`.
   - Application starts tracked on first open of apply form.
5. **Pipeline & Transitions:**
   - Stages: `APPLIED -> SCREENING -> INTERVIEW -> SELECTED -> OFFERED -> HIRED` (plus `REJECTED` and `WITHDRAWN`).
   - Single transactional status transition service using optimistic locking (`version`) and append-only `application_status_history`.
6. **Interviews & Feedback:**
   - Scheduled only in `INTERVIEW` stage; future start, `ends_at > starts_at`, >= 1 same-company active staff participant, overlap check for candidate and participants.
   - Completion allowed only after start time; assigned participants submit one feedback each (rating 1–5, recommendation, notes).
7. **Offer Letters & Onboarding:**
   - Templates with strict placeholder allowlist (`{{candidate_name}}`, `{{job_title}}`, `{{company_name}}`, `{{salary}}`, `{{currency}}`, `{{start_date}}`, `{{offer_date}}`), drafted by HR/Admin and approved by Admin.
   - Issuing freezes letter snapshot, generates PDF with embedded IBM Plex Sans (supporting `₹`), moves application to `OFFERED`, and notifies candidate.
   - Accepting moves application to `HIRED` and creates default onboarding checklist.
8. **Notifications (Outbox):** Transactional `notifications` rows processed by an outbox worker (`FOR UPDATE SKIP LOCKED`) with 1m / 5m / 15m retries, supporting `smtp` and `simulated` modes, plus Admin retry.
9. **Analytics & Audit:** Defined denominators/numerators, timezone-aware date filtering, `activity_logs` for all key mutations, and `npm run check:integrity`.

## Non-Functional Requirements
- **Security:** Server-side authorization on every endpoint; 404 for cross-company/cross-candidate records; CSRF protection (`csrf-sync`); `helmet` CSP; rate limiting; private upload storage outside web root.
- **Accessibility & UI:** WCAG 2.2 AA, keyboard navigation, 2px accent focus ring, light-theme tokens only, IBM Plex Sans/Mono self-hosted, responsive desktop (1440px/768px) and mobile (390px/360px).
