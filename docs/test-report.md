# Test Report

Date: 2026-12-10
Environment: Windows 11, Node.js `v22+` / npm, PostgreSQL 17 (`ats_dev` and `ats_test`), `MAIL_MODE=simulated`.

## Summary (Post Deployment-Readiness Verification Run)

| Suite | Command | Result | Details |
|---|---|---|---|
| ESLint | `npm run lint` | Passed | 0 errors (7 React fast-refresh warnings) |
| TypeScript | `npm run typecheck` | Passed | `shared`, `backend`, `frontend` strict mode |
| Production build | `npm run build` | Passed | `shared`, `backend` (`prisma generate` + `tsc`), `frontend` (`370.55 kB` / `116.56 kB` gzip main JS) |
| Shared unit tests | `npm run test --workspace=shared` | Passed | 10 files, 34 tests (`transitions`, `matching`, `resumeCheck`, `candidateStrength`, `auth`, `week3`, `links`, `jobs`, `level2`, `level3`) |
| Backend unit & API integration tests | `npm run test --workspace=backend` | Passed | 16 files, 74 tests (including `analytics` 5 tests under `TZ=UTC`, `careerCockpit` 8 tests, and `productionReadiness` 7 tests covering `parseEnv`, `TRUST_PROXY=2` forged `X-Forwarded-For` rate limiting, `ALLOWED_ORIGINS` CSRF origin checks, `/healthz`, `/readyz`, `/api/public/config`, `UPLOAD_DRIVER=local\|database`, `stored_files` cleanup on account deletion, and `check-vercel-config`) |
| Frontend unit & contrast tests | `npm run test --workspace=frontend` | Passed | 2 files, 48 tests (`contrast.test.ts` 47 WCAG AA light & dark checks + `Badge.test.tsx`) |
| Playwright E2E + axe-core (`ats_test`) | `npm run test:e2e` | Passed | 15 tests across 13 specs (`cockpit-part0`, `cockpit-full`, `deployment-csp`, `full-lifecycle`, `level1`, `level2`, `level3`, `loader`, `part4`, `roadmap-complete`, `week1`, `week2`, `week3`) at 1440px and 390px across light & dark themes against isolated `ats_test` |
| Data integrity (`ats_dev`) | `npm run check:integrity` | Passed | 0 issues found across clean seeded data |
| Local two-hop production proxy + smoke | `node scripts/verify-local-prod.mjs` | Passed | `NODE_ENV=production`, `TRUST_PROXY=2`, `UPLOAD_DRIVER=database`, `MAX_UPLOAD_MB=4`, `DEMO_MODE=true`; all checks in `npm run smoke` passed through two reverse-proxy hops with `vercel.json` headers & CSP |

## Verification Coverage Highlights

### Deployment Readiness, Proxy Trust & Storage Drivers (`productionReadiness.test.ts`, `deployment-csp.spec.ts`, `verify-local-prod.mjs`)
- **Two-hop reverse proxy & forged `X-Forwarded-For` protection:** Verified `TRUST_PROXY=2` resolves the real client IP behind two proxy hops while ignoring rotating forged leftmost `X-Forwarded-For` headers so rate limiters cannot be bypassed.
- **CSRF Origin & `SESSION_SECRET` guards:** Verified `ALLOWED_ORIGINS` rejects cross-origin writes (`403`) while permitting `PUBLIC_URL` writes, and `parseEnv` refuses missing, short, or placeholder `SESSION_SECRET` values in production.
- **PostgreSQL `stored_files` (`UPLOAD_DRIVER=database`) & cleanup:** Verified identical resume upload, authorized `200` download, `401`/`404` isolation, resume check analysis, profile photo upload/get/delete, and account deletion cleanup across both `local` and `database` storage drivers.
- **Strict `vercel.json` CSP, Wake-Up Notice & Demo Protection (`deployment-csp.spec.ts`):** Verified zero CSP violations on the built `frontend/dist` bundle across `#ats-preloader`, self-hosted IBM Plex Sans fonts, Recharts charts, `/api/me/photo` avatar rendering, and `?inline=1` PDF preview iframe; verified 3-second delayed `"Waking up the server, this can take up to a minute"` `aria-live="polite"` banner recovery, API wake-up retry UI, `DEMO_MODE=true` banners/register note, and dynamic 4 MB upload limit copy.

### Access Control, Security & Accessibility (`permissions.test.ts`, `level1/2/3.test.ts`, `roadmapComplete.test.ts`, `careerCockpit.test.ts`)
- **7-actor tenant isolation & ownership:** Visitor (`401`/`403` CSRF), cross-candidate (`404`), and cross-company (`404`) checks enforced across jobs, applications, resumes, inline PDF preview, structured profile CRUD, onboarding documents/forms, interview prep checklists, HR shared summaries, job alerts, cover letters, applicant comparison, messages, and Career assistant history.
- **WCAG 2.2 AA:** Light and dark theme contrast checks (`47` tests) and `axe-core` browser audits pass at `1440px` and `390px` with zero critical/serious violations.
