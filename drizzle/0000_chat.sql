CREATE TABLE profiles (id TEXT PRIMARY KEY, handle TEXT NOT NULL UNIQUE, name TEXT NOT NULL, created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT, sender TEXT NOT NULL REFERENCES profiles(id), recipient TEXT NOT NULL REFERENCES profiles(id), body TEXT NOT NULL, created_at INTEGER NOT NULL, client_id TEXT NOT NULL, UNIQUE(sender,client_id));
--> statement-breakpoint
CREATE INDEX messages_pair ON messages(sender,recipient,id);
--> statement-breakpoint
CREATE INDEX messages_recipient ON messages(recipient,id);
--> statement-breakpoint
CREATE TABLE receipts (owner TEXT NOT NULL REFERENCES profiles(id), peer TEXT NOT NULL REFERENCES profiles(id), read_id INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(owner,peer));
--> statement-breakpoint
CREATE TABLE blocks (owner TEXT NOT NULL REFERENCES profiles(id), peer TEXT NOT NULL REFERENCES profiles(id), PRIMARY KEY(owner,peer));
