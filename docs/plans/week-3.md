# Week 3 Plan: Interviews, Email Outbox, Offers & PDF, Onboarding, Admin Governance

Reference: `PROJECT_SPEC.md` Section 14 (Week 3) and Sections 6.4–6.8, 8.

## Vertical Slices
1. **Shared Schemas & Template Placeholder Validation:**
   - `shared/src/schemas/week3.ts`: schemas for interviews, feedback, offer templates (allowlisted placeholders only), offers, onboarding tasks, staff user creation/updates, and company settings.
2. **IBM Plex Sans Font Embedding & PDF Generator:**
   - Fetch `@ibm/plex-sans` with `--ignore-scripts` into a temp folder, commit Regular and SemiBold fonts + license in `backend/assets/fonts/`.
   - Build `backend/src/services/pdfService.ts` and add a Vitest test reading `₹` back from a generated PDF.
3. **Interviews & Feedback:**
   - `GET /api/staff`, `GET/POST /api/interviews`, `GET/PATCH /api/interviews/:id`, `POST /api/interviews/:id/cancel`, `POST /api/interviews/:id/complete`, `POST /api/interviews/:id/feedback`, `GET /api/me/interviews`.
   - Overlap checks (participants + candidate), future-start/end-after-start checks, completion-after-start guard, reschedule counter + history, candidate view without internal feedback.
   - Custom `date-fns` Week/Month/List views at `/hr/interviews`, Candidate `/candidate/interviews`, and interview controls on `/hr/applications/:id`.
4. **Notification Outbox Worker & Admin Screens:**
   - Transactional `notifications` rows claimed via `FOR UPDATE SKIP LOCKED` with retry schedule (1m, 5m, 15m), `SIMULATED` / `SENT` / `FAILED` statuses, and Admin retry.
   - Admin endpoints and UI: `/admin/users` (one-time temp password, self-demote/deactivate guard, session revocation), `/admin/company`, `/admin/activity`, `/admin/notifications`.
5. **Offer Templates, Offer Lifecycle & Onboarding:**
   - Template drafting + Admin approval (editing approved template returns it to `DRAFT`).
   - Offer creation (`SELECTED`), issuing (freezes letter snapshot, writes private PDF, transitions `SELECTED -> OFFERED`), candidate read/download/accept/decline (`HIRED` + default onboarding tasks or `WITHDRAWN`), HR onboarding management.
   - UI: `/hr/offer-templates`, `/hr/offers`, `/hr/onboarding`, `/candidate/offers/:id`, `/candidate/onboarding`.
6. **Testing & Browser Verification:**
   - Unit tests for template placeholders, retry timing, PDF `₹` rendering.
   - API tests for interview validation/overlap, offer lifecycle, admin user guards, email outbox + retry, cross-company isolation.
   - Playwright browser tests at 1440px and 390px with screenshots.
