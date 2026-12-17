# Going Live Checklist (Pre-Launch Decisions & Sign-Off)

Complete every section below **before** switching `DEMO_MODE=false` or `MAIL_MODE=smtp` for real candidates and hiring teams. Until all items are approved, keep `DEMO_MODE=true` and `MAIL_MODE=simulated` active so only synthetic sample data is used.

---

## 1. Real Email Delivery (`MAIL_MODE=smtp`)
- [ ] **Choose and verify a transactional SMTP provider:** Select a production provider (e.g., Postmark, AWS SES, Resend SMTP, or SendGrid) and purchase/confirm sending quotas for verification links, password resets, interview invites, and offer alerts.
- [ ] **Configure domain DNS records:** Verify SPF, DKIM, and DMARC records for your sending domain so `MAIL_FROM` does not land in spam.
- [ ] **Set Render SMTP secrets by hand:** Configure `MAIL_MODE=smtp`, `SMTP_HOST`, `SMTP_PORT` (`587` or `465`), `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `MAIL_FROM`, then test Forgot Password and Email Verification end-to-end.

## 2. Database Backups & Persistence
- [ ] **Move off free/expiring DB tiers:** Ensure your Neon or Render PostgreSQL plan has automated daily backups and point-in-time recovery (PITR) enabled—never store real candidate records on a database with an expiry timer.
- [ ] **Test database restore:** Practice restoring a snapshot to a staging database before launch and verify [stored_files](../database/schema.prisma) resumes and documents remain intact.
- [ ] **Purge synthetic seed accounts:** Remove or deactivate synthetic demo users (`admin@tidewell.example.com`, `hr1@tidewell.example.com`, `candidate1@example.com`) and sample resumes before admitting real applicants.

## 3. Hosting Tier, Resource Limits & Uploads
- [ ] **Upgrade Render off the free sleep tier:** Free Render web services sleep after 15 minutes of inactivity (`30-60s` cold starts). Upgrade to an always-on instance before launching to real users.
- [ ] **Review file storage & Vercel body limits:** Free deployments store files in PostgreSQL (`UPLOAD_DRIVER=database`) and cap proxied uploads at `MAX_UPLOAD_MB=4` to fit Vercel's rewrite payload limit. Decide whether real hiring volumes require dedicated encrypted object storage (S3/R2) or larger direct-upload infrastructure.
- [ ] **Verify custom domain & TLS:** Point your production domain to Vercel, update `PUBLIC_URL` and `ALLOWED_ORIGINS` on Render to match the exact `https://` origin, and re-run `npm run smoke -- https://<your-domain>`.

## 4. Privacy Notice, Data Retention & Compliance Review
- [ ] **Legal review of the Privacy Notice:** Review [PrivacyNoticePage.tsx](../frontend/src/pages/PrivacyNoticePage.tsx) (`/privacy`), update `CURRENT_PRIVACY_NOTICE_VERSION` if terms change, and set `PRIVACY_CONTACT_EMAIL` to your monitored privacy/HR mailbox.
- [ ] **Configure data retention policy:** Set default `DATA_RETENTION_DAYS` (`30`–`3650`, default `365`) on Render and verify each company Admin has set or confirmed their company's retention policy and knows how to run `Data retention cleanup` in `/admin/company`.
- [ ] **Verify candidate rights end-to-end:** Test registration privacy consent (`privacyAcceptedAt` + `privacyNoticeVersion`), `GET /api/me/data-export`, and `POST /api/me/delete-account` (including `stored_files` erasure) on staging.
- [ ] **Audit PII logging and secrets:** Confirm production logs redact emails, passwords, tokens, and resume text, and run `npm run check:integrity` on clean production data.

## 5. Security Verification & Mentor / Stakeholder Approval
- [ ] **Rotate secrets:** Generate a fresh random `SESSION_SECRET` (`>= 32` characters) and rotate any staging credentials.
- [ ] **Confirm all CI checks pass:** Verify GitHub Actions `verify` and `prod-build` jobs pass cleanly on `main`.
- [ ] **Switch demo flag only after sign-off:** Update `DEMO_MODE=false` in Render only after all checklists above are completed.

| Review Area | Reviewer Name | Status | Sign-Off Date |
|---|---|---|---|
| Email & Hosting Readiness | | Pending (live demo uses `MAIL_MODE=simulated`, `UPLOAD_DRIVER=database`, Render free tier) | |
| Backups & Security Verification | | Pending (`main` CI + `prod-build` + smoke checks pass; Neon automated backups to be reviewed) | |
| Privacy Notice & Retention Policy | | Pending (`/privacy`, consent checkbox, data export & deletion implemented; retention sign-off needed) | |
| Project Mentor / Sponsor Approval | | Pending (live on `main` with `DEMO_MODE=true` & `AI_PROVIDER=none`; Part 4 AI branch `feat/part4-level4-stage3` awaiting review) | |
