CREATE TABLE "one_off_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category_id" integer,
	"store_id" integer,
	"carted_at" timestamp with time zone,
	"carted_store_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "one_off_items" ADD CONSTRAINT "one_off_items_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "one_off_items" ADD CONSTRAINT "one_off_items_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "one_off_items" ADD CONSTRAINT "one_off_items_carted_store_id_stores_id_fk" FOREIGN KEY ("carted_store_id") REFERENCES "public"."stores"("id") ON DELETE set null ON UPDATE no action;