import { prisma } from "../lib/prisma";
import { ApiError } from "../lib/errors";

export async function createBaseline(
  userId: string,
  input: { landmarks: unknown; torsoScale: number; face?: { pitch: number; distanceCm: number } }
) {
  return prisma.baseline.create({
    data: {
      userId,
      landmarks: input.landmarks as object,
      torsoScale: input.torsoScale,
      facePitch: input.face?.pitch ?? null,
      faceDistanceCm: input.face?.distanceCm ?? null,
    },
  });
}

/** Current baseline = latest per user (data-model.md). */
export async function getCurrentBaseline(userId: string) {
  const baseline = await prisma.baseline.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
  if (!baseline) throw new ApiError(404, "NO_BASELINE", "no calibration baseline yet");
  return baseline;
}

export function publicBaseline(b: {
  id: string;
  landmarks: unknown;
  torsoScale: number;
  facePitch: number | null;
  faceDistanceCm: number | null;
  createdAt: Date;
}) {
  return {
    id: b.id,
    landmarks: b.landmarks,
    torsoScale: b.torsoScale,
    face:
      b.facePitch !== null && b.faceDistanceCm !== null
        ? { pitch: b.facePitch, distanceCm: b.faceDistanceCm }
        : null,
    createdAt: b.createdAt.toISOString(),
  };
}
