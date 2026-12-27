-- AlterTable
ALTER TABLE "companies" ADD COLUMN "message_templates_seeded_at" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "message_templates" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "category" VARCHAR(48) NOT NULL DEFAULT 'GENERAL',
    "name" VARCHAR(80) NOT NULL,
    "subject" VARCHAR(100) NOT NULL,
    "body" TEXT NOT NULL,
    "is_starter" BOOLEAN NOT NULL DEFAULT false,
    "created_by" UUID NOT NULL,
    "updated_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "message_templates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "message_templates_company_id_name_key" ON "message_templates"("company_id", "name");

-- CreateIndex
CREATE INDEX "message_templates_company_id_updated_at_idx" ON "message_templates"("company_id", "updated_at");

-- AddForeignKey
ALTER TABLE "message_templates" ADD CONSTRAINT "message_templates_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_templates" ADD CONSTRAINT "message_templates_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_templates" ADD CONSTRAINT "message_templates_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Check constraints for length safety
ALTER TABLE "message_templates" ADD CONSTRAINT "message_templates_name_len_chk" CHECK (char_length("name") >= 2 AND char_length("name") <= 80);
ALTER TABLE "message_templates" ADD CONSTRAINT "message_templates_subject_len_chk" CHECK (char_length("subject") >= 2 AND char_length("subject") <= 100);
ALTER TABLE "message_templates" ADD CONSTRAINT "message_templates_body_len_chk" CHECK (char_length("body") >= 5 AND char_length("body") <= 750);

-- Safe, idempotent starter templates backfill for existing companies that already have a staff user
WITH company_owner AS (
    SELECT DISTINCT ON ("company_id")
        "company_id",
        "id" AS "owner_id"
    FROM "users"
    WHERE "company_id" IS NOT NULL
      AND "role_code" IN ('ADMIN', 'HR')
    ORDER BY "company_id", ("role_code" = 'ADMIN') DESC, "created_at" ASC
),
starters("category", "name", "subject", "body") AS (
    VALUES
        (
            'INTERVIEW_INVITATION',
            'Interview invitation',
            'Interview schedule for {job_title} at {company_name}',
            'Hello {candidate_name}, we would like to invite you to an interview for {job_title} at {company_name}. Scheduled time: {interview_time}. Please let us know in this thread if you have any scheduling questions.'
        ),
        (
            'DOCUMENT_REQUEST',
            'Request for documents',
            'Document checklist for {job_title} at {company_name}',
            'Hello {candidate_name}, as part of the next steps for {job_title} at {company_name}, please share any pending verification documents through your portal when convenient.'
        ),
        (
            'POLITE_REJECTION',
            'Polite rejection',
            'Update on your {job_title} application at {company_name}',
            'Hello {candidate_name}, thank you for taking the time to apply for {job_title} at {company_name}. After careful review, we will not be moving forward with this application at this stage. We appreciate your interest and wish you well in your search.'
        ),
        (
            'OFFER_FOLLOWUP',
            'Offer follow-up',
            'Offer details follow-up for {job_title} at {company_name}',
            'Hello {candidate_name}, following up on the offer shared for {job_title} at {company_name}. Please review the offer details in your portal and reach out here with any questions.'
        )
)
INSERT INTO "message_templates" (
    "id",
    "company_id",
    "category",
    "name",
    "subject",
    "body",
    "is_starter",
    "created_by",
    "created_at",
    "updated_at"
)
SELECT
    gen_random_uuid(),
    co."company_id",
    s."category",
    s."name",
    s."subject",
    s."body",
    true,
    co."owner_id",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM company_owner co
CROSS JOIN starters s
ON CONFLICT ("company_id", "name") DO NOTHING;

UPDATE "companies" c
SET "message_templates_seeded_at" = CURRENT_TIMESTAMP
WHERE c."message_templates_seeded_at" IS NULL
  AND EXISTS (
      SELECT 1 FROM "users" u
      WHERE u."company_id" = c."id" AND u."role_code" IN ('ADMIN', 'HR')
  );
