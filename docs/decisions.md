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


## 5. Modern SaaS Dashboard Redesign & Rule-Based Candidate Assistance (Part 4)

- **Decision:** Updated the visual design system to a modern SaaS palette (`#F4F6FB` canvas, `#2457D6` primary blue, `#5B3FD0` violet brand gradient, `#0F1B3D`–`#1B2A63` dark navy sidebar across all three roles) and added deterministic rule-based candidate tools (`Smart match`, `Skill gap`, `Resume check`, `Interview practice`, `One-click apply`).
- **Why:** Unifies navigation across Admin, HR, and Candidate workspaces via a shared 248px sidebar + top bar, while helping candidates evaluate fit and improve resumes without calling external AI APIs or leaking scores to staff.
- **Trade-off:** Smart match uses exact/case-insensitive skill matching rather than semantic embeddings, which keeps scoring transparent, fast, and deterministic. Resume check uses server-side PDF/DOCX text extraction in memory via small local libraries without persisting extracted text.

## 6. Isolated Test Database for Playwright E2E Runs

- **Decision:** Configure Playwright (`playwright.config.ts`) to launch its own backend and Vite dev servers on dedicated ports (`3002` / `5174`) with `NODE_ENV=test` (targeting `TEST_DATABASE_URL` / `ats_test`) and seed `ats_test` cleanly in global setup.
- **Why:** Running E2E tests against `ats_dev` polluted the demo database with synthetic E2E test jobs (`Lifecycle Engineer ...`). Isolating E2E to `ats_test` keeps `ats_dev` pristine for local demos.
- **Trade-off:** Playwright runs slightly longer at startup to launch and verify its dedicated test server, in exchange for zero dev database pollution and parallel safety.

## 7. In-Memory Resume Extraction (`unpdf` & `adm-zip`) and CSRF Session Synchronization

- **Decision:** Replaced legacy `pdf-parse` with `unpdf` for PDF text extraction alongside `adm-zip` for DOCX XML parsing, and updated `GET /api/auth/csrf` and `POST /api/auth/login|register` to synchronize `req.session.save()` before returning and throttle `lastActivityAt` updates to 60-second intervals.
- **Why:** `pdf-parse@1.1.1` bundled an outdated `pdf.js` build that failed to parse valid PDFKit documents (`bad XRef entry`), whereas `unpdf` parses both PDFKit and standard PDFs cleanly without native bindings. Explicit session saves before CSRF responses eliminate concurrent GET/POST session overwrite races in PostgreSQL (`connect-pg-simple`).
- **Trade-off:** `unpdf` adds modern PDF.js serverless runtime code to `backend/node_modules`, and throttling `lastActivityAt` makes idle timeout tracking accurate to within 60 seconds rather than per-request milliseconds.

## 8. Cropped Brand Mark vs. Full Banner (`docs/brand/logo-banner.png`)

- **Decision:** Keep `docs/brand/logo-banner.png` unchanged in `docs/brand/` and extract only the `R` + swirl emblem onto a `#0F1B3D`–`#1B2A63` rounded-square tile (`frontend/public/brand/logo-mark.png`) plus favicons (`32px`, `180px`, `192px`, `512px`) for the app, `README.md`, and presentation title slide.
- **Why:** The full banner includes promotional copy (`AI-Powered Hiring` and `Seamless Onboarding`) and dark neon stage lighting that conflict with our rule-based product truthfulness and WCAG/SaaS UI design tokens. Cropping only the `R` + swirl mark preserves the visual identity on light and dark backgrounds without introducing prohibited claims or neon interface styling.
- **Trade-off:** Downscaling the detailed glowing banner emblem cleanly shows minor softening at `32px` inside small interior bracket details; the mark is never placed on candidate emails or offer letters, which belong to the hiring company.

## 9. Private-by-Default Candidate Profile Photos (`sharp`, 256px WebP, EXIF Stripped)

- **Decision:** Add optional candidate profile photo uploads (`POST/GET/DELETE /me/photo`), validate magic bytes + file size (`<= 2 MB`), re-encode to square `256x256` WebP via `sharp` with EXIF/GPS metadata stripped, and keep visibility to recruiters disabled by default (`showPhotoToRecruiters = false`) unless explicitly toggled by the candidate.
- **Why:** Photos are hidden from recruiters by default to reduce visual bias risk during screening. Re-encoding on the server neutralizes polyglot payloads and strips embedded camera/location metadata, while `Cache-Control: private, no-store` and company-applicant checks prevent unauthorized access.
- **Trade-off:** Adds `sharp` (with prebuilt `libvips` native binaries) to `backend/node_modules`; HR/Admin only see initials until a candidate consents and applies to their company.

## 10. Validated Profile Links Without Server Fetching & 8-Item Profile Strength

- **Decision:** Validate optional platform and website links (`LinkedIn`, `GitHub`, `LeetCode`, `HackerRank`, `Kaggle`, `Portfolio`, `Other`) strictly on the server with Zod (`https://` only, no embedded credentials, `<= 200` chars, domain allowlists for the five platforms, no unknown fields), render them with `rel="noopener noreferrer nofollow"`, and never fetch or scrape URLs from the server. Count photo and at least one link in the 8-item profile strength indicator while keeping them optional for job applications.
- **Why:** Never fetching candidate links prevents SSRF attacks, outbound dependency flakiness, and display of noisy vanity metrics (solved counts or follower numbers). Separating 8-item profile strength from the 5-core-field + resume apply requirement avoids forcing candidates to share a photo or social link before applying.
- **Trade-off:** Invalid or dead links are not flagged via live HTTP checks, so accuracy stays self-reported by the candidate.

## 11. Rule-Based Next Best Step, Saved Jobs & Keyboard Quick Search (`Ctrl+K`)

- **Decision:** Implement candidate Next Best Step prioritization, bookmarked `saved_jobs`, upcoming-interview `"Prepare"` links, and the `Ctrl+K` quick-search dialog using deterministic local queries and static client/server logic.
- **Why:** Keeps every recommendation predictable, instant, explainable in one line, and free of external data sharing.
- **Trade-off:** Job "closing soon" detection relies on an optional `closingAt` job date when set on a posting (with clear fallback when no closing date is specified).

## 12. Supplied Logo v2 (`docs/brand/logo-v2.png`) Without Redraw or Recolour

- **Decision:** Replace `logo-mark.png` across the sidebar, public header, intro bands, `README.md`, and `docs/presentation.md` Slide 1 with an exact, unmodified copy of `docs/brand/logo-v2.png` (`frontend/public/brand/logo-v2.png`), framed inside a `40px` `#0B1442`–`#1B2A63` rounded dark tile using CSS `object-fit` and positioning only beside real `"Smart Recruitment ATS"` text. Crop and scale `docs/brand/logo-v2.png` (without redrawing or recolouring) to produce `icon-512.png`, `icon-192.png`, `apple-touch-icon.png`, `favicon-32x32.png`, and `favicon.ico`.
- **Why:** Preserves the exact supplied artwork integrity while keeping the header/sidebar mark crisp on dark tiles and keeping accessible product text real in the DOM.
- **Trade-off:** Because `logo-v2.png` has wide `~2:1` artwork bounds with fine detail inside the `"A"`, cropping and scaling without redrawing produces sharp `512px`/`192px`/`180px` icons but leaves `32x32` (`favicon-32x32.png` / `favicon.ico`) blurry on the tiny interior silhouette.

## 13. Startup Energy Portal Preloader (`frontend/index.html`) Outside React Root

- **Decision:** Embed the preloader markup, CSS, and inline script from `docs/brand/loader/ats-loader-preview.html` directly into `frontend/index.html` outside `#root`, referencing `/brand/logo-v2.png` as a static file rather than inline data, and invoke `window.atsHidePreloader?.()` in `frontend/src/main.tsx` right after the first React render (`BootstrapApp` `useEffect`). Keep the `0.25s` delayed fade-in, `prefers-reduced-motion` static fallback, `role="status"` accessible label, `12s` reload hint, and `8s` `window.load` safety timeout, while explicitly scoping glow/neon permission in `AGENTS.md` to `#ats-preloader` and the supplied logo only.
- **Why:** Rendering outside `#root` lets the loader appear immediately when initial bundle loading takes longer than `250ms` while never flashing during normal fast renders, guarantees cleanup via `window.load` even if script initialization stalls, and keeps all other app screens strict to the WCAG SaaS tokens.
- **Trade-off:** Adds inline preloader styles and vanilla script to `frontend/index.html` so it executes before React mounts.

## 14. Level 2 Account Lifecycle, Preferences, Dark Theme & Hiring Comparison

- **Decision:** Store password reset and email verification tokens as SHA-256 digests (`auth_tokens`) with short expiration windows and single-use consumption (`usedAt`), suppress opted-out outbox deliveries inside `notificationWorker.ts`, anonymize candidate accounts on self-deletion while retaining company application/audit foreign-key integrity, serve `[data-theme='dark']` CSS token overrides while keeping `#ats-preloader` dark, and order `/api/applications/compare` strictly by caller selection with zero scores or rankings.
- **Why:** Hashing tokens protects against database read leaks; preserving anonymized application/audit history satisfies employer hiring auditability while erasing candidate PII, resumes, photos, and links; keeping `#ats-preloader` independent of theme prevents light flashes before React hydrates; and omitting scores during HR applicant comparison reinforces our strict separation between candidate-only guidance and hiring decisions.
- **Trade-off:** Self-service JSON export/deletion replaces the user's personal profile fields with anonymized markers rather than cascading deletes through company-owned audit logs.

## 15. Level 3 Static Career Tools, OOXML Export, Admin Approval & Scoped Messaging

- **Decision:** Implement Career DNA, Smart Career Path, and Cover Letter drafts in `shared/` using static skill-group maps and deterministic templates, build `.xlsx` exports via pure XML packaged with existing `adm-zip`, default company verification to `VERIFIED` and job approval to `APPROVED` while blocking publication with `409` whenever verification or approval status is pending/flagged, and deliver per-application messaging via `10s` polling text-only endpoints with `15/min` rate limits and mandatory report audit logging.
- **Why:** Static rules keep candidate tools predictable, zero-cost, and free of prohibited external AI calls; reusing `adm-zip` avoids heavyweight spreadsheet dependencies while outputting real multi-sheet `.xlsx` files with formula neutralization and date ranges; defaulting existing companies/jobs keeps backwards compatibility while giving Admin hard publish gates (`VERIFIED` + `APPROVED`); and polling text-only messaging maintains strict `httpOnly` session scoping and auditability without WebSocket complexity.
- **Trade-off:** Messages refresh every 10 seconds instead of sub-second push, and Career DNA/Path match against fixed built-in role taxonomies rather than custom external job taxonomies.

## 21. Exclude Bank Details from Onboarding & Separate Candidate Interview Summaries
- **Choice:** Onboarding collects identity/education documents and emergency contact details only (zero bank/account numbers), and interviews separate internal `InterviewFeedback` (`rating`, `recommendation`, `notes`) from an explicit `shareSummaryWithCandidate` boolean + `sharedSummary` field on `Interview`.
- **Why:** Payroll banking data introduces higher encryption-at-rest, PCI/PII, and compliance obligations outside this ATS scope, and strict isolation of internal hiring panel feedback prevents accidental exposure of ratings or private evaluation notes to candidates unless HR intentionally authors and enables a respectful summary.
- **Trade-off:** HR must enter an explicit candidate-safe summary when sharing interview takeaways, and compensation payout setup stays in dedicated external payroll systems after onboarding completion.

## 22. Per-User Sidebar Persistence & Composite Query Indexing
- **Choice:** Store `sidebar_collapsed` per user in `users` alongside composite indexes derived from PostgreSQL `EXPLAIN` plans (`jobs`, `applications`, `interviews`, `activity_logs`, `in_app_notifications`, `offer_templates`).
- **Why:** Persisting collapse state on the user record keeps navigation layout consistent across devices while supporting local caching for zero flicker, and composite indexes eliminate extra sort passes on filtered list views at larger data volumes.
- **Trade-off:** Adds one minor column on `users` and minimal write overhead for composite index maintenance.

## 23. Route Code-Splitting, Idle Preloading & Transition Contrast Stability
- **Choice:** Code-split route pages in `frontend/src/App.tsx` via `React.lazy`, extract shared job formatters/types into `frontend/src/lib/jobs.ts` (avoiding static cross-page imports of `PublicHomePage`), preload `CandidateApplicationDetailPage` while a candidate views `PublicJobDetailPage`, keep `.saas-card` entrance animation transform-only (`opacity: 1`) while keeping `150ms` fade+slide on `.ats-page-transition`, and scope sidebar layout CSS transitions to `lg:` desktop viewports only.
- **Why:** Eliminating cross-page imports reduced the main Vite entry chunk from `1,371.75 kB` (`383.55 kB` gzip) down to `364.98 kB` (`114.93 kB` gzip), preloading prevents React 19 concurrent `Suspense` shell teardown races after submitting an application, keeping `.saas-card` at `opacity: 1` guarantees WCAG AA badge contrast during async card hydration, and desktop-only sidebar transitions prevent transient horizontal overflow on `390px` viewports.
- **Trade-off:** Adds a small formatter module (`frontend/src/lib/jobs.ts`) and lightweight chunk preload hook when authenticated candidates view job details.

## 24. Rule-Based Candidate Career Cockpit, Privacy-Safe Practice Counter & Persisted Assistant

- **Choice:** Build the Candidate Career Cockpit metrics, Career roadmap ordering, Achievements badges, practice STAR self-check report, and Career assistant (`backend/src/assistant/`) using deterministic rules over real PostgreSQL data and `shared/` taxonomies, persisting only assistant chat messages (`assistant_messages`) and a single integer `users.practice_sessions_count`. Hide stat tile sparklines whenever a series has no non-zero entries, suppress week-over-week change text unless the prior period has `>= 5` records, and route all Career assistant links through a fixed candidate-safe whitelist with zero mutating tools.
- **Why:** No external AI model is configured in this repository, so keeping `assistantBrain` behind a clean local interface preserves honesty (`"Career assistant"`, `"Smart match"`, `"Practice checklist, not an assessment"` with zero `"AI"` wording), guarantees predictable behavior with zero external API keys or PII leakage, avoids deceptive flat sparklines or thin-sample percentage spikes, and keeps candidate practice notes purely local in the browser while still earning the `"First practice session"` achievement across devices.
- **Trade-off:** Assistant replies handle supported recruitment intents cleanly rather than open-ended generative prose until a consented model adapter is explicitly wired later, and practice feedback scores structural/STAR checklists locally without semantic answer grading.

## 25. Same-Origin Vercel Rewrites to Render Backend (First-Party Cookies & CSRF)

- **Choice:** Serve the static frontend from Vercel and rewrite `/api/*`, `/sitemap.xml`, `/robots.txt`, and `/healthz` to the Render backend in `vercel.json`, rather than calling Render directly from the browser across origins.
- **Why:** Keeping all browser traffic on the Vercel origin preserves first-party `httpOnly`, `Secure`, `SameSite=Lax` session cookies without weakening cookies to `SameSite=None`, eliminates cross-origin CORS preflight complexity, and keeps `csrf-sync` plus `ALLOWED_ORIGINS` `Origin` verification intact.
- **Trade-off:** Proxied requests pass through two hops (Vercel and Render), requiring `TRUST_PROXY=2` on Express so `req.ip` and rate limiters inspect the true client IP rather than the proxy hop, and capping production uploads at `MAX_UPLOAD_MB=4` to stay within Vercel's proxied request body limit.

## 26. PostgreSQL `stored_files` Storage Driver (`UPLOAD_DRIVER=database`)

- **Choice:** Introduce a pluggable storage service (`backend/src/services/fileStorageService.ts`) supporting `UPLOAD_DRIVER=local` (disk `UPLOAD_DIR` for local development/tests) and `UPLOAD_DRIVER=database` (storing private file bytes in a PostgreSQL `stored_files` table via migration `20261207033208_add_stored_files_table`) for resumes, profile photos, onboarding verification documents, and issued offer PDFs.
- **Why:** Render's free web service uses an ephemeral container filesystem that loses uploaded files on every restart or redeploy, while introducing external object storage would require new paid accounts or API keys. Storing private bytes in PostgreSQL keeps all existing authorization checks, magic-byte/EXIF checks, download headers (`nosniff`, `private, no-store`), and account-deletion cleanup working identically with zero extra services.
- **Trade-off:** Uploaded files consume space within the free PostgreSQL database quota, which is acceptable for a bounded synthetic demo (`MAX_UPLOAD_MB=4`).

## 27. Strict Frontend CSP with Preloader Script Hash, Wake-Up Banner & Demo Guardrails

- **Choice:** Enforce a strict `Content-Security-Policy` in `vercel.json` (`connect-src 'self'`, `frame-src 'self'` for inline PDF previews, `font-src 'self'` for self-hosted IBM Plex Sans, and `script-src 'self' 'sha256-...'` matching the single-line `#ats-preloader` script in `frontend/index.html`, checked by `scripts/check-vercel-config.mjs`), pair it with a `/healthz` startup probe (`RuntimeContext` showing a calm `aria-live="polite"` banner after 3 seconds with backoff retries), and gate public demo warnings on `DEMO_MODE=true`.
- **Why:** Eliminates `'unsafe-inline'` in `script-src` while keeping the pre-mount `#ats-preloader`, charts, fonts, avatars, and `?inline=1` PDF previews functional; gives visitors clear feedback during Render's cold start instead of failing silently; and prevents accidental upload of real personal documents on a public demo.
- **Trade-off:** Any future edit to the inline preloader script in `frontend/index.html` must update the matching SHA-256 hash in `vercel.json` (enforced automatically by `scripts/check-vercel-config.mjs`).

## 28. Real-Use Readiness (Pluggable Mail Adapter, Additive Privacy Consent & Company-Scoped Data Retention)

- **Choice:** Add nullable privacy consent tracking (`privacy_accepted_at`, `privacy_notice_version`) on `users` and optional per-company `data_retention_days` on `companies` via an additive migration, require privacy notice consent at registration (`/privacy`), introduce `MailAdapter` (`SimulatedMailAdapter` vs. `SmtpMailAdapter` in `backend/src/services/mailAdapter.ts`) with `MAIL_MODE=simulated` remaining default, add company-scoped dry-run/confirmed retention cleanup (`backend/src/services/retentionService.ts`), and gate every demo/simulated notice cleanly on runtime configuration (`DEMO_MODE` / `MAIL_MODE`).
- **Why:** Allows moving smoothly from a synthetic public demo (`DEMO_MODE=true`, `MAIL_MODE=simulated`) to real-candidate operations after completing `docs/going-live-checklist.md`, without running destructive migrations on the live database or turning on real email/purging automatically before sign-off.
- **Trade-off:** Retention cleanup runs only when explicitly previewed and triggered by a company Admin rather than on a background cron schedule, ensuring zero accidental data loss on existing datasets.

## 29. Optional PKCE Google Sign-In Routed Through Vercel First-Party Callback

- **Choice:** Gate Google OAuth on non-empty `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (`googleAuthEnabled` exposed via `/api/public/config`), default the redirect URI to `${PUBLIC_URL}/api/auth/google/callback` on the Vercel host, enforce PKCE (`S256`) + session-bound `state`, require `email_verified === true` before linking any existing user via `google_sub` or email, and return `404` / hide the login button whenever unconfigured.
- **Why:** Routing the callback through Vercel keeps session cookies strictly first-party (`SameSite=Lax`, `HttpOnly`, `Secure`) without altering cookie policies or introducing CORS exceptions, while verified-email linking prevents account takeover and optional env gating guarantees the app deploys cleanly before OAuth keys exist.
- **Trade-off:** Google OAuth only activates once `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are added to Render and `<PUBLIC_URL>/api/auth/google/callback` is registered in Google Cloud Console.

## 30. Direct-to-Render Socket.IO with Short-Lived HMAC Tokens and Polling Fallback

- **Choice:** Exchange authenticated session cookies for a `120s` HMAC-SHA256 token (`POST /api/realtime/token`), connect `socket.io-client` directly to the Render backend URL (`SOCKET_PUBLIC_URL` / `RENDER_EXTERNAL_URL`), lock Socket.IO CORS to `ALLOWED_ORIGINS` (`PUBLIC_URL`) and `connect-src` in `vercel.json` to `'self'` plus the Render `https:`/`wss:` origin, enforce per-user `15/60s` socket send limits and `2000`-character validation, and automatically keep `10s` HTTP polling + HTTP `POST` active whenever the socket is disconnected.
- **Why:** Vercel rewrites do not proxy WebSockets; using short-lived signed tokens instead of cross-origin cookies preserves `SameSite=Lax` security while enabling live two-way message delivery, and keeping the existing HTTP endpoints + polling loop active ensures resilient delivery during Render cold starts or restrictive firewalls.
- **Trade-off:** `vercel.json` CSP `connect-src` explicitly permits the single Render API origin alongside `'self'`, and socket sessions re-authenticate via HTTP fallback if open longer than a token's lifetime without reconnect.

## 31. English/Hindi Interface, Consent-Gated Referrals, Read-Only API Keys & CSV Draft Import

- **Choice:** Store per-user locale (`en` / `hi`, default `en`) via `users.preferred_language`, add `candidate_referrals` requiring explicit consent (`consent_confirmed = true`) and sharing only referral source context (no scores/ranking), add SHA-256 hashed scoped read-only `api_keys` (`jobs:read`, `feed:read`) with per-key rate limits powering `/api/v1/*` alongside public `/api/public/feed.json` and `/api/public/feed.xml`, and validate HR CSV job uploads in two steps (`preview` then `commit` creating `DRAFT` jobs).
- **Why:** Additive schema extensions run safely on live PostgreSQL deployments without destructive migrations; keeping referrals free of scores maintains fairness; hashing API keys avoids storing plaintext credentials; and previewing CSV rows prevents broken job postings from entering moderation or public feeds.
- **Trade-off:** New API keys display their raw `ats_pk_` secret only once upon creation and must be regenerated if lost, and bulk CSV imports create `DRAFT` roles so HR reviews formatting before publishing.

## 32. Level 4 Stage 2 (Talent Pool Consent, Honest Forecast, E-Signature Notice, Fixed-Key MCQs, Expiring References & Browser Speech Practice)

- **Choice:** Gate `talent_pool_entries` on explicit candidate opt-in (`candidate_profiles.talent_pool_opt_in`) with zero ranking or photo exposure unless explicitly enabled; derive `hiringForecast` deterministically from real analytics and emit `"Not enough data"` until at least 3 weeks of volume, 5 applications, and 1 observed hire exist; require a typed full name and audit row (`offer_signature_audits`) on offer acceptance with an explicit non-legal-validity statement; score HR-authored `assessments` on the server via fixed answer keys without exposing keys to candidates; package `reference_requests` with single-use SHA-256 expiring links (`/reference/:token`) and mandatory referee consent; and integrate interview speech practice purely via the browser Web Speech API (`SpeechRecognition`) with zero audio uploads or server storage.
- **Why:** Opt-in and zero-ranking rules prevent covert talent scraping and automated scoring bias; gating thin hiring forecasts keeps analytics truthful; storing plain typed acknowledgment metadata creates traceability without overclaiming statutory e-signature status; server-only answer keys prevent client inspection tricks; hashing reference tokens avoids credential exposure in DB snapshots or logs; and keeping speech recognition local respects candidate privacy and free-tier storage limits.
- **Trade-off:** Speech practice dictation relies on browsers that implement `SpeechRecognition` (falling back gracefully to text notes where unavailable), and candidates can submit each fixed-key assessment once per assessment record.

## 33. Dependency Security Upgrades & DOCX Archive Hardening

- **Choice:**
  1. Upgraded runtime dependencies to patched major releases: `adm-zip` (`0.5.16` -> `0.6.1`, removing `@types/adm-zip` in favor of native types), `zod` (`3.25.76` -> `4.6.7` across `shared/`, `backend/`, and `frontend/`, paired with `@hookform/resolvers` `4.1.3` -> `5.9.2` and `react-hook-form` `^7.55.0`), and `nodemailer` (`6.10.1` -> `10.6.7`, removing `@types/nodemailer` and using named `Transporter` type imports in `backend/src/services/mailAdapter.ts`).
  2. Added `validateDocxArchive` and `DOCX_ZIP_LIMITS` in `backend/src/utils/fileCheck.ts` and reused them in both `validateResumeBuffer` (upload boundary) and `extractResumeTextInMemory` (`backend/src/utils/resumeParser.ts`): enforces max `250` archive entries, max `20 MB` per-entry and total uncompressed size, max `100:1` compression ratio, Unix symlink rejection (`0o120000`), encrypted-entry rejection, and path-safety checks (`..`, leading `/` or `\`, drive prefixes, null bytes) on both `entryName` and `rawEntryName`, followed by bounded decompression of `word/document.xml`. Outbound analytics exports in `backend/src/utils/xlsx.ts` only construct new archives in memory from vetted JSON reports.
  3. Left the test runner `vitest` (`3.2.7`, with `@vitest/mocker` and `tinypool`) at `^3.0.9`.
- **Why (including unfixed advisory reachability):**
  - Upgrading `adm-zip`, `zod`, and `nodemailer` eliminates every runtime and high-severity advisory (`npm audit --omit=dev` reports `0 vulnerabilities`) while keeping validation messages, upload size limits (`4 MB` production / `5 MB` dev/test), and Node `>=20` compatibility intact.
  - Upgrading `vitest` to `5.1.2` spans two breaking major releases (`v4` and `v5`) and raises Node's `engines` floor to `^22.12.0 || ^24.0.0 || >=26.0.0` (dropping Node 20 and Node 22.0–22.11). None of the remaining advisories are reachable in our deployment:
    - **`vitest`, `@vitest/mocker`, and `tinypool`** are strictly `devDependencies`; they are omitted in `NODE_ENV=production`, never bundled into `backend/dist`, `shared/dist`, or `frontend/dist`, and never shipped to Vercel or Render runtime processes.
    - **`tinypool <= 2.1.1` (`GHSA-5gmw-xhrv-c9v3`, `GHSA-85c8-ppgw-ccpr` — critical):** Prototype Pollution -> RCE requires attacker-controlled `Tinypool` worker `options` or `run()` options. Local and CI tests only run against static checked-in `vitest.config.ts` options.
    - **`@vitest/mocker <= 4.1.11` & `vitest 0.0.95 - 4.1.10` (`GHSA-82fw-gwwq-j7x9`, `GHSA-qxg6-89mg-rqv8` — moderate):** Redirect mock path traversal and manual mock RPC code injection require an active Vite dev/test RPC server exposed to untrusted clients. We run `vitest run` strictly as an ephemeral local/CI CLI command, never exposed on any network server.
- **Trade-off:** Retaining `vitest` at `3.2.7` leaves 3 dev-only audit findings (`1 moderate, 2 critical`) visible in full workspace `npm audit` output until a coordinated `vitest` v5 migration is scheduled with Node `>=22.12` enforcement; production deployments remain free of known vulnerabilities.
- **Audit Summary (Before):**
  - `6 vulnerabilities (1 moderate, 3 high, 2 critical)`:
    - `adm-zip <= 0.6.0` (high): `GHSA-vwc7-r8mq-g2x9`, `GHSA-7q85-xj36-vmfc`, `GHSA-rcw4-f5rp-g42v`, `GHSA-j5f4-cc29-5x44`, `GHSA-p634-w6r4-rjp2`, `GHSA-c6fg-446q-cg94`, `GHSA-8238-w5pm-2374`, `GHSA-xcpc-8h2w-3j85`
    - `nodemailer <= 10.1.3` (high): 22 advisories including `GHSA-rcmh-qjqh-p98v`, `GHSA-p6gq-j5cr-w38f`, `GHSA-2x7j-588g-ccc2`, `GHSA-v53p-9fqp-m79j`, `GHSA-r7g4-qg5f-qqm2`, `GHSA-6vj9-mwq6-2f5v`
    - `zod < 4.6.6` (high): `GHSA-mrhx-c7xc-m3w5`
    - `@vitest/mocker <= 4.1.11` / `vitest 0.0.95 - 4.1.10` / `tinypool <= 2.1.1` (1 moderate, 2 critical): `GHSA-82fw-gwwq-j7x9`, `GHSA-qxg6-89mg-rqv8`, `GHSA-5gmw-xhrv-c9v3`, `GHSA-85c8-ppgw-ccpr`
- **Audit Summary (After):**
  - `npm audit --omit=dev`: `found 0 vulnerabilities`
  - `npm audit`: `3 vulnerabilities (1 moderate, 2 critical)` — strictly dev-only `@vitest/mocker <= 4.1.11` (`GHSA-82fw-gwwq-j7x9`, `GHSA-qxg6-89mg-rqv8`), `tinypool <= 2.1.1` (`GHSA-5gmw-xhrv-c9v3`, `GHSA-85c8-ppgw-ccpr`), and `vitest 0.0.95 - 4.1.10`.

## 34. Zod 4 Compatibility Locale, Error Handling Hardening & Accessible Validation Parity

- **Choice:**
  1. Configured a package-wide Zod compatibility error mapper (`shared/src/zodCompat.ts` via `z.config({ localeError })`, imported by all `@ats/shared` entry points) restoring Zod 3 default error messages (`Required`, single-quoted enum messages with `<oversized>` truncation above 64 chars, strict unrecognized-key wording, `Invalid uuid`/`Invalid email`/`Invalid url`/`Invalid datetime`, and pattern-safe `Invalid` instead of raw regex leakage) while keeping Zod 4's strict RFC 4122/9562 `uuid()` enforcement and partial `updateJobSchema` omitted-key preservation.
  2. Normalized `express.json()` malformed JSON (`SyntaxError` -> `400 INVALID_JSON` static message with `requestId`), oversized JSON (`413 PAYLOAD_TOO_LARGE`), and direct controller `ZodError` throws in `backend/src/middleware/errorHandler.ts` using `flattenZodError` (`backend/src/middleware/validate.ts`), and added `err.body` redaction to `backend/src/config/logger.ts`.
  3. Forwarded refs and wired `aria-invalid` + `aria-describedby` across `Select`, `Checkbox`, `FileUpload`, `RegisterPage`, `HrJobEditorPage`, `CandidateProfilePage`, `CandidateApplyPage`, `ApplicationMessagesCard`, and `CandidateAssessmentsPage`, and normalized empty optional numeric defaults (`minExperienceYears`, `salaryMin`, `salaryMax`) to `''` on `HrJobEditorPage` so `isDirty` and `beforeunload` reset cleanly.
- **Why:** Comparing 91 targets across 481 synthetic inputs against pre-Zod-4 baseline `228a5ea` identified 312 differences (301 default message regressions and 11 intentional parser differences). Restoring messages in one shared module keeps existing UI copy and test assertions stable without duplicating custom strings across dozens of optional schema rules, while returning `400 INVALID_JSON` and redacting `err.body` prevents `500` responses or submitted secret fragments from reaching callers or logs.
- **Trade-off:** Any brand-new shared schema relies on the compatibility locale's Zod 3 wording unless overridden with an explicit per-field message (custom messages remain recommended for user-facing forms), and synthetic malformed non-RFC UUID placeholders such as `00000000-0000-0000-0000-000000000001` are now rejected in favor of standard UUIDv4 values or the nil UUID.

## 35. Interview Slot Booking (2–5 Proposed Slots, Locking, Expiry, Dual Time Zones & Notification Reuse)

- **Choice:** Added three additive tables (`interview_slot_batches`, `interview_slot_participants`, `interview_slot_options`) keyed to an `INTERVIEW`-stage `Application`. HR proposes 2–5 non-overlapping future slots in a chosen IANA time zone with an explicit expiry (`expiresAt`); choosing one option atomically locks all participating user rows (`SELECT ... FOR UPDATE`), runs `assertNoOverlap` to block interviewer/candidate double booking across concurrent picks (`409 Conflict`), creates a confirmed `SCHEDULED` `Interview` row, marks remaining batch options `CANCELLED`, and fires existing `InAppNotification` rows + simulated email outbox (`Notification`) entries + `.ics` / Google Calendar compatibility. Candidates may alternatively submit a note requesting new times (`NEW_TIMES_REQUESTED`), and expired batches automatically transition to `EXPIRED` (`410 Gone`). Both HR (`/hr/interviews`) and Candidate (`/candidate/interviews`) render slot times in the proposed time zone alongside the viewer's browser time zone when they differ. Also fixed `listInAppNotifications` in `backend/src/services/userAccountService.ts` to expose both `detail`/`body` and `href`/`linkUrl`, and removed a duplicate `"Add to Google Calendar"` link on `CandidateInterviewsPage.tsx`.
- **Why:** Reusing the `Interview` model upon slot confirmation ensures confirmed interviews immediately inherit `.ics` calendar exports, `"Add to Google Calendar"` links, calendar views, feedback forms, and shared summaries without duplicate data models. Serializing user-row locks avoids race-condition double bookings across simultaneous candidate requests without adding distributed lock infrastructure. Using an additive migration guarantees Render startup deploys (`prisma migrate deploy`) succeed cleanly on the live Neon database.
- **Trade-off:** Proposals do not tentatively reserve interviewer calendars until a candidate selects a slot (intentional so HR can propose shared windows to more than one candidate), and time-zone wall-clock conversion on the HR proposal form relies on the selected IANA zone rather than per-panelist working-hours rules.

## 36. Interview Scorecards & Per-Job Rubrics (Upgrading `InterviewFeedback` Without Totals, Averages, or Recommendations)

- **Choice:** Extended the existing `InterviewFeedback` model rather than building a duplicate post-interview table: added `job_rubric_criteria` (up to 6 single-line criteria per job) and `interview_scorecard_ratings` (integer ratings 1–5 per criterion with snapshotted criterion name and description), relaxed `interview_feedback.rating`, `recommendation`, and `notes` to nullable (`DROP NOT NULL`) via an additive migration so structured scorecards store `rating = null` and `recommendation = null`, upgraded `HrInterviewsPage.tsx` and `HrApplicationDetailPage.tsx` with accessible WAI-ARIA per-criterion radio groups (`ScorecardDialog`) and side-by-side interviewer comparison (`ApplicationScorecardsSection`), added `JobRubricEditor` on `HrJobEditorPage.tsx` plus CSV export (`GET /api/applications/:id/scorecards/export.csv`), enforced stage-exit read-only locking (`application.status !== 'INTERVIEW'`), and wired scorecard `notes` into `retentionService.ts`, `deleteCandidateAccount` (`candidateService.ts`), and `LOG_REDACT_PATHS` (`logger.ts`).
- **Why:** Reusing `InterviewFeedback` automatically preserves existing pipeline `INTERVIEW -> SELECTED` gating (`feedback: { some: {} }`), dashboard missing-feedback alerts, and strict candidate isolation while replacing single-number overall ratings/recommendations in the UI with structured criterion-level observations. Omitting totals, averages, ranks, pass/fail flags, and recommendations from scorecard endpoints, side-by-side tables, exports, and audit logs prevents reducing qualitative interview feedback to misleading composite scores, while clearing `notes` under retention cleanup and candidate account deletion preserves anonymized historical criterion ratings without keeping personal narrative notes.
- **Trade-off:** Existing analytics (`analyticsService.ts`) keeps averaging only legacy `InterviewFeedback` rows that carry a non-null `rating` so company-level reporting metrics stay backward-compatible, while structured scorecard submissions always keep `rating = null` and `recommendation = null` and are never summed or averaged; updating a job rubric after scorecards are recorded relies on snapshotted criterion labels rather than retroactively changing past interview rubrics.

## 37. HR Message Templates (Company-Scoped Library, Escaping, Safe Placeholders & Manual Confirmation)

- **Choice:** Kept `OfferTemplate` (`offer_templates`) focused exclusively on approval-gated PDF offer letters (`{{...}}` compensation placeholders), and added a dedicated `MessageTemplate` (`message_templates`) library scoped per company alongside an additive `companies.message_templates_seeded_at` flag (`20261225010000_add_hr_message_templates`). Existing staff-owned companies receive 4 respectful starter templates (`Interview invitation`, `Request for documents`, `Polite rejection`, `Offer follow-up`) directly in the migration, and any future company receives them idempotently once inside a row-locked transaction on first list/preview without re-creating templates HR later deletes. A shared single-pass renderer (`renderMessageTemplate` in `shared/src/schemas/messageTemplates.ts`) handles `{candidate_name}`, `{job_title}`, `{company_name}`, `{department}`, and `{interview_time}`, escapes HTML/markup and curly braces inside substituted values, strips unknown, missing, or unmatched `{...}` tokens so raw braces never leave preview/insert, caps templates at `25` per company (`80`-char name, `100`-char subject, `750`-char body), and populates editable drafts in `ApplicationMessagesCard` and stage-change notes (`HrApplicationDetailPage`, `HrPipelinePage`) with zero auto-send side effects.
- **Why:** Reusing the `OfferTemplate` table would force every chat or scheduling snippet through Admin `DRAFT`/`APPROVED` locks and salary-specific placeholders, whereas an independent `MessageTemplate` model keeps candidate chat and internal stage-change notes lightweight, company-isolated (`404` across companies, `403` for candidates), and decoupled from already-sent `ApplicationMessage` and `ApplicationStatusHistory` records (so deleting a template never mutates historical messages or notes). Single-pass substitution plus HTML/brace escaping ensures candidate names containing tags or nested tokens cannot inject markup or trigger unintended expansion.
- **Trade-off:** Inserting a template copies rendered plain text into the message or stage-note input rather than linking messages to a template foreign key, so editing or deleting a template afterwards intentionally applies only to future drafts; any unknown or missing placeholder (such as `{interview_time}` when no interview is scheduled yet) is omitted with a clear warning banner rather than silently left as raw `{...}` braces.

## 38. Saved Searches & Job Alerts Refinement (Pause/Resume, Filter Parity, 10-Alert Cap & In-App Delivery)

- **Choice:** Improved the existing `JobAlert` (`job_alerts`) model and endpoints rather than creating a parallel saved-search table: enforced a minimum of one filter criterion in `jobAlertSchema`, capped saved alerts at `10` per candidate via a locked `users`-row check in `createCandidateJobAlert`, exposed `PATCH /api/me/job-alerts/:id` (`updateJobAlertSchema`) to pause/resume (`isActive`) or rename alerts while returning paused alerts in `GET /api/me/job-alerts`, expanded `jobMatchesAlert` (`backend/src/services/jobService.ts`) to match company keywords alongside work mode and employment type cleanly, and wired a bilingual `"Save search as alert"` dialog directly onto `/jobs` (`PublicJobsPage.tsx`) plus pause/resume, `"View matching jobs"` deep-links, quota badges, and delete confirmation onto `/candidate/saved-jobs` (`CandidateSavedJobsPage.tsx`).
- **Why:** Reusing `job_alerts` keeps existing notifications, candidate deletion cleanup, and zero-schema-churn compatibility on live PostgreSQL intact while allowing candidates to turn live job-board searches into paused or active in-app alerts with zero ranking/scoring copy and zero outbound email sends.
- **Trade-off:** Because `publishStaffJob` fans out matching `InAppNotification` entries synchronously on publish while keeping `MAIL_MODE=simulated`, publishing matching jobs creates at most one `JOB_ALERT` in-app notification per active subscriber per job even if multiple active alerts match the same posting.

## 39. Admin Audit Log CSV Export, Details Sanitization & CSV Formula Protection

- **Choice:** Added `GET /api/admin/activity/export.csv` (`exportActivityLogsCsv`) sharing `buildActivityLogWhere` filtering (`actorId`, `action`, `entityType`, `dateFrom`, `dateTo`, capped at 5,000 rows) with `GET /api/admin/activity`, stripped sensitive keys (`password`, `secret`, `token`, `cookie`, `body`, `content`, `resume`, `document`, `file`, `photo`) from `ActivityLog.details` in `listActivityLogs`, excluded `details` and email addresses from the CSV columns (`Log ID`, `Actor`, `Action`, `Entity Type`, `Record ID`, `Timestamp`), verified HR applications CSV (`GET /api/applications/export.csv`) excludes match scores and photos, and upgraded `AdminActivityPage.tsx` with bilingual English/Hindi copy and filtered CSV export.
- **Why:** Reusing the existing `escapeCsvCell` / `buildCsv` utility (`=`, `+`, `-`, `@`, `\t`, `\r` prefixing) and shared filter builder keeps Admin and HR exports consistent, prevents spreadsheet formula injection even in actor or candidate names, and guarantees private document contents, message bodies, and credentials never leak into audit logs or downloaded CSV files.
- **Trade-off:** CSV exports flatten audit records to identity, action, entity, record ID, and timestamp columns (omitting raw JSON `details`) so spreadsheet downloads remain compact, formula-safe, and free of nested payloads.

## 40. Command Palette (ARIA 1.2 Combobox Pattern & Strict Role/Company Query Isolation)

- **Choice:** Upgraded `QuickSearchDialog.tsx` and `AppShell.tsx` into a bilingual (English/Hindi) ARIA 1.2 combobox command palette opened via `Ctrl+K`, `Cmd+K`, or the header search button. The input carries `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded`, `aria-controls`, and `aria-activedescendant`, announces result counts via a polite live region, supports `ArrowDown`/`ArrowUp`/`Home`/`End`/`Enter`/`Escape`, and mounts `<div role="listbox">` only when options exist so empty states never violate ARIA required-children rules. Queries split strictly by role: Candidates search published roles (`/api/public/jobs`) and Candidate routes/actions only, whereas `HR` and `ADMIN` search company-scoped applications (`/api/applications?q=...&includeClosed=true`), candidates (`/api/candidates?q=...`), company jobs (`/api/jobs?q=...`), and authorized role routes (exposing `adminNav` only to `ADMIN`).
- **Why:** Splitting staff search onto company-scoped endpoints instead of `/api/public/jobs` prevents cross-company results in recruiter palettes, while keeping the existing `'Quick search'` English dialog title and input label preserves compatibility with existing end-to-end shortcuts and cockpit tests.
- **Trade-off:** Staff live searches wait for at least 2 characters before querying applications, candidates, and jobs so opening the palette shows instant role-scoped navigation links and quick actions without unnecessary backend queries.



