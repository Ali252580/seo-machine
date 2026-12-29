CREATE TABLE "project_guests" ("uid" text PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE CASCADE, "id" text NOT NULL, "org" text NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE, "project" text NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE, "domain" text NOT NULL, "email" text NOT NULL, "expires" text NOT NULL);
--> statement-breakpoint
CREATE INDEX "project_guests_org_idx" ON "project_guests" ("org","project");
--> statement-breakpoint
CREATE FUNCTION clear_project_guests() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 DELETE FROM project_guests WHERE project=OLD.id;
 RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER project_guest_cleanup AFTER UPDATE OF archived_at, domain, organization_id ON projects
FOR EACH ROW WHEN (NEW.archived_at IS NOT NULL OR OLD.domain IS DISTINCT FROM NEW.domain OR OLD.organization_id IS DISTINCT FROM NEW.organization_id)
EXECUTE FUNCTION clear_project_guests();
