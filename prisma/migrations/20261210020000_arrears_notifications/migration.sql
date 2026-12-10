CREATE TABLE "ArrearsNotification" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "studentId" TEXT,
  "studentName" TEXT NOT NULL,
  "guardianPhone" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "channel" TEXT NOT NULL DEFAULT 'WHATSAPP',
  "sentAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ArrearsNotification_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "ArrearsNotification_studentId_sentAt_idx" ON "ArrearsNotification"("studentId", "sentAt");
CREATE INDEX "ArrearsNotification_sentAt_idx" ON "ArrearsNotification"("sentAt");
