// Builds the expo banner assets in this folder: QR, owl, logo, category glyphs, and the
// 70 x 290 cm banner (vector PDF + PNGs). Needs Google Chrome and pdftocairo (poppler-utils).
// Run from any folder that has the two npm deps:
//   npm i playwright-core qrcode && node /path/to/assets/render.mjs
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(pathToFileURL(join(process.cwd(), "/")));
const { chromium } = require("playwright-core");
const QRCode = require("qrcode");

// plain 443: a Cloudflare Origin Rule sends it to the server's :2087 (443 there is another
// service), and many VPNs pass only 80 and 443. :2087/expo still works for banners printed earlier.
const URL_QR = "https://jughd.vanafast.com/expo";

const OUT = dirname(fileURLToPath(import.meta.url));
const FONT = pathToFileURL(join(OUT, "../web/src/design/fonts/Vazirmatn-Variable.ttf")).href;
const C = {
  bg: "#0a0f24", surface: "#111936", surface2: "#18224a", border: "#2a3770",
  ink: "#f2ebdd", muted: "#9fa8c8", teal: "#5bc0b0", tealDeep: "#1f5f63", amber: "#ffb547",
  owlBody: "#2b3b7d", owlWing: "#1e2a5e", owlBelly: "#35488f", owlFace: "#3a4f9c", owlBone: "#e9dfc9",
};

// same drawing as web/src/design/owl.tsx (moods "watch" and "shy")
function owl(mood = "watch") {
  const eye = (x, y) => `<circle cx="${x}" cy="${y}" r="17" fill="${C.amber}" opacity="0.1"/>
    <circle cx="${x}" cy="${y}" r="14" fill="${C.bg}"/><circle cx="${x}" cy="${y}" r="10.5" fill="${C.amber}"/>
    <circle cx="${x}" cy="${y}" r="5" fill="${C.bg}"/><circle cx="${x - 2.2}" cy="${y - 2.4}" r="1.9" fill="${C.ink}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
  <path d="M30 34 L24 9 L49 22 Z M90 34 L96 9 L71 22 Z" fill="${C.owlBody}"/>
  <path d="M60 18 C86 18 102 38 102 64 C102 92 84 110 60 110 C36 110 18 92 18 64 C18 38 34 18 60 18 Z" fill="${C.owlBody}"/>
  <ellipse cx="60" cy="89" rx="22" ry="16" fill="${C.owlBelly}"/>
  <path d="M47 83 l3 2.4 l3 -2.4 M57 83 l3 2.4 l3 -2.4 M67 83 l3 2.4 l3 -2.4 M52 92 l3 2.4 l3 -2.4 M62 92 l3 2.4 l3 -2.4" fill="none" stroke="${C.owlBone}" stroke-opacity="0.45" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
  ${mood === "shy" ? "" : `<path d="M21 60 C14 80 22 100 41 106 C31 92 29 76 33 61 Z M99 60 C106 80 98 100 79 106 C89 92 91 76 87 61 Z" fill="${C.owlWing}"/>`}
  <circle cx="44" cy="54" r="20" fill="${C.owlFace}"/><circle cx="76" cy="54" r="20" fill="${C.owlFace}"/>
  ${mood === "watch" ? eye(44, 54) + eye(76, 54) : ""}
  <path d="M60 63 L55.5 70 L60 77 L64.5 70 Z" fill="${C.owlBone}"/>
  ${mood === "shy" ? `<ellipse cx="43" cy="57" rx="21" ry="15" transform="rotate(-14 43 57)" fill="${C.owlWing}"/><ellipse cx="77" cy="57" rx="21" ry="15" transform="rotate(14 77 57)" fill="${C.owlWing}"/>` : ""}
</svg>`;
}

// same shapes as web/src/design/glyphs.tsx; names from web/src/lib/messages.ts
const GLYPHS = {
  neck: { fa: "گردن", bones: "M10 22 V13 L15 9.5", joints: [[10, 22], [10, 13]], head: [17.5, 7] },
  shoulder: { fa: "شانه‌ها", bones: "M3.5 16 Q12 10 20.5 16 M12 12.2 V9.5", joints: [[3.5, 16], [20.5, 16]], head: [12, 6.5] },
  slouch: { fa: "قوز و لم دادن", bones: "M9 22 Q17 16 12.5 10", joints: [[9, 22], [12.5, 10]], head: [14.5, 6.8] },
  lean: { fa: "کج نشستن", bones: "M11 22 L14.5 12 M9.3 10.2 L19.7 13.8", joints: [[11, 22], [9.3, 10.2], [19.7, 13.8]], head: [16.3, 6.8] },
};
function glyph(g) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <path d="${g.bones}" fill="none" stroke="${C.amber}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  ${g.joints.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="${C.amber}"/>`).join("")}
  <circle cx="${g.head[0]}" cy="${g.head[1]}" r="2.7" fill="none" stroke="${C.amber}" stroke-width="1.8"/>
</svg>`;
}

// the poster's light palette: paper body, navy bands, the app's navy, teal and amber as accents
const P = {
  paper: "#f7f4ee", card: "#efe9dd", rule: "#d6cebd", ink: "#121a3a", muted: "#4a5378",
  navy: C.bg, teal: "#1d6b66", cream: C.ink, creamMuted: "#b9bfd6",
};

const qrSvg = await QRCode.toString(URL_QR, {
  type: "svg", errorCorrectionLevel: "H", margin: 4, color: { dark: P.ink, light: "#ffffff" },
});

const fa = (n) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
const posterGlyph = (g) => glyph(g).replaceAll(C.amber, P.teal);

const INDICATORS = [
  [GLYPHS.neck, "جلو آمدن سر نسبت به شانه‌ها"],
  [GLYPHS.shoulder, "گرد یا نامتقارن شدن شانه‌ها"],
  [GLYPHS.slouch, "قوز کردن یا سُر خوردن در صندلی"],
  [GLYPHS.lean, "کج شدن کل بدن به یک طرف"],
];
const STEPS = [
  ["کالیبراسیون شخصی", "وضعیت درستِ خود کاربر، مرجع مقایسه می‌شود."],
  ["تخمین نقاط بدن", `مدل BlazePose، ${fa(33)} نقطه‌ی کلیدی بدن را تخمین می‌زند.`],
  ["تحلیل هندسی", "زاویه‌ها و فاصله‌ها با مرجع شخصی مقایسه می‌شوند."],
  ["هشدار و بازخورد", "هر هشدار دلیلش را می‌گوید و با بازخورد کاربر تنظیم می‌شود."],
];

const banner = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>جغد: بنر نمایشگاه</title>
<style>
@font-face { font-family: Vazirmatn; src: url("${FONT}"); font-weight: 100 900; }
@page { size: 700mm 2900mm; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: ${P.paper}; }
.banner { width: 700mm; height: 2900mm; overflow: hidden; display: flex; flex-direction: column;
  background: ${P.paper}; color: ${P.ink}; font-family: Vazirmatn; line-height: 1.6;
  print-color-adjust: exact; -webkit-print-color-adjust: exact; }
header { background: ${P.navy}; color: ${P.cream}; text-align: center; padding: 56mm 40mm 44mm;
  border-bottom: 9mm solid ${P.teal}; }
header .owl { width: 140mm; height: 140mm; margin: 0 auto; }
header .word { font-size: 120mm; font-weight: 800; line-height: 1.1; margin-top: 4mm; }
header h1 { font-size: 38mm; font-weight: 700; line-height: 1.4; margin-top: 8mm; }
header .tag { font-size: 24mm; color: ${P.creamMuted}; margin-top: 6mm; }
header .en { direction: ltr; font-size: 15mm; letter-spacing: 0.14em; color: ${P.creamMuted}; margin-top: 16mm; }
main { flex: 1; padding: 0 52mm; display: flex; flex-direction: column; }
section { margin-top: 44mm; }
h2 { display: flex; align-items: center; gap: 14mm; font-size: 40mm; font-weight: 800; line-height: 1.3; }
h2 .n { flex: none; width: 58mm; height: 58mm; border-radius: 3mm; background: ${P.navy}; color: ${P.cream};
  font-size: 32mm; display: grid; place-items: center; line-height: 1; }
h2::after { content: ""; flex: 1; height: 1.2mm; background: ${P.rule}; }
p { font-size: 24mm; color: ${P.muted}; }
section > p { margin-top: 14mm; text-align: justify; }
.trial { margin-top: 44mm; border: 3mm solid ${P.ink}; border-radius: 6mm; padding: 26mm 30mm 24mm;
  text-align: center; background: #fff; }
.trial .label { display: inline-block; font-size: 22mm; font-weight: 700; color: ${P.teal};
  border: 1.6mm solid ${P.teal}; border-radius: 3mm; padding: 1mm 12mm; }
.trial h2 { justify-content: center; font-size: 42mm; margin-top: 8mm; }
.trial h2::after { display: none; }
.trial svg { display: block; width: 260mm; height: 260mm; margin: 12mm auto 0; }
.trial .scan { font-size: 24mm; margin-top: 6mm; }
.trial .gift { font-size: 27mm; font-weight: 800; color: ${P.ink}; margin-top: 6mm; }
.trial .url { direction: ltr; font-size: 18mm; letter-spacing: 0.04em; margin-top: 4mm; }
ol { list-style: none; margin-top: 18mm; }
ol li { position: relative; padding-inline-start: 62mm; min-height: 50mm; }
ol li + li { margin-top: 12mm; }
ol li::before { content: attr(data-n); position: absolute; inset-inline-start: 0; top: 2mm; width: 44mm; height: 44mm;
  border-radius: 50%; border: 2mm solid ${P.teal}; color: ${P.teal}; font-size: 24mm; font-weight: 800;
  display: grid; place-items: center; line-height: 1; }
ol li:not(:last-child)::after { content: ""; position: absolute; inset-inline-start: 21mm; top: 50mm; bottom: -14mm;
  width: 1.2mm; background: ${P.rule}; }
ol strong { display: block; font-size: 27mm; font-weight: 800; line-height: 1.5; }
ol p { font-size: 22mm; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12mm; margin-top: 18mm; list-style: none; }
.grid li { background: ${P.card}; border-radius: 5mm; padding: 16mm 14mm 14mm; text-align: center; }
.grid svg { width: 56mm; height: 56mm; }
.grid strong { display: block; font-size: 27mm; font-weight: 800; line-height: 1.4; margin-top: 2mm; }
.grid p { font-size: 20mm; line-height: 1.5; margin-top: 2mm; }
.privacy { margin-top: 14mm; border-inline-start: 4mm solid ${P.teal}; padding-inline-start: 20mm; }
.privacy p { text-align: justify; }
footer { background: ${P.navy}; color: ${P.creamMuted}; text-align: center; padding: 26mm 50mm 70mm; font-size: 20mm; line-height: 1.6; margin-top: 44mm; }
footer strong { color: ${P.cream}; font-weight: 700; }
</style></head><body><div class="banner">
<header>
  <div class="owl">${owl()}</div>
  <div class="word">جغد</div>
  <h1>سامانه‌ی پایش هوشمند وضعیت نشستن</h1>
  <p class="tag">بر پایه‌ی بینایی ماشین، با پردازش کامل روی دستگاه کاربر</p>
  <p class="en">JUGHD · ON-DEVICE POSTURE MONITORING</p>
</header>
<main>
  <section>
    <h2><span class="n">${fa(1)}</span>معرفی</h2>
    <p>نشستن‌های طولانی و غلط پشت رایانه یکی از عوامل اصلی بروز دردها و مشکلات اسکلتی‌عضلانی است. برنامه‌ی جغد با دوربین لپ‌تاپ یا تلفن همراه، وضعیت نشستن شما را در طول کار پایش می‌کند، هر انحراف را به شما اعلام می‌کند و از شما می‌خواهد در وضعیت صحیح قرار بگیرید.</p>
  </section>
  <section>
    <h2><span class="n">${fa(2)}</span>شاخص‌های پایش</h2>
    <ul class="grid">${INDICATORS.map(([g, d]) => `<li>${posterGlyph(g)}<strong>${g.fa}</strong><p>${d}</p></li>`).join("")}</ul>
  </section>
  <div class="trial">
    <span class="label">نسخه‌ی آزمایشی</span>
    <h2>همین حالا امتحان کنید</h2>
    ${qrSvg}
    <p class="scan">کد را با دوربین تلفن همراه اسکن کنید.</p>
    <p class="gift">${fa(120)} ساعت استفاده‌ی رایگان، بدون نیاز به ثبت‌نام</p>
    <p class="url">jughd.vanafast.com/expo</p>
  </div>
  <section>
    <h2><span class="n">${fa(3)}</span>روش کار</h2>
    <ol>${STEPS.map(([t, d], i) => `<li data-n="${fa(i + 1)}"><strong>${t}</strong><p>${d}</p></li>`).join("")}</ol>
  </section>
  <section>
    <h2><span class="n">${fa(4)}</span>حریم خصوصی</h2>
    <div class="privacy"><p>پردازش تصویر به‌طور کامل در مرورگر کاربر انجام می‌شود. هیچ تصویر یا ویدئویی ارسال یا ذخیره نمی‌شود و تنها داده‌های عددی، مانند مختصات نقاط بدن و خلاصه‌ی هر جلسه، نگهداری می‌شود.</p></div>
  </section>
</main>
<footer>
  <p><strong>جغد ابزار تشخیص یا درمان پزشکی نیست.</strong> در صورت درد یا ناراحتی، با پزشک مشورت کنید.</p>
</footer>
</div></body></html>`;

// horizontal lockup, as in the app header: owl, then the wordmark (RTL)
const logo = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><style>
@font-face { font-family: Vazirmatn; src: url("${FONT}"); font-weight: 100 900; }
* { margin: 0; } html, body { background: transparent; }
.logo { display: inline-flex; align-items: center; gap: 24px; padding: 8px 24px 8px 8px; font-family: Vazirmatn; font-weight: 800; font-size: 300px; line-height: 1; color: ${C.ink}; }
.logo svg { width: 400px; height: 400px; }
</style></head><body><div class="logo">${owl()}<span style="padding-bottom:40px">جغد</span></div></body></html>`;

mkdirSync(join(OUT, "glyphs"), { recursive: true });
writeFileSync(join(OUT, "banner.html"), banner);
writeFileSync(join(OUT, "owl.svg"), owl());
writeFileSync(join(OUT, "qr.svg"), qrSvg);
for (const [k, g] of Object.entries(GLYPHS)) writeFileSync(join(OUT, "glyphs", `${k}.svg`), glyph(g));
await QRCode.toFile(join(OUT, "qr.png"), URL_QR, {
  errorCorrectionLevel: "H", margin: 4, width: 4096, color: { dark: P.ink, light: "#ffffff" },
});

const browser = await chromium.launch({ channel: "chrome" });
async function open(html, viewport, deviceScaleFactor) {
  const page = await browser.newPage({ viewport, deviceScaleFactor });
  const f = join(OUT, ".tmp.html");
  writeFileSync(f, html);
  await page.goto(pathToFileURL(f).href);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

// owl alone, 4096 px square, transparent
const owlPage = await open(`<body style="margin:0">${owl().replace("<svg ", '<svg width="512" height="512" ')}</body>`, { width: 512, height: 512 }, 8);
writeFileSync(join(OUT, "owl.png"), await owlPage.screenshot({ omitBackground: true }));

// logo: PNG (4x) and vector (PDF -> SVG with the text outlined, so no font is needed to open it)
const logoPage = await open(logo, { width: 1200, height: 600 }, 4);
const box = await logoPage.locator(".logo").boundingBox();
writeFileSync(join(OUT, "logo.png"), await logoPage.locator(".logo").screenshot({ omitBackground: true }));
writeFileSync(join(OUT, ".tmp-logo.pdf"), await logoPage.pdf({
  width: `${Math.ceil(box.width)}px`, height: `${Math.ceil(box.height)}px`, pageRanges: "1",
}));
execFileSync("pdftocairo", ["-svg", join(OUT, ".tmp-logo.pdf"), join(OUT, "logo.svg")]);
// pdftocairo greys out Chrome's Type 3 glyphs; the wordmark is the logo's only text, and it's ink
const logoSvg = readFileSync(join(OUT, "logo.svg"), "utf8");
writeFileSync(join(OUT, "logo.svg"), logoSvg.replace(/<g fill="[^"]*"( fill-opacity="1">\s*<use xlink:href="#glyph-)/g, `<g fill="${C.ink}"$1`));

// banner: vector PDF at real size, a 100 dpi PNG for print shops that want pixels, a 1000 px reference
const W = 2646, H = 10961; // 700 x 2900 mm in CSS px
const bp = await open(banner, { width: W, height: H }, 100 / 96);
writeFileSync(join(OUT, "banner-print.pdf"), await bp.pdf({ width: "700mm", height: "2900mm", printBackground: true, pageRanges: "1" }));
writeFileSync(join(OUT, "banner-100dpi.png"), await bp.screenshot());
const cmFromBottom = (y) => ((2900 - (y * 700) / W) / 10).toFixed(0);
const qr = await bp.locator(".trial svg").boundingBox();
const note = await bp.locator("main").boundingBox();
console.log(`QR card ${((qr.width * 700) / W / 10).toFixed(1)} cm wide, centre ${cmFromBottom(qr.y + qr.height / 2)} cm above the bottom edge`);
console.log(`body content ends ${cmFromBottom(note.y + note.height)} cm above the bottom edge`);
const ref = await open(banner, { width: W, height: H }, 1000 / W);
writeFileSync(join(OUT, "banner-reference.png"), await ref.screenshot());
await browser.close();
execFileSync("rm", ["-f", join(OUT, ".tmp.html"), join(OUT, ".tmp-logo.pdf")]);
console.log("done:", OUT);
