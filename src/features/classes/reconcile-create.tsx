"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { z } from "zod";
import { RefreshIconButton } from "@/app/faculty/refresh-icon-button";

const ClassList = z.object({
  items: z.array(z.object({ id: z.guid(), title: z.string(), startsAt: z.string().datetime() })),
  nextCursor: z.string().max(512).nullable(),
});

export function ReconcileCreate({ onReviewed }: { onReviewed: () => void }) {
  const [classes, setClasses] = useState<z.infer<typeof ClassList>["items"] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);

  async function refresh(cursor?: string) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setReviewed(false);
    setError("");
    if (!cursor) {
      setClasses(null);
      setNextCursor(null);
    }
    try {
      const query = new URLSearchParams({ limit: "100", ...(cursor ? { cursor } : {}) });
      const response = await fetch(`/api/v1/faculty/classes?${query}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error?.message ?? "The class list is unavailable.");
      const list = ClassList.safeParse(body?.data);
      if (!list.success) {
        throw new Error("The class list could not be confirmed. Refresh it again.");
      }
      setClasses((previous) => [
        ...new Map(
          [...(cursor ? (previous ?? []) : []), ...list.data.items].map((item) => [item.id, item]),
        ).values(),
      ]);
      setNextCursor(list.data.nextCursor);
    } catch (cause) {
      setClasses(null);
      setError(
        cause instanceof Error ? cause.message : "The class list is unavailable. Try again.",
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <section className="website-panel website-form" aria-label="Unconfirmed class creation">
      <h2>Creation unconfirmed</h2>
      <p>
        The class session may already have been saved. Refresh and review the class list before
        creating another session.
      </p>
      <RefreshIconButton
        label="Refresh class list"
        pending={pending}
        onClick={() => void refresh()}
      />
      {classes && (
        <>
          {classes.length ? (
            <ul>
              {classes.map((item) => (
                <li key={item.id}>
                  <Link
                    className="website-link"
                    href={`/faculty/classes/${item.id}/edit`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {item.title}
                  </Link>{" "}
                  · {new Date(item.startsAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}{" "}
                  IST
                </li>
              ))}
            </ul>
          ) : (
            <p>No current classes were returned.</p>
          )}
          {nextCursor && (
            <button
              className="sx-secondary website-action"
              type="button"
              disabled={pending}
              onClick={() => void refresh(nextCursor)}
            >
              Load more classes
            </button>
          )}
          <label>
            <span>
              <input
                className="website-confirm-checkbox"
                type="checkbox"
                checked={reviewed}
                disabled={pending}
                onChange={(event) => setReviewed(event.target.checked)}
              />{" "}
              I reviewed the class list and want to create a separate class session.
            </span>
          </label>
          <button
            className="sx-secondary website-action"
            type="button"
            disabled={!reviewed || pending}
            onClick={onReviewed}
          >
            Continue editing
          </button>
        </>
      )}
      {error && (
        <p className="website-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
