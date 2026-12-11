import { prisma } from "../lib/prisma";
import { ApiError } from "../lib/errors";

export interface AlertInput {
  clientKey: string;
  category: "NECK" | "SHOULDER" | "SLOUCH" | "LEAN";
  occurredAt: string;
  landmarksSnapshot: unknown;
}

/** Idempotent batch upsert keyed on unique clientKey — replays are no-ops. */
export async function addAlerts(userId: string, sessionId: string, alerts: AlertInput[]) {
  const session = await prisma.monitoringSession.findFirst({
    where: { id: sessionId, userId },
  });
  if (!session) throw new ApiError(404, "NOT_FOUND", "session not found");

  const now = Date.now();
  const ids: Record<string, string> = {};
  let stored = 0;
  for (const a of alerts) {
    const existing = await prisma.postureAlert.findUnique({ where: { clientKey: a.clientKey } });
    if (existing) {
      if (existing.userId !== userId) throw new ApiError(404, "NOT_FOUND", "alert not found");
      ids[a.clientKey] = existing.id;
      continue;
    }
    // server-validated client clock (data-model.md)
    const t = new Date(a.occurredAt).getTime();
    if (t < session.startedAt.getTime() - 60_000 || t > now + 60_000) {
      throw new ApiError(400, "VALIDATION_ERROR", "occurredAt outside the session window");
    }
    const created = await prisma.postureAlert.create({
      data: {
        clientKey: a.clientKey,
        sessionId,
        userId,
        category: a.category,
        occurredAt: new Date(a.occurredAt),
        landmarksSnapshot: a.landmarksSnapshot as object,
      },
    });
    ids[a.clientKey] = created.id;
    stored += 1;
  }
  return { stored, ids };
}

const CATEGORIES = ["NECK", "SHOULDER", "SLOUCH", "LEAN"] as const;

/** Personal sensitivity (spec 003 §3): a category you keep marking FALSE alerts later.
    Factors only raise thresholds, so they never go below the cited values. */
export async function sensitivity(userId: string, now = new Date()) {
  const since = new Date(now.getTime() - 30 * 86_400_000);
  const factors = {} as Record<(typeof CATEGORIES)[number], number>;
  for (const category of CATEGORIES) {
    const answered = await prisma.postureAlert.findMany({
      where: { userId, category, verdict: { not: "UNCONFIRMED" }, occurredAt: { gte: since } },
      orderBy: { occurredAt: "desc" },
      take: 20,
      select: { verdict: true },
    });
    const share = answered.length >= 5 ? answered.filter((a) => a.verdict === "FALSE").length / answered.length : 0;
    factors[category] = share > 0.75 ? 1.5 : share > 0.5 ? 1.25 : 1;
  }
  return factors;
}

/**
 * The user's answered alerts as training examples for the on-device model (constitution IV
 * phase 2): landmarks and labels only. Each snapshot comes with the calibration it was judged
 * against, trimmed to the head and shoulder landmarks (indices 0–12) the features use.
 */
export async function examples(userId: string, now = new Date()) {
  const rows = await prisma.postureAlert.findMany({
    where: { userId, verdict: { not: "UNCONFIRMED" }, occurredAt: { gte: new Date(now.getTime() - 90 * 86_400_000) } },
    orderBy: { occurredAt: "desc" },
    take: 120,
    select: {
      category: true,
      verdict: true,
      landmarksSnapshot: true,
      session: { select: { baselineId: true, baseline: { select: { landmarks: true } } } },
    },
  });
  const head = (lms: unknown) => (Array.isArray(lms) ? lms.slice(0, 13) : []);
  const baselines: Record<string, unknown[]> = {};
  for (const r of rows) baselines[r.session.baselineId] ??= head(r.session.baseline.landmarks);
  return {
    baselines,
    examples: rows.map((r) => ({
      category: r.category,
      real: r.verdict === "REAL",
      snapshot: head(r.landmarksSnapshot),
      baselineId: r.session.baselineId,
    })),
  };
}

/** Verdict is terminal: UNCONFIRMED → REAL|FALSE. */
export async function setVerdict(
  userId: string,
  alertId: string,
  verdict: "REAL" | "FALSE"
) {
  const alert = await prisma.postureAlert.findFirst({ where: { id: alertId, userId } });
  if (!alert) throw new ApiError(404, "NOT_FOUND", "alert not found");
  if (alert.verdict !== "UNCONFIRMED") {
    if (alert.verdict === verdict) return alert; // idempotent replay
    throw new ApiError(409, "ALREADY_VERIFIED", "verdict is already set");
  }
  return prisma.postureAlert.update({
    where: { id: alertId },
    data: { verdict, verdictAt: new Date() },
  });
}

export function publicAlert(a: {
  id: string;
  clientKey: string;
  category: string;
  occurredAt: Date;
  landmarksSnapshot: unknown;
  verdict: string;
  verdictAt: Date | null;
}) {
  return {
    id: a.id,
    clientKey: a.clientKey,
    category: a.category,
    occurredAt: a.occurredAt.toISOString(),
    landmarksSnapshot: a.landmarksSnapshot,
    verdict: a.verdict,
    verdictAt: a.verdictAt ? a.verdictAt.toISOString() : null,
  };
}
