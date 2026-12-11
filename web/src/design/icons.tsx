import "./icons.css";

/* Icons v2: 24 grid, stroke 2, round caps, a 3.2 dot wherever something is measured.
   g = ghost (where you should be), d = static line, dots = static joints,
   m/md = the part that moves (line, joints), cls = its motion, solid = filled shapes. */
export type IconShape = { g?: string; d?: string; dots?: string; m?: string; md?: string; cls?: string; solid?: string };

const TUFTS = "M4.4 9.6 3.6 4.8l4.3 3.3 M19.6 9.6l.8-4.8-4.3 3.3";

export const ICONS = {
  watch: {
    d: TUFTS,
    m: "M3.5 13.5a4.25 4.25 0 1 0 8.5 0a4.25 4.25 0 1 0-8.5 0 M12 13.5a4.25 4.25 0 1 0 8.5 0a4.25 4.25 0 1 0-8.5 0",
    md: "M7.75 13.8h.01 M16.25 13.8h.01",
    cls: "blink",
  },
  "camera-off": { d: `${TUFTS} M3.5 13q4.25 3.5 8.5 0 M12 13q4.25 3.5 8.5 0` },
  calibrate: {
    g: "M12 1.8v2.7 M12 19.5v2.7 M1.8 12h2.7 M19.5 12h2.7",
    d: "M5.5 12a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0",
    md: "M12 12h.01",
    cls: "blink",
  },
  blink: { d: "M3 10c2.4 3.2 5.5 4.8 9 4.8s6.6-1.6 9-4.8 M6.4 14 5 16.4 M12 15v2.8 M17.6 14l1.4 2.4" },
  dashboard: {
    d: "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Z",
    m: "M7 15.5l3.2-3.7 3.3 2.2 3.5-5",
    md: "M7 15.5h.01 M10.2 11.8h.01 M13.5 14h.01 M17 9h.01",
    cls: "draw",
  },
  trend: { d: "M3 21h18", m: "M4 16l5-5 4 3 7-7", md: "M4 16h.01 M9 11h.01 M13 14h.01 M20 7h.01", cls: "draw" },
  clock: { d: "M4 13a8 8 0 1 0 16 0a8 8 0 1 0-16 0 M10 2.5h4", m: "M12 13V8.5", md: "M12 13h.01", cls: "spin" },
  history: { d: "M3.5 12a8.5 8.5 0 1 0 2.5-6 M3.5 3.5V7.5H7.5 M12 8v4.5l3 2" },
  bell: { m: "M6 17v-6a6 6 0 0 1 12 0v6 M4 17h16 M10 20.5h4", cls: "wig" },
  sound: { d: "M3.5 9.5h3l5-4.5v14l-5-4.5h-3Z", m: "M15.5 9a4.5 4.5 0 0 1 0 6 M18.5 6a8.5 8.5 0 0 1 0 12", cls: "blink" },
  rest: {
    d: "M9.75 4.75a2.25 2.25 0 1 0 4.5 0a2.25 2.25 0 1 0-4.5 0 M12 10v5 M12 15l-3 6 M12 15l3 6",
    m: "M7 7.5 12 11l5-3.5",
    md: "M12 11h.01",
    cls: "lift",
  },
  device: { d: "M6 4h12a2 2 0 0 1 2 2v10H4V6a2 2 0 0 1 2-2Z M2 20h20", m: "M10 10.5h4v3h-4Z M10.75 10.5V9.5a1.25 1.25 0 0 1 2.5 0v1" },
  camera: { d: "M5 12a7 7 0 1 0 14 0a7 7 0 1 0-14 0 M8 21.5h8", m: "M9.5 11.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0", cls: "blink" },
  stop: { d: "M8 5h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z" },
  check: { m: "M4.5 12.5 9.5 17.5 19.5 7", cls: "draw" },
  cross: { d: "M6 6l12 12 M18 6 6 18" },
  logout: { d: "M14 3.5h3a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3h-3 M10 8l-4 4 4 4 M6 12h9" },
} satisfies Record<string, IconShape>;

export type IconName = keyof typeof ICONS;

/** Draws one shape. `live` turns on its motion (blink, draw, spin…); reduced motion settles it on the last frame. */
export function Shape({ s, size = 20, live = false }: { s: IconShape; size?: number; live?: boolean }) {
  return (
    <svg
      className="ic"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {s.g && <path className="ic-ghost" d={s.g} />}
      {s.d && <path d={s.d} />}
      {s.dots && <path strokeWidth="3.2" d={s.dots} />}
      <g className={live && s.cls ? `ic-${s.cls}` : undefined}>
        {s.m && <path d={s.m} />}
        {s.md && <path strokeWidth="3.2" d={s.md} />}
      </g>
      {s.solid && <path fill="currentColor" stroke="none" d={s.solid} />}
    </svg>
  );
}

export function Icon({ name, size, live }: { name: IconName; size?: number; live?: boolean }) {
  return <Shape s={ICONS[name]} size={size} live={live} />;
}
