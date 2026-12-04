import { describe, expect, it } from "vitest";
import { BlinkTracker, EyeMonitor, faceFromTransform, type FaceSample } from "../src/engine/face";
import { EYE } from "../src/engine/thresholds";

/** 4×4 head transform: pitched down `deg` (rotation about x), `cm` in front of the camera. */
function transform(deg: number, cm: number, rowMajor = false): number[] {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const rows = [
    [1, 0, 0, 0],
    [0, c, -s, 0],
    [0, s, c, -cm],
    [0, 0, 0, 1],
  ];
  return Array.from({ length: 16 }, (_, i) => (rowMajor ? rows[i >> 2][i & 3] : rows[i & 3][i >> 2]));
}

describe("head transform (spec 002 §1.2)", () => {
  it("facing the camera: zero angles, distance from the translation", () => {
    const f = faceFromTransform(transform(0, 60), 0.1);
    expect(f.pitch).toBeCloseTo(0, 5);
    expect(f.yaw).toBeCloseTo(0, 5);
    expect(f.distanceCm).toBeCloseTo(60, 5);
    expect(f.blink).toBe(0.1);
  });

  it("chin down is positive pitch, in either matrix layout", () => {
    expect(faceFromTransform(transform(20, 55), 0).pitch).toBeCloseTo(20, 5);
    expect(faceFromTransform(transform(-10, 55), 0).pitch).toBeCloseTo(-10, 5);
    const rowMajor = faceFromTransform(transform(20, 55, true), 0);
    expect(rowMajor.pitch).toBeCloseTo(20, 5);
    expect(rowMajor.distanceCm).toBeCloseTo(55, 5);
  });
});

/** Feed a blink-score trace at 20 fps; returns the next timestamp. */
function feed(tracker: BlinkTracker, scores: number[], t0 = 0): number {
  scores.forEach((s, i) => tracker.push(s, t0 + i * 50));
  return t0 + scores.length * 50;
}
const OPEN = Array<number>(20).fill(0.1); // 1 s of open eyes
const BLINK = [0.1, 0.5, 0.8, 0.5, 0.1]; // ~150 ms closure

describe("blink tracker (spec 002 §1.3)", () => {
  it("counts blinks and adapts to each person's open-eye level", () => {
    const tracker = new BlinkTracker();
    let t = feed(tracker, [...OPEN, ...BLINK, ...OPEN, ...BLINK, ...OPEN]);
    expect(tracker.blinks).toBe(2);
    // eyes that rest at a higher score (e.g. lowered gaze) still register blinks
    const raised = [...OPEN, ...BLINK, ...OPEN].map((x) => x + 0.25);
    t = feed(tracker, raised, t);
    expect(tracker.blinks).toBe(3);
  });

  it("a long closure (looking down, resting eyes) is not a blink", () => {
    const tracker = new BlinkTracker();
    feed(tracker, [...OPEN, ...Array<number>(20).fill(0.7), ...OPEN, ...BLINK, ...OPEN]);
    expect(tracker.longClosures).toBe(1);
    expect(tracker.blinks).toBe(1);
  });

  it("judges incomplete blinks against the person's own full blinks", () => {
    const tracker = new BlinkTracker();
    let t = feed(tracker, OPEN);
    for (let i = 0; i < 6; i++) t = feed(tracker, [...BLINK, ...OPEN], t);
    feed(tracker, [0.1, 0.4, 0.45, 0.4, 0.1, ...OPEN], t); // half closure
    expect(tracker.blinks).toBe(7);
    expect(tracker.classified).toBe(2); // the first five blinks build the reference
    expect(tracker.incomplete).toBe(1);
  });
});

const at = (distanceCm: number): FaceSample => ({ pitch: 0, yaw: 0, distanceCm, blink: 0.1, jaw: 0, gaze: 0 });

describe("eye monitor (spec 002 §1.6, §1.8)", () => {
  it("too-close nudge fires after the sustain window, then waits out the cooldown", () => {
    const m = new EyeMonitor();
    const fired: number[] = [];
    for (let t = 0; t <= 15 * 60_000; t += 100) if (m.push(at(40), t)) fired.push(t);
    expect(fired).toEqual([EYE.tooCloseSustainMs, EYE.tooCloseSustainMs + EYE.tooCloseCooldownMs]);
  });

  it("jitter around the line keeps the timer; moving back resets it", () => {
    const jitter = new EyeMonitor();
    let fired = false;
    for (let t = 0; t <= 40_000; t += 100) fired ||= jitter.push(at(t % 200 ? 49 : 51), t);
    expect(fired).toBe(true);

    const back = new EyeMonitor();
    fired = false;
    for (let t = 0; t <= 40_000; t += 100) fired ||= back.push(at(t > 20_000 && t < 21_000 ? 70 : 40), t);
    expect(fired).toBe(false);
  });

  it("session stats: time-weighted distance, time too close, blink rate", () => {
    const m = new EyeMonitor();
    expect(m.live(0)).toBeNull();
    for (let t = 0; t <= 120_000; t += 50) m.push(at(t < 60_000 ? 60 : 40), t);
    const s = m.stats();
    expect(s.meanDistanceCm).toBeCloseTo(50, 0);
    expect(s.tooCloseMs).toBeCloseTo(60_000, -3);
    expect(s.fps).toBeCloseTo(20, 0);
    expect(s.blinkRatePerMin).toBe(0);
    expect(m.live(120_000)?.blinksLastMin).toBe(0);
  });

  it("no blink rate when the camera is too slow to see blinks; gaps are not face time", () => {
    const m = new EyeMonitor();
    for (let t = 0; t <= 120_000; t += 200) m.push(at(60), t); // 5 fps
    expect(m.stats().blinkRatePerMin).toBeNull();

    const gap = new EyeMonitor();
    gap.push(at(60), 0);
    gap.push(at(60), 10_000); // background-throttled tab
    expect(gap.stats().faceMs).toBe(1000);
  });
});
