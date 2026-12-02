# Entity Relationship Diagram

```mermaid
erDiagram
  roles ||--o{ users : "has role"
  companies ||--o{ users : "employs staff"
  companies ||--o{ jobs : "owns"
  companies ||--o{ offer_templates : "owns"
  companies ||--o{ notifications : "scopes"
  companies ||--o{ activity_logs : "scopes"

  users ||--o| candidate_profiles : "has profile"
  users ||--o{ resumes : "uploads"
  users ||--o{ jobs : "creates"
  users ||--o{ applications : "submits"
  users ||--o{ application_starts : "starts"
  users ||--o{ interview_participants : "participates"
  users ||--o{ interview_feedback : "authors"

  jobs ||--o{ applications : "receives"
  jobs ||--o{ application_starts : "tracks"
  resumes ||--o{ applications : "attached to"

  applications ||--o{ application_status_history : "logs"
  applications ||--o{ interviews : "schedules"
  applications ||--o| offers : "produces"
  applications ||--o{ onboarding_tasks : "creates"

  interviews ||--o{ interview_participants : "assigns"
  interviews ||--o{ interview_feedback : "collects"
  offer_templates ||--o{ offers : "renders"
```
