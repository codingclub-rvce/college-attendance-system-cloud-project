"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AsciiSkeleton } from "ascii-reveal";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  ApertureIcon,
  CameraIcon,
  CaretDownIcon,
  MoonIcon,
  PauseIcon,
  ScanIcon,
  SunIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { findBand, type BandResult } from "./band-finder";
import { FrameAnalyzer } from "./frame-analyzer";
import { voteReadings } from "./vote";
import {
  applyOne,
  blobToFrame,
  clampToRange,
  DEFAULT_EXPOSURE_BIAS,
  focusOnce,
  imageCaptureSupported,
  takeStill,
  type CameraCaps,
} from "./camera";
import { FocusRing, CameraTag, SessionList, type FocusPoint, type Scan } from "./scan-ui";
import { CameraDock, fmtEv, type DockPanel } from "@/features/shared-camera/camera-dock";
import { CameraPreview } from "@/features/shared-camera/camera-preview";
import { useCameraSession, type CameraSession } from "@/features/shared-camera/use-camera-session";
import { useSxTheme } from "@/features/shared-camera/use-sx-theme";
import { BarcodeDecoder } from "@/features/student-verification/barcode-decode";
import { useRecognitionEngine } from "./use-recognition-engine";
import { EngineLoad } from "./recognition-controls";
import "./scan.css";

const CAPTURE_WIDTH = 1280;
/** Wait between detection passes: none for an empty view, a short rest while a band is being read. */
const BAND_GAP_MS = 40;
/** Used only where the browser has no requestVideoFrameCallback. */
const FALLBACK_GAP_MS = 80;
/** If no video frame arrives for this long, run the next pass anyway. */
const STALL_FRAME_MS = 250;
/** Smallest gap between recognition requests; only one is ever in flight. */
const SEND_INTERVAL_MS = 100;
const SERVER_BUSY_MESSAGE = "Server OCR is busy. Try Barcode or wait for recognition to resume.";
/** How long the read pill stays over the preview. */
const SHOW_MS = 1600;
/** Recognition rests this long after a read; the same card is ignored while it stays in view. */
const READ_PAUSE_MS = 250;
/** The same ID read again within this time is the same moment, not a new scan. */
const SAME_CARD_MS = 900;
/** Band in view this long without a confident read: suggest focusing or a photo. */
/** No band at all for this long: stop the camera to save battery. */
const IDLE_PAUSE_MS = 90_000;
const AUTOFOCUS_GAP_MS = 2500;
/** Frames without a band before the card that was just read counts as removed. */
const CLEAR_FRAMES = 3;
/** Pointer travel (px) before a touch counts as a drag instead of a tap. */
const DRAG_PX = 12;
const TAP_MS = 600;
/** Two taps this close in time and place reset exposure and zoom. */
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_PX = 40;
/** Zoom range used when the camera has no hardware zoom: the preview is cropped instead. */
const DIGITAL_ZOOM = { min: 1, max: 4, step: 0.1 };
const LENS_KEY = "sx-lens";
/** Auto exposure on the band: how often it may step, by how much, and its limits. */
const AUTO_EV_GAP_MS = 700;
const AUTO_EV_STEP = 0.3;
const AUTO_EV_MIN = -2;
const AUTO_EV_MAX = 1;
/** A band crop darker than this (average brightness) gets more exposure. */
const DARK_BAND_LUMA = 75;
/** After the user sets EV by hand, auto exposure waits this long. */
const USER_EV_HOLD_MS = 6000;
/** Wait between barcode decode passes; only one is ever in flight. */
const BARCODE_GAP_MS = 120;
/** Same ID read again within this time: no new buzz (the scan itself still counts). */
const BUZZ_GAP_MS = 3000;

/** What the scanner looks for: the red band (OCR), the barcode, or both at once. */
export type ScanMode = "auto" | "ocr" | "barcode";
export type ScanSource = "ocr" | "barcode";

const nowMs = () => performance.now();
const clock = () =>
  new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

interface Reading {
  value: string;
  meanProb: number;
  minProb: number;
  confident: boolean;
  scale: number;
  ms: number;
}

type Phase = "idle" | "starting" | "live" | "paused" | "error";

/** Part of the video frame shown in the well (object-fit: cover), in video pixels. */
interface Crop {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  vw: number;
  vh: number;
}

function sameValueTwice(readings: Reading[]): string | null {
  const counts = new Map<string, number>();
  for (const r of readings) {
    if (r.meanProb >= 0.5 && r.minProb >= 0.05) counts.set(r.value, (counts.get(r.value) ?? 0) + 1);
  }
  for (const [value, n] of counts) if (n >= 2) return value;
  return null;
}

function readLens(): string {
  try {
    return localStorage.getItem(LENS_KEY) ?? "";
  } catch {
    return "";
  }
}
function saveLens(id: string) {
  try {
    localStorage.setItem(LENS_KEY, id);
  } catch {
    // Remembering the lens is a convenience only.
  }
}

export function ScanTest({
  cameraSession,
  onCandidateExtracted,
  mode = "ocr",
  embedded = false,
}: {
  cameraSession: CameraSession;
  onCandidateExtracted?: (candidate: string, source: ScanSource) => void;
  mode?: ScanMode;
  /** Inside the verification page: no title bar, theme switch, session list or footer. */
  embedded?: boolean;
}) {
  const stopCameraSession = cameraSession.stop;
  const startCameraSession = cameraSession.start;
  const modeRef = useRef<ScanMode>(mode);
  const recognition = useRecognitionEngine();
  const decoderRef = useRef<BarcodeDecoder | null>(null);
  const buzz = useRef<{ value: string; at: number } | null>(null);
  const barcode = useRef({
    busy: false,
    last: 0,
  });
  const wellRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const analyzerRef = useRef<FrameAnalyzer | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const capsRef = useRef<CameraCaps | null>(null);
  const cropRef = useRef<Crop | null>(null);
  const zoomRef = useRef(1);
  /** Where the zoom and exposure are heading; the live values ease towards these each frame. */
  const zoomTarget = useRef(1);
  const evTarget = useRef(DEFAULT_EXPOSURE_BIAS);
  const evRef = useRef(DEFAULT_EXPOSURE_BIAS);
  const lastUserEv = useRef(0);
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const easing = useRef({ lastZoomApplied: 1, lastEvApplied: DEFAULT_EXPOSURE_BIAS, lastShown: 0 });
  const digitalRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const hudTimer = useRef<number | null>(null);
  const coolTimer = useRef<number | null>(null);
  const generation = useRef(0);
  const serverRetryAt = useRef(0);
  const loop = useRef({
    busy: false,
    lastSend: 0,
    readings: [] as Reading[],
    lastUnconfident: false,
    cooldownUntil: 0,
    lastBandAt: 0,
    lastAutoFocus: 0,
    holdValue: null as string | null,
    holdUntil: 0,
    clearFrames: 0,
    lastAutoEv: 0,
  });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({
    mode: "none" as "none" | "tap" | "ev" | "pinch",
    startX: 0,
    startY: 0,
    startT: 0,
    startEv: 0,
    startZoom: 1,
    startDist: 1,
  });
  /** Camera settings are applied one at a time; drags only keep the latest value. */
  const queue = useRef({ busy: false, pending: {} as Record<string, number> });
  const colors = useRef({ ok: "#e8e8ea", warn: "#dcb36b" });
  const scanId = useRef(0);
  const scansRef = useRef<Scan[]>([]);

  const [phase, setPhase] = useState<Phase>("idle");
  const [holding, setHolding] = useState(false);
  const [cooling, setCooling] = useState(false);
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState("");
  const [scans, setScans] = useState<Scan[]>([]);
  const [caps, setCaps] = useState<CameraCaps | null>(null);
  const [lenses, setLenses] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const [exposure, setExposure] = useState(DEFAULT_EXPOSURE_BIAS);
  const [zoom, setZoom] = useState(1);
  const [torch, setTorch] = useState(false);
  const [panel, setPanel] = useState<DockPanel>(null);
  const [hud, setHud] = useState("");
  const [busyStill, setBusyStill] = useState(false);
  const [ratio, setRatio] = useState<number | null>(null);
  const [timingOn, setTimingOn] = useState(false);
  const { theme, isDark, toggle: toggleTheme } = useSxTheme();
  const [timing, setTiming] = useState<{ find: number } | null>(null);
  const ratioRef = useRef(0);
  const [focusPt, setFocusPt] = useState<FocusPoint | null>(null);

  const stop = useCallback(() => {
    generation.current += 1;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    stopCameraSession();
    streamRef.current = null;
    trackRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, [stopCameraSession]);

  useEffect(() => {
    const onHide = () => {
      if (document.hidden) {
        stop();
        setPhase((p) => (p === "live" || p === "starting" ? "paused" : p));
      }
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      if (hudTimer.current !== null) window.clearTimeout(hudTimer.current);
      if (coolTimer.current !== null) window.clearTimeout(coolTimer.current);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      stop();
    };
  }, [stop]);

  // The focus square fades out once the camera has answered.
  useEffect(() => {
    if (!focusPt || focusPt.state === "busy") return;
    const t = window.setTimeout(() => setFocusPt(null), 900);
    return () => window.clearTimeout(t);
  }, [focusPt]);

  const showHud = (text: string) => {
    setHud(text);
    if (hudTimer.current !== null) window.clearTimeout(hudTimer.current);
    hudTimer.current = window.setTimeout(() => setHud(""), 900);
  };

  const drawOverlay = (band: BandResult | null, w: number, h: number) => {
    const c = overlayRef.current;
    if (!c) return;
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    if (!band) return;
    ctx.lineWidth = Math.max(2, w / 400);
    ctx.lineJoin = "round";
    ctx.strokeStyle = band.hint === "ok" ? colors.current.ok : colors.current.warn;
    ctx.beginPath();
    band.quad.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.stroke();
  };

  useEffect(() => {
    modeRef.current = mode;
    // A mode change starts the next card fresh: no half-agreed reads or held ID carry over.
    loop.current.readings = [];
    loop.current.holdValue = null;
  }, [mode]);

  useEffect(() => {
    const t = window.setTimeout(
      () => setTimingOn(new URLSearchParams(window.location.search).has("timing")),
      0,
    );
    return () => window.clearTimeout(t);
  }, []);

  const postServer = async (band: BandResult, gen: number): Promise<Reading | null> => {
    if (Date.now() < serverRetryAt.current) {
      setMessage(SERVER_BUSY_MESSAGE);
      return null;
    }
    try {
      const res = await fetch(
        `/api/v1/ocr/student-id?width=${band.width}&flip=${band.oriented ? 0 : 1}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream" },
          body: band.rgb as BodyInit,
          cache: "no-store",
        },
      );
      if (res.status === 429) {
        const now = Date.now();
        const retryAfter = res.headers.get("Retry-After")?.trim() ?? "";
        const delay = /^\d+$/.test(retryAfter)
          ? Number(retryAfter) * 1000
          : Date.parse(retryAfter) - now;
        const retryAt = now + (Number.isFinite(delay) ? Math.max(1000, delay) : 1000);
        serverRetryAt.current = Math.max(serverRetryAt.current, retryAt);
        if (gen === generation.current) setMessage(SERVER_BUSY_MESSAGE);
        return null;
      }
      const json = await res.json();
      if (gen !== generation.current) return null;
      if (!res.ok) {
        setMessage(json?.error?.message ?? "Recognition request failed.");
        return null;
      }
      setMessage("");
      return json.data as Reading;
    } catch {
      if (gen === generation.current) setMessage("Could not reach the recognition service.");
      return null;
    }
  };

  /** Auto and OCR share the selected backend; successful Phone reads never upload crops. */
  const post = (band: BandResult, gen: number): Promise<Reading | null> =>
    recognition.read(
      band,
      () => gen === generation.current,
      () => postServer(band, gen),
    );

  const addScan = (value: string, meanProb: number, how: string, source: ScanSource = "ocr") => {
    const s = loop.current;
    s.readings = [];
    s.lastUnconfident = false;
    s.cooldownUntil = nowMs() + READ_PAUSE_MS;
    s.holdValue = value;
    s.holdUntil = nowMs() + SAME_CARD_MS;
    s.clearFrames = 0;
    scanId.current += 1;
    const scan: Scan = {
      id: scanId.current,
      value,
      time: clock(),
      meanProb,
      how,
      repeatOf: null,
    };
    scansRef.current = [scan, ...scansRef.current].slice(0, 100);
    setScans(scansRef.current);
    onCandidateExtracted?.(value, source);
    setHolding(true);
    setCooling(true);
    if (coolTimer.current !== null) window.clearTimeout(coolTimer.current);
    coolTimer.current = window.setTimeout(() => setCooling(false), SHOW_MS);
    const buzzed = buzz.current;
    buzz.current = { value, at: nowMs() };
    if (
      "vibrate" in navigator &&
      !(buzzed && buzzed.value === value && nowMs() - buzzed.at < BUZZ_GAP_MS)
    )
      navigator.vibrate(35);
  };

  const clearSession = () => {
    scansRef.current = [];
    setScans([]);
    loop.current.holdValue = null;
  };

  // ---------- live loop ----------

  /** Take a reading (from the page or the worker) and accept it if it is a new, confident card. */
  const acceptReading = (result: Reading) => {
    const s = loop.current;
    // The same ID right after a scan is the same frame run again; later it counts as a new scan.
    if (result.value === s.holdValue && nowMs() < s.holdUntil) return;
    if (nowMs() < s.cooldownUntil) return;
    s.readings.push(result);
    s.lastUnconfident = !result.confident;
    if (result.confident) return addScan(result.value, result.meanProb, "One confident read");
    const twice = sameValueTwice(s.readings);
    if (twice) return addScan(twice, result.meanProb, "Two matching reads");
    // Several unsure reads that agree character by character also count.
    const voted = voteReadings(s.readings.slice(-6));
    if (voted) addScan(voted, result.meanProb, "Agreeing reads");
  };

  const sendLive = async (band: BandResult, gen: number) => {
    const s = loop.current;
    s.busy = true;
    try {
      const result = await post(band, gen);
      if (!result || gen !== generation.current) return;
      acceptReading(result);
    } finally {
      s.busy = false;
    }
  };

  /**
   * The part of the frame visible in the well, so the band finder sees what the user sees.
   * Digital zoom (cameras without hardware zoom) shrinks the area around the center.
   */
  const visibleCrop = (video: HTMLVideoElement): Crop => {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const r = wellRef.current?.getBoundingClientRect();
    const target = r && r.height > 0 ? r.width / r.height : vw / vh;
    let sw: number;
    let sh: number;
    if (vw / vh > target) {
      sh = vh;
      sw = vh * target;
    } else {
      sw = vw;
      sh = vw / target;
    }
    const z = digitalRef.current ? zoomRef.current : 1;
    sw /= z;
    sh /= z;
    return { sx: (vw - sw) / 2, sy: (vh - sh) / 2, sw, sh, vw, vh };
  };

  /** Map a point in the well (0..1) to the video frame (0..1) for pointsOfInterest. */
  const toVideoPoint = (u: number, v: number) => {
    const c = cropRef.current;
    if (!c) return { x: u, y: v };
    return { x: (c.sx + u * c.sw) / c.vw, y: (c.sy + v * c.sh) / c.vh };
  };

  /** Everything the page does with a band once it has been looked for in a frame. */
  const applyBand = (band: BandResult | null, w: number, h: number, now: number) => {
    const s = loop.current;
    drawOverlay(band, w, h);
    if (s.holdValue !== null && now >= s.holdUntil) s.holdValue = null;
    if (band) {
      s.lastBandAt = now;
      s.clearFrames = 0;
    } else {
      s.clearFrames += 1;
      if (s.clearFrames >= CLEAR_FRAMES) {
        s.holdValue = null;
        // The card left the view: its unsure reads must not vote for the next one.
        s.readings = [];
      }
    }

    // Keep the autofocus on the band: ask for a refocus there every few seconds while it is in view.
    const track = trackRef.current;
    const c = capsRef.current;
    if (band && track && c && now - s.lastAutoFocus > AUTOFOCUS_GAP_MS) {
      s.lastAutoFocus = now;
      const cx = band.quad.reduce((a, [x]) => a + x, 0) / 4 / w;
      const cy = band.quad.reduce((a, [, y]) => a + y, 0) / 4 / h;
      const p = toVideoPoint(cx, cy);
      void focusOnce(track, c, p.x, p.y);
    }

    // Auto exposure on the band itself: more light for a dark (underexposed) band, less for glare.
    // The camera meters the whole scene, which often leaves the red band too dark or blown out.
    const range = c?.exposureCompensation;
    if (
      band &&
      range &&
      now - s.lastAutoEv > AUTO_EV_GAP_MS &&
      now - lastUserEv.current > USER_EV_HOLD_MS
    ) {
      const step =
        band.hint === "reduce-glare"
          ? -AUTO_EV_STEP
          : band.metrics.meanLuma < DARK_BAND_LUMA
            ? AUTO_EV_STEP
            : 0;
      if (step !== 0) {
        const lo = Math.max(range.min, AUTO_EV_MIN);
        const hi = Math.min(range.max, AUTO_EV_MAX);
        const next = Math.min(hi, Math.max(lo, evTarget.current + step));
        if (next !== evTarget.current) {
          s.lastAutoEv = now;
          evTarget.current = next;
          kickEasing();
        }
      }
    }

    setHolding(s.holdValue !== null);
    setReading(band !== null && s.holdValue === null && now >= s.cooldownUntil);
  };

  /** Look for a barcode in this frame without holding up the next one. */
  const scanBarcode = (video: HTMLVideoElement, crop: Crop, gen: number, now: number) => {
    const b = barcode.current;
    if (b.busy || now - b.last < BARCODE_GAP_MS) return;
    b.busy = true;
    b.last = now;
    const decoder = (decoderRef.current ??= new BarcodeDecoder());
    void decoder
      .decode(video, crop)
      .then((value) => {
        if (!value || gen !== generation.current) return;
        const at = nowMs();
        const s = loop.current;
        s.lastBandAt = at;
        // Same as OCR: the same ID right after a scan is the same frame again; later it is a new
        // scan, so the camera keeps scanning for as long as a card is in view.
        if (value === s.holdValue && at < s.holdUntil) return;
        if (at < s.cooldownUntil) return;
        addScan(value, 1, "Barcode", "barcode");
      })
      .catch(() => undefined)
      .finally(() => {
        b.busy = false;
      });
  };

  /** Next pass on the next video frame when the browser can say so, otherwise on a short timer. */
  const scheduleNext = (gen: number, video: HTMLVideoElement | null, gap: number) => {
    const run = () => {
      if (gen !== generation.current) return;
      if (video && "requestVideoFrameCallback" in video) {
        // Frame callbacks stop when the page is hidden or the video stalls: a timer backs them up.
        let fired = false;
        const go = () => {
          if (fired) return;
          fired = true;
          if (timerRef.current !== null) window.clearTimeout(timerRef.current);
          tick(gen);
        };
        video.requestVideoFrameCallback(go);
        timerRef.current = window.setTimeout(go, STALL_FRAME_MS);
      } else {
        timerRef.current = window.setTimeout(() => tick(gen), FALLBACK_GAP_MS);
      }
    };
    if (gap > 0) timerRef.current = window.setTimeout(run, gap);
    else run();
  };

  const tick = (gen: number) => {
    if (gen !== generation.current) return;
    const s = loop.current;
    const video = videoRef.current;
    const now = nowMs();
    let gap = 0;
    if (video && video.videoWidth > 0) {
      // Follow the camera's own shape (it changes when the phone is turned).
      const r = video.videoWidth / video.videoHeight;
      if (Math.abs(r - ratioRef.current) > 0.01) {
        ratioRef.current = r;
        setRatio(r);
      }
      if (now - s.lastBandAt > IDLE_PAUSE_MS) {
        stop();
        setPhase("paused");
        return;
      }
      const crop = visibleCrop(video);
      cropRef.current = crop;
      const scale = Math.min(1, CAPTURE_WIDTH / crop.sw);
      const w = Math.round(crop.sw * scale);
      const h = Math.round(crop.sh * scale);

      const mode = modeRef.current;
      if (mode !== "barcode") {
        // On the page itself: same analysis, one frame at a time.
        const a = (analyzerRef.current ??= new FrameAnalyzer()).analyze({
          image: video,
          sx: crop.sx,
          sy: crop.sy,
          sw: crop.sw,
          sh: crop.sh,
          outW: w,
          outH: h,
        });
        const band = a.band;
        gap = band ? BAND_GAP_MS : 0;
        applyBand(band, w, h, now);
        setTiming({ find: Math.round(a.ms) });
        if (band && !s.busy && now >= s.cooldownUntil && now - s.lastSend >= SEND_INTERVAL_MS) {
          s.lastSend = now;
          void sendLive(band, gen);
        }
      } else {
        // Barcode only: no band to outline, so just let a finished read release its hold.
        drawOverlay(null, w, h);
        if (s.holdValue !== null && now >= s.holdUntil) {
          s.holdValue = null;
          setHolding(false);
        }
        setReading(false);
      }
      if (mode !== "ocr") scanBarcode(video, crop, gen, now);
    }
    scheduleNext(gen, video, gap);
  };

  const start = async (wantedDevice?: string) => {
    stop();
    setMessage("");
    setPanel(null);
    loop.current = {
      busy: false,
      lastSend: 0,
      readings: [],
      lastUnconfident: false,
      cooldownUntil: 0,
      lastBandAt: nowMs(),
      lastAutoFocus: 0,
      holdValue: null,
      holdUntil: 0,
      clearFrames: 0,
      lastAutoEv: 0,
    };
    if (wellRef.current) {
      const css = getComputedStyle(wellRef.current);
      colors.current = {
        ok: css.getPropertyValue("--band-ok").trim() || colors.current.ok,
        warn: css.getPropertyValue("--warn").trim() || colors.current.warn,
      };
    }
    barcode.current = { busy: false, last: 0 };
    if (modeRef.current !== "ocr") decoderRef.current ??= new BarcodeDecoder();
    setPhase("starting");
    const gen = ++generation.current;
    const lens = wantedDevice ?? readLens();
    try {
      const lease = await startCameraSession(lens || undefined, !wantedDevice);
      const { stream, track, caps: c, devices: cameraDevices, deviceId: activeDeviceId } = lease;
      if (gen !== generation.current) return;
      streamRef.current = stream;
      trackRef.current = track;
      capsRef.current = c;
      const el = videoRef.current;
      if (!el) {
        stop();
        return;
      }
      el.srcObject = stream;
      await el.play();
      if (gen !== generation.current) return;
      setCaps(c);
      evRef.current = c.exposureCompensation
        ? clampToRange(DEFAULT_EXPOSURE_BIAS, c.exposureCompensation)
        : 0;
      evTarget.current = evRef.current;
      easing.current.lastEvApplied = evRef.current;
      setExposure(
        c.exposureCompensation ? clampToRange(DEFAULT_EXPOSURE_BIAS, c.exposureCompensation) : 0,
      );
      zoomRef.current = 1;
      zoomTarget.current = 1;
      easing.current.lastZoomApplied = 1;
      if (stageRef.current) stageRef.current.style.transform = "";
      digitalRef.current = !c.zoom;
      setZoom(1);
      setTorch(false);
      setDeviceId(activeDeviceId);
      saveLens(activeDeviceId);
      setLenses(cameraDevices);

      loop.current.lastBandAt = nowMs();
      setPhase("live");
      tick(gen);
    } catch (err) {
      if (gen !== generation.current) return;
      stop();
      setPhase("error");
      setMessage(
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Camera permission was denied. Allow it in the browser settings and try again."
          : "The camera could not be started.",
      );
    }
  };

  // ---------- camera controls ----------

  /** Apply queued camera settings one after another, keeping only the latest per setting. */
  const pump = async () => {
    const q = queue.current;
    if (q.busy) return;
    q.busy = true;
    try {
      while (Object.keys(q.pending).length > 0) {
        const batch = q.pending;
        q.pending = {};
        const track = trackRef.current;
        if (!track) break;
        for (const [key, value] of Object.entries(batch)) await applyOne(track, { [key]: value });
      }
    } finally {
      q.busy = false;
    }
  };
  const queueApply = (key: string, value: number) => {
    queue.current.pending[key] = value;
    void pump();
  };

  const evRange = caps?.exposureCompensation ?? null;
  const zoomRange = caps?.zoom ?? DIGITAL_ZOOM;

  /**
   * Zoom and exposure ease towards their targets once per frame instead of jumping to every
   * touch value: digital zoom is drawn straight onto the preview (no re-render), and camera
   * settings are only sent when they have moved enough to matter.
   */
  const stepEasing = () => {
    rafRef.current = null;
    const e = easing.current;
    let moving = false;

    const zt = zoomTarget.current;
    let z = zoomRef.current + (zt - zoomRef.current) * 0.22;
    if (Math.abs(zt - z) < 0.004) z = zt;
    if (z !== zoomRef.current) {
      zoomRef.current = z;
      if (digitalRef.current && stageRef.current) {
        stageRef.current.style.transform = z > 1.001 ? `scale(${z})` : "";
      } else if (Math.abs(z - e.lastZoomApplied) >= 0.03 || z === zt) {
        e.lastZoomApplied = z;
        queueApply("zoom", Number(z.toFixed(3)));
      }
    }
    if (z !== zt) moving = true;

    const range = capsRef.current?.exposureCompensation;
    if (range) {
      const et = evTarget.current;
      let v = evRef.current + (et - evRef.current) * 0.2;
      if (Math.abs(et - v) < 0.01) v = et;
      evRef.current = v;
      const stepped = clampToRange(v, range);
      if (stepped !== e.lastEvApplied) {
        e.lastEvApplied = stepped;
        queueApply("exposureCompensation", stepped);
      }
      if (v !== et) moving = true;
    }

    // The numbers on screen follow at a calmer rate than the picture.
    const now = nowMs();
    if (now - e.lastShown > 90 || !moving) {
      e.lastShown = now;
      setZoom(Number(z.toFixed(2)));
      if (range) setExposure(clampToRange(evRef.current, range));
    }
    if (moving) rafRef.current = requestAnimationFrame(stepEasing);
  };
  const kickEasing = () => {
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(stepEasing);
  };

  const setEv = (raw: number) => {
    if (!evRange) return;
    evTarget.current = Math.min(evRange.max, Math.max(evRange.min, raw));
    kickEasing();
  };

  const setZoomValue = (raw: number) => {
    zoomTarget.current = Math.min(zoomRange.max, Math.max(zoomRange.min, raw));
    kickEasing();
  };

  const toggleTorch = async () => {
    const next = !torch;
    if (trackRef.current && (await applyOne(trackRef.current, { torch: next }))) setTorch(next);
  };

  const focusAt = async (u: number, v: number) => {
    const key = Date.now();
    setFocusPt({ key, x: u * 100, y: v * 100, state: "busy" });
    const track = trackRef.current;
    const c = capsRef.current;
    const p = toVideoPoint(u, v);
    const ok = track && c ? await focusOnce(track, c, p.x, p.y) : false;
    loop.current.lastAutoFocus = nowMs();
    setFocusPt((cur) => (cur?.key === key ? { ...cur, state: ok ? "done" : "none" } : cur));
  };

  const nextLens = () => {
    if (lenses.length < 2) return;
    const i = lenses.findIndex((d) => d.deviceId === deviceId);
    const next = lenses[(i + 1) % lenses.length];
    if (!next) return;
    saveLens(next.deviceId);
    void start(next.deviceId);
  };

  // ---------- touch: tap to focus, pinch to zoom, drag up or down for exposure ----------

  const fromControl = (e: React.PointerEvent) =>
    (e.target as Element).closest("[data-ctl]") !== null;

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== "live" || fromControl(e)) return;
    setPanel(null);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
    const g = gesture.current;
    if (pointers.current.size === 1) {
      g.mode = "tap";
      g.startX = e.clientX;
      g.startY = e.clientY;
      g.startT = nowMs();
      g.startEv = evTarget.current;
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      g.mode = "pinch";
      g.startDist = Math.max(1, Math.hypot(a!.x - b!.x, a!.y - b!.y));
      g.startZoom = zoomTarget.current;
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (g.mode === "pinch" && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      const v = g.startZoom * (dist / g.startDist);
      setZoomValue(v);
      showHud(`Zoom ${Math.min(zoomRange.max, Math.max(zoomRange.min, v)).toFixed(1)}x`);
      return;
    }
    if (g.mode === "tap") {
      const dy = g.startY - e.clientY;
      const dx = e.clientX - g.startX;
      if (Math.abs(dy) > DRAG_PX && Math.abs(dy) > Math.abs(dx)) g.mode = "ev";
    }
    if (g.mode === "ev" && evRange) {
      const height = e.currentTarget.getBoundingClientRect().height || 1;
      const span = evRange.max - evRange.min;
      const v = Math.min(
        evRange.max,
        Math.max(evRange.min, g.startEv + ((g.startY - e.clientY) / (height * 0.6)) * span),
      );
      lastUserEv.current = nowMs();
      setEv(v);
      showHud(`EV ${fmtEv(clampToRange(v, evRange))}`);
    }
  };

  /** Put exposure and zoom back to where they start. */
  const resetView = () => {
    const range = capsRef.current?.exposureCompensation;
    if (range) {
      evTarget.current = clampToRange(DEFAULT_EXPOSURE_BIAS, range);
      lastUserEv.current = nowMs();
    }
    zoomTarget.current = 1;
    kickEasing();
    setPanel(null);
    showHud("Reset");
  };

  const endPointer = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const g = gesture.current;
    if (
      !cancelled &&
      g.mode === "tap" &&
      pointers.current.size === 0 &&
      nowMs() - g.startT < TAP_MS
    ) {
      const now = nowMs();
      const prev = lastTap.current;
      if (
        prev &&
        now - prev.t < DOUBLE_TAP_MS &&
        Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < DOUBLE_TAP_PX
      ) {
        // Double tap: back to the default exposure and 1x zoom.
        lastTap.current = null;
        resetView();
      } else {
        lastTap.current = { t: now, x: e.clientX, y: e.clientY };
        const r = e.currentTarget.getBoundingClientRect();
        void focusAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      }
    }
    g.mode = "none";
  };

  // ---------- photos ----------

  /** Run one still photo through the same band finder and recogniser. */
  const processStill = async (blob: Blob) => {
    setMessage("");
    setBusyStill(true);
    loop.current.busy = true; // keep the live loop from sending while the photo is read
    const gen = generation.current;
    try {
      const frame = await blobToFrame(blob);
      const band = findBand(frame);
      if (!band) {
        setMessage(
          "No red Student ID band in the photo. Keep the whole front of the card in view.",
        );
        return;
      }
      const result = await post(band, gen);
      if (!result) return;
      if (result.confident) {
        addScan(result.value, result.meanProb, "Photo");
      } else {
        setMessage(
          `Not sure about that one${result.value ? ` (${result.value})` : ""}. Retake it with less glare and the band in focus.`,
        );
      }
    } catch {
      setMessage("The photo could not be processed.");
    } finally {
      loop.current.busy = false;
      setBusyStill(false);
    }
  };

  const takePhoto = async () => {
    const track = trackRef.current;
    if (!track) return;
    setBusyStill(true);
    try {
      await processStill(await takeStill(track));
    } catch {
      setMessage("This browser could not take a photo from the live camera. Use the camera app.");
      setBusyStill(false);
    }
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) await processStill(file);
  };

  // ---------- view ----------

  const live = phase === "live";
  const on = live || phase === "starting";
  const latest = scans[0] ?? null;

  const GESTURES = "Pinch to zoom. Drag up or down for exposure. Tap to focus.";
  const prompt =
    phase === "starting"
      ? "Opening the camera."
      : phase === "paused"
        ? "Paused to save battery. Resume when the next card is ready."
        : phase === "error"
          ? "The camera is off."
          : !live
            ? "Start the camera, then show Student IDs one after another."
            : cooling && latest
              ? latest.repeatOf
                ? `${latest.value} was already scanned at ${latest.repeatOf}.`
                : `Read ${latest.value}.`
              : holding
                ? "Got it. Show the next card."
                : GESTURES;

  const statusState: "waiting" | "reading" = reading ? "reading" : "waiting";
  const unique = new Set(scans.map((x) => x.value)).size;
  const scrollToResults = () =>
    document.getElementById("sx-session")?.scrollIntoView({ behavior: "smooth", block: "start" });
  const scrollToCamera = () => window.scrollTo({ top: 0, behavior: "smooth" });
  const canFocus = (caps?.focusModes.length ?? 0) > 0;

  const camera = (
    <section className="sx-col-camera" aria-label="Camera">
      {mode !== "barcode" && (
        <div className="sx-engine-controls">
          <p className="sx-engine-note">
            Server processing. Cropped Student ID images are uploaded.
          </p>
          {recognition.load && (
            <EngineLoad pct={recognition.load.pct} stage={recognition.load.stage} compact />
          )}
          {recognition.notice && (
            <p className="sx-alert" role="status">
              {recognition.notice}
            </p>
          )}
        </div>
      )}
      <div
        ref={wellRef}
        style={ratio ? ({ "--ratio": String(ratio) } as React.CSSProperties) : undefined}
        className={`sx-well${on ? " is-on" : ""}${cooling ? " is-read" : ""}${embedded ? " is-embedded" : ""}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => endPointer(e, false)}
        onPointerCancel={(e) => endPointer(e, true)}
        data-ascii="skip"
      >
        {!embedded && (
          <div className="sx-bar">
            <div className="sx-brand">
              <span className="sx-eyebrow">RVCE Attendance</span>
              <h1 className="sx-title">Student ID scan</h1>
            </div>
            <div className="sx-bar-right" data-ctl>
              <button
                type="button"
                className="sx-theme"
                onClick={toggleTheme}
                aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              >
                {isDark ? <SunIcon size={18} aria-hidden /> : <MoonIcon size={18} aria-hidden />}
              </button>
            </div>
          </div>
        )}

        <div ref={stageRef} className="sx-stage">
          <CameraPreview
            ref={videoRef}
            className="sx-video"
            hidden={!on}
            aria-label="Camera preview. Tap to focus, pinch to zoom, drag up or down for exposure."
          />
          <canvas ref={overlayRef} className="sx-overlay" hidden={!live} aria-hidden="true" />
        </div>
        {live && (
          <div className="sx-reticle" aria-hidden="true">
            {mode === "ocr" && <span className="sx-guide" />}
            {mode === "barcode" && <span className="sx-guide is-barcode" />}
          </div>
        )}
        {!embedded && <FocusRing point={focusPt} />}

        <AnimatePresence>
          {hud && (
            <motion.p
              key="hud"
              className="sx-hud"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
              aria-hidden="true"
            >
              {hud}
            </motion.p>
          )}
        </AnimatePresence>

        <CameraTag
          scan={live && !panel && cooling ? latest : null}
          reading={live && !panel && statusState === "reading"}
        />

        {live && !embedded && (
          <button
            type="button"
            className="sx-down"
            data-ctl
            onClick={() => scrollToResults()}
            aria-label={`Scroll down to the scanned cards${scans.length ? `, ${scans.length} so far` : ""}`}
          >
            <CaretDownIcon size={16} weight="bold" aria-hidden />
            <span>{unique}</span>
          </button>
        )}

        {live && caps && !embedded && (
          <CameraDock
            panel={panel}
            onPanel={setPanel}
            exposure={exposure}
            evRange={evRange}
            onEv={(v) => {
              lastUserEv.current = nowMs();
              setEv(v);
            }}
            canFocus={canFocus}
            onRefocus={() => void focusAt(0.5, 0.5)}
            torch={torch}
            canTorch={caps.torch}
            onTorch={() => void toggleTorch()}
            zoom={zoom}
            zoomRange={zoomRange}
            onZoom={setZoomValue}
            lensCount={lenses.length}
            onLens={nextLens}
          />
        )}

        <AnimatePresence>
          {!live && (
            <motion.div
              key="cover"
              className="sx-off"
              initial={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45 }}
            >
              <AsciiSkeleton
                variant="terminal"
                rows={40}
                width="100%"
                height="100%"
                animate={false}
                className="sx-off-glyphs"
                aria-hidden="true"
              />
              <p className="sx-off-text">
                <CameraIcon size={18} weight="regular" aria-hidden />
                {phase === "starting"
                  ? "Opening camera"
                  : phase === "paused"
                    ? "Paused"
                    : "Camera off"}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <p className="sx-prompt" role="status" aria-live="polite">
        <span className="sx-prompt-mark" aria-hidden="true">
          &gt;
        </span>
        <span>
          {prompt}
          <span className="sx-caret" aria-hidden="true" />
        </span>
      </p>
      {timingOn && (
        <p className="sx-timing" aria-hidden="true">
          {recognition.engine ?? recognition.choice} · find {timing?.find ?? "-"} ms
        </p>
      )}
      {message && (
        <p className="sx-alert" role="alert">
          <WarningIcon size={16} weight="bold" aria-hidden />
          {message}
        </p>
      )}

      <div className="sx-actions">
        {on ? (
          <button
            type="button"
            className="sx-primary"
            onClick={() => {
              stop();
              setPhase("paused");
            }}
          >
            <PauseIcon size={18} weight="fill" aria-hidden />
            Pause
          </button>
        ) : (
          <button type="button" className="sx-primary" onClick={() => void start()}>
            <ScanIcon size={18} weight="bold" aria-hidden />
            {phase === "paused" ? "Resume scanning" : "Start scanning"}
          </button>
        )}
        {live && mode !== "barcode" && imageCaptureSupported() && (
          <button
            type="button"
            className="sx-tool"
            onClick={() => void takePhoto()}
            disabled={busyStill}
          >
            <ApertureIcon size={20} weight="regular" aria-hidden />
            <span>{busyStill ? "Reading" : "Photo"}</span>
          </button>
        )}
        {!embedded && (
          <label className="sx-tool sx-file">
            <CameraIcon size={20} weight="regular" aria-hidden />
            <span>Camera app</span>
            <input type="file" accept="image/*" capture="environment" onChange={onFile} />
          </label>
        )}
      </div>
    </section>
  );

  if (embedded) return <MotionConfig reducedMotion="user">{camera}</MotionConfig>;

  return (
    <MotionConfig reducedMotion="user">
      <div className="sx" data-phase={phase} data-theme={theme ?? undefined}>
        <main className="sx-main">
          {camera}
          <div className="sx-col-side">
            <SessionList scans={scans} onClear={clearSession} onTop={scrollToCamera} />
            <p className="sx-foot">
              Test page. Only the cropped Student ID band is read, on this phone when possible.
              Nothing is stored.
            </p>
          </div>
        </main>
      </div>
    </MotionConfig>
  );
}

export function StandaloneScanTest() {
  const cameraSession = useCameraSession();
  return <ScanTest cameraSession={cameraSession} />;
}
