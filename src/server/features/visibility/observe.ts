import { publicUrl } from "./urls";
import { Parser } from "htmlparser2";
import { clean, names, type Profile } from "@/shared/visibility/profile";
import { isRecord } from "../storedFields";
import type { Proof } from "@/shared/visibility/proof";
function collectId(ids: Set<string>, id: string) {
  if (id && ids.size < 8) ids.add(id);
}
function publicIdentity(value: unknown, url: string) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const u = new URL(value, url);
    const fragment = u.hash;
    u.hash = "";
    if (!publicUrl(u.href) || u.href.length + fragment.length > 300) return "";
    if (fragment && !/^#[a-z0-9_.:-]{1,80}$/i.test(fragment)) return "";
    return u.href + fragment;
  } catch {
    return "";
  }
}
const identityTypes = [
  "Organization",
  "LocalBusiness",
  "Corporation",
  "ProfessionalService",
  "Store",
];
function entities(x: unknown): Record<string, unknown>[] {
  const list = Array.isArray(x)
    ? x
    : isRecord(x) && Array.isArray(x["@graph"])
      ? x["@graph"]
      : [x];
  return list
    .filter(isRecord)
    .filter((row) =>
      identityTypes.some(
        (type) =>
          row["@type"] === type ||
          (Array.isArray(row["@type"]) && row["@type"].includes(type)),
      ),
    );
}
const hidden = new Set([
  "head",
  "script",
  "style",
  "template",
  "noscript",
  "svg",
]);
export function observe(
  html: string,
  url: string,
  p: Profile,
  version: string,
): Proof {
  const page = p.pages.find((i) => i.url === url);
  const parts: string[] = [],
    json: string[] = [],
    stack: boolean[] = [];
  let heading = "",
    tag = "",
    answer = "",
    matched = false,
    answerTag = "",
    ld = false,
    buffer = "",
    snippetBlocked = false,
    h1 = false,
    found = false,
    confirmed = false;
  const parser = new Parser({
    onopentag(name, attrs) {
      stack.push(
        Boolean(stack.at(-1)) ||
          hidden.has(name) ||
          attrs.hidden !== undefined ||
          attrs["aria-hidden"] === "true" ||
          /display\s*:\s*none|visibility\s*:\s*hidden/i.test(attrs.style ?? ""),
      );
      if (name === "script" && attrs.type === "application/ld+json") {
        ld = true;
        buffer = "";
      }
      if (
        name === "meta" &&
        /^(robots|googlebot)$/i.test(attrs.name ?? "") &&
        /nosnippet|max-snippet:\s*0\b/i.test(attrs.content ?? "")
      )
        snippetBlocked = true;
      if (stack.at(-1)) return;
      if (/^h[1-6]$/.test(name)) {
        matched = false;
        heading = "";
        tag = name;
      }
      if (matched && ["p", "li"].includes(name)) {
        answerTag = name;
        answer = "";
      }
    },
    ontext(t) {
      if (ld) {
        buffer += t;
        return;
      }
      if (stack.at(-1)) return;
      parts.push(t);
      if (tag) heading += t;
      if (answerTag) answer += t;
    },
    onclosetag(name) {
      if (name === "script" && ld) {
        json.push(buffer);
        ld = false;
      }
      if (!stack.pop()) {
        if (tag === name) {
          if (tag === "h1" && heading.trim()) h1 = true;
          matched = !!page?.question && clean(heading) === clean(page.question);
          tag = "";
        }
        if (answerTag === name) {
          if (matched && answer.trim()) {
            found = true;
            if (page?.answer && clean(answer) === clean(page.answer))
              confirmed = true;
          }
          answerTag = "";
        }
      }
    },
  });
  parser.end(html);
  const text = clean(parts.join(" "));
  const approved = names(p).map(clean);
  const brand = approved.some((n) => text.includes(n));
  const contact =
    /(?:[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+98|0)\s*\d(?:[ -]?\d){8,10})/i.test(
      text,
    );
  const ids = new Set<string>();
  let identity: Proof["identity"] = "missing",
    idConflict = false;
  for (const raw of json) {
    try {
      const parsed: unknown = JSON.parse(raw);
      for (const item of entities(parsed)) {
        const name = typeof item.name === "string" ? clean(item.name) : "";
        const expected = new URL(url).origin;
        if (item["@id"] !== undefined) {
          const identifier = publicIdentity(item["@id"], url);
          idConflict ||= identifier !== expected + "/#organization";
          collectId(ids, identifier);
        }
        if (
          !name ||
          !approved.includes(name) ||
          !text.includes(name) ||
          (item.url !== undefined &&
            (typeof item.url !== "string" ||
              new URL(item.url).origin !== expected))
        )
          identity = "conflict";
        else if (identity === "missing") identity = "valid";
      }
    } catch {
      identity = "invalid";
    }
  }
  return {
    version,
    brand,
    contact,
    h1,
    identity,
    idConflict,
    ids: [...ids],
    answer: found,
    confirmedAnswer: confirmed,
    snippetBlocked,
  };
}
