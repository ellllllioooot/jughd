import { appendFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { Router } from "express";
import { config } from "../lib/config";
import { ApiError } from "../lib/errors";
import { requireAuth } from "../lib/session";
import { diagSchema } from "../lib/validation";

// Admin diagnostics (spec 002 §3): engine timings and detector readings, one JSON line per
// row in DIAG_DIR/<YYYY-MM-DD>.jsonl, for tuning detection on real devices.
export const diagRouter = Router();

diagRouter.post("/", requireAuth, async (req, res, next) => {
  try {
    if (!config.adminUsernames.includes(req.user!.username)) {
      throw new ApiError(403, "FORBIDDEN", "admins only");
    }
    const { run, rows } = diagSchema.parse(req.body);
    if (config.diagDir) {
      const at = new Date().toISOString();
      const lines = rows.map((r) => JSON.stringify({ ...r, at, user: req.user!.username, run })).join("\n");
      await mkdir(config.diagDir, { recursive: true });
      await appendFile(join(config.diagDir, `${at.slice(0, 10)}.jsonl`), `${lines}\n`);
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
