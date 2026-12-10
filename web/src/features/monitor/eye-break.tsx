import { EYE_BREAK_RULE, type Citation } from "../../content";
import { EYE, MOVE_BREAK } from "../../engine/thresholds";
import type { BreakReason } from "../../engine/breaks";
import { fa } from "../../design/persian";

export const BREAK_COPY: Record<BreakReason, { title: string; body: string; citation: Citation | null }> = {
  interval: {
    title: `${fa(EYE_BREAK_RULE.intervalMinutes)} دقیقه شد. چشمات یه استراحت می‌خوان.`,
    body: "۲۰ ثانیه یه جای دور رو نگاه کن، حدود ۶ متر اون‌طرف‌تر. قانون ۲۰-۲۰-۲۰ همینه.",
    citation: EYE_BREAK_RULE.citation,
  },
  blink: {
    title: "کم پلک می‌زنی (آزمایشی)",
    body: "پلک‌زدنت از اول این دوره کار نصف شده. ۲۰ ثانیه یه جای دور رو نگاه کن.",
    citation: EYE.blinkRateCitation,
  },
  tired: {
    title: "یه کم خسته به نظر میای (آزمایشی)",
    body: "چند بار خمیازه یا چشمای طولانی بسته دیدم. پاشو یه دوری بزن و از صفحه دور شو.",
    citation: null,
  },
  move: {
    title: `${fa(MOVE_BREAK.seatedMinutes)} دقیقه‌ست یه‌سره نشستی. پاشو یه کم راه برو.`,
    body: "یکی دو دقیقه از پشت میز پاشو: چند قدم راه برو، یه لیوان آب بخور یا یه کم بدنتو کش بده.",
    citation: MOVE_BREAK.citation,
  },
};

/** Break reminder in the owl's bubble (T042 / FR-013, spec 002 §2.6–2.8): the engine decides
 *  when it is due and counts the break only after 20 s of looking away; "got it" counts nothing. */
export function BreakMessage({ due }: { due: BreakReason }) {
  const c = BREAK_COPY[due];
  return (
    <>
      <strong>{c.title}</strong>
      <p>{c.body}</p>
      <p className="small muted">
        {due === "move"
          ? `وقتی ${fa(20)} ثانیه از جلوی دوربین بری، خودم ثبتش می‌کنم.`
          : `وقتی ${fa(20)} ثانیه از صفحه دور نگاه کنی یا از پشت میز پاشی، خودم استراحتو ثبت می‌کنم.`}
      </p>
      {c.citation && (
        <p className="xs muted">
          منبع: {c.citation.reference}،{" "}
          <a href={c.citation.url} target="_blank" rel="noreferrer">
            {c.citation.source}
          </a>
        </p>
      )}
    </>
  );
}
