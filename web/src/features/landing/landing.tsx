import { Link } from "react-router-dom";
import { Owl } from "../../design/owl";
import { CategoryGlyph } from "../../design/glyphs";
import { fa } from "../../design/persian";
import { ALERT_CUE_FA, CATEGORY_FA } from "../../lib/messages";
import { HANSRAJ_2014, NECK_FLEXION_DEG, NIOSH_97_141, PATEL_1991, THRESHOLDS } from "../../engine/thresholds";
import { SessionDemo } from "./session-demo";
import { LiveStats } from "./stats";
import "./landing.css";

const CATEGORIES = ["NECK", "SHOULDER", "SLOUCH", "LEAN"] as const;

// fixed, sparse sky (percent positions): the same night every visit
const STARS: [number, number][] = [
  [6, 10], [19, 4], [33, 14], [52, 6], [68, 12], [84, 5], [94, 18], [12, 26], [46, 22],
];

const SUSTAIN_S = THRESHOLDS.NECK.sustainMs / 1000;
const COOLDOWN_MIN = THRESHOLDS.NECK.cooldownMs / 60_000;

export default function LandingPage() {
  return (
    <div className="landing">
      <div className="landing-sky" aria-hidden>
        {STARS.map(([x, y]) => (
          <i key={`${x}-${y}`} style={{ insetInlineStart: `${x}%`, insetBlockStart: `${y}%` }} />
        ))}
      </div>


      <main>
        <section className="page hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <Owl size={104} className="hero-owl" />
            <h1 id="hero-title" className="hero-title">
              هر هشدار
              <br />
              <span className="end-eyes" style={{ whiteSpace: "nowrap" }}>
                دلیلش رو می‌گه
              </span>
            </h1>
            <p className="hero-lead">
              با دوربین لپ‌تاپت حواسش به نشستنته
              <br />
              سر جلو، شونه‌ی گرد، قوز: اسمشو می‌بره
              <br />
              تصویرت از دستگاهت بیرون نمی‌ره
            </p>
            <div className="hero-actions">
              <Link to="/register" className="btn btn-primary btn-lg btn-ring">
                شروع رایگان
              </Link>
              <Link to="/login" className="btn btn-lg">
                ورود
              </Link>
            </div>
            <p className="small muted end-breath">{fa(12)} ساعت پایش رایگان در ماه</p>
          </div>
          <div className="hero-demo">
            <SessionDemo />
          </div>
        </section>

        <section className="page landing-section names" aria-labelledby="names-title">
          <div className="section-head">
            <h2 id="names-title">سه تا چیز رو اسم می‌بره</h2>
            <p className="muted">
              اول چند ثانیه صاف می‌شینی تا حالت خودتو یاد بگیره. از اون به بعد جای گوش‌ها، بینی و شونه‌هاتو با همون حالت
              مقایسه می‌کنه، نه با یه آدم فرضی
            </p>
            <p className="muted">
              تا {fa(SUSTAIN_S)} ثانیه کج نمونی چیزی نمی‌گه. اگه همون‌طوری بمونی، تا {fa(COOLDOWN_MIN)} دقیقه همونو
              تکرار نمی‌کنه
            </p>
          </div>
          <ul className="names-list">
            {CATEGORIES.map((c) => (
              <li key={c}>
                <span className="names-glyph">
                  <CategoryGlyph category={c} size={30} live />
                </span>
                <div>
                  <h3>{CATEGORY_FA[c]}</h3>
                  <p className="names-cue">«{ALERT_CUE_FA[c]}»</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="page landing-section privacy" aria-labelledby="privacy-title">
          <div className="section-head">
            <h2 id="privacy-title">تصویرت پیش خودت می‌مونه</h2>
            <p className="muted">
              تشخیص بدن کامل توی مرورگرت انجام می‌شه. هیچ عکس یا فیلمی جایی فرستاده نمی‌شه
            </p>
          </div>
          <dl className="privacy-list">
            <div>
              <dt>تصویر و فیلم دوربین</dt>
              <dd className="privacy-no">هیچ‌وقت</dd>
            </div>
            <div>
              <dt>چند تا عدد، مثل جای سر و شونه‌ها</dt>
              <dd>ذخیره می‌شه</dd>
            </div>
            <div>
              <dt>جوابی که به هر هشدار می‌دی</dt>
              <dd>ذخیره می‌شه</dd>
            </div>
          </dl>
        </section>

        <section className="page landing-section science" aria-labelledby="science-title">
          <h2 id="science-title">از کجا می‌دونه؟</h2>
          <ul className="science-list">
            <li>
              <p>
                از حدود {fa(NECK_FLEXION_DEG)} درجه خم شدن سر به جلو، فشار روی گردن تند بالا می‌ره. هشدار «گردن» روی همین
                حساب شده
              </p>
              <a href={HANSRAJ_2014.url} target="_blank" rel="noreferrer">
                Hansraj، {fa(2014)}
              </a>
            </li>
            <li>
              <p>دردهای گردن و شونه با وضعیت بدن موقع کار رابطه دارن. هشدارهای «شانه‌ها» و «نشستن قوزکرده» از اینجان</p>
              <a href={NIOSH_97_141.url} target="_blank" rel="noreferrer">
                NIOSH، {fa(1997)}
              </a>
            </li>
            <li>
              <p>موقع کار با صفحه آدم کمتر پلک می‌زنه. جغد توی جلسه پلک‌هاتم می‌شمره</p>
              <a href={PATEL_1991.url} target="_blank" rel="noreferrer">
                Patel و همکاران، {fa(1991)}
              </a>
            </li>
          </ul>
        </section>

        <LiveStats />
      </main>

      <footer className="page landing-foot">
        <div className="landing-foot-cta">
          <Owl size={48} mood="happy" />
          <Link to="/register" className="btn btn-primary">
            شروع رایگان
          </Link>
        </div>
        <p className="xs muted">جغد ابزار پزشکی نیست. اگه درد داری، با پزشک حرف بزن</p>
      </footer>
    </div>
  );
}
