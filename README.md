# RVCE College Attendance System — Cloud Computing PBL

A standalone, phone-compliant web application for **RV College of Engineering** academic attendance, weekly class scheduling, student roster & cohort enrollment, and college ID card scanning (barcode + PP-OCRv5 + USN).

> Adapted from the core RVCE Student ID OCR/Barcode recognition engine into a general college-wide faculty and classroom attendance architecture suitable for containerized cloud deployment.

## Architecture Overview

- **Full-Stack TypeScript + Next.js (App Router, Standalone Output)**: Single deployable container with strict separation between server modules (`server-only`) and interactive client components (camera viewfinder, calendar, drawers).
- **PostgreSQL 16 + Drizzle ORM**: 12 normalized tables across faculty accounts & DB-backed sessions, shared DB rate limits (`api_rate_limits` & `faculty_login_attempts`), student rosters, weekly recurring courses, cohort enrollments, class sessions, scanner credentials & sessions, atomic attendance records, and audit events (`audit_events`).
- **Student ID Scanner Engine**:
  - **1D Barcode Decoding** via `@undecaf/zbar-wasm` (WebAssembly in browser) with COOP/COEP headers on `/scan/*` and `/verify`.
  - **Front-Card OCR** via cropped upright canvas bands validated with multi-frame voting and recognized server-side using PaddlePaddle **PP-OCRv5 Mobile ONNX** (`onnxruntime-node`) + CTC beam/prefix grammar (`RVCEYYBXXNNN` / `1RVYYXXNNN`).
  - **Manual USN / Card ID Entry** with two-step **Review -> Record** confirmation for attendance.

## Core Workflows

### 1. Faculty Portal (`/faculty`)

- **Weekly & Monthly Class Calendar**: View scheduled classes across the week or month on desktop grid and mobile 7-day strip. Filter by course or open a session detail sheet directly.
- **Recurring Courses (`/faculty?view=courses` & `/faculty/courses/[courseId]`)**: Define course code, title, department, semester, section, room, weekday recurrence, IST start/end times, and term date range. Optionally auto-enroll matching cohorts and automatically generate every weekly class occurrence.
- **Streamlined Scanner Access (`/scan/[classId]`)**:
  - Signed-in faculty get **1-tap direct access** (opening `scheduled` classes immediately and launching the camera).
  - Instructors can also display an inline **Class QR Code** and set a custom readable **Class Password** (or generate one) from the calendar detail sheet or Edit Class drawer so another lab faculty device/phone can unlock scanning at `/scan/[classId]`.
- **Students (`/faculty/students`)**: Search/filter by department, semester, section, batch, or enrollment status; add/edit single students; bulk CSV import with validation preview; filtered CSV export.
- **Reports & Audit Corrections (`/faculty/reports`)**: Filter attendance logs by course, class session, date/time window (IST), student cohort, or USN; void/restore attendance rows with required audit reason; export CSV; download plain-SQL `pg_dump` backups.
- **Faculty Settings (`/faculty/settings`)**: Self-service faculty password change, plus creating, resetting passwords for, or disabling fellow faculty accounts.

### 2. Student Timetable & ID Check (`/verify`)

- Public, read-only lookup via **Barcode**, **Card OCR**, or **Typed USN / Card ID**.
- Shows enrollment status, academic branch/semester/section, **Weekly Courses**, and **Upcoming Class Sessions**.
- Protects student privacy: public responses never expose student names, email addresses, phone numbers, or attendance history.

---

## Quick Start with Docker (Cloud / VPS Deployment)

```bash
cp .env.example .env
# Edit .env with strong POSTGRES_PASSWORD and NEXT_PUBLIC_APP_URL (https://...)
```

Build and start PostgreSQL, run Drizzle migrations, optionally seed demo data, and boot the standalone Next.js server:

```bash
# Start with optional demo data (set FETCH_OCR_MODEL=true to bundle PP-OCRv5 ONNX model)
SEED_DEMO=true FETCH_OCR_MODEL=false docker compose up --build -d
```

Open `http://localhost:3000`:

- **Demo Faculty Login (`/faculty/login`)**:
  - Email: `faculty@rvce.edu.in` (or `cse.faculty@rvce.edu.in`)
  - Password: `rvce-faculty-demo`
- **Open Lab Scanner Password** (on the seeded today's lab session): `DEMO-CLOUD`
- **Sample USNs** (for testing `/verify` or `/scan/[classId]`): `1RV24IS001` – `1RV24IS008`, `1RV24CS001` – `1RV24CS004`

> Camera access (`getUserMedia`) on phones requires **HTTPS** (or `http://localhost` on the local machine). Deploy behind TLS (Nginx, Caddy, Cloudflare Tunnel, or cloud load balancer) for phone scanning over Wi-Fi/mobile data.

---

## Local Development Setup (Node >= 22 + PostgreSQL)

1. Install dependencies (skipping `onnxruntime-node` native install if using JS-only barcode/USN locally, or omit `ONNXRUNTIME_NODE_INSTALL` for full ONNX runtime):
   ```bash
   npm install
   ```
2. Configure `.env.local`:
   ```bash
   cp .env.example .env.local
   # Update DATABASE_URL to point at your running PostgreSQL 16 database
   ```
3. Optional — download & SHA-256 verify the PP-OCRv5 mobile ONNX recognizer:
   ```bash
   npm run ocr:fetch-model
   # Then set STUDENT_ID_OCR_ENABLED=true in .env.local
   ```
4. Apply database migrations and seed synthetic demo records:
   ```bash
   npm run db:migrate
   npm run db:seed -- --confirm
   ```
5. Start the development server:
   ```bash
   npm run dev
   ```

## Scripts

| Command                                   | Purpose                                                        |
| ----------------------------------------- | -------------------------------------------------------------- |
| `npm run dev`                             | Copies ORT WASM assets and starts Next.js dev server           |
| `npm run build`                           | Copies ORT WASM assets and builds standalone production bundle |
| `npm run start`                           | Runs Next.js production server                                 |
| `npm run typecheck`                       | Runs `tsc --noEmit`                                            |
| `npm run lint`                            | Runs ESLint across the repository                              |
| `npm run format` / `format:check`         | Formats or checks code formatting with Prettier                |
| `npm test`                                | Runs Vitest unit and component test suite                      |
| `npm run db:generate`                     | Generates Drizzle SQL migrations from `schema.ts`              |
| `npm run db:migrate`                      | Applies Drizzle migrations to `DATABASE_URL`                   |
| `npm run db:check`                        | Validates Drizzle schema snapshots                             |
| `npm run db:seed -- --confirm`            | Seeds idempotent demo faculty, courses, sessions, and students |
| `npm run faculty:hash-password -- '<pw>'` | Generates a PBKDF2-SHA256 faculty password hash                |
| `npm run ocr:fetch-model`                 | Downloads & checksum-verifies PP-OCRv5 ONNX model weights      |
