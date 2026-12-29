ALTER TABLE messages ADD COLUMN kind TEXT NOT NULL DEFAULT 'text';
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN audio_key TEXT;
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN audio_mime TEXT;
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN audio_duration_ms INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN audio_size INTEGER NOT NULL DEFAULT 0;
