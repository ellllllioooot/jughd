import { fa, faDuration } from "../../design/persian";
import type { EyeStats } from "../../engine/face";
import { EYE } from "../../engine/thresholds";

const MIN_CLASSIFIED = 10; // fewer classified blinks than this: the incomplete share is noise

const note = { color: "var(--color-ink-muted)", fontSize: "var(--text-sm)" } as const;

/** End-of-session eye metrics (spec 002 §1.8). Measurements only: no "blink more" advice. */
export function EyeSummary({ stats }: { stats: EyeStats }) {
  const rate = stats.blinkRatePerMin;
  return (
    <div className="stack">
      <h3>چشم‌ها و فاصله از صفحه</h3>
      <ul>
        <li>
          پلک‌زدن:{" "}
          {rate !== null
            ? `${fa(Math.round(rate))} بار در دقیقه`
            : "اندازه‌گیری نشد (صورت کمتر از یک دقیقه دیده شد یا تصویر دوربین کند بود)"}
        </li>
        {rate !== null && stats.classifiedBlinks >= MIN_CLASSIFIED && (
          <li>
            پلک‌زدن ناقص (آزمایشی):{" "}
            {fa(Math.round((100 * stats.incompleteBlinks) / stats.classifiedBlinks))}٪ از پلک‌ها
          </li>
        )}
        {stats.meanDistanceCm !== null && (
          <li>میانگین فاصله تا صفحه (تخمینی): حدود {fa(Math.round(stats.meanDistanceCm))} سانتی‌متر</li>
        )}
        {stats.tooCloseMs >= 1000 && (
          <li>
            زمان نزدیک‌تر از {fa(EYE.tooCloseCm)} سانتی‌متر: {faDuration(Math.round(stats.tooCloseMs / 1000))}
          </li>
        )}
      </ul>
      <p style={note}>
        هنگام کار با صفحه، پلک‌زدن معمولاً چند برابر کمتر از حالت استراحت است (
        <a href={EYE.blinkRateCitation.url} target="_blank" rel="noreferrer">
          Patel و همکاران، {fa(1991)}
        </a>
        ) و پلک‌های ناقص بیشتر می‌شوند (
        <a href={EYE.incompleteBlinkCitation.url} target="_blank" rel="noreferrer">
          Chu و همکاران، {fa(2014)}
        </a>
        ). فاصله کمتر از حدود {fa(EYE.tooCloseCm)} سانتی‌متر با خستگی چشم بیشتری همراه است (
        <a href={EYE.tooCloseCitation.url} target="_blank" rel="noreferrer">
          Jaschinski-Kruza، {fa(1991)}
        </a>
        ).
      </p>
      <p style={note}>
        این اعداد از تصویر دوربین تخمین زده شده‌اند و تشخیص پزشکی نیستند. فاصله بسته به دوربین
        ممکن است تا حدود یک‌چهارم خطا داشته باشد. اگر درد، خشکی یا تاری دید دارید، با پزشک یا
        بینایی‌سنج مشورت کنید.
      </p>
    </div>
  );
}
