ALTER TABLE profiles ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE email_tokens (token_hash TEXT PRIMARY KEY, profile_id TEXT NOT NULL REFERENCES profiles(id), purpose TEXT NOT NULL, email TEXT NOT NULL, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX email_tokens_account ON email_tokens(profile_id,purpose,created_at);
--> statement-breakpoint
CREATE TABLE reports (id TEXT PRIMARY KEY, reporter TEXT NOT NULL REFERENCES profiles(id), target TEXT NOT NULL REFERENCES profiles(id), reason TEXT NOT NULL, details TEXT NOT NULL, context TEXT NOT NULL, excerpt TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL, reviewed_at INTEGER);
--> statement-breakpoint
CREATE INDEX reports_status ON reports(status,created_at);
--> statement-breakpoint
CREATE TABLE suspensions (profile_id TEXT PRIMARY KEY REFERENCES profiles(id), created_at INTEGER NOT NULL, reason TEXT NOT NULL, admin_id TEXT NOT NULL REFERENCES profiles(id));
--> statement-breakpoint
CREATE TABLE moderation_audit (id TEXT PRIMARY KEY, admin_id TEXT NOT NULL REFERENCES profiles(id), report_id TEXT REFERENCES reports(id), target TEXT NOT NULL REFERENCES profiles(id), action TEXT NOT NULL, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE push_subscriptions (endpoint TEXT PRIMARY KEY, profile_id TEXT NOT NULL REFERENCES profiles(id), created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX push_subscriptions_account ON push_subscriptions(profile_id);
--> statement-breakpoint
CREATE TABLE call_sessions (id TEXT PRIMARY KEY, caller TEXT NOT NULL REFERENCES profiles(id), callee TEXT NOT NULL REFERENCES profiles(id), mode TEXT NOT NULL, state TEXT NOT NULL, offer TEXT NOT NULL, answer TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, caller_seen INTEGER NOT NULL, callee_seen INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX call_sessions_caller ON call_sessions(caller,state,expires_at);
--> statement-breakpoint
CREATE INDEX call_sessions_callee ON call_sessions(callee,state,expires_at);
--> statement-breakpoint
CREATE TABLE call_candidates (id INTEGER PRIMARY KEY AUTOINCREMENT, call_id TEXT NOT NULL REFERENCES call_sessions(id), sender TEXT NOT NULL REFERENCES profiles(id), candidate TEXT NOT NULL, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX call_candidates_session ON call_candidates(call_id,id);
