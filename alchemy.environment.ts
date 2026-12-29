import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import {
  readWorkersSubdomain,
  workerName,
  HOSTED_PROD_STAGE,
} from "./alchemy.access.ts";

// SEO Machine is a separate deployment with fresh resources. Never use the
// upstream hosted-prod adoption path for this account.
export const SEO_MACHINE_STAGE = "seomachine-prod";
export const SEO_MACHINE_APP_DOMAIN = "app.seomachine.ir";

export const optionalVar = (name: string) =>
  Config.string(name).pipe(
    Config.withDefault(""),
    Config.map((value) => value.trim()),
  );

export const resolveStageEnvironment = (stage: string) =>
  Effect.gen(function* () {
    const prod = stage === HOSTED_PROD_STAGE;
    const seoMachineProd = stage === SEO_MACHINE_STAGE;
    // Fail closed: an unset AUTH_MODE gets the Access-gated mode (matching the
    // app's own default in src/lib/auth-mode.ts), never public hosted signup.
    // hosted/local_noauth must be set explicitly.
    const authMode = yield* Config.string("AUTH_MODE").pipe(
      Config.withDefault("cloudflare_access"),
    );
    const databaseProvider = yield* optionalVar("DATABASE_PROVIDER");
    const workersSubdomain = yield* readWorkersSubdomain({ required: false });

    if (
      seoMachineProd &&
      (authMode !== "hosted" || databaseProvider !== "d1")
    ) {
      return yield* Effect.die(
        new Error(
          "SEO Machine production requires AUTH_MODE=hosted and DATABASE_PROVIDER=d1.",
        ),
      );
    }

    // Auth needs an absolute BETTER_AUTH_URL. Prod sets it explicitly;
    // previews always derive it from the deterministic worker name — a wrong
    // WORKERS_SUBDOMAIN surfaces in CI's post-deploy Access verify step.
    let authUrl: string;
    if (prod || seoMachineProd) {
      authUrl = yield* optionalVar("BETTER_AUTH_URL");
      if (!authUrl) {
        return yield* Effect.die(
          new Error(
            `Set BETTER_AUTH_URL to https://${seoMachineProd ? SEO_MACHINE_APP_DOMAIN : "app.openseo.so"} in the deployment env file.`,
          ),
        );
      }
      // Prod must say which database it runs on. A silently-defaulted "d1"
      // would deploy cleanly against the stale pre-Postgres data.
      if (databaseProvider !== "postgres" && databaseProvider !== "d1") {
        return yield* Effect.die(
          new Error(
            "Set DATABASE_PROVIDER explicitly in .env.production (prod runs postgres).",
          ),
        );
      }
      if (seoMachineProd && authUrl !== `https://${SEO_MACHINE_APP_DOMAIN}`) {
        return yield* Effect.die(
          new Error(
            `SEO Machine production requires BETTER_AUTH_URL=https://${SEO_MACHINE_APP_DOMAIN}.`,
          ),
        );
      }
    } else if (workersSubdomain) {
      authUrl = `https://${workerName(stage)}.${workersSubdomain}`;
    } else if (authMode === "hosted") {
      return yield* Effect.die(
        new Error(
          "Hosted previews derive BETTER_AUTH_URL from WORKERS_SUBDOMAIN — set it to the account's full workers.dev subdomain (shown under Workers & Pages).",
        ),
      );
    } else {
      // local_noauth / cloudflare_access never read BETTER_AUTH_URL —
      // src/lib/auth.ts uses a placeholder baseURL off the hosted path.
      authUrl = "";
    }

    return { authMode, databaseProvider, workersSubdomain, authUrl };
  });
