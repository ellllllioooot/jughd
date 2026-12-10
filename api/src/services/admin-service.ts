import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";

// Admin dashboard: how expo guests move from the QR scan to real use, where they stop, and how
// the engine behaves on their devices. Guest counts are small (one booth), so per-guest rows
// come back once and the grouping happens here.

const TZ = "Asia/Tehran";
const day = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }); // YYYY-MM-DD

interface Device {
  ua?: string;
  platform?: string;
  screenW?: number;
  screenH?: number;
  touchPoints?: number;
  gpu?: string;
}

interface GuestRow {
  id: string;
  createdAt: Date;
  source: string | null;
  deviceInfo: Device | null;
  baselines: number;
  sessions: number;
  laterDays: number;
  monitoredSec: number;
  alerts: number;
  falseAlerts: number;
  cameraOk: boolean | null;
  cameraError: string | null;
  engineReady: boolean | null;
  engineError: boolean | null;
  calibrateFails: number;
  notifyPerm: string | null;
  lastAt: Date;
}

export function deviceOf(d: Device | null) {
  const ua = d?.ua ?? "";
  const touch = (d?.touchPoints ?? 0) > 0;
  const os = /iPhone|iPad|iPod/.test(ua) || (d?.platform === "MacIntel" && touch)
    ? "iOS"
    : /Android/.test(ua) ? "Android"
    : /Windows/.test(ua) ? "Windows"
    : /Macintosh|Mac OS X/.test(ua) ? "macOS"
    : /Linux|X11|CrOS/.test(ua) ? "Linux"
    : "other";
  const browser = /SamsungBrowser/.test(ua) ? "Samsung"
    : /Edg(A|iOS)?\//.test(ua) ? "Edge"
    : /Firefox|FxiOS/.test(ua) ? "Firefox"
    : /OPR\//.test(ua) ? "Opera"
    : /CriOS|Chrome\//.test(ua) ? "Chrome"
    : /Safari\//.test(ua) ? "Safari"
    : "other";
  const short = Math.min(d?.screenW ?? 0, d?.screenH ?? 0);
  const kind = touch && short > 0 && short < 600 ? "phone" : touch && (os === "iOS" || os === "Android") ? "tablet" : "desktop";
  return { os, browser, kind };
}

// each step counts guests who got at least that far; a later table row proves the earlier steps
// even when the browser's event never arrived
const FUNNEL: [string, (r: GuestRow) => boolean][] = [
  ["started", () => true],
  ["camera", (r) => !!r.cameraOk || !!r.engineReady || r.baselines > 0 || r.sessions > 0],
  ["engine", (r) => !!r.engineReady || r.baselines > 0 || r.sessions > 0],
  ["calibrated", (r) => r.baselines > 0 || r.sessions > 0],
  ["session", (r) => r.sessions > 0],
  ["monitored5", (r) => r.monitoredSec >= 300],
  ["returned", (r) => r.laterDays > 0],
];

/** Where a guest stopped: the first thing they did not get past. */
export function stuckAt(r: GuestRow): string {
  if (r.laterDays > 0) return "returned";
  if (r.monitoredSec >= 300) return "used";
  if (r.sessions > 0) return "short_session";
  if (r.baselines > 0) return "no_session";
  if (r.engineReady) return r.calibrateFails > 0 ? "calibration_failed" : "no_calibration";
  if (r.cameraOk) return r.engineError ? "model_failed" : "model_not_loaded";
  if (r.cameraError) return `camera_${r.cameraError}`;
  return "no_camera";
}

const MINUTE_BUCKETS: [string, number][] = [
  ["<1", 60],
  ["1-5", 300],
  ["5-15", 900],
  ["15-30", 1800],
  ["30-60", 3600],
  ["60+", Infinity],
];

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function countBy<T>(xs: T[], key: (x: T) => string) {
  const out = new Map<string, number>();
  for (const x of xs) out.set(key(x), (out.get(key(x)) ?? 0) + 1);
  return [...out].map(([k, count]) => ({ key: k, count })).sort((a, b) => b.count - a.count);
}

export async function adminOverview(days: number, source: string | null) {
  const since = days > 0 ? new Date(Date.now() - days * 86_400_000) : new Date(0);
  const guests = Prisma.sql`u.guest AND u."createdAt" >= ${since} AND (${source}::text IS NULL OR u.source = ${source})`;
  const visitorEvents = Prisma.sql`e.at >= ${since} AND (${source}::text IS NULL OR e.data->>'src' = ${source})`;

  const rows = await prisma.$queryRaw<GuestRow[]>`
    SELECT u.id, u."createdAt", u.source, u."deviceInfo",
      (SELECT count(*)::int FROM "Baseline" b WHERE b."userId" = u.id) AS baselines,
      s.sessions, s."laterDays", m."monitoredSec", a.alerts, a."falseAlerts",
      e."cameraOk", e."cameraError", e."engineReady", e."engineError", e."calibrateFails", e."notifyPerm",
      GREATEST(u."createdAt", s."lastSession", m."lastMinute", e."lastEvent") AS "lastAt"
    FROM "User" u
    LEFT JOIN LATERAL (
      SELECT count(*)::int AS sessions,
        count(DISTINCT ("startedAt" AT TIME ZONE ${TZ})::date)
          FILTER (WHERE ("startedAt" AT TIME ZONE ${TZ})::date > (u."createdAt" AT TIME ZONE ${TZ})::date)::int AS "laterDays",
        max(COALESCE("endedAt", "startedAt")) AS "lastSession"
      FROM "MonitoringSession" WHERE "userId" = u.id) s ON true
    LEFT JOIN LATERAL (
      SELECT COALESCE(sum("monitoredSec"), 0)::int AS "monitoredSec", max("startedAt") AS "lastMinute"
      FROM "SessionMinute" WHERE "userId" = u.id) m ON true
    LEFT JOIN LATERAL (
      SELECT count(*)::int AS alerts, count(*) FILTER (WHERE verdict = 'FALSE')::int AS "falseAlerts"
      FROM "PostureAlert" WHERE "userId" = u.id) a ON true
    LEFT JOIN LATERAL (
      SELECT bool_or(name = 'camera_ok') AS "cameraOk",
        max(data->>'error') FILTER (WHERE name = 'camera_error') AS "cameraError",
        bool_or(name = 'engine_ready') AS "engineReady",
        bool_or(name = 'engine_error') AS "engineError",
        count(*) FILTER (WHERE name = 'calibrate_fail')::int AS "calibrateFails",
        max(data->>'perm') FILTER (WHERE name = 'notify_perm') AS "notifyPerm",
        max(at) AS "lastEvent"
      FROM "FunnelEvent" WHERE "userId" = u.id) e ON true
    WHERE ${guests}
    ORDER BY u."createdAt" DESC`;

  const [visitors, intro, scansByDay, alerts, time, engine, sources, totals] = await Promise.all([
    prisma.$queryRaw<{ opened: number; tapped: number }[]>`
      SELECT count(DISTINCT "visitorId") FILTER (WHERE name = 'expo_open')::int AS opened,
        count(DISTINCT "visitorId") FILTER (WHERE name = 'start_tap')::int AS tapped
      FROM "FunnelEvent" e WHERE ${visitorEvents}`,
    prisma.$queryRaw<{ step: number; visitors: number }[]>`
      SELECT (e.data->>'step')::int AS step, count(DISTINCT "visitorId")::int AS visitors
      FROM "FunnelEvent" e WHERE e.name = 'intro_step' AND ${visitorEvents} GROUP BY 1 ORDER BY 1`,
    prisma.$queryRaw<{ day: string; scans: number }[]>`
      SELECT (e.at AT TIME ZONE ${TZ})::date::text AS day, count(DISTINCT "visitorId")::int AS scans
      FROM "FunnelEvent" e WHERE e.name = 'expo_open' AND ${visitorEvents} GROUP BY 1`,
    prisma.$queryRaw<{ category: string; total: number; real: number; false: number }[]>`
      SELECT a.category::text AS category, count(*)::int AS total,
        count(*) FILTER (WHERE a.verdict = 'REAL')::int AS real,
        count(*) FILTER (WHERE a.verdict = 'FALSE')::int AS false
      FROM "PostureAlert" a JOIN "User" u ON u.id = a."userId" WHERE ${guests} GROUP BY 1 ORDER BY 1`,
    prisma.$queryRaw<Record<"monitored" | "good" | "neck" | "shoulder" | "slouch" | "lean", number>[]>`
      SELECT COALESCE(sum(m."monitoredSec"), 0)::int AS monitored, COALESCE(sum(m."goodSec"), 0)::int AS good,
        COALESCE(sum(m."neckSec"), 0)::int AS neck, COALESCE(sum(m."shoulderSec"), 0)::int AS shoulder,
        COALESCE(sum(m."slouchSec"), 0)::int AS slouch, COALESCE(sum(m."leanSec"), 0)::int AS lean
      FROM "SessionMinute" m JOIN "User" u ON u.id = m."userId" WHERE ${guests}`,
    prisma.$queryRaw<{ userId: string; name: string; data: Record<string, unknown> | null }[]>`
      SELECT e."userId", e.name, e.data FROM "FunnelEvent" e JOIN "User" u ON u.id = e."userId"
      WHERE e.name IN ('engine_ready', 'engine_perf') AND ${guests}`,
    // a booth whose visitors scanned but never started still shows up, with 0 guests
    prisma.$queryRaw<{ source: string | null; guests: number }[]>`
      SELECT s AS source, sum(g)::int AS guests FROM (
        SELECT source AS s, 1 AS g FROM "User" WHERE guest
        UNION ALL SELECT DISTINCT data->>'src', 0 FROM "FunnelEvent" WHERE name = 'expo_open'
      ) x GROUP BY 1 ORDER BY 2 DESC, 1`,
    prisma.$queryRaw<{ guests: number; registered: number }[]>`
      SELECT count(*) FILTER (WHERE guest)::int AS guests, count(*) FILTER (WHERE NOT guest)::int AS registered FROM "User"`,
  ]);

  const device = new Map(rows.map((r) => [r.id, deviceOf(r.deviceInfo)]));
  const label = (id: string) => {
    const d = device.get(id)!;
    return `${d.kind} · ${d.os} · ${d.browser}`;
  };
  const num = (v: unknown) => (typeof v === "number" ? v : null);

  const devices = countBy(rows, (r) => label(r.id)).map(({ key, count }) => {
    const ids = new Set(rows.filter((r) => label(r.id) === key).map((r) => r.id));
    const ev = engine.filter((e) => ids.has(e.userId));
    const ready = ev.filter((e) => e.name === "engine_ready");
    const pick = (list: typeof ev, f: string) => list.map((e) => num(e.data?.[f])).filter((v): v is number => v !== null);
    return {
      device: key,
      guests: count,
      calibrated: rows.filter((r) => ids.has(r.id) && (r.baselines > 0 || r.sessions > 0)).length,
      session: rows.filter((r) => ids.has(r.id) && r.sessions > 0).length,
      loadMs: median(pick(ready, "loadMs")),
      gpu: ready.length ? ready.filter((e) => e.data?.poseDelegate === "GPU").length / ready.length : null,
      fps: median(pick(ev.filter((e) => e.name === "engine_perf"), "fps")),
    };
  });

  const daily = new Map<string, { day: string; scans: number; guests: number }>();
  for (const { day: d, scans } of scansByDay) daily.set(d, { day: d, scans, guests: 0 });
  for (const r of rows) {
    const d = day.format(r.createdAt);
    const entry = daily.get(d) ?? { day: d, scans: 0, guests: 0 };
    entry.guests += 1;
    daily.set(d, entry);
  }

  const used = rows.filter((r) => r.sessions > 0);
  const t = time[0];
  const hours = t.monitored / 3600;

  return {
    range: { since: days > 0 ? since.toISOString() : null, source },
    totals: totals[0],
    sources: sources.map((s) => ({ source: s.source ?? "", guests: s.guests })),
    visitors: { ...visitors[0], introSteps: intro },
    funnel: FUNNEL.map(([key, reached]) => ({ key, count: rows.filter(reached).length })),
    stuck: countBy(rows, stuckAt),
    minutes: MINUTE_BUCKETS.map(([bucket, max], i) => ({
      bucket,
      count: used.filter((r) => r.monitoredSec < max && r.monitoredSec >= (MINUTE_BUCKETS[i - 1]?.[1] ?? 0)).length,
    })),
    usage: {
      monitoredSec: t.monitored,
      sessions: rows.reduce((n, r) => n + r.sessions, 0),
      medianMinutes: median(used.map((r) => r.monitoredSec / 60)),
      // a category counts while alerted and they can overlap, so shares need not sum to 1
      share: t.monitored
        ? Object.fromEntries((["good", "neck", "shoulder", "slouch", "lean"] as const).map((k) => [k, t[k] / t.monitored]))
        : null,
    },
    alerts: alerts.map((a) => ({ ...a, perHour: hours > 0 ? a.total / hours : null })),
    notify: countBy(rows.filter((r) => r.notifyPerm), (r) => r.notifyPerm!),
    devices,
    daily: [...daily.values()].sort((a, b) => a.day.localeCompare(b.day)),
    recent: rows.slice(0, 100).map((r) => ({
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      lastAt: r.lastAt.toISOString(),
      source: r.source,
      device: label(r.id),
      stuck: stuckAt(r),
      monitoredSec: r.monitoredSec,
      sessions: r.sessions,
      alerts: r.alerts,
      falseAlerts: r.falseAlerts,
    })),
  };
}
