import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MonitorEngine, type LiveReading } from "../../engine/engine";
import type { EyeStats } from "../../engine/face";
import type { BreakReason } from "../../engine/breaks";
import type { AlertEvent, PostureState, TimelineStats } from "../../engine/alert-manager";
import { EYE, type Category } from "../../engine/thresholds";
import { api, apiPath, type Session } from "../../lib/api";
import { toPersianError } from "../../lib/errors";
import { CATEGORY_FA } from "../../lib/messages";
import { EXERCISES, rankByAlertMix } from "../../content";
import { ContentList } from "../dashboard/insights";
import {
  askNotificationPermission,
  browserSupported,
  ensureServiceWorker,
  notifyUser,
  playBeep,
  setSoundEnabled,
  soundEnabled,
  unlockAudio,
} from "../../lib/notify";
import { startKeepalive, stopKeepalive } from "../../lib/keepalive";
import { finalizeSession } from "../../lib/session-finalize";
import { enqueue, flush, startOutbox, stopOutbox } from "../../lib/outbox";
import { diagUploader } from "../../lib/diag";
import { useAuth } from "../auth/auth-context";
import { fa, faDuration } from "../../design/persian";
import { CalibrationPanel } from "./calibration";
import { SessionPanel } from "./session";
import { EyeSummary } from "./eye-summary";
import type { FeedbackAlert } from "./feedback";

type Phase = "idle" | "calibrating" | "running" | "ended";

const CAMERA_ERRORS: Record<string, string> = {
  NotAllowedError: "دسترسی به دوربین رد شده است. لطفاً اجازه دسترسی را در مرورگر فعال کنید.",
  NotFoundError: "دوربینی روی این دستگاه پیدا نشد.",
  NotReadableError: "دوربین در دسترس نیست؛ شاید برنامه دیگری از آن استفاده می‌کند.",
};

export default function MonitorPage() {
  const { user } = useAuth();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<MonitorEngine | null>(null);
  const [supported] = useState(browserSupported);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [personPresent, setPersonPresent] = useState(false);
  const [baselineId, setBaselineId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [calibrating, setCalibrating] = useState(false);
  const [posture, setPosture] = useState<{ state: PostureState; category: Category | null }>({
    state: "paused",
    category: null,
  });
  const [alerts, setAlerts] = useState<FeedbackAlert[]>([]);
  const [monitoredSec, setMonitoredSec] = useState(0);
  const [soundOn, setSoundOn] = useState(soundEnabled);
  const [session, setSession] = useState<Session | null>(null);
  const [quotaWarning, setQuotaWarning] = useState<string | null>(null);
  const [quotaEnded, setQuotaEnded] = useState(false);
  const [backgroundDelayed, setBackgroundDelayed] = useState(false);
  const [finalStats, setFinalStats] = useState<TimelineStats | null>(null);
  const [finalEye, setFinalEye] = useState<EyeStats | null>(null);
  const [live, setLive] = useState<LiveReading | null>(null);
  const [breakDue, setBreakDue] = useState<BreakReason | null>(null);
  const [breaksTaken, setBreaksTaken] = useState(0);
  const [notifyPerm, setNotifyPerm] = useState<NotificationPermission>(() =>
    "Notification" in window ? Notification.permission : "denied"
  );
  const alertsRef = useRef<FeedbackAlert[]>([]);
  alertsRef.current = alerts;
  const sessionRef = useRef<Session | null>(null);
  sessionRef.current = session;

  // overlay drawing of detected landmarks (camera preview + landmarks, T024)
  const drawOverlay = useCallback((landmarks: { x: number; y: number; score: number }[] | null) => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // resizing reallocates the canvas: only when the camera size changes, not every frame
    if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
    if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!landmarks) return;
    ctx.fillStyle = "rgba(245, 185, 66, 0.9)";
    for (const l of landmarks) {
      if (l.score < 0.5) continue;
      ctx.beginPath();
      ctx.arc(l.x * canvas.width, l.y * canvas.height, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }, []);

  const endSession = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !session) return;
    const lastMinute = engine.endMinutes();
    if (lastMinute) enqueue({ type: "minute", sessionId: session.id, minute: lastMinute });
    void flush(); // queued alerts/verdicts/minutes first (FR-007)
    const stats = engine.getStats();
    setFinalStats(stats);
    setFinalEye(engine.getEyeStats());
    const summary = {
      endedAt: new Date().toISOString(),
      durationSec: Math.round(stats.monitoredMs / 1000),
      postureScore: Math.round(stats.postureScore * 100) / 100,
      alertCount: alertsRef.current.length,
    };
    // capture the server verdict — the session may end QUOTA_EXHAUSTED with the
    // summary clamped to the remaining allowance (SC-005)
    void api
      .endSession(session.id, summary)
      .then(({ session: ended }) => setQuotaEnded(ended.status === "QUOTA_EXHAUSTED"))
      .catch(() => finalizeSession(session.id, summary));
    setPhase("ended");
    stopKeepalive();
    stopOutbox();
    window.removeEventListener("beforeunload", finalizeHandler.current);
    // the session is over: release the camera instead of leaving it on behind the summary
    engine.stop();
    (videoRef.current?.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
  }, [session]);

  const finalizeHandler = useRef<() => void>(() => {});

  // only stable things inside (setters, refs, module functions): safe in long-lived listeners
  function recordVerdict(clientKey: string, verdict: "REAL" | "FALSE") {
    if (alertsRef.current.find((a) => a.id === clientKey)?.verdict !== "UNCONFIRMED") return;
    setAlerts((prev) => prev.map((a) => (a.id === clientKey ? { ...a, verdict } : a)));
    enqueue({ type: "verdict", clientKey, verdict });
    void flush();
  }

  // YES/NO answered on a system notification while another tab or app was in front (sw.js)
  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    const onMessage = (e: MessageEvent) => {
      const d = e.data as { type?: string; clientKey?: unknown; verdict?: unknown } | null;
      if (d?.type === "verdict" && typeof d.clientKey === "string" && (d.verdict === "REAL" || d.verdict === "FALSE")) {
        recordVerdict(d.clientKey, d.verdict);
      }
    };
    sw.addEventListener("message", onMessage);
    return () => sw.removeEventListener("message", onMessage);
  }, []);

  async function startCamera() {
    setError(null);
    setBusy(true);
    const diag = user?.admin ? diagUploader() : null;
    let cameraOn = false;
    try {
      unlockAudio(); // user-gesture gate for audio (research §3)
      void ensureServiceWorker();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 },
      });
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();
      cameraOn = true;

      const engine = new MonitorEngine();
      engineRef.current = engine;
      if (diag) engine.enableDiag(diag);
      engine.addEventListener("frame", (e) => {
        const { landmarks } = (e as CustomEvent).detail;
        drawOverlay(landmarks);
        setPersonPresent(engine.isPersonPresent());
      });
      engine.addEventListener("posture:ok", () => setPosture({ state: "ok", category: null }));
      engine.addEventListener("paused", () => setPosture({ state: "paused", category: null }));
      engine.addEventListener("resumed", () => setPosture({ state: "ok", category: null }));
      engine.addEventListener("posture:deviation", (e) => {
        const { category } = (e as CustomEvent).detail;
        setPosture({ state: "deviation", category });
      });
      engine.addEventListener("background-delayed", () => setBackgroundDelayed(true));
      // experimental too-close nudge (spec 002 §1.6): only during a session
      engine.addEventListener("eye:too-close", () => {
        if (!sessionRef.current) return;
        void notifyUser({
          title: "جغد — فاصله از صفحه",
          body: `به نظر می‌رسد به صفحه خیلی نزدیک نشسته‌اید (کمتر از حدود ${fa(EYE.tooCloseCm)} سانتی‌متر). کمی عقب‌تر بنشینید. (آزمایشی)`,
          tag: "eye-too-close",
        });
      });
      // eye breaks (spec 002 §2.6–2.8): due/taken come from the engine, only during a session
      engine.addEventListener("break:due", (e) => {
        const { reason } = (e as CustomEvent<{ reason: BreakReason }>).detail;
        setBreakDue(reason);
        if (document.hidden || !document.hasFocus()) {
          void notifyUser({
            title: "جغد — استراحت چشم",
            body:
              reason === "interval"
                ? "۲۰ دقیقه گذشت: ۲۰ ثانیه به نقطه‌ای دور نگاه کنید."
                : reason === "blink"
                  ? "پلک‌زدن شما کم شده است؛ ۲۰ ثانیه به نقطه‌ای دور نگاه کنید. (آزمایشی)"
                  : "نشانه‌های خستگی دیده شد؛ یک استراحت کوتاه بگیرید. (آزمایشی)",
            tag: "eye-break",
          });
        }
      });
      engine.addEventListener("break:taken", () => {
        setBreakDue(null);
        setBreaksTaken(engine.getBreakCount());
      });
      // per-minute data (spec 002 §2.3), through the outbox like alerts
      engine.addEventListener("minute", (e) => {
        const sid = sessionRef.current?.id;
        if (sid) enqueue({ type: "minute", sessionId: sid, minute: (e as CustomEvent).detail });
      });
      // alert delivery (T027) + labeled-data pipeline (T035): SW notification when the
      // user is elsewhere, optional sound, and an outbox record keyed by the client UUID
      engine.addEventListener("alert", (e) => {
        const alert = (e as CustomEvent).detail as AlertEvent;
        setAlerts((prev) => [...prev, { ...alert, verdict: "UNCONFIRMED" }]);
        const sid = sessionRef.current?.id;
        if (sid) {
          enqueue({
            type: "alert",
            sessionId: sid,
            alert: {
              clientKey: alert.id,
              category: alert.category,
              occurredAt: new Date(alert.occurredAt).toISOString(),
              landmarksSnapshot: alert.snapshot,
            },
          });
        }
        // in this tab the alert list asks for the verdict; elsewhere the notification does
        if (document.hidden || !document.hasFocus()) {
          void notifyUser({
            title: "جغد — هشدار وضعیت بدن",
            body: `${alert.reason}. درست تشخیص دادیم؟`,
            tag: "posture-alert",
            verdictFor: alert.id,
          });
        } else if (soundEnabled()) {
          playBeep();
        }
      });
      await engine.start(video);

      const current = await api.getCurrentBaseline().catch(() => null);
      setBaselineId(current?.baseline.id ?? null);
      if (current) {
        const { landmarks, torsoScale, face } = current.baseline;
        engine.setBaseline({ landmarks, torsoScale, face: face ?? undefined });
      }
      setPhase("calibrating");
    } catch (err) {
      const name = (err as { name?: string }).name ?? "";
      diag?.({ kind: "end", error: `${name}: ${(err as Error)?.message ?? err}`.slice(0, 300) });
      setError(
        cameraOn
          ? "بارگذاری مدل تشخیص ناموفق بود. اتصال اینترنت را بررسی و صفحه را دوباره بارگذاری کنید."
          : CAMERA_ERRORS[name] ?? "خطا در دسترسی به دوربین."
      );
    } finally {
      setBusy(false);
    }
  }

  async function onCalibrate() {
    const engine = engineRef.current;
    if (!engine) return;
    setBusy(true);
    setCalibrating(true);
    setError(null);
    try {
      const b = await engine.calibrate().catch(() => null);
      if (!b) {
        setError("تنظیم انجام نشد. در این ۲ ثانیه ثابت و روبه‌روی دوربین بنشینید و دوباره امتحان کنید.");
        return;
      }
      const res = await api.createBaseline({ landmarks: b.landmarks, torsoScale: b.torsoScale, face: b.face });
      engine.setBaseline(b);
      setBaselineId(res.baseline.id);
    } catch (err) {
      setError(toPersianError(err));
    } finally {
      setBusy(false);
      setCalibrating(false);
    }
  }

  async function onStartSession() {
    const engine = engineRef.current;
    if (!engine || !baselineId) return;
    // its own click, not alongside the camera prompt: Chrome quiets a second concurrent
    // request into an omnibox chip. Alerts reach another tab or app only as notifications.
    void askNotificationPermission().then(setNotifyPerm);
    setBusy(true);
    setError(null);
    try {
      // warn when remaining quota is short (spec edge case)
      const quota = await api.quota().catch(() => null);
      const remaining = quota ? quota.limitSeconds - quota.usedSeconds : Infinity;
      if (remaining < 1800) {
        setQuotaWarning(
          `کمتر از ${fa(Math.max(1, Math.round(remaining / 60)))} دقیقه از سهمیه ماهانه شما باقی مانده است.`
        );
      }

      const { session: created } = await api.createSession({ baselineId });
      engine.resetStats();
      setAlerts([]);
      setBreakDue(null);
      setBreaksTaken(0);
      setSession(created);
      setPhase("running");
      startKeepalive(); // background-tab timer exemption (research §4)
      startOutbox(); // periodic + online flush of queued feedback (research §10)

      finalizeHandler.current = () => {
        const lastMinute = engine.endMinutes();
        if (lastMinute) enqueue({ type: "minute", sessionId: created.id, minute: lastMinute });
        void flush();
        const stats = engine.getStats();
        finalizeSession(created.id, {
          endedAt: new Date().toISOString(),
          durationSec: Math.round(stats.monitoredMs / 1000),
          postureScore: Math.round(stats.postureScore * 100) / 100,
          alertCount: alertsRef.current.length,
        });
      };
      window.addEventListener("beforeunload", finalizeHandler.current);
    } catch (err) {
      setError(toPersianError(err));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const id = window.setInterval(() => {
      const engine = engineRef.current;
      if (engine && phase === "running") {
        setMonitoredSec(Math.round(engine.getStats().monitoredMs / 1000));
        setLive(engine.getLive());
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    return () => {
      engineRef.current?.stop();
      stopKeepalive();
      stopOutbox();
      const video = videoRef.current;
      const stream = video?.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // alerts the user marked as false alarms are not counted as bad posture
  const alertMix: Partial<Record<Category, number>> = {};
  for (const a of alerts) {
    if (a.verdict !== "FALSE") alertMix[a.category] = (alertMix[a.category] ?? 0) + 1;
  }

  if (!supported) {
    return (
      <main className="stack card" style={{ maxWidth: 560, margin: "var(--space-8) auto" }}>
        <h1>مرورگر پشتیبانی نمی‌شود</h1>
        <p>
          برای مانیتورینگ وضعیت به دوربین و اعلان‌های مرورگر نیاز است. لطفاً از یک مرورگر مدرن
          (کروم، فایرفاکس یا اج) روی دسکتاپ استفاده کنید.
        </p>
      </main>
    );
  }

  return (
    <main className="stack" style={{ maxWidth: 860, margin: "0 auto", padding: "var(--space-6)" }}>
      <h1>مانیتورینگ وضعیت</h1>

      <div className="row" style={{ alignItems: "flex-start", gap: "var(--space-6)", flexWrap: "wrap" }}>
        <div style={{ position: "relative", flex: "1 1 320px" }}>
          <video
            ref={videoRef}
            playsInline
            muted
            style={{ width: "100%", borderRadius: "var(--radius-md)", background: "var(--color-surface)" }}
          />
          <canvas
            ref={canvasRef}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
            aria-hidden
          />
        </div>

        <div className="stack" style={{ flex: "1 1 300px" }}>
          {phase === "idle" && (
            <section className="stack card">
              <h2>شروع مانیتورینگ</h2>
              <p>برای شروع، دسترسی به دوربین لازم است. همه پردازش تصویر روی دستگاه شما می‌ماند.</p>
              {error && <p className="field-error">{error}</p>}
              <button className="btn btn-primary" onClick={startCamera} disabled={busy}>
                {busy ? "در حال راه‌اندازی…" : "فعال‌سازی دوربین"}
              </button>
            </section>
          )}

          {phase === "calibrating" && (
            <CalibrationPanel
              personPresent={personPresent}
              hasBaseline={baselineId !== null}
              busy={busy}
              calibrating={calibrating}
              error={error}
              onCalibrate={onCalibrate}
              onStart={onStartSession}
            />
          )}

          {phase === "running" && session && (
            <>
              {quotaWarning && <p style={{ color: "var(--color-warn)" }}>{quotaWarning}</p>}
              <SessionPanel
                posture={posture}
                alerts={alerts}
                monitoredSec={monitoredSec}
                live={live}
                soundOn={soundOn}
                onToggleSound={() => {
                  const next = !soundOn;
                  setSoundOn(next);
                  setSoundEnabled(next);
                }}
                onEnd={endSession}
                onVerdict={recordVerdict}
                notifyPerm={notifyPerm}
                onEnableNotify={() => void askNotificationPermission().then(setNotifyPerm)}
                breakDue={breakDue}
                breaksTaken={breaksTaken}
                onBreakDismiss={() => {
                  engineRef.current?.dismissBreak();
                  setBreakDue(null);
                }}
                onBreakSnooze={() => {
                  engineRef.current?.snoozeBreak();
                  setBreakDue(null);
                }}
                backgroundDelayed={backgroundDelayed}
              />
            </>
          )}

          {phase === "ended" && session && (
            <section className="stack card">
              <h2>جلسه پایان یافت</h2>
              {quotaEnded && (
                <p style={{ color: "var(--color-warn)" }}>
                  سهمیه ماهانه شما در پایان این جلسه تمام شد؛ خلاصه جلسه ذخیره شده است و تا شروع
                  ماه بعد جلسه جدیدی آغاز نمی‌شود.
                </p>
              )}
              {finalStats && (
                <p>
                  زمان مانیتورینگ: {faDuration(Math.round(finalStats.monitoredMs / 1000))} — امتیاز
                  وضعیت: {fa(Math.round(finalStats.postureScore))} از ۱۰۰
                  <br />
                  زمان در وضعیت نامناسب:{" "}
                  {faDuration(Math.round((finalStats.monitoredMs - finalStats.goodMs) / 1000))}
                </p>
              )}
              {Object.keys(alertMix).length === 0 ? (
                <p>در این جلسه هشداری ثبت نشد.</p>
              ) : (
                <ul>
                  {(Object.keys(alertMix) as Category[]).map((c) => (
                    <li key={c}>
                      {CATEGORY_FA[c]}: {fa(alertMix[c] ?? 0)} بار
                    </li>
                  ))}
                </ul>
              )}
              {finalEye && <EyeSummary stats={finalEye} />}
              <h3>تمرین‌های پیشنهادی</h3>
              <ContentList records={rankByAlertMix(EXERCISES, alertMix).slice(0, 2)} />
              <Link to="/dashboard" className="btn btn-primary">
                مشاهده در داشبورد
              </Link>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
