-- Old profiles may share an address. Preserve them and prevent new conflicts.
ALTER TABLE profiles ADD COLUMN email_login INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE INDEX profiles_email_lookup ON profiles(lower(trim(email)));
--> statement-breakpoint
CREATE TRIGGER profiles_insert_email BEFORE INSERT ON profiles
WHEN trim(NEW.email) <> '' AND EXISTS (
 SELECT 1 FROM profiles WHERE lower(trim(email))=lower(trim(NEW.email))
)
BEGIN
 SELECT RAISE(ABORT,'duplicate email');
END;
--> statement-breakpoint
CREATE TRIGGER profiles_update_email BEFORE UPDATE OF email ON profiles
WHEN lower(trim(OLD.email)) <> lower(trim(NEW.email)) AND trim(NEW.email) <> ''
 AND EXISTS (SELECT 1 FROM profiles WHERE lower(trim(email))=lower(trim(NEW.email)))
BEGIN
 SELECT RAISE(ABORT,'duplicate email');
END;
