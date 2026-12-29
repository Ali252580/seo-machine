CREATE TABLE admin_staff (user_id text PRIMARY KEY NOT NULL REFERENCES "user"(id) ON DELETE CASCADE, role text NOT NULL CHECK (role IN ('support','finance')));
--> statement-breakpoint
CREATE TABLE admin_locks (target text PRIMARY KEY NOT NULL, stamp text NOT NULL);
--> statement-breakpoint
CREATE TABLE admin_events (id text PRIMARY KEY NOT NULL, actor text NOT NULL, action text NOT NULL, target text NOT NULL, details text, reason text NOT NULL, previous text NOT NULL, result text NOT NULL, created_at text NOT NULL);
--> statement-breakpoint
CREATE INDEX admin_events_created_idx ON admin_events(created_at);
--> statement-breakpoint
CREATE FUNCTION prevent_admin_event_edit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'immutable admin event'; END; $$;
--> statement-breakpoint
CREATE TRIGGER admin_events_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON admin_events FOR EACH STATEMENT EXECUTE FUNCTION prevent_admin_event_edit();
