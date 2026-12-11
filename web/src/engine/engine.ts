// Imperative detection engine (research §8): EventTarget-based, outside React,
// exposed to the UI through thin listeners. Owns the worker loop at 20 fps.
import { PoseClient, defaultModel, type LoadStage, type PoseModel, type VisionInfo } from "./pose";
import { MinuteRecorder, type EyeCounts, type MinuteRecord } from "./minutes";
import { BreakAdvisor, headTurned, lookingAway } from "./breaks";
import { LearnedPosture, type Example } from "./learned";
import { DiagWindow, type DiagRow } from "./diag";
import { EyeMonitor, MIN_BLINK_FPS, type EyeStats, type FaceSample } from "./face";
import {
  buildBaseline,
  computeSignals,
  isPersonDetected,
  medianSignals,
  type BaselineInput,
  type Landmark,
  type PostureSignals,
} from "./geometry";
import { AlertManager, type AlertEvent, type PostureState } from "./alert-manager";
import type { Category } from "./thresholds";

const FRAME_INTERVAL_MS = 50; // 20 fps cap (constitution II: bounded loops)
// the camera's own 640px: blink detection needs eye detail (spec 002); the models resize internally
const TARGET_SIZE = 640;
const POSE_INTERVAL_MS = 200; // posture changes slowly: pose at ~5 fps, the face every frame
const SMOOTHING_FRAMES = 9; // ≈0.45 s median window at 20 fps
const CALIBRATION_MS = 2000;
/** Away this long while still in frame = busy with something else; a glance is shorter. */
const OFF_TASK_MS = 1500;

export type EngineEventName =
  | "frame"
  | "calibrated"
  | "posture:ok"
  | "posture:warning"
  | "posture:deviation"
  | "alert"
  | "paused"
  | "resumed"
  | "background-delayed"
  | "eye:too-close"
  | "minute"
  | "break:due"
  | "break:taken";

/** Live face readout for the session screen. */
export interface LiveReading {
  distanceCm: number;
  /** head pitch vs calibration, degrees (positive = chin down); null without a face baseline */
  pitchDelta: number | null;
  blinksLastMin: number | null;
}

const prefixed = (eye: EyeStats): DiagRow =>
  Object.fromEntries(Object.entries(eye).map(([k, v]) => [`eye.${k}`, v]));

export class MonitorEngine extends EventTarget {
  private pose = new PoseClient();
  private face = new PoseClient();
  private faceOn = false;
  private clock: Worker | null = null;
  private minutes: MinuteRecorder | null = null;
  private alertManager = new AlertManager();
  private video: HTMLVideoElement | null = null;
  private busy = false;
  private baseline: BaselineInput | null = null;
  private latest: Landmark[] | null = null;
  private recent: PostureSignals[] = [];
  private calibration: { frames: Landmark[][]; faces: (FaceSample | null)[] } | null = null;
  private eye = new EyeMonitor();
  private breaks = new BreakAdvisor();
  private lastPoseAt = -Infinity;
  private lastTick = 0;
  private delayedNotified = false;
  private wasPaused = true;
  private turnedSince: number | null = null;
  private learned: LearnedPosture | null = null;
  private stopped = false;
  private diag: { window: DiagWindow; sink: (row: DiagRow) => void } | null = null;

  /** Diagnostics: call before start(); rows go to sink (admin rows, spec 002 §3; device speed for the admin dashboard). */
  enableDiag(sink: (row: DiagRow) => void) {
    this.diag = { window: new DiagWindow(), sink };
  }

  async start(video: HTMLVideoElement, model: PoseModel = defaultModel()) {
    this.video = video;
    this.stopped = false;
    // separate workers load and run in parallel: a pose frame costs max(pose, face), not the sum
    const stage = (task: string) => (s: LoadStage, ms: number) => this.diag?.sink({ kind: "stage", task, stage: s, ms });
    const [p, f] = await Promise.all([
      this.pose.init("pose", model, stage("pose")),
      // the face sensor is an upgrade, not a requirement: without it posture stays pose-only
      this.face.init("face", "full", stage("face")).catch(() => null),
    ]);
    this.faceOn = f !== null;
    if (!f) this.face.dispose();
    const info: VisionInfo = {
      renderer: p.renderer,
      poseDelegate: p.delegate,
      faceDelegate: f?.delegate ?? null,
      loadMs: Math.max(p.loadMs, f?.loadMs ?? 0),
    };
    if (this.diag) {
      const cam = (video.srcObject as MediaStream | null)?.getVideoTracks()[0]?.getSettings();
      this.diag.sink({
        kind: "start",
        model,
        ...info,
        ua: navigator.userAgent,
        cores: navigator.hardwareConcurrency ?? null,
        memoryGb: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null,
        camWidth: cam?.width ?? null,
        camHeight: cam?.height ?? null,
        camFps: cam?.frameRate ?? null,
      });
    }
    this.wireAlerts();
    this.lastTick = performance.now();
    this.clock = new Worker(new URL("./tick-worker.ts", import.meta.url), { type: "module" });
    this.clock.onmessage = () => void this.loop();
    void this.loop();
  }

  // next frame once this one is done: a fixed interval skips a whole slot whenever a frame
  // overruns it, halving fps on devices that need 55–80 ms per frame
  private loop = async () => {
    const t0 = performance.now();
    await this.tick();
    if (this.stopped) return;
    this.clock?.postMessage(Math.max(0, FRAME_INTERVAL_MS - (performance.now() - t0)));
  };

  private wireAlerts() {
    this.alertManager.onAlert((e: AlertEvent) => {
      this.dispatchEvent(new CustomEvent("alert", { detail: e }));
    });
    this.alertManager.onStateChange((state: PostureState, category: Category | null) => {
      if (state === "paused") {
        this.wasPaused = true;
        this.dispatchEvent(new CustomEvent("paused"));
        return;
      }
      if (this.wasPaused) {
        this.wasPaused = false;
        this.dispatchEvent(new CustomEvent("resumed"));
      }
      if (state === "ok") {
        this.dispatchEvent(new CustomEvent("posture:ok"));
      } else {
        this.dispatchEvent(new CustomEvent(`posture:${state}`, { detail: { category } }));
      }
    });
  }

  private async tick() {
    if (this.stopped || this.busy || !this.video || this.video.readyState < 2) return;
    this.busy = true;
    const now = performance.now();
    // background throttling hint (research §4: never fail silently)
    if (
      document.hidden &&
      this.lastTick > 0 &&
      now - this.lastTick > 2000 &&
      !this.delayedNotified
    ) {
      this.delayedNotified = true;
      this.dispatchEvent(new CustomEvent("background-delayed"));
    }
    this.lastTick = now;
    try {
      const v = this.video;
      const scale = TARGET_SIZE / Math.max(v.videoWidth, v.videoHeight, 1);
      const grab = () =>
        createImageBitmap(v, {
          resizeWidth: Math.max(1, Math.round(v.videoWidth * scale)),
          resizeHeight: Math.max(1, Math.round(v.videoHeight * scale)),
          resizeQuality: "low",
        });
      // calibration needs every pose frame; otherwise the last pose is reused between runs
      const runPose = this.calibration !== null || now - this.lastPoseAt >= POSE_INTERVAL_MS;
      // each worker gets its own copy of the same frame: a transferred bitmap leaves this thread
      const [p, f] = await Promise.all([
        runPose ? grab().then((b) => this.pose.detect(b, now)) : null,
        this.faceOn ? grab().then((b) => this.face.detect(b, now)) : null,
      ]);
      const landmarks = p?.landmarks; // undefined = pose not run this frame
      const face = f?.face ?? null;
      const poseMs = p ? p.ms : null;
      const faceMs = f?.ms ?? 0;
      if (landmarks !== undefined) {
        this.latest = landmarks;
        this.lastPoseAt = now;
      }
      this.dispatchEvent(new CustomEvent("frame", { detail: { landmarks: this.latest } }));

      if (landmarks && this.calibration && isPersonDetected(landmarks)) {
        this.calibration.frames.push(landmarks);
        this.calibration.faces.push(face);
      }
      const lms = this.latest;
      const person = lms !== null && isPersonDetected(lms);
      // without the face model, only leaving the desk counts as away
      const away = this.faceOn ? face === null || lookingAway(face, this.baseline?.face?.pitch ?? null) : !person;
      // at the desk but head turned to something else (talking, looking around): posture is not
      // judged. A lost face, eyes off the screen or looking down all stay judged.
      this.turnedSince = person && this.faceOn && headTurned(face) ? (this.turnedSince ?? now) : null;
      const offTask = this.turnedSince !== null && now - this.turnedSince >= OFF_TASK_MS;
      let signals: PostureSignals | null = null;
      if (lms && person && this.baseline && !offTask) {
        const raw = computeSignals(lms, this.baseline, this.aspect(), face);
        this.recent.push(this.learned ? this.learned.apply(raw, lms, this.baseline.landmarks) : raw);
        if (this.recent.length > SMOOTHING_FRAMES) this.recent.shift();
        signals = medianSignals(this.recent);
        this.alertManager.push(signals, now, lms);
      } else {
        this.recent = [];
        this.alertManager.push(null, now, null);
      }
      if (this.minutes) {
        const eye = this.eye.stats(); // counts before this frame
        const done = this.minutes.push(now, signals && this.alertManager.alerted(), face, this.counts(eye));
        if (done) this.dispatchEvent(new CustomEvent("minute", { detail: done }));
        const ev = this.breaks.push(now, away, face, eye.blinks, eye.fps >= MIN_BLINK_FPS, person);
        if (ev?.type === "taken") this.dispatchEvent(new CustomEvent("break:taken"));
        if (ev?.type === "due") this.dispatchEvent(new CustomEvent("break:due", { detail: { reason: ev.reason } }));
      }
      if (this.eye.push(face, now)) this.dispatchEvent(new CustomEvent("eye:too-close"));
      if (this.diag) {
        const row = this.diag.window.push({
          now,
          tickMs: performance.now() - now,
          poseMs,
          faceMs,
          person,
          face,
          signals,
          state: this.alertManager.getState(),
        });
        if (row) {
          this.diag.sink({ ...row, ...prefixed(this.eye.stats()) });
        }
      }
    } catch {
      /* one bad frame — skip it */
    } finally {
      this.busy = false;
    }
  }

  /** Person-detected gate for calibration (spec edge cases). */
  isPersonPresent(): boolean {
    return this.latest !== null && isPersonDetected(this.latest);
  }

  private aspect(): number {
    const v = this.video;
    return v && v.videoHeight ? v.videoWidth / v.videoHeight : 1;
  }

  /** Watch the person for CALIBRATION_MS; the median pose becomes the baseline. */
  async calibrate(): Promise<BaselineInput> {
    if (!this.isPersonPresent()) {
      throw new Error("no person detected");
    }
    const win = (this.calibration = { frames: [], faces: [] });
    await new Promise((resolve) => window.setTimeout(resolve, CALIBRATION_MS));
    this.calibration = null;
    const baseline = buildBaseline(win.frames, this.aspect(), win.faces);
    if (!baseline) throw new Error("calibration unstable");
    this.setBaseline(baseline);
    this.dispatchEvent(new CustomEvent("calibrated", { detail: baseline }));
    return baseline;
  }

  setBaseline(baseline: BaselineInput) {
    this.baseline = baseline;
    this.recent = [];
  }

  /** Fresh posture-score timeline, eye metrics and minute records for a new monitoring session. */
  resetStats() {
    this.alertManager.reset();
    this.eye = new EyeMonitor();
    this.breaks = new BreakAdvisor();
    this.minutes = new MinuteRecorder(performance.now(), Date.now());
    this.delayedNotified = false;
  }

  /** Ends minute recording; returns the partial last minute, if anyone was in view. */
  endMinutes(): MinuteRecord | null {
    const last = this.minutes?.flush(this.counts(this.eye.stats())) ?? null;
    this.minutes = null;
    return last;
  }

  private counts(eye: EyeStats): EyeCounts {
    const { breaks, yawns, closures } = this.breaks;
    return { blinks: eye.blinks, incompleteBlinks: eye.incompleteBlinks, breaks, yawns, closures };
  }

  /** Break reminder answered "got it" without a break: the 20-minute clock restarts. */
  dismissBreak() {
    this.breaks.dismiss(performance.now());
  }

  snoozeBreak() {
    this.breaks.snooze(performance.now());
  }

  /** Verified eye breaks this session. */
  getBreakCount(): number {
    return this.breaks.breaks;
  }

  setSensitivity(factors: Partial<Record<Category, number>>) {
    this.alertManager.setSensitivity(factors);
  }

  /** Train the per-user model on answered alerts; returns the categories it learned. */
  learn(examples: Example[]): Category[] {
    this.learned = new LearnedPosture(examples);
    return this.learned.categories;
  }

  getStats() {
    return this.alertManager.getStats();
  }

  getEyeStats(): EyeStats {
    return this.eye.stats();
  }

  getLive(): LiveReading | null {
    const live = this.eye.live(performance.now());
    if (!live) return null;
    const p0 = this.baseline?.face?.pitch;
    return {
      distanceCm: live.distanceCm,
      pitchDelta: p0 === undefined ? null : live.pitch - p0,
      blinksLastMin: live.blinksLastMin,
    };
  }

  getLatestLandmarks(): Landmark[] | null {
    return this.latest;
  }

  stop() {
    if (this.diag && this.clock !== null) this.diag.sink({ kind: "end", ...prefixed(this.eye.stats()) });
    this.stopped = true;
    this.clock?.terminate();
    this.clock = null;
    this.pose.dispose();
    this.face.dispose();
  }
}
