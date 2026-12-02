# Deployment Guide

## Recommended Architecture
Deploy as a **single Node.js service** serving the compiled Express API and the built React static bundle (`frontend/dist`), connected to a **managed PostgreSQL 17** database.

## Pre-Deployment Checklist
Before selecting a host (e.g., Render, Railway, Fly.io, or a Linux VM with systemd + Caddy/Nginx):
1. **Persistent file storage for `UPLOAD_DIR`:** Resumes and generated offer PDFs are written to `UPLOAD_DIR`. If the host uses ephemeral container disks that reset on redeploy, mount a persistent volume at `UPLOAD_DIR` or swap `candidateService` / `offerService` storage calls to private S3/R2 object storage behind a small storage interface.
2. **Outbound SMTP:** Verify whether the host allows outbound connections on port `587` / `465`. If blocked or if no mail provider is configured for a demo, set `MAIL_MODE=simulated` (simulated messages are clearly labelled `"Simulated, not sent"` in the Admin Email Delivery Log). For real delivery, set `MAIL_MODE=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `MAIL_FROM`.
3. **Production environment variables:**
   - `NODE_ENV=production`
   - `DATABASE_URL` (PostgreSQL SSL connection string)
   - `SESSION_SECRET` (cryptographically random 32+ char string)
   - `APP_URL` (HTTPS origin URL)
   - `PORT` (e.g. `3001`)
   - `UPLOAD_DIR` (absolute path on persistent volume outside web root)
   - `MAX_UPLOAD_MB=5`
   - `MAIL_MODE=smtp` or `simulated`

## Build & Start Commands
```bash
npm ci
npm run db:generate
npm run db:migrate
npm run build
NODE_ENV=production node backend/dist/server.js
```

Note: In production, ensure reverse proxy / TLS termination passes `X-Forwarded-Proto: https` (Express has `app.set('trust proxy', 1)` enabled so `Secure` session cookies work properly behind TLS proxies).
