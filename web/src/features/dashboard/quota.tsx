import { useEffect, useState } from "react";
import { api, type Quota } from "../../lib/api";
import { toPersianError } from "../../lib/errors";
import { fa, faDuration } from "../../design/persian";
import { OwlGuide } from "../../design/guide";
import { PanelError, PanelLoading } from "./panel-state";
import { useAuth } from "../auth/auth-context";

const NEAR_LIMIT_SEC = 1800;
const FREE_LIMIT_SEC = 43200;

function TierCard({
  name,
  limitFa,
  features,
  current,
  tag,
}: {
  name: string;
  limitFa: string;
  features: string[];
  current: boolean;
  tag?: string;
}) {
  return (
    <div className="tier" data-current={current || undefined}>
      <div className="tier-head">
        <strong>{name}</strong>
        {tag && <span className={current ? "chip chip-ok" : "chip"}>{tag}</span>}
      </div>
      <span className="small muted">{limitFa}</span>
      <ul className="tier-features">
        {features.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
    </div>
  );
}

/** Quota meter + plans (T046 / US6). No payment in this version, so Pro says "soon" instead of a dead button. */
export function QuotaPanel() {
  const [quota, setQuota] = useState<Quota | null>(null);
  const [error, setError] = useState<string | null>(null);
  const guest = useAuth().user?.guest ?? false;

  useEffect(() => {
    api
      .quota()
      .then(setQuota)
      .catch((e) => setError(toPersianError(e)));
  }, []);

  if (error) return <PanelError message={error} />;
  if (!quota) return <PanelLoading />;

  const remaining = Math.max(0, quota.limitSeconds - quota.usedSeconds);
  const pct = quota.limitSeconds > 0 ? Math.min(100, (quota.usedSeconds / quota.limitSeconds) * 100) : 0;
  const near = !quota.exhausted && remaining <= NEAR_LIMIT_SEC;
  const free = quota.limitSeconds <= FREE_LIMIT_SEC;

  return (
    <section className="card dash-card" aria-labelledby="quota-title">
      <div className="dash-card-head">
        <h2 id="quota-title">{guest ? "زمان پایشت" : "پایش این ماه"}</h2>
        <span className="small muted">
          {faDuration(remaining)} مونده از {faDuration(quota.limitSeconds)}
        </span>
      </div>
      <div
        className="meter"
        data-state={quota.exhausted ? "out" : undefined}
        role="meter"
        aria-label={guest ? "پایش استفاده‌شده" : "پایش استفاده‌شده‌ی این ماه"}
        aria-valuenow={quota.usedSeconds}
        aria-valuemin={0}
        aria-valuemax={quota.limitSeconds}
        aria-valuetext={`${faDuration(quota.usedSeconds)} از ${faDuration(quota.limitSeconds)}`}
      >
        <div className="meter-fill" style={{ inlineSize: `${pct}%` }} />
      </div>
      <p className="small muted">{faDuration(quota.usedSeconds)} ازش استفاده کردی.</p>

      {quota.exhausted && (
        <OwlGuide mood="shy" say="out" size={48}>
          <p>
            {guest
              ? "زمان پایشت تموم شد. همه‌ی داده‌های قبلیت سر جاشه."
              : "پایش این ماهت تموم شد. از اول ماه بعد دوباره می‌تونی جلسه شروع کنی. همه‌ی داده‌های قبلیت سر جاشه."}
          </p>
        </OwlGuide>
      )}
      {near && (
        <OwlGuide mood="watch" say="near" size={48}>
          <p>
            کمتر از {fa(Math.max(1, Math.round(remaining / 60)))} دقیقه از {guest ? "زمان پایشت" : "پایش این ماهت"}{" "}
            مونده.
          </p>
        </OwlGuide>
      )}

      {guest ? (
        <p className="small muted">هدیه‌ی نمایشگاه: {faDuration(quota.limitSeconds)} پایش رایگان، بدون ثبت‌نام.</p>
      ) : (
        <div className="tiers">
          <TierCard
            name="رایگان"
            limitFa={`${fa(12)} ساعت پایش در ماه`}
            features={["هشدار وضعیت بدن", "استراحت چشم", "تاریخچه و داشبورد"]}
            current={free}
            tag={free ? "طرح فعلیت" : undefined}
          />
          <TierCard
            name="حرفه‌ای"
            limitFa={`${fa(120)} ساعت پایش در ماه`}
            features={["همه‌ی امکانات رایگان", "ده برابر زمان پایش"]}
            current={!free}
            tag={free ? "به‌زودی" : "طرح فعلیت"}
          />
        </div>
      )}
    </section>
  );
}
