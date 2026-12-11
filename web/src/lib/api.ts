// Typed API client mirroring contracts/api.md.
import type { FaceBaseline } from "../engine/face";
import type { MinuteRecord } from "../engine/minutes";

export type Tier = "FREE" | "PRO";
export type SessionStatus = "ACTIVE" | "COMPLETED" | "QUOTA_EXHAUSTED";
export type AlertCategory = "NECK" | "SHOULDER" | "SLOUCH" | "LEAN";
export type AlertVerdict = "UNCONFIRMED" | "REAL" | "FALSE";

export interface Landmark {
  x: number;
  y: number;
  z: number;
  score: number;
}

export interface User {
  id: string;
  email: string;
  username: string;
  tier: Tier;
  createdAt: string;
  /** expo guest: no credentials, a lifetime allowance; signing out would lose the account */
  guest: boolean;
  /** listed in the server's ADMIN_USERNAMES: sends diagnostics */
  admin: boolean;
}

export interface Quota {
  usedSeconds: number;
  limitSeconds: number;
  periodStart: string;
  /** null for guests: their allowance never resets */
  periodEnd: string | null;
  exhausted: boolean;
}

/** Device facts a guest signs up with (server: guestSchema, stored in User.deviceInfo). */
export interface GuestDevice {
  ua: string;
  lang: string | null;
  tz: string | null;
  platform: string | null;
  screenW: number;
  screenH: number;
  dpr: number;
  cores: number | null;
  memoryGb: number | null;
  touchPoints: number;
  gpu: string | null;
}

export interface Baseline {
  id: string;
  landmarks: Landmark[];
  torsoScale: number;
  /** face part of the calibration (spec 002 §2.4); null when no face was tracked */
  face: FaceBaseline | null;
  createdAt: string;
}

export interface Session {
  id: string;
  baselineId: string;
  startedAt: string;
  endedAt: string | null;
  durationSec: number;
  alertCount: number;
  postureScore: number;
  status: SessionStatus;
  totals?: SessionTotals | null; // list only: sums of the minute rows, null before any minute (spec 003 §4)
}

export interface SessionTotals {
  monitoredSec: number;
  neckSec: number;
  shoulderSec: number;
  slouchSec: number;
  leanSec: number;
  eyeBreaks: number;
}

export interface Alert {
  id: string;
  clientKey: string;
  category: AlertCategory;
  occurredAt: string;
  landmarksSnapshot: Landmark[];
  verdict: AlertVerdict;
  verdictAt: string | null;
}

export interface DashboardSummary {
  postureScoreTrend: { date: string; postureScore: number }[];
  alertAccuracy: { real: number; confirmed: number; rate: number | null };
  recentSessions: Session[];
}

/** Per-minute health totals (spec 002 §2.5). */
export interface HealthTotals {
  monitoredSec: number;
  goodShare: number | null;
  blinkRate: number | null;
  distanceCm: number | null;
  eyeBreaks: number;
}

export interface HealthSummary {
  /** rolling: the last 7 days vs the 7 before */
  week: { current: HealthTotals; previous: HealthTotals };
  firstSlouch: { medianMin: number | null; sessions: number; withSlouch: number };
  byHour: (HealthTotals & { hour: number })[];
  /** 0 = Sunday */
  byWeekday: (HealthTotals & { weekday: number })[];
  days: (HealthTotals & { date: string })[];
}

export interface GlobalStats {
  users: number;
  sessions: number;
  monitoredHours: number;
  alerts: number;
}

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "EMAIL_TAKEN"
  | "USERNAME_TAKEN"
  | "INVALID_CREDENTIALS"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "NO_BASELINE"
  | "QUOTA_EXHAUSTED"
  | "ALREADY_VERIFIED"
  | "RATE_LIMITED"
  | "INTERNAL";

export class ApiClientError extends Error {
  constructor(
    public status: number,
    public code: ApiErrorCode,
    message: string
  ) {
    super(message);
  }
}

export function apiPath(path: string): string {
  return `/api/v1${path}`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(apiPath(path), {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiClientError(
      res.status,
      (err?.code as ApiErrorCode) ?? "INTERNAL",
      err?.message ?? res.statusText
    );
  }
  return data as T;
}

export const api = {
  register: (body: { email: string; username: string; password: string }) =>
    request<{ user: User }>("/auth/register", { method: "POST", body: JSON.stringify(body) }),
  login: (body: { emailOrUsername: string; password: string }) =>
    request<{ user: User }>("/auth/login", { method: "POST", body: JSON.stringify(body) }),
  guest: (body: { source: string; device: GuestDevice }) =>
    request<{ user: User }>("/auth/guest", { method: "POST", body: JSON.stringify(body) }),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
  me: () => request<{ user: User; quota: Quota }>("/auth/me"),
  quota: () => request<Quota>("/quota"),
  createBaseline: (body: { landmarks: Landmark[]; torsoScale: number; face?: FaceBaseline }) =>
    request<{ baseline: Baseline }>("/baselines", { method: "POST", body: JSON.stringify(body) }),
  getCurrentBaseline: () => request<{ baseline: Baseline }>("/baselines/current"),
  createSession: (body: { baselineId: string }) =>
    request<{ session: Session }>("/sessions", { method: "POST", body: JSON.stringify(body) }),
  endSession: (id: string, body: {
    endedAt: string;
    durationSec: number;
    postureScore: number;
    alertCount: number;
  }) =>
    request<{ session: Session }>(`/sessions/${id}/end`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  addAlerts: (sessionId: string, alerts: {
    clientKey: string;
    category: AlertCategory;
    occurredAt: string;
    landmarksSnapshot: Landmark[];
  }[]) =>
    request<{ stored: number; ids: Record<string, string> }>(`/sessions/${sessionId}/alerts`, {
      method: "POST",
      body: JSON.stringify({ alerts }),
    }),
  addMinutes: (sessionId: string, minutes: MinuteRecord[]) =>
    request<{ stored: number }>(`/sessions/${sessionId}/minutes`, {
      method: "POST",
      body: JSON.stringify({ minutes }),
    }),
  setVerdict: (id: string, verdict: "REAL" | "FALSE") =>
    request<{ alert: Alert }>(`/alerts/${id}/verdict`, {
      method: "PATCH",
      body: JSON.stringify({ verdict }),
    }),
  listSessions: (cursor?: string, limit = 20) =>
    request<{ items: Session[]; nextCursor: string | null }>(
      `/sessions?limit=${limit}${cursor ? `&cursor=${cursor}` : ""}`
    ),
  alertSensitivity: () => request<{ factors: Partial<Record<AlertCategory, number>> }>("/alerts/sensitivity"),
  alertExamples: () =>
    request<{
      baselines: Record<string, Landmark[]>;
      examples: { category: AlertCategory; real: boolean; snapshot: Landmark[]; baselineId: string }[];
    }>("/alerts/examples"),
  getSession: (id: string) =>
    request<{ session: Session; alerts: Alert[] }>(`/sessions/${id}`),
  dashboardSummary: () => request<DashboardSummary>("/dashboard/summary"),
  healthSummary: () =>
    request<HealthSummary>(
      `/dashboard/health?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`
    ),
  pushSubscribe: (body: { endpoint: string; p256dh: string; auth: string }) =>
    request<void>("/push/subscribe", { method: "POST", body: JSON.stringify(body) }),
  pushUnsubscribe: (endpoint: string) =>
    request<void>("/push/subscribe", { method: "DELETE", body: JSON.stringify({ endpoint }) }),
  globalStats: () => request<GlobalStats>("/stats/global"),
  adminOverview: (days: number, source: string) =>
    request<AdminOverview>(`/admin/overview?days=${days}${source ? `&source=${encodeURIComponent(source)}` : ""}`),
};

type Count<K extends string> = { [P in K]: string } & { count: number };

/** GET /admin/overview: expo guests only; see api/src/services/admin-service.ts. */
export interface AdminOverview {
  range: { since: string | null; source: string | null };
  totals: { guests: number; registered: number };
  sources: { source: string; guests: number }[];
  visitors: { opened: number; tapped: number; introSteps: { step: number; visitors: number }[] };
  funnel: Count<"key">[];
  stuck: Count<"key">[];
  minutes: Count<"bucket">[];
  usage: {
    monitoredSec: number;
    sessions: number;
    medianMinutes: number | null;
    share: Record<"good" | "neck" | "shoulder" | "slouch" | "lean", number> | null;
  };
  alerts: { category: AlertCategory; total: number; real: number; false: number; perHour: number | null }[];
  notify: Count<"key">[];
  devices: {
    device: string;
    guests: number;
    calibrated: number;
    session: number;
    loadMs: number | null;
    gpu: number | null;
    fps: number | null;
  }[];
  daily: { day: string; scans: number; guests: number }[];
  recent: {
    id: string;
    createdAt: string;
    lastAt: string;
    source: string | null;
    device: string;
    stuck: string;
    monitoredSec: number;
    sessions: number;
    alerts: number;
    falseAlerts: number;
  }[];
}
