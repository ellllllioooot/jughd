import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "./auth-context";
import { toPersianError } from "../../lib/errors";
import { Owl, type OwlMood } from "../../design/owl";
import { fa } from "../../design/persian";
import { prefersReducedMotion } from "../../design/motion";
import "./auth.css";

type Mode = "login" | "register";
type FieldName = "id" | "email" | "username" | "password";

// fixed, sparse sky (percent positions): the same night every visit
const STARS: [number, number][] = [
  [8, 12], [22, 6], [37, 18], [55, 9], [71, 15], [86, 7], [93, 24], [14, 30], [64, 28],
];

/** Login and register on one sheet: the tabs swap the form without reloading the scene,
    and the owl reacts to what the user is doing (looks at the field, covers its eyes for the password). */
export default function AuthPage({ mode }: { mode: Mode }) {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [id, setId] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [focus, setFocus] = useState<FieldName | "toggle" | null>(null);
  const [fieldErr, setFieldErr] = useState<{ field: FieldName; msg: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    setFieldErr(null);
    setError(null);
  }, [mode]);

  function fail(field: FieldName | null, msg: string) {
    if (field) setFieldErr({ field, msg });
    else setError(msg);
    if (!prefersReducedMotion()) {
      formRef.current?.animate(
        [{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(0)" }],
        { duration: 320, easing: "ease-out" }
      );
    }
    if (field) document.getElementById(`auth-${field}`)?.focus();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErr(null);
    if (mode === "login") {
      if (!id.trim()) return fail("id", "ایمیل یا نام کاربریتو بنویس.");
      if (!password) return fail("password", "رمزتو بنویس.");
    } else {
      if (!email.includes("@")) return fail("email", "ایمیلت درست به نظر نمیاد.");
      if (!/^[a-z0-9_]{3,32}$/.test(username)) {
        return fail("username", `نام کاربری باید ${fa(3)} تا ${fa(32)} حرف باشه: حروف کوچیک انگلیسی، عدد یا _`);
      }
      if (password.length < 8) return fail("password", `رمز باید دست‌کم ${fa(8)} حرف باشه.`);
    }
    setBusy(true);
    try {
      if (mode === "login") await login({ emailOrUsername: id.trim(), password });
      else await register({ email: email.trim().toLowerCase(), username, password });
      navigate("/monitor", { replace: true });
    } catch (err) {
      fail(null, toPersianError(err));
    } finally {
      setBusy(false);
    }
  }

  const textFocus = focus === "id" || focus === "email" || focus === "username";
  const typed = focus === "id" ? id : focus === "email" ? email : username;
  const pwFocus = focus === "password" || focus === "toggle";
  const mood: OwlMood = pwFocus ? (showPw ? "peek" : "shy") : error || fieldErr ? "alert" : "watch";
  // follow the caret along the (LTR) field
  const look = textFocus ? { x: Math.max(-1, Math.min(1, -1 + typed.length / 14)), y: 1 } : { x: 0, y: 0 };

  const say = pwFocus
    ? showPw
      ? "رمزت الان روی صفحه پیداست."
      : "چشمامو بستم. راحت بنویس."
    : busy
      ? mode === "login"
        ? "دارم در رو باز می‌کنم…"
        : "دارم لونه‌تو می‌سازم…"
      : error || fieldErr
        ? "یه جای کار می‌لنگه. پایینو ببین."
        : mode === "login"
          ? "خوش برگشتی! بیا ادامه بدیم."
          : "سلام! یه حساب بساز تا حالت درست نشستنتو یادم بمونه.";

  const fieldProps = (name: FieldName) => ({
    id: `auth-${name}`,
    className: "input",
    dir: "ltr" as const,
    onFocus: () => setFocus(name),
    onBlur: () => setFocus(null),
    "aria-invalid": fieldErr?.field === name || undefined,
    "aria-describedby": fieldErr?.field === name ? `auth-${name}-err` : undefined,
  });
  const errFor = (name: FieldName) =>
    fieldErr?.field === name && (
      <p id={`auth-${name}-err`} className="field-error" role="alert">
        {fieldErr.msg}
      </p>
    );

  return (
    <main className="auth">
      <div className="auth-sky" aria-hidden>
        {STARS.map(([x, y]) => (
          <i key={`${x}-${y}`} style={{ insetInlineStart: `${x}%`, insetBlockStart: `${y}%` }} />
        ))}
      </div>
      <Link to="/" className="btn btn-ghost auth-home">
        جغد
      </Link>

      <div className="auth-perch">
        <Owl size={112} mood={mood} look={look} />
        <p className="auth-say" key={say}>
          {say}
        </p>
      </div>

      <section className="auth-sheet" aria-labelledby="auth-title">
        <h1 id="auth-title" className="visually-hidden">
          {mode === "login" ? "ورود به جغد" : "ساخت حساب جغد"}
        </h1>
        <nav className="auth-tabs" aria-label="ورود یا ساخت حساب">
          <NavLink to="/login" replace>
            ورود
          </NavLink>
          <NavLink to="/register" replace>
            ساخت حساب
          </NavLink>
        </nav>

        <form ref={formRef} className="auth-form" onSubmit={onSubmit} noValidate>
          {mode === "login" ? (
            <div className="field">
              <label htmlFor="auth-id">ایمیل یا نام کاربری</label>
              <input {...fieldProps("id")} value={id} onChange={(e) => setId(e.target.value)} autoComplete="username" />
              {errFor("id")}
            </div>
          ) : (
            <>
              <div className="field">
                <label htmlFor="auth-email">ایمیل</label>
                <input
                  {...fieldProps("email")}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
                {errFor("email")}
              </div>
              <div className="field">
                <label htmlFor="auth-username">نام کاربری</label>
                <input
                  {...fieldProps("username")}
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  autoComplete="username"
                />
                {errFor("username") || <p className="xs muted">حروف کوچیک انگلیسی، عدد و _</p>}
              </div>
            </>
          )}

          <div className="field">
            <label htmlFor="auth-password">رمز عبور</label>
            <div className="pw">
              <input
                {...fieldProps("password")}
                type={showPw ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
              />
              <button
                type="button"
                className="pw-toggle"
                aria-controls="auth-password"
                onFocus={() => setFocus("toggle")}
                onBlur={() => setFocus(null)}
                onClick={() => setShowPw((v) => !v)}
              >
                {showPw ? "پنهان کن" : "نشون بده"}
              </button>
            </div>
            {errFor("password") ||
              (mode === "register" && <p className="xs muted">دست‌کم {fa(8)} حرف</p>)}
          </div>

          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}

          <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
            {busy && <span className="spinner" aria-hidden />}
            {mode === "login" ? (busy ? "دارم واردت می‌کنم…" : "ورود") : busy ? "دارم حسابتو می‌سازم…" : "ساخت حساب"}
          </button>
        </form>

        <p className="xs muted auth-note">تصویر دوربینت هیچ‌وقت از دستگاهت بیرون نمی‌ره. فقط چند تا عدد، مثل جای سر و شونه‌ها، ذخیره می‌شه.</p>
      </section>
    </main>
  );
}
