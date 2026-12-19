-- CreateEnum
CREATE TYPE "InterviewSlotBatchStatus" AS ENUM ('OPEN', 'CONFIRMED', 'NEW_TIMES_REQUESTED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "InterviewSlotOptionStatus" AS ENUM ('AVAILABLE', 'SELECTED', 'EXPIRED', 'CANCELLED');

-- CreateTable
CREATE TABLE "interview_slot_batches" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "created_by" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "type" "InterviewType" NOT NULL,
    "time_zone" VARCHAR(64) NOT NULL,
    "location_or_link" VARCHAR(500) NOT NULL,
    "status" "InterviewSlotBatchStatus" NOT NULL DEFAULT 'OPEN',
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "candidate_note" TEXT,
    "confirmed_interview_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "interview_slot_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interview_slot_participants" (
    "batch_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,

    CONSTRAINT "interview_slot_participants_pkey" PRIMARY KEY ("batch_id","user_id")
);

-- CreateTable
CREATE TABLE "interview_slot_options" (
    "id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6) NOT NULL,
    "status" "InterviewSlotOptionStatus" NOT NULL DEFAULT 'AVAILABLE',
    "chosen_at" TIMESTAMPTZ(6),

    CONSTRAINT "interview_slot_options_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "interview_slot_batches_confirmed_interview_id_key" ON "interview_slot_batches"("confirmed_interview_id");

-- CreateIndex
CREATE INDEX "interview_slot_batches_application_id_idx" ON "interview_slot_batches"("application_id");

-- CreateIndex
CREATE INDEX "interview_slot_batches_company_id_status_idx" ON "interview_slot_batches"("company_id", "status");

-- CreateIndex
CREATE INDEX "interview_slot_batches_status_expires_at_idx" ON "interview_slot_batches"("status", "expires_at");

-- CreateIndex
CREATE INDEX "interview_slot_participants_user_id_idx" ON "interview_slot_participants"("user_id");

-- CreateIndex
CREATE INDEX "interview_slot_options_batch_id_idx" ON "interview_slot_options"("batch_id");

-- CreateIndex
CREATE INDEX "interview_slot_options_starts_at_ends_at_idx" ON "interview_slot_options"("starts_at", "ends_at");

-- AddForeignKey
ALTER TABLE "interview_slot_batches" ADD CONSTRAINT "interview_slot_batches_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_slot_batches" ADD CONSTRAINT "interview_slot_batches_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_slot_batches" ADD CONSTRAINT "interview_slot_batches_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_slot_batches" ADD CONSTRAINT "interview_slot_batches_confirmed_interview_id_fkey" FOREIGN KEY ("confirmed_interview_id") REFERENCES "interviews"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_slot_participants" ADD CONSTRAINT "interview_slot_participants_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "interview_slot_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_slot_participants" ADD CONSTRAINT "interview_slot_participants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_slot_options" ADD CONSTRAINT "interview_slot_options_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "interview_slot_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

