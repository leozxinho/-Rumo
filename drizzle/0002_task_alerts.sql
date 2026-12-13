CREATE TABLE "task_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"offset_minutes" integer,
	"remind_date" date,
	"remind_time" time,
	"message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_alerts_kind_ck" CHECK (("task_alerts"."offset_minutes" IS NOT NULL) <> ("task_alerts"."remind_date" IS NOT NULL AND "task_alerts"."remind_time" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "task_alerts" ADD CONSTRAINT "task_alerts_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "task_alerts_task_idx" ON "task_alerts" USING btree ("task_id");