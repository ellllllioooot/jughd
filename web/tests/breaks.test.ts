import { describe, expect, it } from "vitest";
import { BreakAdvisor, lookingAway, type BreakEvent } from "../src/engine/breaks";
import type { FaceSample } from "../src/engine/face";

const face = (o: Partial<FaceSample> = {}): FaceSample => ({
  pitch: 8,
  yaw: 0,
  distanceCm: 55,
  blink: 0.1,
  jaw: 0,
  gaze: 0,
  ...o,
});
const MIN = 60_000;

/** Feeds 50 ms frames from `from` to `to`; returns the events with their times. */
function run(
  adv: BreakAdvisor,
  from: number,
  to: number,
  frame: (t: number) => { away?: boolean; face?: FaceSample | null; blinks?: number; reliable?: boolean } = () => ({})
) {
  const out: (BreakEvent & { t: number })[] = [];
  for (let t = from; t < to; t += 50) {
    const f = frame(t);
    const ev = adv.push(t, f.away ?? false, f.face === undefined ? face() : f.face, f.blinks ?? 0, f.reliable ?? false);
    if (ev) out.push({ ...ev, t });
  }
  return out;
}

describe("looking away (spec 002 §2.6)", () => {
  it("counts a turned head, eyes to the side or up, and a raised head vs calibration", () => {
    expect(lookingAway(face({ yaw: -35 }), null)).toBe(true);
    expect(lookingAway(face({ yaw: 15 }), null)).toBe(false);
    expect(lookingAway(face({ gaze: 0.6 }), null)).toBe(true);
    expect(lookingAway(face({ pitch: -15 }), 8)).toBe(true);
    expect(lookingAway(face({ pitch: -15 }), null)).toBe(false); // no calibration: pitch alone can't tell
  });
});

describe("eye breaks", () => {
  it("suggests a break after 20 minutes on screen and counts it only after 20 s away", () => {
    const adv = new BreakAdvisor();
    expect(run(adv, 0, 20 * MIN)).toEqual([]);
    expect(run(adv, 20 * MIN, 20 * MIN + 100)).toEqual([{ type: "due", reason: "interval", t: 20 * MIN }]);
    const t0 = 20 * MIN + 100;
    // 19 s away, then 2 s back at the screen: the streak ends without a break
    expect(run(adv, t0, t0 + 21_000, (t) => ({ away: t < t0 + 19_000 }))).toEqual([]);
    // a glance back under a second doesn't end the streak
    const t1 = t0 + 21_000;
    const ev = run(adv, t1, t1 + 30_000, (t) => ({ away: t < t1 + 12_000 || t >= t1 + 12_500, face: null }));
    expect(ev).toEqual([{ type: "taken", t: t1 + 20_450 }]); // 12 s + 8 s away; the 0.5 s back is not counted
    expect(adv.breaks).toBe(1);
    // the 20-minute clock restarted
    expect(run(adv, t1 + 30_000, t1 + 19 * MIN)).toEqual([]);
  });

  it("dismiss restarts the clock without a break; snooze brings it back in 5 minutes", () => {
    const adv = new BreakAdvisor();
    run(adv, 0, 20 * MIN + 100);
    adv.snooze(20 * MIN + 100);
    const back = run(adv, 20 * MIN + 100, 26 * MIN);
    expect(back.map((e) => [e.type, Math.round(e.t / 1000)])).toEqual([["due", 25 * 60]]);
    adv.dismiss(26 * MIN);
    expect(run(adv, 26 * MIN, 45 * MIN)).toEqual([]);
    expect(adv.breaks).toBe(0);
  });
});

describe("experimental suggestions (spec 002 §2.7–2.8)", () => {
  it("suggests a break when the blink rate halves during a stretch of work", () => {
    const adv = new BreakAdvisor();
    // 15 blinks/min for the first 3 minutes, then 5/min
    const blinksAt = (t: number) => (t < 3 * MIN ? (t / MIN) * 15 : 45 + ((t - 3 * MIN) / MIN) * 5);
    const ev = run(adv, 0, 11 * MIN, (t) => ({ blinks: Math.floor(blinksAt(t)), reliable: true }));
    expect(ev).toEqual([{ type: "due", reason: "blink", t: 10 * MIN }]);
    // unreliable blink counts (low fps) never trigger it
    const slow = new BreakAdvisor();
    expect(run(slow, 0, 11 * MIN, (t) => ({ blinks: Math.floor(blinksAt(t)) }))).toEqual([]);
  });

  it("suggests a break after three yawns or still-headed eye closures within 10 minutes", () => {
    const adv = new BreakAdvisor();
    const yawnAt = [MIN, 3 * MIN];
    const closeAt = 5 * MIN;
    const ev = run(adv, 0, 6 * MIN, (t) => {
      if (yawnAt.some((y) => t >= y && t < y + 3000)) return { face: face({ jaw: 0.8 }) };
      if (t >= closeAt && t < closeAt + 1500) return { face: face({ blink: 0.9 }) };
      return {};
    });
    expect(adv.yawns).toBe(2);
    expect(adv.closures).toBe(1);
    expect(ev).toEqual([{ type: "due", reason: "tired", t: closeAt + 1000 }]);
  });

  it("does not count closed-looking eyes while the head tips down to the keyboard", () => {
    const adv = new BreakAdvisor();
    run(adv, 0, 3000, (t) => (t >= 1000 ? { face: face({ blink: 0.9, pitch: 8 + (t - 1000) / 50 }) } : {}));
    expect(adv.closures).toBe(0);
  });
});
