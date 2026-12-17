"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { KeyIcon, PlusIcon, ProhibitIcon, CheckCircleIcon } from "@phosphor-icons/react";
import { Button } from "@/features/faculty-ui/button";
import { SheetDrawer } from "@/features/faculty-ui/drawer";
import { RosterDialog, useDialogClose } from "@/features/students/roster-dialog";
import { ALLOWED_DEPARTMENTS } from "@/lib/college-fields";

export interface FacultyProfileItem {
  id: string;
  email: string;
  fullName: string;
  employeeId: string | null;
  department: string | null;
}

export interface FacultyAccountItem extends FacultyProfileItem {
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

function AddFacultyForm({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const data = new FormData(event.currentTarget);
    const payload = {
      email: String(data.get("email") ?? "").trim(),
      fullName: String(data.get("fullName") ?? "").trim(),
      employeeId: String(data.get("employeeId") ?? "").trim() || null,
      department: String(data.get("department") ?? "").trim() || null,
      password: String(data.get("password") ?? ""),
    };

    busy.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/v1/faculty/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Could not add faculty account.");
      onDone();
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add faculty account.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <form className="website-form" onSubmit={submit}>
      <label>
        Full name
        <input
          name="fullName"
          type="text"
          required
          maxLength={120}
          placeholder="e.g. Dr. Ramesh Rao"
        />
      </label>
      <label>
        College email
        <input name="email" type="email" required maxLength={254} placeholder="name@rvce.edu.in" />
      </label>
      <div className="website-form-row">
        <label>
          Employee ID
          <input name="employeeId" type="text" maxLength={32} placeholder="e.g. RVCE-FAC-012" />
        </label>
        <label>
          Department
          <select name="department" defaultValue="">
            <option value="">Select department</option>
            {ALLOWED_DEPARTMENTS.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Temporary password (min 8 characters)
        <input name="password" type="password" required minLength={8} maxLength={128} />
      </label>
      {error && (
        <p className="website-error" role="alert">
          {error}
        </p>
      )}
      <div className="website-inline-actions">
        <Button type="submit" variant="primary" icon={PlusIcon} disabled={pending} busy={pending}>
          {pending ? "Creating…" : "Create faculty account"}
        </Button>
      </div>
    </form>
  );
}

function ResetFacultyPasswordDialog({
  account,
  onDone,
}: {
  account: FacultyAccountItem;
  onDone: () => void;
}) {
  const close = useDialogClose();
  const router = useRouter();
  const [newPassword, setNewPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/faculty/accounts/${account.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Could not reset password.");
      onDone();
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not reset password.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="website-form" onSubmit={submit}>
      <p className="website-muted">
        Set a new password for {account.fullName} ({account.email}). Active sessions for that
        faculty member will be signed out immediately.
      </p>
      <label>
        New password (min 8 characters)
        <input
          type="password"
          required
          minLength={8}
          maxLength={128}
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
        />
      </label>
      {error && (
        <p className="website-error" role="alert">
          {error}
        </p>
      )}
      <div className="roster-dialog-actions">
        <Button type="button" onClick={close}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" icon={KeyIcon} disabled={pending} busy={pending}>
          Save new password
        </Button>
      </div>
    </form>
  );
}

export function FacultySettingsClient({
  currentFaculty,
  accounts,
}: {
  currentFaculty: FacultyProfileItem;
  accounts: FacultyAccountItem[];
}) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwPending, setPwPending] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState("");

  const [accountError, setAccountError] = useState("");
  const [accountMessage, setAccountMessage] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<{
    account: FacultyAccountItem;
    trigger: HTMLButtonElement;
  } | null>(null);

  async function submitPasswordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPwError("");
    setPwSuccess("");
    if (newPassword.length < 8) {
      setPwError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("New password and confirmation do not match.");
      return;
    }
    setPwPending(true);
    try {
      const response = await fetch("/api/v1/faculty/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Could not change password.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwSuccess("Password updated. Your session has been refreshed cleanly.");
    } catch (cause) {
      setPwError(cause instanceof Error ? cause.message : "Could not change password.");
    } finally {
      setPwPending(false);
    }
  }

  async function toggleEnabled(account: FacultyAccountItem) {
    if (busyId) return;
    setBusyId(account.id);
    setAccountError("");
    setAccountMessage("");
    try {
      const response = await fetch(`/api/v1/faculty/accounts/${account.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !account.enabled }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Could not update faculty access.");
      setAccountMessage(
        account.enabled
          ? `Disabled faculty access for ${account.fullName}.`
          : `Re-enabled faculty access for ${account.fullName}.`,
      );
      router.refresh();
    } catch (cause) {
      setAccountError(cause instanceof Error ? cause.message : "Could not update faculty access.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="stack-grid">
      <section className="website-panel stack-grid">
        <div>
          <h2>Signed-in faculty profile</h2>
          <p className="website-muted">Account details currently active in this browser session.</p>
        </div>
        <dl className="event-meta">
          <div>
            <dt>Name</dt>
            <dd>{currentFaculty.fullName}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{currentFaculty.email}</dd>
          </div>
          <div>
            <dt>Employee ID</dt>
            <dd>{currentFaculty.employeeId ?? "Not set"}</dd>
          </div>
          <div>
            <dt>Department</dt>
            <dd>{currentFaculty.department ?? "Not set"}</dd>
          </div>
        </dl>
      </section>

      <section className="website-panel stack-grid">
        <div>
          <h2>Change my password</h2>
          <p className="website-muted">
            Rotates your faculty password immediately and invalidates older sessions.
          </p>
        </div>
        <form className="website-form" onSubmit={submitPasswordChange}>
          <label>
            Current password
            <input
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </label>
          <div className="website-form-row">
            <label>
              New password (min 8 chars)
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
              />
            </label>
            <label>
              Confirm new password
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
              />
            </label>
          </div>
          {pwError && (
            <p className="website-error" role="alert">
              {pwError}
            </p>
          )}
          {pwSuccess && (
            <p className="website-status" role="status">
              {pwSuccess}
            </p>
          )}
          <div>
            <Button
              type="submit"
              variant="primary"
              icon={KeyIcon}
              disabled={pwPending}
              busy={pwPending}
            >
              {pwPending ? "Updating…" : "Update password"}
            </Button>
          </div>
        </form>
      </section>

      <section className="website-panel stack-grid">
        <div className="website-toolbar">
          <div>
            <h2>Faculty accounts ({accounts.length})</h2>
            <p className="website-muted">
              Add instructors, reset faculty passwords, or disable access when needed.
            </p>
          </div>
          <SheetDrawer
            trigger="Add faculty"
            icon={PlusIcon}
            title="Add faculty account"
            description="Create a database-backed instructor account for RVCE College Attendance."
          >
            {(close) => (
              <AddFacultyForm
                onDone={() => {
                  setAccountMessage("Created new faculty account.");
                  close();
                }}
              />
            )}
          </SheetDrawer>
        </div>

        {accountError && (
          <p className="website-error" role="alert">
            {accountError}
          </p>
        )}
        {accountMessage && (
          <p className="website-status" role="status">
            {accountMessage}
          </p>
        )}

        <div
          className="website-table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Faculty accounts"
        >
          <table className="website-table">
            <thead>
              <tr>
                <th scope="col">Faculty member</th>
                <th scope="col">Email</th>
                <th scope="col">Department &amp; ID</th>
                <th scope="col">Access</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((account) => {
                const isSelf = account.id === currentFaculty.id;
                return (
                  <tr key={account.id}>
                    <td>
                      {account.fullName}
                      {isSelf && <small>Current session</small>}
                    </td>
                    <td>{account.email}</td>
                    <td>
                      {account.department ?? "Not set"}
                      <small>{account.employeeId ?? "No employee ID"}</small>
                    </td>
                    <td>
                      <span
                        className={`event-badge ${account.enabled ? "event-badge-open" : "event-badge-closed"}`}
                      >
                        {account.enabled ? "Enabled" : "Disabled"}
                      </span>
                    </td>
                    <td>
                      {isSelf ? (
                        <span className="website-muted">Manage above</span>
                      ) : (
                        <div className="website-inline-actions">
                          <Button
                            type="button"
                            icon={KeyIcon}
                            disabled={busyId === account.id}
                            onClick={(event) => {
                              setAccountError("");
                              setResetTarget({ account, trigger: event.currentTarget });
                            }}
                          >
                            Reset password
                          </Button>
                          <Button
                            type="button"
                            variant={account.enabled ? "danger-quiet" : "secondary"}
                            icon={account.enabled ? ProhibitIcon : CheckCircleIcon}
                            disabled={busyId === account.id}
                            onClick={() => void toggleEnabled(account)}
                          >
                            {account.enabled ? "Disable" : "Enable"}
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {resetTarget && (
        <RosterDialog
          title={`Reset password — ${resetTarget.account.fullName}`}
          label={`Reset password for ${resetTarget.account.fullName}`}
          onCancel={() => setResetTarget(null)}
          returnFocus={resetTarget.trigger}
        >
          <ResetFacultyPasswordDialog
            account={resetTarget.account}
            onDone={() => {
              setAccountMessage(`Password reset for ${resetTarget.account.fullName}.`);
              setResetTarget(null);
            }}
          />
        </RosterDialog>
      )}
    </div>
  );
}
