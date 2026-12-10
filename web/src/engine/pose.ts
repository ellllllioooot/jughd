// Main-thread client for pose-worker.ts (T020, spec 002 §1.1): one client per task.
import type { Landmark } from "./geometry";
import { faceFromTransform, type FaceSample } from "./face";

export interface Detection {
  /** pose worker: 33 landmarks of the most confident person, null = nobody */
  landmarks?: Landmark[] | null;
  /** face worker: null when no face was found */
  face?: FaceSample | null;
  /** worker inference time, ms */
  ms: number;
}

/** What one worker loaded. */
export interface WorkerInfo {
  renderer: string;
  delegate: "GPU" | "CPU";
  loadMs: number;
}

/** What the engine loaded, for admin diagnostics. */
export interface VisionInfo {
  renderer: string;
  poseDelegate: "GPU" | "CPU";
  faceDelegate: "GPU" | "CPU" | null;
  loadMs: number;
}

export type PoseModel = "lite" | "full";

/** Phones get the lite pose model: 5.5 MB instead of 9.4 MB, and faster frames. */
export function defaultModel(): PoseModel {
  return /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? "lite" : "full";
}

/**
 * Starts the vision downloads early (the expo intro) so the monitor finds them in the HTTP
 * cache (a week, see the Caddyfile). Same files FilesetResolver picks for a SIMD module worker.
 */
export function prefetchVision(model: PoseModel = defaultModel()) {
  for (const path of [
    "/mediapipe-wasm/vision_wasm_module_internal.js",
    "/mediapipe-wasm/vision_wasm_module_internal.wasm",
    `/models/pose_landmarker_${model}.task`,
    "/models/face_landmarker.task",
  ]) {
    fetch(path).catch(() => {}); // best effort: the monitor fetches again on a miss
  }
}

interface Pending {
  resolve: (v: unknown) => void;
  reject: (e: Error) => void;
}

export class PoseClient {
  private worker: Worker | null = null;
  private pending = new Map<number, Pending>();
  private nextId = 1;

  async init(task: "pose" | "face", model: "lite" | "full" = "full"): Promise<WorkerInfo> {
    this.worker = new Worker(new URL("./pose-worker.ts", import.meta.url), {
      type: "module",
    });
    this.worker.onmessage = (e: MessageEvent) => {
      const entry = this.pending.get(e.data.id);
      if (!entry) return;
      this.pending.delete(e.data.id);
      if (e.data.type === "error") entry.reject(new Error(e.data.message));
      else entry.resolve(e.data);
    };
    this.worker.onerror = (e) => {
      const err = new Error(e.message || "pose worker failed");
      for (const entry of this.pending.values()) entry.reject(err);
      this.pending.clear();
    };
    return (await this.send("init", { task, model }, [])) as WorkerInfo;
  }

  /** Runs this worker's task on one frame; the bitmap is transferred and closed by the worker. */
  async detect(bitmap: ImageBitmap, ts: number): Promise<Detection> {
    const res = (await this.send("detect", { bitmap, ts }, [bitmap])) as {
      landmarks?: Float32Array | null;
      face?: Float32Array | null;
      ms: number;
    };
    const { ms } = res;
    if (res.face !== undefined) {
      return { face: res.face ? faceFromTransform(res.face.subarray(0, 16), res.face[16], res.face[17], res.face[18]) : null, ms };
    }
    if (!res.landmarks) return { landmarks: res.landmarks, ms };
    const landmarks: Landmark[] = [];
    for (let i = 0; i < 33; i++) {
      landmarks.push({
        x: res.landmarks[i * 4 + 0],
        y: res.landmarks[i * 4 + 1],
        z: res.landmarks[i * 4 + 2],
        score: res.landmarks[i * 4 + 3],
      });
    }
    return { landmarks, ms };
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    this.pending.clear();
  }

  private send(type: string, payload: object, transfer: Transferable[]): Promise<unknown> {
    return new Promise((resolve, reject) => {
      if (!this.worker) return reject(new Error("worker not initialized"));
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, type, ...payload }, transfer);
    });
  }
}
