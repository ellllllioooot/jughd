import { describe, expect, it } from "vitest";
import { MinuteRecorder } from "../src/engine/minutes";
import { THRESHOLDS } from "../src/engine/thresholds";

const ok = { NECK: 0, SHOULDER: 0, SLOUCH: 0, LEAN: 0 };
const neck = { NECK: THRESHOLDS.NECK.thetaHigh, SHOULDER: 0, SLOUCH: 0, LEAN: 0 };
const face = (distanceCm: number, pitch: number) => ({ distanceCm, pitch, yaw: 0, blink: 0, jaw: 0, gaze: 0 });
const counts = (blinks: number, incompleteBlinks: number, breaks = 0) => ({ blinks, incompleteBlinks, breaks, yawns: 0, closures: 0 });

describe("per-minute records (spec 002 §2.3)", () => {
  it("splits posture and face time by minute and counts blinks per minute", () => {
    const r = new MinuteRecorder(0, Date.UTC(2026, 11, 4, 9, 0));
    const out = [];
    // minute 0: 30 s good then 30 s NECK, face throughout; 50 ms frames
    for (let t = 0; t < 60_000; t += 50) {
      const rec = r.push(t, t < 30_000 ? ok : neck, face(t < 30_000 ? 50 : 60, 5), counts(Math.floor(t / 6000), 0));
      if (rec) out.push(rec);
    }
    // minute 1 starts: 10 cumulative blinks so far, 2 incomplete
    out.push(r.push(60_000, ok, face(55, 4), counts(10, 2)));
    expect(out).toHaveLength(1);
    const m = out[0]!;
    expect(m.minute).toBe(0);
    expect(m.startedAt).toBe("2026-12-04T09:00:00.000Z");
    expect(m.monitoredSec).toBe(60);
    expect(m.goodSec).toBe(30);
    expect(m.neckSec).toBe(30);
    expect(m.slouchSec).toBe(0);
    expect(m.faceSec).toBe(60);
    expect(m.blinks).toBe(10);
    expect(m.incompleteBlinks).toBe(2);
    expect(m.medianDistanceCm).toBe(55);
    expect(m.medianPitch).toBe(5);
    expect(m.eyeBreaks).toBe(0);

    // session ends 20 s into minute 1; blinks are counted from the boundary
    for (let t = 60_050; t <= 80_000; t += 50) r.push(t, null, face(55, 4), counts(13, 2));
    const last = r.flush(counts(13, 3, 1))!;
    expect(last.minute).toBe(1);
    expect(last.monitoredSec).toBe(0); // person not calibrated/in view: face time only
    expect(last.faceSec).toBe(20);
    expect(last.blinks).toBe(3);
    expect(last.incompleteBlinks).toBe(1);
    expect(last.eyeBreaks).toBe(1);
  });

  it("reports no blink count when the face ran too slowly to see blinks", () => {
    const r = new MinuteRecorder(0, 0);
    for (let t = 0; t < 60_000; t += 200) r.push(t, ok, face(55, 4), counts(Math.floor(t / 10_000), 0)); // 5 fps
    const m = r.push(60_000, ok, face(55, 4), counts(6, 0))!;
    expect(m.faceSec).toBe(60);
    expect(m.blinks).toBeNull();
    expect(m.incompleteBlinks).toBeNull();
  });

  it("skips empty minutes and caps a stalled tab's gap", () => {
    const r = new MinuteRecorder(0, 0);
    expect(r.push(0, null, null, counts(0, 0))).toBeNull();
    expect(r.push(61_000, null, null, counts(0, 0))).toBeNull(); // minute 0 had nobody: no record
    r.push(150_000, ok, null, counts(0, 0)); // a 89 s gap counts as at most 1 s
    expect(r.flush(counts(0, 0))!.monitoredSec).toBe(1);
  });
});
