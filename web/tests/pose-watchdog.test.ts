import { afterEach, describe, expect, it, vi } from "vitest";
import { PoseClient, STAGE_BUDGET_MS } from "../src/engine/pose";

// A worker that reports the given stages, then answers init only when told to.
type Script = { stages: string[]; answer: boolean };
const scripts: Script[] = [];
const inits: { cpuOnly?: boolean }[] = [];

class FakeWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: { message: string }) => void) | null = null;
  terminated = false;
  private script = scripts.shift()!;
  postMessage(msg: { id: number; type: string; cpuOnly?: boolean }) {
    inits.push(msg);
    queueMicrotask(() => {
      for (const stage of this.script.stages) this.onmessage?.({ data: { type: "stage", stage } });
      if (this.script.answer) this.onmessage?.({ data: { id: msg.id, type: "ready", renderer: "r", delegate: msg.cpuOnly ? "CPU" : "GPU", loadMs: 1 } });
    });
  }
  terminate() {
    this.terminated = true;
  }
}

describe("PoseClient load watchdog", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    scripts.length = 0;
    inits.length = 0;
  });

  it("retries on the CPU in a fresh worker when the GPU init hangs", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("Worker", FakeWorker);
    scripts.push({ stages: ["wasm", "model", "gpu"], answer: false }, { stages: ["wasm", "model", "cpu"], answer: true });
    const seen: string[] = [];
    const p = new PoseClient().init("pose", "lite", (s) => seen.push(s));
    await vi.advanceTimersByTimeAsync(STAGE_BUDGET_MS.gpu + 1);
    const info = await p;
    expect(info.delegate).toBe("CPU");
    expect(inits.map((m) => !!m.cpuOnly)).toEqual([false, true]);
    expect(seen).toEqual(["wasm", "model", "gpu", "wasm", "model", "cpu"]);
  });

  it("rejects with the stuck stage when a download stalls", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("Worker", FakeWorker);
    scripts.push({ stages: ["wasm", "model"], answer: false });
    const p = new PoseClient().init("face");
    const check = expect(p).rejects.toThrow("timeout:model");
    await vi.advanceTimersByTimeAsync(STAGE_BUDGET_MS.model + 1);
    await check;
  });
});
