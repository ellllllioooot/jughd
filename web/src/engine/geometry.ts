// v1 classifier: deterministic geometry vs the calibrated baseline
// (constitution IV phase 1). Built for a front-facing laptop webcam: head and
// shoulders are in frame, hips usually are not. Pure functions only — tested in web/tests.
import { CATEGORIES, NECK_FLEXION_DEG, NECK_TILT_DEG, THRESHOLDS, type Category } from "./thresholds";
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

function lineRoll(l: Vec2, r: Vec2): number {
  return Math.atan((l.y - r.y) / (l.x - r.x || 1e-9));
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
  /** shoulder-line roll vs horizontal, radians; signed so a side lean rolls and shifts with the same sign */
  shoulderRoll: number;
  /** ear-line roll vs horizontal, radians, same sign convention as shoulderRoll */
  headRoll: number;
  /** shoulder width in frame heights — grows when leaning toward the screen */
  width: number;
  /** shoulder midpoint offset from the frame centre, frame heights */
  shoulderX: number;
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
    shoulderRoll: lineRoll(ls, rs),
    headRoll: lineRoll(le, re),
    width,
    shoulderX: shoulder.x - aspect / 2,
    shoulderY: shoulder.y - 0.5,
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
 * NECK: neck shortened, head pitched down, head forward of the shoulders, or tilted toward a shoulder.
 * SHOULDER: one shoulder raised or dropped, or shoulders rounded.
 * SLOUCH: leaning toward the screen, or sliding down in the chair (experimental).
 * LEAN: the whole upper body tipped to one side.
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
  const w = f.width || 1;
  const fb = face ? baseline.face : undefined;
  const headScale = fb ? fb.distanceCm / (face!.distanceCm || 1) : f.earWidth / (b.earWidth || 1);
  const shoulderScale = f.width / w0;
  const pitch = fb
    ? ((face!.pitch - fb.pitch) / NECK_FLEXION_DEG) * THRESHOLDS.NECK.thetaHigh
    : f.headPitch - b.headPitch;
  // Distance change: narrower shoulders with the head in place is rounding, not moving away.
  const depth = Math.max(shoulderScale, Math.min(headScale, 1));
  // A rigid lean in brings the head closer faster than the shoulders (farther from the hips).
  const headForward = headScale / depth ** (depth > 1 ? LEAN_HEAD_GAIN : 1) - 1;
  // Pinhole camera: moving only toward/away scales offsets from the frame centre. What is left over
  // is real movement, in shoulder widths.
  const shift = (f.shoulderX - b.shoulderX * depth) / w;
  const sink = (f.shoulderY - b.shoulderY * depth) / w;

  // Side lean = the part of the roll that a matching sideways shift explains (trunk pivots at the hips).
  const roll = f.shoulderRoll - b.shoulderRoll;
  const swing = Math.asin(Math.max(-1, Math.min(1, shift / TRUNK_W)));
  const lean = Math.sign(roll) === Math.sign(swing) ? Math.min(Math.abs(roll), Math.abs(swing)) : 0;
  const tilt = ((neckTilt(f, b) * 180) / Math.PI / NECK_TILT_DEG) * THRESHOLDS.NECK.thetaHigh;

  // Reclining by θ moves the shoulders back TRUNK_W·sin θ and drops them TRUNK_W·(1 − cos θ).
  // Sliding down drops them much more than that for the same move back.
  const back = Math.min(TRUNK_W, CAMERA_W * Math.max(0, 1 / depth - 1));
  const recline = TRUNK_W - Math.sqrt(TRUNK_W ** 2 - back ** 2);

  return {
    NECK: Math.max(0, b.neckHeight - f.neckHeight, pitch, headForward, tilt),
    SHOULDER: Math.max(0, Math.abs(roll) - lean, Math.min(headScale, 1) - shoulderScale),
    SLOUCH: Math.max(0, shoulderScale - 1, sink - recline),
    LEAN: lean,
  };
}

/**
 * Head tilted toward a shoulder vs calibration, radians: the part of the head's roll that is both
 * off level and off the shoulder line. A raised shoulder (head level) is SHOULDER and the head
 * rolling with a side lean is LEAN, so neither counts here.
 */
export function neckTilt(f: PostureFeatures, b: PostureFeatures): number {
  const head = f.headRoll - b.headRoll;
  const vsShoulders = head - (f.shoulderRoll - b.shoulderRoll);
  return Math.sign(head) === Math.sign(vsShoulders) ? Math.min(Math.abs(head), Math.abs(vsShoulders)) : 0;
}

// shortcut: fixed adult proportions; per-user values from calibration if verdicts show misses.
/** Hip-to-shoulder length of a seated adult, in shoulder widths (~50 cm / ~37 cm). */
const TRUNK_W = 1.35;
/** Laptop camera to shoulders, in shoulder widths (~65 cm / ~37 cm). */
const CAMERA_W = 1.8;
/** How much faster the head's scale grows than the shoulders' in a rigid forward lean. */
const LEAN_HEAD_GAIN = 1.5;

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Per-category median of recent frames: one glitchy frame cannot start or reset a deviation. */
export function medianSignals(frames: PostureSignals[]): PostureSignals {
  return Object.fromEntries(
    CATEGORIES.map((c) => [c, median(frames.map((f) => f[c]))])
  ) as PostureSignals;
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

  const moved = frames.filter((f, i) => {
    const s = computeSignals(f, baseline, aspect, faces[i] ?? null);
    return CATEGORIES.some((c) => s[c] >= THRESHOLDS[c].thetaLow);
  }).length;
  return moved > frames.length / 4 ? null : baseline;
}
