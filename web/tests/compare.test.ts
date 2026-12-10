import { describe, expect, it } from "vitest";
import { compareSessions } from "../src/features/dashboard/compare";
import type { Session } from "../src/lib/api";

function session(score: number, alerts: number, neckSec: number, eyeBreaks = 0): Session {
  return {
    id: crypto.randomUUID(),
    baselineId: "b",
    startedAt: "2026-12-10T08:00:00.000Z",
    endedAt: "2026-12-10T09:00:00.000Z",
    durationSec: 3600,
    alertCount: alerts,
    postureScore: score,
    status: "COMPLETED",
    totals: { monitoredSec: 3600, neckSec, shoulderSec: 0, slouchSec: 0, leanSec: 0, eyeBreaks },
  };
}

describe("session comparison (spec 003 §4)", () => {
  it("judges each factor against the average of the previous sessions, with a noise band", () => {
    const now = session(90, 2, 180, 3); // neck 5% of the time
    const previous = [session(70, 6, 540, 3), session(80, 4, 360, 3)]; // avg score 75, 5 alerts/h, neck 12.5%
    const rows = Object.fromEntries(compareSessions(now, previous).map((r) => [r.key, r]));

    expect(rows.score).toMatchObject({ now: 90, prev: 70, avg: 75, trend: "better" });
    expect(rows.alerts).toMatchObject({ now: 2, avg: 5, trend: "better" }); // fewer is better
    expect(rows.NECK.trend).toBe("better");
    expect(rows.NECK.avg).toBeCloseTo(12.5);
    expect(rows.eye.trend).toBe("same");
    expect(rows.SHOULDER).toBeUndefined(); // never held, nothing to say
  });

  it("calls it worse when bad time grows, and has nothing to compare on a first session", () => {
    const rows = compareSessions(session(60, 9, 900), [session(80, 3, 300)]);
    expect(rows.find((r) => r.key === "NECK")?.trend).toBe("worse");
    expect(rows.find((r) => r.key === "score")?.trend).toBe("worse");
    expect(compareSessions(session(60, 9, 900), [])).toEqual([]);
  });

  it("skips factors an older session has no minute data for", () => {
    const old = { ...session(80, 3, 0), totals: null };
    const keys = compareSessions(session(90, 2, 180), [old]).map((r) => r.key);
    expect(keys).toEqual(["score", "alerts"]);
  });
});
