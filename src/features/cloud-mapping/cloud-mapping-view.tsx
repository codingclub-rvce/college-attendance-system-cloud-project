"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRightIcon,
  CheckCircleIcon,
  CloudIcon,
  DatabaseIcon,
  PulseIcon,
  SlidersHorizontalIcon,
} from "@phosphor-icons/react";
import { Button } from "@/features/faculty-ui/button";
import {
  COURSE_FOLDER_METADATA,
  SOA_SERVICE_CATALOG,
  SYLLABUS_UNITS,
  UNIT5_PLATFORM_MATRIX,
  calculateCloudonomicsAndCapacity,
  type SyllabusUnitKey,
} from "./syllabus-data";
import type { LiveCloudTelemetry, RecentAuditItem } from "./telemetry.server";
import "./cloud-mapping.css";

interface ProbeResult {
  ok: boolean;
  healthStatus: number;
  telemetryStatus: number;
  rttMs: number;
  requestId: string | null;
  checkedAt: string;
  message: string;
}

const AUDIT_TIME = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "short",
  timeStyle: "medium",
  timeZone: "Asia/Kolkata",
});

export function CloudMappingView({
  initialTelemetry,
  recentAudits,
  isFacultyView = false,
}: {
  initialTelemetry: LiveCloudTelemetry;
  recentAudits?: RecentAuditItem[];
  isFacultyView?: boolean;
}) {
  const [telemetry, setTelemetry] = useState<LiveCloudTelemetry>(initialTelemetry);
  const [selectedUnit, setSelectedUnit] = useState<"all" | SyllabusUnitKey>("all");
  const [probing, setProbing] = useState(false);
  const [probe, setProbe] = useState<ProbeResult | null>(null);

  // Interactive Cloudonomics & Capacity Planning baseline inputs (Units I & IV)
  const [simultaneousClasses, setSimultaneousClasses] = useState(12);
  const [studentsPerClass, setStudentsPerClass] = useState(65);
  const [activeHoursPerDay, setActiveHoursPerDay] = useState(7);
  const [scannerMode, setScannerMode] = useState<"barcode-usn" | "band-ocr">("barcode-usn");

  const capacity = calculateCloudonomicsAndCapacity({
    simultaneousClasses,
    studentsPerClass,
    activeHoursPerDay,
    scannerMode,
    poolMax: telemetry.poolMax,
  });

  const visibleUnits =
    selectedUnit === "all"
      ? SYLLABUS_UNITS
      : SYLLABUS_UNITS.filter((unit) => unit.key === selectedUnit);

  async function runSoaProbe() {
    if (probing) return;
    setProbing(true);
    const t0 = performance.now();
    try {
      const [healthRes, telemetryRes] = await Promise.all([
        fetch("/api/v1/health", { cache: "no-store" }),
        fetch("/api/v1/cloud/telemetry", { cache: "no-store" }),
      ]);
      const rttMs = Math.round((performance.now() - t0) * 10) / 10;
      const healthBody = await healthRes.json();
      const telemetryBody = await telemetryRes.json();
      if (telemetryRes.ok && telemetryBody?.data) {
        setTelemetry(telemetryBody.data as LiveCloudTelemetry);
      }
      const ok = healthRes.ok && telemetryRes.ok;
      setProbe({
        ok,
        healthStatus: healthRes.status,
        telemetryStatus: telemetryRes.status,
        rttMs,
        requestId: healthBody?.requestId ?? telemetryBody?.requestId ?? null,
        checkedAt: new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" }),
        message: ok
          ? "Health check and live database telemetry responded normally."
          : "Health or telemetry returned a degraded status.",
      });
    } catch {
      setProbe({
        ok: false,
        healthStatus: 0,
        telemetryStatus: 0,
        rttMs: Math.round((performance.now() - t0) * 10) / 10,
        requestId: null,
        checkedAt: new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" }),
        message: "Network failure while reaching /api/v1/health or /api/v1/cloud/telemetry.",
      });
    } finally {
      setProbing(false);
    }
  }

  const dbSizeMb =
    telemetry.databaseSizeBytes !== null
      ? (telemetry.databaseSizeBytes / (1024 * 1024)).toFixed(2)
      : "—";

  return (
    <div className="cloud-map-stack">
      <section className="website-panel stack-grid">
        <div className="cloud-probe-header">
          <div className="stack-tight">
            <p className="sx-eyebrow cloud-inline-eyebrow">
              <CloudIcon size={14} aria-hidden /> {COURSE_FOLDER_METADATA.courseCode} ·{" "}
              {COURSE_FOLDER_METADATA.credits}
            </p>
            <h2>Course Syllabus &amp; Live Cloud Operations Map</h2>
            <p className="website-muted">
              Maps all 5 units and references from{" "}
              <code>{COURSE_FOLDER_METADATA.sourceFolderLabel}</code> directly to the live services,
              database constraints, containers, and telemetry of the RVCE College Attendance System.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            icon={PulseIcon}
            disabled={probing}
            busy={probing}
            onClick={() => void runSoaProbe()}
          >
            {probing ? "Probing SOA…" : "Run live SOA health probe"}
          </Button>
        </div>

        <div className="report-metrics">
          <div>
            <span>DB Round-Trip (Unit IV)</span>
            <strong className="num">
              {telemetry.dbStatus === "connected" ? `${telemetry.dbLatencyMs} ms` : "Offline"}
            </strong>
          </div>
          <div>
            <span>Storage Footprint (Unit III)</span>
            <strong className="num">{dbSizeMb} MB</strong>
          </div>
          <div>
            <span>Active Attendance &amp; Classes</span>
            <strong className="num">
              {telemetry.counts.recordedAttendance} / {telemetry.counts.classSessions}
            </strong>
          </div>
        </div>

        <p className="cloud-runtime-meta">
          <span>Engine: {telemetry.postgresVersion ?? "PostgreSQL unavailable"}</span>
          <span>Runtime: Node {telemetry.nodeVersion}</span>
          <span>
            Heap / RSS: {telemetry.heapUsedMb} / {telemetry.rssMb} MB
          </span>
          <span>DB Pool Max: {telemetry.poolMax}</span>
          <span>Courses: {telemetry.counts.courses}</span>
          <span>Students: {telemetry.counts.students}</span>
          <span>Audit Rows: {telemetry.counts.auditEvents}</span>
          <span>OCR Service: {telemetry.ocrEnabled ? "ONNX Active" : "Edge Barcode + USN"}</span>
        </p>

        {probe && (
          <div className="cloud-probe-result" role="status">
            <CheckCircleIcon size={18} aria-hidden />
            <span>
              <strong>{probe.ok ? "SOA OK" : "DEGRADED"}</strong> · health HTTP {probe.healthStatus}{" "}
              · telemetry HTTP {probe.telemetryStatus} · {probe.rttMs} ms RTT · {probe.checkedAt}{" "}
              IST
            </span>
            {probe.requestId && <span>requestId={probe.requestId}</span>}
          </div>
        )}
      </section>

      <section className="stack-tight" aria-label="Filter syllabus units">
        <div className="cloud-unit-tabs" role="group" aria-label="Syllabus unit selector">
          <button
            type="button"
            className="cloud-unit-tab"
            aria-pressed={selectedUnit === "all"}
            onClick={() => setSelectedUnit("all")}
          >
            All Units (I–V)
          </button>
          {SYLLABUS_UNITS.map((unit) => (
            <button
              key={unit.key}
              type="button"
              className="cloud-unit-tab"
              aria-pressed={selectedUnit === unit.key}
              onClick={() => setSelectedUnit(unit.key)}
            >
              {unit.unitNumber}
            </button>
          ))}
        </div>
      </section>

      {visibleUnits.map((unit) => (
        <section key={unit.key} className="website-panel cloud-unit-card">
          <div className="cloud-unit-head">
            <div className="stack-tight">
              <p className="sx-eyebrow">
                {unit.unitNumber} · {unit.hours}
              </p>
              <h3>{unit.title}</h3>
              <p className="website-muted">{unit.summary}</p>
            </div>
            <div className="cloud-folder-pills" aria-label={`${unit.unitNumber} course files`}>
              {unit.folderFiles.map((file) => (
                <span key={file} className="cloud-folder-pill">
                  {file}
                </span>
              ))}
            </div>
          </div>

          <div
            className="website-table-scroll"
            tabIndex={0}
            role="region"
            aria-label={`${unit.unitNumber} topic mapping`}
          >
            <table className="website-table compact-admin-table">
              <thead>
                <tr>
                  <th scope="col">Course Syllabus Item</th>
                  <th scope="col">Folder Source</th>
                  <th scope="col">Implementation in RVCE Attendance System</th>
                  <th scope="col">Code &amp; Route</th>
                </tr>
              </thead>
              <tbody>
                {unit.mappings.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.syllabusTopic}</strong>
                    </td>
                    <td>
                      <small>{item.courseMaterialSource}</small>
                    </td>
                    <td>{item.projectImplementation}</td>
                    <td>
                      <span className="cloud-code-ref">{item.codeEvidence}</span>
                      {item.tryRoute && (
                        <div>
                          <Link
                            className="website-link"
                            href={
                              !isFacultyView && item.tryRoute.href.startsWith("/faculty")
                                ? "/faculty/login"
                                : item.tryRoute.href
                            }
                          >
                            {item.tryRoute.label} <ArrowUpRightIcon size={12} aria-hidden />
                          </Link>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      <section className="website-panel stack-grid">
        <div className="stack-tight">
          <p className="sx-eyebrow cloud-inline-eyebrow">
            <SlidersHorizontalIcon size={14} aria-hidden /> Unit I (Ch. 2 Cloudonomics) &amp; Unit
            IV (Capacity Planning)
          </p>
          <h3>Interactive CostDATACENTER &amp; Capacity Right-Sizing Estimator</h3>
          <p className="website-muted">
            Simulates campus attendance traffic bursts (peak lecture start windows vs. idle
            off-hours) against our live PostgreSQL connection pool cap (
            <code>poolMax={telemetry.poolMax}</code>) and compares on-device barcode vs.
            cropped-band OCR network load.
          </p>
        </div>

        <div className="website-form cloud-estimator-grid">
          <label>
            Simultaneous classes
            <input
              type="number"
              min={1}
              max={200}
              value={simultaneousClasses}
              onChange={(e) => setSimultaneousClasses(Number(e.target.value) || 1)}
            />
          </label>
          <label>
            Students per class
            <input
              type="number"
              min={5}
              max={300}
              value={studentsPerClass}
              onChange={(e) => setStudentsPerClass(Number(e.target.value) || 5)}
            />
          </label>
          <label>
            Active campus hours / day
            <input
              type="number"
              min={1}
              max={16}
              value={activeHoursPerDay}
              onChange={(e) => setActiveHoursPerDay(Number(e.target.value) || 1)}
            />
          </label>
          <label>
            Client scan payload mode
            <select
              value={scannerMode}
              onChange={(e) =>
                setScannerMode(e.target.value === "band-ocr" ? "band-ocr" : "barcode-usn")
              }
            >
              <option value="barcode-usn">Client ZBar WASM Barcode / USN (~1.2 KB)</option>
              <option value="band-ocr">Server ONNX Cropped-Band OCR (~65 KB)</option>
            </select>
          </label>
        </div>

        <div className="cloud-estimator-results">
          <div className="cloud-stat-box">
            <span>Weekly Utilization (5-day SLA)</span>
            <strong>{capacity.utilizationPercent}%</strong>
            <small>{capacity.totalDailyCheckIns} daily check-ins</small>
          </div>
          <div className="cloud-stat-box">
            <span>Fixed Peak Hardware Est.</span>
            <strong>${capacity.fixedPeakCostUsd.toFixed(2)}/mo</strong>
            <small>Sized permanently for start-of-hour burst</small>
          </div>
          <div className="cloud-stat-box">
            <span>Right-Sized Cloud OpEx</span>
            <strong>${capacity.rightSizedCloudCostUsd.toFixed(2)}/mo</strong>
            <small>{capacity.estimatedSavingsPercent}% Cloudonomics savings</small>
          </div>
          <div className="cloud-stat-box">
            <span>Peak Arrival Throughput</span>
            <strong>{capacity.peakCheckInsPerSecond} req/s</strong>
            <small>
              Need ~{capacity.recommendedConnections} DB conns (
              {capacity.withinPoolBudget
                ? `Fits pool=${telemetry.poolMax}`
                : `Exceeds pool=${telemetry.poolMax}`}
              )
            </small>
          </div>
          <div className="cloud-stat-box">
            <span>Network Bandwidth Baseline</span>
            <strong>{capacity.networkBandwidthKbps} kbps</strong>
            <small>
              {scannerMode === "barcode-usn"
                ? "Thin-client ZBar WASM"
                : "Cropped upright band upload"}
            </small>
          </div>
        </div>
      </section>

      <section className="website-panel stack-grid">
        <div className="stack-tight">
          <p className="sx-eyebrow">Unit II · Service-Oriented Architecture</p>
          <h3>SOA Endpoint &amp; Trust Boundary Catalog</h3>
        </div>
        <div className="website-table-scroll" tabIndex={0} role="region" aria-label="SOA endpoints">
          <table className="website-table compact-admin-table">
            <thead>
              <tr>
                <th scope="col">Service</th>
                <th scope="col">REST Endpoints</th>
                <th scope="col">Auth Boundary</th>
                <th scope="col">Syllabus Link</th>
                <th scope="col">Role</th>
              </tr>
            </thead>
            <tbody>
              {SOA_SERVICE_CATALOG.map((svc) => (
                <tr key={svc.service}>
                  <td>
                    <strong>{svc.service}</strong>
                  </td>
                  <td>
                    <code>{svc.endpoint}</code>
                    <small>{svc.methods}</small>
                  </td>
                  <td>{svc.authBoundary}</td>
                  <td>{svc.syllabusLink}</td>
                  <td>{svc.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="website-panel stack-grid">
        <div className="stack-tight">
          <p className="sx-eyebrow">Unit V · Developing Cloud Applications</p>
          <h3>Textbook PaaS Platforms Mapped to This Architecture</h3>
        </div>
        <div
          className="website-table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Unit V platform comparison"
        >
          <table className="website-table compact-admin-table">
            <thead>
              <tr>
                <th scope="col">Unit V Platform</th>
                <th scope="col">Course Syllabus Concept</th>
                <th scope="col">Equivalent in RVCE Attendance</th>
                <th scope="col">Architectural Advantage</th>
              </tr>
            </thead>
            <tbody>
              {UNIT5_PLATFORM_MATRIX.map((row) => (
                <tr key={row.platform}>
                  <td>
                    <strong>{row.platform}</strong>
                  </td>
                  <td>{row.courseRole}</td>
                  <td>{row.equivalentInProject}</td>
                  <td>{row.portabilityNote}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {recentAudits && (
        <section className="website-panel stack-grid">
          <div className="stack-tight">
            <p className="sx-eyebrow cloud-inline-eyebrow">
              <DatabaseIcon size={14} aria-hidden /> Unit I (CaaS) &amp; Unit V (Observability)
            </p>
            <h3>Recent System Audit Trail (Non-PII Live Log)</h3>
            <p className="website-muted">
              Latest immutable operational events recorded in <code>audit_events</code>.
            </p>
          </div>
          {recentAudits.length === 0 ? (
            <p className="website-muted">
              No operational events recorded yet. Schedule a course, mark attendance, or void a
              record to observe live CaaS auditing here.
            </p>
          ) : (
            <div
              className="website-table-scroll"
              tabIndex={0}
              role="region"
              aria-label="Recent audit events"
            >
              <table className="website-table compact-admin-table">
                <thead>
                  <tr>
                    <th scope="col">Timestamp (IST)</th>
                    <th scope="col">Action</th>
                    <th scope="col">Actor Type</th>
                    <th scope="col">Subject Type</th>
                  </tr>
                </thead>
                <tbody>
                  {recentAudits.map((evt) => (
                    <tr key={evt.id}>
                      <td>{AUDIT_TIME.format(new Date(evt.occurredAt))}</td>
                      <td>
                        <code>{evt.action}</code>
                      </td>
                      <td>{evt.actorType}</td>
                      <td>{evt.subjectType}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
