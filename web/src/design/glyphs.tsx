import type { AlertCategory } from "../lib/api";

/* Category silhouettes drawn as landmark geometry (joints + bones), the product's own
   visual language: a category is never named without its shape (Name-and-Shape Pair). */
const SHAPES: Record<AlertCategory, { bones: string; joints: [number, number][]; head: [number, number] }> = {
  // side view, head pushed forward of the shoulders
  NECK: { bones: "M10 22 V13 L15 9.5", joints: [[10, 22], [10, 13]], head: [17.5, 7] },
  // front view, shoulders rolled down and in
  SHOULDER: { bones: "M3.5 16 Q12 10 20.5 16 M12 12.2 V9.5", joints: [[3.5, 16], [20.5, 16]], head: [12, 6.5] },
  // side view, rounded back
  SLOUCH: { bones: "M9 22 Q17 16 12.5 10", joints: [[9, 22], [12.5, 10]], head: [14.5, 6.8] },
  // front view, trunk tipped to one side with the shoulder line rolled with it
  LEAN: { bones: "M11 22 L14.5 12 M9.3 10.2 L19.7 13.8", joints: [[11, 22], [9.3, 10.2], [19.7, 13.8]], head: [16.3, 6.8] },
};

export function CategoryGlyph({ category, size = 20 }: { category: AlertCategory; size?: number }) {
  const s = SHAPES[category];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden style={{ flex: "none" }}>
      <path d={s.bones} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      {s.joints.map(([x, y]) => (
        <circle key={`${x},${y}`} cx={x} cy={y} r="1.6" fill="currentColor" />
      ))}
      <circle cx={s.head[0]} cy={s.head[1]} r="2.7" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}
