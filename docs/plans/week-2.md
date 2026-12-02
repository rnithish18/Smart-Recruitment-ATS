# Week 2 Plan: Jobs, Applications, Resume Upload, Search, and Pipeline

Reference: `PROJECT_SPEC.md` Section 14 (Week 2) and Sections 5–8.

## Vertical Slices
1. **Shared Contracts & Transition Matrix:**
   - `shared/src/transitions.ts`: canonical allowed transition map (`APPLIED -> SCREENING -> INTERVIEW -> SELECTED -> OFFERED -> HIRED`, plus `REJECTED` and `WITHDRAWN`), helper `getAllowedTransitions(status, role)`.
   - `shared/src/schemas/jobs.ts`, `shared/src/schemas/applications.ts`: Zod `.strict()` schemas for jobs, candidate profile, application submission, and stage transitions.
2. **Jobs (Backend + Public UI + HR UI):**
   - `GET /api/public/jobs`, `GET /api/public/jobs/:slug`
   - `GET /api/jobs`, `POST /api/jobs`, `GET /api/jobs/:id`, `PATCH /api/jobs/:id`, `POST /api/jobs/:id/publish`, `POST /api/jobs/:id/close`, `POST /api/jobs/:id/archive`
   - Public `/` & `/jobs` & `/jobs/:slug`; HR `/hr/jobs`, `/hr/jobs/new`, `/hr/jobs/:id` with unsaved-changes guard and archive/close confirmations.
3. **Profile, Resumes & Applications:**
   - Private upload storage (`UPLOAD_DIR/resumes/`) with extension, MIME, size (`<= 5 MB`), PDF `%PDF-` signature, and DOCX ZIP + `word/document.xml` verification.
   - `GET, PUT /api/me/profile`; `GET, POST, DELETE /api/me/resumes`; `GET /api/me/resumes/:id/file`
   - `POST /api/me/jobs/:jobId/application-start`; `POST /api/me/jobs/:jobId/applications`; `GET /api/me/applications`, `GET /api/me/applications/:id`, `POST /api/me/applications/:id/withdraw`
   - Candidate UI: `/candidate/profile`, `/candidate/apply/:jobId`, `/candidate/applications`, `/candidate/applications/:id`.
4. **Pipeline, Candidate Search & Application Detail:**
   - Single transactional `transitionApplicationStatus` service with optimistic locking (`version`), interview/offer cleanup on reject/withdraw, `application_status_history`, outbox `notifications` row, and `activity_logs`.
   - `GET /api/applications`, `GET /api/applications/:id`, `GET /api/applications/:id/history`, `GET /api/applications/:id/resume`, `GET /api/candidates`, `POST /api/applications/:id/transitions`
   - HR UI: `/hr/pipeline` (board with dnd-kit + keyboard Move-to menu + table toggle), `/hr/candidates`, `/hr/applications/:id`.
5. **Testing & Browser Verification:**
   - Unit tests for all allowed/refused transitions and file signature checks.
   - Supertest API integration tests for jobs, uploads (413/415), duplicate/closed-job applications, optimistic locking (409), and cross-company 404.
   - Playwright browser test at 1440px and 390px with screenshots.
