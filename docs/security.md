# Security Architecture and Controls

## Authentication & Sessions
- **Password hashing:** `argon2id` via `argon2`, minimum 10 characters, generic sign-in errors (`Invalid email or password`).
- **Session management:** `express-session` backed by PostgreSQL (`sessions` table via `connect-pg-simple`). Cookies are `httpOnly`, `SameSite=Lax`, `Secure` in production, rotated via `req.session.regenerate()` on sign-in/register, and destroyed on sign-out.
- **Timeouts:** Enforced server-side: 8-hour idle timeout (`lastActivityAt`) and 24-hour absolute timeout (`loginAt`).
- **Session revocation:** Deactivating a staff user or changing their role deletes their active rows from `sessions` inside the same database transaction.
- **Temporary passwords:** Staff accounts created by Admin require password change before accessing any staff endpoint (`mustChangePassword`).

## Authorization & Multi-Tenancy
- Every protected route requires authenticated session + explicit role check (`requireRole`).
- Every service query scopes by `companyId` (for `HR`/`ADMIN`) or `candidateId` (for `CANDIDATE`).
- Accessing another company's or another candidate's record returns `404` so record IDs cannot be enumerated.
- Unknown fields in request payloads are rejected by Zod `.strict()` schemas.

## Input, Upload & Transport Protections
- **CSRF:** Synchronizer token via `csrf-sync` (`GET /api/auth/csrf`, verified on `x-csrf-token` header for all mutating `/api` requests).
- **Rate limiting:** `express-rate-limit` on `/api/auth/login` (5 failed attempts / 15 min per IP + email), `/api/auth/register`, and `/api/me/resumes`.
- **Headers:** `helmet` with strict Content Security Policy (`objectSrc: 'none'`, `frameAncestors: 'none'`).
- **Uploads:** Resumes stored outside web root (`UPLOAD_DIR/resumes/`) under random UUID names; validated for extension, MIME type, size (`<= MAX_UPLOAD_MB`), and magic bytes (`%PDF-` for PDF; `PK\x03\x04` + `word/document.xml` for DOCX).
- **Private downloads:** Resume and Offer PDF downloads require authorization and send `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, and `Cache-Control: private, no-store`.
- **Logging:** Pino redacts passwords, cookies, authorization headers, and CSRF tokens. Production error responses omit stack traces.

## Dependency Audit (`npm audit`)
After running `npm audit fix` (and upgrading `multer` to `2.0.1`), `npm audit` reports 5 advisories requiring major breaking upgrades:
- `vitest` / `@vitest/mocker` / `tinypool` (dev/test-only; fix requires `vitest@5.1.2`). Not shipped in production runtime.
- `zod < 4.6.6` (high; fix requires `zod@4.6.7`). Mitigated by 1 MB Express JSON body limit and strict `.max()` bounds on all strings and arrays.
- `nodemailer <= 10.1.3` (high; fix requires `nodemailer@10.6.2`). In local development `MAIL_MODE=simulated` does not invoke Nodemailer; in SMTP mode only server-generated addresses and text are passed without raw attachments or external URL fetches.
