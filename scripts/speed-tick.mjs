// Run on an optional external scheduler with its own protected environment.
const { SPEED_APP_ORIGIN, CRON_SECRET } = process.env;
async function run() {
  if (!SPEED_APP_ORIGIN || !CRON_SECRET) throw Error("config");
  const origin = new URL(SPEED_APP_ORIGIN);
  if (
    origin.protocol !== "https:" ||
    origin.username ||
    origin.password ||
    origin.search ||
    origin.hash ||
    origin.pathname !== "/"
  )
    throw Error("origin");
  const result = await fetch(
    new URL("/api/recommendations/tick?speed=1", origin),
    {
      headers: { Authorization: "Bearer " + CRON_SECRET },
      redirect: "error",
      signal: AbortSignal.timeout(295000),
    },
  );
  if (!result.ok) throw Error("status");
  const { due, failed } = await result.json();
  if (!Number.isInteger(due) || !Number.isInteger(failed))
    throw Error("response");
  console.log("Speed monitor", { due, failed });
  if (failed) process.exitCode = 1;
}
run().catch(() => {
  console.error(
    "Speed monitor could not run. Check the HTTPS origin, scheduler secret and server logs.",
  );
  process.exitCode = 1;
});
