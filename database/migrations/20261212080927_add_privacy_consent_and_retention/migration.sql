-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "data_retention_days" INTEGER;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "privacy_accepted_at" TIMESTAMPTZ(6),
ADD COLUMN     "privacy_notice_version" VARCHAR(32);
