-- Additional privacy and notification preferences default to existing behavior.
ALTER TABLE profiles ADD COLUMN preferences TEXT NOT NULL DEFAULT '{}';
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN cover_key TEXT;
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN cover_version INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE dev_groups ADD COLUMN photo_key TEXT;
--> statement-breakpoint
ALTER TABLE dev_groups ADD COLUMN photo_version INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE INDEX direct_accepted ON messages(accepted);
--> statement-breakpoint
CREATE INDEX team_accepted ON group_messages(accepted);
--> statement-breakpoint
CREATE INDEX auth_window ON auth_attempts(window_start);
