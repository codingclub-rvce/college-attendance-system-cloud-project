"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyIcon, LockSimpleOpenIcon } from "@phosphor-icons/react";
import { CollegeMark } from "@/features/brand/brand";
import { useSxTheme } from "@/features/shared-camera/use-sx-theme";
import "@/features/student-id-ocr/scan.css";
import "@/features/student-verification/verification.css";

export function ScannerUnlockForm({ classId }: { classId: string }) {
  const router = useRouter();
  const { theme } = useSxTheme();
  const busy = useRef(false);
  const [operatorLabel, setOperatorLabel] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    if (!operatorLabel.trim() || !password.trim()) {
      setError("Enter your faculty name/ID and the class scanner password.");
      return;
    }
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/scanner/${classId}/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operatorLabel: operatorLabel.trim(),
          password: password.trim(),
        }),
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(
          body.error?.message ??
            "Could not unlock scanner. Check the password and ensure attendance is open.",
        );
      }
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not unlock class scanner.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <div className="sx verify-theme" data-theme={theme ?? undefined}>
      <div className="sx-main verify-page-shell">
        <header className="verify-bar">
          <div className="sx-brand">
            <CollegeMark size="sm" />
            <div>
              <h1 className="sx-title">Class attendance scanner</h1>
              <p className="sx-sub">Enter class password or sign in with your faculty account</p>
            </div>
          </div>
        </header>

        <form className="verify-panel" onSubmit={submit} noValidate>
          <div className="form-group">
            <label className="input-field-label" htmlFor="operator-label">
              Faculty name or label
            </label>
            <input
              id="operator-label"
              className="text-input"
              type="text"
              maxLength={64}
              placeholder="e.g. Dr. Ananya Rao / Lab TA"
              value={operatorLabel}
              onChange={(event) => setOperatorLabel(event.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="input-field-label" htmlFor="class-password">
              Class password
            </label>
            <input
              id="class-password"
              className="text-input"
              type="password"
              maxLength={128}
              placeholder="Enter password shared by instructor"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>

          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="sx-primary verify-submit" disabled={pending}>
            <LockSimpleOpenIcon size={18} aria-hidden />
            {pending ? "Unlocking…" : "Unlock class scanner"}
          </button>
        </form>

        <footer className="verify-college">
          <p className="verify-footer-note">
            Have a faculty login?{" "}
            <Link
              className="sx-link verify-inline-link"
              href={`/faculty/login?next=${encodeURIComponent(`/scan/${classId}`)}`}
            >
              <KeyIcon size={14} aria-hidden />
              Sign in to scan directly
            </Link>
          </p>
        </footer>
      </div>
    </div>
  );
}
