import { beforeEach, describe, expect, it } from "vitest";
import { fakeLandmarks, newAgent, prisma, resetDb } from "./helpers";

beforeEach(resetDb);

const device = {
  ua: "Mozilla/5.0 (Linux; Android 14) Chrome/131 Mobile",
  lang: "fa-IR",
  tz: "Asia/Tehran",
  platform: "Android",
  screenW: 412,
  screenH: 915,
  dpr: 2.625,
  cores: 8,
  memoryGb: 4,
  touchPoints: 5,
  gpu: "Adreno (TM) 642L",
};

describe("expo guests (POST /auth/guest)", () => {
  it("signs a guest in with no credentials and stores its device info", async () => {
    const agent = newAgent();
    const res = await agent.post("/api/v1/auth/guest").send({ source: "expo", device });
    expect(res.status).toBe(201);
    expect(res.body.user.guest).toBe(true);

    const me = await agent.get("/api/v1/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.guest).toBe(true);
    expect(me.body.quota).toMatchObject({ usedSeconds: 0, limitSeconds: 120 * 3600, periodEnd: null });

    const row = await prisma.user.findUniqueOrThrow({ where: { id: res.body.user.id } });
    expect(row.source).toBe("expo");
    expect(row.deviceInfo).toEqual(device);
    expect(row.fingerprint).toMatch(/^[0-9a-f]{64}$/);
  });

  it("gives the same device the same fingerprint and each visit its own account", async () => {
    const a = await newAgent().post("/api/v1/auth/guest").send({ device });
    const b = await newAgent().post("/api/v1/auth/guest").send({ device });
    expect(a.body.user.id).not.toBe(b.body.user.id);
    const rows = await prisma.user.findMany({ where: { guest: true } });
    expect(rows).toHaveLength(2);
    expect(rows[0].fingerprint).toBe(rows[1].fingerprint);
    expect(rows[0].source).toBe("expo"); // default
  });

  it("rejects unknown fields and out-of-range values", async () => {
    const extra = await newAgent().post("/api/v1/auth/guest").send({ device: { ...device, photo: "data:" } });
    expect(extra.status).toBe(400);
    const bad = await newAgent().post("/api/v1/auth/guest").send({ device: { ...device, screenW: -1 } });
    expect(bad.status).toBe(400);
    const src = await newAgent().post("/api/v1/auth/guest").send({ source: "Expo 2026!", device });
    expect(src.status).toBe(400);
    expect(await prisma.user.count()).toBe(0);
  });

  it("can never be logged into with a password", async () => {
    const res = await newAgent().post("/api/v1/auth/guest").send({ device });
    for (const password of ["!", "", "password123"]) {
      const login = await newAgent()
        .post("/api/v1/auth/login")
        .send({ emailOrUsername: res.body.user.username, password: password || "x" });
      expect(login.status).toBe(401);
    }
  });

  it("monitors like any account and counts a lifetime allowance, not a monthly one", async () => {
    const agent = newAgent();
    const res = await agent.post("/api/v1/auth/guest").send({ device });
    const userId = res.body.user.id as string;
    const baseline = await agent.post("/api/v1/baselines").send({ landmarks: fakeLandmarks(), torsoScale: 0.3 });
    expect(baseline.status).toBe(201);
    const baselineId = baseline.body.baseline.id as string;
    const session = await agent.post("/api/v1/sessions").send({ baselineId });
    expect(session.status).toBe(201);

    // pretend the guest signed up months ago and used 119h since: all of it counts
    const longAgo = new Date(Date.now() - 90 * 24 * 3600 * 1000);
    await prisma.user.update({ where: { id: userId }, data: { createdAt: longAgo } });
    await prisma.monitoringSession.create({
      data: { userId, baselineId, startedAt: new Date(longAgo.getTime() + 1000), durationSec: 119 * 3600, status: "COMPLETED" },
    });
    const quota = await agent.get("/api/v1/quota");
    expect(quota.body.usedSeconds).toBe(119 * 3600);
    expect(quota.body.exhausted).toBe(false);

    await prisma.monitoringSession.create({
      data: { userId, baselineId, startedAt: new Date(), durationSec: 3600, status: "COMPLETED" },
    });
    const blocked = await agent.post("/api/v1/sessions").send({ baselineId });
    expect(blocked.status).toBe(402);
    expect(blocked.body.error.code).toBe("QUOTA_EXHAUSTED");
  });

  it("caps sign-ups per address", async () => {
    for (let i = 0; i < 30; i++) {
      expect((await newAgent().post("/api/v1/auth/guest").send({ device })).status).toBe(201);
    }
    const res = await newAgent().post("/api/v1/auth/guest").send({ device });
    expect(res.status).toBe(429);
  });
});
