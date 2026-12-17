"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyDefaults,
  findAutofocusCamera,
  readCaps,
  type CameraCaps,
} from "@/features/student-id-ocr/camera";

export interface CameraLease {
  stream: MediaStream;
  track: MediaStreamTrack;
  caps: CameraCaps;
  devices: MediaDeviceInfo[];
  deviceId: string;
}

export interface CameraSession {
  stream: MediaStream | null;
  track: MediaStreamTrack | null;
  caps: CameraCaps | null;
  devices: MediaDeviceInfo[];
  deviceId: string;
  start: (deviceId?: string, fallbackToDefault?: boolean) => Promise<CameraLease>;
  stop: () => void;
}

export function useCameraSession(): CameraSession {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);
  const [caps, setCaps] = useState<CameraCaps | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const streamRef = useRef<MediaStream | null>(null);
  const generation = useRef(0);
  const autofocusProbed = useRef(false);
  const startRef = useRef<CameraSession["start"] | null>(null);

  const stop = useCallback(() => {
    generation.current += 1;
    streamRef.current?.getTracks().forEach((cameraTrack) => cameraTrack.stop());
    streamRef.current = null;
    setStream(null);
    setTrack(null);
    setCaps(null);
  }, []);

  const start = useCallback(
    async (requestedDeviceId?: string, fallbackToDefault = true): Promise<CameraLease> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("This browser cannot open the camera here. Camera access needs HTTPS.");
      }

      const generationId = ++generation.current;
      streamRef.current?.getTracks().forEach((cameraTrack) => cameraTrack.stop());
      streamRef.current = null;
      setStream(null);
      setTrack(null);
      setCaps(null);

      const size = { width: { ideal: 1920 }, height: { ideal: 1080 } };
      const request = (id?: string) =>
        navigator.mediaDevices.getUserMedia({
          video: id
            ? { deviceId: { exact: id }, ...size }
            : { facingMode: { ideal: "environment" }, ...size },
          audio: false,
        });

      let selectedDeviceId = requestedDeviceId;
      let cameraStream: MediaStream;
      try {
        cameraStream = await request(selectedDeviceId);
      } catch (error) {
        if (!selectedDeviceId || !fallbackToDefault) throw error;
        selectedDeviceId = undefined;
        cameraStream = await request();
      }

      if (generationId !== generation.current) {
        cameraStream.getTracks().forEach((cameraTrack) => cameraTrack.stop());
        throw new DOMException("Camera request was superseded.", "AbortError");
      }

      const cameraTrack = cameraStream.getVideoTracks()[0];
      if (!cameraTrack) {
        cameraStream.getTracks().forEach((streamTrack) => streamTrack.stop());
        throw new Error("No video track is available.");
      }
      const cameraCaps = readCaps(cameraTrack);
      const activeDeviceId = cameraTrack.getSettings().deviceId ?? selectedDeviceId ?? "";

      if (
        !selectedDeviceId &&
        !autofocusProbed.current &&
        cameraCaps.focusModes.length > 0 &&
        !cameraCaps.focusModes.includes("continuous")
      ) {
        autofocusProbed.current = true;
        cameraStream.getTracks().forEach((streamTrack) => streamTrack.stop());
        const autofocusDeviceId = await findAutofocusCamera(activeDeviceId);
        if (generationId !== generation.current) {
          throw new DOMException("Camera request was superseded.", "AbortError");
        }
        const restart = startRef.current;
        if (!restart) throw new Error("The camera session could not be restarted.");
        return restart(autofocusDeviceId || activeDeviceId || undefined, true);
      }

      await applyDefaults(cameraTrack, cameraCaps);
      if (generationId !== generation.current) {
        cameraStream.getTracks().forEach((streamTrack) => streamTrack.stop());
        throw new DOMException("Camera request was superseded.", "AbortError");
      }

      let availableDevices: MediaDeviceInfo[] = [];
      try {
        availableDevices = (await navigator.mediaDevices.enumerateDevices()).filter(
          (camera) => camera.kind === "videoinput",
        );
      } catch {
        // Some browsers withhold camera labels or device lists; keep the active camera usable.
      }

      if (generationId !== generation.current) {
        cameraStream.getTracks().forEach((cameraTrack) => cameraTrack.stop());
        throw new DOMException("Camera request was superseded.", "AbortError");
      }
      streamRef.current = cameraStream;
      setStream(cameraStream);
      setTrack(cameraTrack);
      setCaps(cameraCaps);
      setDevices(availableDevices);
      setDeviceId(activeDeviceId);
      cameraTrack.addEventListener(
        "ended",
        () => {
          if (generationId === generation.current) stop();
        },
        { once: true },
      );

      return {
        stream: cameraStream,
        track: cameraTrack,
        caps: cameraCaps,
        devices: availableDevices,
        deviceId: activeDeviceId,
      };
    },
    [stop],
  );

  useEffect(() => {
    startRef.current = start;
  }, [start]);

  useEffect(() => stop, [stop]);

  return { stream, track, caps, devices, deviceId, start, stop };
}
