-- Additive private media cache for small deployments without an R2 subscription.
-- Base64 text avoids large arrays of integers crossing the Worker/D1 interface.
CREATE TABLE free_media (
  object_key TEXT PRIMARY KEY,
  size INTEGER NOT NULL CHECK(size BETWEEN 1 AND 524288),
  payload TEXT NOT NULL CHECK(length(payload)=4*((size+2)/3)),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX free_media_size_idx ON free_media(size);
