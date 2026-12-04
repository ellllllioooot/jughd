import { useEffect, useState } from "react";
import { api, type GlobalStats } from "../../lib/api";
import { fa } from "../../design/persian";

const POLL_MS = 60_000; // matches the server's 60s cache

/** Live anonymized platform totals (T049 / FR-021): polled, Persian numerals.
    Renders nothing until real numbers arrive; no user count (landing brief: no user counts). */
export function LiveStats() {
  const [stats, setStats] = useState<GlobalStats | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      api
        .globalStats()
        .then((s) => {
          if (alive) setStats(s);
        })
        .catch(() => {});
    load();
    const id = window.setInterval(load, POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  if (!stats) return null;

  return (
    <section className="page landing-section totals" aria-labelledby="totals-title">
      <h2 id="totals-title">تا الان با جغد</h2>
      <dl className="totals-list">
        <div className="stat">
          <dt className="stat-label">جلسه‌ی پایش</dt>
          <dd className="stat-value">{fa(stats.sessions)}</dd>
        </div>
        <div className="stat">
          <dt className="stat-label">ساعت پایش</dt>
          <dd className="stat-value">{fa(stats.monitoredHours.toFixed(1))}</dd>
        </div>
        <div className="stat">
          <dt className="stat-label">هشدار وضعیت</dt>
          <dd className="stat-value">{fa(stats.alerts)}</dd>
        </div>
      </dl>
    </section>
  );
}
