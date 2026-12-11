---
name: Jughd
description: The midnight owl that names the reason. A calm, premium posture companion that watches, speaks specifically, and shows how often it was right.
colors:
  midnight-navy: "#0a0f24"
  layered-blue-1: "#111936"
  layered-blue-2: "#18224a"
  layered-blue-3: "#202c5c"
  hairline: "#26325f"
  hairline-strong: "#3a4880"
  hairline-field: "#5a6aa8"
  moon-ivory: "#f2ebdd"
  dusk-muted: "#9fa8c8"
  deep-teal: "#5bc0b0"
  teal-ink: "#7fd3c6"
  teal-deep: "#1f5f63"
  amber-gold: "#ffb547"
  on-amber: "#231603"
  soft-coral: "#f0a196"
typography:
  display:
    fontFamily: "Vazirmatn, Tahoma, system-ui, sans-serif"
    fontSize: "clamp(2.8rem, 4.4vw, 3.75rem)"
    fontWeight: 800
    lineHeight: 1.2
  headline:
    fontFamily: "Vazirmatn, Tahoma, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 800
    lineHeight: 1.35
  title:
    fontFamily: "Vazirmatn, Tahoma, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.35
  subtitle:
    fontFamily: "Vazirmatn, Tahoma, system-ui, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "Vazirmatn, Tahoma, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.8
  small:
    fontFamily: "Vazirmatn, Tahoma, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.8
  label:
    fontFamily: "Vazirmatn, Tahoma, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.6
rounded:
  sm: "10px"
  md: "18px"
  lg: "28px"
  pill: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "8": "32px"
  "10": "40px"
  "12": "48px"
  "16": "64px"
  "20": "80px"
components:
  button:
    backgroundColor: "{colors.layered-blue-2}"
    textColor: "{colors.moon-ivory}"
    rounded: "{rounded.pill}"
    padding: "8px 24px"
    height: "44px"
  button-hover:
    backgroundColor: "{colors.layered-blue-3}"
  button-primary:
    backgroundColor: "{colors.deep-teal}"
    textColor: "{colors.midnight-navy}"
    rounded: "{rounded.pill}"
    padding: "8px 24px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.teal-ink}"
  button-ghost:
    textColor: "{colors.dusk-muted}"
    rounded: "{rounded.pill}"
    height: "44px"
  button-lg:
    height: "52px"
  chip:
    backgroundColor: "{colors.layered-blue-2}"
    textColor: "{colors.moon-ivory}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "2px 12px"
    height: "28px"
  chip-ok:
    backgroundColor: "{colors.teal-deep}"
    textColor: "{colors.moon-ivory}"
  chip-alert:
    backgroundColor: "{colors.amber-gold}"
    textColor: "{colors.on-amber}"
  card:
    backgroundColor: "{colors.layered-blue-1}"
    rounded: "{rounded.md}"
    padding: "24px"
  card-raised:
    backgroundColor: "{colors.layered-blue-2}"
  input:
    backgroundColor: "{colors.midnight-navy}"
    textColor: "{colors.moon-ivory}"
    rounded: "{rounded.sm}"
    height: "48px"
---

# Design System: Jughd

## Overview

**Creative North Star: "The Midnight Watch"**

Jughd is a watcher in a quiet room at night. The world is midnight navy and layered blues, the depth of a dark desk lit only by a screen, and the one warm light in it is the owl's amber gaze. The identity is warm and premium without decoration: calm, present, in motion the way a living watcher is, never busy. It is a Persian-first RTL world where Vazirmatn speaks in every register and the owl illustration is the ever-present witness, not a mascot performing for attention.

Material character is tonal, not chrome. Depth comes from layered blues stepping into the dark, hairlines instead of shadows, and a single emissive color, amber, that belongs to the owl's eyes and to the named alert. Imagery is authored, never stock: the owl is an illustration, and human figures are drawn as sparse landmark geometry rather than photographed people, so the page never shows a pixel the product would never let leave the device. Motion is the world's breath: slow, alive, purposeful. Deviation lifts and cools the surface, confirmation settles it warm and flat, and every movement honors `prefers-reduced-motion`.

The owl is also the guide. It speaks in casual Persian (تو), one line at a time, in a speech bubble beside it: what to do next, what just happened, what the numbers mean. It never claims more than the code does. Verdicts feed the accuracy number on the dashboard; they do not retrain the owl, and the copy never says they do.

**Key Characteristics:**
- Midnight navy ground with layered-blue tonal depth; no decorative shadows.
- Amber gold as the only light: the owl's eyes and the named alert, nothing else.
- Oval geometry as the signature form: the gaze shape repeats in buttons, chips, the seat guide and the camera window.
- Sparse stars as punctuation; ornament is rare and small.
- Vazirmatn at strong scale contrast; one family, one voice.
- The owl watches and guides; it never performs. Calm, present, premium.

## Colors

Four committed roles on a midnight ground: deep navy and layered blues carry the surface, teal carries structure and action, ivory carries text, and amber is the single point of light. Values live in `web/src/design/tokens.css`; the frontmatter mirrors them.

### Primary
- **Amber Gold** (`#ffb547`, text on it `#231603`): the owl's eyes and the named alert, the reason an alert is legible at a glance. In the shipped UI it appears in exactly three places: the owl's irises (`design/owl.tsx`), the `chip-alert` that names a deviation, and the landmark figure's bones while the landing demo names a deviation (`features/landing/session-demo.css`). Never a generic accent.

### Secondary
- **Deep Teal** (`#5bc0b0`): structure and action. Primary buttons, the focus ring, chart marks, the meter fill, the seat guide once a person is in frame.
- **Teal Ink** (`#7fd3c6`): teal as text. Links, the "ok" state, the primary button's hover.
- **Teal Deep** (`#1f5f63`): teal as a surface. The `chip-ok` fill and text selection.

### Neutral
- **Midnight Navy** (`#0a0f24`): the ground of the whole world, the dark room the watch happens in. Also the input fill and the text on teal.
- **Layered Blues** (`#111936`, `#18224a`, `#202c5c`): the tonal step family. Cards sit on step 1, raised cards, buttons and the guide bubble on step 2, hover on step 3.
- **Hairlines** (`#26325f`, strong `#3a4880`, field `#5a6aa8`): every border. Strong for controls and the selected or open state. Field is for text inputs only: it is the one hairline that clears 3:1, because an input's edge is the only thing that says "type here".
- **Moon Ivory** (`#f2ebdd`): body text and headings.
- **Dusk Muted** (`#9fa8c8`): secondary text, axis labels, meta.
- **Soft Coral** (`#f0a196`): field errors only (`aria-invalid`, error lines). A warm coral, not an alarm red.

### Named Rules
**The Amber Rule.** Amber exists in exactly two roles: the owl's gaze and the named alert. Its rarity is its power; a page with three ambers is a page that has lost the plot. The primary call to action is teal, not amber, because of this rule.

## Typography

**Display Font:** Vazirmatn (fallback: Tahoma, system-ui, sans-serif)
**Body Font:** Vazirmatn (fallback: Tahoma, system-ui, sans-serif)

The font is self-hosted as one variable file (`web/src/design/fonts/Vazirmatn-Variable.ttf`, OFL), so every weight comes from a single request and nothing loads from a third party.

**Character:** One Persian family carried to every register; the discipline is scale contrast, not a second voice. Display sizes sit beside small, precise labels; hierarchy is made of scale, weight, and the amber/navy color axis. RTL is native: logical properties, Persian numerals in all copy (`fa()` and `faDuration()` in `design/persian`).

### Hierarchy
- **Display** (ExtraBold/800, `clamp(2.4rem, 10vw, 3.4rem)` on phones, `clamp(2.8rem, 4.4vw, 3.75rem)` from 900px, line-height 1.2): the landing claim, the one line a visitor remembers.
- **Headline** (ExtraBold/800, 2rem, line-height 1.35): page titles (h1).
- **Title** (Bold/700, 1.5rem): section anchors (h2). Dashboard card titles step down to 1.1875rem.
- **Subtitle** (SemiBold/600, 1.1875rem): card and panel titles (h3).
- **Body** (Regular/400, 1rem, line-height 1.8, measure about 40 to 65ch): reading copy. Persian needs the tall line-height.
- **Small** (0.875rem): meta lines, history numbers, table cells.
- **Label** (0.8125rem): chips, citations, chart tooltips. Chart axis text is 11px, drawn at 1:1 so it stays 11px on a phone.

Numbers that change live (timer, stat tiles) use `font-variant-numeric: tabular-nums` so they don't jitter.

### Named Rules
**The Single Voice Rule.** Vazirmatn carries every role. When the type feels flat, the answer is a bigger scale jump or a change of color, never a second typeface.

## Layout

RTL-first, built on logical properties so every edge is correct in Persian. The spatial model is watchful asymmetry: one dominant presence (the owl, or the live stage) holds the field while text and action gather along the leading (right) edge, with generous quiet around dense moments.

- **Spacing scale:** 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80px (`--space-1` to `--space-20`). More space above a heading than below it.
- **Page:** `.page` caps at 1180px with a 16px side gutter, 32px from 720px. The dashboard narrows to 960px: one column of panels, numbers first.
- **Breakpoints in use:** 480 and 560px (phone tweaks), 720px (gutter, auth sheet floats), 900px (landing hero goes two-column), 960 and 1080px (monitor rail sits beside the stage).
- **Monitor:** the camera stage leads; the owl's rail (guide bubble and alert deck) sits beside it on wide screens and below it on phones. Live instruments and the session ribbon sit under the stage.
- **Responsive rule:** the watching presence and the named alert stay legible at every width. Columns reflow; the gaze never shrinks into decoration. Everything works at 360px with no horizontal scroll.

## Elevation & Depth

Depth is tonal: layered blues step from the midnight ground to lifted panels. There are no drop shadows anywhere in the shipped CSS; a surface advances by tone and hairline, not by blur. The single emissive element is amber: the owl's eyes carry a faint 10% amber halo, the one place light belongs.

### Named Rules
**The Tonal Depth Rule.** If a panel needs to lift, it lifts by one step of blue and a hairline rule. Shadows are not the vocabulary of this world.

## Shapes

The signature form is the oval, the owl's gaze. Every button and chip is a full pill (`999px`); the seat guide on the camera is an oval, dashed until a person is in frame and then solid teal; the camera window has oval-softened corners. Panels use gentle radii: 10px for fields, rows and tooltips, 18px for cards and the guide bubble, 28px for the auth sheet and the stage. The guide bubble's corner nearest the owl drops to 4px so the bubble points at whoever is speaking. Stars appear as sparse punctuation in the night field, never as pattern filler. Borders are 1px hairlines. The silhouette language is round-eyed and calm, never spiky or playful.

## Components

### Buttons
- **Shape:** full pill, minimum 44px tall (52px for `btn-lg`), 8px by 24px padding, SemiBold.
- **Default (`btn`):** layered blue step 2 with a strong hairline; hover steps to blue 3.
- **Primary (`btn-primary`):** teal fill, midnight text; hover lightens to teal ink. One per view.
- **Ghost (`btn-ghost`):** transparent, muted text. Used for quiet exits such as پایان جلسه, which must never be the loudest thing on the monitor.
- **Small (`btn-sm`):** trims padding and type only; it stays 44px tall so it is still a full touch target.
- **Disabled:** 45% opacity and a not-allowed cursor.
- **Busy:** a small spinner sits inside the label while calibration or start takes seconds.
- **Press:** the button scales to 97% under the finger, then springs back.
- **Icon:** an icon from `design/icons.tsx` can lead the label, 18 to 22px, in the label's color.
- **Breathing ring (`btn-ring`):** a teal ring breathes out from the one primary action on a screen that waits for the user: روشن کردن دوربین on the monitor, شروع رایگان on the landing, the first-session button on an empty dashboard. Never on more than one button.
- **Focus:** a 2px teal outline offset 3px, global through `:focus-visible`.

### Chips
- Pill, 28px tall, label type. `chip-ok` (teal deep) marks good or on states, such as «اعلان: روشن». `chip-alert` (amber) names a deviation; it is half of the Amber Rule. Chips are status, never buttons.

### Icons
- `Icon` (`design/icons.tsx`, styles in `icons.css`) draws the set on a 24 grid: stroke 2, round caps and joins, `currentColor`, and a 3.2 dot wherever something is measured. The owl family carries the identity: پایش is two round eyes under ear tufts, camera off is the same eyes shut, calibrate is one eye on a crosshair.
- Each icon has a resting shape and an optional `live` motion: eyes blink, a trend line draws once, the clock hand turns, the bell rings. Turn motion on only where the icon is the subject (the nav eyes, the camera on the start button, the check on «آره، درست بود»); everything else stays still. Reduced motion settles every loop on its resting frame.
- Posture glyphs (`design/glyphs.tsx`) use the same geometry: a ghost line in the field color is where you sat at calibration, the bright line is where you are now, and with `live` the bright line drifts away from the ghost and back.
- Labels next to icons are plain words (پایش، داشبورد، خروج). No caption explains what the icon does.

### Switch
- `role="switch"` with `aria-checked`, 44px tall, a pill track and a sliding thumb. Used for صدای هشدار.

### Cards / Containers
- `card`: blue step 1, 1px hairline, 18px radius, 24px padding. `card-raised`: blue step 2. No shadows.

### Inputs / Fields
- 48px tall, 10px radius, midnight fill, field hairline (3.67:1 against the fill, 3.34:1 against the sheet), teal caret and teal border on focus. `aria-invalid` turns the border soft coral and the error line sits under the field. The password field is LTR with a show/hide toggle.

### Navigation
- A quiet header with the owl wordmark; nav links are pills. On phones only the owl mark shows, so the bar fits at 360px.

### The Owl and the Guide
- `Owl` (`design/owl.tsx`) is an SVG illustration with moods. It breathes slowly and blinks; with reduced motion it sits still.
- `OwlGuide` (`design/guide.tsx`) is the owl plus a speech bubble: blue step 2, strong hairline, 18px radius, the corner toward the owl at 4px. A new line rises in gently. The owl says one line at a time, casual تو, no em dashes. Its last line ends in the owl's two blinking amber eyes, the sign-off, never a full stop.

### Alert Deck (monitor)
- Alerts never stack in a list. They are a deck: the current alert on top, up to two more peeking behind it (offset and scaled down). Answering «درست بود» or «اشتباه بود» flies the card off in a direction that matches the answer, and it collapses into a tally of answered cards. Keyboard focus moves to the next card's first button. The card names the reason in an amber chip as a nudge («سرت رفته جلو!») with the moving posture glyph, and the line under it says the fix.

### Live Session Instruments (monitor)
- On the camera: a stage badge with the posture state (amber only when it names a deviation) and a pill clock. Under the stage, the live strip: posture score, distance to screen (estimated), head angle against calibration, blinks in the last minute, and eye breaks, all as tabular numbers. Then the ribbon: the session so far as one strip, a bucket every few seconds with alert marks above it, starting at the right edge. Notification state shows as a chip («اعلان: روشن» or «اعلان: بسته») or as a button to turn notifications on.

### Stat Tiles and Meter (dashboard)
- `kpi`: value (1.5rem Bold, or 2.75rem for the single accuracy number), label led by its icon, and a muted sub line ("هفته‌ی قبل: …"). Tiles auto-fit at 240px minimum, so six land as 3 by 2 on desktop.
- `meter`: a 10px pill track (blue step 3) with a teal fill. When the quota is spent the fill turns muted, not red; the owl's line says what happens next.

### Charts (dashboard)
- One series per chart, no legend, marks in teal (`--color-chart-1`), text in ink tokens. The SVG is drawn at its real width (`useChartWidth`), so 11px labels stay 11px on a phone. SVG direction is LTR internally while time still flows right to left. Hover shows a crosshair and tooltip; every chart has a «جدول عددها» table view under it. Weekday labels drop to one letter (ش ی د س چ پ ج) when slots are narrow.

### History Rows (dashboard)
- A full-width button row (52px minimum) with date, duration, score and alerts. It expands in place to show the session's alerts and their verdicts. On phones the date takes its own line and the numbers wrap under it.

### Panel States
- `PanelLoading`: a spinner and «یه لحظه…». `PanelError`: the error in Persian plus a retry button. Every dashboard panel has an empty state in the owl's voice with one next step. Before the first session ever, the dashboard is only the owl, one line and the start button with its breathing ring.

### Auth Sheet
- One page for login and register, switched by an oval toggle. The owl perches on the sheet's edge. On phones the sheet slides up from the bottom; from 720px it floats in the night field.

### Landing Session Demo
- A faux session built with the stageshow pattern: a landmark-geometry figure, the live instruments, and an alert card being answered, so a visitor sees what a session actually looks like without a camera. It is labeled «نمایشی». Live totals below it come only from real aggregates.

## Do's and Don'ts

### Do:
- **Do** reserve amber for the owl's gaze and the named alert (The Amber Rule).
- **Do** draw human figures as sparse landmark geometry, the product's own visual language, consistent with the privacy floor.
- **Do** set all user-facing copy in Persian with Persian numerals, RTL logical properties throughout.
- **Do** let the owl speak casually (تو), one line at a time, and only claim what the code does.
- **Do** end lines without a full stop: an alert or a nudge ends in «!», an owl bubble in its blinking eyes, a calm status line in a breathing teal dot (`end-breath`). A full stop inside a line is fine. `web/tests/copy.test.ts` fails on a Persian line that ends in one.
- **Do** keep motion slow and alive, the world breathes, and honor `prefers-reduced-motion` with settled states.
- **Do** use the oval as the recurring form for anything that names, alerts, or acts.
- **Do** keep every control at least 44px tall and every state (loading, empty, error) designed.

### Don't:
- **Don't** scatter amber as a general accent, link color, or gradient.
- **Don't** nag: no warning-red energy, shame language, or scolding states. This world coaches in a calm voice.
- **Don't** frame anything clinically or medically: no hospital palette, no diagnosis patterns. Health claims carry a citation.
- **Don't** reach for stock-SaaS defaults: gradient heroes, glassmorphism, feature-card rows, or component-library assemblage.
- **Don't** use photographed people as hero imagery; the world is illustration and geometry.
- **Don't** visualize fabricated claims: demonstration data is authored and labeled «نمایشی»; statistics render only from real aggregates.
- **Don't** use em dashes in any copy.
- **Don't** write cute captions that narrate an icon or an animation.

## Polish backlog

Updated 2026-12-11 after the icon and copy-ending pass. File paths are under `web/src/`.

### Shipped
- Teal token family; amber limited to the owl and the named alert; primary actions and chart marks are teal.
- Real color, type, radius and spacing values (this file).
- Oval geometry: pill buttons and chips, the oval seat guide, oval-softened camera window.
- Disabled, busy (spinner) and ghost button styles; `.muted` and `.small` utilities; one shared stat tile.
- Responsive rules for the monitor, dashboard, auth and landing, checked at 390 and 1280px.
- پایان جلسه is a ghost button; صدای هشدار is a switch; the ended screen offers جلسه جدید.
- Calibration has a seat-guide oval over the video.
- Running panel hierarchy: stage badge and clock on the camera, live strip, ribbon.
- Alert deck replaces the growing alert list.
- Dashboard order: quota, score trend, accuracy, health (week tiles, hour, weekday, blink and distance trends), history, then tips and exercises last. Empty states use the owl and one next step.
- Landing rebuilt around the landmark-geometry session demo; auth rebuilt as one sheet with error states and password visibility.
- Notification state chip; snooze action («دقیقه بعد») on the eye-break notification.
- Notification icons and manifest: owl icon, monochrome badge and a web manifest (`public/icons/`, `public/manifest.webmanifest`).
- Icon set v2 and posture glyphs with a ghost line; nav, session controls, alert deck and stat tiles carry icons.
- Copy endings: no final full stop anywhere, alert nudges with «!», the owl's eyes as sign-off, breathing dots on status lines; enforced by a test.
- Monitor start button moved onto the camera stage with the breathing ring, a camera-off chip and the privacy line; first-visit dashboard state; landing hero in short lines.

### Open
- **Notification explainer:** the "why" before the permission prompt is only a `title` tooltip on the button. Make it a visible line. When blocked, link to per-browser unblock steps.
- **Firefox and Safari:** they show no notification action buttons. On focus, scroll to the unanswered alert and highlight it. Not built or verified.
- **Dashboard range filter:** the score trend covers 90 days, the health panel 28. Add one ۷ / ۲۸ / ۹۰ روز control (drawn in the 2026-12-11 preview; needs an API range parameter).
- **Landing demo cards:** the 2026-12-11 preview splits the demo alert into «دلیلش» and «چی کار کنی» cards; `session-demo.tsx` still shows one card.
- **Week delta in words:** tiles only say "هفته‌ی قبل: X". Add direction in words ("بهتر از هفته‌ی قبل").
- **Low-data columns:** hours with a few minutes of data look as solid as full hours. Fade or flag columns under about 10 minutes.
- **Unused tokens:** `--text-display` and `.btn-danger` are defined but nothing uses them. Use or delete.
- **PanelError retry** reloads the whole page; it should refetch only its panel.
- **Tips and exercises copy** is still formal; move it to the owl's casual voice.
