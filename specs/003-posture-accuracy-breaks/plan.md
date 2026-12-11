# 003 · Posture accuracy, personal sensitivity, session compare, movement breaks

Branch: `001-posture-monitoring-mvp` (continues on the same branch). Date: 2026-12-10.
Constitution gates: I (no frames leave the device), III (cite or label experimental),
IV (phase 1 geometry stays deterministic; personal tuning only relaxes cited thresholds),
VI (docs updated with each item), VII (Persian RTL copy).

Work order: one item at a time, tests green after each. Item 6 (recline) ships inside
item 1 because both rewrite the same SLOUCH/geometry code.

---

## 1. Whole-body lean is misread as neck / shoulder problems

**Why.** `computeSignals` only knows NECK, SHOULDER and SLOUCH.
- Leaning the whole upper body forward moves the head toward the camera faster than the
  shoulders (it sits farther from the hip pivot), so `headScale - shoulderScale` fires
  NECK as well as SLOUCH.
- Leaning sideways rolls the shoulder line, which fires SHOULDER ("rounded or uneven").
  A sideways lean is not a shoulder problem.
- `shoulderTilt` is unsigned, so a tilt that changes side (one way at calibration, the
  other way now) reads smaller than it is.

**Fix.**
- Signed shoulder roll plus the shoulder-midpoint shift (corrected for distance).
  A rigid side lean rolls the shoulders *and* moves them sideways by a matching amount
  (pivot at the hips, about 1.35 shoulder widths below). The part of the roll matched by
  the shift is LEAN; the rest (one shoulder raised) stays SHOULDER.
- New category **LEAN** (side lean), threshold 10° (RULA scores any trunk side-bend as
  a risk factor; the 10° value is a camera-visibility heuristic, marked `shortcut:`).
- NECK forward-head term compares the head scale with the shoulder scale raised to the
  lean gain (1.5) when leaning in, so a rigid forward lean stays SLOUCH only.

**Checklist**
- [x] geometry: signed roll, shoulder-x feature, LEAN signal, lean-compensated NECK
- [x] thresholds: LEAN entry + RULA citation; content test allows `rula-1993`
- [x] alert-manager / minutes / medianSignals iterate over `THRESHOLDS` keys
- [x] API: Prisma enum `LEAN`, `SessionMinute.leanSec` (default 0), migration, zod
- [x] web: `AlertCategory`, copy, glyph, landing list, LEAN tip + exercise (cited)
- [x] tests: side lean → LEAN only; shoulder hike → SHOULDER only; forward lean → no NECK

## 6. Sliding down in the chair (لم دادن)

**Why it is missed today.** The sink term compares raw shoulder height in the image.
Sliding back and down also moves you away from the camera, and moving away pulls the
shoulders up toward the frame centre, so the two cancel.

**Fix (experimental).** Correct the expected shoulder height for distance (pinhole
model: offsets from the frame centre scale with the shoulder width). Then subtract what a
healthy recline against the backrest would explain: reclining by an angle drops the
shoulders by `L(1 − cos θ)` while moving them back by `L sin θ`. Sliding down drops them
far more than that for the same backward move. The leftover drop feeds SLOUCH.

Evidence caveat: intradiscal pressure studies (Wilke 1999) found relaxed/slouched
sitting does *not* always raise disc pressure, so the copy talks about losing back
support, never disc pressure.

**Checklist**
- [x] distance-corrected sink minus recline allowance in SLOUCH
- [x] SLOUCH copy covers "hunched or slid down"
- [x] tests: recline 20° → no alert; slide down → SLOUCH; roll chair back → nothing

## 2. Doing something else is counted as bad posture

**Why.**
- Deviation needs only 3 s to alert, so bending to pick something up or turning to talk
  alerts.
- Nothing knows whether you are working at the screen.
- Score and minute records count any frame over the recovery threshold as bad, even when
  no alert ever fired.
- A pending deviation survives a pause, so returning to the desk can alert instantly.

**Fix.**
- Off-task gate: with the face model on, a face missing or looking away (head turned
  ≥ 30°, looking up ≥ 20°, gaze off-screen) for 1.5 s pauses posture tracking. Paused time
  is neither good nor bad. Looking down (phone, keyboard) is still tracked: that is neck
  flexion.
- Sustain 3 s → 20 s.
- Bad time = time a category is in the alerted state (alert fired, not yet recovered).
- Pause clears pending deviations.
- The owl says "you're busy with something else" while paused with the person present.
- Alerts marked FALSE are left out of the session alert count.

**Checklist**
- [x] AlertManager: bad = ALERTED, pause clears PENDING, `alerted()` list
- [x] MinuteRecorder fed the alerted categories, not raw signals
- [x] engine: off-task gate with 1.5 s debounce (monitor tells off-task from away by `isPersonPresent()`)
- [x] SUSTAIN_MS 20 s
- [x] 2026-12-11 second follow-up (screenshots): a head tilted toward a shoulder was
  invisible to every category, and the 10 s PENDING showed as "fine". NECK now counts
  neck side-bend, PENDING shows as a `warning` state, and a per-user nearest-neighbour
  model (constitution IV phase 2) trained on answered alerts catches milder versions
  of the postures the user confirmed
- [x] 2026-12-11 follow-up: the gate swallowed real deviations. A head bent far forward
  loses the face, which read as "off task", so the worst neck posture was never judged,
  and any 1-frame dip reset the 20 s timer. Now only a turned head (yaw ≥ 30°) pauses
  judging, dips and pose flickers under 1.5 s keep the timer, and sustain is 10 s
- [x] monitor: off-task owl copy, FALSE alerts excluded from count (stale-session sweep too)
- [x] tests: transient reach never alerts; pending cleared by pause; score from alerted time

## 3. Data and learning

**Today.** Deterministic geometry measured against your calibrated baseline. Stored per
user: each alert's 33 landmark numbers + your REAL/FALSE answer, and one numbers-only
record per minute. No frames, no shared model, nothing learns yet.

**Fix (personal, rule-based, phase 1 safe).** `GET /alerts/sensitivity`: for each
category, look at your last 20 answered alerts within 30 days; with at least 5 answers,
a FALSE share over 50% relaxes that category's thresholds ×1.25, over 75% ×1.5. Never
below the cited thresholds. The session start notice says which categories were relaxed.

**Later (phase 2, not in this plan).** A TF.js classifier trained on the stored landmark
snapshots + verdicts, run on-device, shipped only if it beats the geometry on held-out
answers. Gap to close first: verdicts measure false alarms, not missed ones.

**Checklist**
- [x] feedback-service `sensitivity(userId)` + route + test
- [x] AlertManager + engine `setSensitivity` (clamped to 1–1.5) + test
- [x] monitor fetches at session start, shows a notice when relaxed

## 4. End-of-session comparison

**Fix.** `SessionCompare`: this session vs the previous one and vs the average of the
last 5: score, alerts per hour (FALSE excluded), share of bad time per category, eye
breaks. Better/worse markers. Shown in the end-of-session summary and at the top of the
dashboard.

**Checklist**
- [x] API: `GET /sessions` items carry per-session `totals` from minute rows (one request covers 6 sessions)
- [x] web: compare component + summary + dashboard placement
- [x] test for the comparison math

## 5. Notifications

**Limit.** The OS draws the notification; a web app can only set its content. A native
wrapper is out of scope (as asked).

**Fix.** Owl `icon` and monochrome `badge` PNGs, per-category title, OS sound off (`silent`)
because the page's own beep follows the sound toggle, web app manifest so the app can be installed and notifications show under
the app's name.

**Checklist**
- [x] icons rendered from favicon.svg (headless Chrome): owl-192/512, badge-96
- [x] sw.js icon/badge/silent/timestamp; notify.ts passes them; per-topic titles
- [x] manifest.webmanifest + link in index.html

## 7. Movement break

**Fix.** BreakAdvisor gains a `move` reason: 30 minutes of seated time without leaving
the frame for 20 s. Leaving the desk for 20 s resets it (and counts as
an eye break). The owl shows a walk/stretch card and a system notification goes out when
the tab is hidden. Citation: Thorp et al. 2014 (sit/stand every 30 min cut fatigue and
lower-back discomfort).

**Checklist**
- [x] BreakAdvisor `move` reason + test
- [x] owl copy + exercise cards + notification
- [x] docs

## Final verification
- [x] `npx vitest run` (web, api)
- [x] `npx tsc --noEmit` (web, api) and `npm run build` (web)

---

## Further development

Not built in this round. Each entry says what it would fix and what it needs first.

**Before anything else: test on real people.** Every number added here (10° side lean,
the slide-down recline formula, 20 s sustain, 1.5 s off-task) passed unit tests on
synthetic landmarks only. A short session with 3 to 5 people, a laptop camera and a
script (sit well, lean left/right 10° and 20°, slide down, recline, reach for a cup,
turn to talk) would show which alerts fire and which should not. Until then LEAN and
slide-down stay labelled experimental.

**1 · Body lean**
- Use hip landmarks when the camera sees them (external webcams often do) to measure
  the trunk angle directly instead of inferring it from the shoulder shift.
- Detect a moved camera (every landmark shifts and scales together) and ask for a new
  calibration instead of reporting a lean.

**2 · Doing something else**
- Off task is judged from the face only. Wrist landmarks far outside the typing area
  (reaching, holding a phone) could pause judging sooner than 1.5 s.
- A "taking a call" toggle that pauses judging (not the session) for a few minutes.

**3 · Personal learning**
- The rule today can only relax a category. It cannot learn that a user wants stricter
  alerts, because answers only reveal false alarms, never missed ones. To fix that, ask
  now and then during a quiet stretch ("are you sitting well right now?"), rarely
  enough not to annoy. Those answers are the missing positive labels.
- Many false alarms in one category often mean the calibration drifted (new chair,
  moved camera). Suggest recalibrating before relaxing the threshold.
- Phase 2 classifier (constitution IV): a small TF.js model trained in the browser on
  the user's own landmark snapshots and answers. It ships only if it beats the geometry
  on answers it has not seen. Learning across users would need explicit opt-in and
  landmark-only data, and is not planned.

**4 · Session comparison**
- Sessions recorded before this release used the old score (pending time counted as
  bad, 3 s sustain), so the first comparisons overstate the improvement. Store a score
  version on each session and compare only within the same version.
- A weekly view: trend per category and the hour of day when posture slips most.
- Count breaks taken versus ignored in the comparison table.

**5 · Notifications**
- Notification buttons ("got it", "false alarm") through the service worker's
  `actions`, so an answer does not need the tab. Chromium only; other browsers keep
  the plain notification.
- A native wrapper only if users ask for start at login or a tray icon.

**6 · Sliding down**
- The recline formula assumes the shoulder-to-hip length from shoulder width. Measuring
  it at calibration (when hips are visible) would tighten the line between reclining
  and sliding.

**7 · Movement break**
- Let the user pick 30, 45 or 60 minutes.
- At a standing desk the user stays in view, so standing time counts as seated today.
  Shoulders far above the calibrated height for a minute could mark standing and pause
  the seated clock.
