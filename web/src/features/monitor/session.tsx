import type { AlertCategory } from "../../lib/api";
import { CATEGORY_FA } from "../../lib/messages";
import { fa, faDuration } from "../../design/persian";
import type { PostureState } from "../../engine/alert-manager";
import type { Category } from "../../engine/thresholds";
import type { LiveReading } from "../../engine/engine";
import { FeedbackList, type FeedbackAlert } from "./feedback";
import { EyeBreakReminder } from "./eye-break";
import type { BreakReason } from "../../engine/breaks";

interface Props {
  posture: { state: PostureState; category: Category | null };
  alerts: FeedbackAlert[];
  monitoredSec: number;
  live: LiveReading | null;
  soundOn: boolean;
  onToggleSound: () => void;
  onEnd: () => void;
  onVerdict: (clientKey: string, verdict: "REAL" | "FALSE") => void;
  backgroundDelayed: boolean;
  notifyPerm: NotificationPermission;
  onEnableNotify: () => void;
  breakDue: BreakReason | null;
  breaksTaken: number;
  onBreakDismiss: () => void;
  onBreakSnooze: () => void;
}

const STATE_COPY: Record<PostureState, string> = {
  ok: "وضعیت بدن خوب است",
  deviation: "انحراف وضعیت",
  paused: "متوقف — شخص در تصویر نیست",
};

function pitchCopy(delta: number): string {
  const d = Math.round(delta);
  if (Math.abs(d) < 3) return "مثل حالت اولیه";
  return `${fa(Math.abs(d))} درجه ${d > 0 ? "پایین‌تر" : "بالاتر"} از حالت اولیه`;
}

/** Live session UI (T024): posture state, paused semantics, sound toggle. */
export function SessionPanel({
  posture,
  alerts,
  monitoredSec,
  live,
  soundOn,
  onToggleSound,
  onEnd,
  onVerdict,
  backgroundDelayed,
  notifyPerm,
  onEnableNotify,
  breakDue,
  breaksTaken,
  onBreakDismiss,
  onBreakSnooze,
}: Props) {
  return (
    <section className="stack">
      <div className="card stack" aria-live="polite">
        <strong>
          {STATE_COPY[posture.state]}
          {posture.state === "deviation" && posture.category
            ? ` — ${CATEGORY_FA[posture.category as AlertCategory]}`
            : ""}
        </strong>
        <span style={{ color: "var(--color-ink-muted)" }}>
          زمان مانیتورینگ: {faDuration(monitoredSec)}
        </span>
        {live && (
          <span style={{ color: "var(--color-ink-muted)", fontSize: "var(--text-sm)" }}>
            فاصله تا صفحه (تخمینی): حدود {fa(Math.round(live.distanceCm))} سانتی‌متر
            {live.pitchDelta !== null && ` · سر: ${pitchCopy(live.pitchDelta)}`}
            {live.blinksLastMin !== null && ` · پلک‌زدن: ${fa(live.blinksLastMin)} بار در دقیقه گذشته`}
          </span>
        )}
        {breaksTaken > 0 && (
          <span style={{ color: "var(--color-ink-muted)", fontSize: "var(--text-sm)" }}>
            استراحت چشم ثبت‌شده در این جلسه: {fa(breaksTaken)} بار
          </span>
        )}
        {posture.state === "paused" && (
          <p style={{ color: "var(--color-ink-muted)", fontSize: "var(--text-sm)" }}>
            زمان توقف نه در امتیاز وضعیت و نه در سهمیه ماهانه محاسبه می‌شود.
          </p>
        )}
        {backgroundDelayed && (
          <p style={{ color: "var(--color-warn)", fontSize: "var(--text-sm)" }}>
            نظارت در پس‌زمینه ممکن است با تأخیر انجام شود؛ برای دقت بیشتر این تب را باز نگه دارید.
          </p>
        )}
        {notifyPerm === "denied" && (
          <p style={{ color: "var(--color-warn)", fontSize: "var(--text-sm)" }}>
            اعلان‌های مرورگر برای این سایت مسدود است؛ وقتی در تب یا برنامه دیگری هستید هشدارها را
            نمی‌بینید. می‌توانید از تنظیمات سایت در مرورگر اجازه اعلان را بدهید.
          </p>
        )}
        <div className="row">
          {notifyPerm === "default" && (
            <button className="btn" onClick={onEnableNotify}>
              فعال‌سازی اعلان‌ها
            </button>
          )}
          <button className="btn" onClick={onToggleSound} aria-pressed={soundOn}>
            صدای هشدار: {soundOn ? "روشن" : "خاموش"}
          </button>
          <button className="btn btn-primary" onClick={onEnd}>
            پایان جلسه
          </button>
        </div>
      </div>

      <EyeBreakReminder due={breakDue} onDismiss={onBreakDismiss} onSnooze={onBreakSnooze} />

      <div className="card stack">
        <h2>هشدارهای این جلسه ({fa(alerts.length)})</h2>
        <FeedbackList alerts={alerts} onVerdict={onVerdict} />
      </div>
    </section>
  );
}
