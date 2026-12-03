ALTER TABLE "ChatSession"
  ADD COLUMN IF NOT EXISTS "guestName" TEXT,
  ADD COLUMN IF NOT EXISTS "guestEmail" TEXT,
  ADD COLUMN IF NOT EXISTS "guestPhone" TEXT;

ALTER TABLE "ChatSession" ADD COLUMN IF NOT EXISTS "lastClientMessageAt" TIMESTAMP(3);
ALTER TABLE "ChatSession" ADD COLUMN IF NOT EXISTS "lastAdminReadAt" TIMESTAMP(3);
ALTER TABLE "ChatSession" ADD COLUMN IF NOT EXISTS "assignedAdminId" TEXT;
ALTER TABLE "ChatSession" ADD COLUMN IF NOT EXISTS "assignedAdminName" TEXT;
UPDATE "ChatSession" AS session
SET "lastClientMessageAt" = COALESCE(
  (SELECT MAX(message."timestamp") FROM "ChatMessage" AS message WHERE message."sessionId" = session."id" AND message."sender" = 'user'),
  session."createdAt"
)
WHERE session."lastClientMessageAt" IS NULL;
CREATE INDEX IF NOT EXISTS "ChatSession_status_lastClientMessageAt_idx" ON "ChatSession"("status", "lastClientMessageAt");

CREATE TABLE IF NOT EXISTS "GuestChatAccessToken" (
  "id" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GuestChatAccessToken_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "GuestChatAccessToken_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ChatSession"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "GuestChatAccessToken_tokenHash_key" ON "GuestChatAccessToken"("tokenHash");
CREATE INDEX IF NOT EXISTS "GuestChatAccessToken_sessionId_expiresAt_idx" ON "GuestChatAccessToken"("sessionId", "expiresAt");

CREATE TABLE IF NOT EXISTS "ChatAttachment" (
  "id" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "messageId" TEXT,
  "storedName" TEXT NOT NULL,
  "originalName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChatAttachment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ChatAttachment_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ChatSession"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ChatAttachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "ChatAttachment_storedName_key" ON "ChatAttachment"("storedName");
CREATE INDEX IF NOT EXISTS "ChatAttachment_sessionId_createdAt_idx" ON "ChatAttachment"("sessionId", "createdAt");
CREATE INDEX IF NOT EXISTS "ChatAttachment_messageId_idx" ON "ChatAttachment"("messageId");
