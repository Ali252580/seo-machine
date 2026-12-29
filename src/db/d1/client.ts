import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

// Vercel has no D1 binding. Only construct a handle if the provider chooses D1.
const createDb = () => drizzle(env.DB, { schema });
let cached: ReturnType<typeof createDb> | undefined;
export function getD1Db() {
  if (process.env.VERCEL === "1")
    throw new Error("D1 is unavailable on Vercel");
  return (cached ??= createDb());
}
