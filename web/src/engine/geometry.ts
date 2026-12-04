// v1 classifier: deterministic geometry vs the calibrated baseline
// (constitution IV phase 1). Built for a front-facing laptop webcam: head and
// shoulders are in frame, hips usually are not. Pure functions only — tested in web/tests.
import { NECK_FLEXION_DEG, THRESHOLDS, type Category } from "./thresholds";
import type { FaceBaseline, FaceSample } from "./face";

export interface Landmark {
  x: number;
  y: number;
  z: number;
  score: number;
}

export interface BaselineInput {
  landmarks: Landmark[]; // 33 BlazePose landmarks, per-index median of the calibration window
  torsoScale: number; // shoulder width at calibration (persisted name kept for the API)
  face?: FaceBaseline; // stored with the baseline (spec 002 §2.4)
}

/** BlazePose landmark indices. */
const NOSE = 0;
const LEFT_EAR = 7;
const RIGHT_EAR = 8;
const LEFT_SHOULDER = 11;
const RIGHT_SHOULDER = 12;

/** Landmarks are present enough to trust the geometry (person-detected gate). */
export const MIN_SCORE = 0.5;

export function isPersonDetected(lms: Landmark[]): boolean {
  return (
    lms.length === 33 &&
    [NOSE, LEFT_EAR, RIGHT_EAR, LEFT_SHOULDER, RIGHT_SHOULDER].every(
      (i) => (lms[i]?.score ?? 0) >= MIN_SCORE
    )
  );
}

interface Vec2 {
  x: number;
  y: number;
}

// Normalized x and y are fractions of different pixel lengths; aspect
// (videoWidth / videoHeight) puts both in frame-height units.
function pt(l: Landmark, aspect: number): Vec2 {
  return { x: l.x * aspect, y: l.y };
}

function mid(a: Vec2, b: Vec2): Vec2 {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Geometry a frontal camera can actually see. Ratios are in shoulder widths,
 * so they hold at any distance from the camera.
 */
export interface PostureFeatures {
  /** ear line above the shoulder line, in shoulder widths — shrinks with forward head / neck flexion */
  neckHeight: number;
  /** nose below the ear line, in shoulder widths — grows as the head pitches down */
  headPitch: number;
  /** ear-to-ear width in frame heights — head scale when no face transform is available */
  earWidth: number;
  /** shoulder-line tilt vs horizontal, radians */
  shoulderTilt: number;
  /** shoulder width in frame heights — grows when leaning toward the screen */
  width: number;
  /** shoulder-line height in frame heights — grows when sinking into the chair */
  shoulderY: number;
}

export function extractFeatures(lms: Landmark[], aspect = 1): PostureFeatures {
  const ls = pt(lms[LEFT_SHOULDER], aspect);
  const rs = pt(lms[RIGHT_SHOULDER], aspect);
  const le = pt(lms[LEFT_EAR], aspect);
  const re = pt(lms[RIGHT_EAR], aspect);
  const nose = pt(lms[NOSE], aspect);
  const shoulder = mid(ls, rs);
  const ear = mid(le, re);
  const width = dist(ls, rs);
  const w = width || 1;

  return {
    neckHeight: (shoulder.y - ear.y) / w,
    headPitch: (nose.y - ear.y) / w,
    earWidth: dist(le, re),
    shoulderTilt: Math.atan2(Math.abs(rs.y - ls.y), Math.abs(rs.x - ls.x)),
    width,
    shoulderY: shoulder.y,
  };
}

export type PostureSignals = Record<Category, number>;

/**
 * Per-category deviation vs the calibrated baseline. One-sided: only the bad
 * direction counts, so sitting taller than at calibration never alerts.
 *
 * Front-camera depth comes from comparing two scales vs calibration (>1 = closer):
 * the head's (face distance, else ear width) and the shoulders' (shoulder width).
 * Head closer than the shoulders = head forward (NECK); both closer = leaning in
 * (SLOUCH); shoulders narrower while the head stays = rounding (SHOULDER).
 *
 * NECK: neck shortened, head pitched down, or head forward of the shoulders.
 * SHOULDER: shoulder line tilted, or shoulders rounded.
 * SLOUCH: leaning toward the screen, or sinking down in the chair.
 */
export function computeSignals(
  lms: Landmark[],
  baseline: BaselineInput,
  aspect = 1,
  face: FaceSample | null = null
): PostureSignals {
  const f = extractFeatures(lms, aspect);
  const b = extractFeatures(baseline.landmarks, aspect);
  const w0 = b.width || 1;
  const fb = face ? baseline.face : undefined;
  const headScale = fb ? fb.distanceCm / (face!.distanceCm || 1) : f.earWidth / (b.earWidth || 1);
  const shoulderScale = f.width / w0;
  const pitch = fb
    ? ((face!.pitch - fb.pitch) / NECK_FLEXION_DEG) * THRESHOLDS.NECK.thetaHigh
    : f.headPitch - b.headPitch;
  return {
    NECK: Math.max(0, b.neckHeight - f.neckHeight, pitch, headScale - Math.max(shoulderScale, 1)),
    SHOULDER: Math.max(
      Math.abs(f.shoulderTilt - b.shoulderTilt),
      Math.min(headScale, 1) - shoulderScale
    ),
    SLOUCH: Math.max(0, shoulderScale - 1, (f.shoulderY - b.shoulderY) / w0),
  };
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Per-category median of recent frames: one glitchy frame cannot start or reset a deviation. */
export function medianSignals(frames: PostureSignals[]): PostureSignals {
  const med = (c: Category) => median(frames.map((f) => f[c]));
  return { NECK: med("NECK"), SHOULDER: med("SHOULDER"), SLOUCH: med("SLOUCH") };
}

/** Fewer person-detected frames than this in the calibration window = unreliable. */
export const MIN_CALIBRATION_FRAMES = 10;

/**
 * Baseline = per-landmark median over the calibration window, plus the median
 * head pitch and distance when the face was tracked (faces[i] pairs with
 * frames[i]). Returns null when the window is unusable: too few frames, or the
 * person moved (over a quarter of the frames already deviate from the median).
 */
export function buildBaseline(
  frames: Landmark[][],
  aspect = 1,
  faces: (FaceSample | null)[] = []
): BaselineInput | null {
  if (frames.length < MIN_CALIBRATION_FRAMES) return null;
  const landmarks = frames[0].map((_, i) => ({
    x: median(frames.map((f) => f[i].x)),
    y: median(frames.map((f) => f[i].y)),
    z: median(frames.map((f) => f[i].z)),
    score: median(frames.map((f) => f[i].score)),
  }));
  const baseline: BaselineInput = { landmarks, torsoScale: extractFeatures(landmarks, aspect).width };
  if (!(baseline.torsoScale > 0)) return null;
  const seen = faces.filter((x): x is FaceSample => x !== null);
  if (seen.length >= MIN_CALIBRATION_FRAMES) {
    baseline.face = {
      pitch: median(seen.map((x) => x.pitch)),
      distanceCm: median(seen.map((x) => x.distanceCm)),
    };
  }

  const categories = Object.keys(THRESHOLDS) as Category[];
  const moved = frames.filter((f, i) => {
    const s = computeSignals(f, baseline, aspect, faces[i] ?? null);
    return categories.some((c) => s[c] >= THRESHOLDS[c].thetaLow);
  }).length;
  return moved > frames.length / 4 ? null : baseline;
}
