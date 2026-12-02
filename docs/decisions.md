# Architecture and Implementation Decisions

This file records non-obvious technical and product decisions in plain English: what was chosen, why, and the trade-off.

## 1. Local PostgreSQL 17 and Simulated Email Mode for Development

- **Decision:** Use the locally installed PostgreSQL 17 service on port 5432 with dedicated project role `ats_app` and databases `ats_dev` and `ats_test`, and set `MAIL_MODE=simulated` locally instead of running Docker Compose and Mailpit. Keep `docker-compose.yml` in the repository for anyone using Docker.
- **Why:** Docker Desktop / WSL 2 is not available on the development machine, while PostgreSQL 17 is installed and running locally.
- **Trade-off:** Outbound emails are persisted to the `notifications` table with status `SIMULATED` and inspected via the Admin Notifications UI rather than rendered in Mailpit locally. Switching to Mailpit or a real SMTP server later only requires changing environment variables (`MAIL_MODE=smtp`, `SMTP_HOST`, `SMTP_PORT`).

## 2. Shared Zod Schemas and Domain Types in `shared/`

- **Decision:** Place all status enums, validation schemas, and shared API DTO types in the `shared/` workspace package, imported by both `backend/` and `frontend/`.
- **Why:** Guarantees that client-side form validation and server-side request validation cannot drift apart, and avoids duplicating enum definitions.
- **Trade-off:** Requires building or resolving TypeScript paths across workspaces cleanly in both Vite and Node/tsx.

## 3. Session Store and CSRF Protection

- **Decision:** Use `express-session` backed by PostgreSQL (`connect-pg-simple`) with `httpOnly`, `SameSite=Lax` cookies, plus `csrf-sync` using a synchronizer token fetched from `GET /api/auth/csrf` and sent via `x-csrf-token` header on all state-changing requests.
- **Why:** PostgreSQL-backed sessions survive API restarts, allow immediate server-side session revocation when a user is deactivated or their role changes, and `csrf-sync` is actively maintained (unlike the archived `csurf`).
- **Trade-off:** Every state-changing client request must include the CSRF token header, and tests must fetch and attach it.

## 4. Database Access via Prisma + Raw SQL Constraints

- **Decision:** Use Prisma ORM with schema and migrations in `database/`, supplemented by raw SQL in migrations for constraints Prisma cannot express natively (e.g., case-insensitive unique email index, `users.company_id` null-only-for-candidates check constraint, `interviews` `ends_at > starts_at` check constraint, and `sessions` table for `connect-pg-simple`).
- **Why:** Keeps database-level invariants enforced even if data is modified outside the application layer, while retaining Prisma's type-safe queries and migration history.
- **Trade-off:** Requires careful migration authoring and testing against a real PostgreSQL instance.
