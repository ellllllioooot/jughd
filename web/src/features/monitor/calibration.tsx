import { OwlGuide } from "../../design/guide";
import { fa } from "../../design/persian";

interface Props {
  personPresent: boolean;
  hasBaseline: boolean;
  busy: boolean;
  calibrating: boolean;
  error: string | null;
  onCalibrate: () => void;
  onStart: () => void;
}

/** Calibration (T023), told by the owl: sit well and save the reference posture, then start a
 *  session or recalibrate. A stored baseline skips straight to the start/recalibrate choice. */
export function CalibrationGuide({ personPresent, hasBaseline, busy, calibrating, error, onCalibrate, onStart }: Props) {
  const starting = busy && !calibrating;
  const calibrateBtn = (
    <button
      className={`btn ${hasBaseline ? "" : "btn-primary"}`}
      disabled={!personPresent || busy}
      onClick={onCalibrate}
    >
      {calibrating && <span className="spinner" aria-hidden />}
      {calibrating ? "ثابت بمون…" : hasBaseline ? "ثبت دوباره" : "ثبت حالت اولیه"}
    </button>
  );
  const actions = hasBaseline ? (
    <>
      <button className="btn btn-primary" disabled={busy} onClick={onStart}>
        {starting && <span className="spinner" aria-hidden />}
        شروع جلسه
      </button>
      {calibrateBtn}
    </>
  ) : (
    calibrateBtn
  );

  if (error) {
    return (
      <OwlGuide mood="shy" say={`e:${error}`} role="alert" actions={actions}>
        <strong>یه چیزی درست پیش نرفت.</strong>
        <p>{error}</p>
      </OwlGuide>
    );
  }
  if (calibrating) {
    return (
      <OwlGuide mood="watch" say="calibrating" actions={actions}>
        <strong>ثابت بمون…</strong>
        <p>{fa(2)} ثانیه همین‌جوری بمون، دارم حالت درستتو یاد می‌گیرم.</p>
      </OwlGuide>
    );
  }
  if (!personPresent) {
    return (
      <OwlGuide mood="watch" say="absent" actions={actions}>
        <strong>هنوز نمی‌بینمت.</strong>
        <p>جوری بشین که سر و شونه‌هات توی قاب باشن. خطچین روی تصویر کمکت می‌کنه.</p>
      </OwlGuide>
    );
  }
  if (hasBaseline) {
    return (
      <OwlGuide mood="happy" say="ready" actions={actions}>
        <strong>حالت درستتو یادمه.</strong>
        <p>هر وقت آماده بودی جلسه رو شروع کن. اگه جای دوربین، صندلی یا میز عوض شده، اول دوباره ثبتش کن.</p>
      </OwlGuide>
    );
  }
  return (
    <OwlGuide mood="watch" say="present" actions={actions}>
      <strong>دیدمت!</strong>
      <p>
        صاف و راحت بشین، شونه‌ها رها، مستقیم به دوربین نگاه کن. بعد دکمه رو بزن و {fa(2)} ثانیه تکون نخور.
      </p>
    </OwlGuide>
  );
}

/** Seat guide over the camera: a head oval and shoulder line in landmark style. While the
    2-second hold runs, the oval fills in as a countdown ring. */
export function CalibrationFrame({ personPresent, calibrating }: { personPresent: boolean; calibrating: boolean }) {
  return (
    <svg className="calib-frame" data-ready={personPresent} viewBox="0 0 640 480" aria-hidden>
      <ellipse className="calib-line" cx="320" cy="180" rx="72" ry="90" />
      <path className="calib-line" d="M140 440 Q320 300 500 440" />
      {calibrating && <ellipse className="calib-ring" cx="320" cy="180" rx="72" ry="90" pathLength={100} />}
    </svg>
  );
}
