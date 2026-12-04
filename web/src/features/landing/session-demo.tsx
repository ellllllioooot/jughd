import { useEffect, useRef, useState } from "react";
import { Stage, Window, Bar, Roll, Collapse, type Act } from "../../stageshow";
import { clock } from "../../stageshow/clock";
import { easeInOutCubic } from "../../stageshow/util";
import { Owl, type OwlMood } from "../../design/owl";
import { CategoryGlyph } from "../../design/glyphs";
import { fa } from "../../design/persian";
import { prefersReducedMotion } from "../../design/motion";
import { ALERT_CUE_FA, CATEGORY_FA } from "../../lib/messages";
import "./session-demo.css";

/* A scripted, synthetic monitor session for the landing page: the head drifts forward,
   the owl names it, an alert card arrives, the cursor answers it, the card flies off.
   No camera, no real data: the figure is an SVG drawing and every number is made up. */

type Scene = {
  bent: boolean; // head drifted forward and down
  named: boolean; // the engine has called it a deviation
  card: "none" | "up" | "leaving" | "gone";
  answered: number;
  score: number;
  cm: number;
  say: string;
  mood: OwlMood;
};

const OK_SAY = "صاف بشین، من حواسم هست.";

const INITIAL: Scene = {
  bent: false,
  named: false,
  card: "none",
  answered: 0,
  score: 94,
  cm: 62,
  say: OK_SAY,
  mood: "watch",
};

// the still frame tells the story: head forward, owl alert, card waiting for an answer
const POSTER: Scene = {
  ...INITIAL,
  bent: true,
  named: true,
  card: "up",
  score: 91,
  cm: 51,
  say: "سرت رفته جلو.",
  mood: "alert",
};

async function script(act: Act<Scene>) {
  await act.wait(1400);
  await act.set({ bent: true, cm: 51 });
  await act.wait(1500);
  await act.set({ named: true, mood: "alert", say: "سرت رفته جلو.", score: 91 });
  await act.wait(800);
  await act.set({ card: "up" });
  await act.wait(1200);
  await act.move("yes");
  await act.click();
  await act.set({ card: "leaving" });
  await act.wait(380);
  await act.set({ card: "gone", answered: 1, mood: "happy", say: "مرسی، ثبت شد." });
  await act.wait(1100);
  await act.set({ bent: false, named: false, cm: 62, mood: "watch", say: "همینه. همین‌طوری بمون." });
  await act.wait(2800);
}

/** Eases a number toward its target on the stage clock (SVG line ends can't be CSS-transitioned). */
function useEased(target: number, ms = 1100) {
  const [value, setValue] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    if (prefersReducedMotion()) {
      current.current = target;
      setValue(target);
      return;
    }
    const from = current.current;
    const start = clock.now();
    let id = 0;
    const tick = () => {
      const t = Math.min(1, (clock.now() - start) / ms);
      current.current = from + (target - from) * easeInOutCubic(t);
      setValue(current.current);
      if (t < 1) id = clock.raf(tick);
    };
    id = clock.raf(tick);
    return () => clock.cancelRaf(id);
  }, [target, ms]);
  return value;
}

/** The camera panel: a drawn figure with the same five bones the engine measures. */
function Figure({ bent, named }: { bent: boolean; named: boolean }) {
  const p = useEased(bent ? 1 : 0);
  const at = (a: number, b: number) => a + (b - a) * p;
  const head = { x: 200, y: at(104, 130), r: at(40, 46) };
  const nose = { x: 200, y: at(120, 148) };
  const earL = { x: at(171, 168), y: at(112, 140) };
  const earR = { x: at(229, 232), y: at(112, 140) };
  const shL = { x: 128, y: 222 };
  const shR = { x: 272, y: 222 };
  const neckTop = head.y + head.r * 0.6;
  const bones: [typeof nose, typeof nose][] = [
    [earL, shL],
    [earR, shR],
    [shL, shR],
    [earL, nose],
    [nose, earR],
  ];
  return (
    <svg className="sd-figure" viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" data-named={named || undefined}>
      <path
        className="sd-body"
        d="M56 300 C58 260 84 230 128 220 C152 214 168 212 182 210 L218 210 C232 212 248 214 272 220 C316 230 342 260 344 300 Z"
      />
      <path className="sd-body" d={`M182 ${neckTop} L218 ${neckTop} L222 214 L178 214 Z`} />
      <circle className="sd-body" cx={head.x} cy={head.y} r={head.r} />
      {bones.map(([a, b], i) => (
        <line key={i} className="sd-bone" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
      ))}
      {[nose, earL, earR, shL, shR].map((pt, i) => (
        <circle key={i} className="sd-joint" cx={pt.x} cy={pt.y} r={3.5} />
      ))}
    </svg>
  );
}

function SceneView({ s }: { s: Scene }) {
  const waiting = s.card === "up" ? 1 : 0;
  return (
    <Window title="جغد" className="sd-window" lights="grey">
      <div className="sd-body-grid" dir="rtl">
        <div className="sd-rail">
          <div className="sd-guide">
            <Owl size={52} mood={s.mood} look={s.named ? { x: -0.6, y: 0.4 } : { x: 0, y: 0 }} />
            <p className="sd-say" key={s.say}>
              {s.say}
            </p>
          </div>

          <div className="sd-deck">
            <div className="sd-deck-head">
              <span className="sd-deck-title">هشدارها</span>
              {waiting > 0 && <span className="sd-pill">{fa(waiting)} منتظر جواب</span>}
            </div>
            <Collapse open={s.card === "up" || s.card === "leaving"} reveal="drop">
              <article className="sd-card" data-leaving={s.card === "leaving" || undefined}>
                <div className="sd-card-top">
                  <span className="sd-chip-alert">
                    <CategoryGlyph category="NECK" size={16} />
                    {CATEGORY_FA.NECK}
                  </span>
                  <Bar w={36} tone={4} />
                </div>
                <p className="sd-cue">{ALERT_CUE_FA.NECK}</p>
                <Bar w="72%" tone={3} />
                <div className="sd-actions">
                  <span className="sd-btn sd-btn-yes" data-target="yes">
                    آره، درست بود
                  </span>
                  <span className="sd-btn">نه، اشتباه بود</span>
                </div>
              </article>
            </Collapse>
            <Collapse open={s.answered > 0}>
              <div className="sd-tally">
                <i />
                <span>
                  {fa(s.answered)} جواب: {fa(s.answered)} درست، {fa(0)} اشتباه
                </span>
              </div>
            </Collapse>
          </div>
        </div>

        <div className="sd-main">
          <div className="sd-cam">
            <Figure bent={s.bent} named={s.named} />
            <span className={s.named ? "sd-badge sd-badge-alert" : "sd-badge"}>
              {s.named ? (
                <>
                  <CategoryGlyph category="NECK" size={16} />
                  {CATEGORY_FA.NECK}
                </>
              ) : (
                "وضعیتت خوبه"
              )}
            </span>
          </div>
          <dl className="sd-strip" data-target="rest">
            <div>
              <dt>امتیاز وضعیت از ۱۰۰</dt>
              <dd>
                <Roll delay={500}>{fa(s.score)}</Roll>
              </dd>
            </div>
            <div>
              <dt>فاصله تا صفحه</dt>
              <dd>
                <Roll>{`${fa(s.cm)} سانت`}</Roll>
              </dd>
            </div>
            <div aria-hidden>
              <Bar w={64} tone={3} />
              <Bar w={40} h={10} tone={4} style={{ marginBlockStart: 10 }} />
            </div>
          </dl>
        </div>
      </div>
    </Window>
  );
}

const TOKENS = {
  "--ss-canvas": "#0a0f24",
  "--ss-surface": "#111936",
  "--ss-chrome": "#0e1530",
  "--ss-raised": "#18224a",
  "--ss-well": "#0a0f24",
  "--ss-line": "#26325f",
  "--ss-line-faint": "#1c2650",
  "--ss-text": "#9fa8c8",
  "--ss-text-strong": "#f2ebdd",
  "--ss-text-faint": "#9fa8c8",
  "--ss-ink-1": "rgba(242, 235, 221, 0.05)",
  "--ss-ink-2": "rgba(242, 235, 221, 0.08)",
  "--ss-ink-3": "rgba(242, 235, 221, 0.11)",
  "--ss-ink-4": "rgba(242, 235, 221, 0.15)",
  "--ss-ink-5": "rgba(242, 235, 221, 0.2)",
  "--ss-accent": "#5bc0b0",
  // depth from a 1px ring, not a shadow (DESIGN.md: tonal depth)
  "--ss-shadow-window": "0 0 0 1px #26325f",
  "--ss-shadow-hero": "0 0 0 1px #26325f",
  "--ss-font": "var(--font-sans)",
  "--ss-radius-window": "18px",
} as const;

/** The landing demo, labeled as synthetic. Plays once when it scrolls into view; the button replays it. */
export function SessionDemo() {
  const [run, setRun] = useState(0);
  return (
    <figure className="session-demo">
      <p className="visually-hidden">
        نمایش یه جلسه: سر آروم جلو می‌ره، جغد می‌گه «گردن»، یه کارت هشدار میاد، جواب «آره، درست بود» داده می‌شه و
        کارت کنار می‌ره.
      </p>
      <div aria-hidden dir="ltr">
      <Stage<Scene>
        key={run}
        width={760}
        height={470}
        compact={{ below: 600, width: 358, height: 560 }}
        initial={INITIAL}
        poster={POSTER}
        script={script}
        play="once"
        theme="dark"
        tokens={TOKENS}
        cursor={{ at: "rest", ripple: true }}
        className="sd"
      >
        {(s) => <SceneView s={s} />}
      </Stage>
      </div>
      <figcaption className="session-demo-cap">
        <span className="chip">نمایشی</span>
        <span className="small muted">یه جلسه‌ی ساختگی. تصویر واقعی نیست، فقط نشون می‌ده جغد چی کار می‌کنه.</span>
        <button type="button" className="btn btn-ghost" onClick={() => setRun((r) => r + 1)}>
          دوباره نشونم بده
        </button>
      </figcaption>
    </figure>
  );
}
