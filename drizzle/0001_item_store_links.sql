CREATE TABLE "item_store_links" (
	"item_id" integer NOT NULL,
	"store_id" integer NOT NULL,
	"url" text NOT NULL,
	CONSTRAINT "item_store_links_item_id_store_id_pk" PRIMARY KEY("item_id","store_id")
);
--> statement-breakpoint
ALTER TABLE "item_store_links" ADD CONSTRAINT "item_store_links_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_store_links" ADD CONSTRAINT "item_store_links_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;