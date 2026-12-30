-- Additive migration for C2: internal HR pipeline tags on applications
ALTER TABLE "applications" ADD COLUMN "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
