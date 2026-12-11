import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MonitorEngine, type LiveReading } from "../../engine/engine";
import type { EyeStats } from "../../engine/face";
import type { BreakReason } from "../../engine/breaks";
import type { AlertEvent, PostureState, TimelineStats } from "../../engine/alert-manager";
import { CATEGORIES, EYE, type Category } from "../../engine/thresholds";
import { api, type Session } from "../../lib/api";
import { toPersianError } from "../../lib/errors";
import { ALERT_CUE_FA, ALERT_FIX_FA, ALERT_NAME_FA, CATEGORY_FA } from "../../lib/messages";
import { EXERCISES, rankByAlertMix } from "../../content";
import { ContentList } from "../dashboard/insights";
import { SessionCompare } from "../dashboard/compare";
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
import { perfTracker, track } from "../../lib/track";
import { prefetchVision } from "../../engine/pose";
import { useAuth } from "../auth/auth-context";
import { fa, faDuration } from "../../design/persian";
import { OwlGuide } from "../../design/guide";
import { CategoryGlyph } from "../../design/glyphs";
import { Icon } from "../../design/icons";
import { CalibrationFrame, CalibrationGuide } from "./calibration";
import { LiveStrip, Ribbon, SessionControls, SessionNotice, StageBadge, clockFa, type Posture } from "./session";
import { BREAK_COPY, BreakMessage } from "./eye-break";
import { EyeSummary } from "./eye-summary";
import { AlertDeck, type FeedbackAlert } from "./feedback";
import "./monitor.css";

type Phase = "idle" | "calibrating" | "running" | "ended";
type Verdict = "REAL" | "FALSE";

const CAMERA_ERRORS: Record<string, string> = {
  NotAllowedError: "اجازه‌ی دوربین رو ندادی. از آیکون قفل کنار آدرس سایت دوربین رو آزاد کن و دوباره امتحان کن",
  NotFoundError: "روی این دستگاه دوربینی پیدا نکردم",
  NotReadableError: "دوربین دست یه برنامه‌ی دیگه‌ست. اونو ببند و دوباره امتحان کن",
};

// skeleton the engine actually measures: ears, nose, shoulders (MediaPipe pose indices)
const BONES: [number, number][] = [
  [7, 11],
  [8, 12],
  [11, 12],
  [7, 0],
  [0, 8],
];

const THANKS_MS = 4000;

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
  const [posture, setPosture] = useState<Posture>({ state: "paused", category: null });
  const [alerts, setAlerts] = useState<FeedbackAlert[]>([]);
  const [monitoredSec, setMonitoredSec] = useState(0);
  const [liveScore, setLiveScore] = useState(0);
  const [soundOn, setSoundOn] = useState(soundEnabled);
  const [session, setSession] = useState<Session | null>(null);
  const [quotaWarning, setQuotaWarning] = useState<string | null>(null);
  const [relaxed, setRelaxed] = useState<Category[]>([]);
  const [learned, setLearned] = useState<Category[]>([]);
  const [comparedId, setComparedId] = useState<string | null>(null);
  const [quotaEnded, setQuotaEnded] = useState(false);
  const [backgroundDelayed, setBackgroundDelayed] = useState(false);
  const [finalStats, setFinalStats] = useState<TimelineStats | null>(null);
  const [finalEye, setFinalEye] = useState<EyeStats | null>(null);
  const [live, setLive] = useState<LiveReading | null>(null);
  const [breakDue, setBreakDue] = useState<BreakReason | null>(null);
  const [breaksTaken, setBreaksTaken] = useState(0);
  const [thanks, setThanks] = useState<Verdict | null>(null);
  const [notifyPerm, setNotifyPerm] = useState<NotificationPermission>(() =>
    "Notification" in window ? Notification.permission : "denied"
  );
  const alertsRef = useRef<FeedbackAlert[]>([]);
  alertsRef.current = alerts;
  const sessionRef = useRef<Session | null>(null);
  sessionRef.current = session;
  const postureRef = useRef<Posture>(posture);
  // one posture sample per second of the session, and the sample index of each alert (ribbon)
  const samplesRef = useRef<PostureState[]>([]);
  const marksRef = useRef<number[]>([]);
  const thanksTimer = useRef(0);

  function updatePosture(p: Posture) {
    postureRef.current = p;
    setPosture(p);
  }

  // landmark overlay on the mirrored preview (T024): teal while fine, amber only during a named deviation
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
    const W = canvas.width;
    const H = canvas.height;
    const seen = (i: number) => (landmarks[i]?.score ?? 0) >= 0.5;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.strokeStyle =
      postureRef.current.state === "deviation" || postureRef.current.state === "warning"
        ? "rgba(255, 181, 71, 0.95)"
        : "rgba(91, 192, 176, 0.9)";
    for (const [a, b] of BONES) {
      if (!seen(a) || !seen(b)) continue;
      ctx.beginPath();
      ctx.moveTo(landmarks[a].x * W, landmarks[a].y * H);
      ctx.lineTo(landmarks[b].x * W, landmarks[b].y * H);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(242, 235, 221, 0.9)";
    for (const l of landmarks) {
      if (l.score < 0.5) continue;
      ctx.beginPath();
      ctx.arc(l.x * W, l.y * H, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }, []);

  const endSession = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !session) return;
    const lastMinute = engine.endMinutes();
    if (lastMinute) enqueue({ type: "minute", sessionId: session.id, minute: lastMinute });
    const flushed = flush(); // queued alerts/verdicts/minutes first (FR-007)
    const stats = engine.getStats();
    setFinalStats(stats);
    setFinalEye(engine.getEyeStats());
    const summary = {
      endedAt: new Date().toISOString(),
      durationSec: Math.round(stats.monitoredMs / 1000),
      postureScore: Math.round(stats.postureScore * 100) / 100,
      alertCount: alertsRef.current.filter((a) => a.verdict !== "FALSE").length, // false alarms are not your posture
    };
    // the server may end the session QUOTA_EXHAUSTED with the summary clamped to the remaining allowance (SC-005)
    void api
      .endSession(session.id, summary)
      .then(({ session: ended }) => setQuotaEnded(ended.status === "QUOTA_EXHAUSTED"))
      .catch(() => finalizeSession(session.id, summary))
      // compare once the last minutes are in; a flush already running may predate the last minute
      .then(() => flushed)
      .then(() => flush())
      .finally(() => setComparedId(session.id));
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
  function recordVerdict(clientKey: string, verdict: Verdict) {
    if (alertsRef.current.find((a) => a.id === clientKey)?.verdict !== "UNCONFIRMED") return;
    setAlerts((prev) => prev.map((a) => (a.id === clientKey ? { ...a, verdict } : a)));
    enqueue({ type: "verdict", clientKey, verdict });
    void flush();
    setThanks(verdict);
    window.clearTimeout(thanksTimer.current);
    thanksTimer.current = window.setTimeout(() => setThanks(null), THANKS_MS);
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
    const perf = perfTracker();
    let cameraOn = false;
    try {
      unlockAudio(); // user-gesture gate for audio (research §3)
      void ensureServiceWorker();
      prefetchVision(); // downloads while the camera prompt waits for an answer
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
      });
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();
      cameraOn = true;
      track("camera_ok");

      const engine = new MonitorEngine();
      engineRef.current = engine;
      engine.enableDiag(diag ? (row) => { diag(row); perf(row); } : perf);
      engine.addEventListener("frame", (e) => {
        const { landmarks } = (e as CustomEvent).detail;
        drawOverlay(landmarks);
        setPersonPresent(engine.isPersonPresent());
      });
      engine.addEventListener("posture:ok", () => updatePosture({ state: "ok", category: null }));
      engine.addEventListener("paused", () => updatePosture({ state: "paused", category: null }));
      engine.addEventListener("resumed", () => updatePosture({ state: "ok", category: null }));
      for (const state of ["warning", "deviation"] as const) {
        engine.addEventListener(`posture:${state}`, (e) => {
          updatePosture({ state, category: (e as CustomEvent).detail.category });
        });
      }
      engine.addEventListener("background-delayed", () => setBackgroundDelayed(true));
      // experimental too-close nudge (spec 002 §1.6): only during a session
      engine.addEventListener("eye:too-close", () => {
        if (!sessionRef.current) return;
        void notifyUser({
          title: "جغد: فاصله از صفحه",
          body: `خیلی به صفحه نزدیکی، کمتر از حدود ${fa(EYE.tooCloseCm)} سانت. یه کم برو عقب. (آزمایشی)`,
          tag: "eye-too-close",
        });
      });
      // eye breaks (spec 002 §2.6–2.8): due/taken come from the engine, only during a session
      engine.addEventListener("break:due", (e) => {
        const { reason } = (e as CustomEvent<{ reason: BreakReason }>).detail;
        setBreakDue(reason);
        if (document.hidden || !document.hasFocus()) {
          void notifyUser({
            title: `جغد: ${BREAK_COPY[reason].title}`,
            body: BREAK_COPY[reason].body,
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
        marksRef.current.push(samplesRef.current.length);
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
        // in this tab the deck asks for the verdict; elsewhere the notification does
        if (document.hidden || !document.hasFocus()) {
          void notifyUser({
            title: `جغد: ${CATEGORY_FA[alert.category]}`,
            body: `${ALERT_CUE_FA[alert.category]}\nدرست گفتم؟`,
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
      track(
        cameraOn ? "engine_error" : "camera_error",
        // engine errors are plain Errors: the message ("timeout:gpu", "model 404") is the useful part
        { error: (cameraOn ? (err as Error)?.message || name : name).slice(0, 64) || "unknown" }
      );
      setError(
        cameraOn
          ? "مدل تشخیص بار نشد. اینترنتتو چک کن و صفحه رو دوباره باز کن"
          : CAMERA_ERRORS[name] ?? "به دوربین نرسیدم. یه بار دیگه امتحان کن"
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
        track("calibrate_fail");
        setError(`نشد ثبتش کنم. این ${fa(2)} ثانیه ثابت و روبه‌روی دوربین بشین و دوباره امتحان کن`);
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
    void askNotificationPermission().then((perm) => {
      setNotifyPerm(perm);
      track("notify_perm", { perm });
    });
    setBusy(true);
    setError(null);
    try {
      // warn when remaining quota is short (spec edge case)
      const quota = await api.quota().catch(() => null);
      const remaining = quota ? quota.limitSeconds - quota.usedSeconds : Infinity;
      if (remaining < 1800) {
        const left = user?.guest ? "زمان پایشت" : "سهمیه‌ی این ماهت";
        setQuotaWarning(`کمتر از ${fa(Math.max(1, Math.round(remaining / 60)))} دقیقه از ${left} مونده`);
      }

      // categories you keep marking false alert a bit later; failing to fetch keeps the defaults
      const factors = (await api.alertSensitivity().catch(() => null))?.factors ?? {};
      engine.setSensitivity(factors);
      setRelaxed(CATEGORIES.filter((c) => (factors[c] ?? 1) > 1));
      // the per-user model trains on your answered alerts; failing to fetch keeps geometry alone
      const ex = await api.alertExamples().catch(() => null);
      setLearned(
        engine.learn(
          (ex?.examples ?? []).map((e) => ({ ...e, baseline: ex!.baselines[e.baselineId] ?? [] }))
        )
      );

      const { session: created } = await api.createSession({ baselineId });
      engine.resetStats();
      samplesRef.current = [];
      marksRef.current = [];
      setAlerts([]);
      setBreakDue(null);
      setBreaksTaken(0);
      setMonitoredSec(0);
      setLiveScore(0);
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
          alertCount: alertsRef.current.filter((a) => a.verdict !== "FALSE").length, // false alarms are not your posture
        });
      };
      window.addEventListener("beforeunload", finalizeHandler.current);
    } catch (err) {
      setError(toPersianError(err));
    } finally {
      setBusy(false);
    }
  }

  // back to a fresh camera + calibration; the video element stays mounted for the new stream
  function newSession() {
    setSession(null);
    setAlerts([]);
    setFinalStats(null);
    setFinalEye(null);
    setQuotaEnded(false);
    setQuotaWarning(null);
    setRelaxed([]);
    setLearned([]);
    setComparedId(null);
    setBackgroundDelayed(false);
    setLive(null);
    setThanks(null);
    updatePosture({ state: "paused", category: null });
    setPhase("idle");
    void startCamera();
  }

  useEffect(() => {
    const id = window.setInterval(() => {
      const engine = engineRef.current;
      if (engine && phase === "running") {
        const stats = engine.getStats();
        samplesRef.current.push(postureRef.current.state);
        setMonitoredSec(Math.round(stats.monitoredMs / 1000));
        setLiveScore(stats.postureScore);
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
      window.clearTimeout(thanksTimer.current);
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
      <main className="page monitor-unsupported">
        <h1 className="visually-hidden">پایش وضعیت بدن</h1>
        <OwlGuide mood="shy" say="unsupported" size={88}>
          <strong>این مرورگر از پسش برنمیاد</strong>
          <p>برای پایش به دوربین نیاز دارم و این مرورگر بهم نمی‌دش. با کروم، فایرفاکس یا اج بیا</p>
        </OwlGuide>
      </main>
    );
  }

  const notices: { id: string; text: string }[] = [];
  if (quotaWarning) notices.push({ id: "quota", text: quotaWarning });
  // no Notification API at all (iPhone Safari): nothing to unblock, the chip says it's off
  if (notifyPerm === "denied" && "Notification" in window) {
    notices.push({
      id: "notify",
      text: "اعلان‌ها برای این سایت بسته‌ست، پس وقتی تو یه تب یا برنامه‌ی دیگه‌ای هشدارها رو نمی‌بینی. از آیکون قفل کنار آدرس سایت اعلان رو روشن کن",
    });
  }
  if (relaxed.length > 0) {
    notices.push({
      id: "relaxed",
      text: `چند بار گفتی هشدار ${relaxed.map((c) => `«${CATEGORY_FA[c]}»`).join("، ")} الکی بوده، برای همین این جلسه یه کم دیرتر بهش گیر می‌دم`,
    });
  }
  if (learned.length > 0) {
    notices.push({
      id: "learned",
      text: `از جواب‌هات به هشدارهای ${learned.map((c) => `«${CATEGORY_FA[c]}»`).join("، ")} یاد گرفتم وقتی بد می‌شینی چه شکلی می‌شی، این جلسه زودتر می‌گیرمت`,
    });
  }
  if (backgroundDelayed) {
    notices.push({
      id: "background",
      text: "وقتی این تب پشت بقیه‌ست ممکنه دیرتر ببینمت. برای دقت بیشتر بازش نگه دار",
    });
  }

  const showDeck = phase === "running" || phase === "ended";
  const pendingCount = alerts.filter((a) => a.verdict === "UNCONFIRMED").length;

  return (
    <main className="page monitor" data-phase={phase}>
      <h1 className="visually-hidden">پایش وضعیت بدن</h1>
      <div className="monitor-grid">
        <aside className="monitor-rail">
          <div className="rail-guide">{renderGuide()}</div>
          {showDeck && (
            <div className="rail-deck">
              <AlertDeck alerts={alerts} onVerdict={recordVerdict} />
            </div>
          )}
        </aside>

        <div className="monitor-main">
          <div className="stage" data-phase={phase} data-state={posture.state}>
            <video ref={videoRef} className="stage-video" playsInline muted />
            <canvas ref={canvasRef} className="stage-canvas" aria-hidden />
            {phase === "idle" && (
              <div className="stage-idle">
                <CalibrationFrame personPresent={false} calibrating={false} />
                <span className="chip stage-off">
                  <Icon name="camera-off" size={18} />
                  دوربین خاموشه
                </span>
                <div className="stage-start">
                  <button className={`btn btn-primary btn-lg${busy ? "" : " btn-ring"}`} onClick={startCamera} disabled={busy}>
                    {busy ? <span className="spinner" aria-hidden /> : <Icon name="camera" size={22} live />}
                    {busy ? "دارم دوربینو روشن می‌کنم…" : "روشن کردن دوربین"}
                  </button>
                  <p className="small muted stage-privacy">
                    <Icon name="device" size={18} />
                    تصویرت فقط روی همین دستگاه پردازش می‌شه
                  </p>
                </div>
              </div>
            )}
            {phase === "calibrating" && <CalibrationFrame personPresent={personPresent} calibrating={calibrating} />}
            {phase === "running" && (
              <div className="stage-top">
                <StageBadge posture={posture} />
                <span className="stage-clock num" title="زمان پایش">
                  {clockFa(monitoredSec)}
                </span>
              </div>
            )}
          </div>

          <div className="main-rest">
            {phase === "running" && (
              <>
                <SessionNotice notices={notices} />
                <LiveStrip score={liveScore} monitoredSec={monitoredSec} live={live} breaksTaken={breaksTaken} />
                <Ribbon samples={samplesRef.current} marks={marksRef.current} />
                <SessionControls
                  soundOn={soundOn}
                  onToggleSound={() => {
                    const next = !soundOn;
                    setSoundOn(next);
                    setSoundEnabled(next);
                  }}
                  notifyPerm={notifyPerm}
                  onEnableNotify={() => void askNotificationPermission().then(setNotifyPerm)}
                  onEnd={endSession}
                />
              </>
            )}
            {phase === "ended" && renderSummary()}
          </div>
        </div>
      </div>
    </main>
  );

  function renderGuide() {
    if (phase === "idle") {
      if (error) {
        return (
          <OwlGuide mood="shy" say={`e:${error}`} role="alert">
            <strong>یه چیزی درست پیش نرفت</strong>
            <p>{error}</p>
          </OwlGuide>
        );
      }
      if (busy) {
        return (
          <OwlGuide mood="peek" say="loading">
            <strong>دارم آماده می‌شم…</strong>
            <p>دوربین و مدل تشخیص دارن بار می‌شن. بار اول چند ثانیه طول می‌کشه</p>
          </OwlGuide>
        );
      }
      return (
        <OwlGuide mood="watch" say="intro">
          <strong>سلام! من جغدم</strong>
          <p>دوربینو روشن کن و یه بار صاف بشین! حالت درستتو یاد می‌گیرم، بعدش فقط وقتی لازمه صدات می‌کنم</p>
        </OwlGuide>
      );
    }

    if (phase === "calibrating") {
      return (
        <CalibrationGuide
          personPresent={personPresent}
          hasBaseline={baselineId !== null}
          busy={busy}
          calibrating={calibrating}
          error={error}
          onCalibrate={onCalibrate}
          onStart={onStartSession}
        />
      );
    }

    if (phase === "ended") {
      const actions = (
        <>
          <button className="btn btn-primary" onClick={newSession} disabled={quotaEnded}>
            جلسه جدید
          </button>
          <Link to="/dashboard" className="btn">
            مشاهده داشبورد
          </Link>
        </>
      );
      if (quotaEnded) {
        return (
          <OwlGuide mood="sleep" say="quota-ended" actions={actions}>
            <strong>{user?.guest ? "زمان پایشت تموم شد" : "سهمیه‌ی این ماهت تموم شد"}</strong>
            <p>
              {user?.guest
                ? "خلاصه‌ی این جلسه ذخیره شده و همه‌ی داده‌هات سر جاشه"
                : "خلاصه‌ی این جلسه ذخیره شده. از اول ماه بعد دوباره با هم شروع می‌کنیم"}
            </p>
          </OwlGuide>
        );
      }
      return (
        <OwlGuide mood="happy" say="ended" actions={actions}>
          <strong>تموم شد. اینم خلاصه‌ی جلسه‌ت</strong>
          <p>
            {pendingCount > 0
              ? "هنوز به چند تا هشدار جواب ندادی. الانم می‌تونی، دقت هشدارهام توی داشبورد از همین جوابا درمیاد"
              : "همه‌چی ثبت شد. روند چند روزتو توی داشبورد می‌بینی"}
          </p>
        </OwlGuide>
      );
    }

    // running
    if (breakDue) {
      return (
        <OwlGuide
          mood="watch"
          say={`break:${breakDue}`}
          actions={
            <>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  engineRef.current?.dismissBreak();
                  setBreakDue(null);
                }}
              >
                متوجه شدم
              </button>
              <button
                className="btn btn-sm"
                onClick={() => {
                  engineRef.current?.snoozeBreak();
                  setBreakDue(null);
                }}
              >
                {fa(5)} دقیقه بعد
              </button>
            </>
          }
        >
          <BreakMessage due={breakDue} />
          {breakDue === "move" && <ContentList records={rankByAlertMix(EXERCISES, alertMix).slice(0, 2)} />}
        </OwlGuide>
      );
    }
    // the owl says it the moment you slip; the alert itself still waits the sustain
    if ((posture.state === "deviation" || posture.state === "warning") && posture.category) {
      return (
        <OwlGuide mood="alert" say={`dev:${posture.category}`}>
          <strong>{ALERT_NAME_FA[posture.category]}</strong>
          <p>{ALERT_FIX_FA[posture.category]}</p>
        </OwlGuide>
      );
    }
    if (thanks) {
      return (
        <OwlGuide mood="happy" say={`thanks:${thanks}`}>
          <strong>{thanks === "REAL" ? "مرسی، ثبت شد" : "حق با توئه، ثبتش کردم"}</strong>
          <p>
            {thanks === "REAL"
              ? "دقت هشدارهامو از روی همین جوابا توی داشبورد می‌بینی"
              : "این هشدار تو تمرین‌هایی که آخر جلسه پیشنهاد می‌دم حساب نمی‌شه"}
          </p>
        </OwlGuide>
      );
    }
    if (posture.state === "paused" && personPresent) {
      return (
        <OwlGuide mood="sleep" say="off-task">
          <strong>سرت گرم یه کار دیگه‌ست؟</strong>
          <p>تا وقتی رو به مانیتور نیستی چیزی حساب نمی‌کنم. برگشتی سر کار، دوباره حواسم هست</p>
        </OwlGuide>
      );
    }
    if (posture.state === "paused") {
      return (
        <OwlGuide mood="sleep" say="paused">
          <strong>کجا رفتی؟</strong>
          <p>هر وقت برگشتی جلوی دوربین ادامه می‌دیم. این وقفه از سهمیه‌ت کم نمی‌شه و تو امتیاز هم حساب نمی‌شه</p>
        </OwlGuide>
      );
    }
    return (
      <OwlGuide mood="watch" say="ok">
        <strong>صاف بشین، من حواسم هست</strong>
        <p>هر وقت قوز کنی یا سرت بره جلو، همین‌جا بهت می‌گم</p>
      </OwlGuide>
    );
  }

  function renderSummary() {
    if (!finalStats) return null;
    const monitored = Math.round(finalStats.monitoredMs / 1000);
    const bad = Math.round((finalStats.monitoredMs - finalStats.goodMs) / 1000);
    const cats = Object.keys(alertMix) as Category[];
    return (
      <section className="card stack summary" aria-labelledby="summary-title">
        <h2 id="summary-title">خلاصه‌ی جلسه</h2>
        <dl className="live-strip">
          <div className="stat">
            <dt className="stat-label">امتیاز وضعیت از ۱۰۰</dt>
            <dd className="stat-value">{fa(Math.round(finalStats.postureScore))}</dd>
          </div>
          <div className="stat">
            <dt className="stat-label">زمان پایش</dt>
            <dd className="stat-value">{faDuration(monitored)}</dd>
          </div>
          <div className="stat">
            <dt className="stat-label">زمان با وضعیت نامناسب</dt>
            <dd className="stat-value">{faDuration(bad)}</dd>
          </div>
          <div className="stat">
            <dt className="stat-label">هشدار</dt>
            <dd className="stat-value">{fa(alerts.filter((a) => a.verdict !== "FALSE").length)}</dd>
          </div>
        </dl>
        {comparedId && <SessionCompare sessionId={comparedId} heading="h3" />}
        <Ribbon samples={samplesRef.current} marks={marksRef.current} />

        {cats.length === 0 ? (
          <p className="muted">توی این جلسه هشداری لازم نشد</p>
        ) : (
          <ul className="summary-cats">
            {cats.map((c) => (
              <li key={c} className="row">
                <CategoryGlyph category={c} size={22} />
                <span>{CATEGORY_FA[c]}</span>
                <span className="num muted">{fa(alertMix[c] ?? 0)} بار</span>
              </li>
            ))}
          </ul>
        )}

        {finalEye && <EyeSummary stats={finalEye} />}

        <h3>دو تا تمرین برای همین جلسه</h3>
        <ContentList records={rankByAlertMix(EXERCISES, alertMix).slice(0, 2)} />
      </section>
    );
  }
}
