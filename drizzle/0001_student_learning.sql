CREATE TABLE "question_attempts" (
	"user_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"question_key" text NOT NULL,
	"choice" integer NOT NULL,
	"correct" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "question_attempts_user_id_request_id_pk" PRIMARY KEY("user_id","request_id")
);
--> statement-breakpoint
CREATE TABLE "study_days" (
	"user_id" uuid NOT NULL,
	"day" text NOT NULL,
	"seconds" integer DEFAULT 0 NOT NULL,
	"last_seen" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "study_days_user_id_day_pk" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
CREATE TABLE "student_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"email" text,
	"picture" text,
	"disabled_at" timestamp with time zone,
	"access_until" timestamp with time zone,
	"last_login" timestamp with time zone,
	"resume_lesson" text,
	"resume_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "resource_positions" (
	"user_id" uuid NOT NULL,
	"resource_key" text NOT NULL,
	"seconds" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "resource_positions_user_id_resource_key_pk" PRIMARY KEY("user_id","resource_key"),
	CONSTRAINT "valid_position" CHECK ("resource_positions"."seconds" >= 0)
);
--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "topic" text;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "resources" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "roadmaps" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "question_attempts" ADD CONSTRAINT "question_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_attempts" ADD CONSTRAINT "question_attempts_question_key_questions_key_fk" FOREIGN KEY ("question_key") REFERENCES "public"."questions"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_days" ADD CONSTRAINT "study_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_resume_lesson_lessons_key_fk" FOREIGN KEY ("resume_lesson") REFERENCES "public"."lessons"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_positions" ADD CONSTRAINT "resource_positions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_positions" ADD CONSTRAINT "resource_positions_resource_key_resources_key_fk" FOREIGN KEY ("resource_key") REFERENCES "public"."resources"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "question_attempts_user_id_created_at_index" ON "question_attempts" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "question_attempts_question_key_index" ON "question_attempts" USING btree ("question_key");