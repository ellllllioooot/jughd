import { EYE_BREAK_RULE, type Citation } from "../../content";
import { EYE } from "../../engine/thresholds";
import type { BreakReason } from "../../engine/breaks";
import { fa } from "../../design/persian";

interface Props {
  due: BreakReason | null;
  onDismiss: () => void;
  onSnooze: () => void;
}

const COPY: Record<BreakReason, { title: string; body: string; citation: Citation | null }> = {
  interval: { title: EYE_BREAK_RULE.title_fa, body: EYE_BREAK_RULE.body_fa, citation: EYE_BREAK_RULE.citation },
  blink: {
    title: "پلک‌زدن کم شده است (آزمایشی)",
    body: "پلک‌زدن شما نسبت به شروع این دوره کار به کمتر از نصف رسیده است. ۲۰ ثانیه به نقطه‌ای دور نگاه کنید.",
    citation: EYE.blinkRateCitation,
  },
  tired: {
    title: "نشانه‌های خستگی (آزمایشی)",
    body: "چند بار خمیازه یا بسته‌ماندن طولانی چشم‌ها دیده شد. یک استراحت کوتاه بگیرید و از صفحه دور شوید.",
    citation: null,
  },
};

/** Break reminder (T042 / FR-013, spec 002 §2.6–2.8): the engine decides when it is due and
 *  counts the break only after 20 s of actually looking away; "got it" counts nothing. */
export function EyeBreakReminder({ due, onDismiss, onSnooze }: Props) {
  if (!due) return null;
  const c = COPY[due];
  return (
    <aside className="card stack" role="status">
      <strong>{c.title}</strong>
      <p>{c.body}</p>
      <p style={{ color: "var(--color-ink-muted)", fontSize: "var(--text-sm)" }}>
        وقتی {fa(20)} ثانیه از صفحه دور نگاه کنید یا از پشت میز بلند شوید، استراحت خودکار ثبت می‌شود.
      </p>
      {c.citation && (
        <p style={{ color: "var(--color-ink-muted)", fontSize: "var(--text-sm)" }}>
          منبع: {c.citation.reference} —{" "}
          <a href={c.citation.url} target="_blank" rel="noreferrer">
            {c.citation.source}
          </a>
        </p>
      )}
      <div className="row">
        <button className="btn btn-primary" onClick={onDismiss}>
          متوجه شدم
        </button>
        <button className="btn" onClick={onSnooze}>
          {fa(5)} دقیقه بعد
        </button>
      </div>
    </aside>
  );
}
