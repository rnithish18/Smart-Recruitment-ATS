# Zod 3 to Zod 4 Validation Regression Audit

## Summary

- **Baseline commit compared:** `228a5eaa28f8ffbd42370201ee291b1c29b984dd` (parent of merge commit `b65b2fd` on `main`, running `zod@3.25.76`).
- **Current target:** Branch `chore/validation-regression` from `b65b2fd` (running `zod@4.6.7` and `@hookform/resolvers@5.9.2`).
- **Schemas and helpers compared:** **91** total targets across `shared/` (24 enums, 9 auth schemas, 2 job schemas, 9 application/profile schemas, 24 week-3 workflow/profile-section schemas, 6 level-3 schemas + status enums, 5 level-4 stage-1 schemas + enums, 7 level-4 stage-2 schemas, `assistantPromptSchema`, `validateProfileUrl`) plus 2 local app schemas (`togglePublishSchema` in `backend/src/controllers/stage2Controller.ts` and `resetFormSchema` in `frontend/src/pages/ResetPasswordPage.tsx`).
- **Total synthetic test cases compared:** **481** (valid, whitespace trimming, invalid format, empty/missing, too-short, too-long, wrong-type, strict extra-field, coercion, and cross-field `refine` / `superRefine` edge cases — synthetic inputs only).
- **Outcome:**
  - **Raw Zod 4 differences before compatibility fixes:** **312** cases differed out of 481 (mostly Zod 4 default error wording shifts such as `Required` -> `Invalid input: expected string, received undefined`, `Invalid option: expected one of ...`, `Too small`/`Too big`, `Unrecognized key: ...`, `Invalid uuid` -> `Invalid UUID`, and exposed regex patterns on `.regex()`).
  - **Regressions restored to exact Zod 3 parity:** **301** cases restored identically in `shared/src/zodCompat.ts` (imported across all shared entry points).
  - **Intentional behavior changes retained:** **11** cases (**9** strict RFC 4122/9562 `uuid()` checks rejecting malformed synthetic all-hex IDs such as `00000000-0000-0000-0000-000000000001`, and **2** `updateJobSchema` partial-object cases where omitted keys are no longer materialized as `null`).
  - **Remaining unfixed regressions:** **0**.

## Regressions Found and Fixed

1. **Default validation messages & missing-field text (301/481 baseline cases):**
   - Zod 4 changed default error messages globally (`Required` became `Invalid input: expected ..., received undefined`, enums became `Invalid option: expected one of "..."`, `z.string().regex(...)` printed raw regex source like `/^\d{4}-\d{2}-\d{2}$/`, strict objects printed `Unrecognized key: "x"` instead of `Unrecognized key(s) in object: 'x'`, `uuid()`/`email()`/`url()`/`datetime()` casing changed, and `z.coerce.number()` changed `Expected number, received nan` to `Invalid input: expected number, received NaN`).
   - **Fix:** Added `shared/src/zodCompat.ts` (`configureZodCompat()` via `z.config({ localeError })`) and imported it from `shared/src/index.ts`, `shared/src/enums.ts`, `shared/src/assistant.ts`, `shared/src/schemas/level3.ts`, `shared/src/schemas/level4Stage1.ts`, and `shared/src/schemas/level4Stage2.ts` so both backend middleware and frontend resolvers use the restored Zod 3 wording without leaking regex syntax. Oversized invalid enum inputs (> 64 chars) are truncated to `<oversized>` in the error message so long or sensitive payloads are never echoed back.
2. **Backend malformed JSON and direct `.parse()` error handling:**
   - Express's `express.json()` `SyntaxError` (`entity.parse.failed`) previously fell through to the fallback `500 INTERNAL_ERROR` handler in `backend/src/middleware/errorHandler.ts`, exposing `Unexpected token...` in non-production and storing raw body fragments in `err.body`. Direct controller `.parse()` throws (`ZodError`) also lacked explicit normalization in `errorHandler.ts`.
   - **Fix:** Added explicit `400 INVALID_JSON` handling (static message `Request body must be valid JSON`, `requestId`, zero body echo), `413 PAYLOAD_TOO_LARGE` handling, `400 BAD_REQUEST` `ZodError` flattening via shared `flattenZodError`, and Pino redaction for `err.body` in `backend/src/config/logger.ts`.
3. **Accessible error linkage & focus management across UI primitives and main forms:**
   - `Select` (`frontend/src/components/ui/Select.tsx`), `Checkbox` (`frontend/src/components/ui/Checkbox.tsx`), and `FileUpload` (`frontend/src/components/ui/FileUpload.tsx`) lacked `ref` forwarding and/or `aria-describedby` error ID wiring; `RegisterPage`'s privacy checkbox error lacked an `id` and `aria-describedby` link; `CandidateProfilePage` handled blank comma-only skills outside RHF field error state; and non-RHF forms (`CandidateApplyPage`, `ApplicationMessagesCard`, `CandidateAssessmentsPage`) lacked explicit client-side submit validation, first-error focus movement, and `aria-describedby` error wiring.
   - **Fix:** Forwarded refs and wired `aria-invalid` + `aria-describedby` across `Select`, `Checkbox`, `FileUpload`, `RegisterPage`, `HrJobEditorPage`, `CandidateProfilePage`, `CandidateApplyPage`, `ApplicationMessagesCard`, and `CandidateAssessmentsPage`. Added `noValidate` on RHF/custom forms so validation banners and field focus behave consistently across browsers.
4. **React Hook Form optional numeric defaults causing sticky `isDirty` state on reset:**
   - On `HrJobEditorPage`, optional coerced numeric fields (`minExperienceYears`, `salaryMin`, `salaryMax`) used `undefined` in `defaultValues` and `reset(...)`, whereas mounted HTML `<input type="number">` elements read empty values as `""`, causing RHF's `control._getDirty()` to leave `isDirty` (and thus `beforeunload` warnings) active after a reset when those fields were empty.
   - **Fix:** Normalized empty defaults in `HrJobEditorPage` to `''`, matching both HTML input values and `createJobSchema`'s preprocess rules cleanly.

## Intentional Differences Retained

1. **`updateJobSchema` partial PATCH behavior (2 cases):**
   - In Zod 3, `.partial()` on `createJobSchema` still executed `z.preprocess((val) => (val === '' || val == null ? null : val), ...)` for omitted keys, turning `{}` into `{ minExperienceYears: null, salaryMin: null, salaryMax: null, salaryCurrency: null, closingAt: null }`. In Zod 4, omitted optional keys remain omitted in parsed output (`{}`), while explicitly sending `""` still normalizes to `null` so HR can clear fields explicitly.
   - **Reason kept:** Omitting a field on a `PATCH /api/jobs/:id` request should leave existing columns untouched rather than clearing all optional job fields simultaneously.
2. **Strict RFC 4122 / 9562 `z.string().uuid()` format validation (9 cases):**
   - Zod 3 `uuid()` accepted any `8-4-4-4-12` hexadecimal pattern (such as `00000000-0000-0000-0000-000000000001`). Zod 4 `uuid()` enforces RFC 4122/9562 version bits `1–8` and variant bits `8/9/A/B` alongside the nil UUID (`00000000-0000-0000-0000-000000000000`) and max UUID.
   - **Reason kept:** PostgreSQL UUID primary keys generated by Prisma `@default(uuid())` are valid UUIDv4 values; stricter format validation matches security hardening guidelines and blocks malformed hex placeholders early at the API boundary.

## Per-Schema Comparison Matrix (91 Targets, 481 Cases)

| Schema / Target | Cases | Raw Zod 4 Diffs (Before Fix) | Remaining Diffs (After Fix) | Status / Disposition |
| --- | ---: | ---: | ---: | --- |
| `RoleCodeSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `JobStatusSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `WorkModeSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `EmploymentTypeSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `ApplicationStatusSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `InterviewTypeSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `InterviewStatusSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `RecommendationSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `OfferTemplateStatusSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `OfferStatusSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `NotificationStatusSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `OnboardingTaskStatusSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `OnboardingOwnerTypeSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `ThemePreferenceSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `NotificationEventTypeSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `InAppNotificationKindSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `RejectionReasonCodeSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `CompanyVerificationStatusSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `JobApprovalStatusSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `OnboardingDocumentTypeSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `LanguageCodeSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `ReferralRelationshipSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `ReferralStatusSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `ApiKeyScopeSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `passwordSchema` | 7 | 2 | 0 | Fixed (2 default message regression(s) restored via compat locale) |
| `registerSchema` | 14 | 6 | 0 | Fixed (6 default message regression(s) restored via compat locale) |
| `loginSchema` | 6 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `changePasswordSchema` | 6 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `forgotPasswordSchema` | 6 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `resetPasswordSchema` | 6 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `verifyEmailSchema` | 6 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `updateThemeSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `deleteCandidateAccountSchema` | 6 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `createJobSchema` | 9 | 6 | 0 | Fixed (6 default message regression(s) restored via compat locale) |
| `updateJobSchema` | 7 | 6 | 2 | Fixed 4 msg diffs; Kept intentionally: valid_partial_empty (omitted optional keys preserved); valid_partial_fields (omitted optional keys preserved) |
| `candidateProfileSchema` | 10 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `photoVisibilitySchema` | 4 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `submitApplicationSchema` | 7 | 4 | 1 | Fixed 3 msg diffs; Kept intentionally: edge_non_v4_hex_uuid (v3=true, v4=false) |
| `withdrawApplicationSchema` | 6 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `transitionApplicationSchema` | 8 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `updateResumeSchema` | 5 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `updateNotificationPreferencesSchema` | 6 | 5 | 0 | Fixed (5 default message regression(s) restored via compat locale) |
| `jobAlertSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `analyzeResumeSchema` | 6 | 3 | 1 | Fixed 2 msg diffs; Kept intentionally: edge_non_v4_hex_uuid (v3=true, v4=false) |
| `createInterviewSchema` | 5 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `rescheduleInterviewSchema` | 3 | 2 | 0 | Fixed (2 default message regression(s) restored via compat locale) |
| `cancelInterviewSchema` | 5 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `interviewFeedbackSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `offerTemplateSchema` | 6 | 2 | 0 | Fixed (2 default message regression(s) restored via compat locale) |
| `updateOfferTemplateSchema` | 4 | 1 | 0 | Fixed (1 default message regression(s) restored via compat locale) |
| `createOfferSchema` | 6 | 5 | 1 | Fixed 4 msg diffs; Kept intentionally: edge_non_v4_uuid (v3=true, v4=false) |
| `updateOfferSchema` | 3 | 1 | 0 | Fixed (1 default message regression(s) restored via compat locale) |
| `declineOfferSchema` | 5 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `createOnboardingTaskSchema` | 4 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `updateOnboardingTaskSchema` | 3 | 2 | 0 | Fixed (2 default message regression(s) restored via compat locale) |
| `createStaffUserSchema` | 4 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `updateStaffUserSchema` | 3 | 2 | 0 | Fixed (2 default message regression(s) restored via compat locale) |
| `updateCompanySchema` | 6 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `runRetentionCleanupSchema` | 4 | 2 | 0 | Fixed (2 default message regression(s) restored via compat locale) |
| `updateSidebarSchema` | 4 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `updateInterviewChecklistSchema` | 3 | 2 | 0 | Fixed (2 default message regression(s) restored via compat locale) |
| `shareInterviewSummarySchema` | 5 | 2 | 0 | Fixed (2 default message regression(s) restored via compat locale) |
| `reviewOnboardingDocumentSchema` | 4 | 2 | 0 | Fixed (2 default message regression(s) restored via compat locale) |
| `submitOnboardingFormSchema` | 4 | 2 | 0 | Fixed (2 default message regression(s) restored via compat locale) |
| `reviewOnboardingFormSchema` | 4 | 2 | 0 | Fixed (2 default message regression(s) restored via compat locale) |
| `candidateEducationSchema` | 5 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `candidateExperienceSchema` | 5 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `candidateProjectSchema` | 6 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `candidateCertificationSchema` | 4 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `coverLetterSchema` | 5 | 4 | 1 | Fixed 3 msg diffs; Kept intentionally: edge_non_v4_uuid (v3=true, v4=false) |
| `resumeBuilderSchema` | 4 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `companyVerificationSchema` | 4 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `jobApprovalDecisionSchema` | 4 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `createApplicationMessageSchema` | 6 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `reportApplicationMessageSchema` | 5 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `updateLanguageSchema` | 5 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `createReferralSchema` | 6 | 5 | 1 | Fixed 4 msg diffs; Kept intentionally: edge_non_v4_uuid (v3=true, v4=false) |
| `createApiKeySchema` | 6 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `csvJobImportPreviewSchema` | 6 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `csvJobImportCommitSchema` | 5 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `talentPoolOptInSchema` | 4 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `saveTalentPoolEntrySchema` | 5 | 4 | 1 | Fixed 3 msg diffs; Kept intentionally: edge_non_v4_uuid (v3=true, v4=false) |
| `acceptOfferSignatureSchema` | 6 | 4 | 0 | Fixed (4 default message regression(s) restored via compat locale) |
| `createAssessmentSchema` | 5 | 4 | 1 | Fixed 3 msg diffs; Kept intentionally: edge_non_v4_job_id (v3=true, v4=false) |
| `submitAssessmentSchema` | 7 | 6 | 1 | Fixed 5 msg diffs; Kept intentionally: edge_non_v4_app_id (v3=true, v4=false) |
| `createReferenceRequestSchema` | 4 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `submitReferenceResponseSchema` | 5 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `assistantPromptSchema` | 7 | 4 | 1 | Fixed 3 msg diffs; Kept intentionally: edge_non_v4_uuid (v3=true, v4=false) |
| `togglePublishSchema` | 4 | 3 | 0 | Fixed (3 default message regression(s) restored via compat locale) |
| `resetFormSchema` | 3 | 0 | 0 | Parity verified (0 diffs) |
| `validateProfileUrl` | 10 | 0 | 0 | Parity verified (0 diffs) |
