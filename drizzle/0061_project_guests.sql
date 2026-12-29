CREATE TABLE "project_guests" ("uid" text PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE CASCADE, "id" text NOT NULL, "org" text NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE, "project" text NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE, "domain" text NOT NULL, "email" text NOT NULL, "expires" text NOT NULL);
--> statement-breakpoint
CREATE INDEX "project_guests_org_idx" ON "project_guests" ("org","project");
--> statement-breakpoint
CREATE TRIGGER project_guest_cleanup AFTER UPDATE OF archived_at, domain, organization_id ON projects
WHEN NEW.archived_at IS NOT NULL OR OLD.domain IS NOT NEW.domain OR OLD.organization_id IS NOT NEW.organization_id
BEGIN
 DELETE FROM project_guests WHERE project=OLD.id;
END;
