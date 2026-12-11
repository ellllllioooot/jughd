import type { AlertCategory } from "../lib/api";
import { Shape, type IconShape } from "./icons";

/* Category silhouettes drawn as landmark geometry (joints + bones), the product's own
   visual language: a category is never named without its shape (Name-and-Shape Pair).
   The ghost line is where you sat when calibrated; the bright one is where you are now. */
const HEAD = (x: number, y: number) => `M${x - 2.75} ${y}a2.75 2.75 0 1 0 5.5 0a2.75 2.75 0 1 0-5.5 0`;

const SHAPES: Record<AlertCategory, IconShape> = {
  // side view, head pushed forward of the shoulders
  NECK: { g: `M10 21V12 ${HEAD(10, 7.5)}`, d: "M10 21V13", dots: "M10 21h.01 M10 13h.01", m: `M10 13l4.5-3.5 ${HEAD(16.5, 7)}`, cls: "drift" },
  // front view, shoulders rolled down and in
  SHOULDER: { g: "M3.5 14h17", d: `M12 13V10 ${HEAD(12, 6.5)}`, m: "M3.5 17Q12 10 20.5 17", md: "M3.5 17h.01 M20.5 17h.01", cls: "grow" },
  // side view, rounded back
  SLOUCH: { g: `M10 21V11 ${HEAD(10, 7)}`, dots: "M9 21h.01", m: `M9 21Q17 16 12.5 10 ${HEAD(14.5, 6.8)}`, md: "M12.5 10h.01", cls: "drift" },
  // front view, trunk tipped to one side with the shoulder line rolled with it
  LEAN: { g: "M12 21V11 M6.5 11.5h11", dots: "M12 21h.01", m: `M12 21V11 M6.5 11.5h11 ${HEAD(12, 6.6)}`, md: "M6.5 11.5h.01 M17.5 11.5h.01", cls: "tilt" },
};

export function CategoryGlyph({ category, size = 20, live = false }: { category: AlertCategory; size?: number; live?: boolean }) {
  return <Shape s={SHAPES[category]} size={size} live={live} />;
}
