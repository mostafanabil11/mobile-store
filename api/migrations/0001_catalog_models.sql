CREATE TABLE `catalog_models` (
	`slug` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`released` text,
	`storage_options` text NOT NULL,
	`colors` text NOT NULL,
	`specs` text NOT NULL,
	`images` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `catalog_models_category_idx` ON `catalog_models` (`category`);