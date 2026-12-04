<!-- SEED: established with the user before implementation; re-run /impeccable document once there's code to capture the actual tokens and components. -->

---
name: Jughd
description: The midnight owl that names the reason — a calm, premium posture companion that watches, speaks specifically, and grows from your verdicts.
---

# Design System: Jughd

## Overview

**Creative North Star: "The Midnight Watch"**

Jughd is a watcher in a quiet room at night. The world is midnight navy and layered blues — the depth of a dark desk lit only by a screen — and the one warm light in it is the owl's amber gaze. The identity is warm and premium without decoration: calm, present, in-motion the way a living watcher is, never busy. It is a Persian-first RTL world where Vazirmatn speaks in every register and the owl illustration is the ever-present witness, not a mascot performing for attention.

Material character is tonal, not chrome: depth comes from layered blues stepping into the dark, hairlines instead of shadows, and a single emissive color — amber — that belongs to the owl's eyes and to the named alert. Imagery is authored, never stock: the owl is an illustration, and human figures are drawn as sparse landmark geometry rather than photographed people, so the page never shows a pixel the product would never let leave the device. Motion is the world's breath: slow, alive, purposeful; deviation lifts and cools the surface, confirmation settles it warm and flat, and every movement honors `prefers-reduced-motion`.

**Key Characteristics:**
- Midnight navy ground with layered-blue tonal depth; no decorative shadows.
- Amber gold as the only light: the owl's eyes and the named alert, nothing else.
- Oval geometry as the signature form — the gaze shape repeats in callouts, badges, and key actions.
- Sparse stars as punctuation; ornament is rare and small.
- Vazirmatn at extreme scale contrast; one family, one voice.
- The owl watches; it never performs. Calm, present, premium.

## Colors

A full palette of four committed roles on a midnight ground, resolved at implementation from these characters: deep navy and layered blues carry the surface, teal carries structure, and amber is the single point of light.

### Primary
- **Amber Gold** (`[to be resolved during implementation]`): the owl's eyes and the named alert — the reason an alert is legible in a glance. Never a generic accent.

### Secondary
- **Deep Teal** (`[to be resolved during implementation]`): structural color — rules, secondary controls, quiet emphasis against the navy.

### Neutral
- **Midnight Navy** (`[to be resolved during implementation]`): the ground of the whole world; the dark room the watch happens in.
- **Layered Blues** (`[to be resolved during implementation]`): a tonal step family used for depth — panels, stages, insets recede or advance by tone.
- **Moon Ivory** (`[to be resolved during implementation]`): text and the quiet paper-like surfaces where long reading happens.

### Named Rules
**The Amber Rule.** Amber exists in exactly two places: the owl's gaze and the named alert. Its rarity is its power; a page with three ambers is a page that has lost the plot.

## Typography

**Display Font:** Vazirmatn (fallback: Tahoma, sans-serif)
**Body Font:** Vazirmatn (fallback: Tahoma, sans-serif)

**Character:** One Persian family carried to every register — the discipline is scale contrast, not a second voice. Monumental display sizes sit beside small, precise labels; hierarchy is made of scale, weight, and the amber/navy color axis. RTL is native: logical properties, Persian numerals in all copy.

### Hierarchy
- **Display** (Black/900, `[size to be resolved]`, tight leading): the claim — the one line a visitor remembers.
- **Headline** (Bold/700, `[size to be resolved]`): section anchors.
- **Title** (Medium/500, `[size to be resolved]`): card and panel titles.
- **Body** (Regular/400, `[size to be resolved]`, comfortable leading, 65–75ch measure): reading copy.
- **Label** (Medium/500, small, slight tracking): meta, chips, verdicts, numeric readouts.

### Named Rules
**The Single Voice Rule.** Vazirmatn carries every role. When the type feels flat, the answer is a bigger scale jump or a change of color — never a second typeface.

## Layout

RTL-first, built on logical properties so every edge is correct in Persian. The spatial model is watchful asymmetry: one dominant presence (the owl, or the live stage) holds the field while text and action gather along the leading (right) edge; generous quiet around dense moments. One spacing rhythm runs throughout `[values to be resolved during implementation]`, with more space above a heading than below it. Responsive behavior keeps the watching presence and the named alert legible at every width; columns reflow, the gaze never shrinks into decoration.

## Elevation & Depth

Depth is tonal: layered blues step from midnight ground to lifted panels. There are no decorative drop shadows; a surface advances by tone and hairline, not by blur. The single emissive element in the system is amber — the owl's eyes and the named alert may carry a soft local glow, the one place light belongs.

### Named Rules
**The Tonal Depth Rule.** If a panel needs to lift, it lifts by tone and a hairline rule. Shadows are not the vocabulary of this world.

## Shapes

The signature form is the oval — the owl's gaze. Ovals carry callouts, badges, and the primary key actions; stars appear as sparse punctuation, never as pattern filler. Corner treatment follows the oval family (full radii on callout shapes, gentle radii on panels `[values to be resolved]`); borders are hairline. The silhouette language is round-eyed and calm, never spiky or playful.

## Do's and Don'ts

### Do:
- **Do** reserve amber for the owl's gaze and the named alert (The Amber Rule).
- **Do** draw human figures as sparse landmark geometry — the product's own visual language, consistent with the privacy floor.
- **Do** set all user-facing copy in Persian with Persian numerals, RTL logical properties throughout.
- **Do** keep motion slow and alive — the world breathes — and honor `prefers-reduced-motion` with settled states.
- **Do** use the oval as the recurring form for anything that names or alerts.

### Don't:
- **Don't** scatter amber as a general accent, link color, or gradient.
- **Don't** nag: no warning-red energy, shame language, or scolding states — this world coaches in a calm voice.
- **Don't** frame anything clinically or medically — no hospital palette, no diagnosis patterns.
- **Don't** reach for stock-SaaS defaults: gradient heroes, glassmorphism, feature-card rows, or component-library assemblage.
- **Don't** use photographed people as hero imagery; the world is illustration and geometry.
- **Don't** visualize fabricated claims: demonstration data is authored and labeled synthetic; statistics render only from real aggregates.

## Polish backlog (draft, next session)

A quick scan of the shipped UI (2026-12-04), not a full audit. Start next session with `/impeccable critique` on the monitor and dashboard, then work through this list. File paths are under `web/src/`.

### System gaps (fix first, everything else builds on them)
- **The Amber Rule is broken.** Amber is the primary button fill (`.btn-primary`), the focus ring, and the chart marks (`--color-chart-1`). Move primary actions and data marks to the unresolved Deep Teal (no teal token exists yet) and keep amber for the owl's gaze and the named alert only.
- **Colors in this file are still placeholders.** `design/tokens.css` has real values. Run `/impeccable document` to capture the actual tokens and components here.
- **No oval geometry anywhere.** Buttons and cards are `--radius-sm` rectangles. Decide where the gaze shape lives (key action, state badge, alert callout).
- **No disabled style.** `.btn:disabled` isn't defined, so disabled calibrate and start buttons look clickable.
- **Inline styles everywhere.** About 28 inline `color: var(--color-ink-muted)` and repeated small-text styles. Add `.muted` and `.small` utilities, plus one shared stat-tile component (dashboard has two: `AccuracyTile` at 3xl and `Tile` at 2xl).
- **No responsive rules** apart from reduced motion. Check the monitor's two-column layout and the dashboard on a phone.

### Buttons
- Only two variants exist, `btn` and `btn-primary`. Add a quiet (ghost) variant and a destructive one.
- **پایان جلسه** is the loudest button in the running panel. Ending a session should be quiet; the loudest thing should be the posture state.
- **صدای هشدار: روشن/خاموش** is a text-label toggle. Make it a switch.
- Loading labels are inconsistent ("در حال راه‌اندازی…", "ثابت بمانید…", "در حال شروع…"). Pick one pattern, and add a spinner or progress where it takes seconds.
- The ended screen has no next action: add **جلسه جدید** and **مشاهده داشبورد**.

### Rooms (pages)
**Monitor** (`features/monitor/`)
- Calibration: the 2-second hold has no visual guide. Add a sitting silhouette over the video and a countdown ring. Person detection is a text line only.
- Running panel: one card of muted lines (state, timer, live readout, breaks, paused note, background warning, notification warning) plus a row of buttons. Give it hierarchy:
  - a large state badge (amber only on a deviation, with the reason)
  - the timer
  - a row of three mini stats (distance, head, blinks)
  - warnings as one dismissible banner
- The eye-break reminder renders under the status card and can fall below the fold. Make it a prominent banner near the video, with gentle motion.
- The alert list grows without limit. Collapse answered alerts and keep unanswered ones on top.

**Dashboard** (`features/dashboard/`)
- Order is quota → 90-day posture trend → accuracy → tips → exercises → health panel → history, so data sits on both sides of the tips. Proposed order:
  1. week tiles
  2. posture trend
  3. hour and weekday
  4. eye trends
  5. accuracy
  6. history
  
  Tips and exercises go in their own section; the quota becomes a small meter.
- Ranges disagree (posture trend 90 days, health panel 28 days) and there's no range control. Add one filter row above the charts (۷ / ۲۸ / ۹۰ روز).
- Week vs last week is only "هفته قبل: X". Add a delta in words with direction ("بهتر از هفته قبل"); "better" is up for good share, blinks and distance.
- Hour columns with a few minutes of data look as solid as hours with many. Fade or flag columns under ~10 minutes.
- Empty states are plain sentences. Use the owl and one clear next step.

**Landing and auth** (`features/landing/`, `features/auth/`)
- The landing is a centered hero plus three identical feature cards, a generic pattern. `.impeccable/landing-brief-body.md` already has the brief; the redesign should follow it (landmark-geometry figure, no stock imagery).
- Auth forms weren't scanned. Check error states, password visibility and the success redirect.

### Notifications
- Permission is now asked on the **شروع جلسه** click. Add a one-line explainer before the browser prompt ("برای هشدار وقتی در تب دیگری هستید").
- The running panel needs a small status chip (اعلان: فعال / مسدود). When blocked, link to per-browser unblock steps.
- Notifications have no icon or badge: there's no app icon in `public/`. Add the owl icon, a monochrome badge, and a web manifest.
- Eye-break notifications have no actions. Add **۵ دقیقه بعد**.
- Firefox and Safari show no action buttons, so a click only focuses the tab. On focus, scroll to and highlight the unanswered alert so the verdict is one tap.
