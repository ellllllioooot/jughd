import type { AlertCategory, ApiErrorCode } from "./api";

/** Alert categories → Persian copy (SC-003: every alert names its reason). */
export const CATEGORY_FA: Record<AlertCategory, string> = {
  NECK: "گردن",
  SHOULDER: "شانه‌ها",
  SLOUCH: "قوز و لم دادن",
  LEAN: "کج نشستن",
};

/** What the owl saw, said as a nudge (the alert chip). */
export const ALERT_NAME_FA: Record<AlertCategory, string> = {
  NECK: "گردنت خم شده!",
  SHOULDER: "شونه‌هات گرد شده!",
  SLOUCH: "قوز کردی!",
  LEAN: "کج شدی!",
};

/** What to do about it. */
export const ALERT_FIX_FA: Record<AlertCategory, string> = {
  NECK: "سرتو صاف کن و بکش عقب، درست بالای شونه‌هات",
  SHOULDER: "شونه‌هاتو باز کن و آروم بده عقب",
  SLOUCH: "باسنتو بده عقب، تا ته صندلی، و به پشتی تکیه بده",
  LEAN: "وزنتو بنداز وسط صندلی و صاف بشین",
};

/** The owl's casual cue for each alert: what it saw and what to do (shown in-app and in notifications). */
export const ALERT_CUE_FA = Object.fromEntries(
  (Object.keys(ALERT_NAME_FA) as AlertCategory[]).map((c) => [c, `${ALERT_NAME_FA[c]} ${ALERT_FIX_FA[c]}`]),
) as Record<AlertCategory, string>;

/** Error codes → Persian copy (contracts/api.md: web client renders Persian). */
export const ERROR_MESSAGES: Record<ApiErrorCode, string> = {
  VALIDATION_ERROR: "یه چیزی توی اطلاعاتی که فرستادی درست نیست",
  EMAIL_TAKEN: "این ایمیل قبلاً ثبت شده. اگه مال خودته، وارد شو",
  USERNAME_TAKEN: "این نام کاربری رو یکی دیگه برداشته. یه اسم دیگه امتحان کن",
  INVALID_CREDENTIALS: "ایمیل، نام کاربری یا رمز درست نیست",
  UNAUTHORIZED: "اول باید وارد حسابت بشی",
  FORBIDDEN: "این بخش فقط برای ادمین‌هاست",
  NOT_FOUND: "اینو پیدا نکردم",
  NO_BASELINE: "هنوز حالت اولیه‌تو ثبت نکردی",
  QUOTA_EXHAUSTED: "سهمیه‌ی این ماهت تموم شده",
  ALREADY_VERIFIED: "به این هشدار قبلاً جواب دادی",
  RATE_LIMITED: "زیادی تلاش کردی. یه کم صبر کن و دوباره امتحان کن",
  INTERNAL: "یه چیزی درست کار نکرد. اینترنتتو چک کن و دوباره امتحان کن",
};

export function errorMessage(code: string | undefined): string {
  return ERROR_MESSAGES[code as ApiErrorCode] ?? ERROR_MESSAGES.INTERNAL;
}
