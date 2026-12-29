ALTER TABLE messages ADD COLUMN attachment_key TEXT;
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN attachment_name TEXT;
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN attachment_mime TEXT;
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN attachment_size INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE dev_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL, owner TEXT NOT NULL REFERENCES profiles(id), created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE group_members (group_id TEXT NOT NULL REFERENCES dev_groups(id), profile_id TEXT NOT NULL REFERENCES profiles(id), read_id INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(group_id,profile_id));
--> statement-breakpoint
CREATE INDEX group_members_user ON group_members(profile_id,group_id);
--> statement-breakpoint
CREATE TABLE group_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, group_id TEXT NOT NULL REFERENCES dev_groups(id), sender TEXT NOT NULL REFERENCES profiles(id), body TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'text', created_at INTEGER NOT NULL, client_id TEXT NOT NULL, attachment_key TEXT, attachment_name TEXT, attachment_mime TEXT, attachment_size INTEGER NOT NULL DEFAULT 0, audio_key TEXT, audio_mime TEXT, audio_duration_ms INTEGER NOT NULL DEFAULT 0, audio_size INTEGER NOT NULL DEFAULT 0, UNIQUE(sender,client_id));
--> statement-breakpoint
CREATE INDEX group_messages_history ON group_messages(group_id,id);
