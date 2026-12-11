import { describe, expect, it } from "vitest";
import {
  buildBaseline,
  computeSignals,
  extractFeatures,
  isPersonDetected,
  medianSignals,
  neckTilt,
  MIN_CALIBRATION_FRAMES,
  type Landmark,
} from "../src/engine/geometry";
import { AlertManager, type AlertEvent } from "../src/engine/alert-manager";
import type { PostureSignals } from "../src/engine/geometry";
import { NECK_FLEXION_DEG, THRESHOLDS } from "../src/engine/thresholds";
import type { FaceSample } from "../src/engine/face";

/** Synthetic upright pose as a laptop webcam sees it: head + shoulders, hips out of frame. */
function upright(): Landmark[] {
  const lms: Landmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    score: 0.1, // out of frame
  }));
  lms[0] = { x: 0.5, y: 0.3, z: 0, score: 0.9 }; // nose
  lms[7] = { x: 0.56, y: 0.3, z: 0, score: 0.9 }; // left ear
  lms[8] = { x: 0.44, y: 0.3, z: 0, score: 0.9 }; // right ear
  lms[11] = { x: 0.65, y: 0.6, z: 0, score: 0.9 }; // left shoulder
  lms[12] = { x: 0.35, y: 0.6, z: 0, score: 0.9 }; // right shoulder
  return lms;
}

function move(lms: Landmark[], idx: number[], dx: number, dy: number): Landmark[] {
  return lms.map((l, i) => (idx.includes(i) ? { ...l, x: l.x + dx, y: l.y + dy } : l));
}

/** Scale the whole pose about the frame centre (= moving toward/away from the camera). */
function scaled(lms: Landmark[], k: number): Landmark[] {
  return lms.map((l) => ({ ...l, x: 0.5 + (l.x - 0.5) * k, y: 0.5 + (l.y - 0.5) * k }));
}

const EARS = [7, 8];
const baseline = { landmarks: upright(), torsoScale: 0.3 };

/** Rigid trunk tipped sideways by `deg` about the hips, 1.35 shoulder widths below the shoulders. */
function tipped(deg: number): Landmark[] {
  const r = (deg * Math.PI) / 180;
  const px = 0.5;
  const py = 0.6 + 1.35 * 0.3;
  return upright().map((l) => ({
    ...l,
    x: px + (l.x - px) * Math.cos(r) - (l.y - py) * Math.sin(r),
    y: py + (l.x - px) * Math.sin(r) + (l.y - py) * Math.cos(r),
  }));
}

/**
 * Upper body reclined by `deg` about the hips, plus `slide` shoulder widths of sinking straight
 * down, seen by a camera 1.8 shoulder widths away (ears sit one shoulder width above the shoulders).
 */
function reclined(deg: number, slide = 0): Landmark[] {
  const w = 0.3;
  const r = (deg * Math.PI) / 180;
  const k = 1.8 / (1.8 + 1.35 * Math.sin(r));
  let lms = move(upright(), [11, 12], 0, (1.35 * (1 - Math.cos(r)) + slide) * w);
  lms = move(lms, [0, ...EARS], 0, (2.35 * (1 - Math.cos(r)) + slide) * w);
  return scaled(lms, k);
}

const alerting = (s: PostureSignals) =>
  (Object.keys(s) as (keyof PostureSignals)[]).filter((c) => s[c] >= THRESHOLDS[c].thetaHigh);

describe("frontal geometry (constitution IV phase 1)", () => {
  it("baseline against itself yields zero deviation", () => {
    const s = computeSignals(upright(), baseline);
    expect(s.NECK).toBeCloseTo(0, 5);
    expect(s.SHOULDER).toBeCloseTo(0, 5);
    expect(s.SLOUCH).toBeCloseTo(0, 5);
  });

  it("detects a person without hips in frame (laptop framing)", () => {
    expect(isPersonDetected(upright())).toBe(true);
    const noEar = upright().map((l, i) => (i === 7 ? { ...l, score: 0.2 } : l));
    expect(isPersonDetected(noEar)).toBe(false);
    expect(isPersonDetected([])).toBe(false);
  });

  it("forward head: ears sink toward the shoulders → NECK only", () => {
    const s = computeSignals(move(upright(), [0, ...EARS], 0, 0.04), baseline);
    expect(s.NECK).toBeGreaterThan(THRESHOLDS.NECK.thetaHigh);
    expect(s.SLOUCH).toBeLessThan(THRESHOLDS.SLOUCH.thetaLow);
  });

  it("head pitched down (looking at a phone) → NECK", () => {
    const s = computeSignals(move(upright(), [0], 0, 0.04), baseline);
    expect(s.NECK).toBeGreaterThan(THRESHOLDS.NECK.thetaHigh);
  });

  it("head tilted toward a shoulder → NECK; a raised shoulder or a side lean is not a tilt", () => {
    const r = (20 * Math.PI) / 180;
    const tilted = upright().map((l, i) =>
      [0, ...EARS].includes(i)
        ? { ...l, x: 0.5 + (l.x - 0.5) * Math.cos(r) - (l.y - 0.6) * Math.sin(r), y: 0.6 + (l.x - 0.5) * Math.sin(r) + (l.y - 0.6) * Math.cos(r) }
        : l
    );
    expect(computeSignals(tilted, baseline).NECK).toBeGreaterThan(THRESHOLDS.NECK.thetaHigh);
    const up = extractFeatures(upright());
    expect(neckTilt(extractFeatures(move(upright(), [11], 0, -0.04)), up)).toBe(0);
    expect(neckTilt(extractFeatures(tipped(12)), up)).toBeCloseTo(0, 5);
  });

  it("sitting taller than at calibration never alerts (one-sided signals)", () => {
    const s = computeSignals(move(upright(), [0, ...EARS], 0, -0.04), baseline);
    expect(s.NECK).toBe(0);
    expect(s.SLOUCH).toBe(0);
  });

  it("leaning toward the screen → SLOUCH, not NECK", () => {
    const s = computeSignals(scaled(upright(), 1.2), baseline);
    expect(s.SLOUCH).toBeGreaterThan(THRESHOLDS.SLOUCH.thetaHigh);
    expect(s.NECK).toBeCloseTo(0, 5);
  });

  it("sinking down in the chair → SLOUCH", () => {
    const s = computeSignals(move(upright(), [0, ...EARS, 11, 12], 0, 0.05), baseline);
    expect(s.SLOUCH).toBeGreaterThan(THRESHOLDS.SLOUCH.thetaHigh);
  });

  it("one shoulder drops → SHOULDER", () => {
    const s = computeSignals(move(upright(), [11], 0, 0.04), baseline);
    expect(s.SHOULDER).toBeGreaterThan(THRESHOLDS.SHOULDER.thetaHigh);
  });

  it("shoulders round forward (narrower vs the head) → SHOULDER", () => {
    let lms = move(upright(), [11], -0.02, 0);
    lms = move(lms, [12], 0.02, 0);
    const s = computeSignals(lms, baseline);
    expect(s.SHOULDER).toBeGreaterThan(THRESHOLDS.SHOULDER.thetaHigh);
  });

  it("neck signal is distance-invariant", () => {
    const near = scaled(upright(), 1.5);
    const a = computeSignals(move(upright(), EARS, 0, 0.04), baseline);
    const b = computeSignals(move(near, EARS, 0, 0.06), { landmarks: near, torsoScale: 0.45 });
    expect(b.NECK).toBeCloseTo(a.NECK, 5);
  });

  it("whole upper body tipped sideways → LEAN only", () => {
    for (const deg of [12, -12]) {
      const s = computeSignals(tipped(deg), baseline);
      expect(alerting(s)).toEqual(["LEAN"]);
    }
    expect(computeSignals(tipped(6), baseline).LEAN).toBeLessThan(THRESHOLDS.LEAN.thetaLow);
  });

  it("one shoulder raised with the trunk upright → SHOULDER, not LEAN", () => {
    const s = computeSignals(move(upright(), [11], 0, -0.04), baseline);
    expect(alerting(s)).toEqual(["SHOULDER"]);
    expect(s.LEAN).toBe(0);
  });

  it("sliding the chair sideways is not a lean", () => {
    expect(alerting(computeSignals(move(upright(), [0, ...EARS, 11, 12], 0.08, 0), baseline))).toEqual([]);
  });

  it("shoulder tilt is signed: a tilt that changes side reads at full size", () => {
    const tiltedBase = { landmarks: move(upright(), [11], 0, 0.02), torsoScale: 0.3 };
    const s = computeSignals(move(upright(), [11], 0, -0.02), tiltedBase);
    expect(s.SHOULDER).toBeGreaterThan(THRESHOLDS.SHOULDER.thetaHigh);
  });

  it("reclining 20° against the backrest raises nothing", () => {
    expect(alerting(computeSignals(reclined(20), baseline))).toEqual([]);
    expect(computeSignals(reclined(20), baseline).SLOUCH).toBeLessThan(THRESHOLDS.SLOUCH.thetaLow);
  });

  it("sliding down in the chair while moving back → SLOUCH (experimental)", () => {
    const s = computeSignals(reclined(15, 0.3), baseline);
    expect(s.SLOUCH).toBeGreaterThan(THRESHOLDS.SLOUCH.thetaHigh);
    expect(s.NECK).toBeLessThan(THRESHOLDS.NECK.thetaLow);
  });

  it("rolling the chair back is not a posture change", () => {
    expect(alerting(computeSignals(scaled(upright(), 0.8), baseline))).toEqual([]);
  });

  it("corrects for the camera aspect ratio", () => {
    // the same 0.04 drop is a smaller tilt in a 16:9 frame (wider pixels per x unit)
    const lms = move(upright(), [11], 0, 0.04);
    const square = computeSignals(lms, baseline, 1).SHOULDER;
    const wide = computeSignals(lms, baseline, 16 / 9).SHOULDER;
    expect(wide).toBeLessThan(square);
  });

  it("extractFeatures stays finite on degenerate input", () => {
    const flat = upright().map((l) => ({ ...l, x: 0.5, y: 0.5 }));
    const f = extractFeatures(flat);
    for (const v of Object.values(f)) expect(Number.isFinite(v)).toBe(true);
  });
});

const face = (pitch: number, distanceCm: number): FaceSample => ({ pitch, yaw: 0, distanceCm, blink: 0, jaw: 0, gaze: 0 });
const withFace = { ...baseline, face: { pitch: 5, distanceCm: 60 } };

describe("face + shoulder fusion (spec 002 §1.4)", () => {
  it("head forward of the shoulders → NECK, without counting it as SHOULDER", () => {
    const s = computeSignals(upright(), withFace, 1, face(5, 52));
    expect(s.NECK).toBeGreaterThan(THRESHOLDS.NECK.thetaHigh);
    expect(s.SHOULDER).toBeCloseTo(0, 5);
    expect(s.SLOUCH).toBe(0);
    // same without a face: ears 15% wider apart, shoulders unchanged
    const ears = move(move(upright(), [7], 0.009, 0), [8], -0.009, 0);
    const p = computeSignals(ears, baseline);
    expect(p.NECK).toBeGreaterThan(THRESHOLDS.NECK.thetaHigh);
    expect(p.SHOULDER).toBeCloseTo(0, 5);
  });

  it("whole body leaning in (head and shoulders closer together) → SLOUCH, not NECK", () => {
    const s = computeSignals(scaled(upright(), 1.2), withFace, 1, face(5, 50));
    expect(s.SLOUCH).toBeGreaterThan(THRESHOLDS.SLOUCH.thetaHigh);
    expect(s.NECK).toBeCloseTo(0, 5);
  });

  it("rigid forward lean (head nears the camera faster than the shoulders) → SLOUCH, not NECK", () => {
    const k = 1.25;
    const s = computeSignals(scaled(upright(), k), withFace, 1, face(5, 60 / k ** 1.5));
    expect(alerting(s)).toEqual(["SLOUCH"]);
    // head pushed forward on top of the lean still reads as NECK
    expect(computeSignals(scaled(upright(), k), withFace, 1, face(5, 52 / k ** 1.5)).NECK).toBeGreaterThan(
      THRESHOLDS.NECK.thetaHigh
    );
  });

  it(`${NECK_FLEXION_DEG}° of extra head flexion reaches the NECK threshold`, () => {
    const neck = (pitch: number) => computeSignals(upright(), withFace, 1, face(pitch, 60)).NECK;
    expect(neck(5 + NECK_FLEXION_DEG)).toBeCloseTo(THRESHOLDS.NECK.thetaHigh, 5);
    expect(neck(5 + 8)).toBeLessThan(THRESHOLDS.NECK.thetaLow);
    expect(neck(5 - 20)).toBe(0); // looking up never alerts
  });

  it("rounded shoulders with the head in place → SHOULDER only", () => {
    const lms = move(move(upright(), [11], -0.02, 0), [12], 0.02, 0);
    const s = computeSignals(lms, withFace, 1, face(5, 60));
    expect(s.SHOULDER).toBeGreaterThan(THRESHOLDS.SHOULDER.thetaHigh);
    expect(s.NECK).toBeCloseTo(0, 5);
  });

  it("without a live face or a face baseline, falls back to pose-only geometry", () => {
    const lms = move(upright(), [0], 0, 0.04);
    const poseOnly = computeSignals(lms, baseline);
    expect(computeSignals(lms, withFace, 1, null)).toEqual(poseOnly);
    expect(computeSignals(lms, baseline, 1, face(40, 30))).toEqual(poseOnly);
  });

  it("calibration keeps the median face pitch and distance", () => {
    const frames = Array.from({ length: 20 }, upright);
    const faces = frames.map((_, i) => (i === 3 ? null : face(4 + (i % 3), 60 + (i % 2))));
    const b = buildBaseline(frames, 1, faces);
    expect(b?.face?.pitch).toBeCloseTo(5, 5);
    expect(b?.face?.distanceCm).toBeCloseTo(60, 5);
    expect(buildBaseline(frames)?.face).toBeUndefined();
  });

  it("rejects calibration when the head pitched during the window", () => {
    const frames = Array.from({ length: 20 }, upright);
    const faces = frames.map((_, i) => face(i < 10 ? 0 : 25, 60));
    expect(buildBaseline(frames, 1, faces)).toBeNull();
  });
});

describe("smoothing and calibration", () => {
  it("median smoothing ignores a single-frame spike", () => {
    const calm = { NECK: 0.01, SHOULDER: 0, SLOUCH: 0, LEAN: 0 };
    const frames = [calm, calm, calm, { NECK: 0.9, SHOULDER: 0.9, SLOUCH: 0.9, LEAN: 0.9 }, calm];
    expect(medianSignals(frames)).toEqual(calm);
  });

  it("baseline is the median pose of a jittery-but-still window", () => {
    const frames = Array.from({ length: 30 }, (_, i) =>
      move(upright(), [0, ...EARS, 11, 12], 0, ((i % 3) - 1) * 0.002)
    );
    frames[5] = move(upright(), EARS, 0, 0.2); // one glitch frame
    const b = buildBaseline(frames);
    expect(b).not.toBeNull();
    expect(b!.landmarks[7].y).toBeCloseTo(0.3, 2);
    expect(b!.torsoScale).toBeCloseTo(0.3, 5);
  });

  it("rejects calibration when the person moved", () => {
    const frames = Array.from({ length: 30 }, (_, i) =>
      i < 15 ? upright() : move(upright(), [0, ...EARS], 0, 0.06)
    );
    expect(buildBaseline(frames)).toBeNull();
  });

  it("rejects calibration with too few frames", () => {
    const frames = Array.from({ length: MIN_CALIBRATION_FRAMES - 1 }, upright);
    expect(buildBaseline(frames)).toBeNull();
  });
});

function signals(neck: number, shoulder = 0, slouch = 0): PostureSignals {
  return { NECK: neck, SHOULDER: shoulder, SLOUCH: slouch, LEAN: 0 };
}

function run(
  manager: AlertManager,
  frames: { t: number; s: PostureSignals | null }[]
): { alerts: AlertEvent[]; states: string[] } {
  const alerts: AlertEvent[] = [];
  const states: string[] = [];
  manager.onAlert((e) => alerts.push(e));
  manager.onStateChange((s) => states.push(s));
  for (const f of frames) {
    manager.push(f.s, f.t, f.s ? upright() : null);
  }
  return { alerts, states };
}

const HI = THRESHOLDS.NECK.thetaHigh;
const LO = THRESHOLDS.NECK.thetaLow;
const S = THRESHOLDS.NECK.sustainMs;
const C = THRESHOLDS.NECK.cooldownMs;
const bad = signals(HI * 1.2);

describe("alert state machine (FR-006: sustain, hysteresis, cooldown)", () => {
  it("alerts only after T_sustain of continuous deviation", () => {
    const m = new AlertManager();
    const { alerts } = run(m, [
      { t: 0, s: bad },
      { t: S / 2, s: bad },
      { t: S - 1, s: bad },
      { t: S, s: bad },
    ]);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].category).toBe("NECK");
  });

  it("does not alert when deviation recovers before T_sustain", () => {
    const m = new AlertManager();
    const { alerts } = run(m, [
      { t: 0, s: bad },
      { t: S - 500, s: signals(0) },
      { t: S + 5000, s: signals(0) },
    ]);
    expect(alerts).toHaveLength(0);
    expect(m.getState()).toBe("ok");
  });

  it("hysteresis: θ_low recovery boundary keeps pending state between θ_low and θ_high", () => {
    const m = new AlertManager();
    const { alerts } = run(m, [
      { t: 0, s: bad },
      // dips below θ_high but stays above θ_low → still pending, timer continues
      { t: S / 2, s: signals(LO + 0.001) },
      { t: S, s: signals(LO + 0.001) },
    ]);
    expect(alerts).toHaveLength(1); // sustained the whole time
  });

  it("re-alerts only after recovery or cooldown", () => {
    const m = new AlertManager();
    const { alerts } = run(m, [
      { t: 0, s: bad },
      { t: S, s: bad }, // alert #1
      { t: S + C - 1, s: bad }, // still deviated, cooldown not passed
      { t: S + C, s: bad }, // cooldown after alert #1 → alert #2
    ]);
    expect(alerts).toHaveLength(2);
  });

  it("allows re-alert after recovery without waiting for the cooldown", () => {
    const m = new AlertManager();
    const { alerts } = run(m, [
      { t: 0, s: bad },
      { t: S, s: bad }, // alert #1
      { t: S + 1000, s: signals(0) }, // recovery
      { t: S + 2000, s: bad },
      { t: 2 * S + 2000, s: bad }, // alert #2 after a fresh sustain
    ]);
    expect(alerts).toHaveLength(2);
  });

  it("tags alerts with the category and a geometric reason (SC-003)", () => {
    const m = new AlertManager();
    const { alerts } = run(m, [
      { t: 0, s: signals(0, HI * 1.2, 0) },
      { t: S, s: signals(0, HI * 1.2, 0) },
    ]);
    expect(alerts[0].category).toBe("SHOULDER");
    expect(alerts[0].reason).toBeTruthy();
    expect(alerts[0].snapshot).toHaveLength(33);
  });
});

describe("doing something else is not bad posture (spec 003 §2)", () => {
  it("reaching for something for a few seconds never alerts and costs no score", () => {
    const m = new AlertManager();
    const { alerts, states } = run(m, [
      { t: 0, s: signals(0) },
      { t: 1000, s: signals(HI * 4, HI * 4, HI * 4) },
      { t: 9000, s: signals(HI * 4, HI * 4, HI * 4) },
      { t: 10_000, s: signals(0) },
    ]);
    expect(alerts).toHaveLength(0);
    expect(states).not.toContain("deviation");
    expect(m.getStats().postureScore).toBe(100);
  });

  it("a pause (off task or away) restarts a pending deviation", () => {
    const m = new AlertManager();
    const { alerts } = run(m, [
      { t: 0, s: bad },
      { t: S - 2000, s: bad },
      { t: S - 1000, s: null }, // turned to talk to someone
      { t: S + 4000, s: bad },
      { t: 2 * S, s: bad }, // 2·S of deviation in total, but less than S since coming back
    ]);
    expect(alerts).toHaveLength(0);
  });

  it("a flicker (one noisy frame, the pose lost for a moment) keeps the pending timer", () => {
    const m = new AlertManager();
    const { alerts } = run(m, [
      { t: 0, s: bad },
      { t: S / 3, s: signals(0) }, // one frame under θ_low
      { t: S / 3 + 300, s: bad },
      { t: (2 * S) / 3, s: null }, // pose lost for 0.5 s
      { t: (2 * S) / 3 + 500, s: bad },
      { t: S, s: bad },
    ]);
    expect(alerts).toHaveLength(1);
  });

  it("never alerts in the middle of a dip under θ_low", () => {
    const m = new AlertManager();
    const { alerts } = run(m, [
      { t: 0, s: bad },
      { t: S - 500, s: signals(0) },
      { t: S, s: signals(0) },
    ]);
    expect(alerts).toHaveLength(0);
  });

  it("back from a long pause, a still-alerted category waits T_sustain before alerting again", () => {
    const m = new AlertManager();
    const back = S + 5 * 60_000;
    const { alerts } = run(m, [
      { t: 0, s: bad },
      { t: S, s: bad }, // alert #1
      { t: S + 1000, s: null }, // left the desk, cooldown runs out meanwhile
      { t: back, s: bad },
      { t: back + S - 1, s: bad },
    ]);
    expect(alerts).toHaveLength(1);
    run(m, [{ t: back + S, s: bad }]);
    expect(alerts).toHaveLength(2); // the first listener still hears it
  });
});

describe("posture score timeline (SC-010)", () => {
  it("score = share of monitored time not spent in an alerted posture", () => {
    const m = new AlertManager();
    run(m, [
      { t: 0, s: signals(0) },
      { t: 10_000, s: bad }, // 10 s good, then pending: not bad yet
      { t: 10_000 + S, s: bad }, // alert: from here it is bad time
      { t: 20_000 + S, s: bad }, // 10 s alerted
      { t: 20_000 + S, s: signals(0) },
    ]);
    const stats = m.getStats();
    expect(stats.monitoredMs).toBe(20_000 + S);
    expect(stats.goodMs).toBe(10_000 + S);
  });

  it("paused time counts toward neither score nor monitoring", () => {
    const m = new AlertManager();
    run(m, [
      { t: 0, s: signals(0) },
      { t: 1000, s: signals(0) },
      { t: 5000, s: null }, // 4s paused
      { t: 6000, s: signals(0) },
    ]);
    const stats = m.getStats();
    expect(stats.monitoredMs).toBe(2000);
    expect(stats.goodMs).toBe(2000);
    expect(stats.postureScore).toBe(100);
    expect(m.getState()).toBe("ok"); // last frame good
  });

  it("zero-alert session with good posture scores 100 (edge case)", () => {
    const m = new AlertManager();
    run(m, [
      { t: 0, s: signals(0) },
      { t: 10_000, s: signals(0) },
    ]);
    expect(m.getStats().postureScore).toBe(100);
  });

  it("names a held slip at once as a warning, and only the alert turns it into a deviation", () => {
    const m = new AlertManager();
    const seen: string[] = [];
    m.onStateChange((s, cat) => seen.push(`${s}:${cat ?? "-"}`));
    run(m, [
      { t: 0, s: signals(0) },
      { t: 1000, s: bad },
    ]);
    expect(seen.at(-1)).toBe("warning:NECK");
    run(m, [{ t: 1000 + S, s: bad }]);
    expect(seen.at(-1)).toBe("deviation:NECK");
    expect(m.getStats().goodMs).toBe(1000 + S); // the warning stretch is not scored as bad
  });

  it("emits deviation state with the category once it alerts", () => {
    const m = new AlertManager();
    const seen: string[] = [];
    m.onStateChange((s, cat) => seen.push(`${s}:${cat ?? "-"}`));
    run(m, [
      { t: 0, s: null },
      { t: 2000, s: null }, // away past the flicker grace
      { t: 2100, s: signals(0) },
      { t: 2200, s: bad },
      { t: 2200 + S / 2, s: bad },
    ]);
    expect(seen).not.toContain("deviation:NECK");
    run(m, [{ t: 2200 + S, s: bad }]);
    expect(seen).toContain("deviation:NECK");
    expect(seen).toContain("paused:-");
  });
});

describe("personal sensitivity (spec 003 §3)", () => {
  it("a relaxed category needs a bigger deviation, and factors never go below the cited θ", () => {
    const m = new AlertManager();
    m.setSensitivity({ NECK: 1.5, SHOULDER: 0.5 });
    const { alerts } = run(m, [
      { t: 0, s: signals(HI * 1.2, HI * 1.2) },
      { t: S, s: signals(HI * 1.2, HI * 1.2) },
    ]);
    expect(alerts.map((a) => a.category)).toEqual(["SHOULDER"]); // NECK 1.2·θ < 1.5·θ; SHOULDER clamped to 1
  });
});
