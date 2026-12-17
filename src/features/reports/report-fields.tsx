"use client";

import * as Popover from "@radix-ui/react-popover";
import * as Select from "@radix-ui/react-select";
import { CalendarBlankIcon, CaretDownIcon, CheckIcon } from "@phosphor-icons/react";
import { DayPicker } from "react-day-picker";
import { useEffect, useId, useRef, useState } from "react";
import "react-day-picker/style.css";
import "./report-fields.css";

type Option = { value: string; label: string };
const optionPrefix = "option:";

type FieldProps = {
  label: string;
  name: string;
  defaultValue: string;
  id?: string;
  required?: boolean;
  onValueChange?: () => void;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
};

function useFieldValue(defaultValue: string) {
  const field = useRef<HTMLDivElement>(null);
  const resetting = useRef(false);
  const [value, setValue] = useState(defaultValue);
  useEffect(() => {
    const form = field.current?.closest("form");
    const reset = () => {
      resetting.current = true;
      setValue(defaultValue);
      queueMicrotask(() => {
        resetting.current = false;
      });
    };
    form?.addEventListener("reset", reset, true);
    return () => form?.removeEventListener("reset", reset, true);
  }, [defaultValue]);
  return { field, value, setValue, resetting };
}

/** Portal menus inside the nearest dialog/drawer layer (or themed wrapper) so modal pointer-events stay interactive. */
function usePortalRoot(field: { current: HTMLElement | null }) {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const capture = () =>
    setRoot(
      field.current?.closest<HTMLElement>(".drawer-content, .roster-dialog, dialog, .website") ??
        null,
    );
  return { root, capture };
}

export function ReportSelect({
  label,
  name,
  defaultValue,
  options,
  onValueChange,
  required,
  ...triggerProps
}: FieldProps & { options: Option[] }) {
  const id = useId();
  const { field, value, setValue, resetting } = useFieldValue(defaultValue);
  const { root, capture } = usePortalRoot(field);
  return (
    <div ref={field} className="report-field">
      <span id={id}>{label}</span>
      <input type="hidden" name={name} value={value} />
      <Select.Root
        value={optionPrefix + value}
        onOpenChange={(open) => open && capture()}
        onValueChange={(next) => {
          setValue(next.slice(optionPrefix.length));
          if (!resetting.current) onValueChange?.();
        }}
      >
        <Select.Trigger
          {...triggerProps}
          className="report-field-trigger"
          aria-labelledby={id}
          aria-required={required}
        >
          <span className="report-field-value">
            <Select.Value />
          </span>
          <Select.Icon asChild>
            <CaretDownIcon size={16} aria-hidden="true" />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal container={root}>
          <Select.Content
            className="report-field-menu report-select-menu"
            position="popper"
            align="start"
            sideOffset={8}
            collisionPadding={12}
            data-lenis-prevent
          >
            <Select.Viewport>
              {options.map((option) => (
                <Select.Item
                  className="report-field-option"
                  key={option.value}
                  value={optionPrefix + option.value}
                >
                  <Select.ItemText>{option.label}</Select.ItemText>
                  <Select.ItemIndicator asChild>
                    <CheckIcon size={16} weight="bold" aria-hidden="true" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}

function localDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(2000, 0, 1, 12);
  date.setFullYear(year!, month! - 1, day!);
  return date.getFullYear() === year && date.getMonth() === month! - 1 && date.getDate() === day
    ? date
    : undefined;
}

function dateValue(date: Date) {
  return [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

const displayDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" });
const istDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const displayDateTime = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
const fullDate = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function todayInIst() {
  const parts = Object.fromEntries(
    istDate.formatToParts(new Date()).map(({ type, value }) => [type, value]),
  );
  return localDate(`${parts.year}-${parts.month}-${parts.day}`)!;
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/** Keeps the chosen row in view inside a scrolling list without moving the page. */
function centerIn(element: HTMLElement | null) {
  const list = element?.parentElement;
  if (!element || !list) return;
  list.scrollTop = element.offsetTop - list.clientHeight / 2 + element.clientHeight / 2;
}

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = Array.from({ length: 60 }, (_, minute) => minute);

function TimeColumns({
  hour,
  minute,
  onChange,
}: {
  hour: number;
  minute: number;
  onChange: (hour: number, minute: number) => void;
}) {
  const pm = hour >= 12;
  const hour12 = hour % 12 || 12;
  const to24 = (h12: number, afternoon: boolean) => (h12 % 12) + (afternoon ? 12 : 0);
  return (
    <div className="time-picker" role="group" aria-label="Time">
      <div className="time-column" aria-label="Hour" role="listbox">
        {HOURS.map((h) => (
          <button
            key={h}
            type="button"
            role="option"
            aria-selected={h === hour12}
            ref={(element) => (h === hour12 ? centerIn(element) : undefined)}
            onClick={() => onChange(to24(h, pm), minute)}
          >
            {String(h).padStart(2, "0")}
          </button>
        ))}
      </div>
      <div className="time-column" aria-label="Minute" role="listbox">
        {MINUTES.map((m) => (
          <button
            key={m}
            type="button"
            role="option"
            aria-selected={m === minute}
            ref={(element) => (m === minute ? centerIn(element) : undefined)}
            onClick={() => onChange(hour, m)}
          >
            {String(m).padStart(2, "0")}
          </button>
        ))}
      </div>
      <div className="time-column time-period" aria-label="AM or PM" role="listbox">
        {(["AM", "PM"] as const).map((label) => (
          <button
            key={label}
            type="button"
            role="option"
            aria-selected={(label === "PM") === pm}
            onClick={() => onChange(to24(hour12, label === "PM"), minute)}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ReportDate({
  label,
  name,
  defaultValue,
  inputType,
  onValueChange,
  notBefore,
  ...inputProps
}: FieldProps & {
  inputType?: "date" | "datetime-local";
  /** Name of another field in the same form; earlier days are disabled. */
  notBefore?: string;
}) {
  const id = useId();
  const { field, value, setValue } = useFieldValue(defaultValue);
  const { root, capture } = usePortalRoot(field);
  const [open, setOpen] = useState(false);
  const [minDay, setMinDay] = useState<Date | undefined>();
  const selected = localDate(value.slice(0, 10));
  const withTime = inputType === "datetime-local";
  const hour = Number(value.slice(11, 13)) || 0;
  const minute = Number(value.slice(14, 16)) || 0;
  function update(next: string) {
    setValue(next);
    onValueChange?.();
  }
  function choose(date?: Date) {
    const time = withTime
      ? `T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
      : "";
    update(date ? dateValue(date) + time : "");
    if (!withTime) setOpen(false);
  }
  function chooseTime(nextHour: number, nextMinute: number) {
    const date = selected ?? todayInIst();
    update(
      `${dateValue(date)}T${String(nextHour).padStart(2, "0")}:${String(nextMinute).padStart(2, "0")}`,
    );
  }
  const shown = selected
    ? withTime
      ? displayDateTime.format(
          new Date(selected.getFullYear(), selected.getMonth(), selected.getDate(), hour, minute),
        )
      : displayDate.format(selected)
    : "";
  return (
    <div ref={field} className="report-field">
      <label id={id} htmlFor={withTime ? (inputProps.id ?? id + "-input") : undefined}>
        {label}
      </label>
      {withTime ? (
        <input
          {...inputProps}
          id={inputProps.id ?? id + "-input"}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          type="datetime-local"
          name={name}
          step={/T\d\d:\d\d$/.test(value) || !value ? "60" : "0.001"}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      ) : (
        <input type="hidden" name={name} value={value} />
      )}
      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          if (next) {
            capture();
            const other = notBefore
              ? field.current?.closest("form")?.elements.namedItem(notBefore)
              : null;
            setMinDay(
              other instanceof HTMLInputElement ? localDate(other.value.slice(0, 10)) : undefined,
            );
          }
          setOpen(next);
        }}
      >
        <Popover.Trigger
          className="report-field-trigger"
          aria-labelledby={withTime ? undefined : `${id} ${id}-date`}
          aria-label={withTime ? `Open calendar for ${label}` : undefined}
        >
          <span id={`${id}-date`} className={shown ? undefined : "report-placeholder"}>
            {shown || (withTime ? "Select date and time" : "Select date")}
          </span>
          <CalendarBlankIcon size={18} aria-hidden="true" />
        </Popover.Trigger>
        <Popover.Portal container={root}>
          <Popover.Content
            className="report-field-menu report-calendar-menu"
            align="start"
            sideOffset={8}
            collisionPadding={12}
            aria-label={label}
            data-lenis-prevent
          >
            <DayPicker
              mode="single"
              selected={selected}
              defaultMonth={selected ?? minDay}
              disabled={minDay ? { before: minDay } : undefined}
              onSelect={choose}
              autoFocus
            />
            {withTime && <TimeColumns hour={hour} minute={minute} onChange={chooseTime} />}
            <div className="report-calendar-actions">
              <button type="button" className="calendar-link" onClick={() => choose()}>
                Clear
              </button>
              <button type="button" className="calendar-link" onClick={() => choose(todayInIst())}>
                Today (IST)
              </button>
              {withTime && (
                <button type="button" className="calendar-done" onClick={() => setOpen(false)}>
                  Done
                </button>
              )}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}

/** Two dates chosen together on one calendar, like a booking range. */
export function ReportDateRange({
  label,
  fromName,
  toName,
  fromDefault,
  toDefault,
  hideLabel = false,
  withTime = false,
}: {
  label: string;
  fromName: string;
  toName: string;
  fromDefault: string;
  toDefault: string;
  hideLabel?: boolean;
  /** Also asks for a start and end time (IST); the values become YYYY-MM-DDTHH:mm. */
  withTime?: boolean;
}) {
  const id = useId();
  const field = useRef<HTMLDivElement>(null);
  const { root, capture } = usePortalRoot(field);
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(fromDefault.slice(0, 10));
  const [to, setTo] = useState(toDefault.slice(0, 10));
  const [fromTime, setFromTime] = useState(fromDefault.slice(11, 16) || "00:00");
  const [toTime, setToTime] = useState(toDefault.slice(11, 16) || "23:59");
  useEffect(() => {
    const form = field.current?.closest("form");
    const reset = () => {
      setFrom(fromDefault.slice(0, 10));
      setTo(toDefault.slice(0, 10));
      setFromTime(fromDefault.slice(11, 16) || "00:00");
      setToTime(toDefault.slice(11, 16) || "23:59");
    };
    form?.addEventListener("reset", reset, true);
    return () => form?.removeEventListener("reset", reset, true);
  }, [fromDefault, toDefault]);
  const start = localDate(from);
  const end = localDate(to);
  const shown = start
    ? end
      ? `${shortDate.format(start)} to ${fullDate.format(end)}`
      : `From ${fullDate.format(start)}`
    : end
      ? `Until ${fullDate.format(end)}`
      : "";
  function set(next?: Date, last?: Date) {
    setFrom(next ? dateValue(next) : "");
    setTo(last ? dateValue(last) : "");
  }
  const today = todayInIst();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1, 12);
  const presets: [string, () => void][] = [
    ["Today", () => set(today, today)],
    ["Last 7 days", () => set(addDays(today, -6), today)],
    ["Last 30 days", () => set(addDays(today, -29), today)],
    ["This month", () => set(monthStart, today)],
  ];
  return (
    <div ref={field} className="report-field">
      {!hideLabel && <span id={id}>{label}</span>}
      <input
        type="hidden"
        name={fromName}
        value={from && withTime ? `${from}T${fromTime}` : from}
      />
      <input type="hidden" name={toName} value={to && withTime ? `${to}T${toTime}` : to} />
      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          if (next) capture();
          setOpen(next);
        }}
      >
        <Popover.Trigger
          className="report-field-trigger"
          aria-label={hideLabel ? `${label}: ${shown || "any dates"}` : undefined}
          aria-labelledby={hideLabel ? undefined : id}
        >
          <span className={shown ? undefined : "report-placeholder"}>{shown || "Any dates"}</span>
          <CalendarBlankIcon size={18} aria-hidden="true" />
        </Popover.Trigger>
        <Popover.Portal container={root}>
          <Popover.Content
            className="report-field-menu report-calendar-menu report-range-menu"
            align="start"
            sideOffset={8}
            collisionPadding={12}
            aria-label={label}
            data-lenis-prevent
          >
            <div className="calendar-presets">
              {presets.map(([name, apply]) => (
                <button key={name} type="button" onClick={apply}>
                  {name}
                </button>
              ))}
            </div>
            <DayPicker
              mode="range"
              numberOfMonths={2}
              selected={start || end ? { from: start, to: end } : undefined}
              defaultMonth={start ?? today}
              onSelect={(range) => set(range?.from, range?.to)}
              autoFocus
            />
            {withTime && (
              <div className="range-times">
                <label>
                  From time
                  <input
                    type="time"
                    value={fromTime}
                    onChange={(e) => setFromTime(e.target.value)}
                  />
                </label>
                <label>
                  To time
                  <input type="time" value={toTime} onChange={(e) => setToTime(e.target.value)} />
                </label>
              </div>
            )}
            <div className="report-calendar-actions">
              <button type="button" className="calendar-link" onClick={() => set()}>
                Clear
              </button>
              <button type="button" className="calendar-done" onClick={() => setOpen(false)}>
                Done
              </button>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
