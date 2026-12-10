import { Router } from "express";
import { ApiError } from "../lib/errors";
import { prisma } from "../lib/prisma";
import { rateLimit } from "../lib/ratelimit";
import { optionalAuth } from "../lib/session";
import { eventSchema } from "../lib/validation";

// Product funnel steps (admin dashboard). Anonymous on purpose: the expo page logs steps
// before any account exists; a session cookie, when present, ties the step to the user.
export const eventsRouter = Router();

eventsRouter.post("/", optionalAuth, async (req, res, next) => {
  try {
    const input = eventSchema.parse(req.body);
    // a busy booth stays well under the global cap; one tab can't flood the table
    if (!rateLimit(`events:${input.visitorId}`, 60, 60_000) || !rateLimit("events:all", 3000, 60_000)) {
      throw new ApiError(429, "RATE_LIMITED", "too many events");
    }
    await prisma.funnelEvent.create({
      data: { visitorId: input.visitorId, userId: req.user?.id ?? null, name: input.name, data: input.data },
    });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
