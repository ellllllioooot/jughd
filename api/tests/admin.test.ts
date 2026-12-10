import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Agent } from "supertest";
import { config } from "../src/lib/config";
import { fakeLandmarks, newAgent, prisma, registerUser, resetDb } from "./helpers";

beforeEach(async () => {
  await resetDb();
  config.adminUsernames = ["the_admin"];
});
afterEach(() => {
  config.adminUsernames = [];
});

const phone = {
  ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
  lang: "fa-IR",
  tz: "Asia/Tehran",
  platform: "iPhone",
  screenW: 390,
  screenH: 844,
  dpr: 3,
  cores: null,
  memoryGb: null,
  touchPoints: 5,
  gpu: "Apple GPU",
};

const visitor = () => crypto.randomUUID();
const track = (agent: Agent, visitorId: string, name: string, data?: object) =>
  agent.post("/api/v1/events").send({ visitorId, name, data });

describe("funnel events (POST /events)", () => {
  it("stores anonymous steps, and ties them to the user once a session cookie exists", async () => {
    const agent = newAgent();
    const v = visitor();
    expect((await track(agent, v, "expo_open", { src: "expo" })).status).toBe(204);
    const guest = await agent.post("/api/v1/auth/guest").send({ device: phone });
    expect((await track(agent, v, "camera_error", { error: "NotAllowedError" })).status).toBe(204);

    const rows = await prisma.funnelEvent.findMany({ orderBy: { at: "asc" } });
    expect(rows.map((r) => [r.name, r.userId])).toEqual([
      ["expo_open", null],
      ["camera_error", guest.body.user.id],
    ]);
  });

  it("accepts only known step names and flat, small data", async () => {
    const agent = newAgent();
    const v = visitor();
    expect((await track(agent, v, "anything")).status).toBe(400);
    expect((await track(agent, v, "expo_open", { nested: { a: 1 } })).status).toBe(400);
    expect((await track(agent, v, "expo_open", { long: "x".repeat(65) })).status).toBe(400);
    expect((await agent.post("/api/v1/events").send({ visitorId: "not-a-uuid", name: "expo_open" })).status).toBe(400);
    expect(await prisma.funnelEvent.count()).toBe(0);
  });

  it("caps one visitor at 60 steps a minute", async () => {
    const agent = newAgent();
    const v = visitor();
    for (let i = 0; i < 60; i++) await track(agent, v, "intro_step", { step: 0 });
    expect((await track(agent, v, "intro_step", { step: 0 })).status).toBe(429);
    expect((await track(agent, visitor(), "intro_step", { step: 0 })).status).toBe(204);
  });
});

describe("admin overview (GET /admin/overview)", () => {
  it("is for admins only", async () => {
    expect((await newAgent().get("/api/v1/admin/overview")).status).toBe(401);
    const plain = newAgent();
    await registerUser(plain);
    expect((await plain.get("/api/v1/admin/overview")).status).toBe(403);
  });

  it("follows guests from the QR scan to real use and says where each one stopped", async () => {
    // a scan that never tapped start
    await track(newAgent(), visitor(), "expo_open", { src: "expo" });

    // guest 1: camera, model, a failed then a good calibration, 6 monitored minutes
    const a = newAgent();
    const va = visitor();
    await track(a, va, "expo_open", { src: "expo" });
    await track(a, va, "intro_step", { step: 0, src: "expo" });
    await track(a, va, "intro_step", { step: 1, src: "expo" });
    await track(a, va, "start_tap", { src: "expo" });
    await a.post("/api/v1/auth/guest").send({ device: phone });
    await track(a, va, "camera_ok");
    await track(a, va, "engine_ready", { model: "full", poseDelegate: "GPU", loadMs: 2400 });
    await track(a, va, "engine_perf", { fps: 17.5 });
    await track(a, va, "calibrate_fail");
    const b = await a.post("/api/v1/baselines").send({ landmarks: fakeLandmarks(), torsoScale: 0.3 });
    const s = await a.post("/api/v1/sessions").send({ baselineId: b.body.baseline.id });
    const minutes = Array.from({ length: 6 }, (_, i) => ({
      minute: i,
      startedAt: new Date().toISOString(),
      monitoredSec: 60,
      goodSec: 45,
      neckSec: 15,
      shoulderSec: 0,
      slouchSec: 0,
      faceSec: 60,
      blinks: null,
      incompleteBlinks: null,
      medianDistanceCm: null,
      medianPitch: null,
      eyeBreaks: 0,
      yawns: 0,
      eyeClosures: 0,
    }));
    expect((await a.post(`/api/v1/sessions/${s.body.session.id}/minutes`).send({ minutes })).status).toBe(200);
    const alert = await a.post(`/api/v1/sessions/${s.body.session.id}/alerts`).send({
      alerts: [
        {
          clientKey: crypto.randomUUID(),
          category: "NECK",
          occurredAt: new Date().toISOString(),
          landmarksSnapshot: fakeLandmarks(),
        },
      ],
    });
    expect(alert.status).toBe(200);

    // guest 2: said no to the camera, from another booth
    const c = newAgent();
    const vc = visitor();
    await c.post("/api/v1/auth/guest").send({ source: "booth-2", device: phone });
    await track(c, vc, "camera_error", { error: "NotAllowedError" });

    const admin = newAgent();
    await registerUser(admin, { username: "the_admin" });
    const res = await admin.get("/api/v1/admin/overview");
    expect(res.status).toBe(200);
    const o = res.body;

    expect(o.totals).toEqual({ guests: 2, registered: 1 });
    expect(o.visitors).toMatchObject({ opened: 2, tapped: 1 });
    expect(o.visitors.introSteps).toEqual([
      { step: 0, visitors: 1 },
      { step: 1, visitors: 1 },
    ]);
    expect(Object.fromEntries(o.funnel.map((f: { key: string; count: number }) => [f.key, f.count]))).toEqual({
      started: 2,
      camera: 1,
      engine: 1,
      calibrated: 1,
      session: 1,
      monitored5: 1,
      returned: 0,
    });
    expect(o.stuck).toEqual(
      expect.arrayContaining([
        { key: "used", count: 1 },
        { key: "camera_NotAllowedError", count: 1 },
      ])
    );
    expect(o.usage).toMatchObject({ monitoredSec: 360, sessions: 1, medianMinutes: 6 });
    expect(o.usage.share.neck).toBeCloseTo(0.25);
    expect(o.alerts).toEqual([{ category: "NECK", total: 1, real: 0, false: 0, perHour: 10 }]);
    expect(o.devices).toEqual([
      { device: "phone · iOS · Safari", guests: 2, calibrated: 1, session: 1, loadMs: 2400, gpu: 1, fps: 17.5 },
    ]);
    expect(o.minutes.find((m: { bucket: string }) => m.bucket === "5-15").count).toBe(1);
    expect(o.recent).toHaveLength(2);

    // filtered to one booth
    const booth = (await admin.get("/api/v1/admin/overview?source=booth-2")).body;
    expect(booth.funnel[0]).toEqual({ key: "started", count: 1 });
    expect(booth.visitors.opened).toBe(0);
    expect(booth.sources).toEqual(
      expect.arrayContaining([
        { source: "expo", guests: 1 },
        { source: "booth-2", guests: 1 },
      ])
    );
    // a booth with scans but no guests is still listed, so it can be picked
    await track(newAgent(), visitor(), "expo_open", { src: "booth-9" });
    const withScan = (await admin.get("/api/v1/admin/overview")).body;
    expect(withScan.sources).toContainEqual({ source: "booth-9", guests: 0 });
    expect((await admin.get("/api/v1/admin/overview?source=Bad Source")).status).toBe(400);
  });
});
