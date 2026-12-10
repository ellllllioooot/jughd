import { describe, expect, it } from "vitest";
import { DIAG_WINDOW_MS, DiagWindow, type DiagFrame } from "../src/engine/diag";

const frame = (now: number, withFace: boolean): DiagFrame => ({
  now,
  tickMs: 30,
  poseMs: now % 200 === 0 ? 50 : null,
  faceMs: 20,
  person: true,
  face: withFace ? { pitch: 10, yaw: 0, distanceCm: 55, blink: 0.1, jaw: 0, gaze: 0 } : null,
  signals: withFace ? { NECK: 0.2, SHOULDER: 0, SLOUCH: 0.1, LEAN: 0 } : null,
  state: "ok",
});

describe("diagnostics window (spec 002 §3)", () => {
  it("emits one summary per window with rates, timings and face readings", () => {
    const w = new DiagWindow();
    const rows = [];
    for (let t = 0; t <= DIAG_WINDOW_MS; t += 50) {
      const row = w.push(frame(t, t < DIAG_WINDOW_MS / 2));
      if (row) rows.push(row);
    }
    expect(rows).toHaveLength(1);
    const [row] = rows;
    expect(row.frames).toBe(101);
    expect(row.fps).toBeCloseTo(20.2, 1);
    expect(row.faceMean).toBe(20);
    expect(row.poseMean).toBe(50); // frames without pose are not averaged in
    expect(row.faceFrac).toBeCloseTo(0.5, 1);
    expect(row.blinkMax).toBe(0.1);
    expect(row.distanceCm).toBe(55);
    expect(row.NECK).toBe(0.2);
  });

  it("a window without a face has null readings, not zeros", () => {
    const w = new DiagWindow();
    let row = null;
    for (let t = 0; !row; t += 100) row = w.push(frame(t, false));
    expect(row.faceFrac).toBe(0);
    expect(row.blinkMean).toBeNull();
    expect(row.distanceCm).toBeNull();
    expect(row.NECK).toBeNull();
  });
});
