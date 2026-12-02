# Privacy and Data Retention

## Data Minimization
- Candidate profiles collect only recruitment-relevant attributes: `full_name`, optional `phone`, `city`, `headline`, `years_experience`, and `skills`.
- Date of birth, gender, photos, and government ID numbers are never collected.
- Candidates only see their own stage history (stage names and timestamps), upcoming/past interview schedules, and their own offers/onboarding tasks — never internal rejection reasons, interview feedback, or other candidates' records.

## Retention & Deletion
- **Retention assumption:** Applications and attached resume files are retained for **12 months** after reaching a final status (`HIRED`, `REJECTED`, `WITHDRAWN`), after which records may be anonymized.
- **Self-service resume removal:** Candidates can delete any resume that is not attached to an application (`DELETE /api/me/resumes/:id`), which deletes the stored file from disk and marks the record deleted.
- **Deletion requests:** `tsx database/delete-candidate.ts <candidate-email>` removes personal fields (`full_name`, `email`, `phone`, `city`, `headline`, `cover_note`), deletes uploaded resume files from disk, revokes active sessions, and preserves anonymized application counts so historical analytics remain accurate.
