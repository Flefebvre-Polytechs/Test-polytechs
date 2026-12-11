ALTER TABLE users ADD COLUMN disabled_at TEXT;

CREATE TRIGGER users_revoke_access_on_status_change
AFTER UPDATE OF disabled_at ON users
WHEN OLD.disabled_at IS NOT NEW.disabled_at
BEGIN
  DELETE FROM sessions WHERE user_id = NEW.id;
  DELETE FROM site_identities WHERE user_id = NEW.id;
  DELETE FROM auth_challenges WHERE user_id = NEW.id;
END;
