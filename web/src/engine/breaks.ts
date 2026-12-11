// Eye breaks and break suggestions (spec 002 §2.6–2.8). Pure and time-injected — tested in
// web/tests/breaks.test.ts. Thresholds below are signal-processing heuristics, not health
// thresholds; tiredness and the blink-drop suggestion ship labeled experimental.
import type { FaceSample } from "./face";
import { MOVE_BREAK } from "./thresholds";

/** Why a break is suggested: the 20-20-20 timer, a falling blink rate, signs of tiredness,
    or sitting too long (spec 003 §7). */
export type BreakReason = "interval" | "blink" | "tired" | "move";

export type BreakEvent = { type: "taken" } | { type: "due"; reason: BreakReason };

// 20-20-20 (AAO; content EYE_BREAK_RULE): every 20 minutes, look ~6 m away for 20 seconds
const INTERVAL_MS = 20 * 60_000;
const AWAY_MS = 20_000;
const RETURN_MS = 1000; // a glance back at the screen shorter than this doesn't end the break
const MAX_GAP_MS = 1000; // a stalled tab must not book seconds of break to one frame
const SNOOZE_MS = 5 * 60_000;
const MOVE_MS = MOVE_BREAK.seatedMinutes * 60_000;
const UP_MS = AWAY_MS; // out of the camera's view this long = got up from the desk
// head turned past the screen's edge (a 35 cm screen at 50 cm spans ±19°); a second monitor
// at that angle also reads as away. shortcut: no depth cue, revisit with real break verdicts
const AWAY_YAW_DEG = 30;
const AWAY_PITCH_DEG = 20; // head tilted up this much vs the calibrated pitch
const AWAY_GAZE = 0.5; // eyeLook score to the side or up

// §2.8: blink rate in the last 3 minutes vs the first 3 minutes of this stretch of work
const BLINK_WINDOW_MS = 3 * 60_000;
const BLINK_DROP = 0.5;
const MIN_BASELINE_PER_MIN = 5; // below this the comparison is noise
const MIN_TASK_MS = 10 * 60_000;

// §2.7: yawns (mouth wide open ≥ 1.5 s) and eye closures (≥ 1 s with the head still, so a
// lowered gaze at the keyboard doesn't count); 3 signs within 10 minutes suggest a break
const YAWN_OPEN = 0.6;
const YAWN_RELEASE = 0.3;
const YAWN_MS = 1500;
const CLOSED = 0.75;
const CLOSURE_MS = 1000;
const CLOSURE_PITCH_DEG = 8;
const TIRED_WINDOW_MS = 10 * 60_000;
const TIRED_SIGNS = 3;

/**
 * Turned to something else (talking, a second screen): the one case posture is not judged.
 * A lost face is not a turn: the face model drops a head bent far forward, the worst neck posture.
 */
export function headTurned(face: FaceSample | null): boolean {
  return face !== null && Math.abs(face.yaw) >= AWAY_YAW_DEG;
}

/**
 * Looking away from the screen: head turned, head tilted up (needs the calibrated pitch: the
 * screen-facing pitch depends on where the camera sits), or eyes turned to the side or up.
 */
export function lookingAway(face: FaceSample, basePitch: number | null): boolean {
  return (
    Math.abs(face.yaw) >= AWAY_YAW_DEG ||
    (basePitch !== null && face.pitch <= basePitch - AWAY_PITCH_DEG) ||
    face.gaze >= AWAY_GAZE
  );
}

export class BreakAdvisor {
  breaks = 0;
  yawns = 0;
  closures = 0;
  private lastT: number | null = null;
  private taskMs = 0; // screen time since the last break (or dismissed reminder)
  private awayMs = 0;
  private backMs = 0;
  private counted = false;
  private pending = false;
  private snoozedUntil = -Infinity;
  private blinkLog: { t: number; blinks: number }[] = [];
  private stretchAt: number | null = null;
  private baselineRate: number | null = null;
  private yawnSince: number | null = null;
  private yawnCounted = false;
  private closedSince: number | null = null;
  private closedPitch = 0;
  private closureCounted = false;
  private signs: number[] = [];
  private seatedMs = 0; // in view since the person last left the desk
  private goneMs = 0;
  private hereMs = 0;
  private dueReason: BreakReason | null = null;

  /**
   * Feed one frame. away: nobody at the desk, no face, or lookingAway(face).
   * blinks: the session's cumulative blink count; blinksReliable: fps high enough to see blinks.
   * present: a person is in the camera's view (seated), whatever they are looking at.
   */
  push(
    t: number,
    away: boolean,
    face: FaceSample | null,
    blinks: number,
    blinksReliable: boolean,
    present: boolean
  ): BreakEvent | null {
    const dt = this.lastT === null ? 0 : Math.min(Math.max(0, t - this.lastT), MAX_GAP_MS);
    this.lastT = t;
    this.stretchAt ??= t;
    if (present) {
      this.seatedMs += dt;
      if ((this.hereMs += dt) >= RETURN_MS) this.goneMs = 0; // a flicker of the pose model is not a return
    } else {
      this.hereMs = 0;
      if ((this.goneMs += dt) >= UP_MS) this.seatedMs = 0;
    }
    this.tiredness(t, face);
    this.logBlinks(t, blinks);

    if (away) {
      this.awayMs += dt;
      this.backMs = 0;
      if (!this.counted && this.awayMs >= AWAY_MS) {
        this.counted = true;
        this.breaks++;
        this.restart(t);
        return { type: "taken" };
      }
      return null;
    }
    this.backMs += dt;
    if (this.backMs >= RETURN_MS) {
      this.awayMs = 0;
      this.counted = false;
    }
    this.taskMs += dt;

    if (this.pending || t < this.snoozedUntil) return null;
    const reason = this.due(t, blinksReliable);
    if (reason) {
      this.pending = true;
      this.dueReason = reason;
    }
    return reason ? { type: "due", reason } : null;
  }

  /** "Got it" without a break: the interval clock restarts, no break is counted. */
  dismiss(t: number) {
    if (this.dueReason !== "move") return this.restart(t);
    // still seated: ask again after another full stretch, the eye-break clock keeps running
    this.seatedMs = 0;
    this.pending = false;
    this.dueReason = null;
  }

  /** "Later": the same suggestion may come back in 5 minutes. */
  snooze(t: number) {
    this.pending = false;
    this.snoozedUntil = t + SNOOZE_MS;
  }

  private restart(t: number) {
    this.taskMs = 0;
    this.pending = false;
    this.dueReason = null;
    this.snoozedUntil = -Infinity;
    this.signs = [];
    this.stretchAt = t;
    this.baselineRate = null;
  }

  private due(t: number, blinksReliable: boolean): BreakReason | null {
    while (this.signs.length && this.signs[0] < t - TIRED_WINDOW_MS) this.signs.shift();
    if (this.signs.length >= TIRED_SIGNS) return "tired";
    if (this.seatedMs >= MOVE_MS) return "move";
    if (blinksReliable && this.taskMs >= MIN_TASK_MS && this.baselineRate !== null) {
      const recent = this.rateSince(t - BLINK_WINDOW_MS);
      if (recent !== null && recent < BLINK_DROP * this.baselineRate) return "blink";
    }
    return this.taskMs >= INTERVAL_MS ? "interval" : null;
  }

  private logBlinks(t: number, blinks: number) {
    const last = this.blinkLog.at(-1);
    if (!last || t - last.t >= 1000) this.blinkLog.push({ t, blinks });
    while (this.blinkLog.length > 1 && this.blinkLog[1].t <= t - BLINK_WINDOW_MS) this.blinkLog.shift();
    if (this.baselineRate === null && this.stretchAt !== null && t - this.stretchAt >= BLINK_WINDOW_MS) {
      const rate = this.rateSince(t - BLINK_WINDOW_MS);
      // a stretch that starts with few blinks has no drop to detect; check again next frame
      if (rate !== null && rate >= MIN_BASELINE_PER_MIN) this.baselineRate = rate;
    }
  }

  /** blinks per minute from the oldest log entry at or after `from` until now */
  private rateSince(from: number): number | null {
    const first = this.blinkLog.find((e) => e.t >= from - 1000);
    const last = this.blinkLog.at(-1);
    if (!first || !last || last.t - first.t < BLINK_WINDOW_MS * 0.9) return null;
    return ((last.blinks - first.blinks) * 60_000) / (last.t - first.t);
  }

  private tiredness(t: number, face: FaceSample | null) {
    if (!face) {
      this.yawnSince = this.closedSince = null;
      return;
    }
    if (face.jaw >= YAWN_OPEN) {
      this.yawnSince ??= t;
      if (!this.yawnCounted && t - this.yawnSince >= YAWN_MS) {
        this.yawnCounted = true;
        this.yawns++;
        this.signs.push(t);
      }
    } else if (face.jaw < YAWN_RELEASE) {
      this.yawnSince = null;
      this.yawnCounted = false;
    }
    if (face.blink >= CLOSED) {
      if (this.closedSince === null) {
        this.closedSince = t;
        this.closedPitch = face.pitch;
        this.closureCounted = false;
      } else if (Math.abs(face.pitch - this.closedPitch) > CLOSURE_PITCH_DEG) {
        this.closureCounted = true; // head moved: looking down, not resting the eyes
      } else if (!this.closureCounted && t - this.closedSince >= CLOSURE_MS) {
        this.closureCounted = true;
        this.closures++;
        this.signs.push(t);
      }
    } else {
      this.closedSince = null;
    }
  }
}
