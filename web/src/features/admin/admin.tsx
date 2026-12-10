import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { api, type AdminOverview } from "../../lib/api";
import { toPersianError } from "../../lib/errors";
import { CATEGORY_FA } from "../../lib/messages";
import { faDuration } from "../../design/persian";
import { Owl } from "../../design/owl";
import { useAuth } from "../auth/auth-context";
import { faDate } from "../dashboard/insights";
import { PanelError, PanelLoading } from "../dashboard/panel-state";
import "../dashboard/dashboard.css";
import "./admin.css";

const n = (x: number, digits = 0) => x.toLocaleString("fa-IR", { maximumFractionDigits: digits });
const pct = (part: number, whole: number) => (whole > 0 ? `${n(Math.round((100 * part) / whole))}٪` : "-");

const RANGES: [number, string][] = [
  [0, "همه"],
  [1, "۲۴ ساعت"],
  [7, "۷ روز"],
  [30, "۳۰ روز"],
];

const FUNNEL_FA: Record<string, string> = {
  opened: "QR رو باز کرد",
  tapped: "زد روی شروع",
  started: "حساب مهمون ساخته شد",
  camera: "دوربین رو اجازه داد",
  engine: "مدل بالا اومد",
  calibrated: "کالیبره کرد",
  session: "جلسه شروع کرد",
  monitored5: "۵ دقیقه یا بیشتر پایش شد",
  returned: "یه روز دیگه هم برگشت",
};

const STUCK_FA: Record<string, string> = {
  returned: "روز بعد هم برگشت",
  used: "استفاده کرد (۵ دقیقه به بالا)",
  short_session: "جلسه‌ی زیر ۵ دقیقه",
  no_session: "کالیبره کرد، جلسه نگرفت",
  calibration_failed: "کالیبراسیون جواب نداد",
  no_calibration: "مدل اومد، کالیبره نکرد",
  model_failed: "مدل خطا داد",
  model_not_loaded: "دوربین باز شد، مدل نیومد",
  camera_NotAllowedError: "اجازه‌ی دوربین رو نداد",
  camera_NotFoundError: "دوربین پیدا نشد",
  camera_NotReadableError: "دوربین دست برنامه‌ی دیگه بود",
  no_camera: "به دوربین نرسید",
};
const stuckFa = (key: string) => STUCK_FA[key] ?? `خطای دوربین: ${key.replace(/^camera_/, "")}`;

const MINUTES_FA: Record<string, string> = {
  "<1": "زیر ۱ دقیقه",
  "1-5": "۱ تا ۵ دقیقه",
  "5-15": "۵ تا ۱۵ دقیقه",
  "15-30": "۱۵ تا ۳۰ دقیقه",
  "30-60": "۳۰ تا ۶۰ دقیقه",
  "60+": "بیشتر از یه ساعت",
};

const NOTIFY_FA: Record<string, string> = { granted: "اجازه داد", denied: "رد کرد", default: "جواب نداد" };
const KIND_FA: Record<string, string> = { phone: "گوشی", tablet: "تبلت", desktop: "دسکتاپ" };
const deviceFa = (d: string) => d.replace(/^\w+/, (k) => KIND_FA[k] ?? k);

const when = (iso: string) =>
  new Date(iso).toLocaleString("fa-IR", {
    timeZone: "Asia/Tehran",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

type Bar = { label: string; value: number; text: string; hint?: string };

/** One series, one hue: bar length is value / of, the number sits beside it. */
function Bars({ rows, of, name }: { rows: Bar[]; of: number; name: string }) {
  if (!rows.length) return <p className="muted small">هنوز داده‌ای نیست.</p>;
  return (
    <ul className="adm-bars" aria-label={name}>
      {rows.map((r) => (
        <li key={r.label} className="adm-bar" title={r.hint ?? `${r.label}: ${r.text}`}>
          <span className="adm-bar-label">{r.label}</span>
          <span className="adm-bar-track" aria-hidden>
            <i style={{ inlineSize: `${of > 0 ? Math.min(100, (100 * r.value) / of) : 0}%` }} />
          </span>
          <span className="adm-bar-value num">{r.text}</span>
        </li>
      ))}
    </ul>
  );
}

function Card({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="card dash-card">
      <div className="dash-card-head">
        <h2>{title}</h2>
      </div>
      {children}
      {note && <p className="xs muted adm-note">{note}</p>}
    </section>
  );
}

function Overview() {
  const [days, setDays] = useState(0);
  const [source, setSource] = useState("");
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const load = () =>
      api
        .adminOverview(days, source)
        .then((d) => {
          if (!live) return;
          setData(d);
          setError(null);
        })
        .catch((e) => live && setError(toPersianError(e)));
    load();
    // during the expo the page stays open on a laptop at the booth
    const timer = setInterval(load, 60_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [days, source]);

  const count = (key: string) => data?.funnel.find((f) => f.key === key)?.count ?? 0;
  const guests = count("started");

  return (
    <main className="page dash adm">
      <header className="dash-head">
        <Owl size={56} />
        <div className="dash-head-title">
          <h1>آمار نمایشگاه</h1>
          <p className="muted">کی QR رو اسکن کرد، تا کجا رفت و کجا ول کرد. هر دقیقه خودش تازه می‌شه.</p>
        </div>
      </header>

      <div className="adm-filters">
        <div className="adm-range" role="group" aria-label="بازه">
          {RANGES.map(([d, label]) => (
            <button
              key={d}
              type="button"
              className="btn btn-sm"
              aria-pressed={days === d}
              onClick={() => setDays(d)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="adm-source">
          <span className="small muted">منبع</span>
          <select className="input" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">همه</option>
            {data?.sources
              .filter((s) => s.source)
              .map((s) => (
                <option key={s.source} value={s.source}>
                  {s.source} ({n(s.guests)})
                </option>
              ))}
          </select>
        </label>
      </div>

      {error && <PanelError message={error} />}
      {!data ? (
        !error && <PanelLoading />
      ) : (
        <>
          <section className="card kpis" aria-label="خلاصه">
            <Kpi label="اسکن QR" value={n(data.visitors.opened)} sub="مرورگر جدا صفحه‌ی نمایشگاه رو باز کرد" />
            <Kpi label="مهمون" value={n(guests)} sub={`${n(data.visitors.tapped)} نفر زدن روی شروع`} />
            <Kpi label="جلسه گرفتن" value={n(count("session"))} sub={`${pct(count("session"), guests)} از مهمون‌ها`} />
            <Kpi
              label="ساعت پایش"
              value={n(data.usage.monitoredSec / 3600, 1)}
              sub={`${n(data.usage.sessions)} جلسه`}
            />
            <Kpi
              label="میانه‌ی پایش"
              value={data.usage.medianMinutes === null ? "-" : `${n(data.usage.medianMinutes)} دقیقه`}
              sub="بین اونایی که جلسه داشتن"
            />
            <Kpi
              label="کل حساب‌ها"
              value={n(data.totals.guests + data.totals.registered)}
              sub={`${n(data.totals.guests)} مهمون، ${n(data.totals.registered)} ثبت‌نامی (بدون فیلتر)`}
            />
          </section>

          <Card
            title="قیف: هر مرحله چند نفر رسیدن"
            note="دو ردیف اول مرورگرها رو می‌شمره و بقیه حساب‌های مهمون رو. درصد نسبت به ردیف اوله."
          >
            {(() => {
              const steps = [
                { key: "opened", count: data.visitors.opened },
                { key: "tapped", count: data.visitors.tapped },
                ...data.funnel,
              ];
              const top = Math.max(...steps.map((s) => s.count));
              return (
                <Bars
                  name="قیف"
                  of={top}
                  rows={steps.map((s, i) => ({
                    label: FUNNEL_FA[s.key] ?? s.key,
                    value: s.count,
                    text: `${n(s.count)} · ${pct(s.count, steps[0].count || top)}`,
                    hint:
                      i > 0
                        ? `${FUNNEL_FA[s.key]}: ${n(s.count)}، ${n(Math.max(0, steps[i - 1].count - s.count))} نفر از مرحله‌ی قبل جا موندن`
                        : undefined,
                  }))}
                />
              );
            })()}
          </Card>

          <Card title="کجا موندن" note="آخرین مرحله‌ای که هر مهمون بهش رسید.">
            <Bars
              name="کجا موندن"
              of={guests}
              rows={data.stuck.map((s) => ({
                label: stuckFa(s.key),
                value: s.count,
                text: `${n(s.count)} · ${pct(s.count, guests)}`,
              }))}
            />
          </Card>

          <div className="adm-grid">
            <Card title="تا کدوم پاپ‌آپ خوندن" note="از بین اونایی که QR رو باز کردن.">
              <Bars
                name="پاپ‌آپ‌ها"
                of={data.visitors.opened}
                rows={data.visitors.introSteps.map((s) => ({
                  label: `پاپ‌آپ ${n(s.step + 1)}`,
                  value: s.visitors,
                  text: `${n(s.visitors)} · ${pct(s.visitors, data.visitors.opened)}`,
                }))}
              />
            </Card>

            <Card title="چقدر پایش شدن" note="فقط مهمون‌هایی که جلسه داشتن.">
              {(() => {
                const total = data.minutes.reduce((s, m) => s + m.count, 0);
                return (
                  <Bars
                    name="مدت پایش"
                    of={total}
                    rows={
                      total
                        ? data.minutes.map((m) => ({
                            label: MINUTES_FA[m.bucket] ?? m.bucket,
                            value: m.count,
                            text: `${n(m.count)} · ${pct(m.count, total)}`,
                          }))
                        : []
                    }
                  />
                );
              })()}
            </Card>

            <Card
              title="سهم هر حالت از زمان پایش"
              note="چند حالت می‌تونن با هم باشن، برای همین جمعشون ۱۰۰ نمی‌شه."
            >
              <Bars
                name="سهم حالت‌ها"
                of={1}
                rows={
                  data.usage.share
                    ? (
                        [
                          ["good", "صاف"],
                          ["neck", CATEGORY_FA.NECK],
                          ["shoulder", CATEGORY_FA.SHOULDER],
                          ["slouch", CATEGORY_FA.SLOUCH],
                          ["lean", CATEGORY_FA.LEAN],
                        ] as const
                      ).map(([k, label]) => ({
                        label,
                        value: data.usage.share![k],
                        text: pct(data.usage.share![k], 1),
                      }))
                    : []
                }
              />
            </Card>

            <Card title="اجازه‌ی اعلان">
              {(() => {
                const total = data.notify.reduce((s, x) => s + x.count, 0);
                return (
                  <Bars
                    name="اجازه‌ی اعلان"
                    of={total}
                    rows={data.notify.map((x) => ({
                      label: NOTIFY_FA[x.key] ?? x.key,
                      value: x.count,
                      text: `${n(x.count)} · ${pct(x.count, total)}`,
                    }))}
                  />
                );
              })()}
            </Card>
          </div>

          <Card
            title="هشدارها"
            note="درست و اشتباه همون جوابیه که خود کاربر به هشدار داد. سهم اشتباه از بین هشدارهای جواب‌داده‌ست."
          >
            {data.alerts.length === 0 ? (
              <p className="muted small">هنوز هشداری نیست.</p>
            ) : (
              <div className="adm-table">
                <table>
                  <thead>
                    <tr>
                      <th>دسته</th>
                      <th>تعداد</th>
                      <th>در هر ساعت</th>
                      <th>درست</th>
                      <th>اشتباه</th>
                      <th>سهم اشتباه</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.alerts.map((a) => (
                      <tr key={a.category}>
                        <td>{CATEGORY_FA[a.category] ?? a.category}</td>
                        <td className="num">{n(a.total)}</td>
                        <td className="num">{a.perHour === null ? "-" : n(a.perHour, 1)}</td>
                        <td className="num">{n(a.real)}</td>
                        <td className="num">{n(a.false)}</td>
                        <td className="num">{pct(a.false, a.real + a.false)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card
            title="دستگاه‌ها"
            note="بارگذاری یعنی از باز شدن دوربین تا آماده شدن مدل. فریم میانه‌ی ۳۰ ثانیه‌ی اول پایشه."
          >
            {data.devices.length === 0 ? (
              <p className="muted small">هنوز داده‌ای نیست.</p>
            ) : (
              <div className="adm-table">
                <table>
                  <thead>
                    <tr>
                      <th>دستگاه</th>
                      <th>مهمون</th>
                      <th>کالیبره</th>
                      <th>جلسه</th>
                      <th>بارگذاری</th>
                      <th>GPU</th>
                      <th>فریم بر ثانیه</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.devices.map((d) => (
                      <tr key={d.device}>
                        <td dir="auto">{deviceFa(d.device)}</td>
                        <td className="num">{n(d.guests)}</td>
                        <td className="num">{pct(d.calibrated, d.guests)}</td>
                        <td className="num">{pct(d.session, d.guests)}</td>
                        <td className="num">{d.loadMs === null ? "-" : `${n(d.loadMs / 1000, 1)} ثانیه`}</td>
                        <td className="num">{d.gpu === null ? "-" : pct(d.gpu, 1)}</td>
                        <td className="num">{d.fps === null ? "-" : n(d.fps, 1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="روز به روز">
            {data.daily.length === 0 ? (
              <p className="muted small">هنوز داده‌ای نیست.</p>
            ) : (
              <div className="adm-table">
                <table>
                  <thead>
                    <tr>
                      <th>روز</th>
                      <th>اسکن QR</th>
                      <th>مهمون</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.daily.map((d) => (
                      <tr key={d.day}>
                        <td>{faDate(d.day)}</td>
                        <td className="num">{n(d.scans)}</td>
                        <td className="num">{n(d.guests)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="آخرین مهمون‌ها" note="۱۰۰ تای آخر. ستون هشدار: کل هشدارها و توی پرانتز اونایی که کاربر گفت اشتباهه.">
            {data.recent.length === 0 ? (
              <p className="muted small">هنوز مهمونی نیومده.</p>
            ) : (
              <div className="adm-table">
                <table>
                  <thead>
                    <tr>
                      <th>اومد</th>
                      <th>آخرین بار</th>
                      <th>منبع</th>
                      <th>دستگاه</th>
                      <th>کجا موند</th>
                      <th>پایش</th>
                      <th>جلسه</th>
                      <th>هشدار</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent.map((r) => (
                      <tr key={r.id}>
                        <td className="num">{when(r.createdAt)}</td>
                        <td className="num">{when(r.lastAt)}</td>
                        <td dir="auto">{r.source ?? "-"}</td>
                        <td dir="auto">{deviceFa(r.device)}</td>
                        <td>{stuckFa(r.stuck)}</td>
                        <td className="num">{r.monitoredSec ? faDuration(r.monitoredSec) : "-"}</td>
                        <td className="num">{n(r.sessions)}</td>
                        <td className="num">
                          {n(r.alerts)}
                          {r.falseAlerts > 0 && ` (${n(r.falseAlerts)})`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </main>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="kpi">
      <span className="kpi-label small">{label}</span>
      <span className="kpi-value">{value}</span>
      <span className="kpi-sub">{sub}</span>
    </div>
  );
}

export default function AdminPage() {
  const { user } = useAuth();
  if (!user?.admin) return <Navigate to="/dashboard" replace />;
  return <Overview />;
}
