-- CreateEnum
CREATE TYPE "OnboardingDocumentType" AS ENUM ('ID_PROOF', 'EDUCATION_CERTIFICATE');

-- CreateEnum
CREATE TYPE "OnboardingDocumentStatus" AS ENUM ('PENDING_REVIEW', 'VERIFIED', 'REUPLOAD_REQUESTED');

-- CreateEnum
CREATE TYPE "OnboardingFormStatus" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'CHANGES_REQUESTED');

-- AlterTable
ALTER TABLE "interviews" ADD COLUMN     "share_summary_with_candidate" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "shared_summary" TEXT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "sidebar_collapsed" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "interview_preparation_checklists" (
    "id" UUID NOT NULL,
    "interview_id" UUID NOT NULL,
    "candidate_id" UUID NOT NULL,
    "review_job_description" BOOLEAN NOT NULL DEFAULT false,
    "practised_questions" BOOLEAN NOT NULL DEFAULT false,
    "tested_link_camera" BOOLEAN NOT NULL DEFAULT false,
    "prepared_questions_to_ask" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "interview_preparation_checklists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "onboarding_documents" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "candidate_id" UUID NOT NULL,
    "doc_type" "OnboardingDocumentType" NOT NULL,
    "storage_key" VARCHAR(255) NOT NULL,
    "original_name" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(128) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" VARCHAR(64) NOT NULL,
    "status" "OnboardingDocumentStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "review_note" TEXT,
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "onboarding_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "onboarding_form_submissions" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "candidate_id" UUID NOT NULL,
    "full_legal_name" VARCHAR(140) NOT NULL,
    "phone" VARCHAR(32) NOT NULL,
    "address" VARCHAR(300) NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "emergency_contact_name" VARCHAR(120) NOT NULL,
    "emergency_contact_relation" VARCHAR(60) NOT NULL,
    "emergency_contact_phone" VARCHAR(32) NOT NULL,
    "status" "OnboardingFormStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "review_note" TEXT,
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "onboarding_form_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candidate_educations" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "institution" VARCHAR(160) NOT NULL,
    "degree" VARCHAR(120) NOT NULL,
    "field_of_study" VARCHAR(120),
    "start_year" INTEGER NOT NULL,
    "end_year" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "candidate_educations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candidate_experiences" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "company" VARCHAR(140) NOT NULL,
    "role_title" VARCHAR(140) NOT NULL,
    "location" VARCHAR(120),
    "start_date" VARCHAR(10) NOT NULL,
    "end_date" VARCHAR(10),
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "candidate_experiences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candidate_projects" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" VARCHAR(140) NOT NULL,
    "url" VARCHAR(255),
    "highlights" TEXT NOT NULL,
    "skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "candidate_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candidate_certifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "issuer" VARCHAR(140) NOT NULL,
    "issued_year" INTEGER NOT NULL,
    "credential_id" VARCHAR(100),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "candidate_certifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "interview_preparation_checklists_candidate_id_idx" ON "interview_preparation_checklists"("candidate_id");

-- CreateIndex
CREATE UNIQUE INDEX "interview_preparation_checklists_interview_id_candidate_id_key" ON "interview_preparation_checklists"("interview_id", "candidate_id");

-- CreateIndex
CREATE UNIQUE INDEX "onboarding_documents_storage_key_key" ON "onboarding_documents"("storage_key");

-- CreateIndex
CREATE INDEX "onboarding_documents_application_id_idx" ON "onboarding_documents"("application_id");

-- CreateIndex
CREATE INDEX "onboarding_documents_candidate_id_idx" ON "onboarding_documents"("candidate_id");

-- CreateIndex
CREATE UNIQUE INDEX "onboarding_documents_application_id_doc_type_key" ON "onboarding_documents"("application_id", "doc_type");

-- CreateIndex
CREATE UNIQUE INDEX "onboarding_form_submissions_application_id_key" ON "onboarding_form_submissions"("application_id");

-- CreateIndex
CREATE INDEX "onboarding_form_submissions_candidate_id_idx" ON "onboarding_form_submissions"("candidate_id");

-- CreateIndex
CREATE INDEX "candidate_educations_user_id_start_year_idx" ON "candidate_educations"("user_id", "start_year");

-- CreateIndex
CREATE INDEX "candidate_experiences_user_id_idx" ON "candidate_experiences"("user_id");

-- CreateIndex
CREATE INDEX "candidate_projects_user_id_idx" ON "candidate_projects"("user_id");

-- CreateIndex
CREATE INDEX "candidate_certifications_user_id_issued_year_idx" ON "candidate_certifications"("user_id", "issued_year");

-- CreateIndex
CREATE INDEX "activity_logs_company_id_created_at_idx" ON "activity_logs"("company_id", "created_at");

-- CreateIndex
CREATE INDEX "applications_candidate_id_status_changed_at_idx" ON "applications"("candidate_id", "status_changed_at");

-- CreateIndex
CREATE INDEX "applications_job_id_status_submitted_at_idx" ON "applications"("job_id", "status", "submitted_at");

-- CreateIndex
CREATE INDEX "in_app_notifications_user_id_created_at_idx" ON "in_app_notifications"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "interviews_status_starts_at_idx" ON "interviews"("status", "starts_at");

-- CreateIndex
CREATE INDEX "jobs_status_approval_status_published_at_idx" ON "jobs"("status", "approval_status", "published_at");

-- CreateIndex
CREATE INDEX "jobs_status_closing_at_idx" ON "jobs"("status", "closing_at");

-- CreateIndex
CREATE INDEX "offer_templates_company_id_status_idx" ON "offer_templates"("company_id", "status");

-- AddForeignKey
ALTER TABLE "interview_preparation_checklists" ADD CONSTRAINT "interview_preparation_checklists_interview_id_fkey" FOREIGN KEY ("interview_id") REFERENCES "interviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_preparation_checklists" ADD CONSTRAINT "interview_preparation_checklists_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboarding_documents" ADD CONSTRAINT "onboarding_documents_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboarding_documents" ADD CONSTRAINT "onboarding_documents_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboarding_documents" ADD CONSTRAINT "onboarding_documents_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboarding_form_submissions" ADD CONSTRAINT "onboarding_form_submissions_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboarding_form_submissions" ADD CONSTRAINT "onboarding_form_submissions_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboarding_form_submissions" ADD CONSTRAINT "onboarding_form_submissions_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_educations" ADD CONSTRAINT "candidate_educations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_experiences" ADD CONSTRAINT "candidate_experiences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_projects" ADD CONSTRAINT "candidate_projects_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_certifications" ADD CONSTRAINT "candidate_certifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
