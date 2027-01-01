-- Preserve the two existing message ID spaces. Scope 0 = direct, 1 = group.
ALTER TABLE profiles ADD COLUMN directory INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN details TEXT NOT NULL DEFAULT '{}';
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN share_reads INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
CREATE INDEX directory_handles ON profiles(directory,handle);
--> statement-breakpoint
ALTER TABLE receipts ADD COLUMN delivered INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE dev_groups ADD COLUMN details TEXT NOT NULL DEFAULT '{}';
--> statement-breakpoint
ALTER TABLE group_members ADD COLUMN role TEXT NOT NULL DEFAULT 'Contributor';
--> statement-breakpoint
CREATE TABLE connections (sender TEXT REFERENCES profiles(id), target TEXT REFERENCES profiles(id), accepted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(sender,target));
--> statement-breakpoint
CREATE UNIQUE INDEX connection_pair ON connections(min(sender,target),max(sender,target));
--> statement-breakpoint
CREATE TABLE team_invites (token TEXT PRIMARY KEY, team TEXT REFERENCES dev_groups(id), creator TEXT REFERENCES profiles(id), target TEXT REFERENCES profiles(id), expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX invite_team ON team_invites(team);
--> statement-breakpoint
CREATE TABLE activity (owner TEXT REFERENCES profiles(id), peer TEXT NOT NULL, mode TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(owner,peer));
--> statement-breakpoint
CREATE INDEX activity_peer ON activity(peer,expires);
--> statement-breakpoint
CREATE TABLE chat_settings (owner TEXT REFERENCES profiles(id), peer TEXT, muted INTEGER NOT NULL, PRIMARY KEY(owner,peer));
--> statement-breakpoint
CREATE TABLE message_flags (scope INTEGER, mid INTEGER, owner TEXT REFERENCES profiles(id), emoji TEXT, vote INTEGER, PRIMARY KEY(scope,mid,owner));
--> statement-breakpoint
CREATE TABLE message_changes (seq INTEGER PRIMARY KEY AUTOINCREMENT, scope INTEGER, mid INTEGER, UNIQUE(scope,mid));
--> statement-breakpoint
CREATE TABLE updates (id INTEGER PRIMARY KEY AUTOINCREMENT, author TEXT REFERENCES profiles(id), body TEXT NOT NULL, audience TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER, photo TEXT);
--> statement-breakpoint
CREATE INDEX update_expiry ON updates(expires);
--> statement-breakpoint
CREATE TABLE update_responses (id INTEGER PRIMARY KEY AUTOINCREMENT, post INTEGER REFERENCES updates(id) ON DELETE CASCADE, author TEXT REFERENCES profiles(id), body TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX response_post ON update_responses(post);
--> statement-breakpoint
CREATE INDEX session_expiry ON sessions(expires_at);
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN info TEXT NOT NULL DEFAULT '{}';
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN reply INTEGER;
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN edited INTEGER;
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN state TEXT;
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN accepted INTEGER;
--> statement-breakpoint
CREATE INDEX messages_reply ON messages(reply);
--> statement-breakpoint
ALTER TABLE group_messages ADD COLUMN info TEXT NOT NULL DEFAULT '{}';
--> statement-breakpoint
ALTER TABLE group_messages ADD COLUMN reply INTEGER;
--> statement-breakpoint
ALTER TABLE group_messages ADD COLUMN edited INTEGER;
--> statement-breakpoint
ALTER TABLE group_messages ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE group_messages ADD COLUMN state TEXT;
--> statement-breakpoint
ALTER TABLE group_messages ADD COLUMN accepted INTEGER;
--> statement-breakpoint
CREATE INDEX group_messages_reply ON group_messages(reply);
--> statement-breakpoint
CREATE INDEX workspace_items ON group_messages(group_id,kind,id);
