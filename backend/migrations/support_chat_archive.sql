ALTER TABLE "ChatSession" ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "ChatSession_archivedAt_status_updatedAt_idx"
  ON "ChatSession"("archivedAt", "status", "updatedAt");
