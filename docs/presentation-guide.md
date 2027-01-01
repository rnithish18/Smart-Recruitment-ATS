# Presentation Guide (10-Minute Live Demo & Q&A)

## Live URLs

- **Frontend (Vercel):** https://smart-recruitment-ats-backend-five.vercel.app
- **API (Render, free plan):** https://smart-recruitment-ats-api.onrender.com

## Pre-Demo Checklist (Start 15 Minutes Early)

1. **Wake the free-tier backend 10 minutes early:** Open `https://smart-recruitment-ats-backend-five.vercel.app/healthz` and `/jobs` in your browser and wait until `{"status":"ok","database":"connected"}` returns. Render free services sleep after inactivity and take 30–60 seconds to cold-start.
2. **Keep a local backup ready:** Have PostgreSQL running locally and `npm run dev` ready in a terminal at `1440px` width in case venue Wi-Fi drops.
3. **Verify clean demo state:** Confirm synthetic demo accounts work (`candidate1@example.com`, `hr1@tidewell.example.com`, `admin@tidewell.example.com`). Never show `.env`, `DEMO_PASSWORD`, or Render/Neon dashboard secrets on screen.
4. **Check browser speech support (optional):** If demonstrating browser-only dictation on `/candidate/practice`, test microphone permission in Chrome beforehand (falls back cleanly to typed notes if unavailable).

## 10-Minute Demo Script

### 0:00 – 1:00 | Architecture & Deployment Overview
- Open `/` on Vercel (`https://smart-recruitment-ats-backend-five.vercel.app`).
- Point out the slim demo environment banner (`DEMO_MODE=true`), strict CSP/security headers, and `vercel.json` rewrite proxy (`/api/*` -> Render, keeping session cookies first-party `SameSite=Lax` without CORS weakening).
- Briefly show `/jobs`, `/privacy`, `/sitemap.xml`, and `/api/public/feed.json`.

### 1:00 – 2:30 | Candidate Registration, Privacy Notice & Accessibility / Language
- Open `/register`, show the explicit privacy consent checkbox linking to `/privacy`, and note the `4 MB` upload cap (`UPLOAD_DRIVER=database` on PostgreSQL so files survive Render container restarts).
- Sign in as `candidate1@example.com`, open the **Command palette** (`Ctrl+K` / `Cmd+K` or top-bar Search button), switch the language toggle (`EN` / `हिन्दी`) briefly, and open `/accessibility` from the Account menu to demonstrate per-user text scaling, reduced motion, and high-contrast mode (including `#ats-preloader` persistence).

### 2:30 – 5:00 | Candidate Career Cockpit, Alerts, Notifications, Practice & Assessments
- Walk through `/candidate`: real-data StatTiles (zero invented trends/sparklines), **Application journey** timeline, and **Recommended jobs** with rule-based **Smart match** (`80%` skills / `20%` experience).
- On `/jobs`, save a filtered search as an alert (`"Save search as alert"`), then inspect `/candidate/saved-jobs` (pause/resume, delete) and `/notifications` (in-app category toggles with locked mandatory security notices).
- Open **Career assistant** (offline deterministic rule-based guide — read-only, whitelisted links) and `/candidate/career` (Skill constellation, Career roadmap, Resume builder PDF).
- Open `/candidate/practice` to show browser-only Web Speech API practice (explicitly note zero audio is uploaded or stored) and `/candidate/assessments` to complete a fixed-key MCQ assessment.

### 5:00 – 8:00 | HR Pipeline Bulk Actions, Templates, Scorecards, Analytics Print & References
- Sign in as `hr1@tidewell.example.com`.
- On `/hr/pipeline`, select applications for **Safe bulk actions** (`Move to stage` restricted to `SCREENING`/`INTERVIEW`/`SELECTED` or add internal tags — never bulk reject), confirm the explicit affected-candidate dialog, inspect the per-item outcome report, and point out the formula-safe **Export CSV** link (without scores or photos).
- Show `/hr/candidates?tab=talent-pool` (opted-in candidates, zero ranking/scores), `/hr/message-templates` (escaped placeholders + manual draft insertion), and `/hr/interviews` (2–5 slot booking proposals + 1–5 structured **Scorecards** without totals or averages).
- Open `/hr/analytics`: show the **Hiring forecast** (deterministic math with `"Not enough data"` threshold gating), CSV/PDF/Excel exports, and click **Print or save as PDF** (`@media print` paper stylesheet with zero candidate PII).
- Open an application in `/hr/applications/:id`: show real-time **Socket.IO** chat (with `10s` HTTP polling fallback), insert a message template draft, create an expiring **Reference request** link, and open `/reference/:token` in a separate window to show referee consent.
- Briefly show `/candidate/offers/:id` (as a candidate with an issued offer) demonstrating the typed full-name **e-signature** dialog, timestamp, audit trail, and `"No claim of legal validity is made."` notice.

### 8:00 – 9:30 | Admin Governance, Audit CSV Export & Data Integrity
- Sign in as `admin@tidewell.example.com`.
- Show `/admin/company` (company verification, data retention window, read-only `/api/v1/*` API keys) and `/admin/activity` (filterable, paginated audit trail with date range and formula-safe **Export filtered CSV** that never leaks message bodies, documents, or secrets).

### 9:30 – 10:00 | Verification & Limits Summary
- Summarize automated checks (`18` shared + `32` backend + `5` frontend Vitest files, Playwright E2E + `axe-core` WCAG 2.2 AA accessibility specs, `check:integrity`, `check-vercel-config.mjs`, and `verify:render-build`).
- Mention what stays intentionally disabled on `main`: simulated email (`MAIL_MODE=simulated`), Google sign-in hidden until `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` are configured (`docs/google-signin-setup.md`), and no external model connected (`AI_PROVIDER=none`, optional consent-gated adapter prepared on `feat/part4-level4-stage3` pending mentor review).

## Expected Questions & Honest Answers

- **Why use Vercel rewrites instead of calling Render directly with CORS?**
  Rewrites keep `/api/*` on the same origin as the frontend, so session cookies stay strictly first-party (`HttpOnly`, `SameSite=Lax`, `Secure`) and CSRF origin checks remain tight without relaxing cookie rules.
- **Why does Socket.IO connect directly to Render instead of going through Vercel?**
  Vercel rewrites do not proxy long-lived WebSocket upgrades. The client fetches a `120s` HMAC-signed token via an authenticated `/api/realtime/token` call, connects directly to Render with CORS restricted to `PUBLIC_URL`, and falls back to `10s` HTTP polling whenever offline or waking up.
- **Does the app rank candidates or use AI for hiring decisions?**
  No. `main` runs with `AI_PROVIDER=none` and zero candidate ranking. HR never sees match scores, profile photos stay hidden from recruiters by default, and no automated rejection exists. An optional consent-gated AI helper is staged on `feat/part4-level4-stage3` for mentor review and still forbids HR from sending candidate data to any model.
- **Are the offer e-signatures legally binding?**
  No. Typed name acceptance records workflow acknowledgment, timestamp, and an audit row (`offer_signature_audits`) with an explicit `"No claim of legal validity is made."` disclaimer.
- **Where are uploaded resumes stored on Render's free plan?**
  Render's free tier has ephemeral disk storage, so production uses `UPLOAD_DRIVER=database` (`stored_files` table in Neon PostgreSQL) with a `4 MB` limit inside Vercel's request size cap, cleaned up on account deletion.

## Level 4 Demo Path

Follow this order to showcase every Level 4 and extension capability using synthetic demo accounts (never commit or share passwords in docs):

1. **Public / Unauthenticated** (`/`, `/jobs`, `/login`): show the `EN`/`हिन्दी` switcher, public JSON/RSS feeds (`/api/public/feed.json`, `/api/public/feed.xml`), `"Save search as alert"`, and optional Google sign-in button (hidden unless configured; see `docs/google-signin-setup.md`).
2. **Candidate Workspace** (`candidate1@example.com`):
   - `Ctrl+K` / `Cmd+K` **Command palette**, `/accessibility` (text size, reduced motion, light/dark high contrast), and `/notifications` (per-category in-app notification switches with locked `SECURITY_ACCOUNT` toggle).
   - `/candidate` & `/candidate/saved-jobs`: pause/resume saved job alerts, compare saved roles, open matching jobs.
   - `/candidate/interviews`: interview slot confirmation (`Choose this slot` / `Request new times`), Hindi coverage, meeting link, `Download .ics`, and `Add to Google Calendar`.
   - `/candidate/applications/:id`: live Socket.IO chat (and automatic `10s` polling fallback).
   - `/candidate/referrals` & `/candidate/profile`: submit a consented referral and toggle `Open to Talent Pool discovery`.
   - `/candidate/assessments` & `/candidate/practice`: submit a fixed-key MCQ assessment and show browser-only speech practice (zero audio upload).
   - `/candidate/offers/:id` (`candidate5@example.com`): typed-name offer e-signature with audit trail and non-legal-validity notice.
3. **HR Workspace** (`hr1@tidewell.example.com`):
   - `/hr/jobs` (`Import CSV`) & `/hr/jobs/:id` (**Job rubric editor**, up to 6 criteria).
   - `/hr/pipeline`: **Safe bulk actions** (`Move to stage` / `Add internal tag`, never bulk reject) with confirmation dialog & per-item report, plus formula-safe **Export CSV** (zero match scores or photos).
   - `/hr/message-templates`: company-scoped starter templates, live placeholder preview with warnings, manual draft insertion in chat & stage notes.
   - `/hr/interviews`: slot proposals across IANA zones and post-interview 1–5 per-criterion **Scorecards** (without totals, averages, or rankings).
   - `/hr/candidates?tab=referrals` & `?tab=talent-pool`: referral sources and opted-in talent pool candidates with zero ranking or scores.
   - `/hr/analytics` & `/hr/assessments`: honest Hiring forecast (`Not enough data` when history is short), clean **Print or save as PDF** report view, and MCQ authoring.
   - `/hr/applications/:id` (`Reference requests` tab & `Interviews` scorecard comparison) & `/hr/api-docs`: generate an expiring consented reference link and review read-only `/api/v1/*` documentation.
4. **Admin Workspace** (`admin@tidewell.example.com`):
   - `/admin/company`: create and revoke a scoped read-only public API key (shown once, stored hashed).
   - `/admin/activity`: filterable audit log with date range and formula-safe **Export filtered CSV**.
