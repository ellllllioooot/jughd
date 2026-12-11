// Constitution IV phase 2, first step: a per-user nearest-neighbour model of the postures the user
// confirmed. Training data = landmark-derived features + verdicts, never frames. It only adds
// detections on top of the geometry (phase 1), so it cannot drop an alert phase 1 makes: a frame
// close to a posture the user confirmed as bad, and clearly nearer to it than to any posture they
// called fine, is raised over the threshold and still has to be held for the full sustain.
import { extractFeatures, neckTilt, type Landmark, type PostureSignals } from "./geometry";
import { CATEGORIES, NECK_TILT_DEG, THRESHOLDS, type Category } from "./thresholds";

export interface Example {
  category: Category;
  real: boolean; // the user's verdict on the alert
  snapshot: Landmark[]; // landmarks at alert time (0–12 are enough)
  baseline: Landmark[]; // the calibration the alert was judged against
}

/** Fewer confirmed alerts than this in a category: nothing learned for it yet. */
const MIN_REAL = 5;
/** A category the user often marks as wrong is never made keener (spec 003 §3 relaxes it instead). */
const MAX_FALSE_SHARE = 0.25;
/** In threshold units: only postures near a confirmed one count… */
const RADIUS = 1;
/** …and only when clearly nearer to it than to the calibration or a posture called fine. */
const MARGIN = 0.8;

/**
 * Landmark-only deltas vs the calibration, each in units of its threshold, so one unit along any
 * axis is one threshold's worth. Aspect is left at 1: training and live frames share the space.
 */
export function postureVector(lms: Landmark[], baseline: Landmark[]): number[] {
  const f = extractFeatures(lms);
  const b = extractFeatures(baseline);
  const w = b.width || 1;
  const neck = THRESHOLDS.NECK.thetaHigh;
  const slouch = THRESHOLDS.SLOUCH.thetaHigh;
  return [
    (b.neckHeight - f.neckHeight) / neck,
    (f.headPitch - b.headPitch) / neck,
    neckTilt(f, b) / ((NECK_TILT_DEG * Math.PI) / 180),
    Math.abs(f.shoulderRoll - b.shoulderRoll) / THRESHOLDS.SHOULDER.thetaHigh,
    (f.width / w - 1) / slouch,
    (f.earWidth / (b.earWidth || 1) - 1) / neck,
    (f.shoulderY - b.shoulderY) / w / slouch,
  ];
}

function nearest(v: number[], set: number[][]): number {
  return Math.min(...set.map((u) => Math.hypot(...u.map((x, i) => x - v[i]))));
}

const usable = (lms: Landmark[]) => Array.isArray(lms) && lms.length >= 13;

export class LearnedPosture {
  private bad: Partial<Record<Category, number[][]>> = {};
  private good: Partial<Record<Category, number[][]>> = {};

  constructor(examples: Example[]) {
    for (const c of CATEGORIES) {
      const mine = examples
        .filter((e) => e.category === c && usable(e.snapshot) && usable(e.baseline))
        .map((e) => ({ real: e.real, v: postureVector(e.snapshot, e.baseline) }))
        .filter((e) => e.v.every(Number.isFinite));
      const real = mine.filter((e) => e.real).map((e) => e.v);
      if (real.length < MIN_REAL || mine.length - real.length > MAX_FALSE_SHARE * mine.length) continue;
      this.bad[c] = real;
      this.good[c] = [real[0].map(() => 0), ...mine.filter((e) => !e.real).map((e) => e.v)];
    }
  }

  /** Categories with enough confirmed answers to have learned something. */
  get categories(): Category[] {
    return CATEGORIES.filter((c) => this.bad[c]);
  }

  /** Categories whose confirmed bad posture this frame looks like. */
  matches(v: number[]): Category[] {
    return this.categories.filter((c) => {
      const toBad = nearest(v, this.bad[c]!);
      return toBad < RADIUS && toBad < MARGIN * nearest(v, this.good[c]!);
    });
  }

  /** The geometry's signals, with every learned match raised over its threshold. */
  apply(signals: PostureSignals, lms: Landmark[], baseline: Landmark[]): PostureSignals {
    const hits = this.matches(postureVector(lms, baseline));
    if (hits.length === 0) return signals;
    const out = { ...signals };
    // 1.5 = the most a personal sensitivity factor raises θ, so a match always crosses it
    for (const c of hits) out[c] = Math.max(out[c], THRESHOLDS[c].thetaHigh * 1.5);
    return out;
  }
}
