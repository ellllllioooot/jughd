# Expo banner: assets and the Nano Banana prompt

The banner is 70 cm wide and 290 cm tall. Its QR code opens `https://jughd.vanafast.com:2087/expo`,
where the owl explains the app in four short popups and a visitor starts monitoring as a guest:
no sign-up, 120 hours free.

`banner-print.pdf` is already print-ready (vector, real size). Use Nano Banana only if you want a
more illustrated finish, and treat its output as artwork that still needs the checks at the end.

## Files

| File | What it is |
|------|------------|
| `banner-print.pdf` | The finished banner, 700 × 2900 mm, vector. Send this to the print shop. |
| `banner-100dpi.png` | The same banner, 2756 × 11418 px, for shops that want an image instead of a PDF. |
| `banner-reference.png` | 1000 px wide preview. Attach it to the prompt as the layout. |
| `qr.svg`, `qr.png` | The QR code (error correction H, cream quiet zone included). PNG is 4096 px. |
| `logo.svg`, `logo.png` | Owl + جغد wordmark, cream text for dark backgrounds. Text is outlined in the SVG. |
| `owl.svg`, `owl.png` | The owl alone. PNG is 4096 px, transparent. |
| `glyphs/*.svg` | The four posture icons from the app (neck, shoulders, slouch, lean), amber. |
| `banner.html`, `render.mjs` | Source. Edit `render.mjs` and run it to rebuild everything above. |

## Print specs

- Size 70 × 290 cm. Background runs to every edge; no white border.
- Keep text at least 6 cm from the sides. Nothing important in the bottom 15 cm or the top 5 cm,
  where a stand's base or hanging bar can cover it.
- The QR card is 38.4 cm wide (the code itself, quiet zone included, is 36 × 36 cm). Its centre is
  146 cm above the bottom edge, so it sits at eye level when the banner stands on the floor.
  Don't print the code smaller than 25 cm.
- Colours: navy `#0a0f24` / `#111936` / `#18224a`, cream `#f2ebdd`, grey-lavender `#9fa8c8`,
  teal `#5bc0b0`, deep teal `#1f5f63`, amber `#ffb547`. Font: Vazirmatn (free, OFL).
- If the print shop's software has trouble with the PDF's fonts, send `banner-100dpi.png` instead.

## Prompt

Attach `banner-reference.png`, `qr.png`, `logo.png` and `owl.png`, then paste:

```text
Design a vertical print banner, 70 cm wide by 290 cm tall (aspect ratio 1:4.14), for an expo booth.
The product is "جغد" (Jughd), a Persian web app that watches how you sit through your laptop or
phone camera and tells you by name what went wrong: your neck, your shoulders, slouching, or
leaning to one side. The banner's job is to get people walking past to scan the QR code.

Layout: follow the attached banner-reference.png exactly. Same order of elements, same sizes,
same positions. Improve the finish (spacing, depth of the night sky, polish of the cards),
not the structure.

Hard rules:
1. The QR code is the attached qr.png, placed exactly as given. Do not redraw, recolour, warp,
   crop, or add effects to it. Keep its cream border. It sits on a cream rounded card with a
   thin deep-teal ring, about 55% of the banner's width, centred at 146 cm above the bottom edge.
2. The logo and the owl are the attached logo.png and owl.png, used as given. The owl is a flat
   geometric character: navy body, amber eyes. Do not make it 3D, furry or realistic, and do not
   add any other mascot or character.
3. All text is Persian, right to left, set in Vazirmatn or a very close Persian sans-serif. Copy
   every line below character for character, in this order. Do not add, translate, rephrase or
   shorten any line, keep the half-spaces (ZWNJ) in words like می‌گم, and add no English text.
4. Background: deep night navy #0a0f24 fading to #111936 near the bottom, with a few small soft
   cream stars kept away from the text. Calm and spacious: no neon, no glowing blobs, no busy
   patterns, no photos, no stock people, no device mockups.
5. Colours only from: #0a0f24, #111936, #18224a, #f2ebdd (cream text), #9fa8c8 (secondary text),
   #5bc0b0 (teal, the "scan" line), #1f5f63 (deep teal pill and QR ring), #ffb547 (amber, only in
   the owl's eyes and the four posture icons).
6. Keep 6 cm margins at the sides and leave the bottom 15 cm free of text.

Text, top to bottom:
- جغد   (the wordmark, from logo.png, large, under the owl)
- حواسم به نشستنت هست.   (headline, cream, very large, two lines)
- با دوربین لپ‌تاپ یا گوشیت. وقتی قوز کنی یا سرت بره جلو، بهت می‌گم و دلیلشم می‌گم.   (secondary colour)
- با دوربین گوشیت اسکن کن   (teal, right above the QR card)
- [QR card]
- ۱۲۰ ساعت پایش رایگان، بدون ثبت‌نام.   (bold cream text on a deep-teal pill, under the QR)
- هر هشدار دلیلش رو می‌گه.   (section title, cream, bold)
- فقط نمی‌گم بد نشستی. اسم همون چیزی رو می‌برم که کج شده:   (secondary colour)
- four cards in a 2 by 2 grid, each an amber line icon (as in the reference) above its name:
  گردن   شانه‌ها   قوز و لم دادن   کج نشستن
- تصویرت پیش خودت می‌مونه.   (cream, bold, next to the small owl covering its eyes with its wings)
- تشخیص کامل توی مرورگر خودت انجام می‌شه و هیچ عکس یا فیلمی جایی نمی‌ره.   (secondary colour)
- جغد ابزار پزشکی نیست. اگه درد داری، با پزشک حرف بزن.   (small, secondary colour)
```

If it can't output a 1:4.14 canvas, ask for its tallest portrait ratio and extend the plain navy
background at the top and bottom in an editor. Never stretch the image to fit.

If the Persian text keeps coming out wrong, ask for the same banner with no text, no QR code and
no logo (empty areas where each one sits), then lay the text, logo and QR from `banner-print.pdf`
over that artwork.

## Before you send it to print

1. Replace whatever QR the model produced with `qr.svg` (or `qr.png`), at the same spot and size.
   Image models redraw QR codes even when told not to, and a redrawn code won't scan.
2. Compare every Persian line with the list above, letter by letter. Watch for missing dots,
   joined or broken letters, and half-spaces turned into full spaces or removed.
3. Upscale to at least 2756 × 11418 px (100 dpi at full size) before sending an image file.
4. Print the QR area of the final file on A4, with the code about 15 cm wide, and scan it from
   1.5 m with an iPhone camera and an Android camera. Both should open the expo page.

## The QR's address

The code includes port `:2087` because Cloudflare reaches the server there today; plain
`https://jughd.vanafast.com` returns error 525 until a Cloudflare Origin Rule sends that hostname
to port 2087. The QR keeps working after the rule is added. Don't print the bare domain as text on
the banner until that rule is live and the bare address opens the app.

To change the address, edit `URL_QR` at the top of `render.mjs` and run it again (instructions in
its first lines). Every file in this folder is rebuilt from it.
