-- AlterTable
ALTER TABLE "interview_feedback" ALTER COLUMN "rating" DROP NOT NULL,
ALTER COLUMN "recommendation" DROP NOT NULL,
ALTER COLUMN "notes" DROP NOT NULL;

-- CreateTable
CREATE TABLE "job_rubric_criteria" (
    "id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "description" VARCHAR(240) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "job_rubric_criteria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interview_scorecard_ratings" (
    "id" UUID NOT NULL,
    "feedback_id" UUID NOT NULL,
    "criterion_id" UUID,
    "criterion_name" VARCHAR(80) NOT NULL,
    "criterion_description" VARCHAR(240) NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "score" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "interview_scorecard_ratings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "job_rubric_criteria_job_id_idx" ON "job_rubric_criteria"("job_id");

-- CreateIndex
CREATE UNIQUE INDEX "job_rubric_criteria_job_id_sort_order_key" ON "job_rubric_criteria"("job_id", "sort_order");

-- CreateIndex
CREATE INDEX "interview_scorecard_ratings_feedback_id_idx" ON "interview_scorecard_ratings"("feedback_id");

-- AddForeignKey
ALTER TABLE "job_rubric_criteria" ADD CONSTRAINT "job_rubric_criteria_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_scorecard_ratings" ADD CONSTRAINT "interview_scorecard_ratings_feedback_id_fkey" FOREIGN KEY ("feedback_id") REFERENCES "interview_feedback"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_scorecard_ratings" ADD CONSTRAINT "interview_scorecard_ratings_criterion_id_fkey" FOREIGN KEY ("criterion_id") REFERENCES "job_rubric_criteria"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "job_rubric_criteria" ADD CONSTRAINT "job_rubric_criteria_sort_order_chk" CHECK ("sort_order" >= 0 AND "sort_order" < 6);
ALTER TABLE "interview_scorecard_ratings" ADD CONSTRAINT "interview_scorecard_ratings_score_chk" CHECK ("score" BETWEEN 1 AND 5);
