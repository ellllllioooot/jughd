// Alert state machine per category (research §2 / FR-006):
// deviation ≥ θ_high sustained for T_sustain → alert; recovery below θ_low
// (hysteresis) returns to OK; re-alert only after recovery or T_cooldown.
import type { Landmark, PostureSignals } from "./geometry";
import { CATEGORIES, THRESHOLDS, type Category, type CategoryThreshold } from "./thresholds";

export interface AlertEvent {
  id: string; // doubles as the outbox clientKey
  category: Category;
  occurredAt: number; // wall-clock ms
  snapshot: Landmark[]; // 33 landmarks at alert time (numbers only)
  reason: string; // geometric reason, shown to the user (SC-003)
}

export type PostureState = "ok" | "deviation" | "paused";

type CatState =
  | { mode: "OK" }
  | { mode: "PENDING"; since: number }
  | { mode: "ALERTED"; alertAt: number };

export interface TimelineStats {
  monitoredMs: number;
  goodMs: number;
  postureScore: number; // 0–100 = share of monitored time in good posture
}

const REASONS: Record<Category, string> = {
  NECK: "گردن رو به جلو خم شده است",
  SHOULDER: "شانه‌ها گرد یا نامتقارن شده‌اند",
  SLOUCH: "تنه به جلو خم شده یا روی صندلی پایین سُر خورده است",
  LEAN: "کل بالاتنه به یک طرف خم شده است",
};

const fresh = () => Object.fromEntries(CATEGORIES.map((c) => [c, { mode: "OK" }])) as Record<Category, CatState>;

export class AlertManager {
  private cats = fresh();
  private state: PostureState = "paused";
  private monitoredMs = 0;
  private goodMs = 0;
  private lastTs: number | null = null;
  private alertListeners: ((e: AlertEvent) => void)[] = [];
  private stateListeners: ((s: PostureState, category: Category | null) => void)[] = [];

  private thresholds: Record<Category, CategoryThreshold>;

  constructor(private base: Record<Category, CategoryThreshold> = THRESHOLDS) {
    this.thresholds = base;
  }

  /** Personal sensitivity (spec 003 §3): factors only raise θ, so never below the cited value. */
  setSensitivity(factors: Partial<Record<Category, number>>) {
    this.thresholds = Object.fromEntries(
      CATEGORIES.map((c) => {
        const k = Math.min(1.5, Math.max(1, factors[c] ?? 1));
        const t = this.base[c];
        return [c, { ...t, thetaHigh: t.thetaHigh * k, thetaLow: t.thetaLow * k }];
      })
    ) as Record<Category, CategoryThreshold>;
  }

  onAlert(cb: (e: AlertEvent) => void) {
    this.alertListeners.push(cb);
  }

  onStateChange(cb: (s: PostureState, category: Category | null) => void) {
    this.stateListeners.push(cb);
  }

  /** Feed one frame. `signals` null = no person (paused time counts toward neither). */
  push(
    signals: PostureSignals | null,
    timestampMs: number,
    snapshot: Landmark[] | null
  ) {
    const dt = this.lastTs === null ? 0 : Math.max(0, timestampMs - this.lastTs);
    this.lastTs = timestampMs;

    if (!signals || !snapshot) {
      // a deviation must be held without a break: coming back starts the clock over
      for (const c of CATEGORIES) if (this.cats[c].mode === "PENDING") this.cats[c] = { mode: "OK" };
      this.setState("paused", null);
      return;
    }

    this.monitoredMs += dt;
    // the interval since the last frame belongs to the posture held during it
    if (this.alerted().length === 0) this.goodMs += dt;

    for (const category of CATEGORIES) {
      const t = this.thresholds[category];
      const s = signals[category];
      const cat = this.cats[category];

      // back from a pause, a still-alerted category waits at least T_sustain before alerting again
      if (this.state === "paused" && cat.mode === "ALERTED") {
        cat.alertAt = Math.max(cat.alertAt, timestampMs - t.cooldownMs + t.sustainMs);
      }

      if (cat.mode === "OK") {
        if (s >= t.thetaHigh) this.cats[category] = { mode: "PENDING", since: timestampMs };
      } else if (cat.mode === "PENDING") {
        if (s < t.thetaLow) {
          this.cats[category] = { mode: "OK" };
        } else if (timestampMs - cat.since >= t.sustainMs) {
          this.emit(category, timestampMs, snapshot);
          this.cats[category] = { mode: "ALERTED", alertAt: timestampMs };
        }
      } else {
        if (s < t.thetaLow) {
          this.cats[category] = { mode: "OK" };
        } else if (timestampMs - cat.alertAt >= t.cooldownMs) {
          this.emit(category, timestampMs, snapshot);
          this.cats[category] = { mode: "ALERTED", alertAt: timestampMs };
        }
      }
    }

    // bad posture = a deviation held long enough to alert, until it recovers; short moves never count
    const deviating = this.alerted()[0] ?? null;
    this.setState(deviating ? "deviation" : "ok", deviating);
  }

  /** Categories alerted and not yet recovered. */
  alerted(): Category[] {
    return CATEGORIES.filter((c) => this.cats[c].mode === "ALERTED");
  }

  private emit(category: Category, timestampMs: number, snapshot: Landmark[]) {
    const event: AlertEvent = {
      id: crypto.randomUUID(),
      category,
      occurredAt: Date.now(),
      snapshot,
      reason: REASONS[category],
    };
    for (const cb of this.alertListeners) cb(event);
  }

  private lastNotified: string | null = null;

  private setState(state: PostureState, category: Category | null) {
    this.state = state;
    const key = `${state}:${category ?? "-"}`;
    if (key === this.lastNotified) return;
    this.lastNotified = key;
    for (const cb of this.stateListeners) cb(state, category);
  }

  getState(): PostureState {
    return this.state;
  }

  /** Fresh timeline/state for a new monitoring session. */
  reset() {
    this.cats = fresh();
    this.monitoredMs = 0;
    this.goodMs = 0;
    this.lastTs = null;
  }

  getStats(): TimelineStats {
    return {
      monitoredMs: this.monitoredMs,
      goodMs: this.goodMs,
      postureScore: this.monitoredMs === 0 ? 100 : (this.goodMs / this.monitoredMs) * 100,
    };
  }
}
