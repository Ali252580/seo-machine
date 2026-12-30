import type { nodePageFetch } from "@/server/lib/audit/node-fetch";

const transient = new Set([408, 425, 429, 500, 502, 503, 504]);
const pause = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function cooldown(response: Response, attempt: number) {
  const hint = response.headers.get("retry-after");
  if (hint) {
    const delay = /^\d+$/.test(hint)
      ? Number(hint) * 1000
      : Date.parse(hint) - Date.now();
    if (Number.isFinite(delay)) return Math.max(100, delay);
  }
  return response.status === 429 ? 1200 : 200 * (attempt + 1);
}

// All attempts, redirects and optional pages share one wall-clock budget.
// Only the two prerequisites get a third attempt. A site's explicit access
// policy is never treated as a temporary fetch error.
export function brandNetwork(request: typeof nodePageFetch, budget = 15000) {
  const deadline = Date.now() + budget;
  let unavailable = false;
  let resumeAt = 0;
  async function fetchPage(url: string): Promise<Response> {
    const essential = ["/robots.txt", "/"].includes(new URL(url).pathname);
    const attempts = essential ? 3 : 2;
    for (let attempt = 0; attempt < attempts; attempt++) {
      const wait = resumeAt - Date.now();
      if (wait > 0) {
        if (wait > 2000 || resumeAt >= deadline) break;
        await pause(wait);
      }
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      let res: Response;
      try {
        res = await request(url, {
          attempt,
          timeoutMs: Math.min(remaining, essential ? 3500 : 2800),
        });
      } catch (error) {
        if (
          error instanceof Error &&
          /Unsafe crawl|not public|exceeds 2 MiB|certificate/i.test(
            error.message,
          )
        )
          throw error;
        res = new Response(null, { status: 503 });
      }
      if (!transient.has(res.status)) return res;
      const delay = cooldown(res, attempt);
      if (res.status === 429 || res.headers.has("retry-after"))
        resumeAt = Math.max(resumeAt, Date.now() + delay);
      if (
        attempt + 1 === attempts ||
        delay > 2000 ||
        Date.now() + delay >= deadline
      )
        break;
      await pause(delay);
    }
    unavailable = true;
    return new Response(null, { status: 503 });
  }
  return {
    fetchPage,
    get unavailable() {
      return unavailable;
    },
  };
}
