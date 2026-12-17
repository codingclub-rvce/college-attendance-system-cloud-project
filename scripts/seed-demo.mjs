import { createHash, pbkdf2 as pbkdf2Callback, randomBytes } from "node:crypto";
import { promisify } from "node:util";
import postgres from "postgres";

const derivePassword = promisify(pbkdf2Callback);
const ITERATIONS = 600_000;
const IST_OFFSET_MS = 330 * 60_000;

async function hashPassword(password) {
  const salt = randomBytes(18).toString("base64url");
  const derived = await derivePassword(
    password,
    Buffer.from(salt, "base64url"),
    ITERATIONS,
    32,
    "sha256",
  );
  return `pbkdf2-sha256$${ITERATIONS}$${salt}$${derived.toString("hex")}`;
}

function secretDigest(value) {
  return createHash("sha256").update(value).digest("hex");
}

function istYmd(date) {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return [
    String(shifted.getUTCFullYear()).padStart(4, "0"),
    String(shifted.getUTCMonth() + 1).padStart(2, "0"),
    String(shifted.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

function addDaysYmd(ymd, days) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return [
    String(dt.getUTCFullYear()).padStart(4, "0"),
    String(dt.getUTCMonth() + 1).padStart(2, "0"),
    String(dt.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

function mondayOfWeekYmd(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay();
  return addDaysYmd(ymd, day === 0 ? -6 : 1 - day);
}

const confirmed = process.argv.includes("--confirm") || process.env.CONFIRM_DEMO_SEED === "yes";
if (!confirmed) {
  console.error("Refusing to seed synthetic demo data without --confirm or CONFIRM_DEMO_SEED=yes.");
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL must be set.");
  process.exit(1);
}

const demoPassword = process.env.DEMO_FACULTY_PASSWORD || "rvce-faculty-demo";
const sql = postgres(databaseUrl, { max: 2, onnotice: () => {} });

try {
  await sql.begin(async (tx) => {
    const pwHash = await hashPassword(demoPassword);

    const facultySeeds = [
      {
        email: "faculty@rvce.edu.in",
        fullName: "Dr. Ananya Rao",
        employeeId: "RVCE-FAC-001",
        department: "Information Science and Engineering",
      },
      {
        email: "cse.faculty@rvce.edu.in",
        fullName: "Prof. Karthik Menon",
        employeeId: "RVCE-FAC-002",
        department: "Computer Science and Engineering",
      },
    ];

    const facultyIds = new Map();
    for (const f of facultySeeds) {
      await tx`
        INSERT INTO faculty_accounts (email, full_name, employee_id, department, password_hash)
        VALUES (${f.email}, ${f.fullName}, ${f.employeeId}, ${f.department}, ${pwHash})
        ON CONFLICT (email) DO NOTHING
      `;
      const [row] = await tx`
        SELECT id FROM faculty_accounts WHERE email = ${f.email} LIMIT 1
      `;
      facultyIds.set(f.email, row.id);
    }

    const iseFacultyId = facultyIds.get("faculty@rvce.edu.in");
    const cseFacultyId = facultyIds.get("cse.faculty@rvce.edu.in");

    const studentSeeds = [
      ...Array.from({ length: 8 }, (_, idx) => {
        const n = String(idx + 1).padStart(3, "0");
        return {
          fullName: [
            "Aarav Kulkarni",
            "Bhavna Sharma",
            "Chetan Hegde",
            "Divya Nair",
            "Eshan Bhat",
            "Farah Siddiqui",
            "Gaurav Shetty",
            "Harini Prasad",
          ][idx],
          usn: `1RV24IS${n}`,
          studentId: `RVCE24BIS${n}`,
          department: "Information Science and Engineering",
          semester: 5,
          section: idx < 4 ? "A" : "B",
          graduationYear: 2028,
          email: `student.is${n}@rvce.edu.in`,
        };
      }),
      ...Array.from({ length: 4 }, (_, idx) => {
        const n = String(idx + 1).padStart(3, "0");
        return {
          fullName: ["Ishaan Verma", "Jahnvi Iyer", "Kiran Deshpande", "Meera Joshi"][idx],
          usn: `1RV24CS${n}`,
          studentId: `RVCE24BCS${n}`,
          department: "Computer Science and Engineering",
          semester: 5,
          section: "A",
          graduationYear: 2028,
          email: `student.cs${n}@rvce.edu.in`,
        };
      }),
    ];

    for (const s of studentSeeds) {
      await tx`
        INSERT INTO students (
          full_name, usn, student_id, department, semester, section,
          graduation_year, email, status, created_by_faculty_id
        ) VALUES (
          ${s.fullName}, ${s.usn}, ${s.studentId}, ${s.department},
          ${s.semester}, ${s.section}, ${s.graduationYear}, ${s.email},
          'enrolled', ${iseFacultyId}::uuid
        )
        ON CONFLICT (student_id) DO NOTHING
      `;
    }

    const today = istYmd(new Date());
    const termStart = mondayOfWeekYmd(today);
    const termEnd = addDaysYmd(termStart, 35);

    const courseSeeds = [
      {
        code: "IS352IA",
        title: "Cloud Computing & Distributed Systems",
        department: "Information Science and Engineering",
        semester: 5,
        section: "A",
        room: "ISE-301",
        daysOfWeek: [1, 3, 5],
        startTime: "09:00",
        endTime: "10:00",
        facultyId: iseFacultyId,
      },
      {
        code: "IS353IA",
        title: "Identity & Access Engineering",
        department: "Information Science and Engineering",
        semester: 5,
        section: null,
        room: "ISE-Lab-2",
        daysOfWeek: [2, 4],
        startTime: "11:15",
        endTime: "12:15",
        facultyId: iseFacultyId,
      },
      {
        code: "CS354IA",
        title: "Database Systems Architecture",
        department: "Computer Science and Engineering",
        semester: 5,
        section: "A",
        room: "CSE-204",
        daysOfWeek: [1, 4],
        startTime: "14:00",
        endTime: "15:00",
        facultyId: cseFacultyId,
      },
    ];

    const courseIds = new Map();
    for (const c of courseSeeds) {
      const existing = await tx`
        SELECT id FROM courses
        WHERE code = ${c.code} AND faculty_account_id = ${c.facultyId}::uuid AND archived_at IS NULL
        LIMIT 1
      `;
      let courseId = existing[0]?.id;
      if (!courseId) {
        const [inserted] = await tx`
          INSERT INTO courses (
            code, title, department, semester, section, room,
            days_of_week, start_time, end_time, term_start_date, term_end_date, faculty_account_id
          ) VALUES (
            ${c.code}, ${c.title}, ${c.department}, ${c.semester}, ${c.section}, ${c.room},
            ${`{${c.daysOfWeek.join(",")}}`}::smallint[], ${c.startTime}, ${c.endTime},
            ${termStart}::date, ${termEnd}::date, ${c.facultyId}::uuid
          )
          RETURNING id
        `;
        courseId = inserted.id;
      }
      courseIds.set(c.code, courseId);

      // Enroll matching synthetic cohort students
      await tx`
        INSERT INTO course_enrollments (course_id, student_id)
        SELECT ${courseId}::uuid, id FROM students
        WHERE archived_at IS NULL
          AND status = 'enrolled'
          AND department = ${c.department}
          AND semester = ${c.semester}
          AND (${c.section}::text IS NULL OR section = ${c.section})
        ON CONFLICT DO NOTHING
      `;

      // Generate recurring class occurrences across the 6-week window
      for (let offset = 0; offset <= 35; offset += 1) {
        const ymd = addDaysYmd(termStart, offset);
        const [yy, mm, dd] = ymd.split("-").map(Number);
        const dow = new Date(Date.UTC(yy, mm - 1, dd)).getUTCDay();
        if (!c.daysOfWeek.includes(dow)) continue;
        const startsAt = new Date(`${ymd}T${c.startTime}:00+05:30`);
        const endsAt = new Date(`${ymd}T${c.endTime}:00+05:30`);
        const opensAt = new Date(startsAt.getTime() - 10 * 60_000);
        const closesAt = new Date(endsAt.getTime() + 15 * 60_000);

        await tx`
          INSERT INTO class_sessions (
            course_id, title, course_code, room, starts_at, ends_at,
            attendance_opens_at, attendance_closes_at, state, created_by_faculty_id
          ) VALUES (
            ${courseId}::uuid, ${`${c.code}: ${c.title}`}, ${c.code}, ${c.room},
            ${startsAt.toISOString()}::timestamptz, ${endsAt.toISOString()}::timestamptz,
            ${opensAt.toISOString()}::timestamptz, ${closesAt.toISOString()}::timestamptz,
            'scheduled', ${c.facultyId}::uuid
          )
          ON CONFLICT DO NOTHING
        `;
      }
    }

    // Ensure one active demo class session today is open with code DEMO-CLOUD
    const cloudCourseId = courseIds.get("IS352IA");
    const liveStarts = new Date(`${today}T10:00:00+05:30`);
    const liveEnds = new Date(`${today}T11:00:00+05:30`);
    await tx`
      INSERT INTO class_sessions (
        course_id, title, course_code, room, starts_at, ends_at,
        attendance_opens_at, attendance_closes_at, state, created_by_faculty_id
      ) VALUES (
        ${cloudCourseId}::uuid, 'IS352IA: Cloud Computing Live Demo Lab', 'IS352IA', 'ISE-301',
        ${liveStarts.toISOString()}::timestamptz, ${liveEnds.toISOString()}::timestamptz,
        ${new Date(liveStarts.getTime() - 10 * 60_000).toISOString()}::timestamptz,
        ${new Date(liveEnds.getTime() + 15 * 60_000).toISOString()}::timestamptz,
        'open', ${iseFacultyId}::uuid
      )
      ON CONFLICT DO NOTHING
    `;
    const [liveClass] = await tx`
      SELECT id FROM class_sessions
      WHERE course_id = ${cloudCourseId}::uuid AND starts_at = ${liveStarts.toISOString()}::timestamptz
      LIMIT 1
    `;
    if (liveClass) {
      await tx`
        UPDATE class_sessions SET state = 'open', updated_at = clock_timestamp()
        WHERE id = ${liveClass.id}::uuid AND state IN ('scheduled', 'open')
      `;
      const scannerDigest = secretDigest(`class-scanner-password:${liveClass.id}:DEMO-CLOUD`);
      await tx`
        INSERT INTO class_scanner_access (
          class_session_id, password_hash, changed_by_faculty_id
        ) VALUES (${liveClass.id}::uuid, ${scannerDigest}, ${iseFacultyId}::uuid)
        ON CONFLICT (class_session_id) DO NOTHING
      `;
    }

    // Seed sample historical check-ins on a closed past session two days ago
    const pastYmd = addDaysYmd(today, -2);
    const pastStart = new Date(`${pastYmd}T09:00:00+05:30`);
    const pastEnd = new Date(`${pastYmd}T10:00:00+05:30`);
    await tx`
      INSERT INTO class_sessions (
        course_id, title, course_code, room, starts_at, ends_at,
        attendance_opens_at, attendance_closes_at, state, created_by_faculty_id
      ) VALUES (
        ${cloudCourseId}::uuid, 'IS352IA: Cloud Containers Tutorial', 'IS352IA', 'ISE-301',
        ${pastStart.toISOString()}::timestamptz, ${pastEnd.toISOString()}::timestamptz,
        ${new Date(pastStart.getTime() - 10 * 60_000).toISOString()}::timestamptz,
        ${new Date(pastEnd.getTime() + 15 * 60_000).toISOString()}::timestamptz,
        'closed', ${iseFacultyId}::uuid
      )
      ON CONFLICT DO NOTHING
    `;
    const [pastClass] = await tx`
      SELECT id FROM class_sessions
      WHERE course_id = ${cloudCourseId}::uuid AND starts_at = ${pastStart.toISOString()}::timestamptz
      LIMIT 1
    `;
    if (pastClass) {
      let [scannerRow] = await tx`
        SELECT id FROM scanner_sessions
        WHERE class_session_id = ${pastClass.id}::uuid AND faculty_account_id = ${iseFacultyId}::uuid
        LIMIT 1
      `;
      if (!scannerRow) {
        [scannerRow] = await tx`
          INSERT INTO scanner_sessions (
            class_session_id, operator_label, faculty_account_id, expires_at, created_at
          ) VALUES (
            ${pastClass.id}::uuid, 'Dr. Ananya Rao', ${iseFacultyId}::uuid,
            ${new Date(pastEnd.getTime() + 8 * 3600_000).toISOString()}::timestamptz,
            ${pastStart.toISOString()}::timestamptz
          )
          RETURNING id
        `;
      }
      const sampleMethods = ["usn_entry", "student_id_barcode", "student_id_ocr"];
      const iseStudents = await tx`
        SELECT id FROM students WHERE usn IN ('1RV24IS001', '1RV24IS002', '1RV24IS003') ORDER BY usn
      `;
      for (let i = 0; i < iseStudents.length; i += 1) {
        await tx`
          INSERT INTO attendance (
            student_id, class_session_id, scanner_session_id,
            checked_in_at, input_method, student_status_at_checkin, state
          ) VALUES (
            ${iseStudents[i].id}::uuid, ${pastClass.id}::uuid, ${scannerRow.id}::uuid,
            ${new Date(pastStart.getTime() + (i + 1) * 60_000).toISOString()}::timestamptz,
            ${sampleMethods[i % sampleMethods.length]}, 'enrolled', 'recorded'
          )
          ON CONFLICT (class_session_id, student_id) DO NOTHING
        `;
      }
    }
  });

  console.log("Demo data seeded cleanly.");
  console.log(
    `Faculty demo accounts: faculty@rvce.edu.in & cse.faculty@rvce.edu.in (password: ${demoPassword})`,
  );
  console.log("Open demo lab scanner code: DEMO-CLOUD");
} finally {
  await sql.end();
}
