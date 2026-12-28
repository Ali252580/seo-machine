import type { SkillRun } from "@/shared/automaticSkills";
export function host(url: string) {
  return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
}
export function externalUrls(domain: string, urls: string[]) {
  const seen = new Set<string>();
  return urls.filter((url) => {
    if (!URL.canParse(url) || url.length > 2048) return false;
    const u = new URL(url),
      h = host(url);
    if (
      !/^https?:$/.test(u.protocol) ||
      u.username ||
      u.password ||
      u.port ||
      !h.includes(".") ||
      h === domain ||
      h.endsWith("." + domain) ||
      domain.endsWith("." + h) ||
      seen.has(h)
    )
      return false;
    seen.add(h);
    return true;
  });
}
export function recentRivals(domain: string, previous: SkillRun[]) {
  const run = previous.find((r) => r.name === "competitive-landscape");
  if (
    !run?.discovery ||
    run.status !== "reviewed" ||
    run.discovery.domain !== domain
  )
    return [];
  const age = Date.now() - Date.parse(run.updatedAt);
  return age >= 0 && age <= 30 * 86400000
    ? externalUrls(domain, run.discovery.urls)
    : [];
}
