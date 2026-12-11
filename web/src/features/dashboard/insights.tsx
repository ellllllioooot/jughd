import { useEffect, useRef, useState } from "react";
import { api, type DashboardSummary } from "../../lib/api";
import { toPersianError } from "../../lib/errors";
import {
  EXERCISES,
  TIPS,
  rankByAlertMix,
  type ContentCategory,
  type ContentRecord,
} from "../../content";
import { fa } from "../../design/persian";
import { PanelError, PanelLoading } from "./panel-state";
import { Icon } from "../../design/icons";
import "./dashboard.css";

/* ---- trend chart (dataviz: single series, no legend; hover crosshair+tooltip;
   RTL time flows right→left; text in text tokens, marks in --color-chart-1) ---- */

const H = 220;

/** The chart's drawn width in CSS px. Drawing the viewBox at that width keeps 11px labels 11px on a phone. */
export function useChartWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export function faDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("fa-IR", {
    month: "short",
    day: "numeric",
    timeZone: "UTC", // the date string is already local; don't shift it by the browser offset
  });
}

export function TrendChart({
  data,
  label,
  column,
  max = 100,
  unit = "",
}: {
  data: { date: string; value: number }[];
  label: string;
  column: string;
  /** top of the y axis; a multiple of 4 keeps the gridline labels whole */
  max?: number;
  unit?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [ref, W] = useChartWidth();
  const n = data.length;
  const PLOT = { top: 12, bottom: H - 32, left: 8, right: W - 48 };
  const xAt = (i: number) =>
    n === 1 ? (PLOT.left + PLOT.right) / 2 : PLOT.right - (i / (n - 1)) * (PLOT.right - PLOT.left);
  const yAt = (v: number) => PLOT.top + (1 - v / max) * (PLOT.bottom - PLOT.top);

  const ticks = n <= 4 ? data.map((_, i) => i) : [0, Math.round((n - 1) / 3), Math.round((2 * (n - 1) / 3)), n - 1];
  const direct = n <= 2 ? data.map((_, i) => i) : [0, n - 1];

  return (
    <div
      ref={ref}
      className="chart"
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const vbX = ((e.clientX - rect.left) / rect.width) * W;
        let best = 0;
        for (let i = 1; i < n; i++) {
          if (Math.abs(xAt(i) - vbX) < Math.abs(xAt(best) - vbX)) best = i;
        }
        setHover(best);
      }}
      onMouseLeave={() => setHover(null)}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="chart-svg"
        role="img"
        aria-label={label}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((f) => f * max).map((v) => (
          <g key={v}>
            <line
              x1={PLOT.left}
              x2={PLOT.right}
              y1={yAt(v)}
              y2={yAt(v)}
              stroke="var(--color-border)"
              strokeWidth={1}
            />
            <text
              x={PLOT.right + 8}
              y={yAt(v)}
              fill="var(--color-ink-muted)"
              fontSize={11}
              dominantBaseline="middle"
            >
              {fa(v)}
            </text>
          </g>
        ))}

        {ticks.map((i) => (
          <text
            key={i}
            x={xAt(i)}
            y={H - 10}
            fill="var(--color-ink-muted)"
            fontSize={11}
            textAnchor={n > 1 && i === n - 1 ? "start" : "middle"} // the leftmost date would hang off the edge
          >
            {faDate(data[i].date)}
          </text>
        ))}

        <polyline
          points={data.map((d, i) => `${xAt(i)},${yAt(d.value)}`).join(" ")}
          fill="none"
          stroke="var(--color-chart-1)"
          strokeWidth={2}
          strokeLinejoin="round"
        />

        {/* selective direct labels: endpoints only, never every point */}
        {direct.map((i) => (
          <text
            key={`l${i}`}
            x={xAt(i)}
            y={yAt(data[i].value) - 10}
            fill="var(--color-ink)"
            fontSize={11}
            textAnchor={xAt(i) > W / 2 ? "end" : "start"}
          >
            {fa(Math.round(data[i].value))}
          </text>
        ))}

        {hover !== null && (
          <g>
            <line
              x1={xAt(hover)}
              x2={xAt(hover)}
              y1={PLOT.top}
              y2={PLOT.bottom}
              stroke="var(--color-ink-muted)"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
            <circle
              cx={xAt(hover)}
              cy={yAt(data[hover].value)}
              r={5}
              fill="var(--color-chart-1)"
              stroke="var(--color-surface)"
              strokeWidth={2}
            />
          </g>
        )}
      </svg>

      {hover !== null && (
        <div className="chart-tip" style={{ left: `${(xAt(hover) / W) * 100}%` }}>
          {faDate(data[hover].date)}: {fa(Math.round(data[hover].value))}
          {unit}
        </div>
      )}

      <details className="chart-table">
        <summary>جدول عددها</summary>
        <table>
          <thead>
            <tr>
              <th>تاریخ</th>
              <th>{column}</th>
            </tr>
          </thead>
          <tbody>
            {[...data].reverse().map((d) => (
              <tr key={d.date}>
                <td>{faDate(d.date)}</td>
                <td>
                  {fa(Math.round(d.value))}
                  {unit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

function AccuracyTile({
  real,
  confirmed,
  rate,
}: {
  real: number;
  confirmed: number;
  rate: number | null;
}) {
  return (
    <div className="kpi">
      <div className="kpi-value" data-size="lg">
        {rate === null ? "هنوز نه" : `${fa(Math.round(rate * 100))}٪`}
      </div>
      <div className="kpi-label">
        <Icon name="check" size={18} />
        دقت هشدارها
      </div>
      <div className="kpi-sub">
        {confirmed === 0
          ? "هنوز به هیچ هشداری جواب ندادی. با هر جواب این عدد دقیق‌تر می‌شه"
          : `از ${fa(confirmed)} هشداری که جواب دادی، ${fa(real)} تا درست بود`}
      </div>
    </div>
  );
}

export function ContentList({ records }: { records: ContentRecord[] }) {
  return (
    <ul className="content-list">
      {records.map((r) => (
        <li key={r.id}>
          <strong>{r.title_fa}</strong>
          <p>{r.body_fa}</p>
          <p className="content-cite">
            {r.citation.reference}،{" "}
            <a href={r.citation.url} target="_blank" rel="noreferrer">
              {r.citation.source}
            </a>
          </p>
        </li>
      ))}
    </ul>
  );
}

export type AlertMix = Partial<Record<ContentCategory, number>>;

/** Score trend + alert accuracy, and the alert mix that ranks tips and exercises. */
export function useInsights() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [mix, setMix] = useState<AlertMix>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await api.dashboardSummary();
        if (cancelled) return;
        setSummary(s);
        // alert-category mix for ranking content, derived from recent session
        // details (contract's summary response has no mix field)
        const details = await Promise.all(
          s.recentSessions.slice(0, 3).map((sess) => api.getSession(sess.id).catch(() => null))
        );
        if (cancelled) return;
        const counts: AlertMix = {};
        for (const d of details) {
          for (const a of d?.alerts ?? []) {
            counts[a.category] = (counts[a.category] ?? 0) + 1;
          }
        }
        setMix(counts);
      } catch (e) {
        if (!cancelled) setError(toPersianError(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { summary, mix, error };
}

export function InsightsPanel({ summary, error }: { summary: DashboardSummary | null; error: string | null }) {
  if (error) return <PanelError message={error} />;
  if (!summary) return <PanelLoading />;

  return (
    <div className="stack">
      <section className="card dash-card">
        <h2>روند امتیاز وضعیت</h2>
        {summary.postureScoreTrend.length === 0 ? (
          <p className="small muted">هنوز جلسه‌ای نداشتی. بعد از اولین جلسه، روندت اینجا میاد</p>
        ) : (
          <TrendChart
            data={summary.postureScoreTrend.map((d) => ({ date: d.date, value: d.postureScore }))}
            label={`روند امتیاز وضعیت در ${fa(90)} روز گذشته`}
            column="امتیاز وضعیت"
          />
        )}
      </section>

      <section className="card dash-card">
        <AccuracyTile {...summary.alertAccuracy} />
      </section>
    </div>
  );
}

/** Static content, ranked by which alerts came up most; shown in default order until the mix loads. */
export function AdvicePanel({ mix }: { mix: AlertMix }) {
  return (
    <div className="stack">
      <section className="card dash-card">
        <h2>نکته‌ها</h2>
        <ContentList records={rankByAlertMix(TIPS, mix)} />
      </section>

      <section className="card dash-card">
        <h2>تمرین‌ها</h2>
        <ContentList records={rankByAlertMix(EXERCISES, mix)} />
      </section>
    </div>
  );
}
