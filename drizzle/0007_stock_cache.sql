CREATE TABLE "stock_cache" (
	"key" text PRIMARY KEY NOT NULL,
	"url" text NOT NULL,
	"credit" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
