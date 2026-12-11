import { describe, expect, it } from "vitest";
import { computeSignals, type Landmark, type PostureSignals } from "../src/engine/geometry";
import { LearnedPosture, type Example } from "../src/engine/learned";
import { THRESHOLDS } from "../src/engine/thresholds";

function upright(): Landmark[] {
  const lms: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, score: 0.1 }));
  lms[0] = { x: 0.5, y: 0.3, z: 0, score: 0.9 };
  lms[7] = { x: 0.56, y: 0.3, z: 0, score: 0.9 };
  lms[8] = { x: 0.44, y: 0.3, z: 0, score: 0.9 };
  lms[11] = { x: 0.65, y: 0.6, z: 0, score: 0.9 };
  lms[12] = { x: 0.35, y: 0.6, z: 0, score: 0.9 };
  return lms;
}

/** Head (nose + ears) sunk toward the shoulders by dy: forward head, NECK. */
const forward = (dy: number) => upright().map((l, i) => ([0, 7, 8].includes(i) ? { ...l, y: l.y + dy } : l));
const example = (dy: number, real = true): Example => ({ category: "NECK", real, snapshot: forward(dy), baseline: upright() });
const confirmed = [0.04, 0.042, 0.045, 0.048, 0.05].map((dy) => example(dy));
const zero: PostureSignals = { NECK: 0, SHOULDER: 0, SLOUCH: 0, LEAN: 0 };
const HI = THRESHOLDS.NECK.thetaHigh;

describe("per-user learned posture (constitution IV phase 2)", () => {
  it("catches a milder version of a posture the user confirmed, which geometry alone lets pass", () => {
    const frame = forward(0.025);
    const geometry = computeSignals(frame, { landmarks: upright(), torsoScale: 0.3 });
    expect(geometry.NECK).toBeLessThan(HI);
    const model = new LearnedPosture(confirmed);
    expect(model.categories).toEqual(["NECK"]);
    expect(model.apply(geometry, frame, upright()).NECK).toBeGreaterThanOrEqual(HI);
  });

  it("never fires on the calibrated posture and never lowers a signal", () => {
    const model = new LearnedPosture(confirmed);
    expect(model.apply(zero, upright(), upright())).toEqual(zero);
    const high = { ...zero, NECK: HI * 3 };
    expect(model.apply(high, forward(0.045), upright()).NECK).toBe(HI * 3);
  });

  it("learns nothing from too few answers, or for a category the user often calls wrong", () => {
    expect(new LearnedPosture(confirmed.slice(0, 4)).categories).toEqual([]);
    const disputed = [...confirmed, example(0.03, false), example(0.035, false)];
    expect(new LearnedPosture(disputed).categories).toEqual([]);
  });

  it("a posture the user called fine wins over a confirmed one further away", () => {
    const model = new LearnedPosture([...confirmed, example(0.026, false)]);
    expect(model.apply(zero, forward(0.025), upright()).NECK).toBe(0);
  });

  it("skips malformed examples", () => {
    const broken = { ...example(0.04), snapshot: [] };
    expect(new LearnedPosture([...confirmed.slice(0, 4), broken]).categories).toEqual([]);
  });
});
