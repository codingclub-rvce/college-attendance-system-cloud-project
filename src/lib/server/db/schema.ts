import {
  pgTable,
  uuid,
  text,
  timestamp,
  smallint,
  bigint,
  boolean,
  date,
  jsonb,
  customType,
  index,
  uniqueIndex,
  unique,
  check,
  foreignKey,
  primaryKey,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType() {
    return "bytea";
  },
});

export { ALLOWED_DEPARTMENTS, type AllowedDepartment } from "@/lib/college-fields";

// =============================================================================
// 1. faculty_accounts
// =============================================================================
export const facultyAccounts = pgTable(
  "faculty_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull().unique(),
    fullName: text("full_name").notNull(),
    employeeId: text("employee_id").unique(),
    department: text("department"),
    passwordHash: text("password_hash").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    authorizationVersion: bigint("authorization_version", { mode: "bigint" })
      .notNull()
      .default(sql`1`),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "faculty_accounts_email_check",
      sql`length(trim(${table.email})) > 0 AND ${table.email} = lower(trim(${table.email}))`,
    ),
    check("faculty_accounts_full_name_check", sql`length(trim(${table.fullName})) > 0`),
    check(
      "faculty_accounts_employee_id_check",
      sql`${table.employeeId} IS NULL OR (length(trim(${table.employeeId})) > 0 AND ${table.employeeId} = upper(trim(${table.employeeId})))`,
    ),
    check(
      "faculty_accounts_department_check",
      sql`${table.department} IS NULL OR ${table.department} IN ('Aerospace Engineering', 'Biotechnology', 'Chemical Engineering', 'Civil Engineering', 'Computer Science and Engineering', 'Computer Science and Engineering (Artificial Intelligence & Machine Learning)', 'Computer Science and Engineering (Cyber Security)', 'Computer Science and Engineering (Data Science)', 'Electrical and Electronics Engineering', 'Electronics and Communication Engineering', 'Electronics and Instrumentation Engineering', 'Electronics and Telecommunication Engineering', 'Industrial Engineering and Management', 'Information Science and Engineering', 'Mechanical Engineering')`,
    ),
    check("faculty_accounts_password_hash_check", sql`length(trim(${table.passwordHash})) > 0`),
    check("faculty_accounts_authorization_version_check", sql`${table.authorizationVersion} > 0`),
  ],
);

// =============================================================================
// 2. faculty_sessions
// =============================================================================
export const facultySessions = pgTable(
  "faculty_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull().unique(),
    facultyAccountId: uuid("faculty_account_id")
      .notNull()
      .references(() => facultyAccounts.id, { onDelete: "restrict" }),
    authorizationVersion: bigint("authorization_version", { mode: "bigint" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
  },
  (table) => [
    check("faculty_sessions_authorization_version_check", sql`${table.authorizationVersion} > 0`),
    check("faculty_sessions_token_hash_check", sql`${table.tokenHash} ~ '^[a-f0-9]{64}$'`),
    check("faculty_sessions_expiry_check", sql`${table.expiresAt} > ${table.createdAt}`),
    index("faculty_sessions_account_id_idx").on(table.facultyAccountId),
    index("faculty_sessions_expiry_idx").on(table.expiresAt),
  ],
);

// =============================================================================
// 3. faculty_login_attempts
// =============================================================================
export const facultyLoginAttempts = pgTable(
  "faculty_login_attempts",
  {
    bucket: text("bucket").primaryKey(),
    windowStartedAt: timestamp("window_started_at", { withTimezone: true, mode: "date" }).notNull(),
    attempts: smallint("attempts").notNull(),
    blockedUntil: timestamp("blocked_until", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    check("faculty_login_attempts_bucket_check", sql`${table.bucket} ~ '^[a-f0-9]{64}$'`),
    check("faculty_login_attempts_attempts_check", sql`${table.attempts} >= 0`),
  ],
);

// =============================================================================
// 4. api_rate_limits
// =============================================================================
export const apiRateLimits = pgTable(
  "api_rate_limits",
  {
    bucket: text("bucket").primaryKey(),
    windowStartedAt: timestamp("window_started_at", { withTimezone: true, mode: "date" }).notNull(),
    requests: smallint("requests").notNull(),
  },
  (table) => [
    check("api_rate_limits_bucket_check", sql`${table.bucket} ~ '^[a-f0-9]{64}$'`),
    check("api_rate_limits_requests_check", sql`${table.requests} >= 0`),
  ],
);

// =============================================================================
// 5. students
// =============================================================================
export const students = pgTable(
  "students",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fullName: text("full_name").notNull(),
    usn: text("usn").unique(),
    studentId: text("student_id").notNull().unique(),
    department: text("department"),
    semester: smallint("semester"),
    section: text("section"),
    graduationYear: smallint("graduation_year"),
    email: text("email"),
    phone: text("phone"),
    status: text("status").notNull().default("enrolled"),
    archivedAt: timestamp("archived_at", { withTimezone: true, mode: "date" }),
    createdByFacultyId: uuid("created_by_faculty_id")
      .notNull()
      .references(() => facultyAccounts.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    check("students_full_name_check", sql`length(trim(${table.fullName})) > 0`),
    check(
      "students_usn_check",
      sql`${table.usn} IS NULL OR (length(trim(${table.usn})) > 0 AND ${table.usn} = upper(trim(${table.usn})))`,
    ),
    check(
      "students_student_id_check",
      sql`length(trim(${table.studentId})) > 0 AND ${table.studentId} = upper(trim(${table.studentId}))`,
    ),
    check(
      "students_department_check",
      sql`${table.department} IS NULL OR ${table.department} IN ('Aerospace Engineering', 'Biotechnology', 'Chemical Engineering', 'Civil Engineering', 'Computer Science and Engineering', 'Computer Science and Engineering (Artificial Intelligence & Machine Learning)', 'Computer Science and Engineering (Cyber Security)', 'Computer Science and Engineering (Data Science)', 'Electrical and Electronics Engineering', 'Electronics and Communication Engineering', 'Electronics and Instrumentation Engineering', 'Electronics and Telecommunication Engineering', 'Industrial Engineering and Management', 'Information Science and Engineering', 'Mechanical Engineering')`,
    ),
    check(
      "students_semester_check",
      sql`${table.semester} IS NULL OR (${table.semester} >= 1 AND ${table.semester} <= 8)`,
    ),
    check(
      "students_section_check",
      sql`${table.section} IS NULL OR (length(trim(${table.section})) > 0 AND length(trim(${table.section})) <= 10)`,
    ),
    check(
      "students_graduation_year_check",
      sql`${table.graduationYear} IS NULL OR ${table.graduationYear} > 0`,
    ),
    check("students_email_check", sql`${table.email} IS NULL OR length(trim(${table.email})) > 0`),
    check("students_phone_check", sql`${table.phone} IS NULL OR length(trim(${table.phone})) > 0`),
    check("students_status_check", sql`${table.status} IN ('enrolled', 'inactive')`),
    index("students_dept_sem_sec_id_idx").on(
      table.department,
      table.semester,
      table.section,
      table.id,
    ),
    index("students_grad_year_id_idx").on(table.graduationYear, table.id),
    index("students_full_name_trgm_idx").using("gin", sql`lower(${table.fullName}) gin_trgm_ops`),
    index("students_usn_trgm_idx").using("gin", sql`${table.usn} gin_trgm_ops`),
    index("students_student_id_trgm_idx").using("gin", sql`${table.studentId} gin_trgm_ops`),
  ],
);

// =============================================================================
// 6. courses
// =============================================================================
export const courses = pgTable(
  "courses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    title: text("title").notNull(),
    department: text("department"),
    semester: smallint("semester"),
    section: text("section"),
    room: text("room"),
    daysOfWeek: smallint("days_of_week").array().notNull(),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
    termStartDate: date("term_start_date", { mode: "string" }).notNull(),
    termEndDate: date("term_end_date", { mode: "string" }).notNull(),
    facultyAccountId: uuid("faculty_account_id")
      .notNull()
      .references(() => facultyAccounts.id, { onDelete: "restrict" }),
    archivedAt: timestamp("archived_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    check("courses_code_check", sql`length(trim(${table.code})) > 0`),
    check("courses_title_check", sql`length(trim(${table.title})) > 0`),
    check(
      "courses_department_check",
      sql`${table.department} IS NULL OR ${table.department} IN ('Aerospace Engineering', 'Biotechnology', 'Chemical Engineering', 'Civil Engineering', 'Computer Science and Engineering', 'Computer Science and Engineering (Artificial Intelligence & Machine Learning)', 'Computer Science and Engineering (Cyber Security)', 'Computer Science and Engineering (Data Science)', 'Electrical and Electronics Engineering', 'Electronics and Communication Engineering', 'Electronics and Instrumentation Engineering', 'Electronics and Telecommunication Engineering', 'Industrial Engineering and Management', 'Information Science and Engineering', 'Mechanical Engineering')`,
    ),
    check(
      "courses_semester_check",
      sql`${table.semester} IS NULL OR (${table.semester} >= 1 AND ${table.semester} <= 8)`,
    ),
    check(
      "courses_section_check",
      sql`${table.section} IS NULL OR (length(trim(${table.section})) > 0 AND length(trim(${table.section})) <= 10)`,
    ),
    check(
      "courses_days_of_week_check",
      sql`coalesce(cardinality(${table.daysOfWeek}), 0) > 0 AND ${table.daysOfWeek} <@ ARRAY[0,1,2,3,4,5,6]::smallint[]`,
    ),
    check("courses_start_time_check", sql`${table.startTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
    check(
      "courses_end_time_check",
      sql`${table.endTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND ${table.endTime} > ${table.startTime}`,
    ),
    check("courses_term_dates_check", sql`${table.termEndDate} >= ${table.termStartDate}`),
    index("courses_faculty_id_idx").on(table.facultyAccountId, table.id),
    index("courses_cohort_idx").on(table.department, table.semester, table.section),
  ],
);

// =============================================================================
// 7. course_enrollments
// =============================================================================
export const courseEnrollments = pgTable(
  "course_enrollments",
  {
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    enrolledAt: timestamp("enrolled_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.courseId, table.studentId] }),
    index("course_enrollments_student_id_idx").on(table.studentId),
  ],
);

// =============================================================================
// 8. class_sessions
// =============================================================================
export const classSessions = pgTable(
  "class_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id").references(() => courses.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    courseCode: text("course_code"),
    room: text("room"),
    startsAt: timestamp("starts_at", { withTimezone: true, mode: "date" }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true, mode: "date" }).notNull(),
    attendanceOpensAt: timestamp("attendance_opens_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    attendanceClosesAt: timestamp("attendance_closes_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    state: text("state").notNull().default("scheduled"),
    createdByFacultyId: uuid("created_by_faculty_id")
      .notNull()
      .references(() => facultyAccounts.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    check("class_sessions_title_check", sql`length(trim(${table.title})) > 0`),
    check("class_sessions_schedule_check", sql`${table.endsAt} > ${table.startsAt}`),
    check(
      "class_sessions_attendance_window_check",
      sql`${table.attendanceClosesAt} > ${table.attendanceOpensAt}`,
    ),
    check(
      "class_sessions_state_check",
      sql`${table.state} IN ('scheduled', 'open', 'closed', 'archived')`,
    ),
    uniqueIndex("class_sessions_course_starts_unique")
      .on(table.courseId, table.startsAt)
      .where(sql`${table.courseId} IS NOT NULL AND ${table.state} <> 'archived'`),
    index("class_sessions_starts_at_id_idx").on(table.startsAt, table.id),
    index("class_sessions_course_starts_idx").on(table.courseId, table.startsAt),
  ],
);

// =============================================================================
// 9. class_scanner_access
// =============================================================================
export const classScannerAccess = pgTable(
  "class_scanner_access",
  {
    classSessionId: uuid("class_session_id")
      .primaryKey()
      .references(() => classSessions.id, { onDelete: "restrict" }),
    passwordHash: text("password_hash").notNull(),
    credentialVersion: bigint("credential_version", { mode: "bigint" })
      .notNull()
      .default(sql`1`),
    changedByFacultyId: uuid("changed_by_faculty_id")
      .notNull()
      .references(() => facultyAccounts.id, { onDelete: "restrict" }),
    changedAt: timestamp("changed_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    check("class_scanner_access_password_hash_check", sql`length(trim(${table.passwordHash})) > 0`),
    check("class_scanner_access_credential_version_check", sql`${table.credentialVersion} > 0`),
  ],
);

// =============================================================================
// 10. scanner_sessions
// =============================================================================
export const scannerSessions = pgTable(
  "scanner_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    classSessionId: uuid("class_session_id")
      .notNull()
      .references(() => classSessions.id, { onDelete: "restrict" }),
    operatorLabel: text("operator_label").notNull(),
    facultyAccountId: uuid("faculty_account_id").references(() => facultyAccounts.id, {
      onDelete: "restrict",
    }),
    tokenDigest: bytea("token_digest"),
    credentialVersion: bigint("credential_version", { mode: "bigint" })
      .notNull()
      .default(sql`0`),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    unique("scanner_sessions_id_class_unique").on(table.id, table.classSessionId),
    uniqueIndex("scanner_sessions_token_digest_unique")
      .on(table.tokenDigest)
      .where(sql`${table.tokenDigest} IS NOT NULL`),
    uniqueIndex("scanner_sessions_faculty_class_unique")
      .on(table.classSessionId, table.facultyAccountId)
      .where(sql`${table.facultyAccountId} IS NOT NULL AND ${table.revokedAt} IS NULL`),
    check("scanner_sessions_operator_label_check", sql`length(trim(${table.operatorLabel})) > 0`),
    check("scanner_sessions_credential_version_check", sql`${table.credentialVersion} >= 0`),
    check("scanner_sessions_expiry_check", sql`${table.expiresAt} > ${table.createdAt}`),
    index("scanner_sessions_class_created_id_idx").on(
      table.classSessionId,
      table.createdAt,
      table.id,
    ),
  ],
);

// =============================================================================
// 11. attendance
// =============================================================================
export const attendance = pgTable(
  "attendance",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "restrict" }),
    classSessionId: uuid("class_session_id")
      .notNull()
      .references(() => classSessions.id, { onDelete: "restrict" }),
    scannerSessionId: uuid("scanner_session_id").notNull(),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    inputMethod: text("input_method").notNull(),
    studentStatusAtCheckin: text("student_status_at_checkin").notNull(),
    state: text("state").notNull().default("recorded"),
    stateChangedAt: timestamp("state_changed_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    unique("attendance_class_student_unique").on(table.classSessionId, table.studentId),
    foreignKey({
      columns: [table.scannerSessionId, table.classSessionId],
      foreignColumns: [scannerSessions.id, scannerSessions.classSessionId],
      name: "attendance_scanner_session_class_fk",
    }).onDelete("restrict"),
    check(
      "attendance_input_method_check",
      sql`${table.inputMethod} IN ('student_id_ocr', 'student_id_barcode', 'usn_entry')`,
    ),
    check(
      "attendance_student_status_at_checkin_check",
      sql`${table.studentStatusAtCheckin} IN ('enrolled', 'inactive')`,
    ),
    check("attendance_state_check", sql`${table.state} IN ('recorded', 'voided')`),
    index("attendance_student_checked_in_idx").on(table.studentId, table.checkedInAt, table.id),
    index("attendance_class_checked_in_idx").on(table.classSessionId, table.checkedInAt, table.id),
  ],
);

// =============================================================================
// 12. audit_events
// =============================================================================
export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    occurredAt: timestamp("occurred_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    action: text("action").notNull(),
    actorType: text("actor_type").notNull(),
    actorFacultyId: uuid("actor_faculty_id").references(() => facultyAccounts.id, {
      onDelete: "restrict",
    }),
    actorScannerSessionId: uuid("actor_scanner_session_id").references(() => scannerSessions.id, {
      onDelete: "restrict",
    }),
    subjectType: text("subject_type").notNull(),
    subjectId: uuid("subject_id").notNull(),
    changes: jsonb("changes").notNull(),
  },
  (table) => [
    check("audit_events_action_check", sql`length(trim(${table.action})) > 0`),
    check(
      "audit_events_actor_type_check",
      sql`${table.actorType} IN ('faculty', 'scanner', 'system')`,
    ),
    check("audit_events_subject_type_check", sql`length(trim(${table.subjectType})) > 0`),
    check(
      "audit_events_actor_shape_check",
      sql`(${table.actorType} = 'faculty' AND ${table.actorFacultyId} IS NOT NULL AND ${table.actorScannerSessionId} IS NULL) OR (${table.actorType} = 'scanner' AND ${table.actorScannerSessionId} IS NOT NULL AND ${table.actorFacultyId} IS NULL) OR (${table.actorType} = 'system' AND ${table.actorFacultyId} IS NULL AND ${table.actorScannerSessionId} IS NULL)`,
    ),
    index("audit_events_roster_receipt_idx")
      .on(table.actorFacultyId, sql`(${table.changes}->>'receiptKey')`)
      .where(sql`${table.action} = 'student.import_completed'`),
    index("audit_events_subject_history_idx").on(
      table.subjectType,
      table.subjectId,
      table.occurredAt,
      table.id,
    ),
  ],
);
