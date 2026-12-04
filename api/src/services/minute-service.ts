import type { z } from "zod";
import { prisma } from "../lib/prisma";
import { ApiError } from "../lib/errors";
import type { minuteInputSchema } from "../lib/validation";

export type MinuteInput = z.infer<typeof minuteInputSchema>;

/** Idempotent batch insert keyed on (sessionId, minute): outbox replays are no-ops (spec 002 §2.2). */
export async function addMinutes(userId: string, sessionId: string, minutes: MinuteInput[]) {
  const session = await prisma.monitoringSession.findFirst({ where: { id: sessionId, userId } });
  if (!session) throw new ApiError(404, "NOT_FOUND", "session not found");
  const now = Date.now();
  for (const m of minutes) {
    // server-validated client clock, as for alerts
    const t = new Date(m.startedAt).getTime();
    if (t < session.startedAt.getTime() - 60_000 || t > now + 60_000) {
      throw new ApiError(400, "VALIDATION_ERROR", "startedAt outside the session window");
    }
  }
  const { count } = await prisma.sessionMinute.createMany({
    data: minutes.map((m) => ({ ...m, startedAt: new Date(m.startedAt), sessionId, userId })),
    skipDuplicates: true,
  });
  return { stored: count };
}
