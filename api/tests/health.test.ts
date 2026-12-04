import { beforeEach, describe, expect, it } from "vitest";
import type { Agent } from "supertest";
import { fakeLandmarks, newAgent, prisma, registerUser, resetDb } from "./helpers";
import { healthSummary } from "../src/services/aggregate-service";

beforeEach(resetDb);

async function startSession(agent: Agent) {
  const b = await agent.post("/api/v1/baselines").send({ landmarks: fakeLandmarks(), torsoScale: 0.3 });
  const s = await agent.post("/api/v1/sessions").send({ baselineId: b.body.baseline.id });
  return (await prisma.monitoringSession.findUniqueOrThrow({ where: { id: s.body.session.id } })) as {
    id: string;
    userId: string;
  };
}

const row = (s: { id: string; userId: string }, minute: number, startedAt: string, goodSec: number, extra = {}) => ({
  sessionId: s.id,
  userId: s.userId,
  minute,
  startedAt: new Date(startedAt),
  monitoredSec: 60,
  goodSec,
  neckSec: 60 - goodSec,
  shoulderSec: 0,
  slouchSec: 0,
  faceSec: 60,
  blinks: 10,
  incompleteBlinks: 2,
  medianDistanceCm: 50,
  medianPitch: 5,
  ...extra,
});

describe("health dashboard (spec 002 §2.5)", () => {
  it("buckets minutes by local hour, weekday and day, and compares weeks", async () => {
    const agent = newAgent();
    await registerUser(agent);
    const a = await startSession(agent);
    const b = await startSession(agent);
    await prisma.sessionMinute.createMany({
      data: [
        // Tue 2026-12-01 09:00–09:02 in Tehran (UTC+3:30); slouches first in minute 2
        row(a, 0, "2026-12-01T05:30:00Z", 60),
        row(a, 1, "2026-12-01T05:31:00Z", 50),
        row(a, 2, "2026-12-01T05:32:00Z", 20),
        // Fri 20:45 UTC is already Sat 00:15 in Tehran; blinks unseen (slow face), one break
        row(b, 0, "2026-11-20T20:45:00Z", 25, { blinks: null, incompleteBlinks: null, eyeBreaks: 1 }),
      ],
    });

    const h = await healthSummary(a.userId, "Asia/Tehran", new Date("2026-12-04T12:00:00Z"));
    expect(h.byHour.map((x) => [x.hour, x.monitoredSec, x.goodShare])).toEqual([
      [0, 60, 25 / 60],
      [9, 180, 130 / 180],
    ]);
    expect(h.byWeekday.map((x) => x.weekday)).toEqual([2, 6]);
    expect(h.days.map((d) => d.date)).toEqual(["2026-11-21", "2026-12-01"]);
    expect(h.firstSlouch).toEqual({ medianMin: 1, sessions: 2, withSlouch: 2 });
    expect(h.week.current).toMatchObject({ monitoredSec: 180, blinkRate: 10, distanceCm: 50, eyeBreaks: 0 });
    expect(h.week.previous).toMatchObject({ monitoredSec: 60, blinkRate: null, eyeBreaks: 1 });
  });

  it("validates the time zone and only shows the caller's minutes", async () => {
    const owner = newAgent();
    await registerUser(owner);
    const s = await startSession(owner);
    await prisma.sessionMinute.create({ data: row(s, 0, new Date().toISOString(), 60) });
    expect((await owner.get("/api/v1/dashboard/health?tz=Not/AZone")).status).toBe(400);
    const mine = await owner.get("/api/v1/dashboard/health?tz=Asia/Tehran");
    expect(mine.status).toBe(200);
    expect(mine.body.week.current.monitoredSec).toBe(60);

    const other = newAgent();
    await registerUser(other);
    const theirs = await other.get("/api/v1/dashboard/health");
    expect(theirs.body.week.current.monitoredSec).toBe(0);
    expect(theirs.body.byHour).toEqual([]);
  });
});
