// Per-minute session data (spec 002 §2.3): one numbers-only record per monitored minute,
// queued through the outbox. Pure and time-injected — tested in web/tests/minutes.test.ts.
import { MIN_BLINK_FPS, type FaceSample } from "./face";
import type { PostureSignals } from "./geometry";
import { THRESHOLDS, type Category } from "./thresholds";

export interface MinuteRecord {
  /** 0-based minute since the session started; with the session id it is the idempotency key */
  minute: number;
  startedAt: string;
  monitoredSec: number;
  goodSec: number;
  neckSec: number;
  shoulderSec: number;
  slouchSec: number;
  leanSec: number;
  faceSec: number;
  /** null when the face ran below MIN_BLINK_FPS this minute: blinks fall between frames */
  blinks: number | null;
  incompleteBlinks: number | null;
  medianDistanceCm: number | null;
  /** absolute head pitch, degrees */
  medianPitch: number | null;
  /** verified 20-20-20 breaks completed this minute (spec 002 §2.6) */
  eyeBreaks: number;
  /** tiredness signs (spec 002 §2.7, experimental) */
  yawns: number;
  eyeClosures: number;
}

/** The session's cumulative counts before a frame; each record stores this minute's share. */
export interface EyeCounts {
  blinks: number;
  incompleteBlinks: number;
  breaks: number;
  yawns: number;
  closures: number;
}

const ZERO: EyeCounts = { blinks: 0, incompleteBlinks: 0, breaks: 0, yawns: 0, closures: 0 };

const MINUTE_MS = 60_000;
const MAX_GAP_MS = 1000; // a stalled tab must not book minutes of time to one frame
const CATS: Category[] = ["NECK", "SHOULDER", "SLOUCH", "LEAN"];

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const sec = (ms: number) => Math.min(60, Math.round(ms / 1000));
// outside the server's bounds → null instead of a rejected batch
const within = (v: number | null, lo: number, hi: number) => (v !== null && v > lo && v <= hi ? v : null);

export class MinuteRecorder {
  private index = 0;
  private lastT: number | null = null;
  private ms = { monitored: 0, good: 0, NECK: 0, SHOULDER: 0, SLOUCH: 0, LEAN: 0, face: 0 };
  private distances: number[] = [];
  private pitches: number[] = [];
  private faceFrames = 0;
  private at: EyeCounts = ZERO;

  /** t0: performance.now() at session start; wallStart: Date.now() at the same moment */
  constructor(
    private t0: number,
    private wallStart: number
  ) {}

  /** Feed one frame; returns the finished minute when this frame starts a new one. */
  push(t: number, signals: PostureSignals | null, face: FaceSample | null, counts: EyeCounts): MinuteRecord | null {
    const index = Math.floor((t - this.t0) / MINUTE_MS);
    let done: MinuteRecord | null = null;
    if (index !== this.index) {
      done = this.close(counts);
      this.index = index;
    }
    const dt = this.lastT === null ? 0 : Math.min(Math.max(0, t - this.lastT), MAX_GAP_MS);
    this.lastT = t;
    if (signals) {
      this.ms.monitored += dt;
      let good = true;
      for (const c of CATS) {
        // same rule as the alert manager: a category is off while at or above its recovery threshold
        if (signals[c] >= THRESHOLDS[c].thetaLow) {
          this.ms[c] += dt;
          good = false;
        }
      }
      if (good) this.ms.good += dt;
    }
    if (face) {
      this.faceFrames++;
      this.ms.face += dt;
      this.distances.push(face.distanceCm);
      this.pitches.push(face.pitch);
    }
    return done;
  }

  /** The partial last minute, at session end. */
  flush(counts: EyeCounts): MinuteRecord | null {
    return this.close(counts);
  }

  private close(counts: EyeCounts): MinuteRecord | null {
    const { ms, at } = this;
    const blinksSeen = ms.face > 0 && (this.faceFrames * 1000) / ms.face >= MIN_BLINK_FPS;
    const b = Math.min(200, counts.blinks - at.blinks);
    const record: MinuteRecord = {
      minute: this.index,
      startedAt: new Date(this.wallStart + this.index * MINUTE_MS).toISOString(),
      monitoredSec: sec(ms.monitored),
      goodSec: sec(ms.good),
      neckSec: sec(ms.NECK),
      shoulderSec: sec(ms.SHOULDER),
      slouchSec: sec(ms.SLOUCH),
      leanSec: sec(ms.LEAN),
      faceSec: sec(ms.face),
      blinks: blinksSeen ? b : null,
      incompleteBlinks: blinksSeen ? Math.min(b, counts.incompleteBlinks - at.incompleteBlinks) : null,
      medianDistanceCm: within(median(this.distances), 0, 500),
      medianPitch: within(median(this.pitches), -90, 90),
      eyeBreaks: Math.min(10, counts.breaks - at.breaks),
      yawns: Math.min(60, counts.yawns - at.yawns),
      eyeClosures: Math.min(60, counts.closures - at.closures),
    };
    this.ms = { monitored: 0, good: 0, NECK: 0, SHOULDER: 0, SLOUCH: 0, LEAN: 0, face: 0 };
    this.distances = [];
    this.pitches = [];
    this.faceFrames = 0;
    this.at = { ...counts };
    // nobody in view the whole minute: nothing to record, unless a break finished in it
    return record.monitoredSec > 0 || record.faceSec > 0 || record.eyeBreaks > 0 ? record : null;
  }
}
