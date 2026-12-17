export type SyllabusUnitKey = "unit-1" | "unit-2" | "unit-3" | "unit-4" | "unit-5";

export interface TopicMappingItem {
  id: string;
  syllabusTopic: string;
  courseMaterialSource: string;
  projectImplementation: string;
  codeEvidence: string;
  tryRoute?: { label: string; href: string };
}

export interface SyllabusUnit {
  key: SyllabusUnitKey;
  unitNumber: string;
  hours: string;
  title: string;
  subtitle: string;
  folderFiles: string[];
  summary: string;
  mappings: TopicMappingItem[];
}

export interface SoaServiceItem {
  service: string;
  endpoint: string;
  methods: string;
  authBoundary: string;
  syllabusLink: string;
  purpose: string;
}

export interface PlatformComparisonRow {
  platform: string;
  courseRole: string;
  equivalentInProject: string;
  portabilityNote: string;
}

export const COURSE_FOLDER_METADATA = {
  courseCode: "IS355TBD / XX355TBX",
  courseTitle: "Cloud Computing (Professional Core Course Elective-I, Sem V)",
  credits: "3:0:0 (42 Hours)",
  sourceFolderLabel: "5th-SEM-CS-Cluster-main / ELECTIVE (XX355TBX) / CLOUD COMPUTING",
} as const;

export const SYLLABUS_UNITS: SyllabusUnit[] = [
  {
    key: "unit-1",
    unitNumber: "Unit I",
    hours: "08 Hrs",
    title: "Defining Cloud Computing, Services by Type & Cloudonomics",
    subtitle:
      "Cloud models, NIST 5 characteristics, XaaS taxonomy, IDaaS, CaaS & Value Proposition",
    folderFiles: [
      "SYLLABUS.png",
      "additional-unit-1-syllabus.jpeg",
      "Unit 1/unit 1.pdf",
      "Unit 1/CC UNIT 1.pdf",
      "Unit 1/Unit-1 Ramakanth.pdf",
    ],
    summary:
      "Maps foundational cloud deployment models, service abstractions (IaaS/PaaS/SaaS/IDaaS/CaaS), and Chapter 2 Cloudonomics equations directly to how this RVCE attendance platform operates.",
    mappings: [
      {
        id: "u1-types",
        syllabusTopic: "Cloud Types (Private, Public, Hybrid, Community)",
        courseMaterialSource: "SYLLABUS.png · Unit 1/CC UNIT 1.pdf",
        projectImplementation:
          "Supports campus/VPS Private deployment via Docker Compose, Public Cloud container deployment behind TLS, and Hybrid fallback when edge phone barcode scanning runs locally while PostgreSQL syncs in cloud.",
        codeEvidence:
          "docker-compose.yml & Dockerfile (stateless standalone server + Postgres volume)",
      },
      {
        id: "u1-nist",
        syllabusTopic:
          "NIST 5 Characteristics (On-demand, Broad Network, Pooling, Elasticity, Measured Service)",
        courseMaterialSource: "Unit 1/UNIT 1 PPT.pdf · Unit 2/unit 2.pdf",
        projectImplementation:
          "Browser thin-client access from phones & desktops (broad network), DB-backed connection pooling (resource pooling), instant horizontal replica scaling (elasticity), and metered request budgets/telemetry (measured service).",
        codeEvidence:
          "src/lib/server/request-budget.ts & src/features/cloud-mapping/telemetry.server.ts",
      },
      {
        id: "u1-iaas-paas-saas",
        syllabusTopic: "IaaS, PaaS & SaaS Stack Responsibilities",
        courseMaterialSource: "SYLLABUS.png · Unit 1/unit 1.pdf",
        projectImplementation:
          "IaaS hosts PostgreSQL 16 + container runtime; PaaS Next.js Route Handlers + Drizzle migrations provide managed API & schema runtime; SaaS delivers the live Faculty Calendar, Attendance Reports, and Student Portal.",
        codeEvidence:
          "src/app/faculty/(classes)/page.tsx & drizzle/migrations/0000_college_attendance_baseline.sql",
        tryRoute: { label: "Open Faculty Portal", href: "/faculty" },
      },
      {
        id: "u1-idaas",
        syllabusTopic: "Identity as a Service (IDaaS)",
        courseMaterialSource: "SYLLABUS.png · Unit-I",
        projectImplementation:
          "Maintains strict separation across three identity boundaries: PBKDF2-SHA256 faculty accounts (HttpOnly session cookies), temporary class-scoped scanner sessions (credential version + revocation), and anonymous USN/card ID checks.",
        codeEvidence:
          "src/lib/server/faculty-auth.ts & src/features/scanner-access/scanner-access.server.ts",
        tryRoute: { label: "Faculty Settings", href: "/faculty/settings" },
      },
      {
        id: "u1-caas",
        syllabusTopic: "Compliance as a Service (CaaS) & Auditability",
        courseMaterialSource: "SYLLABUS.png · Unit-I",
        projectImplementation:
          "Every faculty action, void/restore attendance reason, password change, and CSV export writes an immutable row in `audit_events`. Public `/verify` strips PII (no student names, phones, emails, or attendance history).",
        codeEvidence:
          "src/lib/server/audit.ts & src/features/student-verification/verify.server.ts",
        tryRoute: { label: "Public ID Check", href: "/verify" },
      },
      {
        id: "u1-cloudonomics",
        syllabusTopic: "Ch. 2 Behavioral Cloudonomics, CostDATACENTER & CapEx vs OpEx Right Sizing",
        courseMaterialSource: "additional-unit-1-syllabus.jpeg",
        projectImplementation:
          "Models variable classroom check-in bursts (peak start-of-hour lectures vs idle weekends) using the interactive CostDATACENTER & Right Sizing calculator below to compare dedicated hardware CapEx against metered cloud OpEx.",
        codeEvidence:
          "calculateCloudonomicsAndCapacity() in src/features/cloud-mapping/syllabus-data.ts",
      },
    ],
  },
  {
    key: "unit-2",
    unitNumber: "Unit II",
    hours: "08 Hrs",
    title: "Understanding Cloud Architecture & Service-Oriented Architecture (SOA)",
    subtitle: "Layered cloud computing stack, loose coupling, REST/JSON SOA & runtime monitoring",
    folderFiles: [
      "SYLLABUS.png",
      "Unit 2/unit 2.pdf",
      "Unit 2/Unit 2 Presentation.pdf",
      "EL/cloudReport.pdf",
    ],
    summary:
      "Demonstrates how UI, loosely coupled domain services, REST/JSON message contracts, and observability probes compose an end-to-end Service-Oriented Cloud Architecture.",
    mappings: [
      {
        id: "u2-stack",
        syllabusTopic: "Exploring the Cloud Computing Stack & Connecting to the Cloud",
        courseMaterialSource: "Unit 2/unit 2.pdf · Unit 2/Unit 2 Presentation.pdf",
        projectImplementation:
          "Four clear vertical layers: Browser Client (ZBar WASM + React UI) -> SaaS Presentation (Next.js App Router) -> PaaS Service Contracts (Zod + REST `/api/v1/*`) -> Persistent IaaS Storage (PostgreSQL 16 + ONNX model volume).",
        codeEvidence: "src/features/*/*.server.ts & src/app/api/v1/*",
      },
      {
        id: "u2-soa-principles",
        syllabusTopic: "Introducing Service-Oriented Architecture (SOA)",
        courseMaterialSource: "SYLLABUS.png · Unit-II",
        projectImplementation:
          "Discrete bounded domain modules (`courses`, `classes`, `students`, `attendance`, `scanner-access`, `student-verification`, `reports`) expose explicit contracts without tightly coupling presentation to SQL queries.",
        codeEvidence: "src/features/{courses,classes,students,attendance,reports}/contracts.ts",
      },
      {
        id: "u2-soa-comms",
        syllabusTopic: "Defining SOA Communications (Request/Response Envelopes)",
        courseMaterialSource: "Unit 2/Unit 2 Presentation.pdf",
        projectImplementation:
          "Every REST endpoint exchanges strict JSON validated with Zod and replies with uniform `{ data, requestId }` or `{ error: { code, message, fields }, requestId }` envelopes plus `X-Content-Type-Options` & cache headers.",
        codeEvidence: "src/lib/api/response.ts & src/app/api/v1/**",
      },
      {
        id: "u2-soa-monitor",
        syllabusTopic: "Managing and Monitoring SOA & Relating SOA to Cloud",
        courseMaterialSource: "SYLLABUS.png · Unit-II",
        projectImplementation:
          "Docker healthcheck polls `/api/v1/health` (`SELECT 1` DB check), while `/api/v1/cloud/telemetry` measures live SQL latency, database size, pool configuration, and table throughput for SOA supervision.",
        codeEvidence: "src/app/api/v1/health/route.ts & src/app/api/v1/cloud/telemetry/route.ts",
      },
    ],
  },
  {
    key: "unit-3",
    unitNumber: "Unit III",
    hours: "09 Hrs",
    title: "Cloud Computing Technology",
    subtitle: "Clients, security boundaries, web APIs/browsers, cloud storage & open standards",
    folderFiles: ["SYLLABUS.png", "UNIT 3/unit 3.pdf", "UNIT 3/UNIT 3 PPT.pdf"],
    summary:
      "Connects thin mobile/desktop browser clients, cryptographic defense-in-depth, durable relational/SQL storage, and web open standards directly to RVCE scanning workflows.",
    mappings: [
      {
        id: "u3-clients",
        syllabusTopic: "Clients & Mobile Thin Clients (Minimal Compute vs Offload)",
        courseMaterialSource: "UNIT 3/unit 3.pdf · Mobile Clients",
        projectImplementation:
          "Designed first for 390px smartphones in classrooms: barcode decoding (`@undecaf/zbar-wasm`) runs on-device, while heavy neural OCR (`PP-OCRv5` ONNX) offloads only an upright cropped band (<= 256 KB) to cloud when needed.",
        codeEvidence:
          "src/features/student-id-ocr/scan-test.tsx & src/features/student-id-ocr/band-finder.ts",
        tryRoute: { label: "Open Mobile Verify", href: "/verify" },
      },
      {
        id: "u3-security",
        syllabusTopic: "Cloud Security (AuthN, AuthZ, CSRF Origin Checks, Rate Limiting)",
        courseMaterialSource: "UNIT 3/unit 3.pdf · Security",
        projectImplementation:
          "Enforces PBKDF2-SHA256 (600,000 iterations), `HttpOnly; SameSite=Strict` cookies, explicit same-origin header validation, CSV formula injection neutralization, and atomic DB rate buckets (`faculty_login_attempts`, `api_rate_limits`).",
        codeEvidence: "src/lib/server/faculty-auth-crypto.ts & src/features/students/csv.ts",
      },
      {
        id: "u3-access",
        syllabusTopic: "Accessing the Cloud: Platforms, Web Applications, Web APIs & Browsers",
        courseMaterialSource: "UNIT 3/UNIT 3 PPT.pdf",
        projectImplementation:
          "Cross-Origin Isolation (`COOP: same-origin`, `COEP: require-corp`) enables SharedArrayBuffer multi-threaded WebAssembly inside mobile browsers for barcode and model inference while JSON REST APIs drive forms & calendars.",
        codeEvidence: "next.config.ts (headers) & src/features/shared-camera/use-camera-session.ts",
      },
      {
        id: "u3-storage-standards",
        syllabusTopic:
          "Cloud Storage & Open Standards (Application, Client, Infrastructure, Service)",
        courseMaterialSource: "SYLLABUS.png · Unit-III",
        projectImplementation:
          "Named Docker volume `college_attendance_pgdata` persists relational state; faculty can export RFC 4180 UTF-8 CSV rosters/reports and download `pg_dump` SQL backups using standard ISO-8601/RFC-3339 timestamps & OCI containers.",
        codeEvidence: "docker-compose.yml & src/lib/server/db/backup.ts",
        tryRoute: { label: "Open Reports & Backup", href: "/faculty/reports" },
      },
    ],
  },
  {
    key: "unit-4",
    unitNumber: "Unit IV",
    hours: "09 Hrs",
    title: "Understanding Abstraction, Virtualization & Capacity Planning",
    subtitle:
      "Containers vs hypervisors, load balancing, machine images, portability & scaling baselines",
    folderFiles: ["SYLLABUS.png", "UNIT 4/pdfU4.pdf", "UNIT 4/UNIT 4 CLOUD .pdf"],
    summary:
      "Illustrates OS-level container virtualization, stateless horizontal scaling without sticky sessions, golden Docker machine images, and empirical capacity baselines.",
    mappings: [
      {
        id: "u4-virt-imaging",
        syllabusTopic: "Virtualization Technologies, Hypervisors & Machine Imaging",
        courseMaterialSource: "UNIT 4/UNIT 4 CLOUD .pdf",
        projectImplementation:
          "Replaces heavy VM images with multi-stage OCI container images (`node:22-bookworm-slim`) separating `deps`, `builder`, and minimal `runner` layers with pinned ONNX model SHA-256 checksums.",
        codeEvidence: "Dockerfile (3-stage build) & scripts/fetch-ocr-model.mjs",
      },
      {
        id: "u4-lb-stateless",
        syllabusTopic: "Load Balancing, Virtualization & Stateless Horizontal Scaling",
        courseMaterialSource: "SYLLABUS.png · Unit-IV",
        projectImplementation:
          "Zero in-memory session or attendance state: every login cookie (`faculty_sessions`), scanner lease (`scanner_sessions`), idempotency receipt, and rate counter lives in PostgreSQL so any load balancer replica can handle any request.",
        codeEvidence: "src/lib/server/db/schema.ts (UNIQUE (class_session_id, student_id))",
      },
      {
        id: "u4-porting",
        syllabusTopic: "Porting Applications Across Cloud Environments",
        courseMaterialSource: "UNIT 4/pdfU4.pdf",
        projectImplementation:
          'Next.js `output: "standalone"` bundles minimal runtime dependencies, `.env.example` externalizes all 12-factor config, and `drizzle-kit migrate` boots identically on local Docker, VPS, Render, Cloud Run, or Railway.',
        codeEvidence: 'next.config.ts (`output: "standalone"`) & .env.example',
      },
      {
        id: "u4-capacity",
        syllabusTopic:
          "Capacity Planning, Defining Baselines & Metrics, Network Capacity & Scaling",
        courseMaterialSource: "SYLLABUS.png · Unit-IV Capacity Planning",
        projectImplementation:
          "Caps Postgres connections (`DATABASE_POOL_MAX`), uses keyset cursor pagination instead of `OFFSET` scans, limits JSON payloads to 2–64 KB, and keeps live metrics + network estimator available right on this tab.",
        codeEvidence:
          "src/features/reports/reports.server.ts & src/features/students/students.server.ts",
      },
    ],
  },
  {
    key: "unit-5",
    unitNumber: "Unit V",
    hours: "08 Hrs",
    title: "Developing Applications in the Cloud",
    subtitle:
      "Cloud PaaS comparison (Google, Microsoft, QuickBase, Cast Iron, Bungee), Dev & Ops lifecycle",
    folderFiles: [
      "SYLLABUS.png",
      "UNIT 5/pdfU5.pdf",
      "UNIT 5/UNIT 5 CLOUD.pdf",
      "EL/Final_ppt.pdf",
    ],
    summary:
      "Evaluates the classic Unit V PaaS ecosystems alongside modern portable TypeScript/Container development, distributed troubleshooting, and operational application management.",
    mappings: [
      {
        id: "u5-platforms",
        syllabusTopic: "Google, Microsoft, Intuit QuickBase, Cast Iron Cloud & Bungee Connect",
        courseMaterialSource: "SYLLABUS.png · UNIT 5/UNIT 5 CLOUD.pdf",
        projectImplementation:
          "Compares the textbook Unit V platforms against our cloud-native stack: containerized Next.js + PostgreSQL avoids vendor lock-in (e.g., App Engine Datastore no-joins limit noted in UNIT 5 PDF) while keeping relational ACID guarantees.",
        codeEvidence: "UNIT5_PLATFORM_MATRIX table below",
      },
      {
        id: "u5-dev",
        syllabusTopic: "Cloud Application Development Lifecycle",
        courseMaterialSource: "UNIT 5/pdfU5.pdf",
        projectImplementation:
          "End-to-end typed schema -> Drizzle SQL migrations -> Zod boundary contracts -> Vitest unit tests -> Next.js standalone build -> container deploy.",
        codeEvidence: "package.json scripts (`typecheck`, `lint`, `test`, `db:migrate`, `build`)",
      },
      {
        id: "u5-troubleshoot",
        syllabusTopic: "Troubleshooting & Structured Observability",
        courseMaterialSource: "SYLLABUS.png · Unit-V",
        projectImplementation:
          "Every API failure assigns a unique UUID `requestId` for trace correlation without leaking SQL internals or stack traces to callers, complemented by `/api/v1/health` and live audit logs.",
        codeEvidence: "src/lib/api/response.ts & src/lib/server/faculty-route.ts",
      },
      {
        id: "u5-app-mgmt",
        syllabusTopic: "Application Management (Lifecycle, Credentials & Data Recovery)",
        courseMaterialSource: "SYLLABUS.png · Unit-V",
        projectImplementation:
          "Faculty self-service password rotation, per-account enable/disable, per-class QR + password rotation, scanner session revocation, attendance void/restore with mandatory reasons, and `pg_dump` backups.",
        codeEvidence:
          "src/features/faculty-access/faculty-settings-client.tsx & src/features/scanner-access/class-scanner-controls.tsx",
        tryRoute: { label: "Manage Accounts", href: "/faculty/settings" },
      },
    ],
  },
];

export const SOA_SERVICE_CATALOG: SoaServiceItem[] = [
  {
    service: "Faculty Identity Service",
    endpoint: "/api/v1/faculty/session/*, /password, /accounts",
    methods: "GET, POST, PATCH",
    authBoundary: "Public login -> HttpOnly faculty session cookie",
    syllabusLink: "Unit I (IDaaS) · Unit III (Security)",
    purpose: "Issues/rotates DB-backed PBKDF2 faculty sessions and manages instructor accounts.",
  },
  {
    service: "Academic Course & Calendar Service",
    endpoint: "/api/v1/faculty/courses/*, /api/v1/faculty/classes/*",
    methods: "GET, POST, PATCH, DELETE",
    authBoundary: "Faculty session + optimistic X-Class-Edit-Token",
    syllabusLink: "Unit I (SaaS) · Unit II (SOA)",
    purpose: "Generates recurring weekly IST class sessions and synchronizes cohort enrollments.",
  },
  {
    service: "Student Roster Service",
    endpoint: "/api/v1/faculty/students/*",
    methods: "GET, POST, PATCH, DELETE",
    authBoundary: "Faculty session + transactional audit logging",
    syllabusLink: "Unit III (Storage/CSV) · Unit IV (Keyset Paging)",
    purpose:
      "Manages student identities, trigram search, bulk CSV import preview, and sanitized export.",
  },
  {
    service: "Class Scanner & Attendance Service",
    endpoint: "/api/v1/scanner/[classId]/*, /api/v1/faculty/attendance/*",
    methods: "POST",
    authBoundary: "Faculty session OR class-scoped scanner cookie",
    syllabusLink: "Unit IV (Stateless ACID) · Unit V (Lifecycle)",
    purpose: "Two-step Review -> Record idempotent check-ins and faculty void/restore corrections.",
  },
  {
    service: "Edge OCR & Public Timetable Service",
    endpoint: "/api/v1/ocr/student-id*, /api/v1/students/verify",
    methods: "GET, POST",
    authBoundary: "Anonymous rate-limited (Zero PII returned)",
    syllabusLink: "Unit I (CaaS) · Unit III (Thin Client / COOP-COEP)",
    purpose: "Reads cropped Student ID bands via ONNX and returns student course schedules safely.",
  },
  {
    service: "SOA Telemetry & Backup Service",
    endpoint: "/api/v1/health, /api/v1/cloud/telemetry, /database/backup",
    methods: "GET, POST",
    authBoundary: "Public health/telemetry (counts only) · Faculty SQL dump",
    syllabusLink: "Unit II (Monitoring) · Unit IV (Capacity) · Unit V (Ops)",
    purpose: "Monitors DB health/latency, runtime footprint, and exports consistent SQL backups.",
  },
];

export const UNIT5_PLATFORM_MATRIX: PlatformComparisonRow[] = [
  {
    platform: "Google App Engine / Cloud Run",
    courseRole:
      "Managed PaaS runtime (UNIT 5/UNIT 5 CLOUD.pdf notes App Engine Datastore lacks SQL joins & local disk writes)",
    equivalentInProject:
      "Containerized Next.js standalone image on Cloud Run / Render / VPS + managed PostgreSQL 16",
    portabilityNote:
      "Preserves full SQL joins, foreign keys, and ACID uniqueness across concurrent scanners.",
  },
  {
    platform: "Microsoft Windows Azure",
    courseRole: "Managed compute workers + relational SQL Azure storage + portal monitoring",
    equivalentInProject:
      "Next.js Node server + PostgreSQL + `/api/v1/health` & `/api/v1/cloud/telemetry` probes",
    portabilityNote:
      "12-factor environment configuration deploys onto Azure Container Apps without code changes.",
  },
  {
    platform: "Intuit QuickBase",
    courseRole:
      "Rapid low-code relational tables, forms, filters, and role views for business workflows",
    equivalentInProject:
      "Structured PostgreSQL tables + Faculty Portal filter drawers, tabular reports & CSV export",
    portabilityNote: "Strong static TypeScript & Zod validation without proprietary table limits.",
  },
  {
    platform: "Cast Iron Cloud",
    courseRole:
      "Integration appliance connecting external data files and SaaS endpoints via transformations",
    equivalentInProject:
      "CSV roster importer/exporter + JSON REST v1 contracts & Drizzle migration pipelines",
    portabilityNote:
      "Validates schemas, normalizes identifiers cleanly, and neutralizes CSV formula risks.",
  },
  {
    platform: "Bungee Connect",
    courseRole:
      "RAD platform binding UI widgets directly to remote REST/SOAP APIs without manual plumbing",
    equivalentInProject:
      "React Server + Client Components typed directly against shared Zod REST contracts",
    portabilityNote:
      "End-to-end compile-time safety between browser forms and PostgreSQL transactions.",
  },
];

export interface CapacityEstimatorInput {
  simultaneousClasses: number;
  studentsPerClass: number;
  activeHoursPerDay: number;
  scannerMode: "barcode-usn" | "band-ocr";
  poolMax?: number;
}

export interface CapacityEstimatorOutput {
  totalDailyCheckIns: number;
  utilizationPercent: number;
  /** Assumed fixed on-prem peak server monthly cost vs cloud right-sized OpEx (USD/mo indicative academic model). */
  fixedPeakCostUsd: number;
  rightSizedCloudCostUsd: number;
  estimatedSavingsPercent: number;
  peakCheckInsPerSecond: number;
  recommendedConnections: number;
  withinPoolBudget: boolean;
  networkBandwidthKbps: number;
}

/**
 * Unit I Chapter 2 (Behavioral Cloudonomics / CostDATACENTER) + Unit IV (Capacity Planning)
 * interactive baseline calculator modeling campus classroom check-in bursts.
 */
export function calculateCloudonomicsAndCapacity(
  input: CapacityEstimatorInput,
): CapacityEstimatorOutput {
  const classes = Math.max(1, Math.min(200, Math.round(input.simultaneousClasses)));
  const students = Math.max(5, Math.min(300, Math.round(input.studentsPerClass)));
  const hours = Math.max(1, Math.min(16, Math.round(input.activeHoursPerDay)));
  const poolMax = input.poolMax ?? 10;

  const totalDailyCheckIns = classes * students;
  // Campus weekdays only (5/7 days) * active classroom hours / 24h
  const utilizationPercent = Math.round((hours / 24) * (5 / 7) * 1000) / 10;

  // Fixed peak provisioning must sustain simultaneous burst across the entire month (~$12/class baseline infra share)
  const fixedPeakCostUsd = Math.round((45 + classes * 14) * 100) / 100;
  // Right-sized cloud scales compute down outside active campus hours while keeping base DB volume (~$14 base + metered bursts)
  const activeRatio = Math.max(0.12, utilizationPercent / 100);
  const rightSizedCloudCostUsd = Math.round((14 + classes * 14 * activeRatio * 1.15) * 100) / 100;
  const estimatedSavingsPercent = Math.max(
    0,
    Math.round(((fixedPeakCostUsd - rightSizedCloudCostUsd) / fixedPeakCostUsd) * 1000) / 10,
  );

  // Typical class arrival window concentrates ~70% of students into the opening 180 seconds
  const peakCheckInsPerSecond = Math.round(((classes * students * 0.7) / 180) * 10) / 10;
  const recommendedConnections = Math.max(2, Math.ceil(peakCheckInsPerSecond * 1.2));
  const withinPoolBudget = recommendedConnections <= poolMax;

  // Average payload per check-in: Barcode/USN sends ~1.2 KB JSON vs Band OCR (~65 KB cropped band + JSON)
  const payloadKbPerCheckIn = input.scannerMode === "band-ocr" ? 65 : 1.2;
  const networkBandwidthKbps =
    Math.round(peakCheckInsPerSecond * payloadKbPerCheckIn * 8 * 10) / 10;

  return {
    totalDailyCheckIns,
    utilizationPercent,
    fixedPeakCostUsd,
    rightSizedCloudCostUsd,
    estimatedSavingsPercent,
    peakCheckInsPerSecond,
    recommendedConnections,
    withinPoolBudget,
    networkBandwidthKbps,
  };
}
