# Week 4 Plan: Analytics, Security Review, Full E2E, Docs & Presentation, Fresh Clone Test

Reference: `PROJECT_SPEC.md` Section 14 (Week 4) and Sections 9–17.

## Tasks
1. **Analytics (`backend/src/services/analyticsService.ts`, `analyticsRoutes.ts`, `frontend/src/pages/HrAnalyticsPage.tsx`):**
   - Pure calculation helpers tested for empty data (`"Not enough data"`, never `0%` or `NaN`), impossible dates (excluded and counted), median & average time-to-hire, cohort funnel conversion from `application_status_history`, completion rate, offer acceptance, interview scheduling reliability, and notification success (`SIMULATED` excluded from `SENT`).
   - Endpoints: `GET /api/analytics/summary`, `/api/analytics/volume`, `/api/analytics/funnel`, `/api/analytics/time-to-hire`, `/api/analytics/offers` with `jobId`, `dateFrom`, `dateTo`, `status` filters in company time zone.
   - UI: `/hr/analytics` with URL-persisted filters, headline metrics with numerators/denominators, Recharts funnel & weekly volume charts with labelled axes, and table alternative toggle.
2. **Security Review & Permission Matrix:**
   - Table-driven API permission test (`backend/tests/permissions.test.ts`) across Visitor, Candidate 1 & 2, HR & Admin from Company A & B.
   - Upgrade `multer` to v2.x and run `npm audit`.
   - Candidate deletion script (`database/delete-candidate.ts`) per Section 10 retention/privacy rule.
   - Audit every endpoint for 404 cross-tenant isolation, CSRF, unknown field rejection, and upload/download headers.
3. **Product Design Review & Full E2E + Axe Accessibility:**
   - Full lifecycle E2E test (`tests/e2e/full-lifecycle.spec.ts`) at 1440px and 390px with `@axe-core/playwright` accessibility checks and screenshots in `docs/screenshots/`.
4. **Documentation & Presentation:**
   - `docs/analytics-definitions.md`, `docs/security.md`, `docs/privacy.md`, `docs/deployment.md`, `docs/test-report.md`, `docs/final-report.md`, `docs/presentation.md` (10–12 Marp slides), update `docs/api.md` & `README.md`.
5. **Fresh Clone Test & Final Verification:**
   - Clone repo to a temporary directory, follow `README.md` step by step, run all checks, commit & merge `week-4` into `main`, and verify Section 16 checklist.
