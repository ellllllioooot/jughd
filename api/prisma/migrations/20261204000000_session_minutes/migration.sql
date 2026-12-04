-- spec 002 §2.1 + §2.4 (+ §2.6–2.7 counts)
ALTER TABLE "Baseline" ADD COLUMN "facePitch" DOUBLE PRECISION,
ADD COLUMN "faceDistanceCm" DOUBLE PRECISION;

CREATE TABLE "SessionMinute" (
    "id" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "minute" INTEGER NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL,
    "monitoredSec" INTEGER NOT NULL,
    "goodSec" INTEGER NOT NULL,
    "neckSec" INTEGER NOT NULL,
    "shoulderSec" INTEGER NOT NULL,
    "slouchSec" INTEGER NOT NULL,
    "faceSec" INTEGER NOT NULL,
    "blinks" INTEGER,
    "incompleteBlinks" INTEGER,
    "medianDistanceCm" DOUBLE PRECISION,
    "medianPitch" DOUBLE PRECISION,
    "eyeBreaks" INTEGER NOT NULL DEFAULT 0,
    "yawns" INTEGER NOT NULL DEFAULT 0,
    "eyeClosures" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SessionMinute_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SessionMinute_userId_startedAt_idx" ON "SessionMinute"("userId", "startedAt");
CREATE UNIQUE INDEX "SessionMinute_sessionId_minute_key" ON "SessionMinute"("sessionId", "minute");

ALTER TABLE "SessionMinute" ADD CONSTRAINT "SessionMinute_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "MonitoringSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SessionMinute" ADD CONSTRAINT "SessionMinute_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
