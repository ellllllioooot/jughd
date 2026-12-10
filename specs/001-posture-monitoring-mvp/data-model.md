# Phase 1 Data Model: Jughd Posture Monitoring MVP

**Date**: 2026-11-01 | **Plan**: [plan.md](./plan.md) | **Spec**: [spec.md](./spec.md)

Storage: PostgreSQL 16 via Prisma. **Hard rule (Constitution I): no column ever
holds image/video data — only numeric landmark coordinates and derived numbers.**

## Entities

### User

| Field | Type | Rules |
|-------|------|-------|
| id | uuid | PK, generated server-side |
| email | citext | unique, valid format, ≤254 chars |
| username | text | unique, 3–32 chars, `[a-z0-9_]+` (case-insensitive unique) |
| passwordHash | text | scrypt output + params + salt, never exposed via API |
| tier | enum | `FREE` \| `PRO` (default `FREE`; future tiers extend the enum) |
| createdAt | timestamptz | set on registration |
| guest | boolean | default false; expo guest with no credentials (`passwordHash = "!"`) |
| source | text? | ≤32 chars `[a-z0-9-]`; where a guest came from (`expo` or a booth id) |
| fingerprint | text? | sha256 of `deviceInfo`, indexed; groups device classes, never a sign-in key |
| deviceInfo | json? | a guest's device facts: browser, screen, cores, memory, GPU (no images) |

Relationships: owns Baseline (1..n), MonitoringSession (1..n), Alert (1..n via
sessions), AuthSession (1..n), PushSubscription (1..n).

### Baseline (calibration snapshot)

| Field | Type | Rules |
|-------|------|-------|
| id | uuid | PK |
| userId | uuid | FK → User, indexed |
| landmarks | jsonb | 33×{x,y,z,score} — numbers only; score ∈ [0,1] |
| torsoScale | float | shoulder width at calibration (normalization anchor; hips are usually out of a laptop webcam frame) |
| createdAt | timestamptz | calibration time; **current baseline = latest per user** |

Recalibration inserts a new row (versioned history, no updates/deletes).

### MonitoringSession

| Field | Type | Rules |
|-------|------|-------|
| id | uuid | PK |
| userId | uuid | FK → User, indexed (userId, startedAt) |
| startedAt | timestamptz | server-accepted at creation; quota enforced here |
| endedAt | timestamptz | null while `ACTIVE` |
| durationSec | int | ≥0; monitored (non-paused) seconds; set on end |
| alertCount | int | ≥0; denormalized from alerts on end |
| postureScore | float | 0–100 = share of monitored time in good posture |
| status | enum | `ACTIVE` \| `COMPLETED` \| `QUOTA_EXHAUSTED` |
| baselineId | uuid | FK → Baseline — which calibration the session used |

### PostureAlert

| Field | Type | Rules |
|-------|------|-------|
| id | uuid | PK |
| clientKey | uuid | unique — idempotency key from the client outbox |
| sessionId | uuid | FK → MonitoringSession, indexed |
| userId | uuid | FK → User, indexed |
| category | enum | `NECK` \| `SHOULDER` \| `SLOUCH` \| `LEAN` |
| occurredAt | timestamptz | alert time (client clock, server-validated on write) |
| landmarksSnapshot | jsonb | 33×{x,y,z,score} at alert time — numbers only |
| verdict | enum | `UNCONFIRMED` \| `REAL` \| `FALSE` (default `UNCONFIRMED`) |
| verdictAt | timestamptz | null until verdict |

### AuthSession

| Field | Type | Rules |
|-------|------|-------|
| id | uuid | PK; token hash stored, raw id rides in the `sid` cookie |
| userId | uuid | FK → User, indexed |
| expiresAt | timestamptz | sliding expiry, absolute cap |
| createdAt | timestamptz | — |

Logout deletes the row (immediate revocation).

### PushSubscription

| Field | Type | Rules |
|-------|------|-------|
| id | uuid | PK |
| userId | uuid | FK → User, indexed |
| endpoint | text | unique (per browser subscription) |
| p256dh | text | key material from the browser |
| auth | text | key material from the browser |
| createdAt | timestamptz | — |

410/404 on push delivery deletes the row (dead subscription cleanup).

### FunnelEvent

| Field | Type | Rules |
|-------|------|-------|
| id | uuid | PK |
| visitorId | uuid | random id from the browser's localStorage, indexed; links pre-signup steps to the guest |
| userId | uuid? | set when the request carries a session cookie, indexed; no FK (anonymous rows exist) |
| name | text | one of `EVENT_NAMES` (expo_open, intro_step, start_tap, camera_ok, camera_error, engine_ready, engine_error, engine_perf, calibrate_fail, notify_perm) |
| data | json? | flat object, ≤12 keys; numbers, strings ≤64, booleans or null (no images) |
| at | timestamptz | indexed |

Product funnel steps the other tables cannot see. Read only by the admin overview.
Deleting a user does not delete their events: clean them up by `visitorId`.

### Derived (no table)

- **UsageQuota** = `SUM(MonitoringSession.durationSec)` for the user's calendar
  month vs tier limit (`FREE`: 12h = 43,200s). Enforced at session start and
  mid-session (see transitions). Self-healing, zero drift.
  Guests get one lifetime allowance instead (`GUEST_SECONDS`, 120 h), summed
  from `User.createdAt` with no reset.
- **GlobalAggregate** = `COUNT`/`SUM` over users, sessions, monitored hours,
  alerts; computed on request with a 60s cache for the landing page.
- **ClassifierAccuracy** = `COUNT(verdict=REAL) / COUNT(verdict≠UNCONFIRMED)`
  per user, with the denominator exposed (FR-011).

## State Transitions

```text
MonitoringSession:
  (create) → ACTIVE
  ACTIVE → COMPLETED        # user ends session
  ACTIVE → QUOTA_EXHAUSTED  # monthly allowance hit mid-session

PostureAlert.verdict:
  UNCONFIRMED → REAL | FALSE   # user confirmation (PATCH only; terminal)

User.tier:
  FREE → PRO    # upgrade flow (placeholder in this feature — no payment)
```

## Validation Rules (trust boundaries)

- All writes validate at the API boundary (zod schemas mirror this model).
- `landmarks` / `landmarksSnapshot`: arrays of finite numbers only — schema and
  contract tests reject anything else (privacy invariant: no base64/blob
  fields exist to receive pixels).
- `durationSec` and `postureScore` are client-reported (the server never sees
  frames) and clamped server-side: `0 ≤ durationSec ≤ elapsed wall time + 5%`,
  `0 ≤ postureScore ≤ 100`.
- Alert writes are scoped to the caller's own sessions (FR-017 isolation).
- Quota check is server-side on every session start and end write.

## Indexes

- `MonitoringSession (userId, startedAt)` — history + quota scans
- `Alert (sessionId)`, `Alert (userId)` — session detail, posture-score aggregates
- `Alert (clientKey)` unique — idempotent outbox flushes
- `AuthSession (userId)`, `PushSubscription (userId)`
- `User (fingerprint)`: device classes on the admin dashboard
- `FunnelEvent (at)`, `(userId)`, `(visitorId)`: admin overview ranges and joins
