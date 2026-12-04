// MediaPipe models are served from our own origin (spec 002 open item): storage.googleapis.com
// is slow or blocked for many users. Downloads each model once into public/models/.
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";

const BASE = "https://storage.googleapis.com/mediapipe-models";
const MODELS = [
  "pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
  "pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task",
  "face_landmarker/face_landmarker/float16/1/face_landmarker.task",
];
const dir = new URL("../public/models/", import.meta.url);
mkdirSync(dir, { recursive: true });
for (const path of MODELS) {
  const file = new URL(path.split("/").pop(), dir);
  if (existsSync(file)) continue;
  const res = await fetch(`${BASE}/${path}`);
  if (!res.ok) throw new Error(`model download failed: ${res.status} ${path}`);
  writeFileSync(new URL(`${file.pathname}.part`, "file:"), Buffer.from(await res.arrayBuffer()));
  renameSync(new URL(`${file.pathname}.part`, "file:"), file); // no half-written model on a failed download
  console.log("fetched", file.pathname);
}
