# 002 — OWL health metrics: checklist

OWL watches a desk worker's health while they work, using only what a laptop
on a desk has: one front-facing webcam. Hips are out of frame, so the **face**
is the main sensor and the **shoulders** fill in what the face cannot show.
Everything still runs in the browser; only numbers leave the device
(constitution I).

Tick a box when the item is merged and verified. Items marked
**(experimental)** ship labeled as such in the UI (constitution III).

## Decisions

- **Face sensor:** MediaPipe Face Landmarker from `@mediapipe/tasks-vision`,
  the package the app already ships (0.10.35). It gives 478 face points, 52
  blendshapes (including per-eye blink scores) and a 3D head transform (angles,
  plus position in cm). No extra repo or dependency.
- **Frame budget:** the face model runs every frame (≤20 fps, needed to catch
  blinks of 100–400 ms). Pose runs at about 5 fps, because posture changes
  slowly, and at full rate only during calibration.
- **Fusion (front camera only):** compare the head's scale change `a` (face
  distance, falling back to ear width) with the shoulders' scale change `b`
  (shoulder width):
  - `a > b`: head moved forward of the shoulders → NECK
  - `a ≈ b > 1`: whole body leaned toward the screen → SLOUCH
  - `a ≈ 1, b < 1`: shoulders narrowed (rounding) → SHOULDER

  This replaces the earlier ear-width/shoulder ratio, which counted forward
  head as a shoulder problem.
- **Head pitch:** taken from the face transform, in degrees. 15° of extra
  flexion equals the NECK threshold, because cervical load rises steeply from
  15° (Hansraj 2014).
- **Blinking is measured, not nagged.** Prompting people to blink more did not
  reduce eye-strain symptoms (Portello et al., 2013), so there is no "blink
  more" reminder. Blink rate and incomplete blinks feed the summary, the
  dashboards and break suggestions.
- **Screen distance** is estimated from the face transform, which assumes
  MediaPipe's default camera field of view. Real webcams differ, so treat the
  estimate as roughly ±25% and keep the too-close nudge experimental until a
  per-device distance calibration exists.
- **Postponed:** side-camera ground truth and a trained angle model (step 4 of
  the roadmap).

## Sources (constitution III)

| Metric | Source |
|---|---|
| Neck flexion ≥15° raises cervical load | Hansraj 2014, Surg Technol Int 25:277–279 — https://pubmed.ncbi.nlm.nih.gov/25393825/ |
| Blink rate drops ~5× during screen use | Patel et al. 1991, Optom Vis Sci 68(11):888–892 — https://pubmed.ncbi.nlm.nih.gov/1766652/ |
| More incomplete blinks on screens than on paper | Chu, Rosenfield, Portello 2014, Optom Vis Sci — https://pubmed.ncbi.nlm.nih.gov/24413278/ |
| Strain at 50 cm > 100 cm; preferred 51–99 cm | Jaschinski-Kruza 1991, Human Factors 33(1):69–83 — https://pubmed.ncbi.nlm.nih.gov/2037310/ |

## Phase 1 — Face sensor (built; waiting on 1.10)

- [x] 1.1 Worker runs Face Landmarker (blendshapes + transform) every frame; pose throttled to ~5 fps, full rate while calibrating
- [x] 1.2 `engine/face.ts`: head angles + distance from the transform, blink score from blendshapes (pure, tested)
- [x] 1.3 Blink tracker: adaptive open-eye level, full vs incomplete blinks, ignores long closures (looking down) (tested)
- [x] 1.4 Posture fusion: face pitch + head-vs-shoulder scale in NECK, rounding in SHOULDER without double counting, pose-only fallback when no face (tested)
- [x] 1.5 Face baseline (median pitch + distance) captured during the 2 s calibration; head pitching during the window rejects it. In memory only until 2.4, so a session that reuses the stored baseline runs pose-only
- [x] 1.6 Too-close nudge (experimental): estimated distance < 50 cm for 30 s, then a 10-minute cooldown
- [x] 1.7 Live readout on the monitor page: head angle, distance, blinks/min, incomplete-blink share
- [x] 1.8 Session summary: blink rate, incomplete-blink share, average distance, time too close, plus a "not a medical diagnosis" disclaimer
- [x] 1.9 Tests, typecheck and build pass (51 tests: `web/tests/face.test.ts`, fusion cases in `web/tests/geometry.test.ts`, eye citations in `web/tests/content.test.ts`)
- [ ] 1.10 Manual webcam check by a person: pitch sign (looking down raises NECK), distance roughly right (tape measure), blinks counted (count 20 blinks by hand vs the live readout), calibration still succeeds on a slow laptop (pose + face now run every calibration frame at 640 px)
- [x] 1.11 Speed (first live test: "extremely slow", no eye data). The GPU delegate on software WebGL (SwiftShader, llvmpipe) is 4–13× slower than WASM CPU and never throws, so the old GPU→CPU fallback never fired; asking for 4 poses / 2 faces also re-ran the detectors every frame. Now: software renderer → CPU delegate, one pose and one face. On the test frame: pose 1020 → 69 ms, face 200 → 37 ms, ~18 fps (blink counting needs ≥10). A real GPU keeps the GPU delegate (pose 46 ms, face 42 ms). The frame loop now schedules the next frame when one finishes; the fixed 50 ms interval skipped a whole slot whenever a frame overran it (live: 10 → 15–16 fps on the same machine)
- [x] 1.12 Admin diagnostics: accounts in `ADMIN_USERNAMES` send a start row (renderer, delegates, model load time, cores, memory, camera settings) and one row per 5 s (fps, pose/face ms mean + p95, person/face seen share, blink score min/mean/max, distance, pitch, yaw, NECK/SHOULDER/SLOUCH signals, state, cumulative eye stats) to `POST /api/v1/diag`, appended to `DIAG_DIR/<date>.jsonl`. Numbers and device strings only
- [x] 1.13 Speed and background (first diag logs: ~18 fps on an Intel iGPU, but 2 fps once the tab was hidden). Pose and face now run in separate workers, loaded and run in parallel, so a pose frame costs max(pose, face) instead of the sum. The frame clock is a worker timer, which hidden tabs do not throttle. Headless check (SwiftShader, CPU delegates): 15–16 fps visible and 15 fps after a tab switch
- [x] 1.14 Alerts while away: notification permission is asked on camera start (a button in the session panel when not yet decided). When the tab is hidden or unfocused an alert becomes a system notification with بله/نه buttons that record the REAL/FALSE verdict without returning to the tab (Chromium; Firefox and Safari show no buttons, so a click focuses the tab). In the tab it stays a beep

## Phase 2 — Per-minute data + user dashboard

- [x] 2.1 Prisma `SessionMinute` (numbers only): monitored/good seconds, seconds deviating per category, blinks, incomplete blinks, median distance, median pitch. Migration `20261204000000_session_minutes`; unique (session, minute)
- [x] 2.2 `POST /sessions/:id/minutes` (batched through the outbox, strict validation). Idempotent replay (`skipDuplicates`), owner-only, `startedAt` must fall inside the session (`api/tests/minutes.test.ts`). The outbox also stops losing records queued while a flush is in flight
- [x] 2.3 Engine aggregates and queues one record per monitored minute (`engine/minutes.ts`, tested); the partial last minute is sent at session end; minutes with nobody in view are skipped
- [x] 2.4 Persist the face baseline with the posture baseline (alerts become reproducible); a reused stored baseline now runs face fusion too
- [x] 2.5 Dashboard: minutes until first slouch, posture by hour and weekday, blink and distance trends, eye breaks taken, week vs last week. `GET /dashboard/health?tz=<IANA>` (`healthSummary`, `api/tests/health.test.ts`) reads the last 28 days of minutes and buckets them by the user's local hour, weekday and date. "This week" = the last 7 days vs the 7 before. First slouch = the median minute in which ≥ 30 s were spent out of good posture, over sessions that had one. Blink rate only counts minutes where blinks were seen (≥ 60 s of face time). Web: `features/dashboard/health.tsx` (stat tiles, good-posture columns by hour and by Saturday-first weekday, daily blink and distance lines, each with a hover tooltip and table view). The existing trend chart is reused, and its RTL label anchors are fixed
- [x] 2.6 Verified eye breaks: count a 20-20-20 break only when the head or gaze actually turned away. `engine/breaks.ts` (`BreakAdvisor`, `web/tests/breaks.test.ts`): a break is counted after 20 s of looking away (|yaw| ≥ 30°, head ≥ 20° above the calibrated pitch, eyeLook side or up ≥ 0.5, or no face or person); a glance back under 1 s doesn't reset it. A counted break restarts the 20-minute clock; "got it" restarts it without counting a break; "later" snoozes for 5 min. Without the face model only leaving the desk counts. Known limit: a second monitor at ≥ 30° also reads as away. Per-minute `eyeBreaks` is stored on `SessionMinute`. The face worker now also sends jawOpen and the eyeLook gaze score
- [x] 2.7 Tiredness (experimental): long eye closures and yawns suggest a break. A yawn = jawOpen ≥ 0.6 for 1.5 s. A closure = eyes ≥ 0.75 closed for 1 s with the head still (pitch change ≤ 8°, so looking down at the keyboard doesn't count). Three signs within 10 min suggest a break, labeled آزمایشی. Per-minute `yawns` and `eyeClosures` are stored but not shown yet
- [x] 2.8 Break suggestion driven by low blink rate plus time on task (experimental). After ≥ 10 min on task, if the last-3-minute blink rate is under half of the first 3 minutes of this stretch (baseline ≥ 5/min), a break is suggested, labeled آزمایشی and citing Patel 1991. It is skipped when the face model runs under 10 fps; those minutes store blinks as null so the dashboard doesn't undercount. Reminders reach other tabs and apps as notifications. The thresholds in 2.6–2.8 are heuristics still unchecked on a real webcam (see 1.10). Migration `20261204000000_session_minutes` was edited in place (never deployed)

## Phase 3 — Accuracy dashboard (internal) + personalization

- [ ] 3.1 Admin role and route guard (the `admin` flag from `ADMIN_USERNAMES` exists since 1.12; no admin UI yet)
- [ ] 3.2 Alert precision per category from real/false verdicts, split by device, camera resolution and fps
- [ ] 3.3 Calibration failure rate, fps per device, time with no person in frame
- [ ] 3.4 Feature distributions from per-minute data, used to set thresholds from evidence instead of guesses
- [ ] 3.5 Personal thresholds adjusted from each user's verdicts

## Open items

- [x] Self-host the `.task` model files: `web/scripts/fetch-models.mjs` (run before dev and build) downloads them once into `web/public/models/`, served from our origin.
- [ ] App-wide health disclaimer (constitution III); so far only the session summary's eye block carries one.
- [ ] Postponed: side-camera ground truth + trained front-view angle model.
