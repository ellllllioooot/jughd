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

// :2087 is where Cloudflare reaches the server today (443 there belongs to another service);
// drop it only after a Cloudflare Origin Rule sends jughd.vanafast.com to 2087
const URL_QR = "https://jughd.vanafast.com:2087/expo";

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

// fixed sparse sky, [x%, y mm, r mm, opacity]: kept out of the text column's middle
const STARS = [
  [8, 70, 4, 0.7], [22, 40, 2.5, 0.5], [41, 95, 3, 0.4], [63, 55, 2.5, 0.6], [80, 30, 3.5, 0.5], [92, 110, 4, 0.7],
  [6, 300, 3, 0.5], [94, 360, 3, 0.4], [10, 560, 2.5, 0.4], [90, 620, 4, 0.6], [5, 1000, 3, 0.4], [95, 1120, 2.5, 0.5],
  [4, 2250, 3, 0.4], [93, 1980, 3.5, 0.5], [4, 2560, 3, 0.5], [30, 2720, 2.5, 0.4], [55, 2650, 4, 0.6],
  [75, 2780, 3, 0.5], [90, 2620, 2.5, 0.4],
];

const qrSvg = await QRCode.toString(URL_QR, {
  type: "svg", errorCorrectionLevel: "H", margin: 4, color: { dark: C.bg, light: C.ink },
});

const fa = (n) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);

const banner = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>جغد: بنر نمایشگاه</title>
<style>
@font-face { font-family: Vazirmatn; src: url("${FONT}"); font-weight: 100 900; }
@page { size: 700mm 2900mm; margin: 0; }
* { box-sizing: border-box; margin: 0; }
html, body { background: ${C.bg}; }
.banner { position: relative; width: 700mm; height: 2900mm; overflow: hidden; color: ${C.ink};
  font-family: Vazirmatn; text-align: center; line-height: 1.6;
  background: linear-gradient(${C.bg} 55%, ${C.surface}); print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.star { position: absolute; border-radius: 50%; background: ${C.ink}; }
.col { position: absolute; top: 110mm; inset-inline: 60mm; display: flex; flex-direction: column; align-items: center; }
.owl { width: 330mm; height: 330mm; }
.word { font-size: 200mm; font-weight: 800; line-height: 1.15; }
h1 { font-size: 80mm; font-weight: 800; line-height: 1.3; margin-top: 40mm; }
.lead { font-size: 36mm; color: ${C.muted}; margin-top: 18mm; }
.scan { font-size: 40mm; font-weight: 700; color: ${C.teal}; margin-top: 50mm; margin-bottom: 26mm; }
.qr-card { background: ${C.ink}; border-radius: 26mm; padding: 12mm; box-shadow: 0 0 0 7mm ${C.tealDeep}; }
.qr-card svg { display: block; width: 360mm; height: 360mm; }
.gift { font-size: 36mm; font-weight: 800; margin-top: 34mm; background: ${C.tealDeep}; border-radius: 999px; padding: 6mm 22mm; line-height: 1.5; white-space: nowrap; }
h2 { font-size: 48mm; font-weight: 800; line-height: 1.35; margin-top: 80mm; }
.sub { font-size: 29mm; color: ${C.muted}; margin-top: 10mm; }
.names { display: grid; grid-template-columns: 1fr 1fr; gap: 16mm; width: 100%; margin-top: 26mm; padding: 0; list-style: none; }
.names li { background: ${C.surface2}; border-radius: 22mm; padding: 16mm 10mm; display: flex; flex-direction: column; align-items: center; gap: 8mm; font-size: 36mm; font-weight: 700; line-height: 1.3; }
.names svg { width: 80mm; height: 80mm; }
.privacy { display: flex; align-items: center; gap: 18mm; text-align: start; margin-top: 64mm; }
.privacy svg { width: 120mm; height: 120mm; flex: none; }
.privacy strong { display: block; font-size: 38mm; font-weight: 800; line-height: 1.35; }
.privacy p { font-size: 27mm; color: ${C.muted}; margin-top: 6mm; }
.note { font-size: 24mm; color: ${C.muted}; margin-top: 30mm; }
</style></head><body><div class="banner">
${STARS.map(([x, y, r, o]) => `<i class="star" style="left:${x}%;top:${y}mm;width:${r * 2}mm;height:${r * 2}mm;opacity:${o}"></i>`).join("")}
<div class="col">
  <div class="owl">${owl()}</div>
  <div class="word">جغد</div>
  <h1>حواسم به نشستنت هست.</h1>
  <p class="lead">با دوربین لپ‌تاپ یا گوشیت. وقتی قوز کنی یا سرت بره جلو، بهت می‌گم و دلیلشم می‌گم.</p>
  <p class="scan">با دوربین گوشیت اسکن کن</p>
  <div class="qr-card">${qrSvg}</div>
  <p class="gift">${fa(120)} ساعت پایش رایگان، بدون ثبت‌نام.</p>
  <h2>هر هشدار دلیلش رو می‌گه.</h2>
  <p class="sub">فقط نمی‌گم بد نشستی. اسم همون چیزی رو می‌برم که کج شده:</p>
  <ul class="names">${Object.values(GLYPHS).map((g) => `<li>${glyph(g)}${g.fa}</li>`).join("")}</ul>
  <div class="privacy">${owl("shy")}<div><strong>تصویرت پیش خودت می‌مونه.</strong>
    <p>تشخیص کامل توی مرورگر خودت انجام می‌شه و هیچ عکس یا فیلمی جایی نمی‌ره.</p></div></div>
  <p class="note">جغد ابزار پزشکی نیست. اگه درد داری، با پزشک حرف بزن.</p>
</div>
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
  errorCorrectionLevel: "H", margin: 4, width: 4096, color: { dark: C.bg, light: C.ink },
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
const qr = await bp.locator(".qr-card").boundingBox();
const note = await bp.locator(".note").boundingBox();
console.log(`QR card ${((qr.width * 700) / W / 10).toFixed(1)} cm wide, centre ${cmFromBottom(qr.y + qr.height / 2)} cm above the bottom edge`);
console.log(`last line of text ends ${cmFromBottom(note.y + note.height)} cm above the bottom edge`);
const ref = await open(banner, { width: W, height: H }, 1000 / W);
writeFileSync(join(OUT, "banner-reference.png"), await ref.screenshot());
await browser.close();
execFileSync("rm", ["-f", join(OUT, ".tmp.html"), join(OUT, ".tmp-logo.pdf")]);
console.log("done:", OUT);
