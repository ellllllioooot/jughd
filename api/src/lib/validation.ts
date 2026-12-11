import { z } from "zod";

// Trust boundary: landmarks are arrays of finite numbers only (privacy invariant —
// there is no shape here that could receive pixels).
// strict: unknown keys (e.g. base64/blob fields) are rejected, not stripped —
// privacy invariant (constitution I): numbers only across the trust boundary
export const landmarkSchema = z
  .object({
    x: z.number().finite(),
    y: z.number().finite(),
    z: z.number().finite(),
    score: z.number().finite().min(0).max(1),
  })
  .strict();

export const landmarksSchema = z.array(landmarkSchema).length(33);

export const registerSchema = z.object({
  email: z.string().email().max(254).transform((s) => s.toLowerCase()),
  username: z
    .string()
    .min(3)
    .max(32)
    .regex(/^[a-z0-9_]+$/),
  password: z.string().min(8).max(128),
});

// expo guest sign-up: device facts only, bounded (they land in User.deviceInfo)
const shortText = (max: number) => z.string().max(max).nullable();
export const guestSchema = z
  .object({
    source: z.string().regex(/^[a-z0-9-]{1,32}$/).default("expo"),
    device: z
      .object({
        ua: z.string().max(400),
        lang: shortText(35),
        tz: shortText(64),
        platform: shortText(64),
        screenW: z.number().int().min(0).max(20000),
        screenH: z.number().int().min(0).max(20000),
        dpr: z.number().finite().min(0).max(10),
        cores: z.number().int().min(0).max(1024).nullable(),
        memoryGb: z.number().finite().min(0).max(1024).nullable(),
        touchPoints: z.number().int().min(0).max(64),
        gpu: shortText(200),
      })
      .strict(),
  })
  .strict();

export const loginSchema = z.object({
  emailOrUsername: z.string().min(3).max(254).transform((s) => s.toLowerCase()),
  password: z.string().min(1).max(128),
});

export const baselineSchema = z.object({
  landmarks: landmarksSchema,
  torsoScale: z.number().finite().positive(),
  // spec 002 §2.4: face part of the calibration, absent when no face was tracked
  face: z
    .object({
      pitch: z.number().finite().min(-90).max(90),
      distanceCm: z.number().finite().positive().max(500),
    })
    .strict()
    .optional(),
});

export const endSessionSchema = z.object({
  endedAt: z.string().datetime(),
  durationSec: z.number().int().min(0),
  // bounds are enforced by server-side clamping (contracts/api.md), not rejection
  postureScore: z.number().finite(),
  alertCount: z.number().int().min(0),
});

export const alertInputSchema = z.object({
  clientKey: z.string().uuid(),
  category: z.enum(["NECK", "SHOULDER", "SLOUCH", "LEAN"]),
  occurredAt: z.string().datetime(),
  landmarksSnapshot: landmarksSchema,
});

export const alertsBatchSchema = z.object({
  alerts: z.array(alertInputSchema).min(1).max(200),
});

const sec = z.number().int().min(0).max(60);

// spec 002 §2.1: one monitored minute, numbers only (constitution I)
export const minuteInputSchema = z
  .object({
    minute: z.number().int().min(0).max(24 * 60),
    startedAt: z.string().datetime(),
    monitoredSec: sec,
    goodSec: sec,
    neckSec: sec,
    shoulderSec: sec,
    slouchSec: sec,
    leanSec: sec.default(0), // clients queued before LEAN existed send no leanSec
    faceSec: sec,
    blinks: z.number().int().min(0).max(200).nullable(),
    incompleteBlinks: z.number().int().min(0).max(200).nullable(),
    medianDistanceCm: z.number().finite().positive().max(500).nullable(),
    medianPitch: z.number().finite().min(-90).max(90).nullable(),
    eyeBreaks: z.number().int().min(0).max(10),
    yawns: z.number().int().min(0).max(60),
    eyeClosures: z.number().int().min(0).max(60),
  })
  .strict()
  .refine(
    (m) =>
      m.goodSec <= m.monitoredSec &&
      Math.max(m.neckSec, m.shoulderSec, m.slouchSec, m.leanSec) <= m.monitoredSec &&
      (m.blinks === null
        ? m.incompleteBlinks === null
        : m.incompleteBlinks !== null && m.incompleteBlinks <= m.blinks),
    { message: "inconsistent minute" }
  );

// IANA zone of the viewer, for hour/weekday/day buckets on the dashboard
export const timeZoneSchema = z
  .string()
  .max(64)
  .refine((tz) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "unknown time zone");

export const minutesBatchSchema = z.object({
  minutes: z.array(minuteInputSchema).min(1).max(200),
});

// admin diagnostics: flat rows of numbers and short strings only (constitution I)
export const diagSchema = z.object({
  run: z.string().uuid(),
  rows: z
    .array(
      z.record(
        z.string().max(40),
        z.union([z.number().finite(), z.string().max(400), z.boolean(), z.null()])
      )
    )
    .min(1)
    .max(100),
});

export const verdictSchema = z.object({
  verdict: z.enum(["REAL", "FALSE"]),
});

export const pushSubscribeSchema = z.object({
  endpoint: z.string().url().max(2048),
  p256dh: z.string().min(1).max(512),
  auth: z.string().min(1).max(512),
});

export const pushUnsubscribeSchema = z.object({
  endpoint: z.string().url().max(2048),
});

export const listSessionsSchema = z.object({
  // opaque base64url cursor (startedAt|id tuple) — decoded in session-query
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// product funnel steps (admin dashboard): a fixed list, so the table can't fill with free text
export const EVENT_NAMES = [
  "expo_open", // the expo page opened (QR scan)
  "intro_step", // a popup step was shown: {step}
  "start_tap", // tapped start on the expo page
  "camera_ok",
  "camera_error", // {error}: the DOMException name
  "engine_ready", // the pose model loaded: {model, poseDelegate, faceDelegate, loadMs, camW, camH}
  "engine_error", // {error, task, stage, ms}: load failed or timed out at that stage
  "engine_stage", // {task, stage, ms}: a load step began (wasm, model, gpu, cpu), so a closed tab shows where it stopped
  "js_error", // {msg, src}: an uncaught error or rejection on any page
  "engine_perf", // device speed over the first 30 s: {fps, tickP95, poseMs, faceMs, personFrac}
  "calibrate_fail",
  "notify_perm", // {perm}: the notification prompt's answer
] as const;

export const eventSchema = z
  .object({
    visitorId: z.string().uuid(),
    name: z.enum(EVENT_NAMES),
    data: z
      .record(z.string().max(32), z.union([z.number().finite(), z.string().max(64), z.boolean(), z.null()]))
      .refine((d) => Object.keys(d).length <= 12, "too many fields")
      .optional(),
  })
  .strict();

export const adminOverviewQuery = z.object({
  days: z.coerce.number().int().min(0).max(3650).default(0), // 0 = everything
  source: z.string().regex(/^[a-z0-9-]{1,32}$/).optional(),
});
