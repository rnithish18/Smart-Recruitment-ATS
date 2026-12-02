# API Contract

Base path: `/api`
Format: `application/json` (except `multipart/form-data` for resume upload and `application/pdf` / binary for file downloads).
Auth: Cookie session (`httpOnly`, `SameSite=Lax`).
CSRF: Synchronizer token via `GET /api/auth/csrf`, sent in `x-csrf-token` header on all non-GET/HEAD/OPTIONS requests.

## Standard Envelopes
- **Error:**
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Invalid input",
      "fields": { "email": "Enter a valid email address" }
    }
  }
  ```
- **Paginated List:**
  ```json
  {
    "data": [],
    "page": 1,
    "pageSize": 20,
    "total": 0
  }
  ```

## Endpoints

### Health & Auth
- `GET /api/health` -> `{ "status": "ok", "database": "connected" }`
- `GET /api/auth/csrf` -> `{ "csrfToken": "..." }`
- `GET /api/auth/me` -> `{ "user": { "id", "email", "fullName", "role", "companyId", "mustChangePassword" } }` (or `401`)
- `POST /api/auth/register` -> `{ "email", "password", "fullName" }` -> `201` `{ "user": ... }` (always `CANDIDATE`, `companyId: null`)
- `POST /api/auth/login` -> `{ "email", "password" }` -> `200` `{ "user": ... }`
- `POST /api/auth/logout` -> `204`
- `POST /api/auth/change-password` -> `{ "currentPassword", "newPassword" }` -> `200` `{ "user": ... }`

### Dashboards (Week 1)
- `GET /api/me/overview` (`CANDIDATE`) -> `{ "profileComplete": boolean, "missingProfileFields": string[], "applicationsCount": number, "applicationsByStatus": Record<string, number>, "upcomingInterviews": [], "pendingOffers": [], "pendingOnboardingTasks": number }`
- `GET /api/dashboard/hr` (`HR`, `ADMIN`) -> `{ "newApplications": [], "staleApplications": [], "upcomingInterviews": [], "missingFeedback": [], "pendingOffers": [] }`
- `GET /api/admin/overview` (`ADMIN`) -> `{ "usersByRole": Record<string, number>, "openJobsCount": number, "recentActivity": [], "failedEmailsCount": number, "pendingTemplatesCount": number }`

### Week 2–4 Endpoints (Planned)
- Public: `GET /api/public/jobs`, `GET /api/public/jobs/:slug`
- Candidate: `/api/me/profile`, `/api/me/resumes`, `/api/me/jobs/:jobId/application-start`, `/api/me/jobs/:jobId/applications`, `/api/me/applications`, `/api/me/applications/:id/withdraw`, `/api/me/interviews`, `/api/me/offers`, `/api/me/offers/:id/accept`, `/api/me/offers/:id/decline`, `/api/me/onboarding`
- Staff Jobs & Pipeline: `/api/jobs`, `/api/applications`, `/api/candidates`, `/api/staff`
- Staff Interviews, Offers, Onboarding, Analytics: `/api/interviews`, `/api/offer-templates`, `/api/offers`, `/api/onboarding`, `/api/analytics/*`
- Admin: `/api/admin/users`, `/api/admin/company`, `/api/admin/activity`, `/api/admin/notifications`
