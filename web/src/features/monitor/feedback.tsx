import { useEffect, useRef, useState } from "react";
import type { AlertVerdict } from "../../lib/api";
import { ALERT_FIX_FA, ALERT_NAME_FA, CATEGORY_FA } from "../../lib/messages";
import type { AlertEvent } from "../../engine/alert-manager";
import { CategoryGlyph } from "../../design/glyphs";
import { Icon } from "../../design/icons";
import { fa } from "../../design/persian";
import { prefersReducedMotion } from "../../design/motion";

export interface FeedbackAlert extends AlertEvent {
  verdict: AlertVerdict;
}

type Verdict = "REAL" | "FALSE";

const clock = (t: number) => new Date(t).toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" });

const LEAVE_MS = 280;

/** Alert verdicts as a card deck (T034/FR-007): one question at a time, the rest wait
    behind it, answered cards fly off and collapse into a tally. Oldest pending is on top
    so a new alert never moves the card under the user's pointer. */
export function AlertDeck({
  alerts,
  onVerdict,
}: {
  alerts: FeedbackAlert[];
  onVerdict: (clientKey: string, verdict: Verdict) => void;
}) {
  const pending = alerts.filter((a) => a.verdict === "UNCONFIRMED");
  const answered = alerts.filter((a) => a.verdict !== "UNCONFIRMED");
  const [leaving, setLeaving] = useState<{ id: string; verdict: Verdict } | null>(null);
  const yesRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const refocus = useRef(false);

  // keep keyboard focus in the deck once the answered card is gone
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    (yesRef.current ?? titleRef.current)?.focus();
  });

  function answer(id: string, verdict: Verdict) {
    if (leaving) return;
    const done = () => {
      refocus.current = true;
      setLeaving(null);
      onVerdict(id, verdict);
    };
    if (prefersReducedMotion()) return done();
    setLeaving({ id, verdict });
    window.setTimeout(done, LEAVE_MS);
  }

  const real = answered.filter((a) => a.verdict === "REAL").length;

  return (
    <section className="deck" aria-labelledby="deck-title">
      <div className="row spread">
        <h2 id="deck-title" ref={titleRef} tabIndex={-1} className="deck-title">
          هشدارها
        </h2>
        {pending.length > 0 && <span className="chip">{fa(pending.length)} منتظر جواب</span>}
      </div>

      {alerts.length === 0 && (
        <p className="muted small">هنوز هشداری نبوده. هر وقت چیزی دیدم همین‌جا ازت می‌پرسم درست دیدم یا نه</p>
      )}

      {pending.length > 0 && (
        <div className="deck-stack" style={{ paddingBlockEnd: (Math.min(pending.length, 3) - 1) * 10 }}>
          {pending.slice(0, 3).map((a, i) => (
            <article
              key={a.id}
              className="deck-card"
              data-layer={i}
              data-leaving={i === 0 && leaving?.id === a.id ? leaving.verdict : undefined}
              aria-hidden={i > 0 || undefined}
              style={{ zIndex: 3 - i }}
            >
              {i === 0 && (
                <div className="deck-body">
                  <div className="row spread">
                    <span className="chip chip-alert">
                      <CategoryGlyph category={a.category} size={18} live />
                      {ALERT_NAME_FA[a.category]}
                    </span>
                    <time className="xs muted num" dateTime={new Date(a.occurredAt).toISOString()}>
                      {clock(a.occurredAt)}
                    </time>
                  </div>
                  <p className="deck-cue">{ALERT_FIX_FA[a.category]}</p>
                  <p className="small muted">درست دیدم؟ جوابت دقت هشدارهامو توی داشبورد می‌سازه</p>
                  <div className="row wrap">
                    <button ref={yesRef} className="btn btn-primary btn-sm" onClick={() => answer(a.id, "REAL")}>
                      <Icon name="check" size={18} live />
                      آره، درست بود
                    </button>
                    <button className="btn btn-sm" onClick={() => answer(a.id, "FALSE")}>
                      <Icon name="cross" size={18} />
                      نه، اشتباه بود
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      {pending.length > 3 && <p className="xs muted">{fa(pending.length - 3)} تای دیگه هم پشتش منتظره</p>}

      {answered.length > 0 && (
        <details className="tally">
          <summary>
            <span className="tally-dots" aria-hidden>
              {answered.slice(-14).map((a) => (
                <i key={a.id} data-v={a.verdict} />
              ))}
            </span>
            <span className="small">
              {fa(answered.length)} جواب: {fa(real)} درست، {fa(answered.length - real)} اشتباه
            </span>
          </summary>
          <ul className="tally-list">
            {[...answered].reverse().map((a) => (
              <li key={a.id} className="row">
                <CategoryGlyph category={a.category} size={18} />
                <span>{CATEGORY_FA[a.category]}</span>
                <time className="xs muted num">{clock(a.occurredAt)}</time>
                <span className={`chip ${a.verdict === "REAL" ? "chip-ok" : ""}`} style={{ marginInlineStart: "auto" }}>
                  {a.verdict === "REAL" ? "درست بود" : "اشتباه بود"}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
