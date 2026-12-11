import type { ReactNode } from "react";
import { Owl, type OwlMood } from "./owl";
import "./guide.css";
import "./icons.css";

/** The owl talking: one speech bubble that walks the user through each step.
    `say` keys the bubble so a new line rises in instead of swapping silently. */
export function OwlGuide({
  mood,
  say,
  children,
  actions,
  size = 64,
  role,
  className,
}: {
  mood: OwlMood;
  say: string;
  children: ReactNode;
  actions?: ReactNode;
  size?: number;
  /** "alert" for errors so screen readers interrupt; polite status otherwise */
  role?: "alert" | "status";
  className?: string;
}) {
  return (
    <section className={`guide ${className ?? ""}`} aria-label="جغد">
      <Owl size={size} mood={mood} />
      <div className="guide-bubble">
        {/* the live region stays mounted; only its content is re-keyed */}
        <div role={role ?? "status"}>
          <div key={say} className="guide-text">
            {children}
          </div>
        </div>
        {actions && <div className="guide-actions">{actions}</div>}
      </div>
    </section>
  );
}
