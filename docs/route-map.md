# Route Map

## Public Routes
| Path | Access | Purpose |
|---|---|---|
| `/` | Public | Job board home: search box and newest published openings |
| `/jobs` | Public | Paginated job search with location, work mode, employment type filters |
| `/jobs/:slug` | Public | Published job detail and Apply CTA |
| `/login` | Public (guest) | Sign-in form |
| `/register` | Public (guest) | Candidate self-registration |
| `/change-password` | Authenticated | Forced or voluntary password change |
| `/403` | Any | Forbidden access page |
| `/404` | Any | Not found fallback |
| `/styleguide` | Development only | Design tokens and all UI components with states |

## Candidate Routes (`CANDIDATE` role)
| Path | Purpose |
|---|---|
| `/candidate` | Dashboard: application statuses, upcoming interviews, pending offers, profile completeness |
| `/candidate/profile` | Edit profile and manage uploaded resumes |
| `/candidate/apply/:jobId` | Apply to a published job |
| `/candidate/applications` | List of own applications |
| `/candidate/applications/:id` | Vertical stage timeline and next-step summary |
| `/candidate/interviews` | Upcoming and past interviews (no internal feedback) |
| `/candidate/offers/:id` | Read offer, download PDF, accept or decline |
| `/candidate/onboarding` | Complete candidate-assigned onboarding tasks |

## HR Routes (`HR` and `ADMIN` roles)
| Path | Purpose |
|---|---|
| `/hr` | "Needs attention" dashboard |
| `/hr/jobs` | Company job list |
| `/hr/jobs/new` | Create job |
| `/hr/jobs/:id` | Edit/manage job |
| `/hr/pipeline` | Pipeline board and table views |
| `/hr/applications/:id` | Candidate application detail (Overview, Interviews, Offer, Activity) |
| `/hr/candidates` | Search company applicants |
| `/hr/interviews` | Week, month, and list interview views |
| `/hr/offers` | Company offers list |
| `/hr/offer-templates` | Draft templates (Admin also sees Approve action) |
| `/hr/onboarding` | Manage onboarding checklists |
| `/hr/analytics` | Hiring analytics dashboard |

## Admin Routes (`ADMIN` role only)
| Path | Purpose |
|---|---|
| `/admin` | Admin overview: users by role, open jobs, recent activity, failed emails, pending templates |
| `/admin/users` | Create staff, change role, activate/deactivate |
| `/admin/company` | Edit company name, time zone, currency |
| `/admin/activity` | Company-wide activity log |
| `/admin/notifications` | Email outbox log, simulated/delivery status, retry failed emails |
