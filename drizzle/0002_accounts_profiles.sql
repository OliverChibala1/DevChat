ALTER TABLE profiles ADD COLUMN email TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN avatar_key TEXT;
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN avatar_version INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE credentials (profile_id TEXT PRIMARY KEY REFERENCES profiles(id), salt TEXT NOT NULL, verifier TEXT NOT NULL, recovery_hash TEXT NOT NULL, updated_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, profile_id TEXT NOT NULL REFERENCES profiles(id), expires_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX sessions_profile_idx ON sessions(profile_id);
--> statement-breakpoint
CREATE TABLE auth_attempts (key TEXT PRIMARY KEY, window_start INTEGER NOT NULL, attempts INTEGER NOT NULL);
