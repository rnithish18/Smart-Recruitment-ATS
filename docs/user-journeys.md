# User Journeys

## 1. Visitor to Candidate Application
1. Visitor lands on `/` or `/jobs`, searches and filters published openings by keyword, location, work mode, and employment type.
2. Opens `/jobs/:slug` to read requirements and compensation.
3. Registers at `/register` (email, password >= 10 chars, full name) or signs in at `/login`.
4. Completes profile at `/candidate/profile` (city, headline, years of experience, skills) and uploads a PDF/DOCX resume.
5. Opens `/candidate/apply/:jobId` (records `application_starts`), selects a resume, adds optional cover note, reviews, and submits.
6. Tracks stage progress at `/candidate/applications/:id` (stages and dates only, never internal notes).

## 2. HR Hiring Workflow
1. Signs in at `/login` and lands on `/hr` ("Needs attention" dashboard).
2. Creates and publishes a job at `/hr/jobs/new`.
3. Reviews applicants in `/hr/pipeline` (Kanban board or table) or `/hr/candidates`.
4. Moves candidate `APPLIED -> SCREENING -> INTERVIEW`.
5. Schedules an interview in `/hr/interviews`, marks it completed after start time, and submits feedback.
6. Moves candidate to `SELECTED`, drafts/selects an approved offer template, and issues an offer (moves application to `OFFERED` and generates PDF).
7. Tracks HR onboarding tasks at `/hr/onboarding` once candidate accepts, and monitors hiring metrics at `/hr/analytics`.

## 3. Candidate Offer & Onboarding
1. Sees pending offer on `/candidate`, opens `/candidate/offers/:id`.
2. Reads the offer letter, downloads the PDF, and confirms Accept or Decline.
3. Upon acceptance, application moves to `HIRED` and `/candidate/onboarding` displays candidate-owned tasks to complete.

## 4. Admin Governance
1. Signs in at `/login` and lands on `/admin` overview.
2. Creates HR/Admin staff accounts at `/admin/users` (one-time temporary password shown once) and manages active/inactive status or roles.
3. Updates company name, time zone, and currency at `/admin/company`.
4. Approves offer templates at `/hr/offer-templates`.
5. Audits company-wide actions at `/admin/activity` and inspects/retries failed email notifications at `/admin/notifications`.
