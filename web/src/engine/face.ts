// Face sensor (spec 002 Phase 1): head angles, screen distance and blinks from
// MediaPipe Face Landmarker output. Pure and time-injected — tested in web/tests/face.test.ts.
import { EYE } from "./thresholds";

export interface FaceSample {
  /** head flexion vs the camera axis, degrees; positive = chin down */
  pitch: number;
  /** head turn, degrees (sign depends on mirroring; use the magnitude) */
  yaw: number;
  /**
   * camera-to-face distance, cm. MediaPipe assumes a 63° vertical field of
   * view; real webcams differ, so treat it as ±~25%. Ratios between two
   * readings from the same camera are unaffected.
   */
  distanceCm: number;
  /** mean eyeBlinkLeft/Right blendshape score: 0 = open, 1 = closed */
  blink: number;
  /** jawOpen blendshape score (yawns) */
  jaw: number;
  /** strongest eyeLook blendshape to the side or up, both eyes averaged (gaze off the screen) */
  gaze: number;
}

/** Face part of the calibrated baseline: medians over the calibration window. */
export interface FaceBaseline {
  pitch: number;
  distanceCm: number;
}

/**
 * MediaPipe's 4×4 facial transformation matrix (face model → camera space:
 * y up, camera looking down −z, units cm) plus the blink score → a FaceSample.
 */
export function faceFromTransform(m: ArrayLike<number>, blink: number, jaw = 0, gaze = 0): FaceSample {
  // MediaPipe packs column-major (translation at 12..14); a row-major build would put it at 3, 7, 11.
  const colMajor = Math.abs(m[14]) >= Math.abs(m[11]);
  const at = (r: number, c: number) => (colMajor ? m[c * 4 + r] : m[r * 4 + c]);
  // where the face's forward axis (out of the nose) points in camera space
  const fx = at(0, 2);
  const fy = at(1, 2);
  const fz = at(2, 2);
  const deg = 180 / Math.PI;
  return {
    pitch: Math.atan2(-fy, fz) * deg,
    yaw: Math.atan2(fx, fz) * deg,
    distanceCm: Math.hypot(at(0, 3), at(1, 3), at(2, 3)),
    blink,
    jaw,
    gaze,
  };
}

// Blink detection heuristics (signal processing, not health thresholds).
const BLINK_START = 0.2; // rise of the blink score above the open-eye level that starts a closure
const BLINK_END = 0.1; // ...and the level below which the closure has ended
const MAX_BLINK_MS = 500; // blinks last ~100–400 ms; longer = looking down or resting the eyes
const OPEN_RISE = 0.02; // per frame: the open-eye level rises slowly, drops at once
const INCOMPLETE_RATIO = 0.6; // amplitude below this share of a full blink = incomplete
const MIN_PEAKS = 5; // full-blink reference needs this many blinks first
const MAX_PEAKS = 20;
const RECENT_MS = 60_000;

/** Counts blinks from the per-frame blink score; adapts to each person's open-eye level. */
export class BlinkTracker {
  blinks = 0;
  incomplete = 0;
  /** blinks classified as full or incomplete (needs MIN_PEAKS blinks of history) */
  classified = 0;
  longClosures = 0;
  private open: number | null = null;
  private closedAt: number | null = null;
  private peak = 0;
  private peaks: number[] = [];
  private recent: number[] = [];

  push(score: number, t: number) {
    if (this.open === null) {
      this.open = score;
      return;
    }
    const rise = score - this.open;
    if (this.closedAt === null) {
      if (rise > BLINK_START) {
        this.closedAt = t;
        this.peak = rise;
      } else {
        this.open = Math.min(score, this.open + OPEN_RISE * (score - this.open));
      }
      return;
    }
    this.peak = Math.max(this.peak, rise);
    if (t - this.closedAt > MAX_BLINK_MS) {
      // not a blink: re-anchor so a lowered gaze becomes the new open level
      this.longClosures++;
      this.closedAt = null;
      this.open = score;
      return;
    }
    if (rise > BLINK_END) return;
    this.closedAt = null;
    this.record(this.peak, t);
  }

  private record(amplitude: number, t: number) {
    this.blinks++;
    this.recent.push(t);
    while (this.recent[0] < t - RECENT_MS) this.recent.shift();
    if (this.peaks.length >= MIN_PEAKS) {
      const sorted = [...this.peaks].sort((a, b) => a - b);
      const full = sorted[Math.floor(0.9 * (sorted.length - 1))];
      this.classified++;
      if (amplitude < INCOMPLETE_RATIO * full) this.incomplete++;
    }
    this.peaks.push(amplitude);
    if (this.peaks.length > MAX_PEAKS) this.peaks.shift();
  }

  /** Blinks in the last minute (live readout). */
  recentCount(t: number): number {
    return this.recent.filter((r) => r >= t - RECENT_MS).length;
  }
}

/** Below this many face frames per second, short blinks fall between frames. */
export const MIN_BLINK_FPS = 10;
const MAX_GAP_MS = 1000; // longer gaps (background-throttled tab) don't count as face time
const RELEASE_CM = EYE.tooCloseCm * 1.1; // hysteresis so ±1 cm jitter doesn't reset the timer

export interface EyeStats {
  /** time with a face in view */
  faceMs: number;
  blinks: number;
  incompleteBlinks: number;
  classifiedBlinks: number;
  longClosures: number;
  /** per minute of face time; null before 1 minute, or when fps is too low to see blinks */
  blinkRatePerMin: number | null;
  meanDistanceCm: number | null;
  tooCloseMs: number;
  fps: number;
}

export interface EyeLive {
  distanceCm: number;
  pitch: number;
  /** blinks in the last minute; null until a minute of tracking or when fps is too low */
  blinksLastMin: number | null;
}

/** Per-session eye metrics plus the experimental too-close nudge. */
export class EyeMonitor {
  private blink = new BlinkTracker();
  private startedAt: number | null = null;
  private lastT: number | null = null;
  private latest: FaceSample | null = null;
  private faceMs = 0;
  private frames = 0;
  private distanceMs = 0; // Σ distance·dt, for the time-weighted mean
  private tooCloseMs = 0;
  private closeSince: number | null = null;
  private lastNudge = -Infinity;

  /** Feed one frame; returns true when the too-close nudge is due. */
  push(face: FaceSample | null, t: number): boolean {
    this.startedAt ??= t;
    const dt = this.lastT === null ? 0 : Math.min(t - this.lastT, MAX_GAP_MS);
    this.lastT = t;
    this.latest = face;
    if (!face) return false;

    this.frames++;
    this.faceMs += dt;
    this.distanceMs += face.distanceCm * dt;
    this.blink.push(face.blink, t);

    if (face.distanceCm < EYE.tooCloseCm) {
      this.closeSince ??= t;
      this.tooCloseMs += dt;
    } else if (face.distanceCm > RELEASE_CM) {
      this.closeSince = null;
    }
    if (
      this.closeSince !== null &&
      t - this.closeSince >= EYE.tooCloseSustainMs &&
      t - this.lastNudge >= EYE.tooCloseCooldownMs
    ) {
      this.lastNudge = t;
      return true;
    }
    return false;
  }

  private fps(): number {
    return this.faceMs > 0 ? (this.frames * 1000) / this.faceMs : 0;
  }

  live(t: number): EyeLive | null {
    if (!this.latest) return null;
    const enough = this.startedAt !== null && t - this.startedAt >= RECENT_MS && this.fps() >= MIN_BLINK_FPS;
    return {
      distanceCm: this.latest.distanceCm,
      pitch: this.latest.pitch,
      blinksLastMin: enough ? this.blink.recentCount(t) : null,
    };
  }

  stats(): EyeStats {
    const minutes = this.faceMs / 60_000;
    return {
      faceMs: this.faceMs,
      blinks: this.blink.blinks,
      incompleteBlinks: this.blink.incomplete,
      classifiedBlinks: this.blink.classified,
      longClosures: this.blink.longClosures,
      blinkRatePerMin: minutes >= 1 && this.fps() >= MIN_BLINK_FPS ? this.blink.blinks / minutes : null,
      meanDistanceCm: this.faceMs > 0 ? this.distanceMs / this.faceMs : null,
      tooCloseMs: this.tooCloseMs,
      fps: this.fps(),
    };
  }
}
