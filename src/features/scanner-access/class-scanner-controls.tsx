"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { Button, ButtonLink } from "@/features/faculty-ui/button";
import { SideDrawer } from "@/features/faculty-ui/drawer";
import type { ClassSessionObject, ClassState } from "@/features/classes/contracts";
import type { ApiResponseError, ApiResponseSuccess } from "@/lib/api/response";
import {
  KeyIcon,
  LockSimpleIcon,
  LockSimpleOpenIcon,
  ProhibitIcon,
  ScanIcon,
} from "@phosphor-icons/react";

type Action = "password" | "custom-password" | "revoke" | "state";

async function read<T>(response: Response): Promise<T> {
  if (response.ok) {
    const result: ApiResponseSuccess<T> = await response.json();
    return result.data;
  }
  const result: ApiResponseError = await response.json();
  throw new Error(result.error.message);
}

export function ClassScannerPanel({
  classId,
  state,
  onStateChange,
}: {
  classId: string;
  state: ClassState;
  onStateChange?: (nextState: ClassState) => void;
}) {
  const router = useRouter();
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [customPassword, setCustomPassword] = useState("");
  const [password, setPassword] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [scanUrl, setScanUrl] = useState(`/scan/${classId}`);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const url = `${window.location.origin}/scan/${classId}`;
    let cancelled = false;
    void QRCode.toDataURL(url, {
      width: 220,
      margin: 2,
      color: { dark: "#111111", light: "#ffffff" },
    })
      .then((dataUrl) => {
        if (!cancelled) {
          setScanUrl(url);
          setQrDataUrl(dataUrl);
        }
      })
      .catch(() => {
        if (!cancelled) setScanUrl(url);
      });
    return () => {
      cancelled = true;
    };
  }, [classId]);

  async function run(action: Action) {
    if (submitting.current) return;
    if (action === "custom-password" && customPassword.trim().length < 4) {
      setError("Enter a class password of at least 4 characters.");
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    if (action === "password" || action === "custom-password") setPassword("");

    const classUrl = `/api/v1/faculty/classes/${classId}`;
    try {
      if (action === "state") {
        const current = await read<{ classSession: ClassSessionObject; editToken: string }>(
          await fetch(classUrl, { cache: "no-store" }),
        );
        if (current.classSession.state !== state) {
          router.refresh();
          setError("The class state changed. Review the updated class before trying again.");
          return;
        }
        const nextState = state === "open" ? "closed" : "open";
        await read(
          await fetch(classUrl, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              "X-Class-Edit-Token": current.editToken,
            },
            body: JSON.stringify({ state: nextState }),
          }),
        );
        setMessage(nextState === "open" ? "Attendance opened." : "Attendance closed.");
        onStateChange?.(nextState);
        router.refresh();
      } else if (action === "revoke") {
        await read(await fetch(`${classUrl}/scanner-access`, { method: "DELETE" }));
        setMessage("External scanner sessions revoked.");
      } else {
        const body =
          action === "custom-password"
            ? JSON.stringify({ password: customPassword.trim() })
            : undefined;
        const access = await read<{ password: string | null }>(
          await fetch(`${classUrl}/scanner-access`, {
            method: "POST",
            ...(body ? { headers: { "Content-Type": "application/json" }, body } : {}),
          }),
        );
        if (access.password) setPassword(access.password);
        if (action === "custom-password") setCustomPassword("");
        setMessage("Class scanner password updated.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not confirm the change.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="scanner-panel">
      <div className="scanner-qr-box">
        {qrDataUrl && (
          <div className="scanner-qr-frame">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt={`QR code for class scanner ${classId}`}
              width={180}
              height={180}
            />
          </div>
        )}
        <div className="scanner-qr-meta">
          <p className="website-muted">
            Scan this QR code from a phone or open the scanner directly as signed-in faculty.
          </p>
          <code className="scanner-qr-url">{scanUrl}</code>
        </div>
      </div>

      <div className="scanner-actions">
        <ButtonLink href={`/scan/${classId}`} variant="primary" icon={ScanIcon} fx="pop">
          Open scanner
        </ButtonLink>
        <Button
          type="button"
          icon={state === "open" ? LockSimpleIcon : LockSimpleOpenIcon}
          fx="pop"
          disabled={busy}
          onClick={() => void run("state")}
        >
          {state === "open" ? "Close attendance" : "Open attendance"}
        </Button>
      </div>

      <div className="website-form scanner-password-box">
        <label>
          Set custom class scanner password (for another phone)
          <div className="scanner-password-row">
            <input
              type="text"
              value={customPassword}
              onChange={(e) => setCustomPassword(e.target.value)}
              placeholder="e.g. CLOUD101"
              maxLength={64}
              disabled={busy}
            />
            <Button
              type="button"
              icon={KeyIcon}
              busy={busy}
              disabled={busy}
              onClick={() => void run("custom-password")}
            >
              Set password
            </Button>
          </div>
        </label>
        <div className="scanner-actions">
          <Button
            type="button"
            icon={KeyIcon}
            fx="wiggle"
            busy={busy}
            disabled={busy}
            onClick={() => void run("password")}
          >
            Generate random code
          </Button>
          <Button
            variant="danger-quiet"
            type="button"
            icon={ProhibitIcon}
            fx="spin"
            disabled={busy}
            onClick={() => void run("revoke")}
          >
            Revoke phone sessions
          </Button>
        </div>
      </div>

      {password && (
        <p className="website-password">
          Active class scanner password <code>{password}</code>
        </p>
      )}
      {error && (
        <p className="website-error" role="alert">
          {error}
        </p>
      )}
      <p className="website-status" role="status">
        {busy ? "Saving…" : message}
      </p>
    </div>
  );
}

export function ClassScannerControls({ classId, state }: { classId: string; state: ClassState }) {
  if (state === "archived") return null;
  return (
    <SideDrawer
      title="Class scanner & QR"
      description="Open the scanner directly or share the QR code and class password with another faculty device."
      trigger="Scanner"
      icon={ScanIcon}
    >
      {() => <ClassScannerPanel classId={classId} state={state} />}
    </SideDrawer>
  );
}
