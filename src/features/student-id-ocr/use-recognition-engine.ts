"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  candidateBackends,
  loadPhoneModel,
  recognizeOnPhone,
  rememberBackendFailure,
  type LoadProgress,
  type PhoneBackend,
  type PhoneModel,
} from "./browser-recognizer";
import type { OcrReading } from "./recognize-core";
import type { BandResult } from "./band-finder";
import type { EngineChoice } from "./recognition-controls";

type Engine = "server" | PhoneBackend;
type Reading = Omit<OcrReading, "rotated">;
const ENGINE_KEY = "sx-engine";

/** Shared by Auto and OCR. Barcode decoding stays entirely on the device. */
export function useRecognitionEngine() {
  const [choice, setChoice] = useState<EngineChoice>("server");
  const [engine, setEngine] = useState<Engine | null>("server");
  const [load, setLoad] = useState<LoadProgress | null>(null);
  const [notice, setNotice] = useState("");
  const selected = useRef<EngineChoice>("server");
  const active = useRef<Engine | null>("server");
  const revision = useRef(0);
  const mounted = useRef(true);
  const resolving = useRef<{ version: number; promise: Promise<Engine | null> } | null>(null);
  const models = useRef<Partial<Record<PhoneBackend, PhoneModel>>>({});

  useEffect(() => {
    revision.current++;
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const resolveEngine = useCallback(async (): Promise<Engine | null> => {
    if (selected.current === "server") return "server";
    if (active.current) return active.current;
    const version = revision.current;
    const current = () => mounted.current && revision.current === version;
    if (resolving.current?.version === version) return resolving.current.promise;
    const promise = (async (): Promise<Engine | null> => {
      for (const backend of candidateBackends()) {
        try {
          const model =
            models.current[backend] ??
            (await loadPhoneModel(backend, (progress) => {
              if (current()) setLoad(progress);
            }));
          if (!current()) return null;
          models.current[backend] = model;
          active.current = backend;
          setEngine(backend);
          return backend;
        } catch {
          if (!current()) return null;
          rememberBackendFailure(backend);
        }
      }
      if (!current()) return null;
      active.current = "server";
      setEngine("server");
      setNotice(
        "Recognition on this phone is unavailable. Using the server; cropped Student ID images are uploaded.",
      );
      return "server";
    })().finally(() => {
      if (current()) {
        resolving.current = null;
        setLoad(null);
      }
    });
    resolving.current = { version, promise };
    return promise;
  }, []);

  const choose = useCallback(
    (value: EngineChoice) => {
      if (value === selected.current) return;
      revision.current++;
      selected.current = value;
      active.current = value === "server" ? "server" : null;
      resolving.current = null;
      setChoice(value);
      setEngine(active.current);
      setLoad(null);
      setNotice("");
      try {
        localStorage.setItem(ENGINE_KEY, value);
      } catch {
        /* Optional preference. */
      }
      if (value === "phone") void resolveEngine();
    },
    [resolveEngine],
  );

  const read = useCallback(
    async (
      band: BandResult,
      isCurrent: () => boolean,
      serverRead: () => Promise<Reading | null>,
    ): Promise<Reading | null> => {
      const version = revision.current;
      const current = () => mounted.current && revision.current === version && isCurrent();
      const backend = await resolveEngine();
      if (!backend || !current()) return null;
      const upload = async () => {
        const result = await serverRead();
        return current() ? result : null;
      };
      if (backend === "server") return upload();
      try {
        const model = models.current[backend];
        if (!model) throw new Error("Phone model unavailable");
        const result = await recognizeOnPhone(model, band.rgb, band.width, !band.oriented);
        return current() ? result : null;
      } catch {
        if (!current()) return null;
        rememberBackendFailure(backend);
        active.current = "server";
        setEngine("server");
        setNotice(
          "Recognition on this phone failed. Using the server; cropped Student ID images are uploaded.",
        );
        return upload();
      }
    },
    [resolveEngine],
  );

  return { choice, engine, load, notice, choose, read };
}
