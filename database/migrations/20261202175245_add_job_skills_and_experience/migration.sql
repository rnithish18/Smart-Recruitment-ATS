-- AlterTable
ALTER TABLE "jobs" ADD COLUMN     "min_experience_years" INTEGER,
ADD COLUMN     "skills" TEXT[] DEFAULT ARRAY[]::TEXT[];
