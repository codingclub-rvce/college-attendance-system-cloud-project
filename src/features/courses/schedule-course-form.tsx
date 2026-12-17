"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ALLOWED_DEPARTMENTS, DAYS_OF_WEEK, SEMESTERS } from "@/lib/college-fields";
import { addDaysYmd, todayIstYmd } from "./schedule";
import { ReportDate, ReportSelect } from "@/features/reports/report-fields";
import { Button } from "@/features/faculty-ui/button";
import { CalendarPlusIcon } from "@phosphor-icons/react";

export function ScheduleCourseForm({ onCreated }: { onCreated?: () => void }) {
  const router = useRouter();
  const submitting = useRef(false);
  const defaultStart = todayIstYmd();
  const defaultEnd = addDaysYmd(defaultStart, 98); // ~14-week semester window
  const [days, setDays] = useState<number[]>([1, 3, 5]);
  const [autoEnroll, setAutoEnroll] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  function toggleDay(day: number) {
    setDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setError("");
    setStatus("");

    if (days.length === 0) {
      setError("Select at least one weekday for recurring classes.");
      return;
    }

    const form = event.currentTarget;
    const fields = new FormData(form);
    const payload = {
      code: String(fields.get("code") ?? ""),
      title: String(fields.get("title") ?? ""),
      department: String(fields.get("department") ?? "") || null,
      semester: fields.get("semester") ? Number(fields.get("semester")) : null,
      section: String(fields.get("section") ?? "") || null,
      room: String(fields.get("room") ?? "") || null,
      daysOfWeek: days,
      startTime: String(fields.get("startTime") ?? ""),
      endTime: String(fields.get("endTime") ?? ""),
      termStartDate: String(fields.get("termStartDate") ?? ""),
      termEndDate: String(fields.get("termEndDate") ?? ""),
      autoEnrollMatching: autoEnroll,
    };

    submitting.current = true;
    setPending(true);
    try {
      const response = await fetch("/api/v1/faculty/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) {
        setError(body.error?.message ?? "Could not create course schedule.");
        return;
      }
      const { course, generatedSessions, enrolledStudents } = body.data as {
        course: { code: string };
        generatedSessions: number;
        enrolledStudents: number;
      };
      form.reset();
      setStatus(
        `${course.code} created: ${generatedSessions} class session(s) scheduled, ${enrolledStudents} matching student(s) enrolled.`,
      );
      router.refresh();
      if (onCreated) window.setTimeout(onCreated, 900);
    } catch {
      setError("Could not confirm course creation. Reload the page and check courses.");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <form className="website-form" onSubmit={submit}>
      <fieldset disabled={pending}>
        <div className="website-time-fields">
          <label>
            Course code
            <input
              name="code"
              required
              maxLength={32}
              autoCapitalize="characters"
              placeholder="e.g. IS352IA"
            />
          </label>
          <label>
            Room / Lab (optional)
            <input name="room" maxLength={64} placeholder="e.g. ISE-304" />
          </label>
        </div>

        <label>
          Course title
          <input name="title" required maxLength={160} placeholder="e.g. Cloud Computing" />
        </label>

        <div className="website-time-fields">
          <ReportSelect
            label="Department (for student matching)"
            name="department"
            defaultValue=""
            options={[
              { value: "", label: "Any department" },
              ...ALLOWED_DEPARTMENTS.map((d) => ({ value: d, label: d })),
            ]}
          />
          <ReportSelect
            label="Semester"
            name="semester"
            defaultValue=""
            options={[
              { value: "", label: "Any semester" },
              ...SEMESTERS.map((s) => ({ value: String(s), label: `Semester ${s}` })),
            ]}
          />
          <label>
            Section (optional)
            <input name="section" maxLength={10} autoCapitalize="characters" placeholder="e.g. A" />
          </label>
        </div>

        <div className="course-days-group">
          <span className="course-days-label">Weekly class days</span>
          <div className="course-day-chips" role="group" aria-label="Weekly class days">
            {DAYS_OF_WEEK.map((day) => {
              const selected = days.includes(day.value);
              return (
                <button
                  key={day.value}
                  type="button"
                  aria-pressed={selected}
                  className={`course-day-chip${selected ? " is-selected" : ""}`}
                  onClick={() => toggleDay(day.value)}
                >
                  {day.short}
                </button>
              );
            })}
          </div>
        </div>

        <div className="website-time-fields">
          <label>
            Start time (IST)
            <input name="startTime" type="time" required defaultValue="09:00" />
          </label>
          <label>
            End time (IST)
            <input name="endTime" type="time" required defaultValue="09:50" />
          </label>
        </div>

        <div className="website-time-fields">
          <ReportDate
            label="First class date"
            name="termStartDate"
            inputType="date"
            required
            defaultValue={defaultStart}
          />
          <ReportDate
            label="Term end date"
            name="termEndDate"
            inputType="date"
            required
            notBefore="termStartDate"
            defaultValue={defaultEnd}
          />
        </div>

        <label className="website-checkbox">
          <input
            type="checkbox"
            checked={autoEnroll}
            onChange={(e) => setAutoEnroll(e.target.checked)}
          />
          <span>
            Automatically enroll all active students matching the selected department, semester, and
            section.
          </span>
        </label>
      </fieldset>

      <Button
        variant="primary"
        type="submit"
        icon={CalendarPlusIcon}
        busy={pending}
        disabled={pending}
      >
        {pending ? "Generating schedule…" : "Create course & generate classes"}
      </Button>
      {error && (
        <p className="website-error" role="alert">
          {error}
        </p>
      )}
      <p className="website-status" role="status">
        {status}
      </p>
    </form>
  );
}
