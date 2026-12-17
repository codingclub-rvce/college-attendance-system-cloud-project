/**
 * Runs the recogniser on the phone with onnxruntime-web, using the same shared logic as the
 * server. The model and the WebAssembly runtime are loaded from this origin and cached by the
 * browser; no image ever leaves the phone in this mode.
 */
import {
  BAND_HEIGHT,
  recognizeBandWith,
  type ModelOutput,
  type OcrReading,
} from "./recognize-core";

export type PhoneBackend = "wasm" | "webgpu";

interface OrtLike {
  env: { logLevel?: string; wasm: { wasmPaths?: string; numThreads?: number; proxy?: boolean } };
  InferenceSession: {
    create: (
      bytes: Uint8Array,
      options: { executionProviders: string[]; graphOptimizationLevel: "all"; logSeverityLevel: 3 },
    ) => Promise<{
      run: (
        feeds: Record<string, unknown>,
      ) => Promise<Record<string, { data: unknown; dims: readonly number[] }>>;
    }>;
  };
  Tensor: new (type: "float32", data: Float32Array, dims: number[]) => unknown;
}

export interface PhoneModel {
  backend: PhoneBackend;
  idx: Map<string, number>;
  threads: number;
  loadMs: number;
  downloadMs: number;
  run: (input: Float32Array, width: number) => Promise<ModelOutput | null>;
}

export function webGpuAvailable(): boolean {
  return typeof navigator !== "undefined" && "gpu" in navigator;
}

const cache = new Map<PhoneBackend, Promise<PhoneModel>>();

/** Where start-up stands, 0 to 100, for a progress display. */
export interface LoadProgress {
  pct: number;
  stage: "download" | "runtime" | "start";
}
type Listener = (p: LoadProgress) => void;
const listeners = new Map<PhoneBackend, Set<Listener>>();
const lastProgress = new Map<PhoneBackend, LoadProgress>();

function report(backend: PhoneBackend, p: LoadProgress): void {
  lastProgress.set(backend, p);
  listeners.get(backend)?.forEach((l) => l(p));
}

/** Used when the server does not send a length: roughly the size of the model file. */
const FALLBACK_MODEL_BYTES = 16_000_000;

async function fetchModel(
  onBytes: (loaded: number, total: number) => void,
): Promise<{ bytes: Uint8Array; idx: Map<string, number>; ms: number }> {
  const t0 = performance.now();
  const metaRes = await fetch("/api/v1/ocr/student-id/model/meta", { cache: "no-store" });
  if (!metaRes.ok) throw new Error("Model information is unavailable.");
  const meta = (await metaRes.json()).data as { version: string; idx: Record<string, number> };
  const modelRes = await fetch(`/api/v1/ocr/student-id/model?v=${meta.version}`);
  if (!modelRes.ok) throw new Error("The model could not be downloaded.");
  const total = Number(modelRes.headers.get("content-length")) || FALLBACK_MODEL_BYTES;
  let bytes: Uint8Array;
  const reader = modelRes.body?.getReader();
  if (reader) {
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.length;
      onBytes(loaded, total);
    }
    bytes = new Uint8Array(loaded);
    let at = 0;
    for (const c of chunks) {
      bytes.set(c, at);
      at += c.length;
    }
  } else {
    bytes = new Uint8Array(await modelRes.arrayBuffer());
  }
  return { bytes, idx: new Map(Object.entries(meta.idx)), ms: Math.round(performance.now() - t0) };
}

async function load(backend: PhoneBackend): Promise<PhoneModel> {
  report(backend, { pct: 0, stage: "download" });
  const {
    bytes,
    idx,
    ms: downloadMs,
  } = await fetchModel((loaded, total) =>
    report(backend, { pct: Math.min(1, loaded / total) * 70, stage: "download" }),
  );
  const started = performance.now();
  report(backend, { pct: 72, stage: "runtime" });
  const ort = (await (backend === "webgpu"
    ? import("onnxruntime-web/webgpu")
    : import("onnxruntime-web/wasm"))) as unknown as OrtLike;

  report(backend, { pct: 82, stage: "start" });
  // Only errors: the model triggers harmless "unused initializer" warnings that Next's dev overlay shows as issues.
  ort.env.logLevel = "error";
  ort.env.wasm.wasmPaths = "/ort/";
  // Threads need cross-origin isolation (the page is served with the matching headers).
  const threads = self.crossOriginIsolated
    ? Math.max(1, Math.min(4, navigator.hardwareConcurrency || 2))
    : 1;
  ort.env.wasm.numThreads = threads;
  // The built-in proxy worker cannot locate its script once the bundler has moved it, so inference
  // runs on the calling thread (WebAssembly threads still apply when the page is cross-origin isolated).
  ort.env.wasm.proxy = false;

  // Creating the session fetches the WebAssembly runtime and has no progress events of its own:
  // creep towards 98 so the bar keeps moving, then jump to the end when it is ready.
  let creep = 82;
  const timer = window.setInterval(() => {
    creep += (98 - creep) * 0.08;
    report(backend, { pct: creep, stage: "start" });
  }, 250);
  let session: Awaited<ReturnType<OrtLike["InferenceSession"]["create"]>>;
  try {
    session = await ort.InferenceSession.create(bytes, {
      executionProviders: backend === "webgpu" ? ["webgpu", "wasm"] : ["wasm"],
      graphOptimizationLevel: "all",
      logSeverityLevel: 3,
    });
  } finally {
    window.clearInterval(timer);
  }
  report(backend, { pct: 100, stage: "start" });
  const run = async (input: Float32Array, width: number): Promise<ModelOutput | null> => {
    const out = await session.run({
      x: new ort.Tensor("float32", input, [1, 3, BAND_HEIGHT, width]),
    });
    const first = out[Object.keys(out)[0] ?? ""];
    if (!first) return null;
    const [, T = 0, C = 0] = first.dims as number[];
    return { probs: first.data as Float32Array, T, C };
  };
  return {
    backend,
    idx,
    threads,
    downloadMs,
    loadMs: Math.round(performance.now() - started),
    run,
  };
}

/** Download the model and create a session once per backend; later calls reuse it. */
export function loadPhoneModel(backend: PhoneBackend, onProgress?: Listener): Promise<PhoneModel> {
  let p = cache.get(backend);
  if (!p) {
    p = load(backend).catch((err) => {
      cache.delete(backend);
      throw err;
    });
    cache.set(backend, p);
  }
  if (!onProgress) return p;
  // Several callers can watch one load; late ones start from where it already is.
  const set = listeners.get(backend) ?? new Set<Listener>();
  listeners.set(backend, set);
  set.add(onProgress);
  const last = lastProgress.get(backend);
  if (last) onProgress(last);
  return p.finally(() => set.delete(onProgress));
}

export function recognizeOnPhone(
  model: PhoneModel,
  rgb: Uint8Array,
  width: number,
  tryFlip: boolean,
): Promise<OcrReading> {
  return recognizeBandWith(model.run, model.idx, rgb, width, tryFlip);
}

const FAILED_KEY = "student-id-ocr.failed-backends";

function failedBackends(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(FAILED_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((item) => item === "wasm" || item === "webgpu") : [];
  } catch {
    return [];
  }
}

/** Remember that a backend could not start, so the next page load skips it. */
export function rememberBackendFailure(backend: PhoneBackend): void {
  try {
    localStorage.setItem(FAILED_KEY, JSON.stringify([...new Set([...failedBackends(), backend])]));
  } catch {
    // Storage can be unavailable (private windows); the page still works without it.
  }
}

/** Phone backends worth trying, fastest first. Empty means use the server. */
export function candidateBackends(): PhoneBackend[] {
  const memory = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
  if (typeof memory === "number" && memory <= 2) return []; // too little memory for a 16 MB model plus runtime
  const failed = failedBackends();
  const out: PhoneBackend[] = [];
  if (webGpuAvailable() && !failed.includes("webgpu")) out.push("webgpu");
  if (!failed.includes("wasm")) out.push("wasm");
  return out;
}
