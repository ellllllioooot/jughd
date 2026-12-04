import { Router } from "express";
import { requireAuth } from "../lib/session";
import { dashboardSummary, healthSummary } from "../services/aggregate-service";
import { timeZoneSchema } from "../lib/validation";

export const dashboardRouter = Router();

dashboardRouter.get("/summary", requireAuth, async (req, res, next) => {
  try {
    res.json(await dashboardSummary(req.user!.id));
  } catch (err) {
    next(err);
  }
});

dashboardRouter.get("/health", requireAuth, async (req, res, next) => {
  try {
    res.json(await healthSummary(req.user!.id, timeZoneSchema.default("UTC").parse(req.query.tz)));
  } catch (err) {
    next(err);
  }
});
