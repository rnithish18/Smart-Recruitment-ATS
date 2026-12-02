# Application Status Transitions

Every status change passes through a single transactional service (`transitionApplicationStatus`) that verifies role, company/candidate ownership, current status, and `version` (optimistic locking; stale requests return `409`).

## Allowed Transitions

| From | To | Who | Condition |
|---|---|---|---|
| *(new)* | `APPLIED` | `CANDIDATE` | Complete profile, valid resume, job is `PUBLISHED`, no prior application |
| `APPLIED` | `SCREENING` | `HR`, `ADMIN` | Own company |
| `SCREENING` | `INTERVIEW` | `HR`, `ADMIN` | Own company |
| `INTERVIEW` | `SELECTED` | `HR`, `ADMIN` | Own company; at least 1 `COMPLETED` interview with feedback and 0 `SCHEDULED` interviews |
| `SELECTED` | `OFFERED` | System (`issueOffer`) | Approved template, offer issued |
| `OFFERED` | `HIRED` | System (`acceptOffer`) | Candidate accepts issued offer |
| `OFFERED` | `WITHDRAWN` | System (`declineOffer`) | Candidate declines issued offer (reason: `"offer declined"`) |
| `APPLIED`, `SCREENING`, `INTERVIEW`, `SELECTED` | `REJECTED` | `HR`, `ADMIN` | Own company; reason required |
| `APPLIED`, `SCREENING`, `INTERVIEW`, `SELECTED` | `WITHDRAWN` | `CANDIDATE` | Own application |

## Side Effects
- **Every transition:** Updates `applications.status`, increments `applications.version`, updates `status_changed_at`, appends `application_status_history`, and writes `activity_logs` (for staff actions).
- **Rejecting or withdrawing:** Cancels any future `SCHEDULED` interviews automatically and deletes any `DRAFT` offer.
- **Final statuses (`HIRED`, `REJECTED`, `WITHDRAWN`):** No further transitions allowed.
