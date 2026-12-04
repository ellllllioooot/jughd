import { prisma } from "../lib/prisma";
import { publicSession } from "./session-service";

export async function dashboardSummary(userId: string) {
  const since = new Date(Date.now() - 90 * 24 * 3600 * 1000); // ~3 months (SC-006)
  const [sessions, real, confirmed, recent] = await Promise.all([
    prisma.monitoringSession.findMany({
      where: { userId, startedAt: { gte: since } },
      orderBy: { startedAt: "asc" },
      select: { startedAt: true, postureScore: true },
    }),
    prisma.postureAlert.count({ where: { userId, verdict: "REAL" } }),
    prisma.postureAlert.count({ where: { userId, verdict: { in: ["REAL", "FALSE"] } } }),
    prisma.monitoringSession.findMany({
      where: { userId },
      orderBy: { startedAt: "desc" },
      take: 5,
    }),
  ]);

  const byDay = new Map<string, { sum: number; n: number }>();
  for (const s of sessions) {
    const date = s.startedAt.toISOString().slice(0, 10);
    const bucket = byDay.get(date) ?? { sum: 0, n: 0 };
    bucket.sum += s.postureScore;
    bucket.n += 1;
    byDay.set(date, bucket);
  }
  const postureScoreTrend = [...byDay.entries()].map(([date, b]) => ({
    date,
    postureScore: b.sum / b.n,
  }));

  return {
    postureScoreTrend,
    alertAccuracy: {
      real,
      confirmed,
      rate: confirmed > 0 ? real / confirmed : null,
    },
    recentSessions: recent.map(publicSession),
  };
}

const DAY_MS = 86_400_000;
const SLOUCH_SEC = 30; // a minute with ≥ 30 s off posture is the first slouch

interface Totals {
  monitoredSec: number;
  goodShare: number | null;
  /** per minute of face time, only minutes where blinks could be seen */
  blinkRate: number | null;
  distanceCm: number | null;
  eyeBreaks: number;
}

class Acc {
  monitored = 0;
  good = 0;
  blinkFace = 0;
  blinks = 0;
  distSum = 0;
  distW = 0;
  breaks = 0;

  add(r: MinuteRow) {
    this.monitored += r.monitoredSec;
    this.good += r.goodSec;
    if (r.blinks !== null) {
      this.blinks += r.blinks;
      this.blinkFace += r.faceSec;
    }
    if (r.medianDistanceCm !== null) {
      this.distSum += r.medianDistanceCm * r.faceSec;
      this.distW += r.faceSec;
    }
    this.breaks += r.eyeBreaks;
  }

  totals(): Totals {
    return {
      monitoredSec: this.monitored,
      goodShare: this.monitored > 0 ? this.good / this.monitored : null,
      blinkRate: this.blinkFace >= 60 ? (this.blinks * 60) / this.blinkFace : null,
      distanceCm: this.distW > 0 ? this.distSum / this.distW : null,
      eyeBreaks: this.breaks,
    };
  }
}

interface MinuteRow {
  sessionId: string;
  minute: number;
  startedAt: Date;
  monitoredSec: number;
  goodSec: number;
  faceSec: number;
  blinks: number | null;
  medianDistanceCm: number | null;
  eyeBreaks: number;
}

const WEEKDAY: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** date, hour and weekday in the viewer's zone; cached per 15 minutes (every UTC offset is a multiple) */
function localClock(timeZone: string) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  });
  const cache = new Map<number, { date: string; hour: number; weekday: number }>();
  return (d: Date) => {
    const key = Math.floor(d.getTime() / 900_000);
    let v = cache.get(key);
    if (!v) {
      const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
      v = { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), weekday: WEEKDAY[p.weekday] };
      cache.set(key, v);
    }
    return v;
  };
}

/** Per-minute health dashboard (spec 002 §2.5): last 28 days, bucketed in the viewer's zone. */
export async function healthSummary(userId: string, timeZone: string, now = new Date()) {
  const rows: MinuteRow[] = await prisma.sessionMinute.findMany({
    where: { userId, startedAt: { gte: new Date(now.getTime() - 28 * DAY_MS) } },
    select: {
      sessionId: true,
      minute: true,
      startedAt: true,
      monitoredSec: true,
      goodSec: true,
      faceSec: true,
      blinks: true,
      medianDistanceCm: true,
      eyeBreaks: true,
    },
    orderBy: [{ sessionId: "asc" }, { minute: "asc" }],
  });
  const clock = localClock(timeZone);
  const hours = Array.from({ length: 24 }, () => new Acc());
  const weekdays = Array.from({ length: 7 }, () => new Acc());
  const days = new Map<string, Acc>();
  const [current, previous] = [new Acc(), new Acc()];
  const firstSlouch = new Map<string, number | null>(); // session → minute index, null = none yet

  for (const r of rows) {
    const { date, hour, weekday } = clock(r.startedAt);
    hours[hour].add(r);
    weekdays[weekday].add(r);
    if (!days.has(date)) days.set(date, new Acc());
    days.get(date)!.add(r);
    const age = now.getTime() - r.startedAt.getTime();
    if (age < 7 * DAY_MS) current.add(r);
    else if (age < 14 * DAY_MS) previous.add(r);
    if (r.monitoredSec > 0 && !firstSlouch.has(r.sessionId)) firstSlouch.set(r.sessionId, null);
    if (firstSlouch.get(r.sessionId) === null && r.monitoredSec - r.goodSec >= SLOUCH_SEC) {
      firstSlouch.set(r.sessionId, r.minute); // rows are in minute order per session
    }
  }

  const slouched = [...firstSlouch.values()].filter((m): m is number => m !== null).sort((a, b) => a - b);
  const mid = slouched.length >> 1;
  const bucket = <K extends string>(key: K, accs: Acc[]) =>
    accs.flatMap((a, i) => (a.monitored > 0 ? [{ [key]: i, ...a.totals() } as Record<K, number> & Totals] : []));
  return {
    week: { current: current.totals(), previous: previous.totals() },
    firstSlouch: {
      medianMin: slouched.length === 0 ? null : slouched.length % 2 ? slouched[mid] : (slouched[mid - 1] + slouched[mid]) / 2,
      sessions: firstSlouch.size,
      withSlouch: slouched.length,
    },
    byHour: bucket("hour", hours),
    byWeekday: bucket("weekday", weekdays),
    days: [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, a]) => ({ date, ...a.totals() })),
  };
}

let globalCache: { at: number; data: GlobalStats } | null = null;

/** test hook — the 60s cache is module state (T047) */
export function resetGlobalStatsCache() {
  globalCache = null;
}

export interface GlobalStats {
  users: number;
  sessions: number;
  monitoredHours: number;
  alerts: number;
}

/** Anonymized totals for the landing page, 60s in-memory cache. */
export async function globalStats(): Promise<GlobalStats> {
  if (globalCache && Date.now() - globalCache.at < 60_000) return globalCache.data;
  const [users, sessions, alerts, sums] = await Promise.all([
    prisma.user.count(),
    prisma.monitoringSession.count(),
    prisma.postureAlert.count(),
    prisma.monitoringSession.aggregate({ _sum: { durationSec: true } }),
  ]);
  const data = {
    users,
    sessions,
    monitoredHours: (sums._sum.durationSec ?? 0) / 3600,
    alerts,
  };
  globalCache = { at: Date.now(), data };
  return data;
}
