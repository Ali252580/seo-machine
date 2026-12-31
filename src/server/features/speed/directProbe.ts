import { publicPage } from "./evidence";
import { AppError } from "@/server/lib/errors";

export async function measureResponse(raw: string, domain: string) {
  const { nodePageFetch } = await import("@/server/lib/audit/node-fetch");
  const start = performance.now();
  let url = raw;
  const visited = new Set<string>();
  for (let redirects = 0; redirects <= 3; redirects++) {
    const publicUrl = publicPage(url, domain);
    if (!publicUrl || visited.has(publicUrl))
      throw new AppError("VALIDATION_ERROR");
    visited.add(publicUrl);
    const remaining = 12000 - Math.ceil(performance.now() - start);
    if (remaining < 1) break;
    let ms: number | null = null;
    const response = await nodePageFetch(publicUrl, {
      attempt: 0,
      timeoutMs: remaining,
      onHeaders: () => {
        ms = Math.round(performance.now() - start);
      },
    });
    const download = Math.round(performance.now() - start);
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      url = new URL(location, publicUrl).href;
      continue;
    }
    if (
      !response.ok ||
      !/text\/html|application\/xhtml/i.test(
        response.headers.get("content-type") ?? "",
      ) ||
      ms === null
    )
      break;
    const bytes = (await response.arrayBuffer()).byteLength;
    if (!bytes) break;
    return {
      ms: Number(ms),
      download,
      bytes,
      redirects,
      at: new Date().toISOString(),
    };
  }
  throw new AppError("INTERNAL_ERROR");
}
