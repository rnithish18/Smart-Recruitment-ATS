-- CreateEnum
CREATE TYPE "ReferralStatus" AS ENUM ('SUBMITTED', 'APPLIED', 'HIRED', 'WITHDRAWN');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "google_sub" VARCHAR(128),
ADD COLUMN     "preferred_language" VARCHAR(8) DEFAULT 'en';

-- CreateTable
CREATE TABLE "candidate_referrals" (
    "id" UUID NOT NULL,
    "referrer_user_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "referred_name" VARCHAR(120) NOT NULL,
    "referred_email" VARCHAR(255) NOT NULL,
    "relationship" VARCHAR(80) NOT NULL,
    "note" TEXT,
    "consent_confirmed" BOOLEAN NOT NULL,
    "consent_confirmed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "ReferralStatus" NOT NULL DEFAULT 'SUBMITTED',
    "linked_application_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "candidate_referrals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_keys" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "created_by" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "key_prefix" VARCHAR(16) NOT NULL,
    "key_hash" VARCHAR(64) NOT NULL,
    "scopes" TEXT[] DEFAULT ARRAY['jobs:read']::TEXT[],
    "rate_limit_per_min" INTEGER NOT NULL DEFAULT 60,
    "last_used_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_keys_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "candidate_referrals_linked_application_id_key" ON "candidate_referrals"("linked_application_id");

-- CreateIndex
CREATE INDEX "candidate_referrals_job_id_idx" ON "candidate_referrals"("job_id");

-- CreateIndex
CREATE INDEX "candidate_referrals_referred_email_job_id_idx" ON "candidate_referrals"("referred_email", "job_id");

-- CreateIndex
CREATE UNIQUE INDEX "candidate_referrals_referrer_user_id_job_id_referred_email_key" ON "candidate_referrals"("referrer_user_id", "job_id", "referred_email");

-- CreateIndex
CREATE UNIQUE INDEX "api_keys_key_hash_key" ON "api_keys"("key_hash");

-- CreateIndex
CREATE INDEX "api_keys_company_id_idx" ON "api_keys"("company_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_google_sub_key" ON "users"("google_sub");

-- AddForeignKey
ALTER TABLE "candidate_referrals" ADD CONSTRAINT "candidate_referrals_referrer_user_id_fkey" FOREIGN KEY ("referrer_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_referrals" ADD CONSTRAINT "candidate_referrals_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_referrals" ADD CONSTRAINT "candidate_referrals_linked_application_id_fkey" FOREIGN KEY ("linked_application_id") REFERENCES "applications"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

