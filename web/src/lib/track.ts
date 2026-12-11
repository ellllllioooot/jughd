// Product funnel steps for the admin dashboard (api: POST /events). Best effort: a lost step
// only costs a number on the dashboard, so nothing here ever throws or waits.
import type { DiagRow } from "../engine/diag";
import { apiPath } from "./api";

type Data = Record<string, number | string | boolean | null>;

const KEY = "jughd.visitor";
let memoryId: string | null = null;

/** A random id per browser: links the steps before sign-up to the guest account after it. */
function visitorId(): string {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    // storage blocked (private mode): one id for this page load
    return (memoryId ??= crypto.randomUUID());
  }
}

export function track(name: string, data?: Data) {
  try {
    void fetch(apiPath("/events"), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visitorId: visitorId(), name, data }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // no fetch or no crypto: skip the step
  }
}

const PERF_WINDOWS = 6; // 6 × 5 s engine windows: the device's speed once the model is warm

function median(xs: number[]): number | null {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : null;
}

/**
 * An engine diagnostics sink for every user: one step when the model loads, one with the
 * device's speed after the first 30 s. Admins also send the full rows (lib/diag.ts).
 */
export function perfTracker(): (row: DiagRow) => void {
  const windows: DiagRow[] = [];
  return (row) => {
    if (row.kind === "stage") {
      track("engine_stage", { task: row.task, stage: row.stage, ms: row.ms });
    } else if (row.kind === "start") {
      track("engine_ready", {
        model: row.model ?? null,
        renderer: typeof row.renderer === "string" ? row.renderer.slice(0, 64) : null,
        poseDelegate: row.poseDelegate ?? null,
        faceDelegate: row.faceDelegate ?? null,
        loadMs: row.loadMs ?? null,
        camW: row.camWidth ?? null,
        camH: row.camHeight ?? null,
        camFps: row.camFps ?? null,
      });
    } else if (row.kind === "window" && windows.length < PERF_WINDOWS) {
      windows.push(row);
      if (windows.length < PERF_WINDOWS) return;
      const m = (k: string) => median(windows.map((w) => w[k]).filter((v): v is number => typeof v === "number"));
      track("engine_perf", { fps: m("fps"), tickP95: m("tickP95"), poseMs: m("poseMean"), faceMs: m("faceMean"), personFrac: m("personFrac") });
    }
  };
}
