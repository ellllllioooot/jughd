import { useEffect, useState } from "react";
import { api, type HealthSummary, type HealthTotals } from "../../lib/api";
import { toPersianError } from "../../lib/errors";
import { fa, faDuration } from "../../design/persian";
import { TrendChart } from "./insights";

/* Health dashboard (spec 002 §2.5), from the per-minute numbers of the last 28 days.
   dataviz: KPIs as stat tiles; one series per chart, no legend; one axis; hover tooltip
   and a table view on every chart; text in text tokens, marks in --color-chart-1. */

const pct = (v: number | null) => (v === null ? "—" : `${fa(Math.round(v * 100))}٪`);

const KPIS: { label: string; show: (t: HealthTotals) => string }[] = [
  { label: "زمان پایش", show: (t) => faDuration(t.monitoredSec) },
  { label: "سهم وضعیت خوب", show: (t) => pct(t.goodShare) },
  { label: "پلک‌زدن در دقیقه", show: (t) => (t.blinkRate === null ? "—" : fa(Math.round(t.blinkRate))) },
  {
    label: "فاصله چشم تا صفحه",
    show: (t) => (t.distanceCm === null ? "—" : `${fa(Math.round(t.distanceCm))} سانتی‌متر`),
  },
  { label: "استراحت چشم", show: (t) => `${fa(t.eyeBreaks)} بار` },
];

// 0 = Sunday (server); the Persian week starts on Saturday
const WEEKDAY_FA = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];
const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5];

const muted = { color: "var(--color-ink-muted)", fontSize: "var(--text-sm)" } as const;

function Tile({ value, label, sub }: { value: string; label: string; sub: string }) {
  return (
    <div>
      <div style={{ fontSize: "var(--text-2xl)", fontWeight: 700, lineHeight: 1.3 }}>{value}</div>
      <div style={{ color: "var(--color-ink-muted)" }}>{label}</div>
      <div style={muted}>{sub}</div>
    </div>
  );
}

/* ---- good-posture share per hour or weekday: columns, RTL (first slot on the right) ---- */

const W = 640;
const H = 200;
const PLOT = { top: 12, bottom: H - 28, left: 8, right: W - 44 };
const yAt = (share: number) => PLOT.top + (1 - share) * (PLOT.bottom - PLOT.top);

interface Column {
  key: number;
  name: string;
  axis: string | null; // axis label; null leaves the slot unlabeled
  t: HealthTotals | undefined;
}

function ColumnChart({ columns, label }: { columns: Column[]; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const slot = (PLOT.right - PLOT.left) / columns.length;
  const bw = Math.min(24, slot - 4);
  const cx = (i: number) => PLOT.right - slot * (i + 0.5);
  const hov = hover === null ? null : columns[hover];

  return (
    <div style={{ position: "relative" }} onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block", direction: "ltr" }} role="img" aria-label={label}>
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <g key={v}>
            <line x1={PLOT.left} x2={PLOT.right} y1={yAt(v)} y2={yAt(v)} stroke="var(--color-border)" strokeWidth={1} />
            <text x={PLOT.right + 8} y={yAt(v)} fill="var(--color-ink-muted)" fontSize={11} dominantBaseline="middle">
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
                  {c.axis}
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
        <div
          style={{
            position: "absolute",
            left: `${(cx(hover) / W) * 100}%`,
            top: 4,
            transform: "translateX(-50%)",
            background: "var(--color-surface-2)",
            border: "1px solid var(--color-border)",
            borderRadius: "var(--radius-sm)",
            padding: "var(--space-1) var(--space-2)",
            fontSize: "var(--text-xs)",
            whiteSpace: "nowrap",
            pointerEvents: "none",
          }}
        >
          {hov.t ? `${hov.name} — وضعیت خوب ${pct(hov.t.goodShare)} از ${faDuration(hov.t.monitoredSec)}` : `${hov.name} — بدون داده`}
        </div>
      )}

      <details style={{ marginTop: "var(--space-3)" }}>
        <summary style={{ cursor: "pointer", color: "var(--color-ink-muted)" }}>نمایش جدول داده‌ها</summary>
        <table style={{ width: "100%", marginTop: "var(--space-2)", fontSize: "var(--text-sm)" }}>
          <thead>
            <tr>
              <th style={{ textAlign: "start" }}>زمان</th>
              <th style={{ textAlign: "start" }}>سهم وضعیت خوب</th>
              <th style={{ textAlign: "start" }}>زمان پایش</th>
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
  if (data.length === 0) return <p style={muted}>{empty}</p>;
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

  if (error) return <p style={{ color: "var(--color-danger)" }}>{error}</p>;
  if (!h) return <p>در حال بارگذاری…</p>;
  if (h.days.length === 0) {
    return (
      <section className="card stack">
        <h2 style={{ margin: 0 }}>سلامت چشم و وضعیت</h2>
        <p>هنوز دقیقه‌ای پایش نشده است؛ پس از اولین جلسه، الگوهای شما اینجا نمایش داده می‌شود.</p>
      </section>
    );
  }

  const { current, previous } = h.week;
  const fs = h.firstSlouch;
  const byHour = new Map(h.byHour.map((x) => [x.hour, x]));
  const byDay = new Map(h.byWeekday.map((x) => [x.weekday, x]));

  return (
    <div className="stack">
      <section className="card stack">
        <h2 style={{ margin: 0 }}>این هفته در برابر هفته قبل</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-6)" }}>
          {KPIS.map((k) => (
            <Tile key={k.label} value={k.show(current)} label={k.label} sub={`هفته قبل: ${k.show(previous)}`} />
          ))}
          <Tile
            value={fs.medianMin === null ? "—" : `${fa(fs.medianMin)} دقیقه`}
            label="زمان تا اولین وضعیت نامناسب (میانه)"
            sub={
              fs.sessions === 0
                ? "هنوز جلسه‌ای ثبت نشده است"
                : `در ${fa(fs.withSlouch)} جلسه از ${fa(fs.sessions)} جلسهٔ ۲۸ روز اخیر`
            }
          />
        </div>
        <p style={muted}>
          «این هفته» یعنی ۷ روز اخیر. استراحت چشم وقتی ثبت می‌شود که دست‌کم ۲۰ ثانیه از صفحه دور نگاه کنید یا از
          پشت میز بلند شوید.
        </p>
      </section>

      <section className="card stack">
        <h2 style={{ margin: 0 }}>وضعیت خوب در ساعت‌های روز</h2>
        <ColumnChart
          label="سهم وضعیت خوب در هر ساعت روز، ۲۸ روز اخیر"
          columns={Array.from({ length: 24 }, (_, hr) => ({
            key: hr,
            name: `ساعت ${fa(hr)}`,
            axis: hr % 3 === 0 ? fa(hr) : null,
            t: byHour.get(hr),
          }))}
        />
      </section>

      <section className="card stack">
        <h2 style={{ margin: 0 }}>وضعیت خوب در روزهای هفته</h2>
        <ColumnChart
          label="سهم وضعیت خوب در هر روز هفته، ۲۸ روز اخیر"
          columns={WEEK_ORDER.map((d) => ({ key: d, name: WEEKDAY_FA[d], axis: WEEKDAY_FA[d], t: byDay.get(d) }))}
        />
      </section>

      <section className="card stack">
        <h2 style={{ margin: 0 }}>پلک‌زدن در دقیقه</h2>
        <DailyTrend
          points={h.days.map((d) => ({ date: d.date, value: d.blinkRate }))}
          label="روند پلک‌زدن در دقیقه، ۲۸ روز اخیر"
          column="پلک‌زدن در دقیقه"
          unit=" بار"
          floor={20}
          empty="پلک‌زدن فقط با مدل چهره و سرعت پردازش کافی شمرده می‌شود؛ هنوز داده‌ای نیست."
        />
      </section>

      <section className="card stack">
        <h2 style={{ margin: 0 }}>فاصله چشم تا صفحه</h2>
        <DailyTrend
          points={h.days.map((d) => ({ date: d.date, value: d.distanceCm }))}
          label="روند فاصله چشم تا صفحه، ۲۸ روز اخیر"
          column="فاصله (سانتی‌متر)"
          unit=" سانتی‌متر"
          floor={80}
          empty="فاصله فقط با مدل چهره اندازه‌گیری می‌شود؛ هنوز داده‌ای نیست."
        />
      </section>
    </div>
  );
}
