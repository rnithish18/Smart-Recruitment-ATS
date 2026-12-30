-- Additive migration for C3: per-user accessibility preferences
ALTER TABLE "users" ADD COLUMN "text_scale" VARCHAR(16) NOT NULL DEFAULT 'standard';
ALTER TABLE "users" ADD COLUMN "reduced_motion" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN "high_contrast" BOOLEAN NOT NULL DEFAULT false;
