import { beforeEach, describe, expect, it } from "vitest";
import type { Agent } from "supertest";
import { fakeLandmarks, newAgent, prisma, registerUser, resetDb } from "./helpers";

beforeEach(resetDb);

async function startSession(agent: Agent) {
  const b = await agent
    .post("/api/v1/baselines")
    .send({ landmarks: fakeLandmarks(), torsoScale: 0.3, face: { pitch: 4.5, distanceCm: 55 } });
  expect(b.status).toBe(201);
  const s = await agent.post("/api/v1/sessions").send({ baselineId: b.body.baseline.id });
  expect(s.status).toBe(201);
  return s.body.session.id as string;
}

const minute = (i: number) => ({
  minute: i,
  startedAt: new Date().toISOString(),
  monitoredSec: 58,
  goodSec: 40,
  neckSec: 12,
  shoulderSec: 0,
  slouchSec: 6,
  faceSec: 57,
  blinks: 11,
  incompleteBlinks: 3,
  medianDistanceCm: 52.4,
  medianPitch: 7.1,
  eyeBreaks: 0,
  yawns: 0,
  eyeClosures: 1,
});

describe("session minutes (spec 002 §2.1–2.2)", () => {
  it("stores minutes once: outbox replays are no-ops", async () => {
    const agent = newAgent();
    await registerUser(agent);
    const id = await startSession(agent);
    const first = await agent.post(`/api/v1/sessions/${id}/minutes`).send({ minutes: [minute(0), minute(1)] });
    expect(first.status).toBe(200);
    expect(first.body.stored).toBe(2);
    const replay = await agent.post(`/api/v1/sessions/${id}/minutes`).send({ minutes: [minute(1), minute(2)] });
    expect(replay.body.stored).toBe(1);
    expect(await prisma.sessionMinute.count({ where: { sessionId: id } })).toBe(3);
  });

  it("lists each session with the sums of its minutes (spec 003 §4)", async () => {
    const agent = newAgent();
    await registerUser(agent);
    const id = await startSession(agent);
    await agent.post(`/api/v1/sessions/${id}/minutes`).send({ minutes: [minute(0), { ...minute(1), leanSec: 5, eyeBreaks: 1 }] });
    const empty = await startSession(agent);
    const res = await agent.get("/api/v1/sessions");
    const byId = Object.fromEntries(res.body.items.map((s: { id: string; totals: unknown }) => [s.id, s.totals]));
    expect(byId[id]).toEqual({ monitoredSec: 116, neckSec: 24, shoulderSec: 0, slouchSec: 12, leanSec: 5, eyeBreaks: 1 });
    expect(byId[empty]).toBeNull();
  });

  it("rejects another user's session, extra keys and inconsistent numbers", async () => {
    const owner = newAgent();
    await registerUser(owner);
    const id = await startSession(owner);
    const other = newAgent();
    await registerUser(other);
    expect((await other.post(`/api/v1/sessions/${id}/minutes`).send({ minutes: [minute(0)] })).status).toBe(404);
    const extra = { ...minute(0), frame: "data:image/png;base64,AAAA" };
    expect((await owner.post(`/api/v1/sessions/${id}/minutes`).send({ minutes: [extra] })).status).toBe(400);
    const tooGood = { ...minute(0), goodSec: 59 };
    expect((await owner.post(`/api/v1/sessions/${id}/minutes`).send({ minutes: [tooGood] })).status).toBe(400);
    const old = { ...minute(0), startedAt: "2020-01-01T00:00:00.000Z" };
    expect((await owner.post(`/api/v1/sessions/${id}/minutes`).send({ minutes: [old] })).status).toBe(400);
    const halfNull = { ...minute(0), blinks: null };
    expect((await owner.post(`/api/v1/sessions/${id}/minutes`).send({ minutes: [halfNull] })).status).toBe(400);
    // too few face frames to count blinks: both counts are null, the minute is still stored
    const slow = { ...minute(0), blinks: null, incompleteBlinks: null };
    expect((await owner.post(`/api/v1/sessions/${id}/minutes`).send({ minutes: [slow] })).status).toBe(200);
  });

  it("keeps the face part of the baseline (spec 002 §2.4)", async () => {
    const agent = newAgent();
    await registerUser(agent);
    await startSession(agent);
    const res = await agent.get("/api/v1/baselines/current");
    expect(res.body.baseline.face).toEqual({ pitch: 4.5, distanceCm: 55 });
    await agent.post("/api/v1/baselines").send({ landmarks: fakeLandmarks(), torsoScale: 0.3 });
    expect((await agent.get("/api/v1/baselines/current")).body.baseline.face).toBeNull();
  });
});
