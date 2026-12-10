import { useEffect, useState } from "react";
import { api, type Session, type SessionTotals } from "../../lib/api";
import { CATEGORY_FA } from "../../lib/messages";
import { CATEGORIES } from "../../engine/thresholds";
import { fa } from "../../design/persian";
import "./compare.css";

export type Trend = "better" | "worse" | "same";

export interface CompareRow {
  key: string;
  name: string; // short, for the lead sentence
  label: string;
  now: number;
  prev: number | null;
  avg: number;
  trend: Trend;
  unit: "" | "%";
}

interface Metric {
  key: string;
  name: string;
  label: string;
  higherIsBetter: boolean;
  tolerance: number; // a smaller move than this is noise
  unit: "" | "%";
  value: (s: Session) => number | null;
}

const perHour = (count: number, sec: number) => (sec >= 60 ? count / (sec / 3600) : null);
const shareOf = (s: Session, sec: keyof SessionTotals) =>
  s.totals && s.totals.monitoredSec > 0 ? (s.totals[sec] / s.totals.monitoredSec) * 100 : null;

const METRICS: Metric[] = [
  { key: "score", name: "امتیاز", label: "امتیاز نشستن", higherIsBetter: true, tolerance: 2, unit: "", value: (s) => s.postureScore },
  { key: "alerts", name: "تعداد هشدار", label: "هشدار در ساعت", higherIsBetter: false, tolerance: 0.5, unit: "", value: (s) => perHour(s.alertCount, s.durationSec) },
  ...CATEGORIES.map((c) => ({
    key: c,
    name: CATEGORY_FA[c],
    label: `${CATEGORY_FA[c]} (درصد زمان)`,
    higherIsBetter: false,
    tolerance: 2,
    unit: "%" as const,
    value: (s: Session) => shareOf(s, `${c.toLowerCase()}Sec` as keyof SessionTotals),
  })),
  {
    key: "eye",
    name: "استراحت چشم",
    label: "استراحت چشم در ساعت",
    higherIsBetter: true,
    tolerance: 0.5,
    unit: "",
    value: (s) => (s.totals ? perHour(s.totals.eyeBreaks, s.totals.monitoredSec) : null),
  },
];

/** This session against the one before it and the average of up to 5 before it (spec 003 §4).
    The trend is judged against the average: one odd session should not swing it. */
export function compareSessions(current: Session, previous: Session[]): CompareRow[] {
  const rows: CompareRow[] = [];
  for (const m of METRICS) {
    const now = m.value(current);
    const past = previous.map(m.value).filter((v): v is number => v !== null);
    if (now === null || past.length === 0) continue;
    const avg = past.reduce((a, b) => a + b, 0) / past.length;
    if (m.unit === "%" && now === 0 && avg === 0) continue; // nothing to say about a posture you never held
    const delta = (now - avg) * (m.higherIsBetter ? 1 : -1);
    const trend: Trend = Math.abs(now - avg) < m.tolerance ? "same" : delta > 0 ? "better" : "worse";
    rows.push({ key: m.key, name: m.name, label: m.label, now, prev: previous[0] ? m.value(previous[0]) : null, avg, trend, unit: m.unit });
  }
  return rows;
}

const list = (xs: string[]) =>
  xs.map((x) => `«${x}»`).reduce((a, x, i) => (i === 0 ? x : i === xs.length - 1 ? `${a} و ${x}` : `${a}، ${x}`), "");

const TREND_FA: Record<Trend, string> = { better: "بهتر", worse: "بدتر", same: "همون‌قدر" };

function show(v: number | null, unit: "" | "%") {
  if (v === null) return "–";
  const text = Number.isInteger(v) || unit === "%" || v >= 10 ? String(Math.round(v)) : v.toFixed(1).replace(".", "٫");
  return fa(text) + (unit === "%" ? "٪" : "");
}

/** Without `sessionId`, compares the latest finished session (the dashboard). */
export function SessionCompare({ sessionId, heading: H = "h2" }: { sessionId?: string; heading?: "h2" | "h3" }) {
  const [data, setData] = useState<{ rows: CompareRow[]; count: number } | null>(null);

  useEffect(() => {
    let live = true;
    api
      .listSessions(undefined, 7)
      .then(({ items }) => {
        const ended = items.filter((s) => s.status !== "ACTIVE" && s.durationSec >= 60);
        const i = sessionId ? ended.findIndex((s) => s.id === sessionId) : 0;
        const previous = ended.slice(i + 1, i + 6);
        if (live && i >= 0 && ended[i] && previous.length > 0) {
          setData({ rows: compareSessions(ended[i], previous), count: previous.length });
        }
      })
      .catch(() => {}); // the comparison is a bonus; the summary stands without it
    return () => {
      live = false;
    };
  }, [sessionId]);

  if (!data || data.rows.length === 0) return null;
  const better = data.rows.filter((r) => r.trend === "better").map((r) => r.name);
  const worse = data.rows.filter((r) => r.trend === "worse").map((r) => r.name);

  return (
    <section className="card compare" aria-labelledby="compare-title">
      <H id="compare-title">نسبت به جلسه‌های قبلت</H>
      <p className="compare-lead">
        {better.length > 0 && <>این جلسه تو {list(better)} بهتر از قبل بودی. </>}
        {worse.length > 0 && <>{list(worse)} یه کم عقب موند. </>}
        {better.length === 0 && worse.length === 0 && <>تقریباً مثل همیشه بودی.</>}
      </p>
      <div className="compare-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col"></th>
              <th scope="col">این جلسه</th>
              <th scope="col">جلسه‌ی قبل</th>
              <th scope="col">میانگین {fa(data.count)} جلسه‌ی قبل</th>
              <th scope="col">
                <span className="visually-hidden">نتیجه</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.key} data-trend={r.trend}>
                <th scope="row">{r.label}</th>
                <td>{show(r.now, r.unit)}</td>
                <td>{show(r.prev, r.unit)}</td>
                <td>{show(r.avg, r.unit)}</td>
                <td className="compare-trend">{TREND_FA[r.trend]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
