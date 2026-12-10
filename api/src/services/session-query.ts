import { prisma } from "../lib/prisma";
import { ApiError } from "../lib/errors";

/** Opaque cursor over (startedAt desc, id desc). */
export function encodeCursor(s: { startedAt: Date; id: string }): string {
  return Buffer.from(`${s.startedAt.toISOString()}|${s.id}`).toString("base64url");
}

export function decodeCursor(cursor: string): { startedAt: Date; id: string } {
  try {
    const [iso, id] = Buffer.from(cursor, "base64url").toString().split("|");
    const startedAt = new Date(iso);
    if (!id || isNaN(startedAt.getTime())) throw new Error("bad cursor");
    return { startedAt, id };
  } catch {
    throw new ApiError(400, "VALIDATION_ERROR", "invalid cursor");
  }
}

export async function listSessions(userId: string, cursor: string | undefined, limit: number) {
  const where: object = cursor
    ? (() => {
        const c = decodeCursor(cursor);
        return {
          userId,
          OR: [
            { startedAt: { lt: c.startedAt } },
            { startedAt: c.startedAt, id: { lt: c.id } },
          ],
        };
      })()
    : { userId };

  const rows = await prisma.monitoringSession.findMany({
    where,
    orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });
  const items = rows.slice(0, limit);
  const nextCursor = rows.length > limit ? encodeCursor(items[items.length - 1]) : null;
  // per-session sums of the minute rows, for the session-to-session comparison (spec 003 §4)
  const sums = await prisma.sessionMinute.groupBy({
    by: ["sessionId"],
    where: { sessionId: { in: items.map((s) => s.id) } },
    _sum: { monitoredSec: true, neckSec: true, shoulderSec: true, slouchSec: true, leanSec: true, eyeBreaks: true },
  });
  const totals = new Map(
    sums.map((g) => [
      g.sessionId,
      {
        monitoredSec: g._sum.monitoredSec ?? 0,
        neckSec: g._sum.neckSec ?? 0,
        shoulderSec: g._sum.shoulderSec ?? 0,
        slouchSec: g._sum.slouchSec ?? 0,
        leanSec: g._sum.leanSec ?? 0,
        eyeBreaks: g._sum.eyeBreaks ?? 0,
      },
    ])
  );
  return { items: items.map((s) => ({ ...s, totals: totals.get(s.id) ?? null })), nextCursor };
}

export async function getSessionWithAlerts(userId: string, id: string) {
  const session = await prisma.monitoringSession.findFirst({
    where: { id, userId },
    include: { alerts: { orderBy: { occurredAt: "asc" } } },
  });
  if (!session) throw new ApiError(404, "NOT_FOUND", "session not found");
  return session;
}
