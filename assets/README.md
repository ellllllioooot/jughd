# Expo banner

The banner is 70 cm wide and 290 cm tall. Its QR code opens `https://jughd.vanafast.com/expo`,
where the owl explains the app in four short popups and a visitor starts monitoring as a guest:
no sign-up, 120 hours free.

`banner-print.pdf` is print-ready: vector, real size, fonts embedded.

## Files

| File | What it is |
|------|------------|
| `banner-print.pdf` | The banner, 700 × 2900 mm. Send this to the print shop. |
| `banner-100dpi.png` | The same banner, 2756 × 11418 px, for shops that want an image instead of a PDF. |
| `banner-reference.png` | 1000 px wide preview. |
| `qr.svg`, `qr.png` | The QR code, navy on white, error correction H, quiet zone included. PNG is 4096 px. |
| `logo.svg`, `logo.png` | Owl + جغد wordmark, cream text for dark backgrounds. Text is outlined in the SVG. |
| `owl.svg`, `owl.png` | The owl alone. PNG is 4096 px, transparent. |
| `glyphs/*.svg` | The four posture icons from the app (neck, shoulders, slouch, lean). |
| `banner.html`, `render.mjs` | Source. Edit `render.mjs` and run it to rebuild everything above. |

## Layout

Navy header with the owl, the name and a one-line description, then four numbered sections on a
light background: introduction, the four posture indicators, how it works, and privacy. The QR
panel sits between the indicators and the method. A navy footer says the app is not a medical
device. All copy is formal Persian and states only what the app does today.

## Print specs

- Size 70 × 290 cm. Backgrounds run to every edge; no white border.
- Body text stays 5 cm from the sides, the header title 4 cm. The last line of the footer is 7 cm above the bottom edge and
  the owl starts 5.6 cm below the top, clear of a stand's base or hanging bar.
- The QR code is 26 × 26 cm, quiet zone included. Its centre is 129 cm above the bottom edge,
  about 135 cm once the banner stands in a roll-up base. Don't print it smaller than 20 cm.
- Colours: paper `#f7f4ee`, card `#efe9dd`, navy `#0a0f24`, ink `#121a3a`, body text `#4a5378`,
  teal `#1d6b66`. Font: Vazirmatn (free, OFL).
- If the print shop's software has trouble with the PDF, send `banner-100dpi.png` instead.

## Before the full print

Print the QR area on A4 with the code about 15 cm wide, and scan it from 1.5 m with an iPhone
camera and an Android camera. Both should open the expo page. Then check the shop's proof for
the Persian text: missing dots, broken joins, and half-spaces turned into full spaces.

## The QR's address

A Cloudflare Origin Rule ("jughd 443 to 2087") sends HTTPS for this hostname to port 2087 on the
server, because another service owns 443 there. That rule is why the plain address works. If the
rule is removed, or the DNS record is switched to DNS-only, the plain address breaks and only
`https://jughd.vanafast.com:2087/expo` keeps working. That port URL still works today, so older
prints that carry `:2087` stay valid.

To change the address, edit `URL_QR` at the top of `render.mjs` and run it again (instructions in
its first lines). Every file in this folder is rebuilt from it.
