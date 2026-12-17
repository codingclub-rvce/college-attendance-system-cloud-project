"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowCounterClockwiseIcon,
  FunnelSimpleIcon,
  MagnifyingGlassIcon,
  XIcon,
} from "@phosphor-icons/react";
import { Button, ButtonLink } from "./button";
import { SideDrawer } from "./drawer";

export interface FilterChip {
  label: string;
  href: string;
}

/**
 * Search bar, a Filters button that opens a right-hand drawer, and removable chips for what is
 * applied. Applying pushes the new query to the router, so the page changes without a reload.
 */
export function FilterBar({
  path,
  keep,
  applied,
  query,
  placeholder,
  searchLabel,
  chips,
  clearHref,
  extra,
  children,
}: {
  path: string;
  /** Params that survive every change, such as the student roster view. */
  keep: Record<string, string>;
  /** Applied filters other than the search text. */
  applied: Record<string, string>;
  query: string;
  placeholder: string;
  searchLabel: string;
  chips: FilterChip[];
  clearHref: string;
  /** Extra buttons next to Filters, such as an export drawer. */
  extra?: ReactNode;
  /** The filter fields shown in the drawer. */
  children: ReactNode;
}) {
  const router = useRouter();
  const formId = useId();
  const [text, setText] = useState(query);

  function go(values: Iterable<[string, FormDataEntryValue]>) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(keep)) if (value) params.set(key, value);
    for (const [key, value] of values) {
      if (typeof value === "string" && value.trim() && !(key in keep))
        params.set(key, value.trim());
    }
    const trimmed = text.trim();
    if (trimmed) params.set("q", trimmed);
    else params.delete("q");
    params.delete("cursor");
    const qs = params.toString();
    router.push(qs ? `${path}?${qs}` : path);
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    go(Object.entries(applied));
  }

  return (
    <div className="filter-bar">
      <div className="filter-row">
        <form className="search-field" role="search" onSubmit={search}>
          <MagnifyingGlassIcon size={18} aria-hidden />
          <input
            type="search"
            name="q"
            aria-label={searchLabel}
            placeholder={placeholder}
            maxLength={64}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </form>
        <SideDrawer
          title="Filters"
          description="Narrow the list, then show results."
          trigger="Filters"
          icon={FunnelSimpleIcon}
          badge={chips.length}
          footer={(close) => (
            <>
              <ButtonLink
                href={clearHref}
                onClick={close}
                icon={ArrowCounterClockwiseIcon}
                fx="spin"
              >
                Clear all
              </ButtonLink>
              <Button
                variant="primary"
                type="submit"
                form={formId}
                icon={MagnifyingGlassIcon}
                fx="pop"
              >
                Show results
              </Button>
            </>
          )}
        >
          {(close) => (
            <form
              id={formId}
              className="website-form filter-fields"
              onSubmit={(event) => {
                event.preventDefault();
                go(new FormData(event.currentTarget).entries());
                close();
              }}
            >
              {children}
            </form>
          )}
        </SideDrawer>
        {extra}
      </div>
      {chips.length > 0 && (
        <ul className="filter-chips" aria-label="Applied filters">
          {chips.map((chip) => (
            <li key={chip.label}>
              <Link href={chip.href} className="filter-chip" aria-label={`Remove ${chip.label}`}>
                {chip.label}
                <XIcon size={12} weight="bold" aria-hidden />
              </Link>
            </li>
          ))}
          <li>
            <Link href={clearHref} className="filter-clear">
              Clear filters
            </Link>
          </li>
        </ul>
      )}
    </div>
  );
}
