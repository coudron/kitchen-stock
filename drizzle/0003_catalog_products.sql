CREATE TABLE "catalog_products" (
	"id" serial PRIMARY KEY NOT NULL,
	"site" text NOT NULL,
	"external_id" text NOT NULL,
	"title" text NOT NULL,
	"brand" text DEFAULT '' NOT NULL,
	"size" text DEFAULT '' NOT NULL,
	"url" text NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_products_site_external_idx" ON "catalog_products" USING btree ("site","external_id");--> statement-breakpoint
CREATE INDEX "catalog_products_search_idx" ON "catalog_products" USING gin (to_tsvector('simple', "title" || ' ' || "brand"));