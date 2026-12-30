CREATE TABLE "lesson_notes" (
	"user_id" uuid NOT NULL,
	"lesson_key" text NOT NULL,
	"body" text NOT NULL,
	"version" uuid DEFAULT gen_random_uuid() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_notes_user_id_lesson_key_pk" PRIMARY KEY("user_id","lesson_key"),
	CONSTRAINT "note_length" CHECK (char_length("lesson_notes"."body") between 1 and 10000)
);
--> statement-breakpoint
ALTER TABLE "lesson_notes" ADD CONSTRAINT "lesson_notes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_notes" ADD CONSTRAINT "lesson_notes_lesson_key_lessons_key_fk" FOREIGN KEY ("lesson_key") REFERENCES "public"."lessons"("key") ON DELETE no action ON UPDATE no action;