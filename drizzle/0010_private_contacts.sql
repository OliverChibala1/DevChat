-- Existing profiles and sign-in identifiers are unchanged.
CREATE TABLE verified_phones (
  profile_id TEXT PRIMARY KEY REFERENCES profiles(id),
  phone_hash TEXT NOT NULL UNIQUE,
  last_four TEXT NOT NULL,
  verified_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE phone_challenges (
  profile_id TEXT PRIMARY KEY REFERENCES profiles(id),
  session_hash TEXT NOT NULL REFERENCES sessions(token_hash) ON DELETE CASCADE,
  phone_hash TEXT NOT NULL,
  last_four TEXT NOT NULL,
  provider_sid TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
ALTER TABLE push_subscriptions ADD COLUMN session_hash TEXT REFERENCES sessions(token_hash) ON DELETE CASCADE;
--> statement-breakpoint
CREATE INDEX push_session ON push_subscriptions(session_hash);
--> statement-breakpoint
CREATE INDEX phone_session ON phone_challenges(session_hash);
