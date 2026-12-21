CREATE TABLE `cc_audit` (
	`owner_id` text NOT NULL,
	`id` text NOT NULL,
	`request_id` text NOT NULL,
	`action` text NOT NULL,
	`project_id` text,
	`resource_id` text,
	`summary` text NOT NULL,
	`result` text NOT NULL,
	`request_digest` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`owner_id`, `id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cc_audit_owner_request` ON `cc_audit` (`owner_id`,`request_id`);--> statement-breakpoint
CREATE INDEX `cc_audit_owner_created` ON `cc_audit` (`owner_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `cc_records` (
	`owner_id` text NOT NULL,
	`kind` text NOT NULL,
	`id` text NOT NULL,
	`project_id` text,
	`revision` integer DEFAULT 1 NOT NULL,
	`body` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`owner_id`, `kind`, `id`)
);
--> statement-breakpoint
CREATE INDEX `cc_records_owner_project` ON `cc_records` (`owner_id`,`project_id`);