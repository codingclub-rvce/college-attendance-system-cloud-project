"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { RosterDialog, useDialogClose } from "@/features/students/roster-dialog";
import { Button } from "@/features/faculty-ui/button";
import { SignOutIcon, XIcon } from "@phosphor-icons/react";

export function LoginForm({ nextPath = "/faculty" }: { nextPath?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/v1/faculty/session/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      if (!response.ok) {
        const body: { error?: { message?: string } } = await response.json();
        setMessage(body.error?.message ?? "Sign-in failed. Try again.");
        return;
      }
      router.replace(nextPath);
      router.refresh();
    } catch {
      setMessage("Could not reach the sign-in service. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="website-form" onSubmit={submit}>
      <label htmlFor="email">Faculty email</label>
      <input
        id="email"
        name="email"
        type="email"
        placeholder="faculty@rvce.edu.in"
        autoComplete="username"
        required
        maxLength={128}
      />
      <label htmlFor="password">Password</label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        maxLength={256}
      />
      {message ? (
        <p className="website-error" role="alert">
          {message}
        </p>
      ) : null}
      <Button variant="primary" className="btn-block" type="submit" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

export function SignOutButton() {
  const router = useRouter();
  const busy = useRef(false);
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  function close() {
    setTrigger(null);
    setMessage("");
  }

  async function signOut() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/v1/faculty/session/logout", { method: "POST" });
      if (!response.ok) {
        setMessage("Sign-out could not be confirmed. Try again.");
        return;
      }
      close();
      router.replace("/faculty/login");
      router.refresh();
    } catch {
      setMessage("Sign-out could not be confirmed. Check your connection and try again.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <div className="signout-area">
      <Button
        variant="danger-quiet"
        type="button"
        icon={SignOutIcon}
        fx="right"
        onClick={(event) => setTrigger(event.currentTarget)}
      >
        Sign out
      </Button>
      {trigger && (
        <RosterDialog
          title="Sign out?"
          label="Confirm sign-out"
          onCancel={close}
          disabled={pending}
          returnFocus={trigger}
          tone="danger"
        >
          <div className="website-form">
            <p>You’ll need to sign in again to access the faculty portal.</p>
            {message && (
              <p className="website-error" role="alert">
                {message}
              </p>
            )}
            <div className="website-scanner-actions">
              <CancelButton disabled={pending} />
              <Button
                variant="danger"
                type="button"
                icon={SignOutIcon}
                fx="right"
                busy={pending}
                onClick={signOut}
                disabled={pending}
              >
                {pending ? "Signing out…" : "Confirm sign out"}
              </Button>
            </div>
          </div>
        </RosterDialog>
      )}
    </div>
  );
}

function CancelButton({ disabled }: { disabled: boolean }) {
  const close = useDialogClose();
  return (
    <Button type="button" icon={XIcon} fx="spin" onClick={close} disabled={disabled}>
      Cancel
    </Button>
  );
}
