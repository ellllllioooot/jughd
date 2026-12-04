import type { AlertCategory, ApiErrorCode } from "./api";

/** Alert categories → Persian copy (SC-003: every alert names its reason). */
export const CATEGORY_FA: Record<AlertCategory, string> = {
  NECK: "گردن",
  SHOULDER: "شانه‌ها",
  SLOUCH: "نشستن قوزکرده",
};

/** The owl's casual cue for each alert: what it saw and what to do (shown in-app and in notifications). */
export const ALERT_CUE_FA: Record<AlertCategory, string> = {
  NECK: "سرت رفته جلو. چونه رو یه کم بده تو و سرتو بکش عقب.",
  SHOULDER: "شونه‌هات گرد یا کج شدن. بازشون کن و آروم بده عقب.",
  SLOUCH: "داری قوز می‌کنی. کمرتو صاف کن و به پشتی تکیه بده.",
};

/** Error codes → Persian copy (contracts/api.md: web client renders Persian). */
export const ERROR_MESSAGES: Record<ApiErrorCode, string> = {
  VALIDATION_ERROR: "یه چیزی توی اطلاعاتی که فرستادی درست نیست.",
  EMAIL_TAKEN: "این ایمیل قبلاً ثبت شده. اگه مال خودته، وارد شو.",
  USERNAME_TAKEN: "این نام کاربری رو یکی دیگه برداشته. یه اسم دیگه امتحان کن.",
  INVALID_CREDENTIALS: "ایمیل، نام کاربری یا رمز درست نیست.",
  UNAUTHORIZED: "اول باید وارد حسابت بشی.",
  NOT_FOUND: "اینو پیدا نکردم.",
  NO_BASELINE: "هنوز حالت اولیه‌تو ثبت نکردی.",
  QUOTA_EXHAUSTED: "سهمیه‌ی این ماهت تموم شده.",
  ALREADY_VERIFIED: "به این هشدار قبلاً جواب دادی.",
  RATE_LIMITED: "زیادی تلاش کردی. یه کم صبر کن و دوباره امتحان کن.",
  INTERNAL: "یه چیزی درست کار نکرد. اینترنتتو چک کن و دوباره امتحان کن.",
};

export function errorMessage(code: string | undefined): string {
  return ERROR_MESSAGES[code as ApiErrorCode] ?? ERROR_MESSAGES.INTERNAL;
}
