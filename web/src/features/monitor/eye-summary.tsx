import { fa, faDuration } from "../../design/persian";
import type { EyeStats } from "../../engine/face";
import { EYE } from "../../engine/thresholds";

const MIN_CLASSIFIED = 10; // fewer classified blinks than this: the incomplete share is noise

/** End-of-session eye metrics (spec 002 §1.8). Measurements only: no "blink more" advice. */
export function EyeSummary({ stats }: { stats: EyeStats }) {
  const rate = stats.blinkRatePerMin;
  return (
    <div className="stack-sm">
      <h3>چشم‌ها و فاصله از صفحه</h3>
      <ul className="stack-sm eye-list">
        <li>
          پلک‌زدن:{" "}
          {rate !== null
            ? `${fa(Math.round(rate))} بار در دقیقه`
            : "اندازه نگرفتم (صورتت کمتر از یه دقیقه دیده شد یا تصویر دوربین کند بود)"}
        </li>
        {rate !== null && stats.classifiedBlinks >= MIN_CLASSIFIED && (
          <li>
            پلک‌زدن ناقص (آزمایشی):{" "}
            {fa(Math.round((100 * stats.incompleteBlinks) / stats.classifiedBlinks))}٪ از پلک‌ها
          </li>
        )}
        {stats.meanDistanceCm !== null && (
          <li>میانگین فاصله تا صفحه (تخمینی): حدود {fa(Math.round(stats.meanDistanceCm))} سانت</li>
        )}
        {stats.tooCloseMs >= 1000 && (
          <li>
            زمان نزدیک‌تر از {fa(EYE.tooCloseCm)} سانت: {faDuration(Math.round(stats.tooCloseMs / 1000))}
          </li>
        )}
      </ul>
      <p className="small muted">
        موقع کار با صفحه، پلک‌زدن معمولاً چند برابر کمتر از حالت استراحته (
        <a href={EYE.blinkRateCitation.url} target="_blank" rel="noreferrer">
          Patel و همکاران، {fa(1991)}
        </a>
        ) و پلک‌های ناقص بیشتر می‌شن (
        <a href={EYE.incompleteBlinkCitation.url} target="_blank" rel="noreferrer">
          Chu و همکاران، {fa(2014)}
        </a>
        ). فاصله‌ی کمتر از حدود {fa(EYE.tooCloseCm)} سانت با خستگی چشم بیشتری همراهه (
        <a href={EYE.tooCloseCitation.url} target="_blank" rel="noreferrer">
          Jaschinski-Kruza، {fa(1991)}
        </a>
        ).
      </p>
      <p className="small muted">
        این عددها رو از تصویر دوربین تخمین زدم و تشخیص پزشکی نیستن. فاصله بسته به دوربین ممکنه تا حدود
        یک‌چهارم خطا داشته باشه. اگه درد، خشکی یا تاری دید داری، با پزشک یا بینایی‌سنج مشورت کن.
      </p>
    </div>
  );
}
