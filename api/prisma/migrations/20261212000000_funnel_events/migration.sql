-- product funnel events for the admin dashboard
CREATE TABLE "FunnelEvent" (
    "id" UUID NOT NULL,
    "visitorId" UUID NOT NULL,
    "userId" UUID,
    "name" VARCHAR(32) NOT NULL,
    "data" JSONB,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FunnelEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FunnelEvent_at_idx" ON "FunnelEvent"("at");
CREATE INDEX "FunnelEvent_userId_idx" ON "FunnelEvent"("userId");
CREATE INDEX "FunnelEvent_visitorId_idx" ON "FunnelEvent"("visitorId");
