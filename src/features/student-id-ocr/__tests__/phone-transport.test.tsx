// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ScanTest, type ScanMode } from "../scan-test";
import type { BandResult } from "../band-finder";
import type { CameraSession } from "@/features/shared-camera/use-camera-session";
import { candidateBackends, loadPhoneModel, recognizeOnPhone } from "../browser-recognizer";

vi.mock("../browser-recognizer", () => ({
  candidateBackends: vi.fn(),
  loadPhoneModel: vi.fn(),
  recognizeOnPhone: vi.fn(),
  rememberBackendFailure: vi.fn(),
}));
vi.mock("ascii-reveal", () => ({ AsciiSkeleton: () => null }));
vi.mock("../scan-ui", () => ({
  FocusRing: () => null,
  CameraTag: () => null,
  SessionList: () => null,
}));
vi.mock("../camera", async (original) => ({
  ...(await original<typeof import("../camera")>()),
  blobToFrame: vi.fn(async () => ({ data: new Uint8Array(), width: 640, height: 480 })),
}));
vi.mock("../band-finder", () => ({ findBand: vi.fn(() => band) }));

const band: BandResult = {
  rgb: new Uint8Array(100 * 48 * 3),
  width: 100,
  height: 48,
  oriented: true,
  quad: [
    [0, 0],
    [100, 0],
    [100, 48],
    [0, 48],
  ],
  metrics: { bandLong: 100, sharpness: 100, whiteShare: 0.2, meanLuma: 100, touchesEdge: false },
  hint: "ok",
};
const reading = {
  value: "RVCE25BCS104",
  meanProb: 0.98,
  minProb: 0.95,
  confident: true,
  rotated: false,
  scale: 1,
  ms: 10,
};
const camera: CameraSession = {
  stream: null,
  track: null,
  caps: null,
  devices: [],
  deviceId: "",
  start: vi.fn(),
  stop: vi.fn(),
};

function sendPhoto(container: HTMLElement) {
  const input = container.querySelector('input[type="file"]');
  if (!input) throw new Error("Camera-app input missing");
  fireEvent.change(input, {
    target: { files: [new File(["synthetic"], "card.png", { type: "image/png" })] },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  vi.mocked(candidateBackends).mockReturnValue(["wasm"]);
  vi.mocked(loadPhoneModel).mockResolvedValue({
    backend: "wasm",
    idx: new Map(),
    threads: 1,
    loadMs: 0,
    downloadMs: 0,
    run: vi.fn(),
  });
  vi.mocked(recognizeOnPhone).mockResolvedValue(reading);
});
afterEach(() => vi.unstubAllGlobals());

describe("OCR transport through ScanTest", () => {
  it.each(["10", "Sun, 29 Nov 2026 12:00:10 GMT"])(
    "pauses server OCR until Retry-After (%s) expires",
    async (retryAfter) => {
      const clock = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-11-29T12:00:00Z"));
      try {
        const upload = vi
          .fn()
          .mockResolvedValueOnce({
            status: 429,
            headers: new Headers({ "Retry-After": retryAfter }),
          })
          .mockResolvedValue({ ok: true, json: async () => ({ data: reading }) });
        vi.stubGlobal("fetch", upload);
        const onRead = vi.fn();
        const { container } = render(
          <ScanTest cameraSession={camera} mode="ocr" onCandidateExtracted={onRead} />,
        );
        sendPhoto(container);
        await screen.findByText(/server OCR is busy/i);

        clock.mockReturnValue(Date.parse("2026-11-29T12:00:09Z"));
        await act(async () => sendPhoto(container));
        expect(upload).toHaveBeenCalledTimes(1);
        expect(onRead).not.toHaveBeenCalled();

        clock.mockReturnValue(Date.parse("2026-11-29T12:00:10Z"));
        sendPhoto(container);
        await waitFor(() => expect(onRead).toHaveBeenCalledOnce());
        expect(upload).toHaveBeenCalledTimes(2);
      } finally {
        clock.mockRestore();
      }
    },
  );

  it.each<ScanMode>(["ocr", "auto"])(
    "%s uploads only the cropped band to the server and never starts the phone model",
    async (mode) => {
      const upload = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: reading }) });
      vi.stubGlobal("fetch", upload);
      const onRead = vi.fn();
      const { container } = render(
        <ScanTest cameraSession={camera} mode={mode} onCandidateExtracted={onRead} />,
      );
      expect(screen.queryByRole("radio", { name: "Server" })).toBeNull();
      sendPhoto(container);
      await waitFor(() => expect(onRead).toHaveBeenCalled());
      expect(upload).toHaveBeenCalledWith(
        "/api/v1/ocr/student-id?width=100&flip=0",
        expect.objectContaining({ method: "POST", body: band.rgb }),
      );
      expect(loadPhoneModel).not.toHaveBeenCalled();
      expect(recognizeOnPhone).not.toHaveBeenCalled();
    },
  );
});
