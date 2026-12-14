-- Additive migration for Part 4 (AI assistant message labelling metadata)
ALTER TABLE "assistant_messages"
  ADD COLUMN "is_ai_generated" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "ai_disclaimer" VARCHAR(120);
