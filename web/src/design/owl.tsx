import "./owl.css";

/** Jughd, the owl: custom SVG identity (constitution VII: not stock art).
    Amber lives only in its open eyes: when it sleeps or hides, the light goes out. */
export type OwlMood = "watch" | "alert" | "happy" | "sleep" | "shy" | "peek";

const EYE_L = { x: 44, y: 54 };
const EYE_R = { x: 76, y: 54 };

function OpenEye({ x, y, pupil, look }: { x: number; y: number; pupil: number; look: { x: number; y: number } }) {
  const px = x + look.x * 3.2;
  const py = y + look.y * 2.6;
  return (
    <g>
      <circle cx={x} cy={y} r={14} fill="var(--owl-socket)" />
      <circle cx={x} cy={y} r={10.5} fill="var(--color-amber)" />
      <g className="owl-pupil" style={{ transform: `translate(${px - x}px, ${py - y}px)` }}>
        <circle cx={x} cy={y} r={pupil} fill="var(--owl-socket)" />
        <circle cx={x - 2.2} cy={y - 2.4} r={1.9} fill="var(--color-ink)" />
      </g>
    </g>
  );
}

export function Owl({
  size = 64,
  mood = "watch",
  look = { x: 0, y: 0 },
  label,
  className,
}: {
  size?: number;
  mood?: OwlMood;
  /** pupil direction, each axis -1..1 */
  look?: { x: number; y: number };
  /** accessible name; omit when the owl is decoration next to text */
  label?: string;
  className?: string;
}) {
  const open = mood === "watch" || mood === "alert" || mood === "peek";
  const pupil = mood === "alert" ? 3.6 : 5;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className={`owl ${className ?? ""}`}
      data-mood={mood}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <g className="owl-body">
        <path d="M30 34 L24 9 L49 22 Z M90 34 L96 9 L71 22 Z" fill="var(--owl-body)" />
        <path
          d="M60 18 C86 18 102 38 102 64 C102 92 84 110 60 110 C36 110 18 92 18 64 C18 38 34 18 60 18 Z"
          fill="var(--owl-body)"
        />
        <ellipse cx="60" cy="89" rx="22" ry="16" fill="var(--owl-belly)" />
        <path
          d="M47 83 l3 2.4 l3 -2.4 M57 83 l3 2.4 l3 -2.4 M67 83 l3 2.4 l3 -2.4 M52 92 l3 2.4 l3 -2.4 M62 92 l3 2.4 l3 -2.4"
          fill="none"
          stroke="var(--owl-bone)"
          strokeOpacity="0.45"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {mood !== "shy" && mood !== "peek" && (
          <path
            d="M21 60 C14 80 22 100 41 106 C31 92 29 76 33 61 Z M99 60 C106 80 98 100 79 106 C89 92 91 76 87 61 Z"
            fill="var(--owl-wing)"
          />
        )}

        <circle cx={EYE_L.x} cy={EYE_L.y} r="20" fill="var(--owl-face)" />
        <circle cx={EYE_R.x} cy={EYE_R.y} r="20" fill="var(--owl-face)" />

        {open && mood !== "peek" && (
          <g className="owl-eyes">
            {mood !== "alert" && (
              <>
                <circle cx={EYE_L.x} cy={EYE_L.y} r="17" fill="var(--color-amber)" opacity="0.1" />
                <circle cx={EYE_R.x} cy={EYE_R.y} r="17" fill="var(--color-amber)" opacity="0.1" />
              </>
            )}
            <OpenEye {...EYE_L} pupil={pupil} look={look} />
            <OpenEye {...EYE_R} pupil={pupil} look={look} />
          </g>
        )}
        {mood === "peek" && <OpenEye {...EYE_R} pupil={pupil} look={{ x: 0.4, y: 0.3 }} />}

        {mood === "alert" && (
          <path
            d="M27 35 L52 41 M93 35 L68 41"
            stroke="var(--owl-wing)"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
        )}
        {mood === "happy" && (
          <path
            d="M33 57 Q44 44 55 57 M65 57 Q76 44 87 57"
            fill="none"
            stroke="var(--color-amber)"
            strokeWidth="5"
            strokeLinecap="round"
          />
        )}
        {mood === "sleep" && (
          <path
            d="M33 53 Q44 61 55 53 M65 53 Q76 61 87 53"
            fill="none"
            stroke="var(--owl-bone)"
            strokeOpacity="0.7"
            strokeWidth="4"
            strokeLinecap="round"
          />
        )}

        <path d="M60 63 L55.5 70 L60 77 L64.5 70 Z" fill="var(--owl-bone)" />

        {mood === "shy" && (
          <g className="owl-wings-up">
            <ellipse cx="43" cy="57" rx="21" ry="15" transform="rotate(-14 43 57)" fill="var(--owl-wing)" />
            <ellipse cx="77" cy="57" rx="21" ry="15" transform="rotate(14 77 57)" fill="var(--owl-wing)" />
          </g>
        )}
        {mood === "peek" && (
          <g className="owl-wings-up">
            <ellipse cx="43" cy="57" rx="21" ry="15" transform="rotate(-14 43 57)" fill="var(--owl-wing)" />
            <path d="M99 60 C106 80 98 100 79 106 C89 92 91 76 87 61 Z" fill="var(--owl-wing)" />
          </g>
        )}
      </g>
    </svg>
  );
}
