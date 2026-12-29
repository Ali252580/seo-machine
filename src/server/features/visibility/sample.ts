import { sort } from "remeda";
import robotsParser from "robots-parser";
import type { Profile } from "@/shared/visibility/profile";
import { publicUrl, urlKey } from "./urls";
export type Rules = {
  origin: string;
  body: string | null;
  status: number | null;
};
export function policy(r: Rules) {
  const missing = r.status === 404 || r.status === 410;
  const parser =
    missing ||
    r.status === null ||
    r.status < 200 ||
    r.status >= 300 ||
    r.body === null
      ? null
      : robotsParser(r.origin + "/robots.txt", r.body);
  return (url: string, agent: string) => {
    if (new URL(url).origin !== r.origin) return { allowed: null, line: 0 };
    if (missing) return { allowed: true, line: 0 };
    return {
      allowed: parser?.isAllowed(url, agent) ?? null,
      line: parser?.getMatchingLineNumber(url, agent) ?? 0,
    };
  };
}
export function sample(origin: string, p: Profile, urls: string[], limit = 50) {
  const valid = (url: string) => {
    const u = publicUrl(url);
    return u && new URL(u).origin === origin ? u : null;
  };
  const selected = new Map<string, string>();
  const cap = Math.min(50, Math.max(1, limit));
  for (const url of [
    origin + "/",
    p.about,
    p.contact,
    ...p.pages.map((i) => i.url),
  ]) {
    const u = valid(url);
    if (u && selected.size < cap && !selected.has(urlKey(u)))
      selected.set(urlKey(u), u);
  }
  const queued = new Set(selected.keys());
  const groups = new Map<string, string[]>();
  for (const url of sort([...new Set(urls)], (a, b) =>
    a.localeCompare(b, "en"),
  )) {
    const u = valid(url);
    if (!u || queued.has(urlKey(u))) continue;
    queued.add(urlKey(u));
    const parts = new URL(u).pathname.split("/").filter(Boolean);
    const group = parts.length < 2 ? "/" : parts[0];
    const list = groups.get(group) ?? [];
    list.push(u);
    groups.set(group, list);
  }
  for (let i = 0; selected.size < cap; i++) {
    const before = selected.size;
    for (const list of groups.values())
      if (list[i] && selected.size < cap)
        selected.set(urlKey(list[i]), list[i]);
    if (before === selected.size) break;
  }
  return [...selected.values()];
}

export function previewHome(r: Rules, agent: string, urls: string[]) {
  const home = r.origin + "/";
  const before = policy(r);
  if (!r.body || !urls.includes(home) || before(home, agent).allowed !== false)
    return null;
  const lines = r.body.split(/\r?\n/);
  const fields = lines
    .map((l, i) => ({ v: l.split("#")[0].trim().toLowerCase(), i }))
    .filter((l) => l.v);
  const index = fields.findIndex(
    (l) => l.v.replace(/\s/g, "") === "user-agent:" + agent.toLowerCase(),
  );
  if (
    index < 0 ||
    [fields[index - 1], fields[index + 1]].some(
      (l) => l && /^user-agent\s*:/.test(l.v),
    )
  )
    return null;
  const line = fields[index].i + 1;
  lines.splice(line, 0, "Allow: /$");
  const after = policy({ ...r, body: lines.join("\n") });
  if (
    !after(home, agent).allowed ||
    urls.some(
      (url) =>
        url !== home &&
        before(url, agent).allowed !== after(url, agent).allowed,
    )
  )
    return null;
  return { agent, line };
}
