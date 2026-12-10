import type { GuestDevice } from "./api";

type Nav = Navigator & { deviceMemory?: number; userAgentData?: { platform?: string } };

const text = (v: string | undefined, max: number) => (v ? v.slice(0, max) : null);

/** What a guest's device is, for our dashboards and engine tuning (GPU and cores decide the
    detection speed). No identifiers, no pixels. Clamped to the server's bounds so an odd
    browser can't fail the sign-up. */
export function deviceInfo(): GuestDevice {
  const nav = navigator as Nav;
  return {
    ua: nav.userAgent.slice(0, 400),
    lang: text(nav.language, 35),
    tz: text(Intl.DateTimeFormat().resolvedOptions().timeZone, 64),
    platform: text(nav.userAgentData?.platform || nav.platform, 64),
    screenW: Math.min(20000, Math.round(screen.width)),
    screenH: Math.min(20000, Math.round(screen.height)),
    dpr: Math.min(10, Math.round((window.devicePixelRatio || 1) * 1000) / 1000),
    cores: nav.hardwareConcurrency ? Math.min(1024, nav.hardwareConcurrency) : null,
    memoryGb: nav.deviceMemory ? Math.min(1024, nav.deviceMemory) : null,
    touchPoints: Math.min(64, nav.maxTouchPoints || 0),
    gpu: gpuName(),
  };
}

function gpuName(): string | null {
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return null;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name: unknown = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return typeof name === "string" ? text(name, 200) : null;
  } catch {
    return null;
  }
}
