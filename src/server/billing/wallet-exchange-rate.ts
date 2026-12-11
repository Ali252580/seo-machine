import { getOptionalEnvValue } from "@/server/lib/runtime-env";

export async function getWalletRialsPerDollar() {
  const toman = Number(await getOptionalEnvValue("BILLING_IRT_PER_USD"));
  return Number.isSafeInteger(toman) && toman > 0 && toman <= 100_000_000
    ? toman * 10
    : null;
}
