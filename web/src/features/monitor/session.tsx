import { useState } from "react";
import { CATEGORY_FA } from "../../lib/messages";
import { fa } from "../../design/persian";
import { CategoryGlyph } from "../../design/glyphs";
import { Icon } from "../../design/icons";
import type { PostureState } from "../../engine/alert-manager";
import type { Category } from "../../engine/thresholds";
import type { LiveReading } from "../../engine/engine";

export type Posture = { state: PostureState; category: Category | null };

/** ۱۲:۳۴ or ۱:۰۲:۰۳ */
export function clockFa(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return fa(h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`);
}

/** Posture state on the stage: amber only when the alert names a category. */
export function StageBadge({ posture }: { posture: Posture }) {
  if (posture.state === "deviation" && posture.category) {
    return (
      <span className="chip chip-alert stage-badge">
        <CategoryGlyph category={posture.category} size={20} />
        {CATEGORY_FA[posture.category]}
      </span>
    );
  }
  // held but not alerted yet: named at once, outlined until it counts
  if (posture.state === "warning" && posture.category) {
    return (
      <span className="chip chip-warn stage-badge">
        <CategoryGlyph category={posture.category} size={20} />
        {CATEGORY_FA[posture.category]}
      </span>
    );
  }
  if (posture.state === "ok") return <span className="chip chip-ok stage-badge">وضعیتت خوبه</span>;
  return <span className="chip stage-badge">منتظرتم</span>;
}

function pitchShort(delta: number | null): string {
  if (delta === null) return "نامشخص";
  const d = Math.round(delta);
  if (Math.abs(d) < 3) return "مثل اول";
  return `${fa(Math.abs(d))}° ${d > 0 ? "پایین‌تر" : "بالاتر"}`;
}

/** Live instruments under the stage (T024, spec 002 §1.8). */
export function LiveStrip({
  score,
  monitoredSec,
  live,
  breaksTaken,
}: {
  score: number;
  monitoredSec: number;
  live: LiveReading | null;
  breaksTaken: number;
}) {
  const items: { label: string; value: string; hint?: string }[] = [
    { label: "امتیاز وضعیت از ۱۰۰", value: monitoredSec > 0 ? fa(Math.round(score)) : "۰" },
    {
      label: "فاصله تا صفحه (تخمینی)",
      value: live ? `${fa(Math.round(live.distanceCm))} سانت` : "نامشخص",
    },
    { label: "سر نسبت به حالت اولیه", value: pitchShort(live?.pitchDelta ?? null) },
    {
      label: "پلک در دقیقه‌ی گذشته",
      value: live?.blinksLastMin != null ? fa(live.blinksLastMin) : "نامشخص",
    },
    { label: "استراحت چشم", value: `${fa(breaksTaken)} بار` },
  ];
  return (
    <dl className="live-strip">
      {items.map((it) => (
        <div key={it.label} className="stat">
          <dt className="stat-label">{it.label}</dt>
          <dd className="stat-value">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const MAX_BUCKETS = 90;

/** The session so far as one ribbon: a bucket per few seconds, alert marks above it.
    RTL: the session starts at the right edge and "now" is on the left. */
export function Ribbon({ samples, marks }: { samples: PostureState[]; marks: number[] }) {
  const n = samples.length;
  if (n < 2) return null;
  const count = Math.min(MAX_BUCKETS, n);
  const buckets: PostureState[] = [];
  for (let b = 0; b < count; b++) {
    const slice = samples.slice(Math.floor((b * n) / count), Math.floor(((b + 1) * n) / count));
    const dev = slice.filter((s) => s === "deviation").length;
    const paused = slice.filter((s) => s === "paused").length;
    buckets.push(dev * 2 >= slice.length ? "deviation" : paused * 2 > slice.length ? "paused" : "ok");
  }
  const watched = samples.filter((s) => s !== "paused").length;
  const good = samples.filter((s) => s === "ok").length;
  const goodPct = watched > 0 ? Math.round((100 * good) / watched) : 0;

  return (
    <figure className="ribbon">
      <div
        className="ribbon-track"
        role="img"
        aria-label={`خط زمانی جلسه: ${fa(goodPct)} درصد وضعیت خوب، ${fa(marks.length)} هشدار`}
      >
        {buckets.map((s, i) => (
          <span key={i} data-s={s} />
        ))}
        {marks.map((m, i) => (
          <i key={i} className="ribbon-mark" style={{ insetInlineStart: `${(100 * m) / n}%` }} />
        ))}
      </div>
      <figcaption className="row spread xs muted">
        <span>شروع</span>
        <span className="row">
          <span className="ribbon-key" data-s="ok" /> خوب
          <span className="ribbon-key" data-s="deviation" /> نامناسب
          <span className="ribbon-key" data-s="paused" /> نبودی
        </span>
        <span>الان</span>
      </figcaption>
    </figure>
  );
}

/** One banner at a time, most important first; each can be put away. */
export function SessionNotice({ notices }: { notices: { id: string; text: string }[] }) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const top = notices.find((n) => !dismissed.includes(n.id));
  if (!top) return null;
  return (
    <div className="banner" role="status">
      <p>{top.text}</p>
      <button className="btn btn-ghost btn-sm" onClick={() => setDismissed((d) => [...d, top.id])}>
        باشه
      </button>
    </div>
  );
}

export function SessionControls({
  soundOn,
  onToggleSound,
  notifyPerm,
  onEnableNotify,
  onEnd,
}: {
  soundOn: boolean;
  onToggleSound: () => void;
  notifyPerm: NotificationPermission;
  onEnableNotify: () => void;
  onEnd: () => void;
}) {
  return (
    <div className="row wrap spread session-controls">
      <div className="row wrap">
        <button className="switch" role="switch" aria-checked={soundOn} onClick={onToggleSound}>
          <span className="switch-track" aria-hidden />
          صدای هشدار
        </button>
        {notifyPerm === "granted" && <span className="chip chip-ok">اعلان: روشن</span>}
        {notifyPerm === "denied" && <span className="chip">اعلان: بسته</span>}
        {notifyPerm === "default" && (
          <button className="btn btn-sm" onClick={onEnableNotify} title="برای هشدار وقتی تو یه تب دیگه‌ای">
            <Icon name="bell" size={18} live />
            روشن کردن اعلان‌ها
          </button>
        )}
      </div>
      <button className="btn btn-ghost" onClick={onEnd}>
        <Icon name="stop" size={18} />
        پایان جلسه
      </button>
    </div>
  );
}
