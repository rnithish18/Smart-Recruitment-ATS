# Analytics Definitions

All metrics are scoped to the authenticated staff member's company (`companyId`).

## Filter Rules
- **Job filter:** Optional `jobId` narrows openings, starts, applications, cohort, offers, and interviews to that job.
- **Date range (`dateFrom`, `dateTo`):** Parsed in the company's configured `time_zone` (`Asia/Kolkata` by default) from `00:00:00` to `23:59:59.999`. Defaults to the last 90 days.
  - Application metrics & cohort funnel use `applications.submitted_at`.
  - Application starts use `application_starts.started_at`.
  - Offer acceptance uses `offers.issued_at`.
  - Interview reliability uses `interviews.starts_at`.
  - Notifications use `notifications.created_at`.
- **Status filter:** Applies ONLY to weekly application volume and application count, never to the funnel cohort or rates.
- **Zero denominators:** Displayed as `"Not enough data"`, never `0%` or `NaN`.
- **Impossible dates:** Records where `completedAt < startedAt`, `respondedAt < submittedAt`, `respondedAt < issuedAt`, or `endsAt <= startsAt` are excluded and counted in `excludedCount`.

## Metric Definitions

| Metric | Numerator / Formula | Denominator |
|---|---|---|
| **Job openings** | Count of `PUBLISHED` jobs and sum of `openings_count` | — |
| **Application volume** | Applications submitted in range (weekly buckets in company TZ) | — |
| **Completion rate** | Valid `application_starts` in range with `completed_at IS NOT NULL` | All valid `application_starts` in range |
| **Pipeline conversion** | Cohort apps submitted in range that reached stage `next` in `application_status_history` | Cohort apps submitted in range that reached stage `prev` |
| **Time-to-hire** | Median and mean `(accepted_offer.responded_at - application.submitted_at)` in days | Count of valid hired apps in cohort |
| **Offer acceptance** | `ACCEPTED` offers issued in range | `ACCEPTED + DECLINED` offers issued in range (`ISSUED` pending shown separately) |
| **Interview reliability** | Valid interviews in range with `>= 1` assigned participant | All valid interviews in range (`CANCELLED` and `rescheduleCount` shown separately) |
| **Notification success** | `SENT` notifications in range | `SENT + FAILED` (`SIMULATED` & `PENDING` excluded and reported separately) |
