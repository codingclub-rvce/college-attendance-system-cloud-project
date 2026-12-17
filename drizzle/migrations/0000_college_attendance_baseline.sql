CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "api_rate_limits" (
	"bucket" text PRIMARY KEY NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL,
	"requests" smallint NOT NULL,
	CONSTRAINT "api_rate_limits_bucket_check" CHECK ("api_rate_limits"."bucket" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "api_rate_limits_requests_check" CHECK ("api_rate_limits"."requests" >= 0)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "attendance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"class_session_id" uuid NOT NULL,
	"scanner_session_id" uuid NOT NULL,
	"checked_in_at" timestamp with time zone DEFAULT now() NOT NULL,
	"input_method" text NOT NULL,
	"student_status_at_checkin" text NOT NULL,
	"state" text DEFAULT 'recorded' NOT NULL,
	"state_changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_class_student_unique" UNIQUE("class_session_id","student_id"),
	CONSTRAINT "attendance_input_method_check" CHECK ("attendance"."input_method" IN ('student_id_ocr', 'student_id_barcode', 'usn_entry')),
	CONSTRAINT "attendance_student_status_at_checkin_check" CHECK ("attendance"."student_status_at_checkin" IN ('enrolled', 'inactive')),
	CONSTRAINT "attendance_state_check" CHECK ("attendance"."state" IN ('recorded', 'voided'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"action" text NOT NULL,
	"actor_type" text NOT NULL,
	"actor_faculty_id" uuid,
	"actor_scanner_session_id" uuid,
	"subject_type" text NOT NULL,
	"subject_id" uuid NOT NULL,
	"changes" jsonb NOT NULL,
	CONSTRAINT "audit_events_action_check" CHECK (length(trim("audit_events"."action")) > 0),
	CONSTRAINT "audit_events_actor_type_check" CHECK ("audit_events"."actor_type" IN ('faculty', 'scanner', 'system')),
	CONSTRAINT "audit_events_subject_type_check" CHECK (length(trim("audit_events"."subject_type")) > 0),
	CONSTRAINT "audit_events_actor_shape_check" CHECK (("audit_events"."actor_type" = 'faculty' AND "audit_events"."actor_faculty_id" IS NOT NULL AND "audit_events"."actor_scanner_session_id" IS NULL) OR ("audit_events"."actor_type" = 'scanner' AND "audit_events"."actor_scanner_session_id" IS NOT NULL AND "audit_events"."actor_faculty_id" IS NULL) OR ("audit_events"."actor_type" = 'system' AND "audit_events"."actor_faculty_id" IS NULL AND "audit_events"."actor_scanner_session_id" IS NULL))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "class_scanner_access" (
	"class_session_id" uuid PRIMARY KEY NOT NULL,
	"password_hash" text NOT NULL,
	"credential_version" bigint DEFAULT 1 NOT NULL,
	"changed_by_faculty_id" uuid NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "class_scanner_access_password_hash_check" CHECK (length(trim("class_scanner_access"."password_hash")) > 0),
	CONSTRAINT "class_scanner_access_credential_version_check" CHECK ("class_scanner_access"."credential_version" > 0)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "class_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid,
	"title" text NOT NULL,
	"course_code" text,
	"room" text,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"attendance_opens_at" timestamp with time zone NOT NULL,
	"attendance_closes_at" timestamp with time zone NOT NULL,
	"state" text DEFAULT 'scheduled' NOT NULL,
	"created_by_faculty_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "class_sessions_title_check" CHECK (length(trim("class_sessions"."title")) > 0),
	CONSTRAINT "class_sessions_schedule_check" CHECK ("class_sessions"."ends_at" > "class_sessions"."starts_at"),
	CONSTRAINT "class_sessions_attendance_window_check" CHECK ("class_sessions"."attendance_closes_at" > "class_sessions"."attendance_opens_at"),
	CONSTRAINT "class_sessions_state_check" CHECK ("class_sessions"."state" IN ('scheduled', 'open', 'closed', 'archived'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "course_enrollments" (
	"course_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"enrolled_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_enrollments_course_id_student_id_pk" PRIMARY KEY("course_id","student_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"title" text NOT NULL,
	"department" text,
	"semester" smallint,
	"section" text,
	"room" text,
	"days_of_week" smallint[] NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"term_start_date" date NOT NULL,
	"term_end_date" date NOT NULL,
	"faculty_account_id" uuid NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "courses_code_check" CHECK (length(trim("courses"."code")) > 0),
	CONSTRAINT "courses_title_check" CHECK (length(trim("courses"."title")) > 0),
	CONSTRAINT "courses_department_check" CHECK ("courses"."department" IS NULL OR "courses"."department" IN ('Aerospace Engineering', 'Biotechnology', 'Chemical Engineering', 'Civil Engineering', 'Computer Science and Engineering', 'Computer Science and Engineering (Artificial Intelligence & Machine Learning)', 'Computer Science and Engineering (Cyber Security)', 'Computer Science and Engineering (Data Science)', 'Electrical and Electronics Engineering', 'Electronics and Communication Engineering', 'Electronics and Instrumentation Engineering', 'Electronics and Telecommunication Engineering', 'Industrial Engineering and Management', 'Information Science and Engineering', 'Mechanical Engineering')),
	CONSTRAINT "courses_semester_check" CHECK ("courses"."semester" IS NULL OR ("courses"."semester" >= 1 AND "courses"."semester" <= 8)),
	CONSTRAINT "courses_section_check" CHECK ("courses"."section" IS NULL OR (length(trim("courses"."section")) > 0 AND length(trim("courses"."section")) <= 10)),
	CONSTRAINT "courses_days_of_week_check" CHECK (coalesce(cardinality("courses"."days_of_week"), 0) > 0 AND "courses"."days_of_week" <@ ARRAY[0,1,2,3,4,5,6]::smallint[]),
	CONSTRAINT "courses_start_time_check" CHECK ("courses"."start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
	CONSTRAINT "courses_end_time_check" CHECK ("courses"."end_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "courses"."end_time" > "courses"."start_time"),
	CONSTRAINT "courses_term_dates_check" CHECK ("courses"."term_end_date" >= "courses"."term_start_date")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "faculty_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"full_name" text NOT NULL,
	"employee_id" text,
	"department" text,
	"password_hash" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"authorization_version" bigint DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "faculty_accounts_email_unique" UNIQUE("email"),
	CONSTRAINT "faculty_accounts_employee_id_unique" UNIQUE("employee_id"),
	CONSTRAINT "faculty_accounts_email_check" CHECK (length(trim("faculty_accounts"."email")) > 0 AND "faculty_accounts"."email" = lower(trim("faculty_accounts"."email"))),
	CONSTRAINT "faculty_accounts_full_name_check" CHECK (length(trim("faculty_accounts"."full_name")) > 0),
	CONSTRAINT "faculty_accounts_employee_id_check" CHECK ("faculty_accounts"."employee_id" IS NULL OR (length(trim("faculty_accounts"."employee_id")) > 0 AND "faculty_accounts"."employee_id" = upper(trim("faculty_accounts"."employee_id")))),
	CONSTRAINT "faculty_accounts_department_check" CHECK ("faculty_accounts"."department" IS NULL OR "faculty_accounts"."department" IN ('Aerospace Engineering', 'Biotechnology', 'Chemical Engineering', 'Civil Engineering', 'Computer Science and Engineering', 'Computer Science and Engineering (Artificial Intelligence & Machine Learning)', 'Computer Science and Engineering (Cyber Security)', 'Computer Science and Engineering (Data Science)', 'Electrical and Electronics Engineering', 'Electronics and Communication Engineering', 'Electronics and Instrumentation Engineering', 'Electronics and Telecommunication Engineering', 'Industrial Engineering and Management', 'Information Science and Engineering', 'Mechanical Engineering')),
	CONSTRAINT "faculty_accounts_password_hash_check" CHECK (length(trim("faculty_accounts"."password_hash")) > 0),
	CONSTRAINT "faculty_accounts_authorization_version_check" CHECK ("faculty_accounts"."authorization_version" > 0)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "faculty_login_attempts" (
	"bucket" text PRIMARY KEY NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL,
	"attempts" smallint NOT NULL,
	"blocked_until" timestamp with time zone,
	CONSTRAINT "faculty_login_attempts_bucket_check" CHECK ("faculty_login_attempts"."bucket" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "faculty_login_attempts_attempts_check" CHECK ("faculty_login_attempts"."attempts" >= 0)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "faculty_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" text NOT NULL,
	"faculty_account_id" uuid NOT NULL,
	"authorization_version" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "faculty_sessions_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "faculty_sessions_authorization_version_check" CHECK ("faculty_sessions"."authorization_version" > 0),
	CONSTRAINT "faculty_sessions_token_hash_check" CHECK ("faculty_sessions"."token_hash" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "faculty_sessions_expiry_check" CHECK ("faculty_sessions"."expires_at" > "faculty_sessions"."created_at")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "scanner_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"class_session_id" uuid NOT NULL,
	"operator_label" text NOT NULL,
	"faculty_account_id" uuid,
	"token_digest" "bytea",
	"credential_version" bigint DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scanner_sessions_id_class_unique" UNIQUE("id","class_session_id"),
	CONSTRAINT "scanner_sessions_operator_label_check" CHECK (length(trim("scanner_sessions"."operator_label")) > 0),
	CONSTRAINT "scanner_sessions_credential_version_check" CHECK ("scanner_sessions"."credential_version" >= 0),
	CONSTRAINT "scanner_sessions_expiry_check" CHECK ("scanner_sessions"."expires_at" > "scanner_sessions"."created_at")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "students" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" text NOT NULL,
	"usn" text,
	"student_id" text NOT NULL,
	"department" text,
	"semester" smallint,
	"section" text,
	"graduation_year" smallint,
	"email" text,
	"phone" text,
	"status" text DEFAULT 'enrolled' NOT NULL,
	"archived_at" timestamp with time zone,
	"created_by_faculty_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "students_usn_unique" UNIQUE("usn"),
	CONSTRAINT "students_student_id_unique" UNIQUE("student_id"),
	CONSTRAINT "students_full_name_check" CHECK (length(trim("students"."full_name")) > 0),
	CONSTRAINT "students_usn_check" CHECK ("students"."usn" IS NULL OR (length(trim("students"."usn")) > 0 AND "students"."usn" = upper(trim("students"."usn")))),
	CONSTRAINT "students_student_id_check" CHECK (length(trim("students"."student_id")) > 0 AND "students"."student_id" = upper(trim("students"."student_id"))),
	CONSTRAINT "students_department_check" CHECK ("students"."department" IS NULL OR "students"."department" IN ('Aerospace Engineering', 'Biotechnology', 'Chemical Engineering', 'Civil Engineering', 'Computer Science and Engineering', 'Computer Science and Engineering (Artificial Intelligence & Machine Learning)', 'Computer Science and Engineering (Cyber Security)', 'Computer Science and Engineering (Data Science)', 'Electrical and Electronics Engineering', 'Electronics and Communication Engineering', 'Electronics and Instrumentation Engineering', 'Electronics and Telecommunication Engineering', 'Industrial Engineering and Management', 'Information Science and Engineering', 'Mechanical Engineering')),
	CONSTRAINT "students_semester_check" CHECK ("students"."semester" IS NULL OR ("students"."semester" >= 1 AND "students"."semester" <= 8)),
	CONSTRAINT "students_section_check" CHECK ("students"."section" IS NULL OR (length(trim("students"."section")) > 0 AND length(trim("students"."section")) <= 10)),
	CONSTRAINT "students_graduation_year_check" CHECK ("students"."graduation_year" IS NULL OR "students"."graduation_year" > 0),
	CONSTRAINT "students_email_check" CHECK ("students"."email" IS NULL OR length(trim("students"."email")) > 0),
	CONSTRAINT "students_phone_check" CHECK ("students"."phone" IS NULL OR length(trim("students"."phone")) > 0),
	CONSTRAINT "students_status_check" CHECK ("students"."status" IN ('enrolled', 'inactive'))
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "attendance" ADD CONSTRAINT "attendance_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "attendance" ADD CONSTRAINT "attendance_class_session_id_class_sessions_id_fk" FOREIGN KEY ("class_session_id") REFERENCES "public"."class_sessions"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "attendance" ADD CONSTRAINT "attendance_scanner_session_class_fk" FOREIGN KEY ("scanner_session_id","class_session_id") REFERENCES "public"."scanner_sessions"("id","class_session_id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actor_faculty_id_faculty_accounts_id_fk" FOREIGN KEY ("actor_faculty_id") REFERENCES "public"."faculty_accounts"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actor_scanner_session_id_scanner_sessions_id_fk" FOREIGN KEY ("actor_scanner_session_id") REFERENCES "public"."scanner_sessions"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "class_scanner_access" ADD CONSTRAINT "class_scanner_access_class_session_id_class_sessions_id_fk" FOREIGN KEY ("class_session_id") REFERENCES "public"."class_sessions"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "class_scanner_access" ADD CONSTRAINT "class_scanner_access_changed_by_faculty_id_faculty_accounts_id_fk" FOREIGN KEY ("changed_by_faculty_id") REFERENCES "public"."faculty_accounts"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "class_sessions" ADD CONSTRAINT "class_sessions_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "class_sessions" ADD CONSTRAINT "class_sessions_created_by_faculty_id_faculty_accounts_id_fk" FOREIGN KEY ("created_by_faculty_id") REFERENCES "public"."faculty_accounts"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "course_enrollments" ADD CONSTRAINT "course_enrollments_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "course_enrollments" ADD CONSTRAINT "course_enrollments_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "courses" ADD CONSTRAINT "courses_faculty_account_id_faculty_accounts_id_fk" FOREIGN KEY ("faculty_account_id") REFERENCES "public"."faculty_accounts"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "faculty_sessions" ADD CONSTRAINT "faculty_sessions_faculty_account_id_faculty_accounts_id_fk" FOREIGN KEY ("faculty_account_id") REFERENCES "public"."faculty_accounts"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "scanner_sessions" ADD CONSTRAINT "scanner_sessions_class_session_id_class_sessions_id_fk" FOREIGN KEY ("class_session_id") REFERENCES "public"."class_sessions"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "scanner_sessions" ADD CONSTRAINT "scanner_sessions_faculty_account_id_faculty_accounts_id_fk" FOREIGN KEY ("faculty_account_id") REFERENCES "public"."faculty_accounts"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "students" ADD CONSTRAINT "students_created_by_faculty_id_faculty_accounts_id_fk" FOREIGN KEY ("created_by_faculty_id") REFERENCES "public"."faculty_accounts"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "attendance_student_checked_in_idx" ON "attendance" USING btree ("student_id","checked_in_at","id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "attendance_class_checked_in_idx" ON "attendance" USING btree ("class_session_id","checked_in_at","id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_events_roster_receipt_idx" ON "audit_events" USING btree ("actor_faculty_id",("changes"->>'receiptKey')) WHERE "audit_events"."action" = 'student.import_completed';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_events_subject_history_idx" ON "audit_events" USING btree ("subject_type","subject_id","occurred_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "class_sessions_course_starts_unique" ON "class_sessions" USING btree ("course_id","starts_at") WHERE "class_sessions"."course_id" IS NOT NULL AND "class_sessions"."state" <> 'archived';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "class_sessions_starts_at_id_idx" ON "class_sessions" USING btree ("starts_at","id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "class_sessions_course_starts_idx" ON "class_sessions" USING btree ("course_id","starts_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "course_enrollments_student_id_idx" ON "course_enrollments" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "courses_faculty_id_idx" ON "courses" USING btree ("faculty_account_id","id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "courses_cohort_idx" ON "courses" USING btree ("department","semester","section");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "faculty_sessions_account_id_idx" ON "faculty_sessions" USING btree ("faculty_account_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "faculty_sessions_expiry_idx" ON "faculty_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "scanner_sessions_token_digest_unique" ON "scanner_sessions" USING btree ("token_digest") WHERE "scanner_sessions"."token_digest" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "scanner_sessions_faculty_class_unique" ON "scanner_sessions" USING btree ("class_session_id","faculty_account_id") WHERE "scanner_sessions"."faculty_account_id" IS NOT NULL AND "scanner_sessions"."revoked_at" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "scanner_sessions_class_created_id_idx" ON "scanner_sessions" USING btree ("class_session_id","created_at","id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "students_dept_sem_sec_id_idx" ON "students" USING btree ("department","semester","section","id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "students_grad_year_id_idx" ON "students" USING btree ("graduation_year","id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "students_full_name_trgm_idx" ON "students" USING gin (lower("full_name") gin_trgm_ops);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "students_usn_trgm_idx" ON "students" USING gin ("usn" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "students_student_id_trgm_idx" ON "students" USING gin ("student_id" gin_trgm_ops);