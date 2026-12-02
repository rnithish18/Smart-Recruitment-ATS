# Permission Matrix

All permissions are enforced on the server inside service/middleware layers. Cross-company or cross-candidate record lookups return `404` to avoid leaking record existence.

| Action | Visitor | Candidate | HR | Admin |
|---|---|---|---|---|
| View published jobs | Yes | Yes | Yes | Yes |
| Register as candidate | Yes | No | No | No |
| Manage users and roles | No | No | No | Own company |
| Edit company settings | No | No | No | Own company |
| View company-wide activity log | No | No | No | Own company |
| Manage jobs | No | No | Own company | Own company |
| Submit or withdraw application | No | Own | No | No |
| View applications | No | Own | Own company | Own company |
| View application stage history | No | Own (stages & dates only) | Own company | Own company |
| Move pipeline stage | No | No | Own company | Own company |
| Download resume | No | Own | Applicants to own company | Applicants to own company |
| Schedule, reschedule, cancel, complete interview | No | No | Own company | Own company |
| View interview | No | Own (no feedback) | Own company | Own company |
| Submit interview feedback | No | No | If assigned | If assigned |
| Read interview feedback | No | No | Own company | Own company |
| Draft offer templates | No | No | Own company | Own company |
| Approve offer templates | No | No | No | Own company |
| Create and issue offers | No | No | Own company | Own company |
| Accept or decline offer | No | Own | No | No |
| Onboarding tasks | No | Complete own | Own company | Own company |
| Analytics | No | No | Own company | Own company |
| Email log and retry | No | No | No | Own company |
