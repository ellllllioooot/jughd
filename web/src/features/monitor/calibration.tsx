interface Props {
  personPresent: boolean;
  hasBaseline: boolean;
  busy: boolean;
  calibrating: boolean;
  error: string | null;
  onCalibrate: () => void;
  onStart: () => void;
}

/** Calibration (T023): sit well and save the reference posture, then start a session or
 *  recalibrate. A stored baseline skips straight to the start/recalibrate choice. */
export function CalibrationPanel({ personPresent, hasBaseline, busy, calibrating, error, onCalibrate, onStart }: Props) {
  return (
    <section className="stack card">
      <h2>{hasBaseline ? "وضعیت اولیه آماده است" : "تنظیم وضعیت اولیه"}</h2>
      <p>
        {hasBaseline
          ? "جلسه را شروع کنید. اگر جای دوربین، صندلی یا میز عوض شده، اول دوباره تنظیم کنید."
          : "صاف و راحت بنشینید، شانه‌ها را رها کنید و مستقیم به دوربین نگاه کنید."}
      </p>
      {!personPresent ? (
        <p className="field-error">شخصی در تصویر دیده نشد. برای تنظیم، جلوی دوربین بنشینید.</p>
      ) : (
        !hasBaseline && <p style={{ color: "var(--color-ok)" }}>شخص شناسایی شد — آماده تنظیم.</p>
      )}
      {error && <p className="field-error">{error}</p>}
      {hasBaseline ? (
        <div className="row">
          <button className="btn btn-primary" disabled={busy} onClick={onStart}>
            {busy && !calibrating ? "در حال شروع…" : "شروع جلسه"}
          </button>
          <button className="btn" disabled={!personPresent || busy} onClick={onCalibrate}>
            {calibrating ? "ثابت بمانید…" : "تنظیم مجدد"}
          </button>
        </div>
      ) : (
        <button className="btn btn-primary" disabled={!personPresent || busy} onClick={onCalibrate}>
          {calibrating ? "ثابت بمانید…" : "تنظیم وضعیت اولیه"}
        </button>
      )}
    </section>
  );
}
