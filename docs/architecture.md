# Architecture

## Components

```
browser                                server (native: Caddy, api, PG)
┌─────────────────────────────┐        ┌───────────────────────────┐
│ camera → Web Worker          │        │ Express + Prisma + PG 16  │
│  MediaPipe PoseLandmarker    │  HTTPS │  scrypt cookie sessions   │
│  (BlazePose, 33 landmarks,   │───────▶│  sessions/alerts/quota    │
│   20 fps cap, ~256px input)  │ JSON   │  web-push (VAPID)         │
│ geometry engine → alerts     │◀───────│  stale-session sweep      │
│ outbox (localStorage)        │        └───────────────────────────┘
└─────────────────────────────┘
```

## Data flow — the landmark-only path (constitution I)

1. `pose-worker.ts` runs MediaPipe off the main thread on downscaled
   `ImageBitmap`s (≤20 fps, fixed `Float32Array(132)` buffers, deterministic
   `bitmap.close()`). The frame itself is never stored or sent.
2. `geometry.ts` derives torso-normalized features (ear–shoulder offset, head
   forward angle, signed shoulder roll, shoulder position) → signals for NECK /
   SHOULDER / SLOUCH / LEAN against the user's baseline. Pure functions,
   unit-tested. Body-lean rules (spec 003 §1, §6):
   - Side lean (LEAN): the shoulder roll that a matching sideways shift of the
     shoulders explains (trunk pivoting at the hips). Roll without the shift is
     a raised shoulder (SHOULDER); shift without roll is moving the chair.
   - Forward lean stays SLOUCH: the head's scale is compared with the
     shoulders' scale raised to 1.5, the faster approach of a head that sits
     farther from the hips.
   - Sliding down in the chair (SLOUCH, experimental): the shoulder drop left
     after correcting for distance (pinhole scaling about the frame centre) and
     subtracting what a healthy recline explains (`L(1 − cos θ)` for a move
     back of `L sin θ`). Copy speaks of lost back support, not disc pressure.
3. `alert-manager.ts` runs a state machine per category:
   `OK → PENDING (≥θ_high) → ALERTED (after 10 s sustain)`, re-alert only after
   recovery (`<θ_low = 0.7·θ_high`) or 60 s cooldown. A deviation must be held,
   so reaching for something never alerts; a dip under θ_low or a lost pose
   shorter than 1.5 s is noise and keeps the timer. The posture score counts only
   ALERTED time as bad; PENDING time is not charged, but it is shown at once as a
   `warning` state (outlined chip, the owl names the slip) so the screen never
   says "fine" while a deviation is being held. `engine.ts` pauses judging
   when the person is away or off task (head turned ≥ 30° for 1.5 s). A lost
   face, eyes off the screen or looking down never pause it: the face model drops
   a head bent far forward, the worst neck posture. A pause clears PENDING, and a
   category still ALERTED waits a fresh sustain before it alerts again. Paused
   time counts toward neither the posture score nor quota, and alerts the user
   marks "false" are left out of the session's alert count.
4. Alerts carry a 33-landmark **numeric** snapshot. `validation.ts` accepts
   only finite x/y/z + score 0–1 per landmark, `.strict()` — string, null, or
   base64/blob fields are rejected (400), never stripped. Schema has zero
   binary columns; `api/tests/privacy.test.ts` audits both.
5. `outbox.ts` persists alerts/verdicts in `localStorage` keyed by client
   UUIDs and replays them idempotently (exponential backoff) when online.
   Sessions finalize via `fetch(..., {keepalive: true})` on unload; the server
   sweep completes anything still ACTIVE after 2 h.
6. After a session ends and the outbox has flushed, `compare.tsx` lists the last
   sessions (each with the sums of its minute rows) and compares this one with
   the previous session and the average of up to 5 before it: score, alerts per
   hour, share of time per alerted category, eye breaks per hour. A trend is
   called only past a noise band. The dashboard shows the same for the latest
   session.
7. Notifications are drawn by the OS; the page controls only their content.
   `public/sw.js` shows them with the owl icon (`icons/owl-192.png`), a white
   silhouette badge for Android's status bar (`icons/badge-96.png`), a
   per-topic title and `silent: true`, because the page plays its own beep
   that follows the sound toggle. `manifest.webmanifest` makes the app
   installable, so notifications carry the app's name and icon.
8. `breaks.ts` also suggests getting up: 30 minutes in view without leaving
   the camera for 20 s (`MOVE_BREAK`, after Thorp 2014, where sitting and
   standing switched every 30 minutes). Looking away while seated does not reset
   it; a sub-second pose flicker while gone does not end the absence. "Got it"
   asks again after another 30 minutes without touching the 20-20-20 clock.

## Auth

`sid=<sessionId>.<rawToken>` cookie (HttpOnly, SameSite=Lax); the DB stores
only `sha256(tokenHash)`. Passwords: scrypt (N=2^15, r=8, p=1, per-user salt,
params in the hash string) from `node:crypto` — no native addons
(constitution II). Sliding 7-day expiry, 30-day absolute cap; login rate
limited per IP and per account.

## Quota

`SUM(durationSec)` per UTC calendar month vs the tier limit (FREE = 12 h,
PRO placeholder = 10×). End-write clamps duration to the remaining allowance
(SC-005: overages are zero) while preserving score/alerts; a truncated
session ends `QUOTA_EXHAUSTED` and triggers a web-push warning. Near-limit
(<30 min) pushes warn ahead of time.

## Expo guests

The booth QR opens `/expo?src=<booth>`. Tapping start calls `POST /auth/guest`,
which creates a `User` with `guest = true`, a `guest_<hex>` username, an
`@guest.invalid` email and `passwordHash = "!"`. That is no valid scrypt string,
so the account can never log in: the `sid` cookie set by the call is its only
key. A guest who clears cookies loses the account, so the header hides sign-out
for guests.

A guest's quota is one lifetime allowance of `GUEST_SECONDS` (default 120 h)
counted from `createdAt`, and `GET /quota` returns `periodEnd: null`. Calibration,
sessions, alerts and the dashboard work as they do for a registered user.

The sign-up body carries device facts: browser, screen, cores, memory, touch
points and the GPU renderer string. The server keeps them in `User.deviceInfo` and
their sha256 in `User.fingerprint`, which groups device classes for the admin
dashboard. Neither is used to sign anyone in. Sign-ups are limited to 30 a minute
per IP, which behind Caddy is one shared bucket (see the `shortcut:` note in
`api/src/routes/auth.ts`).

The page lives in `web/src/features/expo/`. The owl explains Jughd in a few popups,
then start creates the guest and opens `/monitor` for calibration. Phones ask for
the front camera (`facingMode: "user"`). Browsers without the Notification API,
such as iPhone Safari outside a home-screen app, can still monitor: alerts stay in
the tab, with sound.

The booth checklist, test-data cleanup and open work are in `docs/expo.md`.

## Funnel events and the admin overview

The tables already show calibrations, sessions and alerts. They cannot show the
steps before those: the expo page opening, the camera prompt, the pose model
loading. The browser reports these to `POST /events` as `FunnelEvent` rows, from
a fixed list of names (`EVENT_NAMES` in `api/src/lib/validation.ts`) with a flat
`data` object of at most 12 numbers or short strings. Each row carries a random
`visitorId` from localStorage, which links the scan and intro steps to the guest
created later; the server adds `userId` when a session cookie comes along. No FK
to `User`, so anonymous rows can exist and a deleted user leaves harmless rows.
Rate limits: 60 a minute per visitor, 3000 a minute overall.

`GET /admin/overview?days=&source=` answers only for usernames listed in
`ADMIN_USERNAMES` (`requireAdmin`, else `403 FORBIDDEN`). It covers expo guests
only and computes everything per request in `api/src/services/admin-service.ts`:

- the funnel: started, camera, engine, calibrated, session, 5+ minutes monitored,
  returned on a later day. A later table row counts as proof of the earlier
  steps even when the browser's event never arrived.
- where each guest stopped (`stuckAt`): the first step they did not pass, with
  camera errors split by their DOMException name.
- QR scans, start taps and how far visitors read the intro popups, per booth
  `source`, so a booth whose visitors only scanned still shows up.
- monitored minutes in buckets, posture share by category, alerts per category
  with false-alarm counts, notification answers.
- per device class: guests, calibrated, had a session, model load time, GPU
  share and frames per second from the `engine_perf` event.
- a daily table and the last 100 guests.

The page is `/admin` (`web/src/features/admin/`), linked as آمار in the header
for admins only; anyone else lands on the dashboard. It refreshes every minute
and has range buttons (all, 24 h, 7 d, 30 d) and a booth filter.

## Error envelope

`{"error": {"code", "message"}}` with codes `VALIDATION_ERROR`, `EMAIL_TAKEN`,
`USERNAME_TAKEN`, `INVALID_CREDENTIALS`, `UNAUTHORIZED`, `NOT_FOUND`,
`FORBIDDEN`, `NO_BASELINE`, `QUOTA_EXHAUSTED`, `ALREADY_VERIFIED`,
`RATE_LIMITED`, `INTERNAL` — every code mapped to Persian copy (`web/src/lib/messages.ts`,
asserted by `web/tests/copy.test.ts`).

## Citations appendix (constitution III)

Every threshold and wellness record carries `citation {source, reference, url}`
(`web/src/content/index.ts`, `web/src/engine/thresholds.ts`; verified by
`web/tests/content.test.ts`):

| source | used for | reference |
|---|---|---|
| `hansraj-2014` | neck (head-forward) thresholds & tips | Hansraj KK, "Assessment of Stresses in the Cervical Spine Caused by Posture and Position of the Head," Surg Technol Int. 2014;25:277–279 — https://pubmed.ncbi.nlm.nih.gov/25393825/ |
| `niosh-97-141` | shoulder/slouch thresholds, tips, exercises | DHHS (NIOSH) Publication No. 97-141, Musculoskeletal Disorders and Workplace Factors (1997) — https://www.cdc.gov/niosh/docs/97-141/ |
| `rula-1993` | side-lean (LEAN) category, tip | McAtamney L, Corlett EN, "RULA: a survey method for the investigation of work-related upper limb disorders," Appl Ergon. 1993;24(2):91–99 — https://doi.org/10.1016/0003-6870(93)90080-S |
| `aao-20-20-20` | 20-20-20 eye-break rule | American Academy of Ophthalmology, "Computers, Digital Devices, and Eye Strain" — https://www.aao.org/eye-health/tips-prevention/computer-usage |
| `thorp-2014` | 30-minute movement break | Thorp AA, Kingwell BA, Owen N, Dunstan DW, "Breaking up workplace sitting time with intermittent standing bouts improves fatigue and musculoskeletal discomfort in overweight/obese office workers," Occup Environ Med. 2014;71(11):765–771 — https://pubmed.ncbi.nlm.nih.gov/25168375/ |

Signal thresholds: θ_high = 0.10 (NECK/SHOULDER), 0.12 (SLOUCH), 10° (LEAN,
a visibility heuristic: RULA scores any side-bend); θ_low =
0.7·θ_high; sustain 10 s; cooldown 60 s. Feedback ("real"/"false") feeds one
rule, not a model: `GET /alerts/sensitivity` looks at a user's last 20 answered
alerts per category (30 days, at least 5); a false share over 50% multiplies that
category's θ by 1.25, over 75% by 1.5. Factors only raise θ, so a threshold never
drops below its cited value.

NECK also counts a head tilted toward a shoulder: the part of the ear line's roll
that is off both level and the shoulder line (`neckTilt`), 15° = θ_NECK (a
visibility heuristic; RULA scores any neck side-bend). A raised shoulder stays
SHOULDER and a head rolling with a side lean stays LEAN.

Constitution IV phase 2, first step (`learned.ts`): a per-user nearest-neighbour
model trained on device at session start from `GET /alerts/examples` (the user's
answered alerts with the calibration each was judged against; landmarks and
verdicts only, never frames). Each example is a 7-number vector of landmark deltas
in threshold units. A frame within 1 unit of a confirmed-bad posture, and nearer
to it than 0.8 × its distance to the calibration or any posture the user called
fine, is raised over θ_high; the sustain still applies. It only adds detections,
so it cannot drop an alert the geometry makes, and it learns a category only with
at least 5 confirmed alerts and at most 25% marked false.
