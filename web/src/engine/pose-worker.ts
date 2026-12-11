/// <reference lib="webworker" />
// Vision worker (T020, spec 002 §1.1): BlazePose or Face Landmarker inference off
// the main thread (research §1/§4), one task per worker so pose and face run in
// parallel. Fixed-size output buffers, deterministic disposal.
import { FaceLandmarker, FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

// self-hosted by scripts/fetch-models.mjs: Google Storage is slow or blocked for many users
const model = (file: string) => new URL(`/models/${file}`, self.location.href).href;
const MODEL_URLS = { lite: model("pose_landmarker_lite.task"), full: model("pose_landmarker_full.task") };
const FACE_MODEL_URL = model("face_landmarker.task");

// 33 landmarks × (x, y, z, score) — fixed-size buffer, numbers only (constitution I)
const FLOATS_PER_PERSON = 33 * 4;
// 4×4 head transform + mean eye-blink score — numbers only (constitution I)
const FACE_FLOATS = 19; // 4×4 transform, blink, jaw, gaze

let landmarker: PoseLandmarker | null = null;
let faceLandmarker: FaceLandmarker | null = null;

interface DetectMsg {
  id: number;
  type: "detect";
  bitmap: ImageBitmap;
  ts: number;
}

interface InitMsg {
  id: number;
  type: "init";
  task: "pose" | "face";
  model: "lite" | "full";
  /** skip the GPU delegate: a fresh worker after the GPU init hung (pose.ts watchdog) */
  cpuOnly?: boolean;
}

type Msg = DetectMsg | InitMsg;

type Delegate = "GPU" | "CPU";

/** The browser's WebGL renderer string; "none" when WebGL2 is unavailable. */
function webglRenderer(): string {
  try {
    const gl = new OffscreenCanvas(1, 1).getContext("webgl2");
    if (!gl) return "none";
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return name;
  } catch {
    return "none";
  }
}

// Software WebGL (no GPU, or a blocklisted driver) runs the GPU delegate 4–13× slower than
// the WASM CPU path, without throwing (measured: pose 1020 ms vs 77 ms per frame).
const SOFTWARE_GL = /swiftshader|llvmpipe|softpipe|software|basic render|^none$/i;

// shortcut: picks by renderer name only; time both delegates at startup if the diag logs show slow real GPUs
async function withDelegate<T>(preferGpu: boolean, make: (d: Delegate) => Promise<T>): Promise<[T, Delegate]> {
  if (preferGpu) {
    stage("gpu");
    try {
      return [await make("GPU"), "GPU"];
    } catch {
      /* fall through to CPU */
    }
  }
  stage("cpu");
  return [await make("CPU"), "CPU"];
}

/** Load progress for the main thread's watchdog and funnel log (pose.ts). */
function stage(name: "wasm" | "model" | "gpu" | "cpu") {
  (self as unknown as Worker).postMessage({ type: "stage", stage: name });
}

function detectPose(landmarker: PoseLandmarker, bitmap: ImageBitmap, ts: number): Float32Array | null {
  const result = landmarker.detectForVideo(bitmap, ts);
  const person = result.landmarks?.[0];
  if (!person || person.length !== 33) return null;
  const data = new Float32Array(FLOATS_PER_PERSON);
  for (let i = 0; i < 33; i++) {
    const l = person[i];
    data[i * 4 + 0] = l.x;
    data[i * 4 + 1] = l.y;
    data[i * 4 + 2] = l.z;
    data[i * 4 + 3] = l.visibility ?? 1; // score ∈ [0,1] per data-model.md
  }
  return data;
}

function detectFace(faceLandmarker: FaceLandmarker, bitmap: ImageBitmap, ts: number): Float32Array | null {
  const result = faceLandmarker.detectForVideo(bitmap, ts);
  if (!result.faceLandmarks.length) return null;
  const matrix = result.facialTransformationMatrixes[0]?.data;
  const shapes = result.faceBlendshapes[0]?.categories;
  if (!matrix || matrix.length !== 16 || !shapes) return null;
  const score = (name: string) => shapes.find((c) => c.categoryName === name)?.score ?? 0;
  const data = new Float32Array(FACE_FLOATS);
  data.set(matrix);
  data[16] = (score("eyeBlinkLeft") + score("eyeBlinkRight")) / 2;
  data[17] = score("jawOpen");
  // looking down is reading or the keyboard, not a break: only side and up count as gaze away
  data[18] = Math.max(
    score("eyeLookOutLeft") + score("eyeLookInRight"),
    score("eyeLookInLeft") + score("eyeLookOutRight"),
    score("eyeLookUpLeft") + score("eyeLookUpRight")
  ) / 2;
  return data;
}

self.onmessage = async (e: MessageEvent<Msg>) => {
  const msg = e.data;
  try {
    if (msg.type === "init") {
      const t0 = performance.now();
      const renderer = webglRenderer();
      const preferGpu = !msg.cpuOnly && !SOFTWARE_GL.test(renderer);
      // useModule: this is a module worker, where the classic loader's ModuleFactory global never appears.
      // Absolute URL: the Vite dev server rewrites root-relative dynamic imports to ?import and rejects public files.
      stage("wasm");
      const wasmBase = new URL("/mediapipe-wasm", self.location.href).href;
      const fileset = await FilesetResolver.forVisionTasks(wasmBase, true);
      // download apart from the delegate init, so a slow network and a stuck GPU time out separately
      stage("model");
      const url = msg.task === "pose" ? MODEL_URLS[msg.model ?? "full"] : FACE_MODEL_URL;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`model ${res.status}`);
      const modelAssetBuffer = new Uint8Array(await res.arrayBuffer());
      // one person / one face: MediaPipe skips its detector only once it tracks numPoses/numFaces
      // targets, so asking for more re-runs the detector every frame. The most confident one is monitored.
      let delegate: Delegate;
      if (msg.task === "pose") {
        [landmarker, delegate] = await withDelegate(preferGpu, (d) =>
          PoseLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetBuffer, delegate: d },
            runningMode: "VIDEO",
            numPoses: 1,
          })
        );
      } else {
        [faceLandmarker, delegate] = await withDelegate(preferGpu, (d) =>
          FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetBuffer, delegate: d },
            runningMode: "VIDEO",
            numFaces: 1,
            outputFaceBlendshapes: true,
            outputFacialTransformationMatrixes: true,
          })
        );
      }
      (self as unknown as Worker).postMessage({
        id: msg.id,
        type: "ready",
        renderer,
        delegate,
        loadMs: Math.round(performance.now() - t0),
      });
      return;
    }

    if (msg.type === "detect") {
      try {
        // this worker's task only; null = no person / no face
        const t0 = performance.now();
        const landmarks = landmarker ? detectPose(landmarker, msg.bitmap, msg.ts) : undefined;
        const face = faceLandmarker ? detectFace(faceLandmarker, msg.bitmap, msg.ts) : undefined;
        const ms = performance.now() - t0;
        const transfer = [landmarks?.buffer, face?.buffer].filter((b): b is ArrayBuffer => !!b);
        (self as unknown as Worker).postMessage({ id: msg.id, type: "result", landmarks, face, ms }, transfer);
      } finally {
        msg.bitmap.close(); // deterministic disposal (constitution II)
      }
      return;
    }
  } catch (err) {
    (self as unknown as Worker).postMessage({
      id: msg.id,
      type: "error",
      message: err instanceof Error ? err.message : String(err),
    });
  }
};
