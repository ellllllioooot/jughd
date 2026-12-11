import { useEffect, useState } from "react";
import { api, type HealthSummary, type HealthTotals } from "../../lib/api";
import { toPersianError } from "../../lib/errors";
import { fa, faDuration } from "../../design/persian";
import { TrendChart, useChartWidth } from "./insights";
import { PanelError, PanelLoading } from "./panel-state";
import { Icon, type IconName } from "../../design/icons";

/* Health dashboard (spec 002 §2.5), from the per-minute numbers of the last 28 days.
   dataviz: KPIs as stat tiles; one series per chart, no legend; one axis; hover tooltip
   and a table view on every chart; text in text tokens, marks in --color-chart-1. */

const NONE = "هنوز نه";
const pct = (v: number | null) => (v === null ? NONE : `${fa(Math.round(v * 100))}٪`);

const KPIS: { label: string; icon: IconName; show: (t: HealthTotals) => string }[] = [
  { label: "زمان پایش", icon: "clock", show: (t) => faDuration(t.monitoredSec) },
  { label: "سهم وضعیت خوب", icon: "trend", show: (t) => pct(t.goodShare) },
  { label: "پلک‌زدن در دقیقه", icon: "blink", show: (t) => (t.blinkRate === null ? NONE : fa(Math.round(t.blinkRate))) },
  {
    label: "فاصله چشم تا صفحه",
    icon: "calibrate",
    show: (t) => (t.distanceCm === null ? NONE : `${fa(Math.round(t.distanceCm))} سانتی‌متر`),
  },
  { label: "استراحت چشم", icon: "rest", show: (t) => `${fa(t.eyeBreaks)} بار` },
];

// 0 = Sunday (server); the Persian week starts on Saturday
const WEEKDAY_FA = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];
const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5];

function Tile({ value, label, sub, icon }: { value: string; label: string; sub: string; icon: IconName }) {
  return (
    <div className="kpi">
      <div className="kpi-value">{value}</div>
      <div className="kpi-label">
        <Icon name={icon} size={18} />
        {label}
      </div>
      <div className="kpi-sub">{sub}</div>
    </div>
  );
}

/* ---- good-posture share per hour or weekday: columns, RTL (first slot on the right) ---- */

const H = 200;
const PLOT = { top: 12, bottom: H - 28, left: 8 };
const yAt = (share: number) => PLOT.top + (1 - share) * (PLOT.bottom - PLOT.top);

interface Column {
  key: number;
  name: string;
  axis: string | null; // axis label; null leaves the slot unlabeled
  short?: string; // axis label when slots are too narrow for the full one
  t: HealthTotals | undefined;
}

function ColumnChart({ columns, label }: { columns: Column[]; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [ref, W] = useChartWidth();
  const right = W - 44;
  const slot = (right - PLOT.left) / columns.length;
  const bw = Math.min(24, slot - 4);
  const cx = (i: number) => right - slot * (i + 0.5);
  const hov = hover === null ? null : columns[hover];

  return (
    <div ref={ref} className="chart" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label={label}>
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <g key={v}>
            <line x1={PLOT.left} x2={right} y1={yAt(v)} y2={yAt(v)} stroke="var(--color-border)" strokeWidth={1} />
            <text x={right + 8} y={yAt(v)} fill="var(--color-ink-muted)" fontSize={11} dominantBaseline="middle">
              {fa(v * 100)}٪
            </text>
          </g>
        ))}
        {columns.map((c, i) => {
          const share = c.t?.goodShare ?? null;
          const x0 = cx(i) - bw / 2;
          const x1 = cx(i) + bw / 2;
          const top = share === null ? PLOT.bottom : yAt(share);
          const r = Math.min(4, PLOT.bottom - top); // 4 px rounded data end, square at the baseline
          return (
            <g key={c.key}>
              {share !== null && (
                <path
                  d={`M${x0},${PLOT.bottom} V${top + r} Q${x0},${top} ${x0 + r},${top} H${x1 - r} Q${x1},${top} ${x1},${top + r} V${PLOT.bottom} Z`}
                  fill="var(--color-chart-1)"
                  opacity={hover === null || hover === i ? 1 : 0.6}
                />
              )}
              {c.axis !== null && (
                <text x={cx(i)} y={H - 10} fill="var(--color-ink-muted)" fontSize={11} textAnchor="middle">
                  {slot < 48 && c.short ? c.short : c.axis}
                </text>
              )}
              {/* hit target: the whole slot, bigger than the mark */}
              <rect
                x={cx(i) - slot / 2}
                y={PLOT.top}
                width={slot}
                height={PLOT.bottom - PLOT.top}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
              />
            </g>
          );
        })}
      </svg>

      {hov && hover !== null && (
        <div className="chart-tip" style={{ left: `${(cx(hover) / W) * 100}%` }}>
          {hov.t ? `${hov.name}: وضعیت خوب ${pct(hov.t.goodShare)} از ${faDuration(hov.t.monitoredSec)}` : `${hov.name}: داده‌ای نیست`}
        </div>
      )}

      <details className="chart-table">
        <summary>جدول عددها</summary>
        <table>
          <thead>
            <tr>
              <th>زمان</th>
              <th>سهم وضعیت خوب</th>
              <th>زمان پایش</th>
            </tr>
          </thead>
          <tbody>
            {columns
              .filter((c) => c.t)
              .map((c) => (
                <tr key={c.key}>
                  <td>{c.name}</td>
                  <td>{pct(c.t!.goodShare)}</td>
                  <td>{faDuration(c.t!.monitoredSec)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

/** y-axis top for a daily trend: a multiple of 20 so the quarter gridlines stay whole */
const niceMax = (values: number[], floor: number) => Math.max(floor, Math.ceil(Math.max(...values) / 20) * 20);

function DailyTrend({
  points,
  label,
  column,
  unit,
  floor,
  empty,
}: {
  points: { date: string; value: number | null }[];
  label: string;
  column: string;
  unit: string;
  floor: number;
  empty: string;
}) {
  const data = points.filter((p): p is { date: string; value: number } => p.value !== null);
  if (data.length === 0) return <p className="small muted">{empty}</p>;
  return (
    <TrendChart data={data} label={label} column={column} unit={unit} max={niceMax(data.map((d) => d.value), floor)} />
  );
}

export function HealthPanel() {
  const [h, setH] = useState<HealthSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.healthSummary().then(
      (s) => !cancelled && setH(s),
      (e) => !cancelled && setError(toPersianError(e))
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) return <PanelError message={error} />;
  if (!h) return <PanelLoading />;
  if (h.days.length === 0) {
    return (
      <section className="card dash-card">
        <h2>چشم‌ها و نشستن</h2>
        <p className="small muted">هنوز دقیقه‌ای پایش نشده. بعد از اولین جلسه، الگوهات اینجا میاد</p>
      </section>
    );
  }

  const { current, previous } = h.week;
  const fs = h.firstSlouch;
  const byHour = new Map(h.byHour.map((x) => [x.hour, x]));
  const byDay = new Map(h.byWeekday.map((x) => [x.weekday, x]));

  return (
    <div className="stack">
      <section className="card dash-card">
        <h2>این هفته و هفته‌ی قبل</h2>
        <div className="kpis">
          {KPIS.map((k) => (
            <Tile key={k.label} icon={k.icon} value={k.show(current)} label={k.label} sub={`هفته‌ی قبل: ${k.show(previous)}`} />
          ))}
          <Tile
            value={fs.medianMin === null ? NONE : `${fa(fs.medianMin)} دقیقه`}
            label="تا اولین کج‌نشستن (میانه)"
            icon="history"
            sub={
              fs.sessions === 0
                ? "هنوز جلسه‌ای نداشتی"
                : `توی ${fa(fs.withSlouch)} تا از ${fa(fs.sessions)} جلسه‌ی ${fa(28)} روز اخیر`
            }
          />
        </div>
        <p className="small muted">
          «این هفته» یعنی {fa(7)} روز اخیر. استراحت چشم وقتی ثبت می‌شه که دست‌کم {fa(20)} ثانیه از صفحه دور نگاه کنی
          یا از پشت میز بلند شی
        </p>
      </section>

      <section className="card dash-card">
        <h2>وضعیت خوب در ساعت‌های روز</h2>
        <ColumnChart
          label={`سهم وضعیت خوب در هر ساعت روز، ${fa(28)} روز اخیر`}
          columns={Array.from({ length: 24 }, (_, hr) => ({
            key: hr,
            name: `ساعت ${fa(hr)}`,
            axis: hr % 3 === 0 ? fa(hr) : null,
            t: byHour.get(hr),
          }))}
        />
      </section>

      <section className="card dash-card">
        <h2>وضعیت خوب در روزهای هفته</h2>
        <ColumnChart
          label={`سهم وضعیت خوب در هر روز هفته، ${fa(28)} روز اخیر`}
          columns={WEEK_ORDER.map((d) => ({
            key: d,
            name: WEEKDAY_FA[d],
            axis: WEEKDAY_FA[d],
            short: WEEKDAY_FA[d][0], // ش ی د س چ پ ج, as Persian calendars abbreviate
            t: byDay.get(d),
          }))}
        />
      </section>

      <section className="card dash-card">
        <h2>پلک‌زدن در دقیقه</h2>
        <DailyTrend
          points={h.days.map((d) => ({ date: d.date, value: d.blinkRate }))}
          label="روند پلک‌زدن در دقیقه، ۲۸ روز اخیر"
          column="پلک‌زدن در دقیقه"
          unit=" بار"
          floor={20}
          empty="پلک‌ها فقط وقتی شمرده می‌شن که مدل چهره روشن باشه و پردازش به اندازه‌ی کافی سریع باشه. هنوز داده‌ای نیست"
        />
      </section>

      <section className="card dash-card">
        <h2>فاصله چشم تا صفحه</h2>
        <DailyTrend
          points={h.days.map((d) => ({ date: d.date, value: d.distanceCm }))}
          label="روند فاصله چشم تا صفحه، ۲۸ روز اخیر"
          column="فاصله (سانتی‌متر)"
          unit=" سانتی‌متر"
          floor={80}
          empty="فاصله فقط با مدل چهره اندازه گرفته می‌شه. هنوز داده‌ای نیست"
        />
      </section>
    </div>
  );
}
