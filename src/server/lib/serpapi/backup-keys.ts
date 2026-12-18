import { getOptionalEnvValue } from "@/server/lib/runtime-env";
export async function serpApiBackups(primary: string) {
  if (!primary) return [];
  const configured = await getOptionalEnvValue("SERPAPI_FALLBACK_KEYS");
  return [
    ...new Set(
      configured
        ?.split(/[,\r\n]/)
        .map((s) => s.trim())
        .filter((s) => s && s !== primary),
    ),
  ].slice(0, 9);
}
