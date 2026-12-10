import { Router } from "express";
import { requireAdmin, requireAuth } from "../lib/session";
import { adminOverviewQuery } from "../lib/validation";
import { adminOverview } from "../services/admin-service";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

adminRouter.get("/overview", async (req, res, next) => {
  try {
    const { days, source } = adminOverviewQuery.parse(req.query);
    res.json(await adminOverview(days, source ?? null));
  } catch (err) {
    next(err);
  }
});
