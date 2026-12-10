import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/auth-context";
import { Owl, type OwlMood } from "../../design/owl";
import { OwlGuide } from "../../design/guide";
import { CategoryGlyph } from "../../design/glyphs";
import { fa } from "../../design/persian";
import { CATEGORY_FA } from "../../lib/messages";
import { deviceInfo } from "../../lib/device";
import { track } from "../../lib/track";
import { prefetchVision } from "../../engine/pose";
import { toPersianError } from "../../lib/errors";
import "./expo.css";

// the expo offer; the API's GUEST_SECONDS default is the same 120 hours
const GUEST_HOURS = 120;
const CATEGORIES = ["NECK", "SHOULDER", "SLOUCH", "LEAN"] as const;

// fixed, sparse sky (percent positions): the same night every visit
const STARS: [number, number][] = [
  [7, 9], [21, 4], [35, 15], [53, 7], [69, 13], [85, 6], [93, 21], [12, 27], [62, 25], [44, 31],
];

/** The page the expo banner's QR code opens: the owl explains itself in a few popups,
    then a guest account (no login, a lifetime allowance) starts monitoring. */
export default function ExpoPage() {
  const { user, loading, startGuest } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const src = params.get("src");
  const source = src && /^[a-z0-9-]{1,32}$/.test(src) ? src : "expo";
  const [open, setOpen] = useState(true);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const phone = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // funnel steps for the admin dashboard: the scan, how far into the popups, the start tap
  useEffect(() => track("expo_open", { src: source }), [source]);
  // the model downloads while the popups are read, so start opens the camera without the long wait
  useEffect(() => prefetchVision(), []);
  useEffect(() => {
    if (open) track("intro_step", { step, src: source });
  }, [open, step, source]);

  async function start() {
    track("start_tap", { src: source });
    setBusy(true);
    setError(null);
    try {
      // a returning guest (or a signed-in user) keeps their account
      if (!user) await startGuest({ source, device: deviceInfo() });
      navigate("/monitor");
    } catch (err) {
      setError(toPersianError(err));
      setBusy(false);
    }
  }

  async function shareLink() {
    const url = `${location.origin}/expo`;
    try {
      if (navigator.share) await navigator.share({ title: "جغد", url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      /* share sheet dismissed */
    }
  }

  const steps: { mood: OwlMood; title: string; body: ReactNode }[] = [
    {
      mood: "watch",
      title: "سلام! من جغدم.",
      body: (
        <>
          <p>
            با دوربین لپ‌تاپ یا گوشیت حواسم به نشستنت هست. وقتی قوز کنی یا سرت بره جلو، بهت می‌گم و دلیلشم
            می‌گم.
          </p>
          <p className="expo-gift">{fa(GUEST_HOURS)} ساعت پایش رایگان، بدون ثبت‌نام.</p>
        </>
      ),
    },
    {
      mood: "alert",
      title: "هر هشدار دلیلش رو می‌گه.",
      body: (
        <>
          <p>فقط نمی‌گم بد نشستی. اسم همون چیزی رو می‌برم که کج شده:</p>
          <ul className="expo-names">
            {CATEGORIES.map((c) => (
              <li key={c}>
                <CategoryGlyph category={c} size={24} />
                {CATEGORY_FA[c]}
              </li>
            ))}
          </ul>
        </>
      ),
    },
    {
      mood: "happy",
      title: "چطوری کار می‌کنه؟",
      body: (
        <ol className="expo-how">
          <li>گوشی یا لپ‌تاپو جلوت بذار، طوری که سر و شونه‌هات توی تصویر باشه.</li>
          <li>چند ثانیه صاف بشین تا حالت درست خودتو یاد بگیرم.</li>
          <li>هشدار که اومد، بگو درست بود یا الکی. با همین جوابا دقیق‌تر می‌شم.</li>
        </ol>
      ),
    },
    {
      mood: "shy",
      title: "تصویرت پیش خودت می‌مونه.",
      body: (
        <>
          <p>
            تشخیص کامل توی مرورگر خودت انجام می‌شه و هیچ عکس یا فیلمی جایی نمی‌ره. فقط چند تا عدد، مثل جای سر و
            شونه‌ها، و مشخصات دستگاهت، مثل مرورگر و اندازه‌ی صفحه، ذخیره می‌شه تا جغد بهتر بشه.
          </p>
          {phone && (
            <div className="expo-laptop">
              <p className="small">با گوشی هم کار می‌کنم، ولی پشت لپ‌تاپ بهتر می‌بینمت. لینکو برای خودت بفرست.</p>
              <button className="btn btn-sm" onClick={shareLink}>
                {copied ? "لینک کپی شد" : "فرستادن لینک"}
              </button>
            </div>
          )}
        </>
      ),
    },
  ];
  const last = step === steps.length - 1;
  const s = steps[step];

  const startBtn = (
    <button className="btn btn-primary" onClick={start} disabled={busy || loading}>
      {busy && <span className="spinner" aria-hidden />}
      {busy ? "یه لحظه…" : user ? "بریم سراغ پایش" : "بزن بریم"}
    </button>
  );
  const errorLine = error && (
    <p className="field-error" role="alert">
      {error}
    </p>
  );

  return (
    <main className="expo">
      <div className="expo-sky" aria-hidden>
        {STARS.map(([x, y]) => (
          <i key={`${x}-${y}`} style={{ insetInlineStart: `${x}%`, insetBlockStart: `${y}%` }} />
        ))}
      </div>
      <Link to="/" className="btn btn-ghost expo-home">
        جغد
      </Link>

      <Owl size={120} mood="watch" className="expo-owl" />
      <h1 className="expo-title">{fa(GUEST_HOURS)} ساعت پایش رایگان، بدون ثبت‌نام.</h1>
      <p className="expo-lead">
        جغد با دوربین لپ‌تاپ یا گوشیت حواسش به نشستنته. هر بار که کج بشی، می‌گه چی شده و چی کار کنی.
      </p>
      <div className="expo-actions">
        {startBtn}
        <button
          className="btn"
          onClick={() => {
            setStep(0);
            setOpen(true);
          }}
        >
          دوباره توضیح بده
        </button>
      </div>
      {!open && errorLine}
      <p className="xs muted expo-note">جغد ابزار پزشکی نیست. اگه درد داری، با پزشک حرف بزن.</p>

      <dialog ref={dialogRef} className="expo-pop" aria-label="آشنایی با جغد" onClose={() => setOpen(false)}>
        <OwlGuide
          mood={s.mood}
          say={`step-${step}`}
          size={72}
          actions={
            <>
              {step > 0 && (
                <button className="btn btn-ghost" onClick={() => setStep(step - 1)}>
                  قبلی
                </button>
              )}
              {last ? (
                startBtn
              ) : (
                <button className="btn btn-primary" onClick={() => setStep(step + 1)}>
                  بعدی
                </button>
              )}
            </>
          }
        >
          <strong>{s.title}</strong>
          {s.body}
          {open && errorLine}
        </OwlGuide>
        <div className="expo-dots" aria-hidden>
          {steps.map((_, i) => (
            <i key={i} data-on={i === step || undefined} />
          ))}
        </div>
        <button className="btn btn-ghost btn-sm expo-pop-close" onClick={() => setOpen(false)}>
          بستن
        </button>
      </dialog>
    </main>
  );
}
