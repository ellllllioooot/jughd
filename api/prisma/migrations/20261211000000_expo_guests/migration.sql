-- expo guests: credential-less accounts with a lifetime allowance and device info
ALTER TABLE "User" ADD COLUMN "guest" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "source" VARCHAR(32);
ALTER TABLE "User" ADD COLUMN "fingerprint" VARCHAR(64);
ALTER TABLE "User" ADD COLUMN "deviceInfo" JSONB;

CREATE INDEX "User_fingerprint_idx" ON "User"("fingerprint");
