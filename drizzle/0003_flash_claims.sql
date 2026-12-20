ALTER TABLE `flash_challenge` ADD `claimed_by` text REFERENCES child(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `flash_challenge` ADD `claimed_at` integer;