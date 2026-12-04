// Admin diagnostics (numbers only, constitution I): how fast the detector ran and what it
// saw, summarised per 5 s window so sessions can be compared across devices and cameras.
import type { FaceSample } from "./face";
import type { PostureSignals } from "./geometry";
import type { PostureState } from "./alert-manager";
import { THRESHOLDS, type Category } from "./thresholds";

export type DiagRow = Record<string, number | string | boolean | null>;

export interface DiagFrame {
  now: number;
  /** whole tick: frame grab + worker round trip */
  tickMs: number;
  poseMs: number | null;
  faceMs: number;
  person: boolean;
  face: FaceSample | null;
  signals: PostureSignals | null;
  state: PostureState;
}

export const DIAG_WINDOW_MS = 5000;

const r1 = (n: number) => Math.round(n * 10) / 10;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function p95(xs: number[]): number | null {
  if (!xs.length) return null;
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
}

function round(n: number | null, f = r1) {
  return n === null ? null : f(n);
}

export function summarize(frames: DiagFrame[], ms: number): DiagRow {
  const pick = (f: (x: DiagFrame) => number | null | undefined) =>
    frames.map(f).filter((v): v is number => typeof v === "number");
  const tick = pick((f) => f.tickMs);
  const pose = pick((f) => f.poseMs);
  const face = pick((f) => f.faceMs);
  const blink = pick((f) => f.face?.blink);
  const row: DiagRow = {
    kind: "window",
    ms: Math.round(ms),
    frames: frames.length,
    fps: r1((frames.length * 1000) / Math.max(ms, 1)),
    tickMean: round(mean(tick)),
    tickP95: round(p95(tick)),
    poseMean: round(mean(pose)),
    poseP95: round(p95(pose)),
    faceMean: round(mean(face)),
    faceP95: round(p95(face)),
    personFrac: r3(pick((f) => (f.person ? 1 : 0)).reduce((a, b) => a + b, 0) / Math.max(frames.length, 1)),
    faceFrac: r3(blink.length / Math.max(frames.length, 1)),
    blinkMin: blink.length ? r3(Math.min(...blink)) : null,
    blinkMean: round(mean(blink), r3),
    blinkMax: blink.length ? r3(Math.max(...blink)) : null,
    distanceCm: round(mean(pick((f) => f.face?.distanceCm))),
    pitch: round(mean(pick((f) => f.face?.pitch))),
    yaw: round(mean(pick((f) => f.face?.yaw))),
    state: frames.at(-1)?.state ?? null,
  };
  for (const c of Object.keys(THRESHOLDS) as Category[]) row[c] = round(mean(pick((f) => f.signals?.[c])), r3);
  return row;
}

export class DiagWindow {
  private start: number | null = null;
  private frames: DiagFrame[] = [];

  /** Adds a frame; returns the window's summary once DIAG_WINDOW_MS has passed. */
  push(frame: DiagFrame): DiagRow | null {
    this.start ??= frame.now;
    this.frames.push(frame);
    const ms = frame.now - this.start;
    if (ms < DIAG_WINDOW_MS) return null;
    const row = summarize(this.frames, ms);
    this.frames = [];
    this.start = frame.now;
    return row;
  }
}
