CREATE TABLE support_cases(id text PRIMARY KEY NOT NULL,customer text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,category text NOT NULL,status text NOT NULL,assigned text NOT NULL,reference text NOT NULL,updated text NOT NULL,version integer NOT NULL);
--> statement-breakpoint
CREATE INDEX support_customer_idx ON support_cases(customer);
--> statement-breakpoint
CREATE TABLE spend_caps(id text PRIMARY KEY NOT NULL,org text NOT NULL,scope text NOT NULL,subject text NOT NULL,amount integer NOT NULL CHECK(amount>=0));
--> statement-breakpoint
CREATE INDEX spend_caps_org_idx ON spend_caps(org);
--> statement-breakpoint
CREATE TABLE spend_holds(id text PRIMARY KEY NOT NULL,org text NOT NULL,actor text NOT NULL,project text,amount integer NOT NULL CHECK(amount>0),expires text NOT NULL);
--> statement-breakpoint
CREATE INDEX spend_holds_org_idx ON spend_holds(org,expires);
