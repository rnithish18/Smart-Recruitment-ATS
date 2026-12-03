-- AlterTable
ALTER TABLE "candidate_profiles" ADD COLUMN     "github_url" VARCHAR(200),
ADD COLUMN     "hackerrank_url" VARCHAR(200),
ADD COLUMN     "kaggle_url" VARCHAR(200),
ADD COLUMN     "leetcode_url" VARCHAR(200),
ADD COLUMN     "linkedin_url" VARCHAR(200),
ADD COLUMN     "other_link_label" VARCHAR(60),
ADD COLUMN     "other_link_url" VARCHAR(200),
ADD COLUMN     "photo_key" VARCHAR(255),
ADD COLUMN     "portfolio_url" VARCHAR(200),
ADD COLUMN     "show_photo_to_recruiters" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "jobs" ADD COLUMN     "closing_at" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "saved_jobs" (
    "id" UUID NOT NULL,
    "candidate_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "saved_jobs_candidate_id_idx" ON "saved_jobs"("candidate_id");

-- CreateIndex
CREATE INDEX "saved_jobs_job_id_idx" ON "saved_jobs"("job_id");

-- CreateIndex
CREATE UNIQUE INDEX "saved_jobs_candidate_id_job_id_key" ON "saved_jobs"("candidate_id", "job_id");

-- AddForeignKey
ALTER TABLE "saved_jobs" ADD CONSTRAINT "saved_jobs_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_jobs" ADD CONSTRAINT "saved_jobs_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
