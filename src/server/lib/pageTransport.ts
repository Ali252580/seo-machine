import { normalizeAndValidateStartUrl } from "./audit/url-policy";
const USER_AGENT = "OpenSEO-Onboarding/1.0 (+https://openseo.so)";
export async function pageTransport(
  url: string,
  signal: AbortSignal,
  deadline: number,
  hop: number,
) {
  signal.throwIfAborted();
  return process.env.VERCEL && !process.env.VITEST
    ? await (
        await import("./audit/node-fetch")
      ).nodePageFetch(url, {
        timeoutMs: Math.max(1, deadline - Date.now()),
        attempt: hop + 1,
      })
    : await fetch(await normalizeAndValidateStartUrl(url), {
        headers: { "user-agent": USER_AGENT, accept: "text/html,*/*" },
        redirect: "manual",
        signal,
      });
}
