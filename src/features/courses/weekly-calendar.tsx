"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  CaretLeftIcon,
  CaretRightIcon,
  ListChecksIcon,
  PencilSimpleIcon,
  ScanIcon,
} from "@phosphor-icons/react";
import type { ClassSessionObject, ClassState } from "@/features/classes/contracts";
import { Button, ButtonLink } from "@/features/faculty-ui/button";
import { RosterDialog } from "@/features/students/roster-dialog";
import { ClassScannerPanel } from "@/features/scanner-access/class-scanner-controls";
import { addDaysYmd, todayIstYmd } from "./schedule";
import "./calendar.css";

type CalendarMode = "week" | "month";

const IST_TIME = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

const IST_YMD = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const SHORT_MONTH = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Kolkata",
});

const MONTH_TITLE = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

const FULL_DAY = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "Asia/Kolkata",
});

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

function istYmdOf(iso: string): string {
  return IST_YMD.format(new Date(iso));
}

function mondayOfWeekYmd(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const utc = new Date(Date.UTC(y!, m! - 1, d!));
  const day = utc.getUTCDay(); // 0=Sun..6=Sat
  const delta = day === 0 ? -6 : 1 - day;
  return addDaysYmd(ymd, delta);
}

function monthGridRange(anchorYmd: string): {
  fromYmd: string;
  toYmd: string;
  monthPrefix: string;
} {
  const [y, m] = anchorYmd.split("-").map(Number);
  const firstOfMonth = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
  const lastOfMonth = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  const gridStart = mondayOfWeekYmd(firstOfMonth);
  const endWeekMonday = mondayOfWeekYmd(lastOfMonth);
  const gridEndExclusive = addDaysYmd(endWeekMonday, 7);
  return {
    fromYmd: gridStart,
    toYmd: gridEndExclusive,
    monthPrefix: `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`,
  };
}

function formatClassLabel(item: { title: string; courseCode: string | null }): string {
  if (!item.courseCode) return item.title;
  return item.title.toUpperCase().startsWith(item.courseCode.toUpperCase())
    ? item.title
    : `${item.courseCode} · ${item.title}`;
}

export function WeeklyCalendar({
  initialItems,
  initialWeekStart,
  courses,
}: {
  initialItems: ClassSessionObject[];
  initialWeekStart: string;
  courses: { id: string; code: string; title: string }[];
}) {
  const todayYmd = todayIstYmd();
  const [mode, setMode] = useState<CalendarMode>("week");
  const [anchorYmd, setAnchorYmd] = useState(initialWeekStart);
  const [selectedDay, setSelectedDay] = useState(
    todayYmd >= initialWeekStart && todayYmd < addDaysYmd(initialWeekStart, 7)
      ? todayYmd
      : initialWeekStart,
  );
  const [mobileShowAll, setMobileShowAll] = useState(false);
  const [courseFilter, setCourseFilter] = useState("");
  const [fetchedItems, setFetchedItems] = useState<ClassSessionObject[] | null>(null);
  const [stateOverrides, setStateOverrides] = useState<Record<string, ClassState>>({});
  const [error, setError] = useState("");
  const [selectedClass, setSelectedClass] = useState<ClassSessionObject | null>(null);
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const weekStart = mondayOfWeekYmd(anchorYmd);
  const monthMeta = monthGridRange(anchorYmd);
  const rangeStart = mode === "week" ? weekStart : monthMeta.fromYmd;
  const rangeEnd = mode === "week" ? addDaysYmd(weekStart, 7) : monthMeta.toYmd;
  const initialKey = `week|${initialWeekStart}|${addDaysYmd(initialWeekStart, 7)}|`;
  const queryKey = `${mode}|${rangeStart}|${rangeEnd}|${courseFilter}`;
  const [loadedKey, setLoadedKey] = useState(initialKey);
  const loading = queryKey !== initialKey && queryKey !== loadedKey;
  const baseItems = queryKey === initialKey ? initialItems : (fetchedItems ?? []);
  const items = baseItems.map((c) =>
    stateOverrides[c.id] ? { ...c, state: stateOverrides[c.id]! } : c,
  );

  useEffect(() => {
    if (queryKey === initialKey || queryKey === loadedKey) return;
    let cancelled = false;
    const params = new URLSearchParams({
      from: `${rangeStart}T00:00:00+05:30`,
      to: `${rangeEnd}T00:00:00+05:30`,
      ...(courseFilter ? { courseId: courseFilter } : {}),
    });
    fetch(`/api/v1/faculty/classes?${params}`, { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error?.message ?? "Could not load class calendar.");
        if (!cancelled) {
          setError("");
          setFetchedItems(body.data.items ?? []);
          setLoadedKey(queryKey);
        }
      })
      .catch((cause) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Could not load class calendar.");
          setLoadedKey(queryKey);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [queryKey, initialKey, loadedKey, rangeStart, rangeEnd, courseFilter]);

  function stepRange(direction: -1 | 1) {
    if (mode === "week") {
      const next = addDaysYmd(weekStart, direction * 7);
      setAnchorYmd(next);
      setSelectedDay(next);
    } else {
      const [y, m] = anchorYmd.split("-").map(Number);
      const nextMonth = new Date(Date.UTC(y!, m! - 1 + direction, 1));
      const ymd = `${nextMonth.getUTCFullYear()}-${String(nextMonth.getUTCMonth() + 1).padStart(2, "0")}-01`;
      setAnchorYmd(ymd);
    }
  }

  function jumpToday() {
    const today = todayIstYmd();
    setAnchorYmd(today);
    setSelectedDay(today);
  }

  const byDay = new Map<string, ClassSessionObject[]>();
  for (const item of items) {
    const ymd = istYmdOf(item.startsAt);
    const list = byDay.get(ymd) ?? [];
    list.push(item);
    byDay.set(ymd, list);
  }

  const weekDays = Array.from({ length: 7 }, (_, i) => addDaysYmd(weekStart, i));
  const monthDays: string[] = [];
  for (let d = monthMeta.fromYmd; d < monthMeta.toYmd; d = addDaysYmd(d, 1)) {
    monthDays.push(d);
  }

  const rangeHeading =
    mode === "week"
      ? `${SHORT_MONTH.format(new Date(`${weekStart}T12:00:00+05:30`))} – ${SHORT_MONTH.format(new Date(`${addDaysYmd(weekStart, 6)}T12:00:00+05:30`))}`
      : MONTH_TITLE.format(new Date(`${monthMeta.monthPrefix}-15T12:00:00+05:30`));

  const mobileDays = mobileShowAll ? weekDays : [selectedDay];

  function updateLocalState(classId: string, nextState: ClassState) {
    setStateOverrides((prev) => ({ ...prev, [classId]: nextState }));
    setSelectedClass((prev) =>
      prev && prev.id === classId ? { ...prev, state: nextState } : prev,
    );
  }

  return (
    <section className="calendar-shell" aria-label="Class schedule calendar">
      <div className="calendar-controls">
        <div className="calendar-nav">
          <Button
            type="button"
            className="btn-icon"
            aria-label={mode === "week" ? "Previous week" : "Previous month"}
            onClick={() => stepRange(-1)}
          >
            <CaretLeftIcon size={18} aria-hidden />
          </Button>
          <Button type="button" onClick={jumpToday}>
            Today
          </Button>
          <Button
            type="button"
            className="btn-icon"
            aria-label={mode === "week" ? "Next week" : "Next month"}
            onClick={() => stepRange(1)}
          >
            <CaretRightIcon size={18} aria-hidden />
          </Button>
          <h2 className="calendar-range-label">{rangeHeading}</h2>
        </div>

        <div className="calendar-filters">
          {courses.length > 0 && (
            <select
              aria-label="Filter calendar by course"
              className="calendar-course-select"
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
            >
              <option value="">All courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.title}
                </option>
              ))}
            </select>
          )}

          <div className="tabs" role="tablist" aria-label="Calendar view mode">
            {(["week", "month"] as const).map((view) => (
              <button
                key={view}
                type="button"
                role="tab"
                aria-selected={mode === view}
                data-shown={mode === view ? "true" : undefined}
                className="tab"
                onClick={() => setMode(view)}
              >
                {mode === view && <span className="tab-highlight" aria-hidden />}
                <span className="tab-label">{view === "week" ? "Week" : "Month"}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <p className="website-error" role="alert">
          {error}
        </p>
      )}

      {loading && <p className="website-muted">Updating calendar…</p>}

      {mode === "week" ? (
        <>
          {/* Desktop 7-column weekly grid */}
          <div className="calendar-week-grid">
            {weekDays.map((ymd, index) => {
              const dayItems = byDay.get(ymd) ?? [];
              const dayNum = ymd.slice(8, 10);
              return (
                <div key={ymd} className={`calendar-day-col${ymd === todayYmd ? " is-today" : ""}`}>
                  <header className="calendar-day-head">
                    <span className="calendar-day-name">{WEEKDAY_LABELS[index]}</span>
                    <span className="calendar-day-num">{Number(dayNum)}</span>
                  </header>
                  <div className="calendar-day-list">
                    {dayItems.length === 0 ? (
                      <p className="calendar-empty-day">No classes</p>
                    ) : (
                      dayItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className="calendar-session-chip"
                          data-state={item.state}
                          onClick={() => setSelectedClass(item)}
                        >
                          <span className="calendar-session-top">
                            <span>
                              {mounted
                                ? IST_TIME.format(new Date(item.startsAt))
                                : item.startsAt.slice(11, 16)}
                            </span>
                            <span
                              className="calendar-state-dot"
                              data-state={item.state}
                              title={item.state}
                            />
                          </span>
                          <p className="calendar-session-title">{formatClassLabel(item)}</p>
                          <span className="calendar-session-meta">
                            <span>{item.room ?? "TBA"}</span>
                            <span>
                              {item.presentCount ?? 0}
                              {item.enrolledCount != null ? `/${item.enrolledCount}` : ""} present
                            </span>
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Mobile 7-day selector strip + stacked cards */}
          <div className="calendar-mobile-strip">
            <div className="calendar-day-strip" role="tablist" aria-label="Days of week">
              {weekDays.map((ymd, index) => {
                const count = (byDay.get(ymd) ?? []).length;
                const isSelected = !mobileShowAll && selectedDay === ymd;
                return (
                  <button
                    key={ymd}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`calendar-day-pill${isSelected ? " is-selected" : ""}`}
                    onClick={() => {
                      setMobileShowAll(false);
                      setSelectedDay(ymd);
                    }}
                  >
                    <span>{WEEKDAY_LABELS[index]}</span>
                    <span className="calendar-day-pill-num">{Number(ymd.slice(8, 10))}</span>
                    {count > 0 && <span className="calendar-day-pill-dot" aria-hidden />}
                  </button>
                );
              })}
            </div>

            <div className="report-toolbar">
              <p className="website-muted">
                {mobileShowAll
                  ? "Showing all classes this week"
                  : FULL_DAY.format(new Date(`${selectedDay}T12:00:00+05:30`))}
              </p>
              <button
                type="button"
                className="website-link"
                onClick={() => setMobileShowAll((v) => !v)}
              >
                {mobileShowAll ? "Show selected day" : "Show full week"}
              </button>
            </div>

            <div className="calendar-mobile-cards">
              {mobileDays.flatMap((ymd) => {
                const dayItems = byDay.get(ymd) ?? [];
                if (dayItems.length === 0 && !mobileShowAll) {
                  return [
                    <p key={ymd} className="website-muted">
                      No classes scheduled on {FULL_DAY.format(new Date(`${ymd}T12:00:00+05:30`))}.
                    </p>,
                  ];
                }
                return dayItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="calendar-session-chip"
                    data-state={item.state}
                    onClick={() => setSelectedClass(item)}
                  >
                    <span className="calendar-session-top">
                      <span>
                        {FULL_DAY.format(new Date(item.startsAt))} ·{" "}
                        {IST_TIME.format(new Date(item.startsAt))} –{" "}
                        {IST_TIME.format(new Date(item.endsAt))}
                      </span>
                      <span className="website-badge" data-state={item.state}>
                        {item.state}
                      </span>
                    </span>
                    <p className="calendar-session-title">{formatClassLabel(item)}</p>
                    <span className="calendar-session-meta">
                      <span>Room: {item.room ?? "TBA"}</span>
                      <span>
                        {item.presentCount ?? 0}
                        {item.enrolledCount != null ? `/${item.enrolledCount}` : ""} present
                      </span>
                    </span>
                  </button>
                ));
              })}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="calendar-month-weekdays" aria-hidden>
            {WEEKDAY_LABELS.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
          <div className="calendar-month-grid">
            {monthDays.map((ymd) => {
              const dayItems = byDay.get(ymd) ?? [];
              const outside = !ymd.startsWith(monthMeta.monthPrefix);
              return (
                <div
                  key={ymd}
                  className={`calendar-month-cell${outside ? " is-outside" : ""}${ymd === todayYmd ? " is-today" : ""}`}
                >
                  <span className="calendar-month-num">{Number(ymd.slice(8, 10))}</span>
                  {dayItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="calendar-month-pill"
                      onClick={() => setSelectedClass(item)}
                    >
                      <span className="calendar-state-dot" data-state={item.state} />
                      <span>{item.courseCode ?? item.title}</span>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </>
      )}

      {selectedClass && (
        <RosterDialog
          title={selectedClass.title}
          label={`Class details for ${selectedClass.title}`}
          onCancel={() => setSelectedClass(null)}
        >
          <div className="calendar-dialog-body">
            <dl className="calendar-dialog-meta">
              <div>
                <dt>Schedule (IST)</dt>
                <dd>
                  {FULL_DAY.format(new Date(selectedClass.startsAt))} ·{" "}
                  {IST_TIME.format(new Date(selectedClass.startsAt))} –{" "}
                  {IST_TIME.format(new Date(selectedClass.endsAt))}
                </dd>
              </div>
              <div>
                <dt>Room</dt>
                <dd>{selectedClass.room ?? "TBA"}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  <span className="website-badge" data-state={selectedClass.state}>
                    {selectedClass.state}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Attendance</dt>
                <dd>
                  {selectedClass.presentCount ?? 0}
                  {selectedClass.enrolledCount != null
                    ? ` / ${selectedClass.enrolledCount} enrolled`
                    : " present"}
                </dd>
              </div>
            </dl>

            <div className="scanner-actions">
              <ButtonLink
                variant="primary"
                href={`/scan/${selectedClass.id}`}
                icon={ScanIcon}
                fx="pop"
              >
                Take attendance
              </ButtonLink>
              <ButtonLink
                href={`/faculty/classes/${selectedClass.id}/attendance`}
                icon={ListChecksIcon}
              >
                Attendance list
              </ButtonLink>
              <ButtonLink
                href={`/faculty/classes/${selectedClass.id}/edit`}
                icon={PencilSimpleIcon}
              >
                Edit class
              </ButtonLink>
              {selectedClass.courseId && (
                <ButtonLink href={`/faculty/courses/${selectedClass.courseId}`}>
                  Course &amp; students
                </ButtonLink>
              )}
            </div>

            {selectedClass.state !== "archived" && (
              <ClassScannerPanel
                classId={selectedClass.id}
                state={selectedClass.state}
                onStateChange={(nextState) => updateLocalState(selectedClass.id, nextState)}
              />
            )}
          </div>
        </RosterDialog>
      )}
    </section>
  );
}
