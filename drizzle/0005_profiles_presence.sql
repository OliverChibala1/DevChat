-- Additive upgrade: preserve accounts, sessions, conversations and media.
ALTER TABLE profiles ADD COLUMN about TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN developer_role TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN skills TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN share_presence INTEGER NOT NULL DEFAULT 1 CHECK(share_presence IN (0,1));
--> statement-breakpoint
ALTER TABLE sessions ADD COLUMN last_active INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE INDEX sessions_presence_idx ON sessions(profile_id,last_active,expires_at);
