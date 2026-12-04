import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, type Alert, type AlertVerdict, type Session, type SessionStatus } from "../../lib/api";
import { toPersianError } from "../../lib/errors";
import { CATEGORY_FA } from "../../lib/messages";
import { fa, faDuration } from "../../design/persian";
import { CategoryGlyph } from "../../design/glyphs";
import { OwlGuide } from "../../design/guide";
import { PanelError } from "./panel-state";

const STATUS_FA: Record<SessionStatus, string> = {
  COMPLETED: "تموم شد",
  QUOTA_EXHAUSTED: "وقت پایش ماه تموم شد",
  ACTIVE: "هنوز در جریانه",
};

// same words as the alert card's buttons
const VERDICT_FA: Record<AlertVerdict, string> = {
  UNCONFIRMED: "بی‌جواب",
  REAL: "درست بود",
  FALSE: "اشتباه بود",
};

/** Session history (T038 / US4): summaries list; a row opens its alerts right under it. */
export function HistoryList() {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ session: Session; alerts: Alert[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load(cursor?: string) {
    try {
      const res = await api.listSessions(cursor);
      setSessions((prev) => (cursor && prev ? [...prev, ...res.items] : res.items));
      setNextCursor(res.nextCursor);
    } catch (err) {
      setError(toPersianError(err));
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function openDetail(id: string) {
    try {
      setDetail(await api.getSession(id));
    } catch (err) {
      setError(toPersianError(err));
    }
  }

  return (
    <section className="card dash-card" aria-labelledby="history-title">
      <h2 id="history-title">جلسه‌هات</h2>
      {error && <PanelError message={error} />}
      {sessions === null && !error && (
        <p className="small muted">
          <span className="spinner" aria-hidden /> یه لحظه…
        </p>
      )}
      {sessions?.length === 0 && !error && (
        <OwlGuide
          mood="sleep"
          say="empty"
          size={56}
          actions={
            <Link to="/monitor" className="btn btn-primary">
              اولین جلسه رو شروع کن
            </Link>
          }
        >
          <p>هنوز جلسه‌ای نداشتی. هر جلسه‌ای که تموم کنی اینجا میاد.</p>
        </OwlGuide>
      )}
      {sessions && sessions.length > 0 && (
        <ul className="history-list">
          {sessions.map((s) => {
            const open = detail?.session.id === s.id;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  className="history-row"
                  aria-expanded={open}
                  onClick={() => (open ? setDetail(null) : void openDetail(s.id))}
                >
                  <span>{new Date(s.startedAt).toLocaleString("fa-IR", { dateStyle: "medium", timeStyle: "short" })}</span>
                  <span>{faDuration(s.durationSec)}</span>
                  <span>{fa(s.alertCount)} هشدار</span>
                  <span>امتیاز {fa(Math.round(s.postureScore))}</span>
                </button>
                {open && detail && (
                  <div className="history-detail">
                    <p className="small muted">{STATUS_FA[detail.session.status]}</p>
                    {detail.alerts.length === 0 ? (
                      <p className="small">این جلسه هشداری نداشت.</p>
                    ) : (
                      <ul className="alert-list">
                        {detail.alerts.map((a) => (
                          <li key={a.id}>
                            <CategoryGlyph category={a.category} size={18} />
                            <strong>{CATEGORY_FA[a.category]}</strong>
                            <span className="small muted">
                              {new Date(a.occurredAt).toLocaleTimeString("fa-IR", { timeStyle: "short" })}
                            </span>
                            <span className="xs muted">{fa(a.landmarksSnapshot.length)} نقطه‌ی بدن ذخیره شد</span>
                            <span className="alert-verdict">{VERDICT_FA[a.verdict]}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {nextCursor && (
        <button type="button" className="btn" onClick={() => void load(nextCursor)}>
          جلسه‌های قبلی
        </button>
      )}
    </section>
  );
}
