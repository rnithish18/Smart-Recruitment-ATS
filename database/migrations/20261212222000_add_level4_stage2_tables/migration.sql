-- CreateEnum
CREATE TYPE "ReferenceRequestStatus" AS ENUM ('PENDING', 'SUBMITTED', 'EXPIRED', 'CANCELLED');

-- AlterTable
ALTER TABLE "candidate_profiles" ADD COLUMN     "talent_pool_opt_in" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "talent_pool_opted_in_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "offers" ADD COLUMN     "signature_statement" VARCHAR(300),
ADD COLUMN     "signature_user_agent" VARCHAR(300),
ADD COLUMN     "signed_at" TIMESTAMPTZ(6),
ADD COLUMN     "signed_by_name" VARCHAR(140),
ADD COLUMN     "signed_ip" VARCHAR(64);

-- CreateTable
CREATE TABLE "offer_signature_audits" (
    "id" UUID NOT NULL,
    "offer_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "action" VARCHAR(32) NOT NULL,
    "typed_name" VARCHAR(140) NOT NULL,
    "statement" VARCHAR(300) NOT NULL,
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(300),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "offer_signature_audits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "talent_pool_entries" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "candidate_id" UUID NOT NULL,
    "saved_by_user_id" UUID NOT NULL,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "talent_pool_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assessments" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "created_by" UUID NOT NULL,
    "job_id" UUID,
    "title" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "duration_minutes" INTEGER,
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assessment_questions" (
    "id" UUID NOT NULL,
    "assessment_id" UUID NOT NULL,
    "order_index" INTEGER NOT NULL,
    "prompt" TEXT NOT NULL,
    "options_json" JSONB NOT NULL,
    "correct_option_index" INTEGER NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "assessment_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assessment_submissions" (
    "id" UUID NOT NULL,
    "assessment_id" UUID NOT NULL,
    "application_id" UUID,
    "candidate_id" UUID NOT NULL,
    "answers_json" JSONB NOT NULL,
    "score_points" INTEGER NOT NULL,
    "max_points" INTEGER NOT NULL,
    "percentage" INTEGER NOT NULL,
    "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assessment_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reference_requests" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "requested_by_user_id" UUID NOT NULL,
    "referee_name" VARCHAR(120) NOT NULL,
    "referee_email" VARCHAR(255) NOT NULL,
    "relationship" VARCHAR(80) NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "status" "ReferenceRequestStatus" NOT NULL DEFAULT 'PENDING',
    "referee_consent_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "referee_consent_at" TIMESTAMPTZ(6),
    "feedback_text" TEXT,
    "responded_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "reference_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "offer_signature_audits_offer_id_created_at_idx" ON "offer_signature_audits"("offer_id", "created_at");

-- CreateIndex
CREATE INDEX "offer_signature_audits_company_id_created_at_idx" ON "offer_signature_audits"("company_id", "created_at");

-- CreateIndex
CREATE INDEX "talent_pool_entries_company_id_created_at_idx" ON "talent_pool_entries"("company_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "talent_pool_entries_company_id_candidate_id_key" ON "talent_pool_entries"("company_id", "candidate_id");

-- CreateIndex
CREATE INDEX "assessments_company_id_is_published_idx" ON "assessments"("company_id", "is_published");

-- CreateIndex
CREATE INDEX "assessment_questions_assessment_id_order_index_idx" ON "assessment_questions"("assessment_id", "order_index");

-- CreateIndex
CREATE INDEX "assessment_submissions_candidate_id_idx" ON "assessment_submissions"("candidate_id");

-- CreateIndex
CREATE UNIQUE INDEX "assessment_submissions_assessment_id_candidate_id_key" ON "assessment_submissions"("assessment_id", "candidate_id");

-- CreateIndex
CREATE UNIQUE INDEX "reference_requests_token_hash_key" ON "reference_requests"("token_hash");

-- CreateIndex
CREATE INDEX "reference_requests_application_id_idx" ON "reference_requests"("application_id");

-- CreateIndex
CREATE INDEX "reference_requests_company_id_status_idx" ON "reference_requests"("company_id", "status");

-- AddForeignKey
ALTER TABLE "offer_signature_audits" ADD CONSTRAINT "offer_signature_audits_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "offers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_signature_audits" ADD CONSTRAINT "offer_signature_audits_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_signature_audits" ADD CONSTRAINT "offer_signature_audits_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "talent_pool_entries" ADD CONSTRAINT "talent_pool_entries_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "talent_pool_entries" ADD CONSTRAINT "talent_pool_entries_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "talent_pool_entries" ADD CONSTRAINT "talent_pool_entries_saved_by_user_id_fkey" FOREIGN KEY ("saved_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_questions" ADD CONSTRAINT "assessment_questions_assessment_id_fkey" FOREIGN KEY ("assessment_id") REFERENCES "assessments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_submissions" ADD CONSTRAINT "assessment_submissions_assessment_id_fkey" FOREIGN KEY ("assessment_id") REFERENCES "assessments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_submissions" ADD CONSTRAINT "assessment_submissions_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_submissions" ADD CONSTRAINT "assessment_submissions_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reference_requests" ADD CONSTRAINT "reference_requests_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reference_requests" ADD CONSTRAINT "reference_requests_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reference_requests" ADD CONSTRAINT "reference_requests_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
